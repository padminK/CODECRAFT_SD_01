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

async function runMultiTcBranchSuite() {
  console.log('========================================================================');
  console.log('  SKILLPASS MULTIPLE TC LOGINS, BRANCH MANAGEMENT & VALIDATION TEST   ');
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
  let course = null;
  let tc1 = null;
  let tc2 = null;
  let tc1User = null;
  let tc2User = null;
  let tc1Token = '';
  let tc2Token = '';
  let branchA = null;
  let branchB = null;
  let batchA = null;
  let batchB = null;

  try {
    // -------------------------------------------------------------
    // 1. Authenticate Administrative Roles
    // -------------------------------------------------------------
    await step('1. Authenticate State Admin, DO, and QO', async () => {
      const adminRes = await request('POST', '/api/auth/login', {
        email: 'admin@skillpass.gov.in',
        password: 'password123',
      });
      adminToken = adminRes.token;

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

      if (!adminToken || !doToken || !qoToken) throw new Error('Failed admin/officer logins');
    });

    // -------------------------------------------------------------
    // 2. Fetch Course with Approved Active Rules
    // -------------------------------------------------------------
    await step('2. Fetch Course with Active Rules', async () => {
      const courses = await prisma.course.findMany({
        where: { isActive: true },
        include: { rules: { where: { isActive: true }, orderBy: { version: 'desc' }, take: 1 } },
      });
      const valid = courses.find((c) => c.rules && c.rules.length > 0);
      if (!valid) throw new Error('No active course with rules found in DB');
      course = valid;
    });

    // -------------------------------------------------------------
    // 3. Create Multiple Training Centres & Distinct TC Users
    // -------------------------------------------------------------
    const district = await prisma.district.findFirst();
    if (!district) throw new Error('No district found');

    const suffix = Date.now().toString().slice(-6);

    await step('3. Create TC 1 & TC 2 with Distinct Accounts', async () => {
      // Create TC 1 via Admin API
      const tc1Res = await request('POST', '/api/admin/training-centres', {
        code: `TC-N-${suffix}`,
        name: `Apex Skill Academy ${suffix}`,
        districtId: district.id,
        address: '101 Northern Corridor',
        pincode: '110001',
        contactEmail: `contact.tc1.${suffix}@skillpass.edu`,
        contactPhone: '9876540001',
        accreditationNo: `ACC-N-${suffix}`,
      }, { Authorization: `Bearer ${adminToken}` });
      tc1 = tc1Res.trainingCentre || tc1Res;

      // Create TC 2 via Admin API
      const tc2Res = await request('POST', '/api/admin/training-centres', {
        code: `TC-S-${suffix}`,
        name: `Beacon Tech Institute ${suffix}`,
        districtId: district.id,
        address: '202 Southern Boulevard',
        pincode: '560001',
        contactEmail: `contact.tc2.${suffix}@skillpass.edu`,
        contactPhone: '9876540002',
        accreditationNo: `ACC-S-${suffix}`,
      }, { Authorization: `Bearer ${adminToken}` });
      tc2 = tc2Res.trainingCentre || tc2Res;

      // Create TC 1 User
      tc1User = await request('POST', '/api/admin/tc-users', {
        email: `tc1_user_${suffix}@skillpass.edu`,
        password: 'Password@123',
        fullName: `Apex Admin ${suffix}`,
        phone: '98' + Math.floor(10000000 + Math.random() * 90000000),
        trainingCentreId: tc1.id,
        designation: 'Centre Director',
      }, { Authorization: `Bearer ${adminToken}` });

      // Create TC 2 User
      tc2User = await request('POST', '/api/admin/tc-users', {
        email: `tc2_user_${suffix}@skillpass.edu`,
        password: 'Password@123',
        fullName: `Beacon Admin ${suffix}`,
        phone: '98' + Math.floor(10000000 + Math.random() * 90000000),
        trainingCentreId: tc2.id,
        designation: 'Principal',
      }, { Authorization: `Bearer ${adminToken}` });

      if (!tc1.id || !tc2.id || !tc1User.user.id || !tc2User.user.id) {
        throw new Error('TC creation or user binding failed');
      }
    });

    // -------------------------------------------------------------
    // 4. Authenticate TC 1 and TC 2 Independently
    // -------------------------------------------------------------
    await step('4. Authenticate TC 1 and TC 2 Logins', async () => {
      const login1 = await request('POST', '/api/auth/login', {
        email: `tc1_user_${suffix}@skillpass.edu`,
        password: 'Password@123',
      });
      tc1Token = login1.token;
      if (login1.context?.trainingCentre?.id !== tc1.id) {
        throw new Error('TC 1 user resolved to wrong training centre context');
      }

      const login2 = await request('POST', '/api/auth/login', {
        email: `tc2_user_${suffix}@skillpass.edu`,
        password: 'Password@123',
      });
      tc2Token = login2.token;
      if (login2.context?.trainingCentre?.id !== tc2.id) {
        throw new Error('TC 2 user resolved to wrong training centre context');
      }
    });

    // -------------------------------------------------------------
    // 5. Branch Management: TC 1 Creates Branch A, TC 2 Creates Branch B
    // -------------------------------------------------------------
    await step('5. TC 1 creates Branch A; TC 2 creates Branch B', async () => {
      // TC 1 creates Branch A
      branchA = await request('POST', '/api/tc/branches', {
        name: `Branch A Downtown ${suffix}`,
        code: `BR-ALPHA-${suffix}`,
        address: 'Downtown Hub 1, Central Plaza',
        city: 'Northville',
        contactEmail: `branchA_${suffix}@apex.edu`,
        contactPhone: '9876510001',
      }, { Authorization: `Bearer ${tc1Token}` });

      // TC 2 creates Branch B
      branchB = await request('POST', '/api/tc/branches', {
        name: `Branch B Coastal ${suffix}`,
        code: `BR-BETA-${suffix}`,
        address: 'Coastal Bay Tech Park',
        city: 'Southville',
        contactEmail: `branchB_${suffix}@beacon.edu`,
        contactPhone: '9876520002',
      }, { Authorization: `Bearer ${tc2Token}` });

      if (!branchA.id || !branchB.id) throw new Error('Branch creation failed');
    });

    // -------------------------------------------------------------
    // 6. Branch List Isolation Verification
    // -------------------------------------------------------------
    await step('6. Branch List Isolation (TC 1 sees Branch A; TC 2 sees Branch B)', async () => {
      const branchesTc1 = await request('GET', '/api/tc/branches', null, { Authorization: `Bearer ${tc1Token}` });
      const hasBranchA = branchesTc1.some((b) => b.id === branchA.id);
      const hasBranchBInTc1 = branchesTc1.some((b) => b.id === branchB.id);
      if (!hasBranchA || hasBranchBInTc1) {
        throw new Error('TC 1 branch listing leaked Branch B or missed Branch A');
      }

      const branchesTc2 = await request('GET', '/api/tc/branches', null, { Authorization: `Bearer ${tc2Token}` });
      const hasBranchB = branchesTc2.some((b) => b.id === branchB.id);
      const hasBranchAInTc2 = branchesTc2.some((b) => b.id === branchA.id);
      if (!hasBranchB || hasBranchAInTc2) {
        throw new Error('TC 2 branch listing leaked Branch A or missed Branch B');
      }
    });

    // -------------------------------------------------------------
    // 7. Cross-TC Branch Access Guard (HTTP 403)
    // -------------------------------------------------------------
    await step('7. Cross-TC Branch Security Guard (403 on cross-access)', async () => {
      // TC 1 attempts to read Branch B
      try {
        await request('GET', `/api/tc/branches/${branchB.id}`, null, { Authorization: `Bearer ${tc1Token}` });
        throw new Error('Security breach: TC 1 was able to read TC 2 Branch B');
      } catch (err) {
        if (err.status !== 403) throw err;
      }

      // TC 2 attempts to read Branch A
      try {
        await request('GET', `/api/tc/branches/${branchA.id}`, null, { Authorization: `Bearer ${tc2Token}` });
        throw new Error('Security breach: TC 2 was able to read TC 1 Branch A');
      } catch (err) {
        if (err.status !== 403) throw err;
      }

      // TC 1 attempts to update Branch B
      try {
        await request('PUT', `/api/tc/branches/${branchB.id}`, { name: 'Hacked Name' }, { Authorization: `Bearer ${tc1Token}` });
        throw new Error('Security breach: TC 1 was able to update TC 2 Branch B');
      } catch (err) {
        if (err.status !== 403) throw err;
      }
    });

    // -------------------------------------------------------------
    // 8. Batch Creation with Branch Binding & Cross-TC Branch Tampering Guard
    // -------------------------------------------------------------
    await step('8. Create Batches for Branch A and Branch B with ownership checks', async () => {
      // Prevent TC 1 from creating a batch bound to TC 2's Branch B
      try {
        await request('POST', '/api/tc/batches', {
          name: `Tampered Batch ${suffix}`,
          courseId: course.id,
          branchId: branchB.id,
          startDate: '2026-06-01',
          endDate: '2026-08-30',
        }, { Authorization: `Bearer ${tc1Token}` });
        throw new Error('Security breach: TC 1 was permitted to bind batch to TC 2 Branch B');
      } catch (err) {
        if (err.status !== 403) throw err;
      }

      // TC 1 creates Batch A for Branch A
      batchA = await request('POST', '/api/tc/batches', {
        name: `Batch A Alpha ${suffix}`,
        courseId: course.id,
        branchId: branchA.id,
        startDate: '2026-06-01',
        endDate: '2026-08-30',
      }, { Authorization: `Bearer ${tc1Token}` });

      // TC 2 creates Batch B for Branch B
      batchB = await request('POST', '/api/tc/batches', {
        name: `Batch B Beta ${suffix}`,
        courseId: course.id,
        branchId: branchB.id,
        startDate: '2026-06-01',
        endDate: '2026-08-30',
      }, { Authorization: `Bearer ${tc2Token}` });

      if (!batchA.id || !batchB.id) throw new Error('Batch creation failed');
      if (batchA.branchId !== branchA.id || batchB.branchId !== branchB.id) {
        throw new Error('Batch branchId mismatch');
      }
    });

    // -------------------------------------------------------------
    // 9. Cross-TC Batch Access Guard (HTTP 403)
    // -------------------------------------------------------------
    await step('9. Cross-TC Batch Security Guard (403 on cross-access)', async () => {
      // TC 1 attempts to read Batch B
      try {
        await request('GET', `/api/tc/batches/${batchB.id}`, null, { Authorization: `Bearer ${tc1Token}` });
        throw new Error('Security breach: TC 1 accessed Batch B');
      } catch (err) {
        if (err.status !== 403) throw err;
      }

      // TC 2 attempts to read Batch A
      try {
        await request('GET', `/api/tc/batches/${batchA.id}`, null, { Authorization: `Bearer ${tc2Token}` });
        throw new Error('Security breach: TC 2 accessed Batch A');
      } catch (err) {
        if (err.status !== 403) throw err;
      }
    });

    // -------------------------------------------------------------
    // 10. Scenario: Branch A Uploads 30 Candidates (25 Eligible, 5 Ineligible)
    // -------------------------------------------------------------
    await step('10. Branch A uploads 30 candidates (25 eligible, 5 ineligible)', async () => {
      const candidatesA = [];
      // 25 eligible: attendance 85%, theory 50, practical 45, total 95
      for (let i = 1; i <= 25; i++) {
        candidatesA.push({
          rowNumber: i,
          candidateCode: `CAND-A-${suffix}-${i}`,
          candidateName: `Alpha Candidate ${i}`,
          candidateEmail: `alpha.cand.${suffix}.${i}@skillpass.edu`,
          candidatePhone: `98111${String(i).padStart(5, '0')}`,
          dob: '2000-01-15',
          attendancePct: 85,
          theoryMarks: 50,
          practicalMarks: 45,
          totalMarks: 95,
          trainingCompletionStatus: 'COMPLETED',
        });
      }
      // 5 ineligible: attendance 60% (< 75% min requirement)
      for (let i = 26; i <= 30; i++) {
        candidatesA.push({
          rowNumber: i,
          candidateCode: `CAND-A-${suffix}-${i}`,
          candidateName: `Alpha Ineligible ${i}`,
          candidateEmail: `alpha.cand.${suffix}.${i}@skillpass.edu`,
          candidatePhone: `98111${String(i).padStart(5, '0')}`,
          dob: '2000-01-15',
          attendancePct: 60,
          theoryMarks: 50,
          practicalMarks: 45,
          totalMarks: 95,
          trainingCompletionStatus: 'COMPLETED',
        });
      }

      const res = await request('POST', `/api/tc/batches/${batchA.id}/candidates`, {
        candidates: candidatesA,
      }, { Authorization: `Bearer ${tc1Token}` });

      if (res.totalCandidates !== 30 || res.eligibleCandidates !== 25 || res.ineligibleCandidates !== 5 || res.invalidCandidates !== 0) {
        throw new Error(`Unexpected Branch A breakdown: ${JSON.stringify(res)}`);
      }

      // Verify candidates in database have branchId set
      const dbCandidatesA = await prisma.batchCandidate.findMany({
        where: { batchId: batchA.id },
      });
      if (dbCandidatesA.length !== 30) throw new Error(`DB candidate count mismatch: ${dbCandidatesA.length}`);
      const missingBranchA = dbCandidatesA.filter((c) => c.branchId !== branchA.id);
      if (missingBranchA.length > 0) throw new Error(`${missingBranchA.length} candidates missing branchId in DB`);
    });

    // -------------------------------------------------------------
    // 11. Scenario: Branch B Uploads 70 Candidates (60 Eligible, 8 Ineligible, 2 Invalid)
    // -------------------------------------------------------------
    let invalidCandidateRowNumbers = [];
    await step('11. Branch B uploads 70 candidates (60 eligible, 8 ineligible, 2 invalid)', async () => {
      const candidatesB = [];
      // 60 eligible: attendance 90%, theory 48, practical 46, total 94
      for (let i = 1; i <= 60; i++) {
        candidatesB.push({
          rowNumber: i,
          candidateCode: `CAND-B-${suffix}-${i}`,
          candidateName: `Beta Candidate ${i}`,
          candidateEmail: `beta.cand.${suffix}.${i}@skillpass.edu`,
          candidatePhone: `98222${String(i).padStart(5, '0')}`,
          dob: '2001-02-20',
          attendancePct: 90,
          theoryMarks: 48,
          practicalMarks: 46,
          totalMarks: 94,
          trainingCompletionStatus: 'COMPLETED',
        });
      }
      // 8 ineligible: attendance 50% (< 75% min requirement)
      for (let i = 61; i <= 68; i++) {
        candidatesB.push({
          rowNumber: i,
          candidateCode: `CAND-B-${suffix}-${i}`,
          candidateName: `Beta Ineligible ${i}`,
          candidateEmail: `beta.cand.${suffix}.${i}@skillpass.edu`,
          candidatePhone: `98222${String(i).padStart(5, '0')}`,
          dob: '2001-02-20',
          attendancePct: 50,
          theoryMarks: 48,
          practicalMarks: 46,
          totalMarks: 94,
          trainingCompletionStatus: 'COMPLETED',
        });
      }
      // 2 invalid: row 69 invalid email; row 70 attendance 150 (> 100)
      invalidCandidateRowNumbers = [69, 70];
      candidatesB.push({
        rowNumber: 69,
        candidateCode: `CAND-B-${suffix}-69`,
        candidateName: `Beta Invalid Email 69`,
        candidateEmail: `invalid-email-format`,
        candidatePhone: `9822200069`,
        dob: '2001-02-20',
        attendancePct: 90,
        theoryMarks: 48,
        practicalMarks: 46,
        totalMarks: 94,
        trainingCompletionStatus: 'COMPLETED',
      });
      candidatesB.push({
        rowNumber: 70,
        candidateCode: `CAND-B-${suffix}-70`,
        candidateName: `Beta Invalid Att 70`,
        candidateEmail: `beta.cand.${suffix}.70@skillpass.edu`,
        candidatePhone: `9822200070`,
        dob: '2001-02-20',
        attendancePct: 150, // Invalid range (> 100)
        theoryMarks: 48,
        practicalMarks: 46,
        totalMarks: 94,
        trainingCompletionStatus: 'COMPLETED',
      });

      const res = await request('POST', `/api/tc/batches/${batchB.id}/candidates`, {
        candidates: candidatesB,
      }, { Authorization: `Bearer ${tc2Token}` });

      if (res.totalCandidates !== 70 || res.eligibleCandidates !== 60 || res.ineligibleCandidates !== 8 || res.invalidCandidates !== 2) {
        throw new Error(`Unexpected Branch B breakdown: ${JSON.stringify(res)}`);
      }

      // Verify candidates in DB have branchId set to branchB.id
      const dbCandidatesB = await prisma.batchCandidate.findMany({
        where: { batchId: batchB.id },
      });
      if (dbCandidatesB.length !== 70) throw new Error(`DB candidate count mismatch: ${dbCandidatesB.length}`);
      const missingBranchB = dbCandidatesB.filter((c) => c.branchId !== branchB.id);
      if (missingBranchB.length > 0) throw new Error(`${missingBranchB.length} candidates missing branchId in DB`);
    });

    // -------------------------------------------------------------
    // 12. Security: Cross-TC Candidate Modification Guard
    // -------------------------------------------------------------
    await step('12. Cross-TC Candidate Security Guard (TC 1 cannot modify TC 2 candidates)', async () => {
      const dbCandB = await prisma.batchCandidate.findFirst({ where: { batchId: batchB.id } });
      try {
        await request('PUT', `/api/tc/batches/${batchB.id}/candidates/${dbCandB.id}`, {
          candidateName: 'Hacked Candidate',
        }, { Authorization: `Bearer ${tc1Token}` });
        throw new Error('Security breach: TC 1 was able to modify candidate in Batch B');
      } catch (err) {
        if (err.status !== 403) throw err;
      }
    });

    // -------------------------------------------------------------
    // 13. TC 2 Corrects Invalid Records in Branch B & Revalidates
    // -------------------------------------------------------------
    await step('13. TC 2 corrects invalid records and revalidates Branch B (0 invalid)', async () => {
      // Find the invalid candidates in batchB
      const invalidCands = await prisma.batchCandidate.findMany({
        where: { batchId: batchB.id, finalEligibility: 'INVALID' },
      });
      if (invalidCands.length !== 2) throw new Error(`Expected 2 invalid candidates, found ${invalidCands.length}`);

      // Fix candidate 1 (invalid email)
      const cand1 = invalidCands.find((c) => c.rowNumber === 69);
      await request('PUT', `/api/tc/batches/${batchB.id}/candidates/${cand1.id}`, {
        candidateName: cand1.candidateName,
        candidateEmail: `beta.cand.${suffix}.69.fixed@skillpass.edu`,
        candidatePhone: cand1.candidatePhone,
        attendancePct: 90,
        theoryMarks: 48,
        practicalMarks: 46,
      }, { Authorization: `Bearer ${tc2Token}` });

      // Fix candidate 2 (attendance 150 -> 88)
      const cand2 = invalidCands.find((c) => c.rowNumber === 70);
      await request('PUT', `/api/tc/batches/${batchB.id}/candidates/${cand2.id}`, {
        candidateName: cand2.candidateName,
        candidateEmail: cand2.candidateEmail,
        candidatePhone: cand2.candidatePhone,
        attendancePct: 88,
        theoryMarks: 48,
        practicalMarks: 46,
      }, { Authorization: `Bearer ${tc2Token}` });

      // Trigger full revalidation
      const reval = await request('POST', `/api/tc/batches/${batchB.id}/validate`, null, { Authorization: `Bearer ${tc2Token}` });

      if (reval.invalidCandidates !== 0) {
        throw new Error(`Revalidation expected 0 invalid candidates, got ${reval.invalidCandidates}`);
      }
      if (reval.eligibleCandidates !== 62) {
        throw new Error(`Revalidation expected 62 eligible candidates, got ${reval.eligibleCandidates}`);
      }
      if (reval.ineligibleCandidates !== 8) {
        throw new Error(`Revalidation expected 8 ineligible candidates, got ${reval.ineligibleCandidates}`);
      }
    });

    // -------------------------------------------------------------
    // 14. Batch Aggregation Verification (Section 6)
    // -------------------------------------------------------------
    await step('14. Database Aggregation Rules Verification (Separate 30 & 70 Retained)', async () => {
      // Batch A (30 candidates) aggregation status
      const aggA = await request('GET', `/api/tc/batches/${batchA.id}/aggregation-status`, null, { Authorization: `Bearer ${tc1Token}` });
      if (aggA.aggregationConfigured !== false || aggA.aggregationLevel !== 'BATCH') {
        throw new Error(`Batch A unexpected aggregation rule: ${JSON.stringify(aggA)}`);
      }
      if (aggA.batch.candidateCount !== 30) {
        throw new Error(`Batch A candidate count should remain 30, got ${aggA.batch.candidateCount}`);
      }

      // Batch B (70 candidates) aggregation status
      const aggB = await request('GET', `/api/tc/batches/${batchB.id}/aggregation-status`, null, { Authorization: `Bearer ${tc2Token}` });
      if (aggB.aggregationConfigured !== false || aggB.aggregationLevel !== 'BATCH') {
        throw new Error(`Batch B unexpected aggregation rule: ${JSON.stringify(aggB)}`);
      }
      if (aggB.batch.candidateCount !== 70) {
        throw new Error(`Batch B candidate count should remain 70, got ${aggB.batch.candidateCount}`);
      }
      // Verification: Neither batch was auto-merged or coerced into a fictional 100-batch
    });

    // -------------------------------------------------------------
    // 15. Submit Both Batches (Mixed Eligibility Permitted)
    // -------------------------------------------------------------
    await step('15. Submit Batch A and Batch B with mixed eligibility', async () => {
      // Cross-submission guard: TC 1 cannot submit Batch B
      try {
        await request('POST', `/api/tc/batches/${batchB.id}/submit`, { remarks: 'Malicious submit' }, { Authorization: `Bearer ${tc1Token}` });
        throw new Error('Security breach: TC 1 submitted Batch B');
      } catch (err) {
        if (err.status !== 403) throw err;
      }

      // TC 1 submits Batch A (25 eligible, 5 ineligible)
      const subA = await request('POST', `/api/tc/batches/${batchA.id}/submit`, { remarks: 'Batch A ready' }, { Authorization: `Bearer ${tc1Token}` });
      if (subA.batch.status !== 'SUBMITTED_TO_DISTRICT') {
        throw new Error(`Batch A unexpected status after submit: ${subA.batch.status}`);
      }

      // TC 2 submits Batch B (62 eligible, 8 ineligible)
      const subB = await request('POST', `/api/tc/batches/${batchB.id}/submit`, { remarks: 'Batch B ready' }, { Authorization: `Bearer ${tc2Token}` });
      if (subB.batch.status !== 'SUBMITTED_TO_DISTRICT') {
        throw new Error(`Batch B unexpected status after submit: ${subB.batch.status}`);
      }
    });

    // -------------------------------------------------------------
    // 16. District Officer Review & Approval (Retaining Branch Metadata)
    // -------------------------------------------------------------
    await step('16. DO Review & Approval retaining Branch Metadata', async () => {
      const doRes = await request('GET', '/api/do/batches', null, { Authorization: `Bearer ${doToken}` });
      const doBatches = doRes.data || doRes;
      const foundA = doBatches.find((b) => b.id === batchA.id);
      const foundB = doBatches.find((b) => b.id === batchB.id);

      if (!foundA || !foundB) throw new Error('Submitted batches not visible to District Officer');
      if (foundA.branch?.code !== `BR-ALPHA-${suffix}` || foundB.branch?.code !== `BR-BETA-${suffix}`) {
        throw new Error('Branch metadata missing in DO batch listing');
      }

      // DO approves Batch A
      await request('POST', `/api/do/batches/${batchA.id}/approve`, {
        decision: 'APPROVED',
        remarks: 'Branch A verified and approved by DO',
      }, { Authorization: `Bearer ${doToken}` });

      // DO approves Batch B
      await request('POST', `/api/do/batches/${batchB.id}/approve`, {
        decision: 'APPROVED',
        remarks: 'Branch B verified and approved by DO',
      }, { Authorization: `Bearer ${doToken}` });
    });

    // -------------------------------------------------------------
    // 17. Quality Officer Review & Final Certificate Issuance
    // -------------------------------------------------------------
    await step('17. QO Approval & Certificates issued ONLY to eligible candidates', async () => {
      const qoRes = await request('GET', '/api/qo/batches', null, { Authorization: `Bearer ${qoToken}` });
      const qoBatches = qoRes.data || qoRes;
      const foundA = qoBatches.find((b) => b.id === batchA.id);
      const foundB = qoBatches.find((b) => b.id === batchB.id);

      if (!foundA || !foundB) throw new Error('DO-approved batches not visible to Quality Officer');
      if (foundA.branch?.name !== `Branch A Downtown ${suffix}`) {
        throw new Error('Branch A metadata missing in QO listing');
      }

      // QO approves Batch A
      await request('POST', `/api/qo/batches/${batchA.id}/approve`, {
        decision: 'APPROVED',
        remarks: 'Batch A Quality Approved',
      }, { Authorization: `Bearer ${qoToken}` });

      // QO approves Batch B
      await request('POST', `/api/qo/batches/${batchB.id}/approve`, {
        decision: 'APPROVED',
        remarks: 'Batch B Quality Approved',
      }, { Authorization: `Bearer ${qoToken}` });

      // Verify certificate issuance: strictly for eligible candidates!
      const certsA = await prisma.certificate.findMany({
        where: { batchId: batchA.id },
      });
      if (certsA.length !== 25) {
        throw new Error(`Batch A expected 25 certificates (only eligible), got ${certsA.length}`);
      }

      const certsB = await prisma.certificate.findMany({
        where: { batchId: batchB.id },
      });
      if (certsB.length !== 62) {
        throw new Error(`Batch B expected 62 certificates (only eligible), got ${certsB.length}`);
      }
    });

    // -------------------------------------------------------------
    // 18. TC Dashboards with Branch Breakdown
    // -------------------------------------------------------------
    await step('18. TC Dashboards verify branch-wise and TC-wise metrics', async () => {
      // TC 1 Dashboard
      const dash1 = await request('GET', '/api/tc/dashboard', null, { Authorization: `Bearer ${tc1Token}` });
      if (dash1.stats.totalBranches !== 1) {
        throw new Error(`TC 1 expected totalBranches 1, got ${dash1.stats.totalBranches}`);
      }
      const branchesListA = dash1.branches || dash1.branchBreakdown || [];
      const branchSummaryA = branchesListA.find((b) => b.id === branchA.id || b.branchId === branchA.id);
      if (!branchSummaryA || branchSummaryA.totalCandidates !== 30 || branchSummaryA.eligibleCandidates !== 25) {
        throw new Error(`TC 1 branch breakdown mismatch: ${JSON.stringify(branchesListA)}`);
      }

      // TC 1 Branch-filtered query
      const dash1Filtered = await request('GET', `/api/tc/dashboard?branchId=${branchA.id}`, null, { Authorization: `Bearer ${tc1Token}` });
      if (dash1Filtered.stats.totalCandidates !== 30 || dash1Filtered.stats.eligibleCandidates !== 25) {
        throw new Error(`TC 1 filtered dashboard mismatch: ${JSON.stringify(dash1Filtered.stats)}`);
      }

      // TC 2 Dashboard
      const dash2 = await request('GET', '/api/tc/dashboard', null, { Authorization: `Bearer ${tc2Token}` });
      if (dash2.stats.totalBranches !== 1) {
        throw new Error(`TC 2 expected totalBranches 1, got ${dash2.stats.totalBranches}`);
      }
      const branchesListB = dash2.branches || dash2.branchBreakdown || [];
      const branchSummaryB = branchesListB.find((b) => b.id === branchB.id || b.branchId === branchB.id);
      if (!branchSummaryB || branchSummaryB.totalCandidates !== 70 || branchSummaryB.eligibleCandidates !== 62) {
        throw new Error(`TC 2 branch breakdown mismatch: ${JSON.stringify(branchesListB)}`);
      }
    });

  } finally {
    // -------------------------------------------------------------
    // Clean up test data
    // -------------------------------------------------------------
    console.log('\nCleaning up test artifacts...');
    try {
      if (batchA) {
        await prisma.certificate.deleteMany({ where: { batchId: batchA.id } }).catch(() => {});
        await prisma.candidateValidationHistory.deleteMany({ where: { batchId: batchA.id } }).catch(() => {});
        await prisma.batchValidationError.deleteMany({ where: { batchId: batchA.id } }).catch(() => {});
        await prisma.batchCandidate.deleteMany({ where: { batchId: batchA.id } }).catch(() => {});
        await prisma.batchApprovalHistory.deleteMany({ where: { batchId: batchA.id } }).catch(() => {});
        await prisma.batchUpload.deleteMany({ where: { batchId: batchA.id } }).catch(() => {});
        await prisma.batch.delete({ where: { id: batchA.id } }).catch(() => {});
      }
      if (batchB) {
        await prisma.certificate.deleteMany({ where: { batchId: batchB.id } }).catch(() => {});
        await prisma.candidateValidationHistory.deleteMany({ where: { batchId: batchB.id } }).catch(() => {});
        await prisma.batchValidationError.deleteMany({ where: { batchId: batchB.id } }).catch(() => {});
        await prisma.batchCandidate.deleteMany({ where: { batchId: batchB.id } }).catch(() => {});
        await prisma.batchApprovalHistory.deleteMany({ where: { batchId: batchB.id } }).catch(() => {});
        await prisma.batchUpload.deleteMany({ where: { batchId: batchB.id } }).catch(() => {});
        await prisma.batch.delete({ where: { id: batchB.id } }).catch(() => {});
      }
      if (branchA) await prisma.trainingCentreBranch.delete({ where: { id: branchA.id } }).catch(() => {});
      if (branchB) await prisma.trainingCentreBranch.delete({ where: { id: branchB.id } }).catch(() => {});
      if (tc1User) {
        await prisma.trainingCentreUser.deleteMany({ where: { userId: tc1User.user.id } });
        await prisma.user.delete({ where: { id: tc1User.user.id } }).catch(() => {});
      }
      if (tc2User) {
        await prisma.trainingCentreUser.deleteMany({ where: { userId: tc2User.user.id } });
        await prisma.user.delete({ where: { id: tc2User.user.id } }).catch(() => {});
      }
      if (tc1) await prisma.trainingCentre.delete({ where: { id: tc1.id } }).catch(() => {});
      if (tc2) await prisma.trainingCentre.delete({ where: { id: tc2.id } }).catch(() => {});
      console.log('Test artifacts cleaned up successfully.');
    } catch (cleanupErr) {
      console.error('Cleanup error:', cleanupErr.message);
    }
  }

  console.log('\n========================================================================');
  console.log(`TEST RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('========================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runMultiTcBranchSuite().catch((err) => {
  console.error('Fatal error during test run:', err);
  process.exit(1);
});
