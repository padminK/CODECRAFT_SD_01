import { Router } from 'express';
import { PrismaClient, BatchStatus, CertificateStatus } from '@prisma/client';
import crypto from 'crypto';
import { authenticate, requireQualityOfficer } from '../middleware/auth.js';
import {
  triggerQOApprovedNotifications,
  triggerQOReturnedNotifications,
  triggerQORejectedNotifications,
} from '../services/notificationService.js';

const router = Router();
const prisma = new PrismaClient();

// Enforce auth & role for all QO routes
router.use(authenticate, requireQualityOfficer);

/**
 * 1. Quality Officer Dashboard
 * GET /api/qo/dashboard
 * Real database statistics across batches submitted for quality assessment
 */
router.get('/dashboard', async (req, res) => {
  try {
    const [
      pendingQualityReview,
      approvedForIssuance,
      qualityRejected,
      qualityTerminalRejected,
      totalBatchesAudited,
      eligibleCandidates,
      ineligibleCandidates,
      recentQueue,
    ] = await Promise.all([
      // Batches waiting for quality sign-off
      prisma.batch.count({
        where: { status: BatchStatus.UNDER_QUALITY_REVIEW },
      }),
      // Batches approved
      prisma.batch.count({
        where: { status: { in: [BatchStatus.APPROVED_FOR_ISSUANCE, BatchStatus.COMPLETED] } },
      }),
      // Batches returned by QO
      prisma.batch.count({
        where: { status: BatchStatus.QUALITY_REJECTED },
      }),
      // Batches permanently rejected by QO
      prisma.batch.count({
        where: { status: BatchStatus.QO_REJECTED },
      }),
      // Total batches inspected
      prisma.batch.count({
        where: {
          status: {
            in: [
              BatchStatus.UNDER_QUALITY_REVIEW,
              BatchStatus.APPROVED_FOR_ISSUANCE,
              BatchStatus.QUALITY_REJECTED,
              BatchStatus.QO_REJECTED,
              BatchStatus.COMPLETED,
            ],
          },
        },
      }),
      // Eligible candidates
      prisma.batchCandidate.count({
        where: { status: 'ELIGIBLE_FOR_CERTIFICATE' },
      }),
      // Ineligible candidates
      prisma.batchCandidate.count({
        where: { status: { in: ['ATTENDANCE_FAILED', 'EXAM_FAILED', 'REJECTED'] } },
      }),
      // Active review queue
      prisma.batch.findMany({
        where: {
          status: {
            in: [
              BatchStatus.UNDER_QUALITY_REVIEW,
              BatchStatus.QUALITY_REJECTED,
              BatchStatus.QO_REJECTED,
              BatchStatus.APPROVED_FOR_ISSUANCE,
            ],
          },
        },
        include: {
          course: { select: { title: true, code: true } },
          trainingCentre: { select: { name: true, code: true, district: { select: { name: true } } } },
          _count: { select: { candidates: true } },
        },
        orderBy: { updatedAt: 'desc' },
        take: 8,
      }),
    ]);

    res.json({
      statistics: {
        pendingQualityReview,
        approvedForIssuance,
        qualityRejected,
        qualityTerminalRejected,
        totalBatchesAudited,
        eligibleCandidates,
        ineligibleCandidates,
      },
      recentQueue,
    });
  } catch (error) {
    console.error('QO Dashboard error:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * 2. Get Batches for Quality Review
 * GET /api/qo/batches
 */
router.get('/batches', async (req, res) => {
  try {
    const { status, search, page = 1, limit = 20 } = req.query;

    const where = {};
    if (status && status !== 'ALL') {
      where.status = status;
    } else {
      // Default to review relevant statuses
      where.status = {
        in: [
          BatchStatus.UNDER_QUALITY_REVIEW,
          BatchStatus.APPROVED_FOR_ISSUANCE,
          BatchStatus.QUALITY_REJECTED,
          BatchStatus.QO_REJECTED,
        ],
      };
    }

    if (search) {
      where.OR = [
        { name: { contains: String(search), mode: 'insensitive' } },
        { batchNumber: { contains: String(search), mode: 'insensitive' } },
        { trainingCentre: { name: { contains: String(search), mode: 'insensitive' } } },
        { course: { title: { contains: String(search), mode: 'insensitive' } } },
      ];
    }

    const skip = (Number(page) - 1) * Number(limit);
    const take = Number(limit);

    const [batches, total] = await Promise.all([
      prisma.batch.findMany({
        where,
        include: {
          course: { select: { title: true, code: true, minPassingMarks: true, minAttendancePct: true } },
          branch: { select: { id: true, name: true, code: true } },
          trainingCentre: { select: { name: true, code: true, district: { select: { name: true } } } },
          _count: { select: { candidates: true } },
        },
        orderBy: { updatedAt: 'desc' },
        skip,
        take,
      }),
      prisma.batch.count({ where }),
    ]);

    res.json({
      data: batches,
      pagination: {
        total,
        page: Number(page),
        limit: take,
        totalPages: Math.ceil(total / take),
      },
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * 3. Batch Details for Quality Audit
 * GET /api/qo/batches/:id
 */
router.get('/batches/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const batch = await prisma.batch.findUnique({
      where: { id },
      include: {
        course: { include: { rules: true } },
        branch: true,
        trainingCentre: { include: { district: true } },
        candidates: {
          orderBy: { candidateName: 'asc' },
          include: { certificate: true },
        },
        approvalHistory: {
          include: { reviewer: { select: { fullName: true, email: true } } },
          orderBy: { createdAt: 'desc' },
        },
        validationErrors: {
          take: 50,
        },
      },
    });

    if (!batch) return res.status(404).json({ error: 'Batch not found.' });

    res.json(batch);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * 4. Quality Officer Approves Batch -> Advances to APPROVED_FOR_ISSUANCE
 * Generates verified certificate records for eligible candidates!
 * POST /api/qo/batches/:id/approve
 */
router.post('/batches/:id/approve', async (req, res) => {
  try {
    const { id } = req.params;
    const { remarks } = req.body;

    const batch = await prisma.batch.findUnique({
      where: { id },
      include: {
        course: true,
        trainingCentre: true,
        candidates: true,
      },
    });

    if (!batch) return res.status(404).json({ error: 'Batch not found.' });

    if (batch.status !== BatchStatus.UNDER_QUALITY_REVIEW) {
      return res.status(400).json({
        error: `Batch must be in UNDER_QUALITY_REVIEW status to be approved. Current: ${batch.status}`,
      });
    }

    const eligibleCandidates = batch.candidates.filter(
      (c) => c.finalEligibility === 'ELIGIBLE' && c.dataValidationStatus === 'VALID'
    );

    const updatedBatch = await prisma.$transaction(async (tx) => {
      // 1. Advance batch status atomically
      const updateResult = await tx.batch.updateMany({
        where: {
          id,
          status: BatchStatus.UNDER_QUALITY_REVIEW,
        },
        data: {
          status: BatchStatus.APPROVED_FOR_ISSUANCE,
        },
      });

      if (updateResult.count === 0) {
        const conflictErr = new Error('CONCURRENT_CONFLICT: Batch is no longer in UNDER_QUALITY_REVIEW status.');
        conflictErr.statusCode = 409;
        throw conflictErr;
      }

      // Fetch latest batch record for response
      const b = await tx.batch.findUnique({ where: { id } });

      // 2. Issue certificates exclusively for eligible candidates if not already issued
      for (const candidate of eligibleCandidates) {
        if (candidate.finalEligibility !== 'ELIGIBLE' || candidate.dataValidationStatus !== 'VALID') {
          continue; // Defense in depth: strictly ignore any ineligible or invalid candidate
        }

        const existingCert = await tx.certificate.findUnique({
          where: { batchCandidateId: candidate.id },
        });

        if (!existingCert) {
          const certNumber = `SKP-${new Date().getFullYear()}-${candidate.candidateName.slice(0, 3).toUpperCase()}-${Math.floor(100000 + Math.random() * 900000)}`;
          const verificationToken = `vtok-${crypto.randomBytes(12).toString('hex')}`;
          const hashPayload = `${certNumber}|${candidate.candidateEmail}|${batch.id}|${candidate.totalMarks}`;
          const uniqueHash = crypto.createHash('sha256').update(hashPayload).digest('hex');

          await tx.certificate.create({
            data: {
              batchId: batch.id,
              batchCandidateId: candidate.id,
              certificateNumber: certNumber,
              verificationToken,
              uniqueHash,
              status: CertificateStatus.ISSUED,
              qrCodeUrl: `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=https://skillpass.gov.in/verify/${verificationToken}`,
              pdfUrl: `/certificates/${certNumber}.pdf`,
            },
          });

          // Mark candidate status certified
          await tx.batchCandidate.update({
            where: { id: candidate.id },
            data: { status: 'CERTIFIED', isApproved: true },
          });
        }
      }

      // 3. Record approval history
      await tx.batchApprovalHistory.create({
        data: {
          batchId: id,
          reviewerId: req.user.userId,
          fromStatus: BatchStatus.UNDER_QUALITY_REVIEW,
          toStatus: BatchStatus.APPROVED_FOR_ISSUANCE,
          action: 'QUALITY_OFFICER_APPROVED',
          remarks: remarks || `Quality audit passed. ${eligibleCandidates.length} certificates approved for issuance.`,
        },
      });

      // 4. Audit log
      await tx.auditLog.create({
        data: {
          userId: req.user.userId,
          action: 'QO_BATCH_AUDIT_PASSED',
          entityType: 'Batch',
          entityId: id,
          details: { batchNumber: batch.batchNumber, eligibleIssued: eligibleCandidates.length },
        },
      });

      return b;
    });

    // Fire-and-forget: notify TC, candidates, and State Admin — never block the HTTP response
    setImmediate(async () => {
      try {
        const issuedCerts = await prisma.certificate.findMany({ where: { batchId: id } });
        await triggerQOApprovedNotifications(id, req.user, issuedCerts, remarks || '');
      } catch (notifErr) {
        console.error('[QO Approve Notification Error]:', notifErr.message);
      }
    });

    res.json({
      message: 'Quality audit approved. Batch is signed and certificates are issued.',
      batch: updatedBatch,
      certificatesIssued: eligibleCandidates.length,
    });
  } catch (error) {
    if (error.statusCode === 409 || (error.message && error.message.includes('CONCURRENT_CONFLICT'))) {
      return res.status(409).json({ error: 'Conflict: Batch is not in UNDER_QUALITY_REVIEW or has already been transitioned.' });
    }
    console.error('QO approve error:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * 5. Quality Officer Returns Batch -> Returns with inspection findings for TC correction
 * POST /api/qo/batches/:id/return
 */
router.post('/batches/:id/return', async (req, res) => {
  try {
    const { id } = req.params;
    const { remarks } = req.body;

    if (!remarks || !remarks.trim()) {
      return res.status(400).json({ error: 'Remarks explaining quality audit discrepancy are required.' });
    }

    const batch = await prisma.batch.findUnique({
      where: { id },
    });

    if (!batch) return res.status(404).json({ error: 'Batch not found.' });

    if (batch.status !== BatchStatus.UNDER_QUALITY_REVIEW) {
      return res.status(400).json({
        error: `Batch must be in UNDER_QUALITY_REVIEW status to be returned. Current: ${batch.status}`,
      });
    }

    const updatedBatch = await prisma.$transaction(async (tx) => {
      const updateResult = await tx.batch.updateMany({
        where: {
          id,
          status: BatchStatus.UNDER_QUALITY_REVIEW,
        },
        data: {
          status: BatchStatus.QUALITY_REJECTED,
        },
      });

      if (updateResult.count === 0) {
        const conflictErr = new Error('CONCURRENT_CONFLICT: Batch is no longer in UNDER_QUALITY_REVIEW status.');
        conflictErr.statusCode = 409;
        throw conflictErr;
      }

      const b = await tx.batch.findUnique({ where: { id } });

      await tx.batchApprovalHistory.create({
        data: {
          batchId: id,
          reviewerId: req.user.userId,
          fromStatus: BatchStatus.UNDER_QUALITY_REVIEW,
          toStatus: BatchStatus.QUALITY_REJECTED,
          action: 'QUALITY_OFFICER_RETURNED',
          remarks: remarks.trim(),
        },
      });

      await tx.auditLog.create({
        data: {
          userId: req.user.userId,
          action: 'QO_BATCH_RETURNED',
          entityType: 'Batch',
          entityId: id,
          details: { batchNumber: batch.batchNumber, remarks: remarks.trim() },
        },
      });

      return b;
    });

    // Fire-and-forget: notify TC about quality return
    setImmediate(() => {
      triggerQOReturnedNotifications(id, req.user, remarks.trim()).catch((e) =>
        console.error('[QO Return Notification Error]:', e.message)
      );
    });

    res.json({ message: 'Batch returned with Quality Audit findings.', batch: updatedBatch });
  } catch (error) {
    if (error.statusCode === 409 || (error.message && error.message.includes('CONCURRENT_CONFLICT'))) {
      return res.status(409).json({ error: 'Conflict: Batch is not in UNDER_QUALITY_REVIEW or has already been transitioned.' });
    }
    console.error('QO return error:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * 6. Quality Officer Rejects Batch Permanently -> Terminal Rejection
 * POST /api/qo/batches/:id/reject
 */
router.post('/batches/:id/reject', async (req, res) => {
  try {
    const { id } = req.params;
    const { remarks } = req.body;

    if (!remarks || !remarks.trim()) {
      return res.status(400).json({ error: 'Mandatory rejection remarks explaining audit failure are required.' });
    }

    const batch = await prisma.batch.findUnique({
      where: { id },
    });

    if (!batch) return res.status(404).json({ error: 'Batch not found.' });

    if (batch.status !== BatchStatus.UNDER_QUALITY_REVIEW) {
      return res.status(400).json({
        error: `Batch must be in UNDER_QUALITY_REVIEW status to be rejected. Current: ${batch.status}`,
      });
    }

    const updatedBatch = await prisma.$transaction(async (tx) => {
      const updateResult = await tx.batch.updateMany({
        where: {
          id,
          status: BatchStatus.UNDER_QUALITY_REVIEW,
        },
        data: {
          status: BatchStatus.QO_REJECTED,
        },
      });

      if (updateResult.count === 0) {
        const conflictErr = new Error('CONCURRENT_CONFLICT: Batch is no longer in UNDER_QUALITY_REVIEW status.');
        conflictErr.statusCode = 409;
        throw conflictErr;
      }

      const b = await tx.batch.findUnique({ where: { id } });

      await tx.batchApprovalHistory.create({
        data: {
          batchId: id,
          reviewerId: req.user.userId,
          fromStatus: BatchStatus.UNDER_QUALITY_REVIEW,
          toStatus: BatchStatus.QO_REJECTED,
          action: 'QUALITY_OFFICER_REJECTED',
          remarks: remarks.trim(),
        },
      });

      await tx.auditLog.create({
        data: {
          userId: req.user.userId,
          action: 'QO_BATCH_TERMINAL_REJECTED',
          entityType: 'Batch',
          entityId: id,
          details: { batchNumber: batch.batchNumber, remarks: remarks.trim() },
        },
      });

      return b;
    });

    // Fire-and-forget: notify TC about terminal quality rejection
    setImmediate(() => {
      triggerQORejectedNotifications(id, req.user, remarks.trim()).catch((e) =>
        console.error('[QO Reject Notification Error]:', e.message)
      );
    });

    res.json({ message: 'Batch permanently rejected by Quality Officer.', batch: updatedBatch });
  } catch (error) {
    if (error.statusCode === 409 || (error.message && error.message.includes('CONCURRENT_CONFLICT'))) {
      return res.status(409).json({ error: 'Conflict: Batch is not in UNDER_QUALITY_REVIEW or has already been transitioned.' });
    }
    console.error('QO reject error:', error);
    res.status(500).json({ error: error.message });
  }
});

export default router;

