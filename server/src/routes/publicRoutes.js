import { Router } from 'express';
import { PrismaClient, VerificationMethod } from '@prisma/client';
import { authenticatePartner } from '../middleware/auth.js';
import { publicVerifyLimiter, partnerApiLimiter } from '../middleware/rateLimiter.js';
import { getCached, setCached, invalidateCertificateCache } from '../middleware/cache.js';
import { getRequestId } from '../middleware/requestLogger.js';

const router = Router();
const prisma = new PrismaClient();

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Log partner API usage to DB (fire-and-forget, non-blocking) */
async function logPartnerUsage(partnerId, endpoint, method, responseCode, responseMs, requestIp) {
  try {
    await prisma.partnerApiUsageLog.create({
      data: {
        partnerId,
        endpoint,
        method: method || 'GET',
        responseCode: responseCode || 200,
        responseMs: Math.round(responseMs) || 0,
        requestIp: requestIp || null,
      },
    });
  } catch {
    // Non-critical — don't break request flow
  }
}

// ---------------------------------------------------------------------------
// 1. Public Certificate Verification (No Login Required)
// GET /api/public/verify/:token
// ---------------------------------------------------------------------------
router.get('/verify/:token', publicVerifyLimiter, async (req, res) => {
  const requestId = getRequestId(req) || 'unknown';
  try {
    const { token } = req.params;

    if (!token) {
      return res.status(400).json({
        requestId,
        error: 'Verification token or certificate number is required.',
      });
    }

    // --- Cache check ---
    const cacheKey = `verify:${token}`;
    const cached = await getCached(cacheKey);
    if (cached) {
      res.set('X-Cache', 'HIT');
      return res.json({ ...cached, requestId });
    }

    // --- DB lookup ---
    const certificate = await prisma.certificate.findFirst({
      where: {
        OR: [
          { verificationToken: token },
          { certificateNumber: token },
        ],
      },
      include: {
        batchCandidate: {
          select: {
            candidateName: true,
            candidateEmail: true,
            attendancePct: true,
            theoryMarks: true,
            practicalMarks: true,
            totalMarks: true,
            grade: true,
            status: true,
          },
        },
        batch: {
          select: {
            batchNumber: true,
            name: true,
            startDate: true,
            endDate: true,
            course: {
              select: {
                title: true,
                code: true,
                durationHours: true,
                level: true,
              },
            },
            trainingCentre: {
              select: {
                name: true,
                code: true,
                accreditationNo: true,
                district: {
                  select: {
                    name: true,
                    state: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!certificate) {
      return res.status(404).json({
        requestId,
        verified: false,
        error: 'Certificate not found. The provided verification code is invalid.',
      });
    }

    // Log the public verification event
    await prisma.certificateVerification.create({
      data: {
        certificateId: certificate.id,
        method: token.startsWith('vtok-') ? VerificationMethod.QR_SCAN : VerificationMethod.REGISTRATION_NO_SEARCH,
        verifierIp: req.ip,
        verifierUserAgent: req.headers['user-agent'] || 'Public Browser',
        isAuthentic: certificate.status === 'ISSUED',
      },
    });

    const responsePayload = {
      verified: true,
      status: certificate.status,
      isAuthentic: certificate.status === 'ISSUED',
      revokedAt: certificate.revokedAt,
      revocationReason: certificate.revocationReason,
      revokedBy: certificate.revokedBy,
      certificateNumber: certificate.certificateNumber,
      verificationToken: certificate.verificationToken,
      uniqueHash: certificate.uniqueHash,
      issuedAt: certificate.issuedAt,
      candidate: {
        name: certificate.batchCandidate.candidateName,
        grade: certificate.batchCandidate.grade,
        totalMarks: certificate.batchCandidate.totalMarks,
      },
      course: {
        title: certificate.batch.course.title,
        code: certificate.batch.course.code,
        durationHours: certificate.batch.course.durationHours,
        level: certificate.batch.course.level,
      },
      trainingCentre: {
        name: certificate.batch.trainingCentre.name,
        code: certificate.batch.trainingCentre.code,
        accreditationNo: certificate.batch.trainingCentre.accreditationNo,
        district: certificate.batch.trainingCentre.district?.name,
        state: certificate.batch.trainingCentre.district?.state,
      },
    };

    // Cache for 5 minutes (revoked certs cached shorter)
    const ttl = certificate.status === 'ISSUED' ? 300 : 60;
    await setCached(cacheKey, responsePayload, ttl);
    res.set('X-Cache', 'MISS');

    res.json({ ...responsePayload, requestId });
  } catch (error) {
    console.error('Public verify error:', error);
    res.status(500).json({ requestId, error: error.message });
  }
});

// ---------------------------------------------------------------------------
// 2. Partner API Certificate Verification (authenticated by X-API-Key)
// GET /api/public/partner/verify  AND  GET /api/partner/verify
// ---------------------------------------------------------------------------
const handlePartnerVerification = async (req, res) => {
  const requestId = getRequestId(req) || 'unknown';
  const startMs = Date.now();
  try {
    const { certificateNumber, token } = req.query;

    if (!certificateNumber && !token) {
      return res.status(400).json({
        requestId,
        error: 'Provide either certificateNumber or token query parameter.',
      });
    }

    // Cache check for partner
    const cacheKey = `verify:${certificateNumber || token}`;
    const cached = await getCached(cacheKey);
    if (cached) {
      res.set('X-Cache', 'HIT');
      const responseMs = Date.now() - startMs;
      if (req.partner) {
        logPartnerUsage(req.partner.id, req.path, req.method, 200, responseMs, req.ip);
      }
      return res.json({ ...cached, requestId, partner: req.partner?.partnerName });
    }

    const certificate = await prisma.certificate.findFirst({
      where: {
        OR: [
          certificateNumber ? { certificateNumber: String(certificateNumber) } : {},
          token ? { verificationToken: String(token) } : {},
        ],
      },
      include: {
        batchCandidate: true,
        batch: {
          include: {
            course: true,
            trainingCentre: { include: { district: true } },
          },
        },
      },
    });

    if (!certificate) {
      const responseMs = Date.now() - startMs;
      if (req.partner) {
        logPartnerUsage(req.partner.id, req.path, req.method, 404, responseMs, req.ip);
      }
      return res.status(404).json({ requestId, verified: false, message: 'Certificate record not found.' });
    }

    // Log partner verification event
    await prisma.certificateVerification.create({
      data: {
        certificateId: certificate.id,
        method: VerificationMethod.API_INTEGRATION,
        verifierIp: req.ip,
        verifierUserAgent: `Partner:${req.partner?.partnerName || 'unknown'}`,
        isAuthentic: certificate.status === 'ISSUED',
      },
    });

    const responsePayload = {
      verified: true,
      partner: req.partner?.partnerName,
      certificate: {
        certificateNumber: certificate.certificateNumber,
        status: certificate.status,
        issuedAt: certificate.issuedAt,
        uniqueHash: certificate.uniqueHash,
        candidateName: certificate.batchCandidate.candidateName,
        courseTitle: certificate.batch.course.title,
        trainingCentre: certificate.batch.trainingCentre.name,
        district: certificate.batch.trainingCentre.district?.name,
      },
    };

    const ttl = certificate.status === 'ISSUED' ? 300 : 60;
    await setCached(cacheKey, responsePayload, ttl);
    res.set('X-Cache', 'MISS');

    const responseMs = Date.now() - startMs;
    if (req.partner) {
      logPartnerUsage(req.partner.id, req.path, req.method, 200, responseMs, req.ip);
    }

    res.json({ ...responsePayload, requestId });
  } catch (error) {
    console.error('Partner verify error:', error);
    const responseMs = Date.now() - startMs;
    if (req.partner) {
      logPartnerUsage(req.partner.id, req.path, req.method, 500, responseMs, req.ip);
    }
    res.status(500).json({ requestId, error: error.message });
  }
};

router.get('/partner/verify', partnerApiLimiter, authenticatePartner, handlePartnerVerification);
router.get('/verify', partnerApiLimiter, authenticatePartner, handlePartnerVerification);

// ---------------------------------------------------------------------------
// 3. Partner Usage — last 30 days stats for the authenticated partner
// GET /api/partner/usage  (served when mounted at /api/partner)
// ---------------------------------------------------------------------------
router.get('/usage', partnerApiLimiter, authenticatePartner, async (req, res) => {
  const requestId = getRequestId(req) || 'unknown';
  try {
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const [total, byEndpoint, byDay] = await Promise.all([
      prisma.partnerApiUsageLog.count({
        where: { partnerId: req.partner.id, createdAt: { gte: since } },
      }),
      prisma.partnerApiUsageLog.groupBy({
        by: ['endpoint', 'method'],
        where: { partnerId: req.partner.id, createdAt: { gte: since } },
        _count: { id: true },
        _avg: { responseMs: true },
        orderBy: { _count: { id: 'desc' } },
        take: 20,
      }),
      prisma.$queryRaw`
        SELECT DATE_TRUNC('day', "createdAt") AS day, COUNT(*) AS count
        FROM partner_api_usage_logs
        WHERE "partnerId" = ${req.partner.id}
          AND "createdAt" >= ${since}
        GROUP BY day
        ORDER BY day ASC
      `,
    ]);

    res.json({
      requestId,
      partner: req.partner.partnerName,
      periodDays: 30,
      totalRequests: total,
      topEndpoints: byEndpoint.map((e) => ({
        endpoint: e.endpoint,
        method: e.method,
        count: e._count.id,
        avgResponseMs: Math.round(e._avg.responseMs || 0),
      })),
      dailyCounts: byDay,
    });
  } catch (error) {
    console.error('Partner usage error:', error);
    res.status(500).json({ requestId, error: error.message });
  }
});

export default router;

// Re-export cache invalidation so other routes (e.g. admin revoke) can call it
export { invalidateCertificateCache };
