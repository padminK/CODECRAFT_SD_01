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

async function runDoQoIntegrationAudit() {
  console.log('========================================================================');
  console.log('  SKILLPASS DO TO QO WORKFLOW INTEGRATION AUDIT                         ');
  console.log('========================================================================\n');

  const auditLogEntries = [];

  function logAudit(item, status, message, details = {}) {
    const entry = { item, status, message, details };
    auditLogEntries.push(entry);
    const badge = status === 'PASS' ? '[PASS]' : status === 'FAIL' ? '[FAIL]' : '[NOT IMPLEMENTED]';
    console.log(`${badge} ${item}: ${message}`);
  }

  // Tracking entities for cleanup
  const cleanupBatchIds = [];
  let tcUser = null;
  let tcOrg = null;

  try {
    // -------------------------------------------------------------
    // Setup: Logins and Prerequisites
    // -------------------------------------------------------------
    console.log('\n--- Authenticating Roles ---');
    const doLogin = await request('POST', '/api/auth/login', {
      email: 'do@skillpass.gov.in',
      password: 'password123',
    });
    const qoLogin = await request('POST', '/api/auth/login', {
      email: 'qo@skillpass.gov.in',
      password: 'password123',
    });
    const adminLogin = await request('POST', '/api/auth/login', {
      email: 'admin@skillpass.gov.in',
      password: 'password123',
    });
    const tcLogin = await request('POST', '/api/auth/login', {
      email: 'tcadmin@skillpass.edu',
      password: 'password123',
    });

    const doToken = doLogin.data.token;
    const qoToken = qoLogin.data.token;
    const adminToken = adminLogin.data.token;
    const tcToken = tcLogin.data.token;

    if (!doToken || !qoToken || !adminToken || !tcToken) {
      throw new Error('Failed to authenticate required roles.');
    }

    const course = await prisma.course.findFirst({ where: { isActive: true } });
    const tc = await prisma.trainingCentre.findFirst({ where: { code: 'TC-SKILL-101' } });
    const courseRule = await prisma.courseRule.findFirst({
      where: { courseId: course.id, isActive: true },
      orderBy: { version: 'desc' },
    });

    // -------------------------------------------------------------
    // VERIFICATION 1: Only DO-approved batches (UNDER_QUALITY_REVIEW) enter QO queue
    // -------------------------------------------------------------
    console.log('\n--- Requirement 1 & 2: QO Queue Isolation ---');
    // Create batches across various states
    const bDraft = await prisma.batch.create({
      data: {
        batchNumber: `DO-QO-DRAFT-${Date.now()}`,
        name: 'Draft Batch',
        trainingCentreId: tc.id,
        courseId: course.id,
        startDate: new Date('2026-07-01'),
        endDate: new Date('2026-08-01'),
        status: BatchStatus.DRAFT,
      },
    });
    cleanupBatchIds.push(bDraft.id);

    const bUploaded = await prisma.batch.create({
      data: {
        batchNumber: `DO-QO-UPLOADED-${Date.now()}`,
        name: 'Uploaded Batch',
        trainingCentreId: tc.id,
        courseId: course.id,
        startDate: new Date('2026-07-01'),
        endDate: new Date('2026-08-01'),
        status: BatchStatus.DATA_UPLOADED,
      },
    });
    cleanupBatchIds.push(bUploaded.id);

    const bSubmittedDO = await prisma.batch.create({
      data: {
        batchNumber: `DO-QO-SUBDO-${Date.now()}`,
        name: 'Submitted to DO Batch',
        trainingCentreId: tc.id,
        courseId: course.id,
        startDate: new Date('2026-07-01'),
        endDate: new Date('2026-08-01'),
        status: BatchStatus.SUBMITTED_TO_DISTRICT,
      },
    });
    cleanupBatchIds.push(bSubmittedDO.id);

    const bDoReturned = await prisma.batch.create({
      data: {
        batchNumber: `DO-QO-DORET-${Date.now()}`,
        name: 'DO Returned Batch',
        trainingCentreId: tc.id,
        courseId: course.id,
        startDate: new Date('2026-07-01'),
        endDate: new Date('2026-08-01'),
        status: BatchStatus.DO_RETURNED,
      },
    });
    cleanupBatchIds.push(bDoReturned.id);

    const bDoRejected = await prisma.batch.create({
      data: {
        batchNumber: `DO-QO-DOREJ-${Date.now()}`,
        name: 'DO Rejected Batch',
        trainingCentreId: tc.id,
        courseId: course.id,
        startDate: new Date('2026-07-01'),
        endDate: new Date('2026-08-01'),
        status: BatchStatus.DO_REJECTED,
      },
    });
    cleanupBatchIds.push(bDoRejected.id);

    const bUnderQo = await prisma.batch.create({
      data: {
        batchNumber: `DO-QO-QOREV-${Date.now()}`,
        name: 'Under Quality Review Batch',
        trainingCentreId: tc.id,
        courseId: course.id,
        courseRuleId: courseRule.id,
        courseRuleVersion: courseRule.version,
        startDate: new Date('2026-07-01'),
        endDate: new Date('2026-08-01'),
        status: BatchStatus.UNDER_QUALITY_REVIEW,
        totalCandidates: 2,
        passedCandidates: 1,
        ineligibleCandidates: 1,
        invalidCandidates: 0,
      },
    });
    cleanupBatchIds.push(bUnderQo.id);

    // Candidates for bUnderQo
    await prisma.batchCandidate.createMany({
      data: [
        {
          batchId: bUnderQo.id,
          candidateName: 'Eligible QO Student',
          candidateEmail: `qo.el.${Date.now()}@example.com`,
          candidatePhone: '9876543101',
          attendancePct: 92,
          theoryMarks: 46,
          practicalMarks: 44,
          totalMarks: 90,
          grade: 'A',
          isApproved: true,
          dataValidationStatus: 'VALID',
          finalEligibility: 'ELIGIBLE',
          status: 'ELIGIBLE_FOR_CERTIFICATE',
        },
        {
          batchId: bUnderQo.id,
          candidateName: 'Ineligible QO Student',
          candidateEmail: `qo.inel.${Date.now()}@example.com`,
          candidatePhone: '9876543102',
          attendancePct: 45,
          theoryMarks: 20,
          practicalMarks: 20,
          totalMarks: 40,
          grade: 'F',
          isApproved: false,
          dataValidationStatus: 'VALID',
          finalEligibility: 'INELIGIBLE',
          failureReasons: ['Attendance 45% below minimum 75%'],
          status: 'ATTENDANCE_FAILED',
        },
      ],
    });

    // Add DO approval history for bUnderQo to mirror real workflow
    await prisma.batchApprovalHistory.create({
      data: {
        batchId: bUnderQo.id,
        reviewerId: doLogin.data.user.id,
        fromStatus: 'SUBMITTED_TO_DISTRICT',
        toStatus: 'UNDER_QUALITY_REVIEW',
        action: 'DISTRICT_OFFICER_APPROVED',
        remarks: 'District officer verified candidate registers and physical equipment.',
      },
    });

    // Check QO pending queue endpoint
    const qoQueueRes = await request('GET', '/api/qo/batches?status=UNDER_QUALITY_REVIEW', null, {
      Authorization: `Bearer ${qoToken}`,
    });
    const qoQueue = qoQueueRes.data.data || [];
    const underQoInQueue = qoQueue.some((b) => b.id === bUnderQo.id);

    logAudit(
      'Requirement 1',
      underQoInQueue ? 'PASS' : 'FAIL',
      'Only DO-approved batches with UNDER_QUALITY_REVIEW enter the QO review queue',
      { batchId: bUnderQo.id, inQueue: underQoInQueue }
    );

    // Check that DRAFT, DATA_UPLOADED, SUBMITTED_TO_DISTRICT, DO_RETURNED, DO_REJECTED NEVER appear in QO queue
    const draftInQo = qoQueue.some((b) => b.id === bDraft.id);
    const uploadedInQo = qoQueue.some((b) => b.id === bUploaded.id);
    const subDoInQo = qoQueue.some((b) => b.id === bSubmittedDO.id);
    const returnedInQo = qoQueue.some((b) => b.id === bDoReturned.id);
    const rejectedInQo = qoQueue.some((b) => b.id === bDoRejected.id);

    const hasLeakedNonQoBatch = draftInQo || uploadedInQo || subDoInQo || returnedInQo || rejectedInQo;
    logAudit(
      'Requirement 2',
      !hasLeakedNonQoBatch ? 'PASS' : 'FAIL',
      'DRAFT, DATA_UPLOADED, SUBMITTED_TO_DISTRICT, DO_RETURNED and DO_REJECTED are excluded from QO review queue',
      { draftInQo, uploadedInQo, subDoInQo, returnedInQo, rejectedInQo }
    );

    // -------------------------------------------------------------
    // VERIFICATION 3 & 4: QO Batch Inspection & Candidate Details
    // -------------------------------------------------------------
    console.log('\n--- Requirement 3 & 4: QO Inspection & Candidate Roster ---');
    const qoInspect = await request('GET', `/api/qo/batches/${bUnderQo.id}`, null, {
      Authorization: `Bearer ${qoToken}`,
    });
    const canInspect = qoInspect.status === 200 && qoInspect.data?.id === bUnderQo.id;
    logAudit('Requirement 3', canInspect ? 'PASS' : 'FAIL', 'QO can inspect complete batch details and candidates', {
      httpStatus: qoInspect.status,
      candidatesCount: qoInspect.data?.candidates?.length,
    });

    const candList = qoInspect.data?.candidates || [];
    const elCand = candList.find((c) => c.finalEligibility === 'ELIGIBLE');
    const inelCand = candList.find((c) => c.finalEligibility === 'INELIGIBLE');
    const candDetailsValid =
      elCand &&
      inelCand &&
      elCand.attendancePct !== null &&
      elCand.theoryMarks !== null &&
      elCand.practicalMarks !== null &&
      elCand.totalMarks !== null &&
      elCand.grade !== null &&
      inelCand.failureReasons &&
      inelCand.failureReasons.length > 0;

    logAudit('Requirement 4', candDetailsValid ? 'PASS' : 'FAIL', 'Candidate eligibility, marks, attendance and failure reasons are accurately retrieved', {
      eligibleMarks: elCand?.totalMarks,
      ineligibleReasons: inelCand?.failureReasons,
    });

    // -------------------------------------------------------------
    // VERIFICATION 5: Versioned Course Rules
    // -------------------------------------------------------------
    console.log('\n--- Requirement 5: Course Rules Versioning ---');
    const hasRuleVersion = qoInspect.data?.courseRuleVersion === courseRule.version && qoInspect.data?.courseRuleId === courseRule.id;
    logAudit('Requirement 5', hasRuleVersion ? 'PASS' : 'FAIL', 'QO uses applicable immutable version of course rules from database', {
      ruleVersion: qoInspect.data?.courseRuleVersion,
      ruleId: qoInspect.data?.courseRuleId,
    });

    // -------------------------------------------------------------
    // VERIFICATION 7: Bypass DO Stage & Duplicate Approval Prevention
    // -------------------------------------------------------------
    console.log('\n--- Requirement 7: Prevent Stage Bypass & Duplicate QO Approval ---');
    // Attempt QO approve on a batch still in SUBMITTED_TO_DISTRICT (bypassing DO)
    const bypassDoApprove = await request('POST', `/api/qo/batches/${bSubmittedDO.id}/approve`, {
      remarks: 'Attempt to bypass DO approval',
    }, { Authorization: `Bearer ${qoToken}` });
    const bypassBlocked = bypassDoApprove.status === 400;
    logAudit('Requirement 7 (Bypass DO Guard)', bypassBlocked ? 'PASS' : 'FAIL', 'QO cannot approve batch without prior DO approval (bypassing DO blocked with HTTP 400)', {
      httpStatus: bypassDoApprove.status,
      error: bypassDoApprove.data?.error,
    });

    // Attempt QO approve on DO_REJECTED batch
    const approveDoRejected = await request('POST', `/api/qo/batches/${bDoRejected.id}/approve`, {
      remarks: 'Attempt to approve DO_REJECTED batch',
    }, { Authorization: `Bearer ${qoToken}` });
    const doRejectedBlocked = approveDoRejected.status === 400;
    logAudit('Requirement 7 (DO_REJECTED Guard)', doRejectedBlocked ? 'PASS' : 'FAIL', 'QO cannot approve a DO_REJECTED batch (HTTP 400)', {
      httpStatus: approveDoRejected.status,
      error: approveDoRejected.data?.error,
    });

    // -------------------------------------------------------------
    // VERIFICATION 6, 8, 9, 10: QO Approval, History Preservation & Certificates
    // -------------------------------------------------------------
    console.log('\n--- Requirement 6, 8, 9, 10: QO Approval, Audit Trail & State Admin Handoff ---');
    const qoApproveRes = await request('POST', `/api/qo/batches/${bUnderQo.id}/approve`, {
      remarks: 'Quality Audit Passed: Candidate assessments and log records verified.',
    }, { Authorization: `Bearer ${qoToken}` });

    const qoApproveSuccess = qoApproveRes.status === 200 && qoApproveRes.data.batch?.status === 'APPROVED_FOR_ISSUANCE';
    logAudit('Requirement 6 (Approve)', qoApproveSuccess ? 'PASS' : 'FAIL', 'QO approval updates batch status to APPROVED_FOR_ISSUANCE and issues certificates', {
      httpStatus: qoApproveRes.status,
      newStatus: qoApproveRes.data.batch?.status,
      certificatesIssued: qoApproveRes.data.certificatesIssued,
    });

    // Verify certificates generated in DB ONLY for eligible candidates
    const issuedCerts = await prisma.certificate.findMany({ where: { batchId: bUnderQo.id } });
    const certsOnlyEligible = issuedCerts.length === 1 && issuedCerts[0].batchCandidateId === elCand.id;
    logAudit('Requirement 6 (Certificate Restriction)', certsOnlyEligible ? 'PASS' : 'FAIL', 'Certificates are generated exclusively for eligible candidates (0 for ineligible)', {
      certsCount: issuedCerts.length,
      certNumber: issuedCerts[0]?.certificateNumber,
    });

    // Verify QO action records identity, remarks, and audit log
    const historyAfterQo = await prisma.batchApprovalHistory.findMany({
      where: { batchId: bUnderQo.id },
      orderBy: { createdAt: 'desc' },
    });
    const qoHistoryEntry = historyAfterQo.find((h) => h.action === 'QUALITY_OFFICER_APPROVED');
    const qoHistoryValid = qoHistoryEntry && qoHistoryEntry.reviewerId === qoLogin.data.user.id && qoHistoryEntry.fromStatus === 'UNDER_QUALITY_REVIEW' && qoHistoryEntry.toStatus === 'APPROVED_FOR_ISSUANCE';
    logAudit('Requirement 8 (QO Audit Trail)', qoHistoryValid ? 'PASS' : 'FAIL', 'QO approval records reviewer ID, timestamp, remarks and status transition in history', {
      reviewerId: qoHistoryEntry?.reviewerId,
      action: qoHistoryEntry?.action,
    });

    // Verify DO approval history was NOT deleted or overwritten
    const doHistoryStillPresent = historyAfterQo.some((h) => h.action === 'DISTRICT_OFFICER_APPROVED');
    logAudit('Requirement 9 (DO History Preservation)', doHistoryStillPresent ? 'PASS' : 'FAIL', 'Previous DO approval history is preserved and not overwritten by QO actions', {
      totalHistoryEntries: historyAfterQo.length,
      actions: historyAfterQo.map((h) => h.action),
    });

    // Verify State Admin workflow receives approved batch
    const adminBatchRes = await request('GET', `/api/admin/batches/${bUnderQo.id}`, null, {
      Authorization: `Bearer ${adminToken}`,
    });
    const adminReceives = adminBatchRes.status === 200 && adminBatchRes.data?.status === 'APPROVED_FOR_ISSUANCE';
    logAudit('Requirement 10 (State Admin Handoff)', adminReceives ? 'PASS' : 'FAIL', 'Approved batch moves to State Admin inspection with issued certificates', {
      adminBatchStatus: adminBatchRes.data?.status,
      certificatesAttached: adminBatchRes.data?.candidates?.some((c) => c.certificate !== null),
    });

    // Prevent duplicate QO approval
    const dupQoApprove = await request('POST', `/api/qo/batches/${bUnderQo.id}/approve`, {
      remarks: 'Attempt duplicate approval',
    }, { Authorization: `Bearer ${qoToken}` });
    const dupApproveBlocked = dupQoApprove.status === 400;
    logAudit('Requirement 7 (Duplicate Approval Guard)', dupApproveBlocked ? 'PASS' : 'FAIL', 'Duplicate approval of already approved batch rejected with HTTP 400', {
      httpStatus: dupQoApprove.status,
      error: dupQoApprove.data?.error,
    });

    // -------------------------------------------------------------
    // VERIFICATION 6 (QO Return): Mandatory Remarks & Return State
    // -------------------------------------------------------------
    console.log('\n--- Requirement 6 (Return): QO Return Actions & Workflow ---');
    const bReturnQo = await prisma.batch.create({
      data: {
        batchNumber: `DO-QO-RETQO-${Date.now()}`,
        name: 'Batch to be Returned by QO',
        trainingCentreId: tc.id,
        courseId: course.id,
        courseRuleId: courseRule.id,
        courseRuleVersion: courseRule.version,
        startDate: new Date('2026-07-01'),
        endDate: new Date('2026-08-01'),
        status: BatchStatus.UNDER_QUALITY_REVIEW,
        totalCandidates: 1,
        passedCandidates: 1,
        ineligibleCandidates: 0,
        invalidCandidates: 0,
      },
    });
    cleanupBatchIds.push(bReturnQo.id);

    // QO Return without remarks -> 400
    const emptyQoReturn = await request('POST', `/api/qo/batches/${bReturnQo.id}/return`, {
      remarks: '',
    }, { Authorization: `Bearer ${qoToken}` });
    const emptyRemarksBlocked = emptyQoReturn.status === 400;
    logAudit('Requirement 6 (Mandatory Remarks)', emptyRemarksBlocked ? 'PASS' : 'FAIL', 'QO Return requires mandatory remarks explaining discrepancy (HTTP 400 on empty)', {
      httpStatus: emptyQoReturn.status,
      error: emptyQoReturn.data?.error,
    });

    // QO Return with valid remarks
    const validQoReturn = await request('POST', `/api/qo/batches/${bReturnQo.id}/return`, {
      remarks: 'Discrepancy: Candidate practical assessment logs missing instructor signature.',
    }, { Authorization: `Bearer ${qoToken}` });
    const returnSuccess = validQoReturn.status === 200 && validQoReturn.data.batch?.status === 'QUALITY_REJECTED';
    logAudit('Requirement 6 (QO Return Status)', returnSuccess ? 'PASS' : 'FAIL', 'QO Return transitions batch status to QUALITY_REJECTED in PostgreSQL', {
      httpStatus: validQoReturn.status,
      newStatus: validQoReturn.data.batch?.status,
    });

    // -------------------------------------------------------------
    // VERIFICATION 11: Accurate Database-Driven Dashboard Counts
    // -------------------------------------------------------------
    console.log('\n--- Requirement 11: Dashboard Statistics Accuracy ---');
    const qoDashboardRes = await request('GET', '/api/qo/dashboard', null, {
      Authorization: `Bearer ${qoToken}`,
    });
    const dbPendingQo = await prisma.batch.count({ where: { status: BatchStatus.UNDER_QUALITY_REVIEW } });
    const dbApprovedQo = await prisma.batch.count({
      where: { status: { in: [BatchStatus.APPROVED_FOR_ISSUANCE, BatchStatus.COMPLETED] } },
    });
    const dbQualityRejected = await prisma.batch.count({ where: { status: BatchStatus.QUALITY_REJECTED } });

    const qoStatsMatch =
      qoDashboardRes.data.statistics?.pendingQualityReview === dbPendingQo &&
      qoDashboardRes.data.statistics?.approvedForIssuance === dbApprovedQo &&
      qoDashboardRes.data.statistics?.qualityRejected === dbQualityRejected;

    logAudit('Requirement 11', qoStatsMatch ? 'PASS' : 'FAIL', 'QO dashboard statistics match PostgreSQL database record counts exactly', {
      apiPending: qoDashboardRes.data.statistics?.pendingQualityReview,
      dbPending: dbPendingQo,
      apiApproved: qoDashboardRes.data.statistics?.approvedForIssuance,
      dbApproved: dbApprovedQo,
    });

    // -------------------------------------------------------------
    // VERIFICATION 12: Cross-Role & Unauthorized Access Restrictions
    // -------------------------------------------------------------
    console.log('\n--- Requirement 12: Cross-Role Security Guards ---');
    // DO token accessing QO endpoints
    const doOnQoDash = await request('GET', '/api/qo/dashboard', null, {
      Authorization: `Bearer ${doToken}`,
    });
    logAudit('Requirement 12 (DO on QO)', doOnQoDash.status === 403 ? 'PASS' : 'FAIL', 'DO user blocked from QO endpoints (HTTP 403 Forbidden)', {
      httpStatus: doOnQoDash.status,
    });

    // QO token accessing DO endpoints
    const qoOnDoDash = await request('GET', '/api/do/dashboard', null, {
      Authorization: `Bearer ${qoToken}`,
    });
    logAudit('Requirement 12 (QO on DO)', qoOnDoDash.status === 403 ? 'PASS' : 'FAIL', 'QO user blocked from DO endpoints (HTTP 403 Forbidden)', {
      httpStatus: qoOnDoDash.status,
    });

    // TC token accessing QO endpoints
    const tcOnQo = await request('POST', `/api/qo/batches/${bUnderQo.id}/approve`, { remarks: 'Hacked' }, {
      Authorization: `Bearer ${tcToken}`,
    });
    logAudit('Requirement 12 (TC on QO)', tcOnQo.status === 403 ? 'PASS' : 'FAIL', 'TC user blocked from QO approval endpoint (HTTP 403 Forbidden)', {
      httpStatus: tcOnQo.status,
    });

    // -------------------------------------------------------------
    // VERIFICATION 13: Simultaneous Action Concurrency
    // -------------------------------------------------------------
    console.log('\n--- Requirement 13: Concurrency & Race Condition Guard ---');
    const bConcurrent = await prisma.batch.create({
      data: {
        batchNumber: `DO-QO-CONC-${Date.now()}`,
        name: 'Concurrent Test Batch',
        trainingCentreId: tc.id,
        courseId: course.id,
        courseRuleId: courseRule.id,
        courseRuleVersion: courseRule.version,
        startDate: new Date('2026-07-01'),
        endDate: new Date('2026-08-01'),
        status: BatchStatus.UNDER_QUALITY_REVIEW,
      },
    });
    cleanupBatchIds.push(bConcurrent.id);

    // Fire 2 concurrent approval requests simultaneously
    const [resA, resB] = await Promise.all([
      request('POST', `/api/qo/batches/${bConcurrent.id}/approve`, { remarks: 'Concurrent Request A' }, { Authorization: `Bearer ${qoToken}` }),
      request('POST', `/api/qo/batches/${bConcurrent.id}/approve`, { remarks: 'Concurrent Request B' }, { Authorization: `Bearer ${qoToken}` }),
    ]);

    const statuses = [resA.status, resB.status];
    const exactlyOneSuccess = statuses.filter((s) => s === 200).length === 1;
    const exactlyOneFailure = statuses.filter((s) => s === 400 || s === 409).length === 1;
    logAudit('Requirement 13', exactlyOneSuccess && exactlyOneFailure ? 'PASS' : 'FAIL', 'Simultaneous approval requests result in exactly one success and one rejection', {
      requestAStatus: resA.status,
      requestBStatus: resB.status,
    });

    // -------------------------------------------------------------
    // EXECUTION OF MANDATED END-TO-END FLOWS
    // -------------------------------------------------------------
    console.log('\n========================================================================');
    console.log('  EXECUTING MANDATED END-TO-END WORKFLOW TESTS:');
    console.log('========================================================================');

    // FLOW 1: TC submits -> DO approves -> QO receives -> QO reviews -> QO approves -> State Admin receives
    console.log('\n--- E2E Flow 1: Full Happy Path to Certificate Issuance ---');
    const bFlow1 = await prisma.batch.create({
      data: {
        batchNumber: `E2E-FLOW1-${Date.now()}`,
        name: 'E2E Full Approval Pipeline Batch',
        trainingCentreId: tc.id,
        courseId: course.id,
        courseRuleId: courseRule.id,
        courseRuleVersion: courseRule.version,
        startDate: new Date('2026-05-01'),
        endDate: new Date('2026-08-01'),
        status: BatchStatus.DRAFT,
        totalCandidates: 1,
        passedCandidates: 1,
        ineligibleCandidates: 0,
        invalidCandidates: 0,
      },
    });
    cleanupBatchIds.push(bFlow1.id);
    const flow1Cand = await prisma.batchCandidate.create({
      data: {
        batchId: bFlow1.id,
        candidateName: 'Flow1 Graduate Star',
        candidateEmail: `flow1.${Date.now()}@example.com`,
        candidatePhone: '9876543881',
        attendancePct: 95,
        theoryMarks: 48,
        practicalMarks: 46,
        totalMarks: 94,
        grade: 'A+',
        isApproved: true,
        dataValidationStatus: 'VALID',
        finalEligibility: 'ELIGIBLE',
      },
    });

    // Step 1: TC submits
    const f1Submit = await request('POST', `/api/tc/batches/${bFlow1.id}/submit`, {}, { Authorization: `Bearer ${tcToken}` });
    const f1SubOk = f1Submit.status === 200 && f1Submit.data.batch?.status === 'SUBMITTED_TO_DISTRICT';

    // Step 2: DO approves
    const f1DoApprove = await request('POST', `/api/do/batches/${bFlow1.id}/approve`, {
      remarks: 'DO verified physical training facility.',
    }, { Authorization: `Bearer ${doToken}` });
    const f1DoOk = f1DoApprove.status === 200 && f1DoApprove.data.batch?.status === 'UNDER_QUALITY_REVIEW';

    // Step 3: QO receives
    const f1QoList = await request('GET', '/api/qo/batches?status=UNDER_QUALITY_REVIEW', null, { Authorization: `Bearer ${qoToken}` });
    const f1QoReceived = (f1QoList.data.data || []).some((b) => b.id === bFlow1.id);

    // Step 4: QO reviews & approves
    const f1QoApprove = await request('POST', `/api/qo/batches/${bFlow1.id}/approve`, {
      remarks: 'QO verified marks and compliance standards.',
    }, { Authorization: `Bearer ${qoToken}` });
    const f1QoApproveOk = f1QoApprove.status === 200 && f1QoApprove.data.batch?.status === 'APPROVED_FOR_ISSUANCE';

    // Step 5: State Admin receives
    const f1AdminGet = await request('GET', `/api/admin/batches/${bFlow1.id}`, null, { Authorization: `Bearer ${adminToken}` });
    const f1AdminOk = f1AdminGet.status === 200 && f1AdminGet.data?.status === 'APPROVED_FOR_ISSUANCE';

    const flow1Pass = f1SubOk && f1DoOk && f1QoReceived && f1QoApproveOk && f1AdminOk;
    logAudit('E2E Flow 1', flow1Pass ? 'PASS' : 'FAIL', 'TC submits -> DO approves -> QO receives -> QO approves -> State Admin receives', {
      tcSubmitted: f1SubOk,
      doApproved: f1DoOk,
      qoReceived: f1QoReceived,
      qoApproved: f1QoApproveOk,
      stateAdminReceived: f1AdminOk,
    });

    // FLOW 2: TC submits -> DO returns -> TC corrects -> TC resubmits -> DO approves -> QO receives
    console.log('\n--- E2E Flow 2: DO Return, Correction, Resubmit & Forward ---');
    const bFlow2 = await prisma.batch.create({
      data: {
        batchNumber: `E2E-FLOW2-${Date.now()}`,
        name: 'E2E DO Return & Resubmit Batch',
        trainingCentreId: tc.id,
        courseId: course.id,
        courseRuleId: courseRule.id,
        courseRuleVersion: courseRule.version,
        startDate: new Date('2026-05-01'),
        endDate: new Date('2026-08-01'),
        status: BatchStatus.SUBMITTED_TO_DISTRICT,
        totalCandidates: 1,
        passedCandidates: 1,
        ineligibleCandidates: 0,
        invalidCandidates: 0,
      },
    });
    cleanupBatchIds.push(bFlow2.id);
    const flow2Cand = await prisma.batchCandidate.create({
      data: {
        batchId: bFlow2.id,
        candidateName: 'Flow2 Candidate',
        candidateEmail: `flow2.${Date.now()}@example.com`,
        candidatePhone: '9876543882',
        attendancePct: 80,
        theoryMarks: 40,
        practicalMarks: 40,
        totalMarks: 80,
        grade: 'A',
        isApproved: true,
        dataValidationStatus: 'VALID',
        finalEligibility: 'ELIGIBLE',
      },
    });

    // Step 1: DO returns
    const f2DoReturn = await request('POST', `/api/do/batches/${bFlow2.id}/return`, {
      remarks: 'DO requires candidate code update.',
    }, { Authorization: `Bearer ${doToken}` });
    const f2DoRetOk = f2DoReturn.status === 200 && f2DoReturn.data.batch?.status === 'DO_RETURNED';

    // Step 2: TC corrects
    const f2TcEdit = await request('PUT', `/api/tc/batches/${bFlow2.id}/candidates/${flow2Cand.id}`, {
      candidateName: 'Flow2 Candidate Corrected',
      candidateEmail: flow2Cand.candidateEmail,
      candidatePhone: '9876543882',
      attendancePct: 82,
      theoryMarks: 42,
      practicalMarks: 42,
    }, { Authorization: `Bearer ${tcToken}` });
    const f2EditOk = f2TcEdit.status === 200;

    // Step 3: TC resubmits
    const f2TcResubmit = await request('POST', `/api/tc/batches/${bFlow2.id}/submit`, {}, { Authorization: `Bearer ${tcToken}` });
    const f2ResubOk = f2TcResubmit.status === 200 && f2TcResubmit.data.batch?.status === 'SUBMITTED_TO_DISTRICT';

    // Step 4: DO approves
    const f2DoApprove = await request('POST', `/api/do/batches/${bFlow2.id}/approve`, {
      remarks: 'Corrections verified by DO. Forwarded.',
    }, { Authorization: `Bearer ${doToken}` });
    const f2DoApproveOk = f2DoApprove.status === 200 && f2DoApprove.data.batch?.status === 'UNDER_QUALITY_REVIEW';

    // Step 5: QO receives
    const f2QoList = await request('GET', '/api/qo/batches?status=UNDER_QUALITY_REVIEW', null, { Authorization: `Bearer ${qoToken}` });
    const f2QoReceived = (f2QoList.data.data || []).some((b) => b.id === bFlow2.id);

    const flow2Pass = f2DoRetOk && f2EditOk && f2ResubOk && f2DoApproveOk && f2QoReceived;
    logAudit('E2E Flow 2', flow2Pass ? 'PASS' : 'FAIL', 'TC submits -> DO returns -> TC corrects -> TC resubmits -> DO approves -> QO receives', {
      doReturned: f2DoRetOk,
      tcCorrected: f2EditOk,
      tcResubmitted: f2ResubOk,
      doApproved: f2DoApproveOk,
      qoReceived: f2QoReceived,
    });

    // FLOW 3: TC submits -> DO rejects -> QO must not receive the batch
    console.log('\n--- E2E Flow 3: DO Rejection & QO Quarantine ---');
    const bFlow3 = await prisma.batch.create({
      data: {
        batchNumber: `E2E-FLOW3-${Date.now()}`,
        name: 'E2E DO Rejection Batch',
        trainingCentreId: tc.id,
        courseId: course.id,
        courseRuleId: courseRule.id,
        courseRuleVersion: courseRule.version,
        startDate: new Date('2026-05-01'),
        endDate: new Date('2026-08-01'),
        status: BatchStatus.SUBMITTED_TO_DISTRICT,
        totalCandidates: 1,
        passedCandidates: 1,
        ineligibleCandidates: 0,
        invalidCandidates: 0,
      },
    });
    cleanupBatchIds.push(bFlow3.id);

    // Step 1: DO rejects
    const f3DoReject = await request('POST', `/api/do/batches/${bFlow3.id}/reject`, {
      remarks: 'Non-genuine attendance registers identified during physical visit.',
    }, { Authorization: `Bearer ${doToken}` });
    const f3RejectOk = f3DoReject.status === 200 && f3DoReject.data.batch?.status === 'DO_REJECTED';

    // Step 2: Check QO never receives
    const f3QoList = await request('GET', '/api/qo/batches', null, { Authorization: `Bearer ${qoToken}` });
    const f3InQo = (f3QoList.data.data || []).some((b) => b.id === bFlow3.id);

    const flow3Pass = f3RejectOk && !f3InQo;
    logAudit('E2E Flow 3', flow3Pass ? 'PASS' : 'FAIL', 'TC submits -> DO rejects -> QO strictly quarantined from batch', {
      doRejected: f3RejectOk,
      inQoQueue: f3InQo,
    });

    // FLOW 4: QO returns a batch -> verify next responsible role receives it according to business rules
    console.log('\n--- E2E Flow 4: QO Return & Next Responsible Role Workflow ---');
    const bFlow4 = await prisma.batch.create({
      data: {
        batchNumber: `E2E-FLOW4-${Date.now()}`,
        name: 'E2E QO Return Workflow Batch',
        trainingCentreId: tc.id,
        courseId: course.id,
        courseRuleId: courseRule.id,
        courseRuleVersion: courseRule.version,
        startDate: new Date('2026-05-01'),
        endDate: new Date('2026-08-01'),
        status: BatchStatus.UNDER_QUALITY_REVIEW,
        totalCandidates: 1,
        passedCandidates: 1,
        ineligibleCandidates: 0,
        invalidCandidates: 0,
      },
    });
    cleanupBatchIds.push(bFlow4.id);
    const flow4Cand = await prisma.batchCandidate.create({
      data: {
        batchId: bFlow4.id,
        candidateName: 'Flow4 Candidate',
        candidateEmail: `flow4.${Date.now()}@example.com`,
        candidatePhone: '9876543884',
        attendancePct: 85,
        theoryMarks: 44,
        practicalMarks: 44,
        totalMarks: 88,
        grade: 'A',
        isApproved: true,
        dataValidationStatus: 'VALID',
        finalEligibility: 'ELIGIBLE',
      },
    });

    // QO returns batch
    const f4QoReturn = await request('POST', `/api/qo/batches/${bFlow4.id}/return`, {
      remarks: 'QO Audit finding: Candidate practical score logs need examiner re-certification.',
    }, { Authorization: `Bearer ${qoToken}` });
    const f4ReturnOk = f4QoReturn.status === 200 && f4QoReturn.data.batch?.status === 'QUALITY_REJECTED';

    // Verify next responsible role:
    // In SkillPass business architecture, QUALITY_REJECTED returns the batch to the Training Centre
    // to correct the defect, and then re-submits to the District Officer for fresh inspection.
    // Check TC can see the batch in their returned queue
    const tcBatchesRes = await request('GET', '/api/tc/batches?status=QUALITY_REJECTED', null, {
      Authorization: `Bearer ${tcToken}`,
    });
    const tcReceived = (tcBatchesRes.data.data || []).some((b) => b.id === bFlow4.id);

    // Check TC can edit candidate
    const f4TcEdit = await request('PUT', `/api/tc/batches/${bFlow4.id}/candidates/${flow4Cand.id}`, {
      candidateName: 'Flow4 Candidate Re-certified',
      candidateEmail: flow4Cand.candidateEmail,
      candidatePhone: '9876543884',
      attendancePct: 88,
      theoryMarks: 45,
      practicalMarks: 45,
    }, { Authorization: `Bearer ${tcToken}` });
    const f4EditOk = f4TcEdit.status === 200;

    // Check TC resubmission sends batch back to SUBMITTED_TO_DISTRICT (enforcing DO re-inspection)
    const f4TcResubmit = await request('POST', `/api/tc/batches/${bFlow4.id}/submit`, {}, {
      Authorization: `Bearer ${tcToken}`
    });
    const f4ResubToDistrict = f4TcResubmit.status === 200 && f4TcResubmit.data.batch?.status === 'SUBMITTED_TO_DISTRICT';

    const flow4Pass = f4ReturnOk && tcReceived && f4EditOk && f4ResubToDistrict;
    logAudit('E2E Flow 4', flow4Pass ? 'PASS' : 'FAIL', 'QO returns batch -> TC receives in QUALITY_REJECTED -> TC corrects -> Resubmits to DO (enforcing two-tier governance)', {
      qoReturned: f4ReturnOk,
      tcReceived: tcReceived,
      tcEdited: f4EditOk,
      resubmittedToDistrict: f4ResubToDistrict,
    });

  } catch (err) {
    console.error('Fatal error during DO-QO audit:', err);
  } finally {
    console.log('\nCleaning up integration audit test records...');
    try {
      if (cleanupBatchIds.length > 0) {
        await prisma.certificate.deleteMany({ where: { batchId: { in: cleanupBatchIds } } });
        await prisma.batchApprovalHistory.deleteMany({ where: { batchId: { in: cleanupBatchIds } } });
        await prisma.auditLog.deleteMany({ where: { entityId: { in: cleanupBatchIds } } });
        await prisma.batchCandidate.deleteMany({ where: { batchId: { in: cleanupBatchIds } } });
        await prisma.batch.deleteMany({ where: { id: { in: cleanupBatchIds } } });
      }
      console.log('Cleanup completed.');
    } catch (cleanErr) {
      console.error('Error during cleanup:', cleanErr.message);
    }
    await prisma.$disconnect();
  }
}

runDoQoIntegrationAudit();

