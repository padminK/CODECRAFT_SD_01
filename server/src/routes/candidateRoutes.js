import { Router } from 'express';
import { PrismaClient } from '@prisma/client';
import { authenticate, requireCandidate } from '../middleware/auth.js';

const router = Router();
const prisma = new PrismaClient();

// Enforce auth & role for Candidate routes
router.use(authenticate, requireCandidate);

/**
 * 1. Candidate Dashboard
 * GET /api/candidate/dashboard
 * Fetches candidate's enrolled batches, attendance, marks, and issued certificates
 */
router.get('/dashboard', async (req, res) => {
  try {
    const userEmail = req.user.email;
    const userId = req.user.userId;

    // Find candidate profile
    let profile = await prisma.candidateProfile.findFirst({
      where: {
        OR: [{ userId }, { user: { email: userEmail } }],
      },
      include: {
        user: { select: { fullName: true, email: true, phone: true } },
      },
    });

    // Find all batch enrollments for this candidate by email or candidateProfileId
    const batchRecords = await prisma.batchCandidate.findMany({
      where: {
        OR: [
          { candidateEmail: userEmail },
          profile ? { candidateProfileId: profile.id } : {},
        ],
      },
      include: {
        batch: {
          include: {
            course: true,
            trainingCentre: { include: { district: true } },
          },
        },
        certificate: true,
        correctionRequests: {
          orderBy: { createdAt: 'desc' },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    // Filter issued certificates
    const certificates = batchRecords
      .filter((br) => br.certificate && br.certificate.status === 'ISSUED')
      .map((br) => ({
        id: br.certificate.id,
        certificateNumber: br.certificate.certificateNumber,
        verificationToken: br.certificate.verificationToken,
        uniqueHash: br.certificate.uniqueHash,
        issuedAt: br.certificate.issuedAt,
        qrCodeUrl: br.certificate.qrCodeUrl,
        pdfUrl: br.certificate.pdfUrl,
        courseTitle: br.batch.course.title,
        trainingCentreName: br.batch.trainingCentre.name,
        grade: br.grade,
        totalMarks: br.totalMarks,
      }));

    res.json({
      profile: profile || {
        fullName: req.user.fullName,
        email: req.user.email,
        registrationNo: req.user.registrationNo || 'CAN-REGISTERED',
      },
      enrolledBatches: batchRecords.map((br) => ({
        id: br.id,
        batchName: br.batch.name,
        batchNumber: br.batch.batchNumber,
        courseTitle: br.batch.course.title,
        trainingCentreName: br.batch.trainingCentre.name,
        district: br.batch.trainingCentre.district?.name,
        attendancePct: br.attendancePct,
        theoryMarks: br.theoryMarks,
        practicalMarks: br.practicalMarks,
        totalMarks: br.totalMarks,
        grade: br.grade,
        status: br.status,
        isApproved: br.isApproved,
        hasCertificate: !!br.certificate,
        certificate: br.certificate,
        correctionRequests: br.correctionRequests,
      })),
      certificates,
    });
  } catch (error) {
    console.error('Candidate Dashboard error:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * 2. Candidate Correction Request
 * POST /api/candidate/correction-request
 * Submit request to update profile details or question mark discrepancy
 */
router.post('/correction-request', async (req, res) => {
  try {
    const { candidateRecordId, requestedField, currentValue, requestedValue, reason } = req.body;

    if (!candidateRecordId || !requestedField || !requestedValue || !reason) {
      return res.status(400).json({ error: 'All fields are required to file a correction request.' });
    }

    // Verify candidate owns this record
    const record = await prisma.batchCandidate.findUnique({
      where: { id: candidateRecordId },
    });

    if (!record || record.candidateEmail.toLowerCase() !== req.user.email.toLowerCase()) {
      return res.status(403).json({ error: 'Unauthorized to request correction for this candidate record.' });
    }

    const request = await prisma.candidateCorrectionRequest.create({
      data: {
        candidateId: candidateRecordId,
        requestedField,
        currentValue: String(currentValue || ''),
        requestedValue: String(requestedValue),
        reason,
        status: 'PENDING',
      },
    });

    // Audit log
    await prisma.auditLog.create({
      data: {
        userId: req.user.userId,
        action: 'CANDIDATE_CORRECTION_REQUESTED',
        entityType: 'CandidateCorrectionRequest',
        entityId: request.id,
        details: { requestedField, requestedValue, reason },
      },
    });

    res.status(201).json({
      message: 'Correction request submitted for administrative review.',
      request,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;

