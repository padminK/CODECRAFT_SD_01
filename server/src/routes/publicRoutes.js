import { Router } from 'express';
import { PrismaClient, VerificationMethod } from '@prisma/client';
import { authenticatePartner } from '../middleware/auth.js';

const router = Router();
const prisma = new PrismaClient();

/**
 * 1. Public Certificate Verification (No Login Required!)
 * GET /api/public/verify/:token
 * Searches by verification token or certificate number
 */
router.get('/verify/:token', async (req, res) => {
  try {
    const { token } = req.params;

    if (!token) {
      return res.status(400).json({ error: 'Verification token or certificate number is required.' });
    }

    // Look up certificate by token or certificateNumber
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

    res.json({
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
    });
  } catch (error) {
    console.error('Public verify error:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * 2. External Partner API Verification
 * GET /api/partner/verify or GET /api/public/partner/verify
 * Authenticated via X-API-Key header
 */
const handlePartnerVerification = async (req, res) => {
  try {
    const { certificateNumber, token } = req.query;

    if (!certificateNumber && !token) {
      return res.status(400).json({
        error: 'Provide either certificateNumber or token query parameter.',
      });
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
      return res.status(404).json({ verified: false, message: 'Certificate record not found.' });
    }

    // Log partner verification
    await prisma.certificateVerification.create({
      data: {
        certificateId: certificate.id,
        method: VerificationMethod.API_INTEGRATION,
        verifierIp: req.ip,
        verifierUserAgent: `Partner:${req.partner.partnerName}`,
        isAuthentic: certificate.status === 'ISSUED',
      },
    });

    res.json({
      verified: true,
      partner: req.partner.partnerName,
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
    });
  } catch (error) {
    console.error('Partner verify error:', error);
    res.status(500).json({ error: error.message });
  }
};

router.get('/partner/verify', authenticatePartner, handlePartnerVerification);
router.get('/verify', authenticatePartner, handlePartnerVerification);

export default router;

