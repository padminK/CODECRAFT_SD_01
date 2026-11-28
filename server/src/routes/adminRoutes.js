import { Router } from 'express';
import { PrismaClient, RoleName, BatchStatus, CertificateStatus, AccountStatus } from '@prisma/client';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { authenticate, requireStateAdmin } from '../middleware/auth.js';
import { triggerCertificateRevokedNotifications } from '../services/notificationService.js';
import { getQueueStats } from '../queues/jobQueue.js';
import { addCertificateJob } from '../queues/jobQueue.js';
import { invalidateCertificateCache } from '../middleware/cache.js';

const router = Router();
const prisma = new PrismaClient();

// Enforce auth & role for all Admin routes (rejects any non-STATE_ADMIN user)
router.use(authenticate, requireStateAdmin);

/**
 * 1. State Admin Dashboard
 * GET /api/admin/dashboard
 * Complete state-wide overview computed directly from PostgreSQL
 */
router.get('/dashboard', async (req, res) => {
  try {
    const [
      totalCentres,
      totalDistricts,
      totalDistrictOfficers,
      totalQualityOfficers,
      totalBatches,
      pendingAtDo,
      pendingAtQo,
      doReturnedBatches,
      qoReturnedBatches,
      doRejectedBatches,
      qoRejectedBatches,
      approvedBatches,
      totalEligibleCandidates,
      totalIneligibleCandidates,
      totalInvalidCandidates,
      certificatesIssued,
      certificatesRevoked,
      recentAuditLogs,
      recentBatches,
    ] = await Promise.all([
      // Total Training Centres
      prisma.trainingCentre.count({ where: { isActive: true } }),
      // Total Districts
      prisma.district.count({ where: { isActive: true } }),
      // Total District Officers
      prisma.userRole.count({
        where: {
          role: { name: RoleName.DISTRICT_OFFICER },
          user: { status: AccountStatus.ACTIVE },
        },
      }),
      // Total Quality Officers
      prisma.userRole.count({
        where: {
          role: { name: RoleName.QUALITY_OFFICER },
          user: { status: AccountStatus.ACTIVE },
        },
      }),
      // Total Batches
      prisma.batch.count(),
      // Batches pending at DO review
      prisma.batch.count({
        where: {
          status: { in: [BatchStatus.SUBMITTED_TO_DISTRICT, BatchStatus.UNDER_DISTRICT_REVIEW] },
        },
      }),
      // Batches pending at QO review
      prisma.batch.count({
        where: { status: BatchStatus.UNDER_QUALITY_REVIEW },
      }),
      // DO Returned batches
      prisma.batch.count({
        where: { status: BatchStatus.DO_RETURNED },
      }),
      // QO Returned batches
      prisma.batch.count({
        where: { status: BatchStatus.QUALITY_REJECTED },
      }),
      // DO Rejected batches
      prisma.batch.count({
        where: {
          status: { in: [BatchStatus.DO_REJECTED, BatchStatus.DISTRICT_REJECTED] },
        },
      }),
      // QO Rejected batches
      prisma.batch.count({
        where: { status: BatchStatus.QO_REJECTED },
      }),
      // Approved batches
      prisma.batch.count({
        where: {
          status: { in: [BatchStatus.APPROVED_FOR_ISSUANCE, BatchStatus.COMPLETED] },
        },
      }),
      // Total Eligible Candidates
      prisma.batchCandidate.count({
        where: { finalEligibility: 'ELIGIBLE', dataValidationStatus: 'VALID' },
      }),
      // Total Ineligible Candidates
      prisma.batchCandidate.count({
        where: { finalEligibility: 'INELIGIBLE', dataValidationStatus: 'VALID' },
      }),
      // Total Invalid Candidates
      prisma.batchCandidate.count({
        where: { dataValidationStatus: 'INVALID' },
      }),
      // Certificates Issued
      prisma.certificate.count({
        where: { status: CertificateStatus.ISSUED },
      }),
      // Certificates Revoked
      prisma.certificate.count({
        where: { status: CertificateStatus.REVOKED },
      }),
      // Recent Audit Logs
      prisma.auditLog.findMany({
        include: { user: { select: { fullName: true, email: true } } },
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
      // Recent Batches across the state
      prisma.batch.findMany({
        include: {
          course: { select: { title: true, code: true } },
          trainingCentre: { select: { name: true, code: true, district: { select: { name: true } } } },
          _count: { select: { candidates: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 8,
      }),
    ]);

    res.json({
      overview: {
        totalTrainingCentres: totalCentres,
        totalDistricts,
        totalDistrictOfficers,
        totalQualityOfficers,
        totalBatches,
        pendingAtDo,
        pendingAtQo,
        doReturnedBatches,
        qoReturnedBatches,
        doRejectedBatches,
        qoRejectedBatches,
        approvedBatches,
        totalEligibleCandidates,
        totalIneligibleCandidates,
        totalInvalidCandidates,
        certificatesIssued,
        certificatesRevoked,
      },
      recentAuditLogs,
      recentBatches,
    });
  } catch (error) {
    console.error('State Admin Dashboard error:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * 2. State-Wide Batch Management
 * GET /api/admin/batches
 */
router.get('/batches', async (req, res) => {
  try {
    const {
      page = 1,
      limit = 20,
      search,
      status,
      districtId,
      trainingCentreId,
      courseId,
      startDate,
      endDate,
    } = req.query;

    const where = {};

    if (status && status !== 'ALL') {
      where.status = status;
    }

    if (districtId && districtId !== 'ALL') {
      where.trainingCentre = { districtId };
    }

    if (trainingCentreId && trainingCentreId !== 'ALL') {
      where.trainingCentreId = trainingCentreId;
    }

    if (courseId && courseId !== 'ALL') {
      where.courseId = courseId;
    }

    if (startDate) {
      where.startDate = { gte: new Date(startDate) };
    }

    if (endDate) {
      where.endDate = { lte: new Date(endDate) };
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
          course: { select: { id: true, title: true, code: true, durationHours: true } },
          courseRule: { select: { id: true, version: true, minPassingMarks: true, minAttendancePct: true } },
          branch: { select: { id: true, name: true, code: true, city: true } },
          trainingCentre: {
            select: {
              id: true,
              name: true,
              code: true,
              district: { select: { id: true, name: true, code: true } },
            },
          },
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
 * 3. Batch Details for State Admin Inspection
 * GET /api/admin/batches/:id
 */
router.get('/batches/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const batch = await prisma.batch.findUnique({
      where: { id },
      include: {
        course: { include: { rules: { orderBy: { version: 'desc' } } } },
        courseRule: true,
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
        validationErrors: true,
      },
    });

    if (!batch) return res.status(404).json({ error: 'Batch not found.' });
    res.json(batch);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * 4. Certificate Management
 * GET /api/admin/certificates
 */
router.get('/certificates', async (req, res) => {
  try {
    const { page = 1, limit = 20, search, status, batchId } = req.query;

    const where = {};

    if (status && status !== 'ALL') {
      where.status = status;
    }

    if (batchId) {
      where.batchId = batchId;
    }

    if (search) {
      where.OR = [
        { certificateNumber: { contains: String(search), mode: 'insensitive' } },
        { verificationToken: { contains: String(search), mode: 'insensitive' } },
        { batchCandidate: { candidateName: { contains: String(search), mode: 'insensitive' } } },
        { batchCandidate: { candidateEmail: { contains: String(search), mode: 'insensitive' } } },
        { batch: { batchNumber: { contains: String(search), mode: 'insensitive' } } },
      ];
    }

    const skip = (Number(page) - 1) * Number(limit);
    const take = Number(limit);

    const [certificates, total] = await Promise.all([
      prisma.certificate.findMany({
        where,
        include: {
          batchCandidate: {
            select: {
              id: true,
              candidateName: true,
              candidateEmail: true,
              candidatePhone: true,
              attendancePct: true,
              theoryMarks: true,
              practicalMarks: true,
              totalMarks: true,
              grade: true,
              finalEligibility: true,
              dataValidationStatus: true,
            },
          },
          batch: {
            select: {
              id: true,
              batchNumber: true,
              name: true,
              course: { select: { title: true, code: true } },
              trainingCentre: {
                select: {
                  name: true,
                  code: true,
                  district: { select: { name: true } },
                },
              },
            },
          },
        },
        orderBy: { issuedAt: 'desc' },
        skip,
        take,
      }),
      prisma.certificate.count({ where }),
    ]);

    res.json({
      data: certificates,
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
 * 5. Certificate Details
 * GET /api/admin/certificates/:id
 */
router.get('/certificates/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const cert = await prisma.certificate.findUnique({
      where: { id },
      include: {
        batchCandidate: true,
        batch: {
          include: {
            course: true,
            courseRule: true,
            trainingCentre: { include: { district: true } },
          },
        },
        verifications: {
          orderBy: { verifiedAt: 'desc' },
          take: 20,
        },
      },
    });

    if (!cert) return res.status(404).json({ error: 'Certificate not found.' });
    res.json(cert);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * 6. Certificate Revocation
 * POST /api/admin/certificates/:id/revoke
 * Strict revocation: requires reason, stores audit log, public verify reflects REVOKED.
 */
router.post('/certificates/:id/revoke', async (req, res) => {
  try {
    const { id } = req.params;
    const { reason, revocationReason } = req.body;
    const remarks = reason || revocationReason;

    if (!remarks || !remarks.trim()) {
      return res.status(400).json({ error: 'Mandatory revocation reason is required.' });
    }

    const certificate = await prisma.certificate.findUnique({
      where: { id },
      include: { batchCandidate: true, batch: true },
    });

    if (!certificate) {
      return res.status(404).json({ error: 'Certificate not found.' });
    }

    if (certificate.status === CertificateStatus.REVOKED) {
      return res.status(400).json({ error: 'Certificate has already been revoked.' });
    }

    const updatedCertificate = await prisma.$transaction(async (tx) => {
      // 1. Update Certificate status
      const updated = await tx.certificate.update({
        where: { id },
        data: {
          status: CertificateStatus.REVOKED,
          revokedAt: new Date(),
          revocationReason: remarks.trim(),
          revokedBy: req.user.email || req.user.userId,
        },
      });

      // 2. Record Audit Log (BatchCandidate status not updated — REVOKED is not a valid CandidateBatchStatus enum value)
      await tx.auditLog.create({
        data: {
          userId: req.user.userId,
          action: 'CERTIFICATE_REVOKED',
          entityType: 'Certificate',
          entityId: id,
          details: {
            certificateNumber: certificate.certificateNumber,
            candidateName: certificate.batchCandidate?.candidateName,
            batchNumber: certificate.batch?.batchNumber,
            reason: remarks.trim(),
            revokedBy: req.user.email || req.user.userId,
          },
        },
      });

      return updated;
    });

    res.json({
      message: 'Certificate revoked successfully. Status updated across public verification.',
      certificate: updatedCertificate,
    });

    // Fire-and-forget: notify candidate and all State Admins (never block the response)
    setImmediate(() => {
      triggerCertificateRevokedNotifications(id, remarks.trim(), req.user.email || req.user.userId).catch((e) =>
        console.error('[Admin Revoke Notification Error]:', e.message)
      );
    });
  } catch (error) {
    console.error('Certificate revoke error:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * 7. Training Centres Management
 * GET /api/admin/training-centres
 */
router.get('/training-centres', async (req, res) => {
  try {
    const { search, districtId } = req.query;
    const where = {};

    if (districtId && districtId !== 'ALL') {
      where.districtId = districtId;
    }

    if (search) {
      where.OR = [
        { name: { contains: String(search), mode: 'insensitive' } },
        { code: { contains: String(search), mode: 'insensitive' } },
        { accreditationNo: { contains: String(search), mode: 'insensitive' } },
      ];
    }

    const centres = await prisma.trainingCentre.findMany({
      where,
      include: {
        district: true,
        branches: {
          where: { isActive: true },
          select: { id: true, name: true, code: true, city: true },
        },
        _count: { select: { batches: true, staff: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json(centres);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * 8. Training Centre Details
 * GET /api/admin/training-centres/:id
 */
router.get('/training-centres/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const tc = await prisma.trainingCentre.findUnique({
      where: { id },
      include: {
        district: true,
        branches: {
          include: {
            _count: { select: { batches: true, candidates: true } },
          },
        },
        batches: {
          include: {
            course: { select: { title: true, code: true } },
            _count: { select: { candidates: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 15,
        },
        staff: {
          include: {
            user: { select: { id: true, fullName: true, email: true, phone: true, status: true, lastLoginAt: true } },
          },
        },
      },
    });

    if (!tc) return res.status(404).json({ error: 'Training Centre not found.' });
    res.json(tc);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * 9. Create Training Centre
 * POST /api/admin/training-centres
 */
router.post('/training-centres', async (req, res) => {
  try {
    const { name, code, districtId, address, pincode, contactEmail, contactPhone, accreditationNo } = req.body;

    if (!name || !code || !districtId || !accreditationNo) {
      return res.status(400).json({ error: 'Name, code, districtId, and accreditationNo are strictly required.' });
    }

    const district = await prisma.district.findUnique({ where: { id: districtId } });
    if (!district) {
      return res.status(400).json({ error: 'Specified districtId does not exist.' });
    }

    const cleanCode = code.toUpperCase().trim();
    const cleanAccreditation = accreditationNo.trim();

    const existing = await prisma.trainingCentre.findFirst({
      where: { OR: [{ code: cleanCode }, { accreditationNo: cleanAccreditation }] },
    });
    if (existing) {
      return res.status(409).json({ error: 'A Training Centre with this code or accreditation number already exists.' });
    }

    const tc = await prisma.trainingCentre.create({
      data: {
        name: name.trim(),
        code: cleanCode,
        districtId,
        address: address ? address.trim() : 'Central Campus',
        pincode: pincode ? pincode.trim() : '110001',
        contactEmail: contactEmail ? contactEmail.toLowerCase().trim() : `${cleanCode.toLowerCase()}@skillpass.edu`,
        contactPhone: contactPhone ? contactPhone.trim() : '9876543210',
        accreditationNo: cleanAccreditation,
        isActive: true,
      },
      include: { district: true },
    });

    await prisma.auditLog.create({
      data: {
        userId: req.user.userId,
        action: 'TRAINING_CENTRE_CREATED',
        entityType: 'TrainingCentre',
        entityId: tc.id,
        details: { name: tc.name, code: tc.code, district: district.name },
      },
    });

    res.status(201).json({ message: 'Training Centre created successfully', trainingCentre: tc });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * 10. Update Training Centre
 * PATCH /api/admin/training-centres/:id
 */
router.patch('/training-centres/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { name, address, pincode, contactEmail, contactPhone, accreditationNo } = req.body;

    const tc = await prisma.trainingCentre.findUnique({ where: { id } });
    if (!tc) return res.status(404).json({ error: 'Training Centre not found.' });

    const updated = await prisma.trainingCentre.update({
      where: { id },
      data: {
        name: name !== undefined ? name.trim() : undefined,
        address: address !== undefined ? address.trim() : undefined,
        pincode: pincode !== undefined ? pincode.trim() : undefined,
        contactEmail: contactEmail !== undefined ? contactEmail.toLowerCase().trim() : undefined,
        contactPhone: contactPhone !== undefined ? contactPhone.trim() : undefined,
        accreditationNo: accreditationNo !== undefined ? accreditationNo.trim() : undefined,
      },
      include: { district: true },
    });

    res.json({ message: 'Training Centre updated successfully', trainingCentre: updated });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * 11. Toggle Training Centre Status (Activate/Deactivate)
 * PATCH /api/admin/training-centres/:id/status
 */
router.patch('/training-centres/:id/status', async (req, res) => {
  try {
    const { id } = req.params;
    const { isActive } = req.body;

    if (isActive === undefined) {
      return res.status(400).json({ error: 'isActive boolean flag is required.' });
    }

    const tc = await prisma.trainingCentre.findUnique({ where: { id } });
    if (!tc) return res.status(404).json({ error: 'Training Centre not found.' });

    const updated = await prisma.trainingCentre.update({
      where: { id },
      data: { isActive: Boolean(isActive) },
    });

    await prisma.auditLog.create({
      data: {
        userId: req.user.userId,
        action: Boolean(isActive) ? 'TRAINING_CENTRE_ACTIVATED' : 'TRAINING_CENTRE_DEACTIVATED',
        entityType: 'TrainingCentre',
        entityId: id,
        details: { code: tc.code, isActive: Boolean(isActive) },
      },
    });

    res.json({ message: `Training Centre ${Boolean(isActive) ? 'activated' : 'deactivated'} successfully`, trainingCentre: updated });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * 12. District Officers Directory
 * GET /api/admin/district-officers
 */
router.get('/district-officers', async (req, res) => {
  try {
    const officers = await prisma.user.findMany({
      where: {
        userRoles: { some: { role: { name: RoleName.DISTRICT_OFFICER } } },
      },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        status: true,
        lastLoginAt: true,
        createdAt: true,
        districtAssignments: {
          where: { isActive: true },
          include: { district: true },
        },
        _count: {
          select: { batchReviews: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json(officers);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * 13. Create District Officer Account
 * POST /api/admin/district-officers
 */
router.post('/district-officers', async (req, res) => {
  try {
    const { fullName, email, phone, password, districtId } = req.body;

    if (!fullName || !email || !password || !districtId) {
      return res.status(400).json({ error: 'fullName, email, password, and districtId are strictly required.' });
    }

    const district = await prisma.district.findUnique({ where: { id: districtId } });
    if (!district) return res.status(400).json({ error: 'Specified district does not exist.' });

    const cleanEmail = email.toLowerCase().trim();
    const existing = await prisma.user.findUnique({ where: { email: cleanEmail } });
    if (existing) {
      return res.status(409).json({ error: `User with email "${cleanEmail}" already exists.` });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    let doRole = await prisma.role.findFirst({ where: { name: RoleName.DISTRICT_OFFICER } });
    if (!doRole) {
      doRole = await prisma.role.create({
        data: { name: RoleName.DISTRICT_OFFICER, description: 'District Level Verification Officer' },
      });
    }

    const user = await prisma.$transaction(async (tx) => {
      const u = await tx.user.create({
        data: {
          fullName: fullName.trim(),
          email: cleanEmail,
          phone: phone ? phone.trim() : null,
          passwordHash,
          status: AccountStatus.ACTIVE,
          userRoles: { create: { roleId: doRole.id } },
          districtAssignments: {
            create: {
              districtId,
              assignedBy: req.user.userId,
              isActive: true,
            },
          },
        },
        include: {
          districtAssignments: { include: { district: true } },
          userRoles: { include: { role: true } },
        },
      });

      await tx.auditLog.create({
        data: {
          userId: req.user.userId,
          action: 'DISTRICT_OFFICER_CREATED',
          entityType: 'User',
          entityId: u.id,
          details: { email: cleanEmail, district: district.name },
        },
      });

      return u;
    });

    res.status(201).json({ message: 'District Officer created successfully', officer: user });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * 14. Reassign District Officer to Another District
 * PATCH /api/admin/district-officers/:id/district
 */
router.patch('/district-officers/:id/district', async (req, res) => {
  try {
    const { id } = req.params;
    const { districtId } = req.body;

    if (!districtId) {
      return res.status(400).json({ error: 'districtId is required.' });
    }

    const district = await prisma.district.findUnique({ where: { id: districtId } });
    if (!district) return res.status(404).json({ error: 'District not found.' });

    const user = await prisma.user.findUnique({ where: { id } });
    if (!user) return res.status(404).json({ error: 'Officer user not found.' });

    await prisma.$transaction(async (tx) => {
      // Deactivate previous assignments
      await tx.userDistrictAssignment.updateMany({
        where: { userId: id, isActive: true },
        data: { isActive: false },
      });

      // Upsert new assignment
      await tx.userDistrictAssignment.upsert({
        where: { userId_districtId: { userId: id, districtId } },
        update: { isActive: true, assignedBy: req.user.userId },
        create: {
          userId: id,
          districtId,
          assignedBy: req.user.userId,
          isActive: true,
        },
      });

      await tx.auditLog.create({
        data: {
          userId: req.user.userId,
          action: 'DO_DISTRICT_REASSIGNED',
          entityType: 'User',
          entityId: id,
          details: { officerEmail: user.email, newDistrict: district.name },
        },
      });
    });

    res.json({ message: `Officer reassigned to district "${district.name}" successfully.` });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * 15. Toggle District Officer Status (Active/Suspended)
 * PATCH /api/admin/district-officers/:id/status
 */
router.patch('/district-officers/:id/status', async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!status || !Object.values(AccountStatus).includes(status)) {
      return res.status(400).json({ error: `Valid status required: [${Object.values(AccountStatus).join(', ')}]` });
    }

    const updated = await prisma.user.update({
      where: { id },
      data: { status },
    });

    await prisma.auditLog.create({
      data: {
        userId: req.user.userId,
        action: 'DO_STATUS_UPDATED',
        entityType: 'User',
        entityId: id,
        details: { email: updated.email, newStatus: status },
      },
    });

    res.json({ message: `District Officer status updated to ${status}`, user: updated });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * 16. Quality Officers Directory
 * GET /api/admin/quality-officers
 */
router.get('/quality-officers', async (req, res) => {
  try {
    const officers = await prisma.user.findMany({
      where: {
        userRoles: { some: { role: { name: RoleName.QUALITY_OFFICER } } },
      },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        status: true,
        lastLoginAt: true,
        createdAt: true,
        _count: {
          select: { batchReviews: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json(officers);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * 17. Create Quality Officer Account
 * POST /api/admin/quality-officers
 */
router.post('/quality-officers', async (req, res) => {
  try {
    const { fullName, email, phone, password } = req.body;

    if (!fullName || !email || !password) {
      return res.status(400).json({ error: 'fullName, email, and password are strictly required.' });
    }

    const cleanEmail = email.toLowerCase().trim();
    const existing = await prisma.user.findUnique({ where: { email: cleanEmail } });
    if (existing) {
      return res.status(409).json({ error: `User with email "${cleanEmail}" already exists.` });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    let qoRole = await prisma.role.findFirst({ where: { name: RoleName.QUALITY_OFFICER } });
    if (!qoRole) {
      qoRole = await prisma.role.create({
        data: { name: RoleName.QUALITY_OFFICER, description: 'State Quality Assessment Officer' },
      });
    }

    const user = await prisma.$transaction(async (tx) => {
      const u = await tx.user.create({
        data: {
          fullName: fullName.trim(),
          email: cleanEmail,
          phone: phone ? phone.trim() : null,
          passwordHash,
          status: AccountStatus.ACTIVE,
          userRoles: { create: { roleId: qoRole.id } },
        },
        include: { userRoles: { include: { role: true } } },
      });

      await tx.auditLog.create({
        data: {
          userId: req.user.userId,
          action: 'QUALITY_OFFICER_CREATED',
          entityType: 'User',
          entityId: u.id,
          details: { email: cleanEmail },
        },
      });

      return u;
    });

    res.status(201).json({ message: 'Quality Officer created successfully', officer: user });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * 18. Toggle Quality Officer Status (Active/Suspended)
 * PATCH /api/admin/quality-officers/:id/status
 */
router.patch('/quality-officers/:id/status', async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!status || !Object.values(AccountStatus).includes(status)) {
      return res.status(400).json({ error: `Valid status required: [${Object.values(AccountStatus).join(', ')}]` });
    }

    const updated = await prisma.user.update({
      where: { id },
      data: { status },
    });

    await prisma.auditLog.create({
      data: {
        userId: req.user.userId,
        action: 'QO_STATUS_UPDATED',
        entityType: 'User',
        entityId: id,
        details: { email: updated.email, newStatus: status },
      },
    });

    res.json({ message: `Quality Officer status updated to ${status}`, user: updated });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * 19. Course Management Directory
 * GET /api/admin/courses
 */
router.get('/courses', async (req, res) => {
  try {
    const courses = await prisma.course.findMany({
      include: {
        rules: { orderBy: { version: 'desc' } },
        _count: { select: { batches: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json(courses);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * 20. Create Course with Version 1 Rule
 * POST /api/admin/courses
 */
router.post('/courses', async (req, res) => {
  try {
    const {
      code,
      title,
      description,
      durationHours,
      minPassingMarks,
      minAttendancePct,
      hasPractical,
      minTheoryMarks,
      maxTheoryMarks,
      minPracticalMarks,
      maxPracticalMarks,
      maxMarks,
    } = req.body;

    if (!code || !title || !durationHours || minPassingMarks === undefined || minAttendancePct === undefined) {
      return res.status(400).json({
        error: 'Course code, title, duration hours, minimum passing marks, and minimum attendance percentage are strictly required.',
      });
    }

    if (Boolean(hasPractical) && (minPracticalMarks === undefined || minPracticalMarks === null)) {
      return res.status(400).json({
        error: 'When practical assessment is enabled, minimum practical marks threshold is strictly required.',
      });
    }

    const cleanCode = code.toUpperCase().trim();
    const existingCourse = await prisma.course.findUnique({ where: { code: cleanCode } });
    if (existingCourse) {
      return res.status(409).json({ error: `Course with code "${cleanCode}" already exists.` });
    }

    const maxMarksVal = maxMarks !== undefined && maxMarks !== null ? Number(maxMarks) : 100.0;

    const course = await prisma.course.create({
      data: {
        code: cleanCode,
        title: title.trim(),
        description: description ? description.trim() : null,
        durationHours: Number(durationHours),
        minPassingMarks: Number(minPassingMarks),
        minAttendancePct: Number(minAttendancePct),
        hasPractical: Boolean(hasPractical),
        rules: {
          create: {
            version: 1,
            minAttendancePct: Number(minAttendancePct),
            minPassingMarks: Number(minPassingMarks),
            maxMarks: maxMarksVal,
            minTheoryMarks: minTheoryMarks !== undefined && minTheoryMarks !== null ? Number(minTheoryMarks) : null,
            maxTheoryMarks: maxTheoryMarks !== undefined && maxTheoryMarks !== null ? Number(maxTheoryMarks) : null,
            minPracticalMarks: Boolean(hasPractical) && minPracticalMarks !== undefined ? Number(minPracticalMarks) : null,
            maxPracticalMarks: Boolean(hasPractical) && maxPracticalMarks !== undefined ? Number(maxPracticalMarks) : null,
            effectiveFrom: new Date(),
            isActive: true,
          },
        },
      },
      include: { rules: true },
    });

    await prisma.auditLog.create({
      data: {
        userId: req.user.userId,
        action: 'COURSE_CREATED',
        entityType: 'Course',
        entityId: course.id,
        details: { code: course.code, title: course.title, version: 1 },
      },
    });

    res.status(201).json({ message: 'Course and Rule Version 1 created successfully', course });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * 21. Create New Version of Course Rule (Immutable Versioning)
 * POST /api/admin/courses/:id/rules
 * Preserves past versions! Never overwrites old rules applied to existing batches.
 */
router.post('/courses/:id/rules', async (req, res) => {
  try {
    const { id } = req.params;
    const {
      minAttendancePct,
      minPassingMarks,
      maxMarks,
      minTheoryMarks,
      maxTheoryMarks,
      minPracticalMarks,
      maxPracticalMarks,
      requireTrainingCompletion,
    } = req.body;

    if (minAttendancePct === undefined || minPassingMarks === undefined) {
      return res.status(400).json({ error: 'minAttendancePct and minPassingMarks are strictly required.' });
    }

    const course = await prisma.course.findUnique({
      where: { id },
      include: { rules: { orderBy: { version: 'desc' } } },
    });

    if (!course) return res.status(404).json({ error: 'Course not found.' });

    const latestVersion = course.rules.length > 0 ? course.rules[0].version : 0;
    const newVersionNumber = latestVersion + 1;

    const newRule = await prisma.$transaction(async (tx) => {
      // 1. Deactivate previous rules for this course
      await tx.courseRule.updateMany({
        where: { courseId: id, isActive: true },
        data: { isActive: false },
      });

      // 2. Create brand new immutable rule version
      const createdRule = await tx.courseRule.create({
        data: {
          courseId: id,
          version: newVersionNumber,
          minAttendancePct: Number(minAttendancePct),
          minPassingMarks: Number(minPassingMarks),
          maxMarks: maxMarks !== undefined && maxMarks !== null ? Number(maxMarks) : 100.0,
          minTheoryMarks: minTheoryMarks !== undefined && minTheoryMarks !== null ? Number(minTheoryMarks) : null,
          maxTheoryMarks: maxTheoryMarks !== undefined && maxTheoryMarks !== null ? Number(maxTheoryMarks) : null,
          minPracticalMarks: course.hasPractical && minPracticalMarks !== undefined ? Number(minPracticalMarks) : null,
          maxPracticalMarks: course.hasPractical && maxPracticalMarks !== undefined ? Number(maxPracticalMarks) : null,
          requireTrainingCompletion: requireTrainingCompletion !== undefined ? Boolean(requireTrainingCompletion) : true,
          effectiveFrom: new Date(),
          isActive: true,
        },
      });

      // 3. Update course baseline thresholds to match active rule
      await tx.course.update({
        where: { id },
        data: {
          minAttendancePct: Number(minAttendancePct),
          minPassingMarks: Number(minPassingMarks),
        },
      });

      // 4. Audit Log
      await tx.auditLog.create({
        data: {
          userId: req.user.userId,
          action: 'COURSE_RULE_VERSION_CREATED',
          entityType: 'CourseRule',
          entityId: createdRule.id,
          details: { courseCode: course.code, newVersion: newVersionNumber, minPassingMarks, minAttendancePct },
        },
      });

      return createdRule;
    });

    res.status(201).json({
      message: `Course Rule Version ${newVersionNumber} created and activated successfully. Existing batches retain their historical rules.`,
      rule: newRule,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * 22. Toggle Course Rule Active Status
 * PATCH /api/admin/course-rules/:ruleId/status
 */
router.patch('/course-rules/:ruleId/status', async (req, res) => {
  try {
    const { ruleId } = req.params;
    const { isActive } = req.body;

    if (isActive === undefined) {
      return res.status(400).json({ error: 'isActive boolean flag is required.' });
    }

    const rule = await prisma.courseRule.findUnique({ where: { id: ruleId } });
    if (!rule) return res.status(404).json({ error: 'Course Rule not found.' });

    const updated = await prisma.courseRule.update({
      where: { id: ruleId },
      data: { isActive: Boolean(isActive) },
    });

    res.json({ message: `Course Rule v${rule.version} status updated.`, rule: updated });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * 23. Districts List
 * GET /api/admin/districts
 */
router.get('/districts', async (req, res) => {
  try {
    const districts = await prisma.district.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
    });
    res.json(districts);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * 24. Audit Log Inspector with Advanced Filters
 * GET /api/admin/audit-logs
 */
router.get('/audit-logs', async (req, res) => {
  try {
    const { page = 1, limit = 50, action, entityType, userId, startDate, endDate } = req.query;

    const where = {};

    if (action && action !== 'ALL') {
      where.action = action;
    }

    if (entityType && entityType !== 'ALL') {
      where.entityType = entityType;
    }

    if (userId) {
      where.userId = userId;
    }

    if (startDate) {
      where.createdAt = { gte: new Date(startDate) };
    }

    if (endDate) {
      where.createdAt = { ...where.createdAt, lte: new Date(endDate) };
    }

    const skip = (Number(page) - 1) * Number(limit);
    const take = Number(limit);

    const [logs, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        include: { user: { select: { fullName: true, email: true } } },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      prisma.auditLog.count({ where }),
    ]);

    res.json({
      data: logs,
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
 * 25. Create Training Centre User / Administrator
 * POST /api/admin/tc-users
 */
router.post('/tc-users', async (req, res) => {
  try {
    const { fullName, email, phone, password, trainingCentreId, branchId, designation } = req.body;

    if (!fullName || !email || !password || !trainingCentreId) {
      return res.status(400).json({ error: 'fullName, email, password, and trainingCentreId are required.' });
    }

    const tc = await prisma.trainingCentre.findUnique({ where: { id: trainingCentreId } });
    if (!tc) {
      return res.status(404).json({ error: 'Specified Training Centre not found.' });
    }

    if (branchId) {
      const branch = await prisma.trainingCentreBranch.findUnique({ where: { id: branchId } });
      if (!branch || branch.trainingCentreId !== trainingCentreId) {
        return res.status(400).json({ error: 'Specified branch does not belong to this Training Centre.' });
      }
    }

    const cleanEmail = email.toLowerCase().trim();
    const existingUser = await prisma.user.findUnique({ where: { email: cleanEmail } });
    if (existingUser) {
      return res.status(409).json({ error: `User with email "${cleanEmail}" already exists.` });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const tcRole = await prisma.role.findFirst({
      where: { name: { in: [RoleName.TRAINING_CENTRE_ADMIN, RoleName.TRAINING_CENTRE] } },
    });

    const user = await prisma.user.create({
      data: {
        fullName: fullName.trim(),
        email: cleanEmail,
        phone: phone ? phone.trim() : null,
        passwordHash,
        status: AccountStatus.ACTIVE,
        userRoles: tcRole ? { create: { roleId: tcRole.id } } : undefined,
        trainingCentreUsers: {
          create: {
            trainingCentreId,
            branchId: branchId || null,
            designation: designation || 'Centre Officer',
            isPrimaryContact: true,
          },
        },
      },
      include: {
        userRoles: { include: { role: true } },
        trainingCentreUsers: { include: { trainingCentre: true, branch: true } },
      },
    });

    res.status(201).json({
      message: 'Training Centre user created successfully',
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        trainingCentreId,
        trainingCentreName: tc.name,
        branchId: branchId || null,
      },
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * 26. Batch Aggregation Policies
 * GET & POST /api/admin/aggregation-rules
 */
router.get('/aggregation-rules', async (req, res) => {
  try {
    const rules = await prisma.batchAggregationRule.findMany({
      orderBy: { createdAt: 'desc' },
    });
    res.json(rules);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/aggregation-rules', async (req, res) => {
  try {
    const { name, aggregationLevel, minBatchSize, maxBatchSize, allowCrossBranch, courseId, trainingCentreId, description } = req.body;

    if (!name || !aggregationLevel) {
      return res.status(400).json({ error: 'name and aggregationLevel are required.' });
    }

    const validLevels = ['BATCH', 'BRANCH', 'TRAINING_CENTRE', 'COURSE', 'PROGRAMME'];
    if (!validLevels.includes(aggregationLevel)) {
      return res.status(400).json({ error: `aggregationLevel must be one of: ${validLevels.join(', ')}` });
    }

    const rule = await prisma.batchAggregationRule.create({
      data: {
        name: name.trim(),
        aggregationLevel,
        minBatchSize: minBatchSize !== undefined && minBatchSize !== null ? Number(minBatchSize) : null,
        maxBatchSize: maxBatchSize !== undefined && maxBatchSize !== null ? Number(maxBatchSize) : null,
        allowCrossBranch: Boolean(allowCrossBranch),
        courseId: courseId || null,
        trainingCentreId: trainingCentreId || null,
        description: description ? description.trim() : null,
      },
    });

    res.status(201).json({ message: 'Batch aggregation rule configured successfully', rule });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;