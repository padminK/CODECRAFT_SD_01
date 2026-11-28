import { Router } from 'express';
import { PrismaClient, BatchStatus } from '@prisma/client';
import { authenticate, requireDistrictOfficer } from '../middleware/auth.js';
import {
  triggerDOApprovedNotifications,
  triggerDOReturnedNotifications,
  triggerDORejectedNotifications,
} from '../services/notificationService.js';

const router = Router();
const prisma = new PrismaClient();

// Enforce auth & role for all DO routes
router.use(authenticate, requireDistrictOfficer);

/**
 * 1. District Officer Dashboard
 * GET /api/do/dashboard
 * Real database statistics scoped to the officer's assigned district
 */
router.get('/dashboard', async (req, res) => {
  try {
    const districtId = req.user.districtId;

    // Build district filter: if officer has assigned district, scope to that district;
    // If STATE_ADMIN is calling, they can see all districts.
    const districtFilter = districtId
      ? { trainingCentre: { districtId } }
      : {};

    const [
      totalBatches,
      pendingDistrictReview,
      underQualityReview,
      approvedBatches,
      returnedBatches,
      rejectedBatches,
      totalCandidates,
      districtCentres,
      recentBatches,
    ] = await Promise.all([
      // Total batches in district
      prisma.batch.count({ where: districtFilter }),
      // Batches waiting for DO review
      prisma.batch.count({
        where: {
          ...districtFilter,
          status: { in: [BatchStatus.SUBMITTED_TO_DISTRICT, BatchStatus.UNDER_DISTRICT_REVIEW] },
        },
      }),
      // Batches in Quality review
      prisma.batch.count({
        where: {
          ...districtFilter,
          status: BatchStatus.UNDER_QUALITY_REVIEW,
        },
      }),
      // Batches approved
      prisma.batch.count({
        where: {
          ...districtFilter,
          status: { in: [BatchStatus.APPROVED_FOR_ISSUANCE, BatchStatus.COMPLETED] },
        },
      }),
      // Batches rejected/returned
      prisma.batch.count({
        where: {
          ...districtFilter,
          status: { in: [BatchStatus.DISTRICT_REJECTED, BatchStatus.DO_RETURNED] },
        },
      }),
      // Batches permanently rejected
      prisma.batch.count({
        where: {
          ...districtFilter,
          status: BatchStatus.DO_REJECTED,
        },
      }),
      // Candidates sum
      prisma.batchCandidate.count({
        where: {
          batch: districtFilter,
        },
      }),
      // Training centres in district
      districtId
        ? prisma.trainingCentre.count({ where: { districtId, isActive: true } })
        : prisma.trainingCentre.count({ where: { isActive: true } }),
      // Recent batches
      prisma.batch.findMany({
        where: districtFilter,
        include: {
          course: { select: { title: true, code: true } },
          trainingCentre: { select: { name: true, code: true } },
        },
        orderBy: { updatedAt: 'desc' },
        take: 8,
      }),
    ]);

    // Fetch district details
    let districtInfo = null;
    if (districtId) {
      districtInfo = await prisma.district.findUnique({
        where: { id: districtId },
        select: { id: true, name: true, code: true, state: true },
      });
    }

    res.json({
      district: districtInfo || { name: 'All State Districts', code: 'ALL' },
      statistics: {
        totalBatches,
        pendingDistrictReview,
        underQualityReview,
        approvedBatches,
        returnedBatches,
        rejectedBatches,
        totalCandidates,
        totalTrainingCentres: districtCentres,
      },
      recentBatches,
    });
  } catch (error) {
    console.error('DO Dashboard error:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * 2. Get Batches for District Review
 * GET /api/do/batches
 */
router.get('/batches', async (req, res) => {
  try {
    const districtId = req.user.districtId;
    const { status, search, page = 1, limit = 20 } = req.query;

    const where = {};
    if (districtId) {
      where.trainingCentre = { districtId };
    }

    if (status && status !== 'ALL') {
      where.status = status;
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
          course: { select: { title: true, code: true } },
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
 * 3. Batch Details for District Officer
 * GET /api/do/batches/:id
 */
router.get('/batches/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const districtId = req.user.districtId;

    const batch = await prisma.batch.findUnique({
      where: { id },
      include: {
        course: { include: { rules: true } },
        branch: true,
        trainingCentre: { include: { district: true } },
        candidates: {
          orderBy: { candidateName: 'asc' },
        },
        approvalHistory: {
          include: { reviewer: { select: { fullName: true, email: true } } },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!batch) {
      return res.status(404).json({ error: 'Batch not found.' });
    }

    // Verify district authorization if officer is district-bound
    if (districtId && batch.trainingCentre.districtId !== districtId) {
      return res.status(403).json({ error: 'Access denied. This batch belongs to a different district.' });
    }

    res.json(batch);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * 4. District Officer Approves Batch -> Advances to Quality Review
 * POST /api/do/batches/:id/approve
 */
router.post('/batches/:id/approve', async (req, res) => {
  try {
    const { id } = req.params;
    const { remarks } = req.body;
    const districtId = req.user.districtId;

    const batch = await prisma.batch.findUnique({
      where: { id },
      include: { trainingCentre: true },
    });

    if (!batch) return res.status(404).json({ error: 'Batch not found.' });
    if (districtId && batch.trainingCentre.districtId !== districtId) {
      return res.status(403).json({ error: 'Unauthorized. Batch belongs to another district.' });
    }

    if (batch.status === BatchStatus.DO_REJECTED) {
      return res.status(400).json({ error: 'Cannot approve a rejected batch.' });
    }

    if (![BatchStatus.SUBMITTED_TO_DISTRICT, BatchStatus.UNDER_DISTRICT_REVIEW].includes(batch.status)) {
      return res.status(400).json({
        error: `Cannot approve batch in status "${batch.status}". It is not in an active review state.`,
      });
    }

    const updatedBatch = await prisma.$transaction(async (tx) => {
      const b = await tx.batch.update({
        where: { id },
        data: {
          status: BatchStatus.UNDER_QUALITY_REVIEW,
        },
      });

      await tx.batchApprovalHistory.create({
        data: {
          batchId: id,
          reviewerId: req.user.userId,
          fromStatus: batch.status,
          toStatus: BatchStatus.UNDER_QUALITY_REVIEW,
          action: 'DISTRICT_OFFICER_APPROVED',
          remarks: remarks ? remarks.trim() : 'Endorsed by District Officer. Forwarded for Quality Audit.',
        },
      });

      await tx.auditLog.create({
        data: {
          userId: req.user.userId,
          action: 'DO_BATCH_ENDORSED',
          entityType: 'Batch',
          entityId: id,
          details: { batchNumber: batch.batchNumber, remarks },
        },
      });

      return b;
    });

    // Notify TC and forward notification to QO
    triggerDOApprovedNotifications(id, req.user, remarks);

    res.json({ message: 'Batch approved and forwarded to Quality Inspection.', batch: updatedBatch });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * 5. District Officer Returns Batch for Correction -> Status: DO_RETURNED
 * POST /api/do/batches/:id/return
 */
router.post('/batches/:id/return', async (req, res) => {
  try {
    const { id } = req.params;
    const { remarks } = req.body;
    const districtId = req.user.districtId;

    if (!remarks || !remarks.trim()) {
      return res.status(400).json({ error: 'Specific remarks or correction reasons are required to return a batch.' });
    }

    const batch = await prisma.batch.findUnique({
      where: { id },
      include: { trainingCentre: true },
    });

    if (!batch) return res.status(404).json({ error: 'Batch not found.' });
    if (districtId && batch.trainingCentre.districtId !== districtId) {
      return res.status(403).json({ error: 'Unauthorized. Batch belongs to another district.' });
    }

    if (![BatchStatus.SUBMITTED_TO_DISTRICT, BatchStatus.UNDER_DISTRICT_REVIEW].includes(batch.status)) {
      return res.status(400).json({
        error: `Cannot return batch in status "${batch.status}". It is not in an active review state.`,
      });
    }

    const updatedBatch = await prisma.$transaction(async (tx) => {
      const b = await tx.batch.update({
        where: { id },
        data: {
          status: BatchStatus.DO_RETURNED,
        },
      });

      await tx.batchApprovalHistory.create({
        data: {
          batchId: id,
          reviewerId: req.user.userId,
          fromStatus: batch.status,
          toStatus: BatchStatus.DO_RETURNED,
          action: 'DISTRICT_OFFICER_RETURNED',
          remarks: remarks.trim(),
        },
      });

      await tx.auditLog.create({
        data: {
          userId: req.user.userId,
          action: 'DO_BATCH_RETURNED',
          entityType: 'Batch',
          entityId: id,
          details: { batchNumber: batch.batchNumber, remarks: remarks.trim() },
        },
      });

      return b;
    });

    // Notify TC of returned batch
    triggerDOReturnedNotifications(id, req.user, remarks);

    res.json({ message: 'Batch returned to Training Centre with correction remarks.', batch: updatedBatch });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * 6. District Officer Rejects Batch Permanently -> Status: DO_REJECTED
 * POST /api/do/batches/:id/reject
 */
router.post('/batches/:id/reject', async (req, res) => {
  try {
    const { id } = req.params;
    const { remarks } = req.body;
    const districtId = req.user.districtId;

    if (!remarks || !remarks.trim()) {
      return res.status(400).json({ error: 'A mandatory rejection reason is required to reject a batch.' });
    }

    const batch = await prisma.batch.findUnique({
      where: { id },
      include: { trainingCentre: true },
    });

    if (!batch) return res.status(404).json({ error: 'Batch not found.' });
    if (districtId && batch.trainingCentre.districtId !== districtId) {
      return res.status(403).json({ error: 'Unauthorized. Batch belongs to another district.' });
    }

    if (batch.status === BatchStatus.DO_REJECTED) {
      return res.status(400).json({ error: 'Duplicate rejection: This batch has already been rejected by the District Officer.' });
    }

    if (![BatchStatus.SUBMITTED_TO_DISTRICT, BatchStatus.UNDER_DISTRICT_REVIEW].includes(batch.status)) {
      return res.status(400).json({
        error: `Cannot reject batch in status "${batch.status}". It is not in an active review state.`,
      });
    }

    const updatedBatch = await prisma.$transaction(async (tx) => {
      const b = await tx.batch.update({
        where: { id },
        data: {
          status: BatchStatus.DO_REJECTED,
        },
      });

      await tx.batchApprovalHistory.create({
        data: {
          batchId: id,
          reviewerId: req.user.userId,
          fromStatus: batch.status,
          toStatus: BatchStatus.DO_REJECTED,
          action: 'DISTRICT_OFFICER_REJECTED',
          remarks: remarks.trim(),
        },
      });

      await tx.auditLog.create({
        data: {
          userId: req.user.userId,
          action: 'DO_BATCH_REJECTED',
          entityType: 'Batch',
          entityId: id,
          details: { batchNumber: batch.batchNumber, remarks: remarks.trim() },
        },
      });

      return b;
    });

    // Notify TC of batch rejection
    triggerDORejectedNotifications(id, req.user, remarks);

    res.json({ message: 'Batch rejected by District Officer.', batch: updatedBatch });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * 6. Training Centres in District Jurisdiction
 * GET /api/do/training-centres
 */
router.get('/training-centres', async (req, res) => {
  try {
    const districtId = req.user.districtId;
    const where = districtId ? { districtId, isActive: true } : { isActive: true };

    const centres = await prisma.trainingCentre.findMany({
      where,
      include: {
        district: true,
        branches: { where: { isActive: true } },
        _count: { select: { batches: true, staff: true } },
      },
      orderBy: { name: 'asc' },
    });

    res.json(centres);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;

