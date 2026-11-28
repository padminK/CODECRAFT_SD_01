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

async function runDoReviewActionsSuite() {
  console.log('========================================================================');
  console.log('  SKILLPASS DISTRICT OFFICER (DO) BATCH REVIEW ACTIONS SUITE           ');
  console.log('========================================================================\n');

  let passed = 0;
  let failed = 0;

  async function step(name, fn) {
    try {
      process.stdout.write(`Testing: ${name}... `);
      await fn();
      console.log('PASSED [OK]');
      passed++;
    } catch (err) {
      console.log(`FAILED [X]: ${err.message}`);
      failed++;
      throw err;
    }
  }

  // Tracking entities for cleanup
  let adminToken = '';
  let doToken = '';
  let qoToken = '';
  let tcUserToken = '';
  let district = null;
  let tcOrg = null;
  let tcUser = null;
  let course = null;
  let batchReject = null;
  let batchReturn = null;
  let batchApprove = null;

  try {
    // -------------------------------------------------------------
    // Step 1: Authentication & Setup
    // -------------------------------------------------------------
    await step('1. Authenticate Admin, District Officer and Quality Officer', async () => {
      const adminLogin = await request('POST', '/api/auth/login', {
        email: 'admin@skillpass.gov.in',
        password: 'password123',
      });
      adminToken = adminLogin.token;

      const doLogin = await request('POST', '/api/auth/login', {
        email: 'do@skillpass.gov.in',
        password: 'password123',
      });
      doToken = doLogin.token;

      const qoLogin = await request('POST', '/api/auth/login', {
        email: 'qo@skillpass.gov.in',
        password: 'password123',
      });
      qoToken = qoLogin.token;

      if (!adminToken || !doToken || !qoToken) {
        throw new Error('Failed to obtain JWT tokens for roles.');
      }
    });

    await step('2. Setup Test Training Centre, User, Course and Rules', async () => {
      // Find or create district
      district = await prisma.district.findFirst();
      if (!district) {
        district = await prisma.district.create({
          data: { name: 'Test Central District', code: 'TCD-01' },
        });
      }

      // Create TC Org via Admin API
      const randomSuffix = Math.floor(Math.random() * 900000 + 100000);
      const tcRes = await request(
        'POST',
        '/api/admin/training-centres',
        {
          name: `DO Review Test TC ${randomSuffix}`,
          code: `TC-REV-${randomSuffix}`,
          address: '456 Review Blvd, Test District',
          pincode: '560001',
          contactEmail: `contact.tc.${randomSuffix}@skillpass.edu`,
          contactPhone: '9876540001',
          accreditationNo: `ACC-REV-${randomSuffix}`,
          districtId: district.id,
        },
        { Authorization: `Bearer ${adminToken}` }
      );
      tcOrg = tcRes.trainingCentre || tcRes;

      // Create TC User via Admin API
      const userRes = await request(
        'POST',
        '/api/admin/tc-users',
        {
          email: `tc.reviewer.${randomSuffix}@skillpass.edu`,
          password: 'Password@123',
          fullName: `TC Review Officer ${randomSuffix}`,
          phone: `98${randomSuffix}`,
          trainingCentreId: tcOrg.id,
        },
        { Authorization: `Bearer ${adminToken}` }
      );
      tcUser = userRes.user || userRes;

      const tcLogin = await request('POST', '/api/auth/login', {
        email: tcUser.email,
        password: 'Password@123',
      });
      tcUserToken = tcLogin.token;

      // Find an active course
      course = await prisma.course.findFirst({
        where: { isActive: true },
        include: { rules: true },
      });
      if (!course) {
        throw new Error('No active course found in database.');
      }
    });

    // -------------------------------------------------------------
    // Step 2: Test Batch Rejection
    // -------------------------------------------------------------
    await step('3. Create and Submit Batch A for Rejection Testing', async () => {
      const bRes = await request(
        'POST',
        '/api/tc/batches',
        {
          name: 'Batch to be Rejected',
          courseId: course.id,
          startDate: '2026-03-01T00:00:00.000Z',
          endDate: '2026-04-01T00:00:00.000Z',
        },
        { Authorization: `Bearer ${tcUserToken}` }
      );
      batchReject = bRes.batch || bRes;

      // Add candidates to batch: 1 eligible candidate, 1 ineligible
      await prisma.batchCandidate.createMany({
        data: [
          {
            batchId: batchReject.id,
            candidateName: 'Eligible Reject-Batch Candidate',
            candidateEmail: `cand.el.${Date.now()}@example.com`,
            candidatePhone: '9876543210',
            attendancePct: 90,
            theoryMarks: 45,
            practicalMarks: 45,
            totalMarks: 90,
            isApproved: true,
            dataValidationStatus: 'VALID',
            finalEligibility: 'ELIGIBLE',
          },
          {
            batchId: batchReject.id,
            candidateName: 'Ineligible Reject-Batch Candidate',
            candidateEmail: `cand.inel.${Date.now()}@example.com`,
            candidatePhone: '9876543211',
            attendancePct: 40,
            theoryMarks: 20,
            practicalMarks: 15,
            totalMarks: 35,
            isApproved: false,
            dataValidationStatus: 'VALID',
            finalEligibility: 'INELIGIBLE',
            failureReasons: ['Attendance below minimum requirement'],
          },
        ],
      });

      await prisma.batch.update({
        where: { id: batchReject.id },
        data: {
          totalCandidates: 2,
          passedCandidates: 1,
          ineligibleCandidates: 1,
          invalidCandidates: 0,
        },
      });

      // Submit to District
      const subRes = await request(
        'POST',
        `/api/tc/batches/${batchReject.id}/submit`,
        {},
        { Authorization: `Bearer ${tcUserToken}` }
      );
      if (subRes.batch.status !== 'SUBMITTED_TO_DISTRICT') {
        throw new Error(`Expected SUBMITTED_TO_DISTRICT, got ${subRes.batch.status}`);
      }
    });

    await step('4. DO Reject without remarks must fail with HTTP 400', async () => {
      try {
        await request(
          'POST',
          `/api/do/batches/${batchReject.id}/reject`,
          { remarks: '   ' },
          { Authorization: `Bearer ${doToken}` }
        );
        throw new Error('Should have failed with 400 when remarks are missing.');
      } catch (err) {
        if (err.status !== 400) {
          throw new Error(`Expected HTTP 400, received ${err.status}: ${err.message}`);
        }
      }
    });

    await step('5. DO Reject with valid remarks updates status to DO_REJECTED', async () => {
      const res = await request(
        'POST',
        `/api/do/batches/${batchReject.id}/reject`,
        { remarks: 'Failed physical premises verification and non-genuine candidate attendance records.' },
        { Authorization: `Bearer ${doToken}` }
      );

      if (res.batch.status !== 'DO_REJECTED') {
        throw new Error(`Expected DO_REJECTED, got ${res.batch.status}`);
      }

      // Check DB persistence
      const dbBatch = await prisma.batch.findUnique({
        where: { id: batchReject.id },
        include: {
          candidates: true,
          approvalHistory: { orderBy: { createdAt: 'desc' } },
        },
      });

      if (dbBatch.status !== 'DO_REJECTED') {
        throw new Error(`Database batch status is not DO_REJECTED: ${dbBatch.status}`);
      }

      // Verify no candidates were deleted
      if (dbBatch.candidates.length !== 2) {
        throw new Error(`Expected 2 candidates preserved, found ${dbBatch.candidates.length}`);
      }

      // Verify audit history
      const latestHistory = dbBatch.approvalHistory[0];
      if (!latestHistory || latestHistory.action !== 'DISTRICT_OFFICER_REJECTED') {
        throw new Error(`Approval history missing DISTRICT_OFFICER_REJECTED action`);
      }
      if (!latestHistory.remarks.includes('Failed physical premises')) {
        throw new Error(`Approval history remarks mismatch: ${latestHistory.remarks}`);
      }
    });

    await step('6. Prevent duplicate rejection on already rejected batch (HTTP 400)', async () => {
      try {
        await request(
          'POST',
          `/api/do/batches/${batchReject.id}/reject`,
          { remarks: 'Trying to reject again' },
          { Authorization: `Bearer ${doToken}` }
        );
        throw new Error('Should have failed with 400 on duplicate rejection.');
      } catch (err) {
        if (err.status !== 400) {
          throw new Error(`Expected HTTP 400, received ${err.status}: ${err.message}`);
        }
      }
    });

    await step('7. Prevent approval of a rejected batch (HTTP 400)', async () => {
      try {
        await request(
          'POST',
          `/api/do/batches/${batchReject.id}/approve`,
          { remarks: 'Attempt to approve rejected batch' },
          { Authorization: `Bearer ${doToken}` }
        );
        throw new Error('Should have failed with 400 when attempting to approve a rejected batch.');
      } catch (err) {
        if (err.status !== 400) {
          throw new Error(`Expected HTTP 400, received ${err.status}: ${err.message}`);
        }
      }
    });

    await step('8. Prevent TC from editing or resubmitting rejected batch', async () => {
      try {
        await request(
          'POST',
          `/api/tc/batches/${batchReject.id}/submit`,
          {},
          { Authorization: `Bearer ${tcUserToken}` }
        );
        throw new Error('TC should not be allowed to submit a rejected batch.');
      } catch (err) {
        if (err.status !== 400) {
          throw new Error(`Expected HTTP 400, got ${err.status}`);
        }
      }
    });

    await step('9. Rejected batch must NEVER appear in QO queue', async () => {
      const qoBatches = await request('GET', '/api/qo/batches', null, {
        Authorization: `Bearer ${qoToken}`,
      });
      const batchList = qoBatches.data || qoBatches.batches || [];
      const inQo = batchList.some((b) => b.id === batchReject.id);
      if (inQo) {
        throw new Error('Security Violation: Rejected batch appeared in QO queue!');
      }
    });

    // -------------------------------------------------------------
    // Step 3: Test Batch Return for Correction
    // -------------------------------------------------------------
    await step('10. Create and Submit Batch B for Return Testing', async () => {
      const bRes = await request(
        'POST',
        '/api/tc/batches',
        {
          name: 'Batch to be Returned',
          courseId: course.id,
          startDate: '2026-03-01T00:00:00.000Z',
          endDate: '2026-04-01T00:00:00.000Z',
        },
        { Authorization: `Bearer ${tcUserToken}` }
      );
      batchReturn = bRes.batch || bRes;

      const cand = await prisma.batchCandidate.create({
        data: {
          batchId: batchReturn.id,
          candidateName: 'Return Batch Candidate',
          candidateEmail: `return.cand.${Date.now()}@example.com`,
          candidatePhone: '9876543220',
          attendancePct: 80,
          theoryMarks: 40,
          practicalMarks: 40,
          totalMarks: 80,
          isApproved: true,
          dataValidationStatus: 'VALID',
          finalEligibility: 'ELIGIBLE',
        },
      });

      await prisma.batch.update({
        where: { id: batchReturn.id },
        data: {
          totalCandidates: 1,
          passedCandidates: 1,
          ineligibleCandidates: 0,
          invalidCandidates: 0,
        },
      });

      await request(
        'POST',
        `/api/tc/batches/${batchReturn.id}/submit`,
        {},
        { Authorization: `Bearer ${tcUserToken}` }
      );
    });

    await step('11. DO Return without remarks must fail with HTTP 400', async () => {
      try {
        await request(
          'POST',
          `/api/do/batches/${batchReturn.id}/return`,
          { remarks: '' },
          { Authorization: `Bearer ${doToken}` }
        );
        throw new Error('Should have failed with 400 when return remarks are empty.');
      } catch (err) {
        if (err.status !== 400) {
          throw new Error(`Expected HTTP 400, got ${err.status}`);
        }
      }
    });

    await step('12. DO Return with remarks updates status to DO_RETURNED', async () => {
      const res = await request(
        'POST',
        `/api/do/batches/${batchReturn.id}/return`,
        { remarks: 'Please verify candidate registration ID against state portal and re-submit.' },
        { Authorization: `Bearer ${doToken}` }
      );

      if (res.batch.status !== 'DO_RETURNED') {
        throw new Error(`Expected DO_RETURNED, got ${res.batch.status}`);
      }

      // Check DB and history
      const dbBatch = await prisma.batch.findUnique({
        where: { id: batchReturn.id },
        include: { approvalHistory: { orderBy: { createdAt: 'desc' } } },
      });
      if (dbBatch.status !== 'DO_RETURNED') {
        throw new Error(`DB status mismatch: ${dbBatch.status}`);
      }
      if (dbBatch.approvalHistory[0].action !== 'DISTRICT_OFFICER_RETURNED') {
        throw new Error(`Approval action mismatch: ${dbBatch.approvalHistory[0].action}`);
      }
    });

    await step('13. TC can edit candidates and resubmit DO_RETURNED batch', async () => {
      // Find candidate in batchReturn
      const cand = await prisma.batchCandidate.findFirst({
        where: { batchId: batchReturn.id },
      });

      // TC edits candidate details via the batch candidate endpoint
      const updateRes = await request(
        'PUT',
        `/api/tc/batches/${batchReturn.id}/candidates/${cand.id}`,
        {
          candidateName: 'Corrected Candidate Name',
          candidateEmail: cand.candidateEmail,
          candidatePhone: '9876543220',
          attendancePct: 85,
          theoryMarks: 42,
          practicalMarks: 45,
        },
        { Authorization: `Bearer ${tcUserToken}` }
      );

      // TC resubmits batch
      const resubRes = await request(
        'POST',
        `/api/tc/batches/${batchReturn.id}/submit`,
        {},
        { Authorization: `Bearer ${tcUserToken}` }
      );

      if (resubRes.batch.status !== 'SUBMITTED_TO_DISTRICT') {
        throw new Error(`Expected SUBMITTED_TO_DISTRICT after resubmission, got ${resubRes.batch.status}`);
      }
    });

    // -------------------------------------------------------------
    // Step 4: Test Batch Approval (Endorsement)
    // -------------------------------------------------------------
    await step('14. Create Batch C with mixed candidates and Submit to District', async () => {
      const bRes = await request(
        'POST',
        '/api/tc/batches',
        {
          name: 'Batch to be Approved',
          courseId: course.id,
          startDate: '2026-03-01T00:00:00.000Z',
          endDate: '2026-04-01T00:00:00.000Z',
        },
        { Authorization: `Bearer ${tcUserToken}` }
      );
      batchApprove = bRes.batch || bRes;

      // 1 Eligible, 1 Ineligible
      await prisma.batchCandidate.createMany({
        data: [
          {
            batchId: batchApprove.id,
            candidateName: 'Eligible Certificate Star',
            candidateEmail: `star.${Date.now()}@example.com`,
            candidatePhone: '9876543230',
            attendancePct: 95,
            theoryMarks: 45,
            practicalMarks: 45,
            totalMarks: 90,
            isApproved: true,
            dataValidationStatus: 'VALID',
            finalEligibility: 'ELIGIBLE',
          },
          {
            batchId: batchApprove.id,
            candidateName: 'Ineligible Low Attendance Candidate',
            candidateEmail: `low.att.${Date.now()}@example.com`,
            candidatePhone: '9876543231',
            attendancePct: 45,
            theoryMarks: 25,
            practicalMarks: 20,
            totalMarks: 45,
            isApproved: false,
            dataValidationStatus: 'VALID',
            finalEligibility: 'INELIGIBLE',
            failureReasons: ['Attendance 45% is below course threshold of 75%'],
          },
        ],
      });

      await prisma.batch.update({
        where: { id: batchApprove.id },
        data: {
          totalCandidates: 2,
          passedCandidates: 1,
          ineligibleCandidates: 1,
          invalidCandidates: 0,
        },
      });

      await request(
        'POST',
        `/api/tc/batches/${batchApprove.id}/submit`,
        {},
        { Authorization: `Bearer ${tcUserToken}` }
      );
    });

    await step('15. DO Endorse/Approve batch moves status to UNDER_QUALITY_REVIEW', async () => {
      const approveRes = await request(
        'POST',
        `/api/do/batches/${batchApprove.id}/approve`,
        { remarks: 'Physical verification completed. Training log verified. Endorsed for State Quality Audit.' },
        { Authorization: `Bearer ${doToken}` }
      );

      if (approveRes.batch.status !== 'UNDER_QUALITY_REVIEW') {
        throw new Error(`Expected UNDER_QUALITY_REVIEW, got ${approveRes.batch.status}`);
      }

      // Check DB and candidates preservation
      const dbBatch = await prisma.batch.findUnique({
        where: { id: batchApprove.id },
        include: {
          candidates: true,
          approvalHistory: { orderBy: { createdAt: 'desc' } },
        },
      });

      if (dbBatch.status !== 'UNDER_QUALITY_REVIEW') {
        throw new Error(`DB status mismatch: ${dbBatch.status}`);
      }

      // Both candidates preserved
      if (dbBatch.candidates.length !== 2) {
        throw new Error(`Expected 2 candidates preserved, found ${dbBatch.candidates.length}`);
      }

      // 1 eligible, 1 ineligible
      const eligible = dbBatch.candidates.filter((c) => c.isApproved);
      const ineligible = dbBatch.candidates.filter((c) => !c.isApproved);
      if (eligible.length !== 1 || ineligible.length !== 1) {
        throw new Error(`Candidate classification altered: ${eligible.length} eligible, ${ineligible.length} ineligible`);
      }

      // Audit history
      const latestHistory = dbBatch.approvalHistory[0];
      if (latestHistory.action !== 'DISTRICT_OFFICER_APPROVED') {
        throw new Error(`Approval action mismatch: ${latestHistory.action}`);
      }
      if (!latestHistory.remarks.includes('Physical verification completed')) {
        throw new Error(`Approval remarks mismatch: ${latestHistory.remarks}`);
      }
    });

    await step('16. Verify approved batch is now accessible to Quality Officer', async () => {
      const qoBatches = await request('GET', '/api/qo/batches', null, {
        Authorization: `Bearer ${qoToken}`,
      });
      const batchList = qoBatches.data || qoBatches.batches || [];
      const inQo = batchList.some((b) => b.id === batchApprove.id);
      if (!inQo) {
        throw new Error('Approved batch not found in QO review queue.');
      }
    });

    console.log('\n========================================================================');
    console.log(`  ALL ${passed} DO REVIEW ACTION TESTS PASSED SUCCESSFULLY! `);
    console.log('========================================================================\n');
  } catch (err) {
    console.error('\nTest Suite Execution Failed:', err);
  } finally {
    console.log('Cleaning up test records...');
    try {
      const batchIds = [batchReject?.id, batchReturn?.id, batchApprove?.id].filter(Boolean);
      if (batchIds.length > 0) {
        await prisma.certificate.deleteMany({ where: { batchId: { in: batchIds } } });
        await prisma.batchApprovalHistory.deleteMany({ where: { batchId: { in: batchIds } } });
        await prisma.batchCandidate.deleteMany({ where: { batchId: { in: batchIds } } });
        await prisma.batch.deleteMany({ where: { id: { in: batchIds } } });
      }
      if (tcUser) {
        await prisma.user.delete({ where: { id: tcUser.id } }).catch(() => {});
      }
      if (tcOrg) {
        await prisma.trainingCentre.delete({ where: { id: tcOrg.id } }).catch(() => {});
      }
      console.log('Cleanup completed successfully.');
    } catch (cleanErr) {
      console.error('Error during cleanup:', cleanErr.message);
    }
    await prisma.$disconnect();
  }
}

runDoReviewActionsSuite();
