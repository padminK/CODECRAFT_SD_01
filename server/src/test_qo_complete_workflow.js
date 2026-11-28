import dotenv from 'dotenv';
dotenv.config({ path: 'server/.env' });
import { PrismaClient, BatchStatus } from '@prisma/client';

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
  return { status: res.status, data };
}

async function runQoCompleteWorkflowSuite() {
  console.log('========================================================================');
  console.log('  SKILLPASS COMPLETE QUALITY OFFICER (QO) WORKFLOW SUITE (TESTS A - J) ');
  console.log('========================================================================\n');

  let passed = 0;
  let failed = 0;

  async function test(name, fn) {
    try {
      process.stdout.write(`Testing: ${name}... `);
      await fn();
      console.log('PASSED [OK]');
      passed++;
    } catch (err) {
      console.log(`FAILED [X]: ${err.message}`);
      failed++;
    }
  }

  const cleanupBatchIds = [];

  try {
    // 1. Authenticate All System Roles
    const [loginAdmin, loginDo, loginQo, loginTc] = await Promise.all([
      request('POST', '/api/auth/login', { email: 'admin@skillpass.gov.in', password: 'password123' }),
      request('POST', '/api/auth/login', { email: 'do@skillpass.gov.in', password: 'password123' }),
      request('POST', '/api/auth/login', { email: 'qo@skillpass.gov.in', password: 'password123' }),
      request('POST', '/api/auth/login', { email: 'tcadmin@skillpass.edu', password: 'password123' }),
    ]);

    const adminToken = loginAdmin.data.token;
    const doToken = loginDo.data.token;
    const qoToken = loginQo.data.token;
    const tcToken = loginTc.data.token;

    if (!adminToken || !doToken || !qoToken || !tcToken) {
      throw new Error(`Authentication failed: admin=${Boolean(adminToken)}, do=${Boolean(doToken)}, qo=${Boolean(qoToken)}, tc=${Boolean(tcToken)}`);
    }

    const tc = await prisma.trainingCentre.findFirst({ include: { district: true } });
    const course = await prisma.course.findFirst({ include: { rules: { where: { isActive: true }, take: 1 } } });
    const courseRule = course.rules[0];

    // =========================================================================
    // TEST A: Complete Happy Path (TC -> DO -> QO -> State Admin)
    // =========================================================================
    await test('Test A: Happy Path (TC Submits -> DO Approves -> QO Receives -> QO Approves -> State Admin Receives)', async () => {
      // 1. TC creates batch with 2 eligible candidates
      const b = await prisma.batch.create({
        data: {
          batchNumber: `TEST-A-${Date.now()}`,
          name: 'Test A Happy Path Batch',
          trainingCentreId: tc.id,
          courseId: course.id,
          courseRuleId: courseRule.id,
          courseRuleVersion: courseRule.version,
          startDate: new Date('2026-06-01'),
          endDate: new Date('2026-08-01'),
          status: BatchStatus.DATA_UPLOADED,
          totalCandidates: 2,
          passedCandidates: 2,
          ineligibleCandidates: 0,
          invalidCandidates: 0,
        },
      });
      cleanupBatchIds.push(b.id);

      const c1 = await prisma.batchCandidate.create({
        data: {
          batchId: b.id,
          candidateName: 'Happy Path Candidate One',
          candidateEmail: `happy1-${Date.now()}@example.com`,
          candidatePhone: '9876543210',
          attendancePct: 92,
          theoryMarks: 85,
          practicalMarks: 90,
          totalMarks: 87.5,
          finalEligibility: 'ELIGIBLE',
          dataValidationStatus: 'VALID',
          status: 'ELIGIBLE_FOR_CERTIFICATE',
        },
      });

      const c2 = await prisma.batchCandidate.create({
        data: {
          batchId: b.id,
          candidateName: 'Happy Path Candidate Two',
          candidateEmail: `happy2-${Date.now()}@example.com`,
          candidatePhone: '9876543211',
          attendancePct: 88,
          theoryMarks: 80,
          practicalMarks: 82,
          totalMarks: 81,
          finalEligibility: 'ELIGIBLE',
          dataValidationStatus: 'VALID',
          status: 'ELIGIBLE_FOR_CERTIFICATE',
        },
      });

      // TC submits to DO
      const subRes = await request('POST', `/api/tc/batches/${b.id}/submit`, {}, { Authorization: `Bearer ${tcToken}` });
      if (subRes.status !== 200) throw new Error(`TC submit failed: ${JSON.stringify(subRes.data)}`);

      // DO approves to QO
      const doAppRes = await request('POST', `/api/do/batches/${b.id}/approve`, { remarks: 'DO approved Test A' }, { Authorization: `Bearer ${doToken}` });
      if (doAppRes.status !== 200) throw new Error(`DO approve failed: ${JSON.stringify(doAppRes.data)}`);

      // Verify batch in QO queue
      const qoQueue = await request('GET', '/api/qo/batches?status=UNDER_QUALITY_REVIEW', null, { Authorization: `Bearer ${qoToken}` });
      const foundInQo = qoQueue.data.data?.some((x) => x.id === b.id);
      if (!foundInQo) throw new Error('Batch did not appear in QO queue after DO approval.');

      // QO approves
      const qoAppRes = await request('POST', `/api/qo/batches/${b.id}/approve`, { remarks: 'QO verified all records against Course Rules.' }, { Authorization: `Bearer ${qoToken}` });
      if (qoAppRes.status !== 200) throw new Error(`QO approve failed: ${JSON.stringify(qoAppRes.data)}`);

      // Verify DB status
      const updatedB = await prisma.batch.findUnique({ where: { id: b.id }, include: { candidates: { include: { certificate: true } } } });
      if (updatedB.status !== BatchStatus.APPROVED_FOR_ISSUANCE) throw new Error(`Expected APPROVED_FOR_ISSUANCE, got ${updatedB.status}`);

      // Verify Certificates created
      const certCount = updatedB.candidates.filter((c) => c.certificate !== null).length;
      if (certCount !== 2) throw new Error(`Expected 2 certificates, got ${certCount}`);

      // Verify State Admin receives batch and certificates
      const adminBatch = await request('GET', `/api/admin/batches/${b.id}`, null, { Authorization: `Bearer ${adminToken}` });
      if (adminBatch.status !== 200) throw new Error(`State Admin cannot inspect approved batch: ${adminBatch.status}`);
    });

    // =========================================================================
    // TEST B: DO Return & Resubmission Workflow
    // =========================================================================
    await test('Test B: DO Return & Resubmission (TC Corrects -> TC Resubmits -> DO Approves -> QO Receives)', async () => {
      const b = await prisma.batch.create({
        data: {
          batchNumber: `TEST-B-${Date.now()}`,
          name: 'Test B DO Return Batch',
          trainingCentreId: tc.id,
          courseId: course.id,
          courseRuleId: courseRule.id,
          courseRuleVersion: courseRule.version,
          startDate: new Date('2026-06-01'),
          endDate: new Date('2026-08-01'),
          status: BatchStatus.SUBMITTED_TO_DISTRICT,
          totalCandidates: 1,
          passedCandidates: 1,
          ineligibleCandidates: 0,
          invalidCandidates: 0,
        },
      });
      cleanupBatchIds.push(b.id);

      const cand = await prisma.batchCandidate.create({
        data: {
          batchId: b.id,
          candidateName: 'Initial Name',
          candidateEmail: `testb-${Date.now()}@example.com`,
          candidatePhone: '9876543212',
          attendancePct: 90,
          theoryMarks: 40,
          practicalMarks: 40,
          totalMarks: 80,
          finalEligibility: 'ELIGIBLE',
          dataValidationStatus: 'VALID',
          status: 'ELIGIBLE_FOR_CERTIFICATE',
        },
      });

      // DO returns batch
      const doRetRes = await request('POST', `/api/do/batches/${b.id}/return`, { remarks: 'DO found candidate name typo' }, { Authorization: `Bearer ${doToken}` });
      if (doRetRes.status !== 200) throw new Error(`DO return failed: ${JSON.stringify(doRetRes.data)}`);

      // Verify status is DO_RETURNED
      let checkB = await prisma.batch.findUnique({ where: { id: b.id } });
      if (checkB.status !== BatchStatus.DO_RETURNED) throw new Error(`Expected DO_RETURNED, got ${checkB.status}`);

      // TC corrects candidate
      const updateRes = await request(
        'PUT',
        `/api/tc/batches/${b.id}/candidates/${cand.id}`,
        {
          candidateName: 'Corrected Name',
          candidateEmail: cand.candidateEmail,
          candidatePhone: cand.candidatePhone,
          attendancePct: 90,
          theoryMarks: 40,
          practicalMarks: 40,
        },
        { Authorization: `Bearer ${tcToken}` }
      );
      if (updateRes.status !== 200) throw new Error(`TC correction failed: ${JSON.stringify(updateRes.data)}`);

      // TC resubmits
      const resubRes = await request('POST', `/api/tc/batches/${b.id}/submit`, {}, { Authorization: `Bearer ${tcToken}` });
      if (resubRes.status !== 200) throw new Error(`TC resubmit failed: ${JSON.stringify(resubRes.data)}`);

      // DO approves resubmitted batch
      const doAppRes = await request('POST', `/api/do/batches/${b.id}/approve`, { remarks: 'Correction verified and approved.' }, { Authorization: `Bearer ${doToken}` });
      if (doAppRes.status !== 200) throw new Error(`DO approval after return failed: ${JSON.stringify(doAppRes.data)}`);

      // Verify QO receives
      checkB = await prisma.batch.findUnique({ where: { id: b.id } });
      if (checkB.status !== BatchStatus.UNDER_QUALITY_REVIEW) throw new Error(`Expected UNDER_QUALITY_REVIEW, got ${checkB.status}`);
    });

    // =========================================================================
    // TEST C: QO Return & Resubmission Workflow
    // =========================================================================
    await test('Test C: QO Return & Resubmission (QO Returns -> TC Corrects -> TC Resubmits to DO -> DO Approves -> QO Receives)', async () => {
      const b = await prisma.batch.create({
        data: {
          batchNumber: `TEST-C-${Date.now()}`,
          name: 'Test C QO Return Batch',
          trainingCentreId: tc.id,
          courseId: course.id,
          courseRuleId: courseRule.id,
          courseRuleVersion: courseRule.version,
          startDate: new Date('2026-06-01'),
          endDate: new Date('2026-08-01'),
          status: BatchStatus.UNDER_QUALITY_REVIEW,
          totalCandidates: 1,
          passedCandidates: 1,
          ineligibleCandidates: 0,
          invalidCandidates: 0,
        },
      });
      cleanupBatchIds.push(b.id);

      const cand = await prisma.batchCandidate.create({
        data: {
          batchId: b.id,
          candidateName: 'Test C Candidate',
          candidateEmail: `testc-${Date.now()}@example.com`,
          candidatePhone: '9876543213',
          attendancePct: 90,
          theoryMarks: 40,
          practicalMarks: 40,
          totalMarks: 80,
          finalEligibility: 'ELIGIBLE',
          dataValidationStatus: 'VALID',
          status: 'ELIGIBLE_FOR_CERTIFICATE',
        },
      });

      // QO returns batch with inspection remarks
      const qoRetRes = await request('POST', `/api/qo/batches/${b.id}/return`, { remarks: 'Practical assessment score sheet needs re-upload.' }, { Authorization: `Bearer ${qoToken}` });
      if (qoRetRes.status !== 200) throw new Error(`QO return failed: ${JSON.stringify(qoRetRes.data)}`);

      let checkB = await prisma.batch.findUnique({ where: { id: b.id } });
      if (checkB.status !== BatchStatus.QUALITY_REJECTED) throw new Error(`Expected QUALITY_REJECTED, got ${checkB.status}`);

      // TC corrects permitted candidate fields
      const patchRes = await request(
        'PUT',
        `/api/tc/batches/${b.id}/candidates/${cand.id}`,
        {
          candidateName: 'Test C Candidate Verified',
          candidateEmail: cand.candidateEmail,
          candidatePhone: cand.candidatePhone,
          attendancePct: 90,
          theoryMarks: 40,
          practicalMarks: 40,
        },
        { Authorization: `Bearer ${tcToken}` }
      );
      if (patchRes.status !== 200) throw new Error(`TC correction on QUALITY_REJECTED failed: ${JSON.stringify(patchRes.data)}`);

      // TC resubmits (must go back to DO for governance)
      const resubRes = await request('POST', `/api/tc/batches/${b.id}/submit`, {}, { Authorization: `Bearer ${tcToken}` });
      if (resubRes.status !== 200) throw new Error(`TC resubmit failed: ${JSON.stringify(resubRes.data)}`);

      checkB = await prisma.batch.findUnique({ where: { id: b.id } });
      if (checkB.status !== BatchStatus.SUBMITTED_TO_DISTRICT) throw new Error(`Expected SUBMITTED_TO_DISTRICT after resubmit, got ${checkB.status}`);

      // DO approves resubmitted batch
      const doAppRes = await request('POST', `/api/do/batches/${b.id}/approve`, { remarks: 'Re-verified after QO return.' }, { Authorization: `Bearer ${doToken}` });
      if (doAppRes.status !== 200) throw new Error(`DO approve failed: ${JSON.stringify(doAppRes.data)}`);

      checkB = await prisma.batch.findUnique({ where: { id: b.id } });
      if (checkB.status !== BatchStatus.UNDER_QUALITY_REVIEW) throw new Error(`Expected UNDER_QUALITY_REVIEW, got ${checkB.status}`);
    });

    // =========================================================================
    // TEST D: DO Rejection Quarantine
    // =========================================================================
    await test('Test D: DO Rejection Quarantine (DO Rejects -> QO Queue Strictly Excludes Batch)', async () => {
      const b = await prisma.batch.create({
        data: {
          batchNumber: `TEST-D-${Date.now()}`,
          name: 'Test D DO Reject Batch',
          trainingCentreId: tc.id,
          courseId: course.id,
          courseRuleId: courseRule.id,
          courseRuleVersion: courseRule.version,
          startDate: new Date('2026-06-01'),
          endDate: new Date('2026-08-01'),
          status: BatchStatus.SUBMITTED_TO_DISTRICT,
          totalCandidates: 1,
        },
      });
      cleanupBatchIds.push(b.id);

      // DO rejects batch
      const doRejRes = await request('POST', `/api/do/batches/${b.id}/reject`, { remarks: 'Severe non-compliance' }, { Authorization: `Bearer ${doToken}` });
      if (doRejRes.status !== 200) throw new Error(`DO reject failed: ${JSON.stringify(doRejRes.data)}`);

      const checkB = await prisma.batch.findUnique({ where: { id: b.id } });
      if (checkB.status !== BatchStatus.DO_REJECTED) throw new Error(`Expected DO_REJECTED, got ${checkB.status}`);

      // Verify batch NEVER appears in QO active queue
      const qoQueue = await request('GET', '/api/qo/batches?status=UNDER_QUALITY_REVIEW', null, { Authorization: `Bearer ${qoToken}` });
      const foundInQo = qoQueue.data.data?.some((x) => x.id === b.id);
      if (foundInQo) throw new Error('DO_REJECTED batch leaked into QO review queue!');

      // Verify QO cannot approve it
      const qoAppRes = await request('POST', `/api/qo/batches/${b.id}/approve`, { remarks: 'Attempt bypass' }, { Authorization: `Bearer ${qoToken}` });
      if (qoAppRes.status !== 400) throw new Error(`QO approve on DO_REJECTED should be 400, got ${qoAppRes.status}`);
    });

    // =========================================================================
    // TEST E: Invalid QO Return / Status Guard
    // =========================================================================
    await test('Test E: Invalid QO Return / Status Guard (QO Return on DRAFT / SUBMITTED_TO_DISTRICT -> HTTP 400)', async () => {
      const bDraft = await prisma.batch.create({
        data: {
          batchNumber: `TEST-E1-${Date.now()}`,
          name: 'Test E Draft Batch',
          trainingCentreId: tc.id,
          courseId: course.id,
          courseRuleId: courseRule.id,
          courseRuleVersion: courseRule.version,
          startDate: new Date('2026-06-01'),
          endDate: new Date('2026-08-01'),
          status: BatchStatus.DRAFT,
          totalCandidates: 0,
        },
      });
      cleanupBatchIds.push(bDraft.id);

      const bSubmitted = await prisma.batch.create({
        data: {
          batchNumber: `TEST-E2-${Date.now()}`,
          name: 'Test E Submitted Batch',
          trainingCentreId: tc.id,
          courseId: course.id,
          courseRuleId: courseRule.id,
          courseRuleVersion: courseRule.version,
          startDate: new Date('2026-06-01'),
          endDate: new Date('2026-08-01'),
          status: BatchStatus.SUBMITTED_TO_DISTRICT,
          totalCandidates: 0,
        },
      });
      cleanupBatchIds.push(bSubmitted.id);

      // Attempt QO return on DRAFT
      const retDraft = await request('POST', `/api/qo/batches/${bDraft.id}/return`, { remarks: 'Premature return' }, { Authorization: `Bearer ${qoToken}` });
      if (retDraft.status !== 400) throw new Error(`Expected HTTP 400 on DRAFT return, got ${retDraft.status}`);

      // Attempt QO return on SUBMITTED_TO_DISTRICT
      const retSub = await request('POST', `/api/qo/batches/${bSubmitted.id}/return`, { remarks: 'Premature return' }, { Authorization: `Bearer ${qoToken}` });
      if (retSub.status !== 400) throw new Error(`Expected HTTP 400 on SUBMITTED_TO_DISTRICT return, got ${retSub.status}`);
    });

    // =========================================================================
    // TEST F: Concurrent QO Approval Race Condition
    // =========================================================================
    await test('Test F: Concurrent QO Approval Race Condition (Two simultaneous approvals -> 1 success [200], 1 conflict [409])', async () => {
      const b = await prisma.batch.create({
        data: {
          batchNumber: `TEST-F-${Date.now()}`,
          name: 'Test F Concurrency Batch',
          trainingCentreId: tc.id,
          courseId: course.id,
          courseRuleId: courseRule.id,
          courseRuleVersion: courseRule.version,
          startDate: new Date('2026-06-01'),
          endDate: new Date('2026-08-01'),
          status: BatchStatus.UNDER_QUALITY_REVIEW,
          totalCandidates: 1,
          passedCandidates: 1,
        },
      });
      cleanupBatchIds.push(b.id);

      const cand = await prisma.batchCandidate.create({
        data: {
          batchId: b.id,
          candidateName: 'Concurrent Candidate',
          candidateEmail: `testf-${Date.now()}@example.com`,
          candidatePhone: '9876543214',
          attendancePct: 95,
          theoryMarks: 85,
          practicalMarks: 85,
          totalMarks: 85,
          finalEligibility: 'ELIGIBLE',
          dataValidationStatus: 'VALID',
          status: 'ELIGIBLE_FOR_CERTIFICATE',
        },
      });

      // Fire 2 simultaneous approval requests
      const [res1, res2] = await Promise.all([
        request('POST', `/api/qo/batches/${b.id}/approve`, { remarks: 'Simultaneous Approve 1' }, { Authorization: `Bearer ${qoToken}` }),
        request('POST', `/api/qo/batches/${b.id}/approve`, { remarks: 'Simultaneous Approve 2' }, { Authorization: `Bearer ${qoToken}` }),
      ]);

      const statuses = [res1.status, res2.status];
      const hasOne200 = statuses.filter((s) => s === 200).length === 1;
      const hasOne409 = statuses.filter((s) => s === 409 || s === 400).length === 1;

      if (!hasOne200 || !hasOne409) {
        throw new Error(`Expected exactly one 200 and one 409/400. Got: ${JSON.stringify(statuses)}`);
      }

      // Verify exactly 1 certificate created (zero duplicate certs)
      const certs = await prisma.certificate.findMany({ where: { batchId: b.id } });
      if (certs.length !== 1) throw new Error(`Expected exactly 1 certificate, found ${certs.length}`);

      // Verify exactly 1 approval history created
      const histories = await prisma.batchApprovalHistory.findMany({ where: { batchId: b.id, action: 'QUALITY_OFFICER_APPROVED' } });
      if (histories.length !== 1) throw new Error(`Expected exactly 1 approval history entry, found ${histories.length}`);
    });

    // =========================================================================
    // TEST G: Concurrent QO Approve and Return
    // =========================================================================
    await test('Test G: Concurrent QO Approve and Return (Simultaneous Approve & Return -> 1 success, 1 conflict [409])', async () => {
      const b = await prisma.batch.create({
        data: {
          batchNumber: `TEST-G-${Date.now()}`,
          name: 'Test G Approve vs Return Batch',
          trainingCentreId: tc.id,
          courseId: course.id,
          courseRuleId: courseRule.id,
          courseRuleVersion: courseRule.version,
          startDate: new Date('2026-06-01'),
          endDate: new Date('2026-08-01'),
          status: BatchStatus.UNDER_QUALITY_REVIEW,
          totalCandidates: 1,
          passedCandidates: 1,
        },
      });
      cleanupBatchIds.push(b.id);

      await prisma.batchCandidate.create({
        data: {
          batchId: b.id,
          candidateName: 'Approve vs Return Candidate',
          candidateEmail: `testg-${Date.now()}@example.com`,
          candidatePhone: '9876543215',
          attendancePct: 90,
          theoryMarks: 80,
          practicalMarks: 80,
          totalMarks: 80,
          finalEligibility: 'ELIGIBLE',
          dataValidationStatus: 'VALID',
          status: 'ELIGIBLE_FOR_CERTIFICATE',
        },
      });

      // Fire simultaneous Approve and Return requests
      const [resApp, resRet] = await Promise.all([
        request('POST', `/api/qo/batches/${b.id}/approve`, { remarks: 'Approve attempt' }, { Authorization: `Bearer ${qoToken}` }),
        request('POST', `/api/qo/batches/${b.id}/return`, { remarks: 'Return attempt' }, { Authorization: `Bearer ${qoToken}` }),
      ]);

      const statuses = [resApp.status, resRet.status];
      const hasOne200 = statuses.filter((s) => s === 200).length === 1;
      const hasOneConflict = statuses.filter((s) => s === 409 || s === 400).length === 1;

      if (!hasOne200 || !hasOneConflict) {
        throw new Error(`Expected exactly one 200 and one 409/400. Got: ${JSON.stringify(statuses)}`);
      }
    });

    // =========================================================================
    // TEST H: Certificate Eligibility Restriction (Zero for Ineligible/Invalid)
    // =========================================================================
    await test('Test H: Certificate Eligibility Restriction (2 Eligible, 1 Ineligible, 1 Invalid -> Exactly 2 Certs)', async () => {
      const b = await prisma.batch.create({
        data: {
          batchNumber: `TEST-H-${Date.now()}`,
          name: 'Test H Eligibility Strictness Batch',
          trainingCentreId: tc.id,
          courseId: course.id,
          courseRuleId: courseRule.id,
          courseRuleVersion: courseRule.version,
          startDate: new Date('2026-06-01'),
          endDate: new Date('2026-08-01'),
          status: BatchStatus.UNDER_QUALITY_REVIEW,
          totalCandidates: 4,
          passedCandidates: 2,
          ineligibleCandidates: 1,
          invalidCandidates: 1,
        },
      });
      cleanupBatchIds.push(b.id);

      // 1. Eligible candidate
      const candEligible1 = await prisma.batchCandidate.create({
        data: {
          batchId: b.id,
          candidateName: 'Eligible One',
          candidateEmail: `h1-${Date.now()}@example.com`,
          candidatePhone: '9876543216',
          attendancePct: 90,
          theoryMarks: 85,
          practicalMarks: 85,
          totalMarks: 85,
          finalEligibility: 'ELIGIBLE',
          dataValidationStatus: 'VALID',
          status: 'ELIGIBLE_FOR_CERTIFICATE',
        },
      });

      // 2. Eligible candidate
      const candEligible2 = await prisma.batchCandidate.create({
        data: {
          batchId: b.id,
          candidateName: 'Eligible Two',
          candidateEmail: `h2-${Date.now()}@example.com`,
          candidatePhone: '9876543217',
          attendancePct: 80,
          theoryMarks: 75,
          practicalMarks: 75,
          totalMarks: 75,
          finalEligibility: 'ELIGIBLE',
          dataValidationStatus: 'VALID',
          status: 'ELIGIBLE_FOR_CERTIFICATE',
        },
      });

      // 3. Ineligible candidate (low attendance)
      const candIneligible = await prisma.batchCandidate.create({
        data: {
          batchId: b.id,
          candidateName: 'Ineligible Student',
          candidateEmail: `h3-${Date.now()}@example.com`,
          candidatePhone: '9876543218',
          attendancePct: 45,
          theoryMarks: 85,
          practicalMarks: 85,
          totalMarks: 85,
          finalEligibility: 'INELIGIBLE',
          dataValidationStatus: 'VALID',
          status: 'ATTENDANCE_FAILED',
          rejectionReason: 'Attendance 45% below required 70%',
        },
      });

      // 4. Invalid candidate (missing data / invalid format)
      const candInvalid = await prisma.batchCandidate.create({
        data: {
          batchId: b.id,
          candidateName: 'Invalid Student',
          candidateEmail: `h4-${Date.now()}@bademail`,
          candidatePhone: '123',
          attendancePct: 85,
          theoryMarks: 80,
          practicalMarks: 80,
          totalMarks: 80,
          finalEligibility: 'INELIGIBLE',
          dataValidationStatus: 'INVALID',
          status: 'REJECTED',
          rejectionReason: 'Invalid phone format and malformed email',
        },
      });

      // QO approves batch
      const qoAppRes = await request('POST', `/api/qo/batches/${b.id}/approve`, { remarks: 'Audit verified: issuing only for eligible.' }, { Authorization: `Bearer ${qoToken}` });
      if (qoAppRes.status !== 200) throw new Error(`QO approve failed: ${JSON.stringify(qoAppRes.data)}`);

      // Verify certificates
      const cert1 = await prisma.certificate.findUnique({ where: { batchCandidateId: candEligible1.id } });
      const cert2 = await prisma.certificate.findUnique({ where: { batchCandidateId: candEligible2.id } });
      const cert3 = await prisma.certificate.findUnique({ where: { batchCandidateId: candIneligible.id } });
      const cert4 = await prisma.certificate.findUnique({ where: { batchCandidateId: candInvalid.id } });

      if (!cert1 || !cert2) throw new Error('Eligible candidates did not receive certificates.');
      if (cert3 !== null) throw new Error('Ineligible candidate illegally received a certificate!');
      if (cert4 !== null) throw new Error('Invalid candidate illegally received a certificate!');

      // Verify verification token and SHA-256 uniqueHash
      if (!cert1.verificationToken || !cert1.uniqueHash) throw new Error('Missing cryptographic verification token or hash on certificate.');
    });

    // =========================================================================
    // TEST I: Cross-Role Security Guards
    // =========================================================================
    await test('Test I: Cross-Role Security Guards (TC/DO blocked from QO, QO blocked from DO/TC -> HTTP 403)', async () => {
      const b = await prisma.batch.create({
        data: {
          batchNumber: `TEST-I-${Date.now()}`,
          name: 'Test I Security Batch',
          trainingCentreId: tc.id,
          courseId: course.id,
          courseRuleId: courseRule.id,
          courseRuleVersion: courseRule.version,
          startDate: new Date('2026-06-01'),
          endDate: new Date('2026-08-01'),
          status: BatchStatus.UNDER_QUALITY_REVIEW,
          totalCandidates: 0,
        },
      });
      cleanupBatchIds.push(b.id);

      // TC attempts QO approve -> 403
      const tcOnQo = await request('POST', `/api/qo/batches/${b.id}/approve`, {}, { Authorization: `Bearer ${tcToken}` });
      if (tcOnQo.status !== 403) throw new Error(`Expected HTTP 403 for TC on QO, got ${tcOnQo.status}`);

      // DO attempts QO approve -> 403
      const doOnQo = await request('POST', `/api/qo/batches/${b.id}/approve`, {}, { Authorization: `Bearer ${doToken}` });
      if (doOnQo.status !== 403) throw new Error(`Expected HTTP 403 for DO on QO, got ${doOnQo.status}`);

      // QO attempts DO approve -> 403
      const qoOnDo = await request('POST', `/api/do/batches/${b.id}/approve`, {}, { Authorization: `Bearer ${qoToken}` });
      if (qoOnDo.status !== 403) throw new Error(`Expected HTTP 403 for QO on DO, got ${qoOnDo.status}`);

      // QO attempts TC submit -> 403
      const qoOnTc = await request('POST', `/api/tc/batches/${b.id}/submit`, {}, { Authorization: `Bearer ${qoToken}` });
      if (qoOnTc.status !== 403) throw new Error(`Expected HTTP 403 for QO on TC, got ${qoOnTc.status}`);
    });

    // =========================================================================
    // TEST J: Full Immutable History Preservation
    // =========================================================================
    await test('Test J: Full Immutable History Preservation (All transitions recorded chronologically)', async () => {
      const b = await prisma.batch.create({
        data: {
          batchNumber: `TEST-J-${Date.now()}`,
          name: 'Test J Audit History Batch',
          trainingCentreId: tc.id,
          courseId: course.id,
          courseRuleId: courseRule.id,
          courseRuleVersion: courseRule.version,
          startDate: new Date('2026-06-01'),
          endDate: new Date('2026-08-01'),
          status: BatchStatus.DATA_UPLOADED,
          totalCandidates: 1,
          passedCandidates: 1,
        },
      });
      cleanupBatchIds.push(b.id);

      await prisma.batchCandidate.create({
        data: {
          batchId: b.id,
          candidateName: 'History Test Candidate',
          candidateEmail: `testj-${Date.now()}@example.com`,
          candidatePhone: '9876543219',
          attendancePct: 90,
          theoryMarks: 80,
          practicalMarks: 80,
          totalMarks: 80,
          finalEligibility: 'ELIGIBLE',
          dataValidationStatus: 'VALID',
          status: 'ELIGIBLE_FOR_CERTIFICATE',
        },
      });

      // Step 1: TC submits -> SUBMITTED_TO_DISTRICT
      await request('POST', `/api/tc/batches/${b.id}/submit`, {}, { Authorization: `Bearer ${tcToken}` });

      // Step 2: DO approves -> UNDER_QUALITY_REVIEW
      await request('POST', `/api/do/batches/${b.id}/approve`, { remarks: 'Round 1 DO Approval' }, { Authorization: `Bearer ${doToken}` });

      // Step 3: QO returns -> QUALITY_REJECTED
      await request('POST', `/api/qo/batches/${b.id}/return`, { remarks: 'Round 1 QO Return for verification' }, { Authorization: `Bearer ${qoToken}` });

      // Step 4: TC resubmits -> SUBMITTED_TO_DISTRICT
      await request('POST', `/api/tc/batches/${b.id}/submit`, {}, { Authorization: `Bearer ${tcToken}` });

      // Step 5: DO approves again -> UNDER_QUALITY_REVIEW
      await request('POST', `/api/do/batches/${b.id}/approve`, { remarks: 'Round 2 DO Approval' }, { Authorization: `Bearer ${doToken}` });

      // Step 6: QO approves final -> APPROVED_FOR_ISSUANCE
      await request('POST', `/api/qo/batches/${b.id}/approve`, { remarks: 'Round 2 QO Final Sign-off' }, { Authorization: `Bearer ${qoToken}` });

      // Inspect history from database
      const history = await prisma.batchApprovalHistory.findMany({
        where: { batchId: b.id },
        orderBy: { createdAt: 'asc' },
        include: { reviewer: { select: { fullName: true, email: true } } },
      });

      // Verify actions recorded
      const actions = history.map((h) => h.action);
      if (!actions.includes('DISTRICT_OFFICER_APPROVED')) throw new Error('Missing DISTRICT_OFFICER_APPROVED in history');
      if (!actions.includes('QUALITY_OFFICER_RETURNED')) throw new Error('Missing QUALITY_OFFICER_RETURNED in history');
      if (!actions.includes('QUALITY_OFFICER_APPROVED')) throw new Error('Missing QUALITY_OFFICER_APPROVED in history');

      // Verify at least 4 history entries recorded
      if (history.length < 4) throw new Error(`Expected at least 4 history entries, found ${history.length}`);

      // Verify every record has reviewerId, remarks, and valid timestamps
      for (const entry of history) {
        if (!entry.reviewerId || !entry.remarks || !entry.createdAt) {
          throw new Error(`Incomplete history record: ${JSON.stringify(entry)}`);
        }
      }
    });

    // =========================================================================
    // TEST K: QO Terminal Rejection Action & TC Lockout
    // =========================================================================
    await test('Test K: QO Terminal Rejection Action & TC Lockout (QO Rejects -> Status QO_REJECTED -> TC Locked Out)', async () => {
      const b = await prisma.batch.create({
        data: {
          batchNumber: `TEST-K-${Date.now()}`,
          name: 'Test K Terminal Rejection Batch',
          trainingCentreId: tc.id,
          courseId: course.id,
          courseRuleId: courseRule.id,
          courseRuleVersion: courseRule.version,
          startDate: new Date('2026-06-01'),
          endDate: new Date('2026-08-01'),
          status: BatchStatus.UNDER_QUALITY_REVIEW,
          totalCandidates: 1,
          passedCandidates: 1,
        },
      });
      cleanupBatchIds.push(b.id);

      const cand = await prisma.batchCandidate.create({
        data: {
          batchId: b.id,
          candidateName: 'Terminal Candidate',
          candidateEmail: `testk-${Date.now()}@example.com`,
          candidatePhone: '9876543220',
          attendancePct: 90,
          theoryMarks: 40,
          practicalMarks: 40,
          totalMarks: 80,
          finalEligibility: 'ELIGIBLE',
          dataValidationStatus: 'VALID',
          status: 'ELIGIBLE_FOR_CERTIFICATE',
        },
      });

      // 1. Missing remarks -> HTTP 400
      const rejNoRemarks = await request('POST', `/api/qo/batches/${b.id}/reject`, { remarks: '' }, { Authorization: `Bearer ${qoToken}` });
      if (rejNoRemarks.status !== 400) throw new Error(`Expected HTTP 400 on empty remarks for reject, got ${rejNoRemarks.status}`);

      // 2. QO Rejects with valid remarks
      const rejRes = await request('POST', `/api/qo/batches/${b.id}/reject`, { remarks: 'Fatal audit discrepancy: systemic fraud detected.' }, { Authorization: `Bearer ${qoToken}` });
      if (rejRes.status !== 200) throw new Error(`QO reject failed: ${JSON.stringify(rejRes.data)}`);

      // 3. Verify status in PostgreSQL
      const checkB = await prisma.batch.findUnique({ where: { id: b.id } });
      if (checkB.status !== BatchStatus.QO_REJECTED) throw new Error(`Expected QO_REJECTED, got ${checkB.status}`);

      // 4. TC is locked out: TC candidate edit blocked with HTTP 400
      const tcEditRes = await request(
        'PUT',
        `/api/tc/batches/${b.id}/candidates/${cand.id}`,
        { candidateName: 'Attempted Change', candidateEmail: cand.candidateEmail, candidatePhone: cand.candidatePhone, attendancePct: 90, theoryMarks: 40, practicalMarks: 40 },
        { Authorization: `Bearer ${tcToken}` }
      );
      if (tcEditRes.status !== 400) throw new Error(`Expected TC edit on QO_REJECTED to be HTTP 400, got ${tcEditRes.status}`);

      // 5. TC is locked out: TC resubmit blocked with HTTP 400
      const tcSubRes = await request('POST', `/api/tc/batches/${b.id}/submit`, {}, { Authorization: `Bearer ${tcToken}` });
      if (tcSubRes.status !== 400) throw new Error(`Expected TC submit on QO_REJECTED to be HTTP 400, got ${tcSubRes.status}`);

      // 6. Verify audit history contains QUALITY_OFFICER_REJECTED
      const hist = await prisma.batchApprovalHistory.findFirst({
        where: { batchId: b.id, action: 'QUALITY_OFFICER_REJECTED' },
      });
      if (!hist) throw new Error('Missing QUALITY_OFFICER_REJECTED history record for terminal rejection.');
    });

    console.log('\n========================================================================');
    console.log(`  COMPLETE QO WORKFLOW SUITE RESULTS: ${passed} PASSED, ${failed} FAILED`);
    console.log('========================================================================\n');

  } catch (globalErr) {
    console.error('Fatal suite error:', globalErr);
  } finally {
    console.log(`Cleaning up ${cleanupBatchIds.length} test batches...`);
    for (const bId of cleanupBatchIds) {
      await prisma.certificate.deleteMany({ where: { batchId: bId } }).catch(() => {});
      await prisma.batchApprovalHistory.deleteMany({ where: { batchId: bId } }).catch(() => {});
      await prisma.batchCandidate.deleteMany({ where: { batchId: bId } }).catch(() => {});
      await prisma.batch.delete({ where: { id: bId } }).catch(() => {});
    }
    console.log('Cleanup complete.');
    await prisma.$disconnect();
  }
}

runQoCompleteWorkflowSuite();
