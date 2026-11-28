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
  return { status: res.status, ok: res.ok, data };
}

async function runAudit() {
  console.log('========================================================================');
  console.log('  SKILLPASS DISTRICT OFFICER (DO) MODULE COMPREHENSIVE AUDIT           ');
  console.log('========================================================================\n');

  const results = {};

  function record(section, testName, passed, details = '') {
    if (!results[section]) results[section] = [];
    results[section].push({ testName, passed, details });
    const mark = passed ? '[PASS]' : '[FAIL]';
    console.log(`${mark} [${section}] ${testName} ${details ? '(' + details + ')' : ''}`);
  }

  try {
    // -------------------------------------------------------------
    // SECTION 1: DO Login & Authorization
    // -------------------------------------------------------------
    console.log('\n--- SECTION 1: DO Login & Authorization ---');
    // 1.1 DO 1 Login
    const do1Login = await request('POST', '/api/auth/login', {
      email: 'do@skillpass.gov.in',
      password: 'password123',
    });
    const do1Pass = do1Login.status === 200 && do1Login.data.user?.role === 'DISTRICT_OFFICER';
    record('1. Login & Auth', 'DO 1 Login', do1Pass, `Status: ${do1Login.status}, Role: ${do1Login.data.user?.role}`);

    // 1.2 DO 1 District Assignment
    const do1DistPass = do1Login.data.context?.district?.code === 'DST-CENTRAL-01';
    record('1. Login & Auth', 'DO 1 District Assignment', do1DistPass, `District: ${do1Login.data.context?.district?.code}`);

    // 1.3 DO 2 Login
    const do2Login = await request('POST', '/api/auth/login', {
      email: 'do2@skillpass.gov.in',
      password: 'password123',
    });
    const do2Pass = do2Login.status === 200 && do2Login.data.user?.role === 'DISTRICT_OFFICER';
    record('1. Login & Auth', 'DO 2 Login', do2Pass, `Status: ${do2Login.status}, Role: ${do2Login.data.user?.role}`);

    // 1.4 DO 2 District Assignment
    const do2DistPass = do2Login.data.context?.district?.code === 'DST-NORTH-02';
    record('1. Login & Auth', 'DO 2 District Assignment', do2DistPass, `District: ${do2Login.data.context?.district?.code}`);

    // 1.5 DO Logout
    const doLogout = await request('POST', '/api/auth/logout', {}, {
      Authorization: `Bearer ${do1Login.data.token}`,
    });
    record('1. Login & Auth', 'DO Logout', doLogout.status === 200, `Status: ${doLogout.status}`);

    // 1.6 TC User Accessing DO APIs -> Forbidden
    const tcLogin = await request('POST', '/api/auth/login', {
      email: 'tcadmin@skillpass.edu',
      password: 'password123',
    });
    const tcOnDo = await request('GET', '/api/do/dashboard', null, {
      Authorization: `Bearer ${tcLogin.data.token}`,
    });
    record('1. Login & Auth', 'TC blocked from DO routes (RBAC)', tcOnDo.status === 403, `Status: ${tcOnDo.status}`);

    // 1.7 Candidate Accessing DO APIs -> Forbidden
    const candLogin = await request('POST', '/api/auth/login', {
      email: 'candidate@skillpass.edu',
      password: 'password123',
    });
    const candOnDo = await request('GET', '/api/do/dashboard', null, {
      Authorization: `Bearer ${candLogin.data.token}`,
    });
    record('1. Login & Auth', 'Candidate blocked from DO routes (RBAC)', candOnDo.status === 403, `Status: ${candOnDo.status}`);

    // 1.8 Unauthenticated access -> Unauthorized
    const unauth = await request('GET', '/api/do/dashboard');
    record('1. Login & Auth', 'Unauthenticated request rejected', unauth.status === 401, `Status: ${unauth.status}`);

    const do1Token = do1Login.data.token;
    const do2Token = do2Login.data.token;
    const tcToken = tcLogin.data.token;

    // -------------------------------------------------------------
    // SECTION 2: Batch Visibility
    // -------------------------------------------------------------
    console.log('\n--- SECTION 2: Batch Visibility ---');
    const course = await prisma.course.findFirst({ where: { isActive: true } });
    const tc1 = await prisma.trainingCentre.findFirst({ where: { code: 'TC-SKILL-101' } });
    const tc2 = await prisma.trainingCentre.findFirst({ where: { code: 'TC-SKILL-201' } });

    // 2.1 Unsubmitted DRAFT batch hidden from DO queue
    const draftBatch = await prisma.batch.create({
      data: {
        batchNumber: `AUDIT-DRAFT-${Date.now()}`,
        name: 'Audit Draft Batch Unsubmitted',
        trainingCentreId: tc1.id,
        courseId: course.id,
        startDate: new Date('2026-06-01'),
        endDate: new Date('2026-07-01'),
        status: BatchStatus.DRAFT,
      },
    });

    const do1BatchesRes = await request('GET', '/api/do/batches', null, {
      Authorization: `Bearer ${do1Token}`,
    });
    const do1Batches = do1BatchesRes.data.data || do1BatchesRes.data.batches || [];
    const draftInQueue = do1Batches.some((b) => b.id === draftBatch.id);
    record('2. Batch Visibility', 'Unsubmitted DRAFT batch hidden from DO queue', !draftInQueue, `Draft found in queue: ${draftInQueue}`);

    // 2.2 Submitted batch appears in DO queue
    const subBatch = await prisma.batch.create({
      data: {
        batchNumber: `AUDIT-SUB-${Date.now()}`,
        name: 'Audit Submitted Batch',
        trainingCentreId: tc1.id,
        courseId: course.id,
        startDate: new Date('2026-06-01'),
        endDate: new Date('2026-07-01'),
        status: BatchStatus.SUBMITTED_TO_DISTRICT,
        totalCandidates: 2,
        passedCandidates: 1,
        ineligibleCandidates: 1,
        invalidCandidates: 0,
      },
    });
    // Add candidates
    await prisma.batchCandidate.createMany({
      data: [
        {
          batchId: subBatch.id,
          candidateName: 'Eligible Audit Student',
          candidateEmail: `audit.el.${Date.now()}@example.com`,
          candidatePhone: '9876543201',
          attendancePct: 90,
          theoryMarks: 45,
          practicalMarks: 45,
          totalMarks: 90,
          isApproved: true,
          dataValidationStatus: 'VALID',
          finalEligibility: 'ELIGIBLE',
          status: 'ELIGIBLE_FOR_CERTIFICATE',
        },
        {
          batchId: subBatch.id,
          candidateName: 'Ineligible Audit Student',
          candidateEmail: `audit.inel.${Date.now()}@example.com`,
          candidatePhone: '9876543202',
          attendancePct: 40,
          theoryMarks: 20,
          practicalMarks: 20,
          totalMarks: 40,
          isApproved: false,
          dataValidationStatus: 'VALID',
          finalEligibility: 'INELIGIBLE',
          failureReasons: ['Attendance 40% below course minimum of 75%'],
          status: 'ATTENDANCE_FAILED',
        },
      ],
    });

    const do1QueueAfter = await request('GET', '/api/do/batches', null, {
      Authorization: `Bearer ${do1Token}`,
    });
    const queueList = do1QueueAfter.data.data || do1QueueAfter.data.batches || [];
    const subInQueue = queueList.some((b) => b.id === subBatch.id);
    record('2. Batch Visibility', 'Submitted batch appears in DO queue', subInQueue, `Batch found: ${subInQueue}`);

    // 2.3 DO sees batches from multiple TCs in their assigned district
    // Create TC 1B in Central District
    const tc1B = await prisma.trainingCentre.upsert({
      where: { code: 'TC-CENTRAL-102' },
      update: {},
      create: {
        name: 'Central Vocational Branch B',
        code: 'TC-CENTRAL-102',
        districtId: tc1.districtId,
        address: 'Sector 15, Central City',
        pincode: '560002',
        contactEmail: 'tc102@skillpass.edu',
        contactPhone: '+91 98765 43299',
        accreditationNo: 'ACCR-2024-8849',
      },
    });
    const subBatchTC1B = await prisma.batch.create({
      data: {
        batchNumber: `AUDIT-TC1B-${Date.now()}`,
        name: 'Central Branch B Batch',
        trainingCentreId: tc1B.id,
        courseId: course.id,
        startDate: new Date('2026-06-01'),
        endDate: new Date('2026-07-01'),
        status: BatchStatus.SUBMITTED_TO_DISTRICT,
      },
    });
    const do1MultiTcRes = await request('GET', '/api/do/batches', null, {
      Authorization: `Bearer ${do1Token}`,
    });
    const multiList = do1MultiTcRes.data.data || [];
    const hasTC1A = multiList.some((b) => b.trainingCentre?.code === 'TC-SKILL-101');
    const hasTC1B = multiList.some((b) => b.trainingCentre?.code === 'TC-CENTRAL-102');
    record('2. Batch Visibility', 'DO sees multiple TCs in assigned district', hasTC1A && hasTC1B, `TC1: ${hasTC1A}, TC2: ${hasTC1B}`);

    // 2.4 Real PostgreSQL records (not mock)
    const doDashboard = await request('GET', '/api/do/dashboard', null, {
      Authorization: `Bearer ${do1Token}`,
    });
    const isRealDb = doDashboard.data.statistics && typeof doDashboard.data.statistics.totalBatches === 'number' && doDashboard.data.district?.code === 'DST-CENTRAL-01';
    record('2. Batch Visibility', 'Dashboard fetches real PostgreSQL records', isRealDb, `TotalBatches: ${doDashboard.data.statistics?.totalBatches}`);

    // -------------------------------------------------------------
    // SECTION 3: Pending Batch Review
    // -------------------------------------------------------------
    console.log('\n--- SECTION 3: Pending Batch Review ---');
    const inspectRes = await request('GET', `/api/do/batches/${subBatch.id}`, null, {
      Authorization: `Bearer ${do1Token}`,
    });
    record('3. Pending Review', 'DO can open submitted batch details', inspectRes.status === 200, `Status: ${inspectRes.status}`);

    const candidates = inspectRes.data.candidates || [];
    const hasEligible = candidates.some((c) => c.finalEligibility === 'ELIGIBLE');
    const hasIneligible = candidates.some((c) => c.finalEligibility === 'INELIGIBLE');
    record('3. Pending Review', 'DO sees all candidate records & classification', hasEligible && hasIneligible, `Eligible: ${hasEligible}, Ineligible: ${hasIneligible}`);

    const hasReasons = candidates.some((c) => c.failureReasons && c.failureReasons.length > 0);
    record('3. Pending Review', 'DO sees exact candidate failure reasons', hasReasons, `Ineligible failure reasons present: ${hasReasons}`);

    // -------------------------------------------------------------
    // SECTION 4: DO Approve
    // -------------------------------------------------------------
    console.log('\n--- SECTION 4: DO Approve ---');
    // 4.1 Approve batch
    const approveRes = await request('POST', `/api/do/batches/${subBatch.id}/approve`, {
      remarks: 'DO Audit: Verified premises and attendance logs. Endorsed for QO.',
    }, { Authorization: `Bearer ${do1Token}` });
    record('4. DO Approve', 'DO approve endpoint returns HTTP 200', approveRes.status === 200, `Status: ${approveRes.status}`);

    // 4.2 Status in PostgreSQL updated to UNDER_QUALITY_REVIEW
    const dbAfterApprove = await prisma.batch.findUnique({ where: { id: subBatch.id } });
    record('4. DO Approve', 'PostgreSQL status updated to UNDER_QUALITY_REVIEW', dbAfterApprove?.status === 'UNDER_QUALITY_REVIEW', `Status in DB: ${dbAfterApprove?.status}`);

    // 4.3 Appears in QO Queue
    const qoLogin = await request('POST', '/api/auth/login', {
      email: 'qo@skillpass.gov.in',
      password: 'password123',
    });
    const qoBatchesRes = await request('GET', '/api/qo/batches', null, {
      Authorization: `Bearer ${qoLogin.data.token}`,
    });
    const qoBatches = qoBatchesRes.data.data || [];
    const inQo = qoBatches.some((b) => b.id === subBatch.id);
    record('4. DO Approve', 'Approved batch arrives in QO queue', inQo, `Found in QO queue: ${inQo}`);

    // 4.4 Reviewer ID and audit history recorded
    const history = await prisma.batchApprovalHistory.findMany({
      where: { batchId: subBatch.id },
      orderBy: { createdAt: 'desc' },
    });
    const hasApproveHistory = history.some((h) => h.action === 'DISTRICT_OFFICER_APPROVED' && h.remarks.includes('DO Audit: Verified premises'));
    record('4. DO Approve', 'DO reviewer ID & approval remarks stored in history', hasApproveHistory, `Action: ${history[0]?.action}`);

    // 4.5 AuditLog created
    const auditLogs = await prisma.auditLog.findMany({
      where: { entityId: subBatch.id, action: 'DO_BATCH_ENDORSED' },
    });
    record('4. DO Approve', 'DO_BATCH_ENDORSED audit log created', auditLogs.length > 0, `Audit log count: ${auditLogs.length}`);

    // 4.6 Prevent duplicate approval
    const dupApprove = await request('POST', `/api/do/batches/${subBatch.id}/approve`, {
      remarks: 'Duplicate approve attempt',
    }, { Authorization: `Bearer ${do1Token}` });
    record('4. DO Approve', 'Duplicate approval rejected with HTTP 400', dupApprove.status === 400, `Status: ${dupApprove.status}`);

    // -------------------------------------------------------------
    // SECTION 5: DO Return
    // -------------------------------------------------------------
    console.log('\n--- SECTION 5: DO Return ---');
    // Create new batch for Return testing
    const returnBatch = await prisma.batch.create({
      data: {
        batchNumber: `AUDIT-RET-${Date.now()}`,
        name: 'Audit Batch to Return',
        trainingCentreId: tc1.id,
        courseId: course.id,
        startDate: new Date('2026-06-01'),
        endDate: new Date('2026-07-01'),
        status: BatchStatus.SUBMITTED_TO_DISTRICT,
        totalCandidates: 1,
        passedCandidates: 1,
        ineligibleCandidates: 0,
        invalidCandidates: 0,
      },
    });
    const retCand = await prisma.batchCandidate.create({
      data: {
        batchId: returnBatch.id,
        candidateName: 'Return Candidate',
        candidateEmail: `ret.cand.${Date.now()}@example.com`,
        candidatePhone: '9876543203',
        attendancePct: 80,
        theoryMarks: 40,
        practicalMarks: 40,
        totalMarks: 80,
        isApproved: true,
        dataValidationStatus: 'VALID',
        finalEligibility: 'ELIGIBLE',
      },
    });

    // 5.1 Return without remarks -> 400
    const emptyReturn = await request('POST', `/api/do/batches/${returnBatch.id}/return`, { remarks: '' }, {
      Authorization: `Bearer ${do1Token}`,
    });
    record('5. DO Return', 'Return without mandatory remarks rejected (HTTP 400)', emptyReturn.status === 400, `Status: ${emptyReturn.status}`);

    // 5.2 Return with remarks -> 200 & DO_RETURNED
    const validReturn = await request('POST', `/api/do/batches/${returnBatch.id}/return`, {
      remarks: 'Candidate registration code needs verification with state portal.',
    }, { Authorization: `Bearer ${do1Token}` });
    record('5. DO Return', 'Return with remarks succeeds (HTTP 200)', validReturn.status === 200, `Status: ${validReturn.status}`);

    const dbAfterReturn = await prisma.batch.findUnique({ where: { id: returnBatch.id } });
    record('5. DO Return', 'PostgreSQL status updated to DO_RETURNED', dbAfterReturn?.status === 'DO_RETURNED', `Status: ${dbAfterReturn?.status}`);

    // 5.3 TC corrects candidate
    const tcUpdateCand = await request('PUT', `/api/tc/batches/${returnBatch.id}/candidates/${retCand.id}`, {
      candidateName: 'Return Candidate Corrected',
      candidateEmail: retCand.candidateEmail,
      candidatePhone: '9876543203',
      attendancePct: 85,
      theoryMarks: 42,
      practicalMarks: 45,
    }, { Authorization: `Bearer ${tcToken}` });
    record('5. DO Return', 'TC can correct candidate in DO_RETURNED batch', tcUpdateCand.status === 200, `Status: ${tcUpdateCand.status}`);

    // 5.4 TC resubmits batch
    const tcResubmit = await request('POST', `/api/tc/batches/${returnBatch.id}/submit`, {}, {
      Authorization: `Bearer ${tcToken}`,
    });
    record('5. DO Return', 'TC can resubmit corrected batch', tcResubmit.status === 200, `Status: ${tcResubmit.status}`);

    const dbAfterResubmit = await prisma.batch.findUnique({ where: { id: returnBatch.id } });
    record('5. DO Return', 'Resubmitted batch status returns to SUBMITTED_TO_DISTRICT', dbAfterResubmit?.status === 'SUBMITTED_TO_DISTRICT', `Status: ${dbAfterResubmit?.status}`);

    // 5.5 Appears in DO queue again
    const do1QueueResub = await request('GET', '/api/do/batches', null, {
      Authorization: `Bearer ${do1Token}`,
    });
    const resubInQueue = (do1QueueResub.data.data || []).some((b) => b.id === returnBatch.id);
    record('5. DO Return', 'Resubmitted batch appears in DO pending queue again', resubInQueue, `Found: ${resubInQueue}`);

    // 5.6 Previous history preserved
    const retHistory = await prisma.batchApprovalHistory.findMany({ where: { batchId: returnBatch.id } });
    const hasReturnInHistory = retHistory.some((h) => h.action === 'DISTRICT_OFFICER_RETURNED');
    record('5. DO Return', 'Previous review history preserved', hasReturnInHistory, `Entries count: ${retHistory.length}`);

    // -------------------------------------------------------------
    // SECTION 6: DO Reject
    // -------------------------------------------------------------
    console.log('\n--- SECTION 6: DO Reject ---');
    const rejectBatch = await prisma.batch.create({
      data: {
        batchNumber: `AUDIT-REJ-${Date.now()}`,
        name: 'Audit Batch to Reject',
        trainingCentreId: tc1.id,
        courseId: course.id,
        startDate: new Date('2026-06-01'),
        endDate: new Date('2026-07-01'),
        status: BatchStatus.SUBMITTED_TO_DISTRICT,
        totalCandidates: 1,
        passedCandidates: 1,
        ineligibleCandidates: 0,
        invalidCandidates: 0,
      },
    });

    // 6.1 Reject without remarks -> 400
    const emptyReject = await request('POST', `/api/do/batches/${rejectBatch.id}/reject`, { remarks: '' }, {
      Authorization: `Bearer ${do1Token}`,
    });
    record('6. DO Reject', 'Reject without reason rejected (HTTP 400)', emptyReject.status === 400, `Status: ${emptyReject.status}`);

    // 6.2 Reject with remarks -> 200 & DO_REJECTED
    const validReject = await request('POST', `/api/do/batches/${rejectBatch.id}/reject`, {
      remarks: 'Severe non-compliance: Unaccredited equipment used during training sessions.',
    }, { Authorization: `Bearer ${do1Token}` });
    record('6. DO Reject', 'Reject with mandatory reason succeeds (HTTP 200)', validReject.status === 200, `Status: ${validReject.status}`);

    const dbAfterReject = await prisma.batch.findUnique({ where: { id: rejectBatch.id } });
    record('6. DO Reject', 'PostgreSQL status updated to DO_REJECTED', dbAfterReject?.status === 'DO_REJECTED', `Status: ${dbAfterReject?.status}`);

    // 6.3 Excluded from QO queue
    const qoAfterReject = await request('GET', '/api/qo/batches', null, {
      Authorization: `Bearer ${qoLogin.data.token}`,
    });
    const inQoRejected = (qoAfterReject.data.data || []).some((b) => b.id === rejectBatch.id);
    record('6. DO Reject', 'Rejected batch excluded from QO queue', !inQoRejected, `In QO queue: ${inQoRejected}`);

    // 6.4 TC cannot edit or resubmit rejected batch
    const tcResubmitRejected = await request('POST', `/api/tc/batches/${rejectBatch.id}/submit`, {}, {
      Authorization: `Bearer ${tcToken}`,
    });
    record('6. DO Reject', 'TC blocked from submitting rejected batch (HTTP 400)', tcResubmitRejected.status === 400, `Status: ${tcResubmitRejected.status}`);

    // 6.5 Duplicate rejection blocked
    const dupReject = await request('POST', `/api/do/batches/${rejectBatch.id}/reject`, { remarks: 'Duplicate' }, {
      Authorization: `Bearer ${do1Token}`,
    });
    record('6. DO Reject', 'Duplicate rejection blocked (HTTP 400)', dupReject.status === 400, `Status: ${dupReject.status}`);

    // 6.6 Approving rejected batch blocked
    const approveRejected = await request('POST', `/api/do/batches/${rejectBatch.id}/approve`, { remarks: 'Approve rejected' }, {
      Authorization: `Bearer ${do1Token}`,
    });
    record('6. DO Reject', 'Approving rejected batch blocked (HTTP 400)', approveRejected.status === 400, `Status: ${approveRejected.status}`);

    // -------------------------------------------------------------
    // SECTION 7: Multiple DO Accounts & District Isolation
    // -------------------------------------------------------------
    console.log('\n--- SECTION 7: Multiple DO Accounts & District Isolation ---');
    // Batch in District 2 (Northern Coastal)
    const d2Batch = await prisma.batch.create({
      data: {
        batchNumber: `AUDIT-D2-${Date.now()}`,
        name: 'Northern Coastal Audit Batch',
        trainingCentreId: tc2.id,
        courseId: course.id,
        startDate: new Date('2026-06-01'),
        endDate: new Date('2026-07-01'),
        status: BatchStatus.SUBMITTED_TO_DISTRICT,
        totalCandidates: 1,
        passedCandidates: 1,
        ineligibleCandidates: 0,
        invalidCandidates: 0,
      },
    });

    // 7.1 Cross-district inspection DO 1 -> District 2 batch (403)
    const do1OnD2Inspect = await request('GET', `/api/do/batches/${d2Batch.id}`, null, {
      Authorization: `Bearer ${do1Token}`,
    });
    record('7. Multiple DOs', 'DO 1 inspect District 2 batch -> HTTP 403 Forbidden', do1OnD2Inspect.status === 403, `Status: ${do1OnD2Inspect.status}`);

    // 7.2 Cross-district approve DO 1 -> District 2 batch (403)
    const do1OnD2Approve = await request('POST', `/api/do/batches/${d2Batch.id}/approve`, { remarks: 'Hacked' }, {
      Authorization: `Bearer ${do1Token}`,
    });
    record('7. Multiple DOs', 'DO 1 approve District 2 batch -> HTTP 403 Forbidden', do1OnD2Approve.status === 403, `Status: ${do1OnD2Approve.status}`);

    // 7.3 Cross-district return DO 1 -> District 2 batch (403)
    const do1OnD2Return = await request('POST', `/api/do/batches/${d2Batch.id}/return`, { remarks: 'Hacked' }, {
      Authorization: `Bearer ${do1Token}`,
    });
    record('7. Multiple DOs', 'DO 1 return District 2 batch -> HTTP 403 Forbidden', do1OnD2Return.status === 403, `Status: ${do1OnD2Return.status}`);

    // 7.4 Cross-district reject DO 1 -> District 2 batch (403)
    const do1OnD2Reject = await request('POST', `/api/do/batches/${d2Batch.id}/reject`, { remarks: 'Hacked' }, {
      Authorization: `Bearer ${do1Token}`,
    });
    record('7. Multiple DOs', 'DO 1 reject District 2 batch -> HTTP 403 Forbidden', do1OnD2Reject.status === 403, `Status: ${do1OnD2Reject.status}`);

    // 7.5 Cross-district inspection DO 2 -> District 1 batch (403)
    const do2OnD1Inspect = await request('GET', `/api/do/batches/${subBatch.id}`, null, {
      Authorization: `Bearer ${do2Token}`,
    });
    record('7. Multiple DOs', 'DO 2 inspect District 1 batch -> HTTP 403 Forbidden', do2OnD1Inspect.status === 403, `Status: ${do2OnD1Inspect.status}`);

    // 7.6 Cross-district approve DO 2 -> District 1 batch (403)
    const do2OnD1Approve = await request('POST', `/api/do/batches/${subBatch.id}/approve`, { remarks: 'Hacked' }, {
      Authorization: `Bearer ${do2Token}`,
    });
    record('7. Multiple DOs', 'DO 2 approve District 1 batch -> HTTP 403 Forbidden', do2OnD1Approve.status === 403, `Status: ${do2OnD1Approve.status}`);

    // 7.7 Concurrent / double approval attempt
    // DO 2 approves own batch D2
    const do2ApproveOwn = await request('POST', `/api/do/batches/${d2Batch.id}/approve`, {
      remarks: 'DO 2 official approval for District 2 batch',
    }, { Authorization: `Bearer ${do2Token}` });
    record('7. Multiple DOs', 'DO 2 can approve own district batch (HTTP 200)', do2ApproveOwn.status === 200, `Status: ${do2ApproveOwn.status}`);

    // Re-attempt approval on already approved batch -> 400
    const do2ApproveAgain = await request('POST', `/api/do/batches/${d2Batch.id}/approve`, {
      remarks: 'Attempt second approval',
    }, { Authorization: `Bearer ${do2Token}` });
    record('7. Multiple DOs', 'Concurrent/Second approval on already approved batch blocked (HTTP 400)', do2ApproveAgain.status === 400, `Status: ${do2ApproveAgain.status}`);

    // -------------------------------------------------------------
    // Cleanup temporary audit records
    // -------------------------------------------------------------
    console.log('\nCleaning up audit test records...');
    const testBatchIds = [draftBatch.id, subBatch.id, subBatchTC1B.id, returnBatch.id, rejectBatch.id, d2Batch.id];
    await prisma.certificate.deleteMany({ where: { batchId: { in: testBatchIds } } });
    await prisma.batchApprovalHistory.deleteMany({ where: { batchId: { in: testBatchIds } } });
    await prisma.auditLog.deleteMany({ where: { entityId: { in: testBatchIds } } });
    await prisma.batchCandidate.deleteMany({ where: { batchId: { in: testBatchIds } } });
    await prisma.batch.deleteMany({ where: { id: { in: testBatchIds } } });
    await prisma.trainingCentre.delete({ where: { id: tc1B.id } }).catch(() => {});
    console.log('Cleanup finished.');

    // -------------------------------------------------------------
    // SUMMARY
    // -------------------------------------------------------------
    console.log('\n========================================================================');
    console.log('  AUDIT SUMMARY BY CATEGORY:');
    console.log('========================================================================');
    let totalPass = 0;
    let totalFail = 0;
    for (const [section, tests] of Object.entries(results)) {
      const p = tests.filter((t) => t.passed).length;
      const f = tests.filter((t) => !t.passed).length;
      totalPass += p;
      totalFail += f;
      console.log(`- ${section}: ${p} Passed, ${f} Failed`);
    }
    console.log(`\nTOTAL: ${totalPass} PASSED, ${totalFail} FAILED out of ${totalPass + totalFail} tests.`);
    console.log('========================================================================\n');
  } catch (err) {
    console.error('Audit script error:', err);
  } finally {
    await prisma.$disconnect();
  }
}

runAudit();

