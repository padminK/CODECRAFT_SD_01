import dotenv from 'dotenv';
dotenv.config({ path: 'server/.env' });
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const BASE_URL = 'http://localhost:5000';

async function request(method, path, body = null, headers = {}) {
  const options = {
    method,
    headers: { 'Content-Type': 'application/json', ...headers },
  };
  if (body) options.body = JSON.stringify(body);
  const res = await fetch(`${BASE_URL}${path}`, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = new Error(data.error || data.message || `HTTP ${res.status}`);
    error.status = res.status;
    error.data = data;
    throw error;
  }
  return data;
}

async function testMixedBatchPipeline() {
  console.log('====================================================');
  console.log('  SKILLPASS MIXED CANDIDATE ELIGIBILITY TEST SUITE  ');
  console.log('====================================================\n');

  let passed = 0;
  let failed = 0;

  async function assertStep(title, fn) {
    try {
      process.stdout.write(`Testing: ${title}... `);
      await fn();
      console.log('PASSED [OK]');
      passed++;
    } catch (err) {
      console.log(`FAILED [X]: ${err.message}`);
      failed++;
      throw err;
    }
  }

  try {
    // 1. Authenticate TC
    let tcToken = '';
    let tcId = '';
    await assertStep('1. Authenticate Training Centre', async () => {
      const data = await request('POST', '/api/auth/login', {
        email: 'tcadmin@skillpass.edu',
        password: 'password123',
      });
      tcToken = data.token;
      tcId = data.context?.trainingCentre?.id;
      if (!tcToken || !tcId) throw new Error('Missing token or training centre ID');
    });

    // 2. Fetch Course with known Rule Version (Min Att: 75%, Min Pass: 40%)
    let course = null;
    await assertStep('2. Verify Versioned Course Rule (CS-FSWD-101)', async () => {
      const data = await request('GET', '/api/tc/courses', null, { Authorization: `Bearer ${tcToken}` });
      course = data.find((c) => c.code === 'CS-FSWD-101') || data.find((c) => c.hasActiveRule && c.attendanceRequirement !== null && c.minPassingMarks !== null && (!c.hasPractical || c.minPracticalMarks !== null));
      if (!course) throw new Error('No valid course with active rules found');
    });

    // 3. Create a New Batch for Testing
    let batchId = '';
    await assertStep('3. Create New Batch for Mixed Eligibility Test', async () => {
      const data = await request(
        'POST',
        '/api/tc/batches',
        {
          name: 'Full Stack Cohort Mixed Test 2026',
          courseId: course.id,
          startDate: '2026-06-01',
          endDate: '2026-09-01',
          description: 'Automated test batch for mixed candidate eligibility',
        },
        { Authorization: `Bearer ${tcToken}` }
      );
      batchId = data.id;
      if (!batchId) throw new Error('Failed to create test batch');
    });

    // 4. Ingest Mixed Candidates (Eligible, Ineligible by Attendance, Ineligible by Exam, Ineligible by Both)
    const mixedCandidates = [
      {
        candidateName: 'Eligible Student Alpha',
        candidateEmail: `student.alpha.${Date.now()}@test.edu`,
        candidatePhone: '9876543210',
        attendance: 85, // Passes (>= 75%)
        theoryMarks: 45,
        practicalMarks: 40,
        totalMarks: 85, // Passes (>= 40%)
      },
      {
        candidateName: 'Attendance Failed Beta',
        candidateEmail: `student.beta.${Date.now()}@test.edu`,
        candidatePhone: '9876543211',
        attendance: 60, // FAILS (< 75%)
        theoryMarks: 40,
        practicalMarks: 40,
        totalMarks: 80, // Passes exam, but attendance failed
      },
      {
        candidateName: 'Exam Failed Gamma',
        candidateEmail: `student.gamma.${Date.now()}@test.edu`,
        candidatePhone: '9876543212',
        attendance: 90, // Passes attendance
        theoryMarks: 15,
        practicalMarks: 15,
        totalMarks: 30, // FAILS exam (< 40%)
      },
      {
        candidateName: 'Both Failed Delta',
        candidateEmail: `student.delta.${Date.now()}@test.edu`,
        candidatePhone: '9876543213',
        attendance: 40, // FAILS attendance (< 75%)
        theoryMarks: 10,
        practicalMarks: 15,
        totalMarks: 25, // FAILS exam (< 40%)
      },
    ];

    let uploadRes = null;
    await assertStep('4. Ingest Mixed Candidates & Evaluate Eligibility', async () => {
      uploadRes = await request(
        'POST',
        `/api/tc/batches/${batchId}/candidates`,
        {
          candidates: mixedCandidates,
          fileName: 'mixed_candidates_eval.xlsx',
        },
        { Authorization: `Bearer ${tcToken}` }
      );
      if (uploadRes.validRecordsCount !== 4) {
        throw new Error(`Expected 4 syntax-valid records, got ${uploadRes.validRecordsCount}`);
      }
      if (uploadRes.passedCount !== 1) {
        throw new Error(`Expected 1 eligible candidate, got ${uploadRes.passedCount}`);
      }
      if (uploadRes.ineligibleCount !== 3) {
        throw new Error(`Expected 3 ineligible candidates, got ${uploadRes.ineligibleCount}`);
      }
    });

    // 5. Verify Database State: Ineligible candidates are preserved with exact reasons
    let candidatesInDb = [];
    await assertStep('5. Verify Ineligible Candidates Preserved with Exact Reasons in DB', async () => {
      candidatesInDb = await prisma.batchCandidate.findMany({
        where: { batchId },
        orderBy: { candidateName: 'asc' },
      });

      if (candidatesInDb.length !== 4) {
        throw new Error(`Expected 4 candidates stored in DB, found ${candidatesInDb.length}`);
      }

      const alpha = candidatesInDb.find((c) => c.candidateName.includes('Alpha'));
      const beta = candidatesInDb.find((c) => c.candidateName.includes('Beta'));
      const gamma = candidatesInDb.find((c) => c.candidateName.includes('Gamma'));
      const delta = candidatesInDb.find((c) => c.candidateName.includes('Delta'));

      // Alpha: Eligible
      if (!alpha.isApproved || alpha.status !== 'ELIGIBLE_FOR_CERTIFICATE') {
        throw new Error('Alpha should be ELIGIBLE_FOR_CERTIFICATE');
      }

      // Beta: Attendance failed
      if (beta.isApproved || beta.status !== 'ATTENDANCE_FAILED' || !beta.rejectionReason.includes('Attendance')) {
        throw new Error(`Beta should fail attendance with reason. Got: ${beta.status}, ${beta.rejectionReason}`);
      }

      // Gamma: Exam failed
      if (gamma.isApproved || gamma.status !== 'EXAM_FAILED' || !gamma.rejectionReason.includes('score')) {
        throw new Error(`Gamma should fail exam with reason. Got: ${gamma.status}, ${gamma.rejectionReason}`);
      }

      // Delta: Both failed
      if (delta.isApproved || delta.status !== 'REJECTED' || !delta.rejectionReason.includes('Attendance') || !delta.rejectionReason.includes('score')) {
        throw new Error(`Delta should fail both with reason. Got: ${delta.status}, ${delta.rejectionReason}`);
      }
    });

    // 6. Anti-Falsification Test (Rule 9): TC cannot alter attendance/marks to turn ineligible into eligible
    await assertStep('6. Anti-Falsification: TC Prevented from Falsifying Ineligible Candidate Marks', async () => {
      const beta = candidatesInDb.find((c) => c.candidateName.includes('Beta'));
      try {
        await request(
          'PUT',
          `/api/tc/batches/${batchId}/candidates/${beta.id}`,
          { attendancePct: 90 }, // Attempting to inflate 60% -> 90% to bypass eligibility
          { Authorization: `Bearer ${tcToken}` }
        );
        throw new Error('TC was unexpectedly allowed to falsify candidate attendance!');
      } catch (err) {
        if (err.status === 403) {
          return; // Expected 403 Forbidden!
        }
        throw err;
      }
    });

    // 7. Legitimate Correction Test (Rule 8): TC fixes candidate name typo
    await assertStep('7. Legitimate Correction: TC Corrects Candidate Name Spelling', async () => {
      const alpha = candidatesInDb.find((c) => c.candidateName.includes('Alpha'));
      const data = await request(
        'PUT',
        `/api/tc/batches/${batchId}/candidates/${alpha.id}`,
        { candidateName: 'Eligible Student Alpha Verified' },
        { Authorization: `Bearer ${tcToken}` }
      );
      if (data.candidateName !== 'Eligible Student Alpha Verified') {
        throw new Error('Failed to update candidate name');
      }
    });

    // 8. Submit Mixed Batch (Rule 11): Valid batch with mixed candidates submits successfully
    await assertStep('8. Submit Mixed Batch to District Officer', async () => {
      const data = await request(
        'POST',
        `/api/tc/batches/${batchId}/submit`,
        { remarks: 'Submitting cohort containing both eligible and ineligible candidates.' },
        { Authorization: `Bearer ${tcToken}` }
      );
      if (data.batch.status !== 'SUBMITTED_TO_DISTRICT') {
        throw new Error(`Batch status was not SUBMITTED_TO_DISTRICT: ${data.batch.status}`);
      }
    });

    // 9. District Officer Inspection & Endorsement (Rule 14)
    let doToken = '';
    await assertStep('9. District Officer Reviews Mixed Batch & Endorses', async () => {
      const loginData = await request('POST', '/api/auth/login', {
        email: 'do@skillpass.gov.in',
        password: 'password123',
      });
      doToken = loginData.token;

      // DO inspects batch details
      const detailData = await request('GET', `/api/do/batches/${batchId}`, null, {
        Authorization: `Bearer ${doToken}`,
      });

      if (detailData.candidates.length !== 4) {
        throw new Error('DO cannot see all 4 candidate records');
      }

      // DO endorses batch
      const approveData = await request(
        'POST',
        `/api/do/batches/${batchId}/approve`,
        { remarks: 'District review complete. Forwarding for Quality Audit.' },
        { Authorization: `Bearer ${doToken}` }
      );

      if (approveData.batch.status !== 'UNDER_QUALITY_REVIEW') {
        throw new Error('Batch did not advance to UNDER_QUALITY_REVIEW');
      }
    });

    // 10. Quality Officer Audit & Certificate Generation (Rules 7 & 13)
    let qoToken = '';
    await assertStep('10. Quality Officer Approves: Certificates Issued ONLY for Eligible Candidates', async () => {
      const loginData = await request('POST', '/api/auth/login', {
        email: 'qo@skillpass.gov.in',
        password: 'password123',
      });
      qoToken = loginData.token;

      // QO approves batch and issues certificates
      const qoApproveData = await request(
        'POST',
        `/api/qo/batches/${batchId}/approve`,
        { remarks: 'Quality audit verified. Generating certificates strictly for eligible candidates.' },
        { Authorization: `Bearer ${qoToken}` }
      );

      if (qoApproveData.certificatesIssued !== 1) {
        throw new Error(`Expected exactly 1 certificate issued, got ${qoApproveData.certificatesIssued}`);
      }
    });

    // 11. Final Verification of Database Integrity
    await assertStep('11. Final Database Audit: Ineligible Candidates Retained Without Certificates', async () => {
      const finalCandidates = await prisma.batchCandidate.findMany({
        where: { batchId },
        include: { certificate: true },
      });

      const eligible = finalCandidates.find((c) => c.isApproved);
      const ineligibles = finalCandidates.filter((c) => !c.isApproved);

      // Eligible candidate must have certificate
      if (!eligible || !eligible.certificate || eligible.status !== 'CERTIFIED') {
        throw new Error('Eligible candidate was not certified with a certificate');
      }

      // Ineligible candidates must NOT have certificates
      if (ineligibles.length !== 3) {
        throw new Error(`Expected 3 ineligible candidates, found ${ineligibles.length}`);
      }

      for (const inelig of ineligibles) {
        if (inelig.certificate !== null) {
          throw new Error(`VIOLATION: Ineligible candidate ${inelig.candidateName} was issued a certificate!`);
        }
        if (!inelig.rejectionReason) {
          throw new Error(`Ineligible candidate ${inelig.candidateName} is missing rejectionReason`);
        }
      }
    });

    console.log('\n====================================================');
    console.log(`ALL TESTS PASSED: ${passed} passed, ${failed} failed`);
    console.log('Mixed candidate eligibility pipeline is 100% verified.');
    console.log('====================================================');
  } finally {
    await prisma.$disconnect();
  }
}

testMixedBatchPipeline().catch((err) => {
  console.error('Test Suite Encountered Fatal Error:', err);
  process.exit(1);
});
