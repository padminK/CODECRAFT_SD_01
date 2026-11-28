import { Router } from 'express';
import { PrismaClient, BatchStatus, CandidateBatchStatus } from '@prisma/client';
import { authenticate, requireTrainingCentre } from '../middleware/auth.js';
import { uploadSpreadsheet } from '../middleware/upload.js';
import { parseSpreadsheet, validateCandidateRows } from '../services/validationService.js';
import { triggerBatchSubmittedNotifications } from '../services/notificationService.js';
import fs from 'fs';

const router = Router();
const prisma = new PrismaClient();

// Enforce authentication & Training Centre role for all TC routes
router.use(authenticate, requireTrainingCentre);

// =========================================================================
// MODULE 2: TC DASHBOARD
// GET /api/tc/dashboard
// =========================================================================
router.get('/dashboard', async (req, res) => {
  try {
    const trainingCentreId = req.user.trainingCentreId;
    const { branchId, courseId, status } = req.query;

    const batchWhere = {
      trainingCentreId,
      ...(branchId ? { branchId } : {}),
      ...(courseId ? { courseId } : {}),
      ...(status && status !== 'ALL'
        ? status === 'PENDING'
          ? {
              status: {
                in: [
                  BatchStatus.SUBMITTED_TO_DISTRICT,
                  BatchStatus.UNDER_QUALITY_REVIEW,
                  BatchStatus.UNDER_DISTRICT_REVIEW,
                ],
              },
            }
          : status === 'RETURNED'
          ? { status: { in: [BatchStatus.QUALITY_REJECTED, BatchStatus.DISTRICT_REJECTED, BatchStatus.DO_RETURNED] } }
          : status === 'REJECTED'
          ? { status: { in: [BatchStatus.DO_REJECTED, BatchStatus.QO_REJECTED] } }
          : status === 'APPROVED'
          ? { status: { in: [BatchStatus.APPROVED_FOR_ISSUANCE, BatchStatus.COMPLETED] } }
          : { status }
        : {}),
    };

    // All active branches for this Training Centre
    const branches = await prisma.trainingCentreBranch.findMany({
      where: { trainingCentreId, isActive: true },
      include: {
        batches: {
          select: {
            id: true,
            status: true,
            totalCandidates: true,
            passedCandidates: true,
            ineligibleCandidates: true,
            invalidCandidates: true,
          },
        },
        _count: { select: { batches: true, candidates: true } },
      },
      orderBy: { name: 'asc' },
    });

    // Batches matching current scope
    const batches = await prisma.batch.findMany({
      where: batchWhere,
      include: {
        course: { select: { title: true, code: true } },
        branch: { select: { id: true, name: true, code: true, city: true } },
        candidates: { select: { id: true, isApproved: true, status: true, finalEligibility: true, dataValidationStatus: true } },
        approvalHistory: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
      orderBy: { createdAt: 'desc' },
    });

    const totalBatches = batches.length;
    const draftBatches = batches.filter((b) => b.status === BatchStatus.DRAFT || b.status === BatchStatus.DATA_UPLOADED).length;
    const submittedBatches = batches.filter((b) =>
      [
        BatchStatus.SUBMITTED_TO_DISTRICT,
        BatchStatus.UNDER_QUALITY_REVIEW,
        BatchStatus.QUALITY_APPROVED,
        BatchStatus.UNDER_DISTRICT_REVIEW,
      ].includes(b.status)
    ).length;
    const pendingDistrictApproval = batches.filter((b) =>
      [BatchStatus.SUBMITTED_TO_DISTRICT, BatchStatus.UNDER_DISTRICT_REVIEW].includes(b.status)
    ).length;
    const approvedBatches = batches.filter((b) =>
      [BatchStatus.APPROVED_FOR_ISSUANCE, BatchStatus.COMPLETED].includes(b.status)
    ).length;
    const returnedBatches = batches.filter((b) =>
      [BatchStatus.QUALITY_REJECTED, BatchStatus.DISTRICT_REJECTED, BatchStatus.DO_RETURNED].includes(b.status)
    ).length;
    const rejectedBatches = batches.filter((b) => [BatchStatus.DO_REJECTED, BatchStatus.QO_REJECTED].includes(b.status)).length;

    // Real database-driven candidate counts
    let totalCandidates = 0;
    let candidatesEligible = 0;
    let candidatesIneligible = 0;
    let candidatesInvalid = 0;

    batches.forEach((b) => {
      totalCandidates += b.candidates.length;
      b.candidates.forEach((c) => {
        if (c.dataValidationStatus === 'INVALID' || c.finalEligibility === 'INVALID') {
          candidatesInvalid += 1;
        } else if (c.finalEligibility === 'ELIGIBLE' || c.isApproved || c.status === CandidateBatchStatus.ELIGIBLE_FOR_CERTIFICATE) {
          candidatesEligible += 1;
        } else {
          candidatesIneligible += 1;
        }
      });
    });

    const branchBreakdown = branches.map((br) => {
      const bBatches = br.batches;
      const bTotal = bBatches.reduce((acc, cur) => acc + cur.totalCandidates, 0);
      const bEligible = bBatches.reduce((acc, cur) => acc + cur.passedCandidates, 0);
      const bIneligible = bBatches.reduce((acc, cur) => acc + cur.ineligibleCandidates, 0);
      const bInvalid = bBatches.reduce((acc, cur) => acc + cur.invalidCandidates, 0);
      const bApproved = bBatches.filter((bt) =>
        [BatchStatus.APPROVED_FOR_ISSUANCE, BatchStatus.COMPLETED].includes(bt.status)
      ).length;
      const bPending = bBatches.filter((bt) =>
        [BatchStatus.SUBMITTED_TO_DISTRICT, BatchStatus.UNDER_QUALITY_REVIEW, BatchStatus.UNDER_DISTRICT_REVIEW].includes(bt.status)
      ).length;

      return {
        id: br.id,
        name: br.name,
        code: br.code,
        city: br.city,
        totalBatches: bBatches.length,
        totalCandidates: bTotal,
        eligibleCandidates: bEligible,
        ineligibleCandidates: bIneligible,
        invalidCandidates: bInvalid,
        approvedBatches: bApproved,
        pendingBatches: bPending,
      };
    });

    const recentBatches = batches.slice(0, 10).map((b) => ({
      id: b.id,
      batchNumber: b.batchNumber,
      name: b.name,
      courseTitle: b.course.title,
      courseCode: b.course.code,
      branchId: b.branchId,
      branchName: b.branch?.name || null,
      branchCode: b.branch?.code || null,
      startDate: b.startDate,
      endDate: b.endDate,
      status: b.status,
      totalCandidates: b.candidates.length,
      passedCandidates: b.passedCandidates,
      ineligibleCandidates: b.ineligibleCandidates,
      invalidCandidates: b.invalidCandidates,
      latestRemarks: b.approvalHistory[0]?.remarks || null,
      updatedAt: b.updatedAt,
    }));

    const recentHistory = await prisma.batchApprovalHistory.findMany({
      where: { batch: { trainingCentreId } },
      include: {
        batch: { select: { name: true, batchNumber: true, branchId: true } },
        reviewer: { select: { fullName: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 6,
    });

    res.json({
      stats: {
        totalBranches: branches.length,
        totalBatches,
        totalCandidates,
        draftBatches,
        submittedBatches,
        pendingApprovals: submittedBatches,
        pendingDistrictApproval,
        approvedBatches,
        returnedBatches,
        rejectedBatches,
        candidatesEligible,
        eligibleCandidates: candidatesEligible,
        candidatesIneligible,
        ineligibleCandidates: candidatesIneligible,
        candidatesInvalid,
        invalidCandidates: candidatesInvalid,
      },
      branches: branchBreakdown,
      recentBatches,
      recentActivity: recentHistory.map((h) => ({
        id: h.id,
        batchName: h.batch.name,
        batchNumber: h.batch.batchNumber,
        action: h.action,
        fromStatus: h.fromStatus,
        toStatus: h.toStatus,
        remarks: h.remarks,
        reviewerName: h.reviewer?.fullName,
        createdAt: h.createdAt,
      })),
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// =========================================================================
// MODULE 2B: BRANCH MANAGEMENT
// =========================================================================

// GET /api/tc/branches - List branches for authenticated Training Centre
router.get('/branches', async (req, res) => {
  try {
    const trainingCentreId = req.user.trainingCentreId;

    const branches = await prisma.trainingCentreBranch.findMany({
      where: { trainingCentreId, isActive: true },
      include: {
        batches: {
          select: {
            id: true,
            status: true,
            totalCandidates: true,
            passedCandidates: true,
            ineligibleCandidates: true,
            invalidCandidates: true,
          },
        },
        _count: { select: { batches: true, candidates: true } },
      },
      orderBy: { name: 'asc' },
    });

    const formatted = branches.map((b) => {
      const totalCandidates = b.batches.reduce((sum, bt) => sum + bt.totalCandidates, 0);
      const eligibleCandidates = b.batches.reduce((sum, bt) => sum + bt.passedCandidates, 0);
      const ineligibleCandidates = b.batches.reduce((sum, bt) => sum + bt.ineligibleCandidates, 0);
      const invalidCandidates = b.batches.reduce((sum, bt) => sum + bt.invalidCandidates, 0);
      const approvedBatches = b.batches.filter((bt) =>
        [BatchStatus.APPROVED_FOR_ISSUANCE, BatchStatus.COMPLETED].includes(bt.status)
      ).length;
      const pendingBatches = b.batches.filter((bt) =>
        [BatchStatus.SUBMITTED_TO_DISTRICT, BatchStatus.UNDER_QUALITY_REVIEW, BatchStatus.UNDER_DISTRICT_REVIEW].includes(bt.status)
      ).length;

      return {
        id: b.id,
        trainingCentreId: b.trainingCentreId,
        name: b.name,
        code: b.code,
        address: b.address,
        city: b.city,
        contactEmail: b.contactEmail,
        contactPhone: b.contactPhone,
        isActive: b.isActive,
        createdAt: b.createdAt,
        totalBatches: b.batches.length,
        totalCandidates,
        eligibleCandidates,
        ineligibleCandidates,
        invalidCandidates,
        approvedBatches,
        pendingBatches,
      };
    });

    res.json(formatted);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/tc/branches - Create new branch for authenticated Training Centre
router.post('/branches', async (req, res) => {
  try {
    const trainingCentreId = req.user.trainingCentreId;
    const { name, code, address, city, contactEmail, contactPhone } = req.body;

    if (!name || !code) {
      return res.status(400).json({ error: 'Branch name and branch code are required.' });
    }

    const cleanCode = code.toUpperCase().trim();

    const existing = await prisma.trainingCentreBranch.findUnique({
      where: {
        trainingCentreId_code: {
          trainingCentreId,
          code: cleanCode,
        },
      },
    });

    if (existing) {
      return res.status(409).json({ error: `Branch with code "${cleanCode}" already exists in your Training Centre.` });
    }

    const branch = await prisma.trainingCentreBranch.create({
      data: {
        trainingCentreId,
        name: name.trim(),
        code: cleanCode,
        address: address ? address.trim() : null,
        city: city ? city.trim() : null,
        contactEmail: contactEmail ? contactEmail.toLowerCase().trim() : null,
        contactPhone: contactPhone ? contactPhone.trim() : null,
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: req.user.userId,
        action: 'BRANCH_CREATED',
        entityType: 'TrainingCentreBranch',
        entityId: branch.id,
        details: { name: branch.name, code: branch.code, trainingCentreId },
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
      },
    });

    res.status(201).json(branch);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/tc/branches/:branchId - Single branch details with ownership enforcement
router.get('/branches/:branchId', async (req, res) => {
  try {
    const { branchId } = req.params;
    const trainingCentreId = req.user.trainingCentreId;

    const branch = await prisma.trainingCentreBranch.findUnique({
      where: { id: branchId },
      include: {
        batches: {
          include: {
            course: { select: { title: true, code: true } },
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!branch) {
      return res.status(404).json({ error: 'Branch not found.' });
    }

    if (branch.trainingCentreId !== trainingCentreId) {
      return res.status(403).json({ error: 'Forbidden: You do not have authorization to view this branch.' });
    }

    res.json(branch);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// PUT /api/tc/branches/:branchId - Update branch details
router.put('/branches/:branchId', async (req, res) => {
  try {
    const { branchId } = req.params;
    const trainingCentreId = req.user.trainingCentreId;
    const { name, address, city, contactEmail, contactPhone } = req.body;

    const branch = await prisma.trainingCentreBranch.findUnique({
      where: { id: branchId },
    });

    if (!branch) {
      return res.status(404).json({ error: 'Branch not found.' });
    }

    if (branch.trainingCentreId !== trainingCentreId) {
      return res.status(403).json({ error: 'Forbidden: You do not have authorization to update this branch.' });
    }

    const updated = await prisma.trainingCentreBranch.update({
      where: { id: branchId },
      data: {
        name: name ? name.trim() : undefined,
        address: address !== undefined ? address : undefined,
        city: city !== undefined ? city : undefined,
        contactEmail: contactEmail ? contactEmail.toLowerCase().trim() : undefined,
        contactPhone: contactPhone !== undefined ? contactPhone : undefined,
      },
    });

    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// =========================================================================
// MODULE 3: COURSE MANAGEMENT
// GET /api/tc/courses
// =========================================================================
router.get('/courses', async (req, res) => {
  try {
    const courses = await prisma.course.findMany({
      where: { isActive: true },
      include: {
        rules: {
          where: { isActive: true },
          orderBy: { version: 'desc' },
          take: 1,
        },
      },
      orderBy: { title: 'asc' },
    });

    const formatted = courses.map((c) => {
      const activeRule = c.rules && c.rules.length > 0 ? c.rules[0] : null;

      return {
        id: c.id,
        title: c.title,
        name: c.title,
        code: c.code,
        durationHours: c.durationHours,
        duration: `${c.durationHours} Hours`,
        level: c.level,
        hasActiveRule: Boolean(activeRule),
        currentRuleVersion: activeRule ? activeRule.version : null,
        attendanceRequirement: activeRule && activeRule.minAttendancePct !== null ? Number(activeRule.minAttendancePct) : null,
        minPassingMarks: activeRule && activeRule.minPassingMarks !== null ? Number(activeRule.minPassingMarks) : null,
        minTheoryMarks: activeRule && activeRule.minTheoryMarks !== null ? Number(activeRule.minTheoryMarks) : null,
        maxTheoryMarks: activeRule && activeRule.maxTheoryMarks !== null ? Number(activeRule.maxTheoryMarks) : null,
        minPracticalMarks: activeRule && activeRule.minPracticalMarks !== null ? Number(activeRule.minPracticalMarks) : null,
        maxPracticalMarks: activeRule && activeRule.maxPracticalMarks !== null ? Number(activeRule.maxPracticalMarks) : null,
        maxMarks: activeRule && activeRule.maxMarks !== null ? Number(activeRule.maxMarks) : null,
        requiresDob: activeRule ? Boolean(activeRule.requiresDob) : false,
        requireTrainingCompletion: activeRule ? Boolean(activeRule.requireTrainingCompletion) : true,
        hasPractical: c.hasPractical,
      };
    });

    res.json(formatted);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * Strict database course-rule validator.
 * If rule is missing, inactive, or incomplete, halts evaluation and returns clear configuration error.
 */
function resolveAndValidateCourseRule(batch, res) {
  const courseRule = batch.courseRule || (batch.course?.rules && batch.course.rules.length > 0 ? batch.course.rules[0] : null);

  if (!courseRule || courseRule.isActive === false) {
    res.status(400).json({
      error: `Configuration Error: Course "${batch.course?.title || 'Unknown'}" does not have an active approved versioned rule configured in the database. Contact State Administrator to configure course rules before evaluating candidates.`,
    });
    return null;
  }

  if (
    courseRule.minAttendancePct === null || courseRule.minAttendancePct === undefined || isNaN(Number(courseRule.minAttendancePct)) ||
    courseRule.minPassingMarks === null || courseRule.minPassingMarks === undefined || isNaN(Number(courseRule.minPassingMarks)) ||
    courseRule.maxMarks === null || courseRule.maxMarks === undefined || isNaN(Number(courseRule.maxMarks))
  ) {
    res.status(400).json({
      error: `Configuration Error: Course rule (version ${courseRule.version}) for "${batch.course?.title}" is incomplete in the database. Attendance percentage, passing marks, and maximum marks thresholds must be configured.`,
    });
    return null;
  }

  if (batch.course?.hasPractical && (courseRule.minPracticalMarks === null || courseRule.minPracticalMarks === undefined || isNaN(Number(courseRule.minPracticalMarks)))) {
    res.status(400).json({
      error: `Configuration Error: Course "${batch.course?.title}" has practical assessment enabled, but practical minimum marks threshold is not configured in rule version ${courseRule.version}.`,
    });
    return null;
  }

  return courseRule;
}

// =========================================================================
// MODULE 4: BATCH CREATION
// POST /api/tc/batches
// =========================================================================
router.post('/batches', async (req, res) => {
  try {
    const trainingCentreId = req.user.trainingCentreId;
    const { name, courseId, startDate, endDate, description, branchId } = req.body;

    if (!name || !courseId || !startDate || !endDate) {
      return res.status(400).json({ error: 'Please provide batch name, courseId, start date and end date.' });
    }

    if (new Date(endDate) <= new Date(startDate)) {
      return res.status(400).json({ error: 'Batch end date must be strictly after start date.' });
    }

    // 1. Verify course exists and is active
    const course = await prisma.course.findUnique({
      where: { id: courseId },
      include: {
        rules: {
          where: { isActive: true },
          orderBy: { version: 'desc' },
          take: 1,
        },
      },
    });

    if (!course || !course.isActive) {
      return res.status(404).json({ error: 'Selected course is invalid or inactive.' });
    }

    const applicableRule = course.rules[0];

    // 2. Validate branch ownership if branchId provided
    let validatedBranchId = null;
    let branchCode = 'MAIN';
    if (branchId) {
      const branch = await prisma.trainingCentreBranch.findUnique({
        where: { id: branchId },
      });
      if (!branch || branch.trainingCentreId !== trainingCentreId) {
        return res.status(403).json({ error: 'Forbidden: Selected branch does not belong to your Training Centre.' });
      }
      validatedBranchId = branch.id;
      branchCode = branch.code;
    }

    // 3. Generate unique batch reference number
    const year = new Date(startDate).getFullYear();
    const count = await prisma.batch.count({ where: { trainingCentreId } });
    const cleanCourseCode = course.code.replace(/[^a-zA-Z0-9]/g, '');
    const cleanTcCode = req.user.trainingCentreCode || 'TC';
    const batchNumber = `${cleanTcCode}-${cleanCourseCode}-${branchCode}-${year}-B${count + 1}`;

    // 4. Create batch with DRAFT status & applicable course rule version & branch
    const batch = await prisma.batch.create({
      data: {
        name: name.trim(),
        batchNumber,
        courseId,
        trainingCentreId,
        branchId: validatedBranchId,
        startDate: new Date(startDate),
        endDate: new Date(endDate),
        description: description ? description.trim() : null,
        status: BatchStatus.DRAFT,
        courseRuleId: applicableRule ? applicableRule.id : null,
        courseRuleVersion: applicableRule ? applicableRule.version : 1,
      },
      include: {
        course: true,
        courseRule: true,
        branch: true,
      },
    });

    // Audit log
    await prisma.auditLog.create({
      data: {
        userId: req.user.userId,
        action: 'BATCH_CREATED',
        entityType: 'Batch',
        entityId: batch.id,
        details: { batchNumber, courseId, branchId: validatedBranchId, ruleVersion: batch.courseRuleVersion },
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
      },
    });

    res.status(201).json(batch);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// =========================================================================
// MODULE 5 & 6: EXCEL/CSV UPLOAD & SERVER-SIDE VALIDATION
// POST /api/tc/batches/:id/upload
// =========================================================================
router.post('/batches/:id/upload', uploadSpreadsheet.single('file'), async (req, res) => {
  let uploadedFilePath = null;
  try {
    const { id } = req.params;
    const trainingCentreId = req.user.trainingCentreId;

    if (!req.file) {
      return res.status(400).json({ error: 'Please upload an Excel or CSV spreadsheet (.xlsx, .xls, .csv).' });
    }

    uploadedFilePath = req.file.path;

    // 1. Ownership & Status verification
    const batch = await prisma.batch.findUnique({
      where: { id },
      include: {
        course: {
          include: {
            rules: { where: { isActive: true }, orderBy: { version: 'desc' }, take: 1 },
          },
        },
        courseRule: true,
      },
    });

    if (!batch) {
      return res.status(404).json({ error: 'Batch not found.' });
    }

    if (batch.trainingCentreId !== trainingCentreId) {
      return res.status(403).json({ error: 'Forbidden. You do not own this batch.' });
    }

    const uploadableStatuses = [
      BatchStatus.DRAFT,
      BatchStatus.DATA_UPLOADED,
      BatchStatus.QUALITY_REJECTED,
      BatchStatus.DISTRICT_REJECTED,
      BatchStatus.DO_RETURNED,
    ];

    if (!uploadableStatuses.includes(batch.status)) {
      return res.status(400).json({
        error: `Cannot upload candidates while batch status is "${batch.status}". Only DRAFT or RETURNED batches accept uploads.`,
      });
    }

    // 2. Parse spreadsheet using XLSX
    let candidateRows;
    try {
      candidateRows = parseSpreadsheet(uploadedFilePath);
    } catch (parseErr) {
      return res.status(400).json({ error: parseErr.message });
    }

    // 3. Determine applicable versioned course rule strictly from database
    const courseRule = resolveAndValidateCourseRule(batch, res);
    if (!courseRule) return;

    // 4. Record upload in batch_uploads
    const batchUpload = await prisma.batchUpload.create({
      data: {
        batchId: id,
        uploadedById: req.user.userId,
        originalFileName: req.file.originalname,
        storedFileUrl: req.file.path,
        mimeType: req.file.mimetype,
        fileSizeBytes: req.file.size,
        status: 'PROCESSING',
        totalRows: candidateRows.length,
      },
    });

    // 5. Run Server-Side Candidate Validation Engine
    const validationResult = await validateCandidateRows(
      id,
      candidateRows,
      courseRule,
      trainingCentreId,
      Boolean(batch.course.hasPractical)
    );

    // 6. Save validation errors to batch_validation_errors
    await prisma.batchValidationError.deleteMany({ where: { batchId: id } });

    if (validationResult.validationErrors.length > 0) {
      for (const err of validationResult.validationErrors) {
        await prisma.batchValidationError.create({
          data: {
            batchId: id,
            batchUploadId: batchUpload.id,
            rowNumber: err.rowNumber,
            columnName: err.columnName,
            providedValue: String(err.providedValue || ''),
            errorMessage: err.errorMessage,
            errorCode: err.errorCode,
          },
        });
      }
    }

    // Determine current validation attempt for history preservation
    const pastAttemptCount = await prisma.candidateValidationHistory.count({ where: { batchId: id } });
    const currentAttempt = pastAttemptCount > 0 ? Math.floor(pastAttemptCount / candidateRows.length) + 1 : 1;

    // 7. Store ALL candidates (Eligible, Ineligible, and Invalid) in batch_candidates using transaction
    await prisma.$transaction(async (tx) => {
      // Clear previous candidates for this batch to re-populate full candidate set
      await tx.batchCandidate.deleteMany({ where: { batchId: id } });

      for (const cand of validationResult.processedCandidates) {
        const createdCandidate = await tx.batchCandidate.create({
          data: {
            batchId: id,
            branchId: batch.branchId || undefined,
            candidateCode: cand.candidateCode,
            candidateName: cand.candidateName,
            candidateEmail: cand.candidateEmail,
            candidatePhone: cand.candidatePhone,
            dob: cand.dob,
            attendancePct: cand.attendancePct !== null ? cand.attendancePct : undefined,
            theoryMarks: cand.theoryMarks !== null ? cand.theoryMarks : undefined,
            practicalMarks: cand.practicalMarks !== null ? cand.practicalMarks : undefined,
            totalMarks: cand.totalMarks !== null ? cand.totalMarks : undefined,
            maxMarks: cand.maxMarks,
            grade: cand.grade,
            status: cand.status,
            isApproved: cand.isApproved,
            rejectionReason: cand.rejectionReason,
            rowNumber: cand.rowNumber,
            trainingCompleted: cand.trainingCompleted,
            trainingCompletionStatus: cand.trainingCompletionStatus,
            dataValidationStatus: cand.dataValidationStatus,
            trainingEligibility: cand.trainingEligibility,
            attendanceEligibility: cand.attendanceEligibility,
            theoryEligibility: cand.theoryEligibility,
            practicalEligibility: cand.practicalEligibility,
            finalEligibility: cand.finalEligibility,
            failureReasons: cand.failureReasons,
            validationDetails: cand.validationDetails,
          },
        });

        // Preserve validation history audit record
        await tx.candidateValidationHistory.create({
          data: {
            batchId: id,
            candidateId: createdCandidate.id,
            candidateEmail: cand.candidateEmail,
            candidateName: cand.candidateName,
            rowNumber: cand.rowNumber,
            validationAttempt: currentAttempt,
            dataValidationStatus: cand.dataValidationStatus,
            trainingEligibility: cand.trainingEligibility,
            attendanceEligibility: cand.attendanceEligibility,
            theoryEligibility: cand.theoryEligibility,
            practicalEligibility: cand.practicalEligibility,
            finalEligibility: cand.finalEligibility,
            failureReasons: cand.failureReasons,
            measuredValues: cand.validationDetails.measuredValues,
            requiredThresholds: cand.validationDetails.requiredThresholds,
            courseRuleVersion: courseRule.version || 1,
          },
        });
      }

      // Update batch counters & status
      await tx.batch.update({
        where: { id },
        data: {
          totalCandidates: validationResult.totalRows,
          passedCandidates: validationResult.eligibleCount,
          ineligibleCandidates: validationResult.ineligibleCount,
          invalidCandidates: validationResult.invalidCount,
          status: BatchStatus.DATA_UPLOADED,
          courseRuleId: courseRule.id || null,
          courseRuleVersion: courseRule.version || 1,
        },
      });

      // Update upload record
      await tx.batchUpload.update({
        where: { id: batchUpload.id },
        data: {
          status: validationResult.invalidCount === 0 ? 'VALIDATED' : 'PARTIALLY_VALID',
          validRows: validationResult.eligibleCount + validationResult.ineligibleCount,
          errorRows: validationResult.invalidCount,
          processedAt: new Date(),
        },
      });
    });

    // Audit log
    await prisma.auditLog.create({
      data: {
        userId: req.user.userId,
        action: 'CANDIDATES_UPLOADED_AND_VALIDATED',
        entityType: 'Batch',
        entityId: id,
        details: {
          fileName: req.file.originalname,
          totalRows: candidateRows.length,
          eligible: validationResult.eligibleCount,
          ineligible: validationResult.ineligibleCount,
          invalid: validationResult.invalidCount,
          failures: validationResult.failureBreakdown,
        },
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
      },
    });

    res.json({
      message: 'Candidate spreadsheet parsed and classified successfully.',
      batchId: id,
      totalUploadedRows: validationResult.totalRows,
      eligibleCandidates: validationResult.eligibleCount,
      ineligibleCandidates: validationResult.ineligibleCount,
      invalidCandidates: validationResult.invalidCount,
      failureBreakdown: validationResult.failureBreakdown,
      validationErrors: validationResult.validationErrors,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// JSON Candidate Upload (supports client batch submissions)
router.post('/batches/:id/candidates', async (req, res) => {
  try {
    const { id } = req.params;
    const { candidates, fileName } = req.body;
    const trainingCentreId = req.user.trainingCentreId;

    if (!Array.isArray(candidates) || candidates.length === 0) {
      return res.status(400).json({ error: 'Please provide a non-empty list of candidate records.' });
    }

    const batch = await prisma.batch.findUnique({
      where: { id },
      include: {
        course: {
          include: {
            rules: { where: { isActive: true }, orderBy: { version: 'desc' }, take: 1 },
          },
        },
        courseRule: true,
      },
    });

    if (!batch) return res.status(404).json({ error: 'Batch not found.' });
    if (batch.trainingCentreId !== trainingCentreId) {
      return res.status(403).json({ error: 'Forbidden. You do not own this batch.' });
    }

    const courseRule = resolveAndValidateCourseRule(batch, res);
    if (!courseRule) return;

    const validationResult = await validateCandidateRows(
      id,
      candidates,
      courseRule,
      trainingCentreId,
      Boolean(batch.course.hasPractical)
    );

    await prisma.batchValidationError.deleteMany({ where: { batchId: id } });
    if (validationResult.validationErrors.length > 0) {
      for (const err of validationResult.validationErrors) {
        await prisma.batchValidationError.create({
          data: {
            batchId: id,
            rowNumber: err.rowNumber,
            columnName: err.columnName,
            providedValue: String(err.providedValue || ''),
            errorMessage: err.errorMessage,
            errorCode: err.errorCode,
          },
        });
      }
    }

    const pastAttemptCount = await prisma.candidateValidationHistory.count({ where: { batchId: id } });
    const currentAttempt = pastAttemptCount > 0 ? Math.floor(pastAttemptCount / candidates.length) + 1 : 1;

    await prisma.$transaction(async (tx) => {
      await tx.batchCandidate.deleteMany({ where: { batchId: id } });

      for (const cand of validationResult.processedCandidates) {
        const created = await tx.batchCandidate.create({
          data: {
            batchId: id,
            branchId: batch.branchId || undefined,
            candidateCode: cand.candidateCode,
            candidateName: cand.candidateName,
            candidateEmail: cand.candidateEmail,
            candidatePhone: cand.candidatePhone,
            dob: cand.dob,
            attendancePct: cand.attendancePct !== null ? cand.attendancePct : undefined,
            theoryMarks: cand.theoryMarks !== null ? cand.theoryMarks : undefined,
            practicalMarks: cand.practicalMarks !== null ? cand.practicalMarks : undefined,
            totalMarks: cand.totalMarks !== null ? cand.totalMarks : undefined,
            maxMarks: cand.maxMarks,
            grade: cand.grade,
            status: cand.status,
            isApproved: cand.isApproved,
            rejectionReason: cand.rejectionReason,
            rowNumber: cand.rowNumber,
            trainingCompleted: cand.trainingCompleted,
            trainingCompletionStatus: cand.trainingCompletionStatus,
            dataValidationStatus: cand.dataValidationStatus,
            trainingEligibility: cand.trainingEligibility,
            attendanceEligibility: cand.attendanceEligibility,
            theoryEligibility: cand.theoryEligibility,
            practicalEligibility: cand.practicalEligibility,
            finalEligibility: cand.finalEligibility,
            failureReasons: cand.failureReasons,
            validationDetails: cand.validationDetails,
          },
        });

        await tx.candidateValidationHistory.create({
          data: {
            batchId: id,
            candidateId: created.id,
            candidateEmail: cand.candidateEmail,
            candidateName: cand.candidateName,
            rowNumber: cand.rowNumber,
            validationAttempt: currentAttempt,
            dataValidationStatus: cand.dataValidationStatus,
            trainingEligibility: cand.trainingEligibility,
            attendanceEligibility: cand.attendanceEligibility,
            theoryEligibility: cand.theoryEligibility,
            practicalEligibility: cand.practicalEligibility,
            finalEligibility: cand.finalEligibility,
            failureReasons: cand.failureReasons,
            measuredValues: cand.validationDetails.measuredValues,
            requiredThresholds: cand.validationDetails.requiredThresholds,
            courseRuleVersion: courseRule.version || 1,
          },
        });
      }

      await tx.batch.update({
        where: { id },
        data: {
          totalCandidates: validationResult.totalRows,
          passedCandidates: validationResult.eligibleCount,
          ineligibleCandidates: validationResult.ineligibleCount,
          invalidCandidates: validationResult.invalidCount,
          status: BatchStatus.DATA_UPLOADED,
          courseRuleId: courseRule.id || null,
          courseRuleVersion: courseRule.version || 1,
        },
      });
    });

    res.json({
      totalSubmitted: candidates.length,
      totalCandidates: validationResult.totalRows,
      validRecordsCount: validationResult.validCount,
      validCandidates: validationResult.validCount,
      passedCount: validationResult.eligibleCount,
      eligibleCandidates: validationResult.eligibleCount,
      ineligibleCount: validationResult.ineligibleCount,
      ineligibleCandidates: validationResult.ineligibleCount,
      invalidRecordsCount: validationResult.invalidCount,
      invalidCandidates: validationResult.invalidCount,
      failureBreakdown: validationResult.failureBreakdown,
      validationErrors: validationResult.validationErrors,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// =========================================================================
// MODULE 7: CANDIDATE MANAGEMENT & CORRECTIONS
// =========================================================================

// GET /api/tc/batches/:id/candidates
router.get('/batches/:id/candidates', async (req, res) => {
  try {
    const { id } = req.params;
    const trainingCentreId = req.user.trainingCentreId;

    const batch = await prisma.batch.findUnique({
      where: { id },
      include: {
        candidates: { orderBy: { candidateName: 'asc' } },
      },
    });

    if (!batch) return res.status(404).json({ error: 'Batch not found.' });
    if (batch.trainingCentreId !== trainingCentreId) {
      return res.status(403).json({ error: 'Forbidden. You do not own this batch.' });
    }

    res.json({
      batchId: id,
      totalCandidates: batch.candidates.length,
      candidates: batch.candidates,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/tc/batches/:id/validation - Validation history & row errors
router.get('/batches/:id/validation', async (req, res) => {
  try {
    const { id } = req.params;
    const trainingCentreId = req.user.trainingCentreId;

    const batch = await prisma.batch.findUnique({
      where: { id },
      include: {
        validationErrors: { orderBy: { rowNumber: 'asc' } },
        uploads: { orderBy: { createdAt: 'desc' }, take: 5 },
      },
    });

    if (!batch) return res.status(404).json({ error: 'Batch not found.' });
    if (batch.trainingCentreId !== trainingCentreId) {
      return res.status(403).json({ error: 'Forbidden. You do not own this batch.' });
    }

    res.json({
      batchId: id,
      totalErrors: batch.validationErrors.length,
      errors: batch.validationErrors,
      recentUploads: batch.uploads,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// PUT /api/tc/batches/:id/candidates/:candidateId - Correct candidate record
router.put('/batches/:id/candidates/:candidateId', async (req, res) => {
  try {
    const { id, candidateId } = req.params;
    const trainingCentreId = req.user.trainingCentreId;
    const { candidateName, candidateEmail, candidatePhone, attendancePct, theoryMarks, practicalMarks, dob } = req.body;

    const batch = await prisma.batch.findUnique({
      where: { id },
      include: {
        course: {
          include: { rules: { where: { isActive: true }, orderBy: { version: 'desc' }, take: 1 } },
        },
        courseRule: true,
      },
    });

    if (!batch) return res.status(404).json({ error: 'Batch not found.' });
    if (batch.trainingCentreId !== trainingCentreId) {
      return res.status(403).json({ error: 'Forbidden. You do not own this batch.' });
    }

    // Editable only when in DRAFT, DATA_UPLOADED, or RETURNED states
    const editableStatuses = [
      BatchStatus.DRAFT,
      BatchStatus.DATA_UPLOADED,
      BatchStatus.QUALITY_REJECTED,
      BatchStatus.DISTRICT_REJECTED,
      BatchStatus.DO_RETURNED,
    ];
    if (!editableStatuses.includes(batch.status)) {
      return res.status(400).json({
        error: 'Candidate records cannot be modified after batch submission unless returned by reviewers.',
      });
    }

    const candidate = await prisma.batchCandidate.findUnique({ where: { id: candidateId } });
    if (!candidate || candidate.batchId !== id) {
      return res.status(404).json({ error: 'Candidate record not found in this batch.' });
    }

    const courseRule = resolveAndValidateCourseRule(batch, res);
    if (!courseRule) return;

    const minAtt = Number(courseRule.minAttendancePct);
    const minPass = Number(courseRule.minPassingMarks);
    const maxMarks = Number(courseRule.maxMarks);

    const att = attendancePct !== undefined ? parseFloat(attendancePct) : Number(candidate.attendancePct);
    const th = theoryMarks !== undefined ? parseFloat(theoryMarks) : (candidate.theoryMarks !== null ? Number(candidate.theoryMarks) : null);
    const pr = practicalMarks !== undefined ? parseFloat(practicalMarks) : (candidate.practicalMarks !== null ? Number(candidate.practicalMarks) : null);
    const total = (th !== null ? th : 0) + (pr !== null ? pr : 0);

    // RULE 9: Never allow TC to falsify attendance or marks to make ineligible candidates eligible
    // Note: Candidates with INVALID syntax (dataValidationStatus === 'INVALID') are fixing errors as permitted by Requirement 8.
    const wasIneligible = (candidate.finalEligibility === 'INELIGIBLE' || ['ATTENDANCE_FAILED', 'EXAM_FAILED', 'REJECTED'].includes(candidate.status)) && candidate.dataValidationStatus === 'VALID';
    if (wasIneligible) {
      const isAttemptingAttendanceIncrease = attendancePct !== undefined && Number(attendancePct) > Number(candidate.attendancePct);
      const isAttemptingMarksIncrease = (theoryMarks !== undefined && Number(theoryMarks) > Number(candidate.theoryMarks || 0)) ||
                                        (practicalMarks !== undefined && Number(practicalMarks) > Number(candidate.practicalMarks || 0));

      if ((isAttemptingAttendanceIncrease || isAttemptingMarksIncrease) && (att >= minAtt && total >= minPass)) {
        return res.status(403).json({
          error: 'Forbidden: Training Centres are strictly prohibited from altering attendance or assessment marks to falsify candidate eligibility. Contact District Officer for authorized grade dispute.',
        });
      }
    }

    // Re-evaluate eligibility strictly on backend using course rule
    const isNameValid = (candidateName ? candidateName.trim() : candidate.candidateName).length >= 2;
    const emailToTest = candidateEmail ? candidateEmail.toLowerCase().trim() : (candidate.candidateEmail || '');
    const isEmailValid = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(emailToTest);
    const phoneToTest = (candidatePhone ? candidatePhone.trim() : (candidate.candidatePhone || '')).replace(/[^0-9]/g, '');
    const isPhoneValid = phoneToTest.length >= 10;
    const isAttendanceValid = att !== null && !isNaN(att) && att >= 0 && att <= 100;
    const isMarksValid = total !== null && !isNaN(total) && total >= 0 && total <= maxMarks;

    // Check duplicate email or phone within batch
    if (candidateEmail && emailToTest.length > 0) {
      const existingEmail = await prisma.batchCandidate.findFirst({
        where: {
          batchId: id,
          id: { not: candidateId },
          candidateEmail: emailToTest,
        },
      });
      if (existingEmail) {
        return res.status(400).json({
          error: `Duplicate email: "${emailToTest}" is already in use by row ${existingEmail.rowNumber || 'another candidate'} in this batch.`,
        });
      }
    }

    if (candidatePhone && phoneToTest.length >= 10) {
      const existingPhone = await prisma.batchCandidate.findFirst({
        where: {
          batchId: id,
          id: { not: candidateId },
          candidatePhone: phoneToTest,
        },
      });
      if (existingPhone) {
        return res.status(400).json({
          error: `Duplicate phone number: "${phoneToTest}" is already in use by row ${existingPhone.rowNumber || 'another candidate'} in this batch.`,
        });
      }
    }

    const isSyntaxValid = isNameValid && isEmailValid && isPhoneValid && isAttendanceValid && isMarksValid;

    let dataValidationStatus = isSyntaxValid ? 'VALID' : 'INVALID';
    let trainingEligibility = 'NOT_APPLICABLE';
    let attendanceEligibility = 'SATISFIED';
    let theoryEligibility = 'NOT_APPLICABLE';
    let practicalEligibility = 'NOT_APPLICABLE';
    let finalEligibility = 'INVALID';
    let isApproved = false;
    let status = CandidateBatchStatus.ENROLLED;
    const failureReasons = [];

    if (isSyntaxValid) {
      if (candidate.trainingCompleted === false) {
        trainingEligibility = 'FAILED';
        failureReasons.push('Candidate has not completed mandatory vocational training requirements.');
      } else {
        trainingEligibility = 'SATISFIED';
      }

      if (att < minAtt) {
        attendanceEligibility = 'FAILED';
        failureReasons.push(`Attendance (${att}%) is below course minimum requirement (${minAtt}%).`);
      } else {
        attendanceEligibility = 'SATISFIED';
      }

      if (th !== null && courseRule.minTheoryMarks !== null && courseRule.minTheoryMarks !== undefined) {
        const minTh = Number(courseRule.minTheoryMarks);
        if (th < minTh) {
          theoryEligibility = 'FAILED';
          failureReasons.push(`Theory score (${th}) is below passing threshold (${minTh}).`);
        } else {
          theoryEligibility = 'SATISFIED';
        }
      }

      if (batch.course.hasPractical) {
        const minPr = Number(courseRule.minPracticalMarks);
        if (pr === null || pr < minPr) {
          practicalEligibility = 'FAILED';
          failureReasons.push(`Practical score (${pr !== null ? pr : 'Missing'}) is below passing threshold (${minPr}).`);
        } else {
          practicalEligibility = 'SATISFIED';
        }
      }

      if (total < minPass) {
        failureReasons.push(`Total score (${total}/${maxMarks}) is below passing threshold (${minPass}).`);
      }

      if (failureReasons.length === 0) {
        finalEligibility = 'ELIGIBLE';
        isApproved = true;
        status = CandidateBatchStatus.ELIGIBLE_FOR_CERTIFICATE;
      } else {
        finalEligibility = 'INELIGIBLE';
        isApproved = false;
        if (attendanceEligibility === 'FAILED' && (theoryEligibility === 'FAILED' || practicalEligibility === 'FAILED' || total < minPass)) {
          status = CandidateBatchStatus.REJECTED;
        } else if (attendanceEligibility === 'FAILED') {
          status = CandidateBatchStatus.ATTENDANCE_FAILED;
        } else {
          status = CandidateBatchStatus.EXAM_FAILED;
        }
      }
    } else {
      finalEligibility = 'INVALID';
      isApproved = false;
      status = CandidateBatchStatus.REJECTED;
      if (!isNameValid) failureReasons.push('Candidate Name must be at least 2 characters.');
      if (!isEmailValid) failureReasons.push(`Invalid email address: "${emailToTest}".`);
      if (!isPhoneValid) failureReasons.push(`Phone number must be at least 10 digits.`);
      if (!isAttendanceValid) failureReasons.push(`Attendance must be between 0 and 100%.`);
      if (!isMarksValid) failureReasons.push(`Marks must be between 0 and ${maxMarks}.`);
    }

    let grade = 'C';
    if (total >= 90) grade = 'A+';
    else if (total >= 80) grade = 'A';
    else if (total >= 70) grade = 'B+';
    else if (total >= 60) grade = 'B';
    else if (total < minPass) grade = 'F';

    const updated = await prisma.batchCandidate.update({
      where: { id: candidateId },
      data: {
        candidateName: candidateName ? candidateName.trim() : undefined,
        candidateEmail: emailToTest || undefined,
        candidatePhone: phoneToTest || undefined,
        dob: dob ? new Date(dob) : undefined,
        attendancePct: att,
        theoryMarks: th,
        practicalMarks: pr,
        totalMarks: total,
        grade,
        status,
        isApproved,
        rejectionReason: failureReasons.length > 0 ? failureReasons.join(' | ') : null,
        dataValidationStatus,
        trainingEligibility,
        attendanceEligibility,
        theoryEligibility,
        practicalEligibility,
        finalEligibility,
        failureReasons,
      },
    });

    // Remove any previous validation errors for this candidate
    if (isSyntaxValid) {
      await prisma.batchValidationError.deleteMany({
        where: {
          batchId: id,
          OR: [
            { rowNumber: candidate.rowNumber || -1 },
            { providedValue: candidate.candidateEmail || '' },
          ],
        },
      });
    }

    // Re-tally batch stats
    const allCandidates = await prisma.batchCandidate.findMany({ where: { batchId: id } });
    const eligibleCount = allCandidates.filter((c) => c.finalEligibility === 'ELIGIBLE').length;
    const ineligibleCount = allCandidates.filter((c) => c.finalEligibility === 'INELIGIBLE').length;
    const invalidCount = allCandidates.filter((c) => c.finalEligibility === 'INVALID').length;

    await prisma.batch.update({
      where: { id },
      data: {
        totalCandidates: allCandidates.length,
        passedCandidates: eligibleCount,
        ineligibleCandidates: ineligibleCount,
        invalidCandidates: invalidCount,
      },
    });

    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/tc/batches/:id/validate - Explicitly trigger full re-validation
router.post('/batches/:id/validate', async (req, res) => {
  try {
    const { id } = req.params;
    const trainingCentreId = req.user.trainingCentreId;

    const batch = await prisma.batch.findUnique({
      where: { id },
      include: {
        course: {
          include: { rules: { where: { isActive: true }, orderBy: { version: 'desc' }, take: 1 } },
        },
        courseRule: true,
        candidates: true,
      },
    });

    if (!batch) return res.status(404).json({ error: 'Batch not found.' });
    if (batch.trainingCentreId !== trainingCentreId) {
      return res.status(403).json({ error: 'Forbidden. You do not own this batch.' });
    }

    const courseRule = resolveAndValidateCourseRule(batch, res);
    if (!courseRule) return;

    const candidateInputs = batch.candidates.map((c) => ({
      id: c.id,
      rowNumber: c.rowNumber,
      candidateCode: c.candidateCode,
      candidateName: c.candidateName,
      candidateEmail: c.candidateEmail,
      candidatePhone: c.candidatePhone,
      dob: c.dob,
      trainingCompletionStatus: c.trainingCompletionStatus,
      attendancePct: c.attendancePct !== null ? Number(c.attendancePct) : null,
      theoryMarks: c.theoryMarks !== null ? Number(c.theoryMarks) : null,
      practicalMarks: c.practicalMarks !== null ? Number(c.practicalMarks) : null,
      totalMarks: c.totalMarks !== null ? Number(c.totalMarks) : null,
      maxMarks: c.maxMarks !== null ? Number(c.maxMarks) : Number(courseRule.maxMarks),
    }));

    const validationResult = await validateCandidateRows(
      id,
      candidateInputs,
      courseRule,
      trainingCentreId,
      Boolean(batch.course.hasPractical)
    );

    // Save validation history snapshot
    const pastAttemptCount = await prisma.candidateValidationHistory.count({ where: { batchId: id } });
    const currentAttempt = pastAttemptCount > 0 ? Math.floor(pastAttemptCount / batch.candidates.length) + 1 : 1;

    await prisma.$transaction(async (tx) => {
      // Clear resolved errors
      await tx.batchValidationError.deleteMany({ where: { batchId: id } });

      for (const err of validationResult.validationErrors) {
        await tx.batchValidationError.create({
          data: {
            batchId: id,
            rowNumber: err.rowNumber,
            columnName: err.columnName,
            providedValue: String(err.providedValue || ''),
            errorMessage: err.errorMessage,
            errorCode: err.errorCode,
          },
        });
      }

      for (const cand of validationResult.processedCandidates) {
        // Match existing candidate by direct ID, or email, or row
        const targetId = cand.id || batch.candidates.find(
          (c) => (c.candidateEmail && c.candidateEmail === cand.candidateEmail) || c.rowNumber === cand.rowNumber
        )?.id;

        if (targetId) {
          await tx.batchCandidate.update({
            where: { id: targetId },
            data: {
              candidateName: cand.candidateName,
              candidateEmail: cand.candidateEmail,
              candidatePhone: cand.candidatePhone,
              dob: cand.dob,
              attendancePct: cand.attendancePct,
              theoryMarks: cand.theoryMarks,
              practicalMarks: cand.practicalMarks,
              totalMarks: cand.totalMarks,
              grade: cand.grade,
              status: cand.status,
              isApproved: cand.isApproved,
              rejectionReason: cand.rejectionReason,
              trainingCompleted: cand.trainingCompleted,
              trainingCompletionStatus: cand.trainingCompletionStatus,
              dataValidationStatus: cand.dataValidationStatus,
              trainingEligibility: cand.trainingEligibility,
              attendanceEligibility: cand.attendanceEligibility,
              theoryEligibility: cand.theoryEligibility,
              practicalEligibility: cand.practicalEligibility,
              finalEligibility: cand.finalEligibility,
              failureReasons: cand.failureReasons,
              validationDetails: cand.validationDetails,
            },
          });

          await tx.candidateValidationHistory.create({
            data: {
              batchId: id,
              candidateId: targetId,
              candidateEmail: cand.candidateEmail,
              candidateName: cand.candidateName,
              rowNumber: cand.rowNumber,
              validationAttempt: currentAttempt,
              dataValidationStatus: cand.dataValidationStatus,
              trainingEligibility: cand.trainingEligibility,
              attendanceEligibility: cand.attendanceEligibility,
              theoryEligibility: cand.theoryEligibility,
              practicalEligibility: cand.practicalEligibility,
              finalEligibility: cand.finalEligibility,
              failureReasons: cand.failureReasons,
              measuredValues: cand.validationDetails.measuredValues,
              requiredThresholds: cand.validationDetails.requiredThresholds,
              courseRuleVersion: courseRule.version || 1,
            },
          });
        }
      }

      await tx.batch.update({
        where: { id },
        data: {
          totalCandidates: validationResult.totalRows,
          passedCandidates: validationResult.eligibleCount,
          ineligibleCandidates: validationResult.ineligibleCount,
          invalidCandidates: validationResult.invalidCount,
        },
      });
    });

    res.json({
      message: 'Batch re-validation complete.',
      totalCandidates: batch.candidates.length,
      eligibleCandidates: validationResult.eligibleCount,
      ineligibleCandidates: validationResult.ineligibleCount,
      invalidCandidates: validationResult.invalidCount,
      failureBreakdown: validationResult.failureBreakdown,
      validationErrors: validationResult.validationErrors,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/tc/batches/:id/export-validation - Download Validation Report as Excel
router.get('/batches/:id/export-validation', async (req, res) => {
  try {
    const { id } = req.params;
    const trainingCentreId = req.user.trainingCentreId;

    const batch = await prisma.batch.findUnique({
      where: { id },
      include: {
        course: true,
        candidates: { orderBy: [{ rowNumber: 'asc' }, { candidateName: 'asc' }] },
      },
    });

    if (!batch) return res.status(404).json({ error: 'Batch not found.' });
    if (batch.trainingCentreId !== trainingCentreId) {
      return res.status(403).json({ error: 'Forbidden. You do not own this batch.' });
    }

    const rows = batch.candidates.map((c, i) => ({
      'Row #': c.rowNumber || (i + 1),
      'Candidate ID': c.candidateCode || '',
      'Candidate Name': c.candidateName,
      'Email': c.candidateEmail || '',
      'Phone': c.candidatePhone || '',
      'Data Validation Status': c.dataValidationStatus,
      'Training Eligibility': c.trainingEligibility,
      'Attendance %': c.attendancePct !== null && c.attendancePct !== undefined ? Number(c.attendancePct) : '',
      'Attendance Eligibility': c.attendanceEligibility,
      'Theory Marks': c.theoryMarks !== null && c.theoryMarks !== undefined ? Number(c.theoryMarks) : '',
      'Theory Eligibility': c.theoryEligibility,
      'Practical Marks': c.practicalMarks !== null && c.practicalMarks !== undefined ? Number(c.practicalMarks) : '',
      'Practical Eligibility': c.practicalEligibility,
      'Total Marks': c.totalMarks !== null && c.totalMarks !== undefined ? Number(c.totalMarks) : '',
      'Grade': c.grade || '',
      'Final Classification': c.finalEligibility,
      'Eligible For Certificate': c.isApproved ? 'YES' : 'NO',
      'Failure Reasons / Discrepancies': (c.failureReasons && c.failureReasons.length > 0)
        ? c.failureReasons.join(' | ')
        : (c.rejectionReason || 'None (Satisfied)'),
    }));

    const worksheet = xlsx.utils.json_to_sheet(rows);
    const workbook = xlsx.utils.book_new();
    xlsx.utils.book_append_sheet(workbook, worksheet, 'Validation Report');
    const buffer = xlsx.write(workbook, { type: 'buffer', bookType: 'xlsx' });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="Validation_Report_${batch.batchNumber}.xlsx"`);
    res.send(buffer);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/tc/batches/:id/validation-history - View Past Validation Results Timeline
router.get('/batches/:id/validation-history', async (req, res) => {
  try {
    const { id } = req.params;
    const history = await prisma.candidateValidationHistory.findMany({
      where: { batchId: id },
      orderBy: [{ validationAttempt: 'desc' }, { rowNumber: 'asc' }],
    });
    res.json(history);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/tc/batches/:id/aggregation-status - Check official database aggregation rules (Section 6)
router.get('/batches/:id/aggregation-status', async (req, res) => {
  try {
    const { id } = req.params;
    const trainingCentreId = req.user.trainingCentreId;

    const batch = await prisma.batch.findUnique({
      where: { id },
      include: {
        branch: true,
        course: true,
      },
    });

    if (!batch) return res.status(404).json({ error: 'Batch not found.' });
    if (batch.trainingCentreId !== trainingCentreId) {
      return res.status(403).json({ error: 'Forbidden. You do not own this batch.' });
    }

    // Check official database configuration to determine aggregation policy
    const aggregationRule = await prisma.batchAggregationRule.findFirst({
      where: {
        isActive: true,
        OR: [
          { courseId: batch.courseId },
          { trainingCentreId: batch.trainingCentreId },
          { courseId: null, trainingCentreId: null },
        ],
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!aggregationRule) {
      return res.json({
        aggregationConfigured: false,
        aggregationLevel: 'BATCH',
        message: 'No aggregation rule configured in database. Retaining strict separate batch-level counts. Batch evaluation is strictly per-batch.',
        batch: {
          id: batch.id,
          batchNumber: batch.batchNumber,
          branchId: batch.branchId,
          branchName: batch.branch?.name || null,
          candidateCount: batch.totalCandidates,
        },
      });
    }

    res.json({
      aggregationConfigured: true,
      ruleName: aggregationRule.name,
      aggregationLevel: aggregationRule.aggregationLevel,
      minBatchSize: aggregationRule.minBatchSize,
      maxBatchSize: aggregationRule.maxBatchSize,
      allowCrossBranch: aggregationRule.allowCrossBranch,
      batch: {
        id: batch.id,
        batchNumber: batch.batchNumber,
        branchId: batch.branchId,
        branchName: batch.branch?.name || null,
        candidateCount: batch.totalCandidates,
      },
      meetsMinBatchSize: aggregationRule.minBatchSize !== null ? batch.totalCandidates >= aggregationRule.minBatchSize : true,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// =========================================================================
// MODULE 8: BATCH SUBMISSION
// POST /api/tc/batches/:id/submit
// =========================================================================
router.post('/batches/:id/submit', async (req, res) => {
  try {
    const { id } = req.params;
    const { remarks } = req.body;
    const trainingCentreId = req.user.trainingCentreId;

    // 1. Verify batch ownership
    const batch = await prisma.batch.findUnique({
      where: { id },
      include: {
        candidates: true,
        validationErrors: true,
        courseRule: true,
      },
    });

    if (!batch) return res.status(404).json({ error: 'Batch not found.' });
    if (batch.trainingCentreId !== trainingCentreId) {
      return res.status(403).json({ error: 'Forbidden. You do not own this batch.' });
    }

    // 2. Verify state: DRAFT, DATA_UPLOADED, or RETURNED
    const allowableStatuses = [
      BatchStatus.DRAFT,
      BatchStatus.DATA_UPLOADED,
      BatchStatus.QUALITY_REJECTED,
      BatchStatus.DISTRICT_REJECTED,
      BatchStatus.DO_RETURNED,
    ];

    if (!allowableStatuses.includes(batch.status)) {
      return res.status(400).json({
        error: `Batch cannot be submitted in status "${batch.status}". It is already under review or approved.`,
      });
    }

    // 3. Verify candidates exist
    if (!batch.candidates || batch.candidates.length === 0) {
      return res.status(400).json({
        error: 'Cannot submit a batch with zero candidates. Please upload candidate data first.',
      });
    }

    // 4. Verify NO INVALID candidate records (Requirement 8 & 11)
    const invalidCountInDb = batch.candidates.filter(
      (c) => c.dataValidationStatus === 'INVALID' || c.finalEligibility === 'INVALID'
    ).length;

    if (batch.invalidCandidates > 0 || invalidCountInDb > 0 || (batch.validationErrors && batch.validationErrors.length > 0)) {
      const displayInvalid = Math.max(batch.invalidCandidates, invalidCountInDb);
      return res.status(400).json({
        error: `Cannot submit batch with ${displayInvalid} invalid candidate records. All candidate records must be valid before submission. Please correct invalid records and revalidate.`,
      });
    }

    const previousStatus = batch.status;
    const newStatus = BatchStatus.SUBMITTED_TO_DISTRICT;
    const submissionTimestamp = new Date();

    // 5. Atomic Prisma Transaction
    const result = await prisma.$transaction(async (tx) => {
      // Update batch status and submission timestamp
      const updatedBatch = await tx.batch.update({
        where: { id },
        data: {
          status: newStatus,
          submittedAt: submissionTimestamp,
        },
        include: { course: true, courseRule: true },
      });

      // Record approval history
      const historyEntry = await tx.batchApprovalHistory.create({
        data: {
          batchId: id,
          reviewerId: req.user.userId,
          fromStatus: previousStatus,
          toStatus: newStatus,
          action: previousStatus.includes('REJECTED') ? 'RESUBMITTED_TO_DISTRICT' : 'SUBMITTED_TO_DISTRICT',
          remarks: remarks || 'Batch submitted by Training Centre for district officer inspection.',
          metadata: {
            candidateCount: batch.candidates.length,
            ruleVersion: batch.courseRuleVersion,
            submissionDate: submissionTimestamp.toISOString(),
          },
        },
      });

      // Record audit log
      await tx.auditLog.create({
        data: {
          userId: req.user.userId,
          action: 'BATCH_SUBMISSION',
          entityType: 'Batch',
          entityId: id,
          details: {
            batchNumber: batch.batchNumber,
            fromStatus: previousStatus,
            toStatus: newStatus,
            candidateCount: batch.candidates.length,
            remarks,
          },
          ipAddress: req.ip,
          userAgent: req.headers['user-agent'],
        },
      });

      // Event Outbox entry for message queue (BullMQ / Redis)
      await tx.eventOutbox.create({
        data: {
          eventName: 'batch.submitted_to_district',
          payload: {
            batchId: id,
            batchNumber: batch.batchNumber,
            trainingCentreId,
            candidateCount: batch.candidates.length,
            submittedAt: submissionTimestamp,
          },
        },
      });

      return { updatedBatch, historyEntry };
    });

    // Asynchronously dispatch notifications (does not block HTTP response or roll back transaction)
    triggerBatchSubmittedNotifications(id, req.user);

    res.json({
      message: `Batch successfully submitted for District Officer inspection (${batch.passedCandidates} eligible, ${batch.ineligibleCandidates} ineligible candidates).`,
      batch: result.updatedBatch,
      approvalHistory: result.historyEntry,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// =========================================================================
// MODULE 9: RETURNED BATCHES
// GET /api/tc/batches/returned
// =========================================================================
router.get('/batches/returned', async (req, res) => {
  try {
    const trainingCentreId = req.user.trainingCentreId;

    const returnedBatches = await prisma.batch.findMany({
      where: {
        trainingCentreId,
        status: {
          in: [BatchStatus.QUALITY_REJECTED, BatchStatus.DISTRICT_REJECTED],
        },
      },
      include: {
        course: { select: { title: true, code: true } },
        candidates: {
          where: { isApproved: false },
          select: {
            id: true,
            candidateName: true,
            candidateEmail: true,
            attendancePct: true,
            totalMarks: true,
            rejectionReason: true,
            status: true,
          },
        },
        approvalHistory: {
          where: {
            toStatus: { in: [BatchStatus.QUALITY_REJECTED, BatchStatus.DISTRICT_REJECTED] },
          },
          include: { reviewer: { select: { fullName: true, email: true } } },
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
        validationErrors: true,
      },
      orderBy: { updatedAt: 'desc' },
    });

    const formatted = returnedBatches.map((b) => {
      const returnEvent = b.approvalHistory[0];
      return {
        id: b.id,
        batchNumber: b.batchNumber,
        name: b.name,
        courseTitle: b.course.title,
        courseCode: b.course.code,
        status: b.status,
        returnReason: returnEvent?.action || 'Returned for corrections',
        reviewerRemarks: returnEvent?.remarks || 'No detailed remarks provided.',
        reviewerName: returnEvent?.reviewer?.fullName || 'District Officer',
        returnedAt: returnEvent?.createdAt || b.updatedAt,
        totalCandidates: b.totalCandidates,
        ineligibleCandidatesCount: b.candidates.length,
        ineligibleCandidates: b.candidates,
        validationErrorsCount: b.validationErrors.length,
      };
    });

    res.json({
      totalReturned: formatted.length,
      data: formatted,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// =========================================================================
// MODULE 10: BATCH TRACKING & MANAGEMENT
// =========================================================================

// GET /api/tc/batches - Query with search, filter, pagination
router.get('/batches', async (req, res) => {
  try {
    const trainingCentreId = req.user.trainingCentreId;
    const { status, search, page = '1', limit = '10', branchId, courseId } = req.query;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, Math.min(100, parseInt(limit, 10) || 10));
    const skip = (pageNum - 1) * limitNum;

    const where = {
      trainingCentreId,
      ...(branchId ? { branchId } : {}),
      ...(courseId ? { courseId } : {}),
      ...(status && status !== 'ALL'
        ? status === 'PENDING'
          ? {
              status: {
                in: [
                  BatchStatus.SUBMITTED_TO_DISTRICT,
                  BatchStatus.UNDER_QUALITY_REVIEW,
                  BatchStatus.UNDER_DISTRICT_REVIEW,
                ],
              },
            }
          : status === 'RETURNED'
          ? { status: { in: [BatchStatus.QUALITY_REJECTED, BatchStatus.DISTRICT_REJECTED, BatchStatus.DO_RETURNED] } }
          : status === 'REJECTED'
          ? { status: { in: [BatchStatus.DO_REJECTED, BatchStatus.QO_REJECTED] } }
          : status === 'APPROVED'
          ? { status: { in: [BatchStatus.APPROVED_FOR_ISSUANCE, BatchStatus.COMPLETED] } }
          : { status: status }
        : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' } },
              { batchNumber: { contains: search, mode: 'insensitive' } },
              { course: { title: { contains: search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };

    const [total, batches] = await Promise.all([
      prisma.batch.count({ where }),
      prisma.batch.findMany({
        where,
        include: {
          course: { select: { title: true, code: true } },
          branch: { select: { id: true, name: true, code: true, city: true } },
          approvalHistory: { orderBy: { createdAt: 'desc' }, take: 1 },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limitNum,
      }),
    ]);

    res.json({
      data: batches.map((b) => ({
        id: b.id,
        batchNumber: b.batchNumber,
        name: b.name,
        courseTitle: b.course.title,
        courseCode: b.course.code,
        branchId: b.branchId,
        branchName: b.branch?.name || null,
        branchCode: b.branch?.code || null,
        startDate: b.startDate,
        endDate: b.endDate,
        status: b.status,
        totalCandidates: b.totalCandidates,
        passedCandidates: b.passedCandidates,
        ineligibleCandidates: b.ineligibleCandidates,
        submittedAt: b.submittedAt,
        latestRemarks: b.approvalHistory[0]?.remarks || null,
        createdAt: b.createdAt,
      })),
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(total / limitNum),
      },
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/tc/batches/:id - Batch Details
router.get('/batches/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const trainingCentreId = req.user.trainingCentreId;

    const batch = await prisma.batch.findUnique({
      where: { id },
      include: {
        course: true,
        courseRule: true,
        branch: true,
        trainingCentre: { include: { district: true } },
        candidates: { orderBy: { candidateName: 'asc' } },
        approvalHistory: {
          include: { reviewer: { select: { fullName: true, email: true } } },
          orderBy: { createdAt: 'desc' },
        },
        validationErrors: { orderBy: { rowNumber: 'asc' } },
      },
    });

    if (!batch) return res.status(404).json({ error: 'Batch not found.' });
    if (batch.trainingCentreId !== trainingCentreId) {
      return res.status(403).json({ error: 'Forbidden. You do not own this batch.' });
    }

    res.json(batch);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/tc/batches/:id/history - Workflow History & Timeline
router.get('/batches/:id/history', async (req, res) => {
  try {
    const { id } = req.params;
    const trainingCentreId = req.user.trainingCentreId;

    const batch = await prisma.batch.findUnique({
      where: { id },
      select: { id: true, batchNumber: true, trainingCentreId: true },
    });

    if (!batch) return res.status(404).json({ error: 'Batch not found.' });
    if (batch.trainingCentreId !== trainingCentreId) {
      return res.status(403).json({ error: 'Forbidden. You do not own this batch.' });
    }

    const history = await prisma.batchApprovalHistory.findMany({
      where: { batchId: id },
      include: { reviewer: { select: { fullName: true, email: true } } },
      orderBy: { createdAt: 'asc' },
    });

    res.json({
      batchId: id,
      batchNumber: batch.batchNumber,
      timeline: history,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// PUT /api/tc/batches/:id - Update batch metadata (only allowed in DRAFT or RETURNED)
router.put('/batches/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { name, startDate, endDate, description } = req.body;
    const trainingCentreId = req.user.trainingCentreId;

    const batch = await prisma.batch.findUnique({ where: { id } });
    if (!batch) return res.status(404).json({ error: 'Batch not found.' });
    if (batch.trainingCentreId !== trainingCentreId) {
      return res.status(403).json({ error: 'Forbidden. You do not own this batch.' });
    }

    const editableStatuses = [
      BatchStatus.DRAFT,
      BatchStatus.DATA_UPLOADED,
      BatchStatus.QUALITY_REJECTED,
      BatchStatus.DISTRICT_REJECTED,
      BatchStatus.DO_RETURNED,
    ];

    if (!editableStatuses.includes(batch.status)) {
      return res.status(400).json({
        error: 'A submitted batch cannot be edited unless returned through the approval workflow.',
      });
    }

    const updated = await prisma.batch.update({
      where: { id },
      data: {
        name: name ? name.trim() : undefined,
        startDate: startDate ? new Date(startDate) : undefined,
        endDate: endDate ? new Date(endDate) : undefined,
        description: description !== undefined ? description : undefined,
      },
    });

    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/tc/me - Training Centre Profile
router.get('/me', async (req, res) => {
  try {
    const tc = await prisma.trainingCentre.findUnique({
      where: { id: req.user.trainingCentreId },
      include: { district: true },
    });

    res.json({
      user: {
        id: req.user.userId,
        fullName: req.user.fullName,
        email: req.user.email,
        role: req.user.role,
      },
      trainingCentre: tc
        ? {
            id: tc.id,
            name: tc.name,
            code: tc.code,
            district: tc.district?.name,
            districtCode: tc.district?.code,
            address: tc.address,
            contactEmail: tc.contactEmail,
            contactPhone: tc.contactPhone,
            accreditationNo: tc.accreditationNo,
          }
        : null,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
