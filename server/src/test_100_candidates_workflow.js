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

async function run100CandidatesWorkflowTest() {
  console.log('========================================================================');
  console.log('   SKILLPASS 100-CANDIDATE BENCHMARK: ELIGIBLE, INELIGIBLE & INVALID   ');
  console.log('========================================================================\n');

  let passed = 0;
  let failed = 0;

  async function step(title, fn) {
    try {
      process.stdout.write(`Testing: ${title}... `);
      await fn();
      console.log('PASSED [OK]');
      passed++;
    } catch (err) {
      console.log(`FAILED [X]: ${err.message}`);
      if (err.data) {
        console.log(`   Response Data:`, JSON.stringify(err.data));
      }
      failed++;
      throw err;
    }
  }

  try {
    // 1. Authenticate Roles
    let tcToken = '';
    let doToken = '';
    let qoToken = '';

    await step('1. Authenticate TC, DO, and QO users', async () => {
      const tcRes = await request('POST', '/api/auth/login', {
        email: 'tcadmin@skillpass.edu',
        password: 'password123',
      });
      tcToken = tcRes.token;

      const doRes = await request('POST', '/api/auth/login', {
        email: 'do@skillpass.gov.in',
        password: 'password123',
      });
      doToken = doRes.token;

      const qoRes = await request('POST', '/api/auth/login', {
        email: 'qo@skillpass.gov.in',
        password: 'password123',
      });
      qoToken = qoRes.token;

      if (!tcToken || !doToken || !qoToken) throw new Error('Authentication failed');
    });

    // 2. Fetch Active Course
    let course = null;
    await step('2. Fetch Course (CS-FSWD-101)', async () => {
      const courses = await request('GET', '/api/tc/courses', null, { Authorization: `Bearer ${tcToken}` });
      course = courses.find((c) => c.code === 'CS-FSWD-101') || courses.find((c) => c.hasActiveRule && c.attendanceRequirement !== null && c.minPassingMarks !== null && (!c.hasPractical || c.minPracticalMarks !== null));
      if (!course) throw new Error('No valid course with active rules found');
    });

    // 3. Create Batch for 100 Candidates Benchmark
    let batchId = '';
    await step('3. Create 100-Candidate Benchmark Batch', async () => {
      const batchRes = await request(
        'POST',
        '/api/tc/batches',
        {
          name: `100 Candidates Audit Benchmark ${Date.now()}`,
          courseId: course.id,
          startDate: '2026-06-01',
          endDate: '2026-09-01',
          description: 'Benchmark cohort of 100 candidates: 70 eligible, 20 ineligible, 10 invalid',
        },
        { Authorization: `Bearer ${tcToken}` }
      );
      batchId = batchRes.id;
      if (!batchId) throw new Error('Failed to create benchmark batch');
    });

    // 4. Generate 100 Candidate Records:
    // - 70 Eligible (Passed training, att >= 75%, theory >= 40, practical >= 40)
    // - 20 Ineligible (5 training incomplete, 5 low attendance, 5 low theory, 5 low practical)
    // - 10 Invalid (3 missing name, 3 malformed email, 2 invalid phone, 2 out-of-range attendance)
    const timestamp = Date.now();
    const candidatePayload = [];

    // 70 Eligible candidates
    for (let i = 1; i <= 70; i++) {
      candidatePayload.push({
        candidateCode: `CAN-ELIG-${String(i).padStart(3, '0')}`,
        candidateName: `Eligible Candidate ${i}`,
        candidateEmail: `eligible.${i}.${timestamp}@test.skillpass.edu`,
        candidatePhone: `98765${String(i).padStart(5, '0')}`,
        trainingCompleted: true,
        trainingCompletionStatus: 'COMPLETED',
        attendance: 80 + (i % 20), // 80% to 99%
        theoryMarks: 45,
        practicalMarks: 45,
        totalMarks: 90,
      });
    }

    // 20 Ineligible candidates
    // Group 1: 5 Training Incomplete
    for (let i = 1; i <= 5; i++) {
      candidatePayload.push({
        candidateCode: `CAN-INEL-TR-${i}`,
        candidateName: `Ineligible Training ${i}`,
        candidateEmail: `inel.tr.${i}.${timestamp}@test.skillpass.edu`,
        candidatePhone: `98766${String(i).padStart(5, '0')}`,
        trainingCompleted: false,
        trainingCompletionStatus: 'INCOMPLETE',
        attendance: 85,
        theoryMarks: 45,
        practicalMarks: 45,
        totalMarks: 90,
      });
    }

    // Group 2: 5 Attendance Failures (< 75%)
    for (let i = 1; i <= 5; i++) {
      candidatePayload.push({
        candidateCode: `CAN-INEL-ATT-${i}`,
        candidateName: `Ineligible Attendance ${i}`,
        candidateEmail: `inel.att.${i}.${timestamp}@test.skillpass.edu`,
        candidatePhone: `98767${String(i).padStart(5, '0')}`,
        trainingCompleted: true,
        trainingCompletionStatus: 'COMPLETED',
        attendance: 55 + i, // 56% to 60% (< 75%)
        theoryMarks: 45,
        practicalMarks: 45,
        totalMarks: 90,
      });
    }

    // Group 3: 5 Theory Failures (< 40)
    for (let i = 1; i <= 5; i++) {
      candidatePayload.push({
        candidateCode: `CAN-INEL-TH-${i}`,
        candidateName: `Ineligible Theory ${i}`,
        candidateEmail: `inel.th.${i}.${timestamp}@test.skillpass.edu`,
        candidatePhone: `98768${String(i).padStart(5, '0')}`,
        trainingCompleted: true,
        trainingCompletionStatus: 'COMPLETED',
        attendance: 85,
        theoryMarks: 25 + i, // 26 to 30 (< 40)
        practicalMarks: 45,
        totalMarks: 75,
      });
    }

    // Group 4: 5 Practical Failures (< 40)
    for (let i = 1; i <= 5; i++) {
      candidatePayload.push({
        candidateCode: `CAN-INEL-PR-${i}`,
        candidateName: `Ineligible Practical ${i}`,
        candidateEmail: `inel.pr.${i}.${timestamp}@test.skillpass.edu`,
        candidatePhone: `98769${String(i).padStart(5, '0')}`,
        trainingCompleted: true,
        trainingCompletionStatus: 'COMPLETED',
        attendance: 85,
        theoryMarks: 45,
        practicalMarks: 20 + i, // 21 to 25 (< 40)
        totalMarks: 70,
      });
    }

    // 10 Invalid records
    // 3 with missing name
    for (let i = 1; i <= 3; i++) {
      candidatePayload.push({
        candidateCode: `CAN-INV-NAME-${i}`,
        candidateName: '', // Missing name!
        candidateEmail: `inv.name.${i}.${timestamp}@test.skillpass.edu`,
        candidatePhone: `98770${String(i).padStart(5, '0')}`,
        trainingCompleted: true,
        trainingCompletionStatus: 'COMPLETED',
        attendance: 85,
        theoryMarks: 45,
        practicalMarks: 45,
        totalMarks: 90,
      });
    }

    // 3 with malformed email
    for (let i = 1; i <= 3; i++) {
      candidatePayload.push({
        candidateCode: `CAN-INV-EMAIL-${i}`,
        candidateName: `Invalid Email Candidate ${i}`,
        candidateEmail: `not-a-valid-email-${i}`, // Malformed email!
        candidatePhone: `98771${String(i).padStart(5, '0')}`,
        trainingCompleted: true,
        trainingCompletionStatus: 'COMPLETED',
        attendance: 85,
        theoryMarks: 45,
        practicalMarks: 45,
        totalMarks: 90,
      });
    }

    // 2 with invalid phone (< 10 digits)
    for (let i = 1; i <= 2; i++) {
      candidatePayload.push({
        candidateCode: `CAN-INV-PHONE-${i}`,
        candidateName: `Invalid Phone Candidate ${i}`,
        candidateEmail: `inv.phone.${i}.${timestamp}@test.skillpass.edu`,
        candidatePhone: `1234${i}`, // < 10 digits!
        trainingCompleted: true,
        trainingCompletionStatus: 'COMPLETED',
        attendance: 85,
        theoryMarks: 45,
        practicalMarks: 45,
        totalMarks: 90,
      });
    }

    // 2 with attendance outside 0-100%
    candidatePayload.push({
      candidateCode: 'CAN-INV-ATT-HIGH',
      candidateName: 'Excessive Attendance Candidate',
      candidateEmail: `inv.att.high.${timestamp}@test.skillpass.edu`,
      candidatePhone: '9877200001',
      trainingCompleted: true,
      trainingCompletionStatus: 'COMPLETED',
      attendance: 150, // > 100%!
      theoryMarks: 45,
      practicalMarks: 45,
      totalMarks: 90,
    });

    candidatePayload.push({
      candidateCode: 'CAN-INV-ATT-NEG',
      candidateName: 'Negative Attendance Candidate',
      candidateEmail: `inv.att.neg.${timestamp}@test.skillpass.edu`,
      candidatePhone: '9877200002',
      trainingCompleted: true,
      trainingCompletionStatus: 'COMPLETED',
      attendance: -15, // < 0%!
      theoryMarks: 45,
      practicalMarks: 45,
      totalMarks: 90,
    });

    // 5. Upload all 100 candidates
    let uploadRes = null;
    await step('4. Ingest All 100 Candidates and Verify Counts (70 Eligible, 20 Ineligible, 10 Invalid)', async () => {
      uploadRes = await request(
        'POST',
        `/api/tc/batches/${batchId}/candidates`,
        { candidates: candidatePayload, fileName: 'benchmark_100_candidates.json' },
        { Authorization: `Bearer ${tcToken}` }
      );

      if (uploadRes.totalCandidates !== 100) {
        throw new Error(`Expected 100 total candidates, got ${uploadRes.totalCandidates}`);
      }
      if (uploadRes.eligibleCandidates !== 70) {
        throw new Error(`Expected exactly 70 eligible candidates, got ${uploadRes.eligibleCandidates}`);
      }
      if (uploadRes.ineligibleCandidates !== 20) {
        throw new Error(`Expected exactly 20 ineligible candidates, got ${uploadRes.ineligibleCandidates}`);
      }
      if (uploadRes.invalidCandidates !== 10) {
        throw new Error(`Expected exactly 10 invalid candidates, got ${uploadRes.invalidCandidates}`);
      }
    });

    // 6. Verify All 100 records in Database
    let dbCandidates = [];
    await step('5. Verify Exactly 100 Candidates Stored in Database', async () => {
      dbCandidates = await prisma.batchCandidate.findMany({
        where: { batchId },
        orderBy: { rowNumber: 'asc' },
      });

      if (dbCandidates.length !== 100) {
        throw new Error(`Expected 100 candidates stored in DB, found ${dbCandidates.length}`);
      }

      const eligibleInDb = dbCandidates.filter((c) => c.finalEligibility === 'ELIGIBLE').length;
      const ineligibleInDb = dbCandidates.filter((c) => c.finalEligibility === 'INELIGIBLE').length;
      const invalidInDb = dbCandidates.filter((c) => c.dataValidationStatus === 'INVALID').length;

      if (eligibleInDb !== 70) throw new Error(`Expected 70 eligible in DB, found ${eligibleInDb}`);
      if (ineligibleInDb !== 20) throw new Error(`Expected 20 ineligible in DB, found ${ineligibleInDb}`);
      if (invalidInDb !== 10) throw new Error(`Expected 10 invalid in DB, found ${invalidInDb}`);
    });

    // 7. Verify Batch Submission is Strictly Blocked
    await step('6. Verify Batch Submission is Blocked while 10 Invalid Records Exist', async () => {
      let blocked = false;
      try {
        await request(
          'POST',
          `/api/tc/batches/${batchId}/submit`,
          { remarks: 'Attempting invalid submission' },
          { Authorization: `Bearer ${tcToken}` }
        );
      } catch (err) {
        if (err.status === 400 && err.message.includes('invalid')) {
          blocked = true;
        } else {
          throw err;
        }
      }

      if (!blocked) {
        throw new Error('Batch submission was not blocked despite having 10 invalid candidate records!');
      }
    });

    // 8. Correct the 10 Invalid Records Inline
    await step('7. TC Corrects All 10 Invalid Records via PUT /candidates/:id and Revalidates', async () => {
      const invalidRecords = dbCandidates.filter((c) => c.dataValidationStatus === 'INVALID');
      if (invalidRecords.length !== 10) {
        throw new Error(`Expected 10 invalid records, found ${invalidRecords.length}`);
      }

      for (let i = 0; i < invalidRecords.length; i++) {
        const inv = invalidRecords[i];
        await request(
          'PUT',
          `/api/tc/batches/${batchId}/candidates/${inv.id}`,
          {
            candidateName: `Corrected Candidate ${i + 1}`,
            candidateEmail: `corrected.${i + 1}.${timestamp}@test.skillpass.edu`,
            candidatePhone: `98799${String(i).padStart(5, '0')}`,
            attendancePct: 50, // Valid attendance (50%), but below 75% -> correctly classified as INELIGIBLE!
          },
          { Authorization: `Bearer ${tcToken}` }
        );
      }

      // Trigger revalidation
      const revalRes = await request(
        'POST',
        `/api/tc/batches/${batchId}/validate`,
        {},
        { Authorization: `Bearer ${tcToken}` }
      );

      if (revalRes.invalidCandidates !== 0) {
        throw new Error(`Expected 0 invalid candidates after corrections, got ${revalRes.invalidCandidates}`);
      }

      // Check recalculated database counts
      const updatedBatch = await prisma.batch.findUnique({ where: { id: batchId } });
      if (updatedBatch.invalidCandidates !== 0) {
        throw new Error(`Batch.invalidCandidates in DB is ${updatedBatch.invalidCandidates}, expected 0`);
      }
      if (updatedBatch.passedCandidates !== 70) {
        throw new Error(`Expected exactly 70 eligible candidates, got ${updatedBatch.passedCandidates}`);
      }
      if (updatedBatch.ineligibleCandidates !== 30) {
        throw new Error(`Expected exactly 30 ineligible candidates (20 original + 10 corrected), got ${updatedBatch.ineligibleCandidates}`);
      }
    });

    // 9. Batch Submission with 0 Invalid Records
    await step('8. Submit Batch to District Officer (0 Invalid, 70 Eligible, 30 Ineligible)', async () => {
      const submitRes = await request(
        'POST',
        `/api/tc/batches/${batchId}/submit`,
        { remarks: 'Submitting 100 candidates with all syntax errors corrected.' },
        { Authorization: `Bearer ${tcToken}` }
      );

      const status = submitRes.batch?.status || submitRes.status;
      if (status !== 'SUBMITTED_TO_DISTRICT') {
        throw new Error(`Expected status SUBMITTED_TO_DISTRICT, got ${status}`);
      }
    });

    // 10. District Officer Review & Approval
    await step('9. District Officer Reviews & Endorses Batch', async () => {
      // DO inspects batch
      const doBatch = await request('GET', `/api/do/batches/${batchId}`, null, {
        Authorization: `Bearer ${doToken}`,
      });

      if (doBatch.candidates.length !== 100) {
        throw new Error(`DO expected to see 100 candidates, saw ${doBatch.candidates.length}`);
      }

      // DO approves
      const doApprove = await request(
        'POST',
        `/api/do/batches/${batchId}/approve`,
        { remarks: 'District review passed for 100-candidate cohort.' },
        { Authorization: `Bearer ${doToken}` }
      );

      const status = doApprove.batch?.status || doApprove.status;
      if (status !== 'UNDER_QUALITY_REVIEW') {
        throw new Error(`Expected status UNDER_QUALITY_REVIEW, got ${status}`);
      }
    });

    // 11. Quality Officer Audit & Certificate Issuance
    await step('10. Quality Officer Approves: Exactly 70 Certificates Issued, 0 for Ineligibles', async () => {
      const qoApprove = await request(
        'POST',
        `/api/qo/batches/${batchId}/approve`,
        { remarks: 'Quality audit certified. Issuing certificates strictly for eligible candidates.' },
        { Authorization: `Bearer ${qoToken}` }
      );

      if (qoApprove.certificatesIssued !== 70) {
        throw new Error(`Expected exactly 70 certificates issued, got ${qoApprove.certificatesIssued}`);
      }

      // Check database certificates
      const allCertsInDb = await prisma.certificate.findMany({
        where: { batchId },
      });

      if (allCertsInDb.length !== 70) {
        throw new Error(`Expected exactly 70 certificates in database, found ${allCertsInDb.length}`);
      }

      // Verify ineligible candidates have ZERO certificates
      const ineligiblesInDb = await prisma.batchCandidate.findMany({
        where: { batchId, finalEligibility: 'INELIGIBLE' },
        include: { certificate: true },
      });

      if (ineligiblesInDb.length !== 30) {
        throw new Error(`Expected 30 ineligible candidates in database, found ${ineligiblesInDb.length}`);
      }

      for (const inel of ineligiblesInDb) {
        if (inel.certificate !== null) {
          throw new Error(`SECURITY BREACH: Ineligible candidate ${inel.id} received a certificate!`);
        }
      }
    });

    console.log('\n========================================================================');
    console.log(`  ALL ${passed} BENCHMARK WORKFLOW STEPS COMPLETED WITH 100% SUCCESS!  `);
    console.log('========================================================================\n');
  } catch (error) {
    console.error('\nBenchmark workflow test failed:', error);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

run100CandidatesWorkflowTest();

