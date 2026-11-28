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

async function runDatabaseRulesIntegrityTests() {
  console.log('========================================================================');
  console.log('   SKILLPASS DATABASE-DRIVEN RULES & CONFIGURATION INTEGRITY TESTS     ');
  console.log('========================================================================\n');

  let passed = 0;
  let failed = 0;

  async function check(name, fn) {
    try {
      process.stdout.write(`Testing: ${name}... `);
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

  async function cleanupTestEntities() {
    try {
      const courses = await prisma.course.findMany({
        where: { code: { startsWith: 'CRS-' } },
        select: { id: true },
      });
      const courseIds = courses.map((c) => c.id);
      if (courseIds.length > 0) {
        const batches = await prisma.batch.findMany({
          where: { courseId: { in: courseIds } },
          select: { id: true },
        });
        const batchIds = batches.map((b) => b.id);
        if (batchIds.length > 0) {
          await prisma.batchCandidateHistory.deleteMany({ where: { batchId: { in: batchIds } } });
          await prisma.candidate.deleteMany({ where: { batchId: { in: batchIds } } });
          await prisma.batchApprovalHistory.deleteMany({ where: { batchId: { in: batchIds } } });
          await prisma.batch.deleteMany({ where: { id: { in: batchIds } } });
        }
        await prisma.courseRule.deleteMany({ where: { courseId: { in: courseIds } } });
        await prisma.course.deleteMany({ where: { id: { in: courseIds } } });
      }

      const tc2s = await prisma.trainingCentre.findMany({
        where: { code: { startsWith: 'TC-TEST-' } },
        select: { id: true },
      });
      if (tc2s.length > 0) {
        const tcIds = tc2s.map((t) => t.id);
        const batches = await prisma.batch.findMany({
          where: { trainingCentreId: { in: tcIds } },
          select: { id: true },
        });
        const batchIds = batches.map((b) => b.id);
        if (batchIds.length > 0) {
          await prisma.batchCandidateHistory.deleteMany({ where: { batchId: { in: batchIds } } });
          await prisma.candidate.deleteMany({ where: { batchId: { in: batchIds } } });
          await prisma.batchApprovalHistory.deleteMany({ where: { batchId: { in: batchIds } } });
          await prisma.batch.deleteMany({ where: { id: { in: batchIds } } });
        }
        await prisma.trainingCentreUser.deleteMany({ where: { trainingCentreId: { in: tcIds } } });
        await prisma.trainingCentre.deleteMany({ where: { id: { in: tcIds } } });
      }
      await prisma.user.deleteMany({ where: { email: { startsWith: 'tc2.test.' } } });
    } catch (e) {
      // ignore
    }
  }

  try {
    await cleanupTestEntities();

    let tcToken = '';
    let tcId = '';
    let adminToken = '';

    await check('1. Authenticate TC and State Admin', async () => {
      const tcRes = await request('POST', '/api/auth/login', {
        email: 'tcadmin@skillpass.edu',
        password: 'password123',
      });
      tcToken = tcRes.token;
      tcId = tcRes.context?.trainingCentre?.id;

      const adminRes = await request('POST', '/api/auth/login', {
        email: 'admin@skillpass.gov.in',
        password: 'password123',
      });
      adminToken = adminRes.token;

      if (!tcToken || !adminToken) throw new Error('Failed to authenticate');
    });

    const timestamp = Date.now();

    // 2. Test: Course with NO active rules
    let courseNoRules = null;
    let batchNoRulesId = '';
    await check('2. Course with NO rules strictly denies eligibility / blocks upload', async () => {
      // Create course without rules in database
      courseNoRules = await prisma.course.create({
        data: {
          code: `CRS-NORULES-${timestamp}`,
          title: `Course With No Rules ${timestamp}`,
          durationHours: 60,
          minPassingMarks: 50.0,
          minAttendancePct: 80.0,
          hasPractical: false,
        },
      });

      // Create batch
      const batchRes = await request(
        'POST',
        '/api/tc/batches',
        {
          name: `Batch No Rules ${timestamp}`,
          courseId: courseNoRules.id,
          startDate: '2026-07-01',
          endDate: '2026-10-01',
        },
        { Authorization: `Bearer ${tcToken}` }
      );
      batchNoRulesId = batchRes.id;

      // Ingest candidate: should fail with configuration error!
      let blocked = false;
      try {
        await request(
          'POST',
          `/api/tc/batches/${batchNoRulesId}/candidates`,
          {
            candidates: [
              {
                candidateName: 'Test Student',
                candidateEmail: `norules.${timestamp}@test.edu`,
                candidatePhone: '9876543210',
                attendance: 90,
                theoryMarks: 90,
                totalMarks: 90,
              },
            ],
          },
          { Authorization: `Bearer ${tcToken}` }
        );
      } catch (err) {
        if (err.status === 400 && err.message.includes('Configuration Error')) {
          blocked = true;
        } else {
          throw err;
        }
      }

      if (!blocked) {
        throw new Error('Course without rules unexpectedly allowed candidate evaluation!');
      }
    });

    // 3. Test: Course with INACTIVE rules
    let courseInactiveRules = null;
    let batchInactiveId = '';
    await check('3. Course with INACTIVE rules strictly denies eligibility / blocks upload', async () => {
      courseInactiveRules = await prisma.course.create({
        data: {
          code: `CRS-INACTIVE-${timestamp}`,
          title: `Course With Inactive Rules ${timestamp}`,
          durationHours: 80,
          minPassingMarks: 50.0,
          minAttendancePct: 80.0,
          hasPractical: false,
          rules: {
            create: {
              version: 1,
              minAttendancePct: 80.0,
              minPassingMarks: 50.0,
              maxMarks: 100.0,
              isActive: false, // Inactive rule!
              effectiveFrom: new Date(),
            },
          },
        },
      });

      const batchRes = await request(
        'POST',
        '/api/tc/batches',
        {
          name: `Batch Inactive Rule ${timestamp}`,
          courseId: courseInactiveRules.id,
          startDate: '2026-07-01',
          endDate: '2026-10-01',
        },
        { Authorization: `Bearer ${tcToken}` }
      );
      batchInactiveId = batchRes.id;

      let blocked = false;
      try {
        await request(
          'POST',
          `/api/tc/batches/${batchInactiveId}/candidates`,
          {
            candidates: [
              {
                candidateName: 'Test Student Inactive',
                candidateEmail: `inactive.${timestamp}@test.edu`,
                candidatePhone: '9876543211',
                attendance: 95,
                theoryMarks: 90,
                totalMarks: 90,
              },
            ],
          },
          { Authorization: `Bearer ${tcToken}` }
        );
      } catch (err) {
        if (err.status === 400 && err.message.includes('Configuration Error')) {
          blocked = true;
        } else {
          throw err;
        }
      }

      if (!blocked) {
        throw new Error('Course with inactive rule unexpectedly allowed candidate evaluation!');
      }
    });

    // 4. Test: Course with INCOMPLETE rules (practical enabled, but practical min marks missing)
    let courseIncomplete = null;
    let batchIncompleteId = '';
    await check('4. Course with INCOMPLETE rules strictly denies eligibility / blocks upload', async () => {
      courseIncomplete = await prisma.course.create({
        data: {
          code: `CRS-INCOMPLETE-${timestamp}`,
          title: `Course Incomplete ${timestamp}`,
          durationHours: 100,
          minPassingMarks: 50.0,
          minAttendancePct: 80.0,
          hasPractical: true, // Practical is enabled!
          rules: {
            create: {
              version: 1,
              minAttendancePct: 80.0,
              minPassingMarks: 50.0,
              maxMarks: 100.0,
              minPracticalMarks: null, // But practical marks NOT configured!
              maxPracticalMarks: null,
              isActive: true,
              effectiveFrom: new Date(),
            },
          },
        },
      });

      const batchRes = await request(
        'POST',
        '/api/tc/batches',
        {
          name: `Batch Incomplete Rule ${timestamp}`,
          courseId: courseIncomplete.id,
          startDate: '2026-07-01',
          endDate: '2026-10-01',
        },
        { Authorization: `Bearer ${tcToken}` }
      );
      batchIncompleteId = batchRes.id;

      let blocked = false;
      try {
        await request(
          'POST',
          `/api/tc/batches/${batchIncompleteId}/candidates`,
          {
            candidates: [
              {
                candidateName: 'Test Student Incomplete',
                candidateEmail: `incomplete.${timestamp}@test.edu`,
                candidatePhone: '9876543212',
                attendance: 95,
                theoryMarks: 45,
                practicalMarks: 45,
                totalMarks: 90,
              },
            ],
          },
          { Authorization: `Bearer ${tcToken}` }
        );
      } catch (err) {
        if (err.status === 400 && err.message.includes('practical minimum marks threshold is not configured')) {
          blocked = true;
        } else {
          throw err;
        }
      }

      if (!blocked) {
        throw new Error('Course with incomplete practical rule unexpectedly allowed candidate evaluation!');
      }
    });

    // 5. Test: Course WITHOUT practical assessment (Theory Only)
    let courseTheoryOnly = null;
    let batchTheoryOnlyId = '';
    await check('5. Course WITHOUT practical assessment evaluates candidates without practical exam requirement', async () => {
      courseTheoryOnly = await prisma.course.create({
        data: {
          code: `CRS-THEORY-ONLY-${timestamp}`,
          title: `Theory Only Course ${timestamp}`,
          durationHours: 100,
          minPassingMarks: 60.0, // Custom database rule (60%)
          minAttendancePct: 85.0, // Custom database rule (85%)
          hasPractical: false, // NO practical required!
          rules: {
            create: {
              version: 1,
              minAttendancePct: 85.0,
              minPassingMarks: 60.0,
              maxMarks: 100.0,
              minTheoryMarks: 60.0,
              maxTheoryMarks: 100.0,
              minPracticalMarks: null,
              maxPracticalMarks: null,
              isActive: true,
              effectiveFrom: new Date(),
            },
          },
        },
      });

      const batchRes = await request(
        'POST',
        '/api/tc/batches',
        {
          name: `Batch Theory Only ${timestamp}`,
          courseId: courseTheoryOnly.id,
          startDate: '2026-07-01',
          endDate: '2026-10-01',
        },
        { Authorization: `Bearer ${tcToken}` }
      );
      batchTheoryOnlyId = batchRes.id;

      // Candidate provides NO practical marks:
      const candRes = await request(
        'POST',
        `/api/tc/batches/${batchTheoryOnlyId}/candidates`,
        {
          candidates: [
            {
              candidateName: 'Theory Only Passed',
              candidateEmail: `theory.passed.${timestamp}@test.edu`,
              candidatePhone: '9876543220',
              trainingCompleted: true,
              trainingCompletionStatus: 'COMPLETED',
              attendance: 88, // >= 85% DB rule
              theoryMarks: 65, // >= 60 DB rule
              totalMarks: 65, // >= 60 DB rule
            },
            {
              candidateName: 'Theory Only Failed Marks',
              candidateEmail: `theory.failed.${timestamp}@test.edu`,
              candidatePhone: '9876543221',
              trainingCompleted: true,
              trainingCompletionStatus: 'COMPLETED',
              attendance: 90,
              theoryMarks: 50, // < 60 DB rule -> INELIGIBLE!
              totalMarks: 50,
            },
          ],
        },
        { Authorization: `Bearer ${tcToken}` }
      );

      if (candRes.eligibleCandidates !== 1) {
        throw new Error(`Expected exactly 1 eligible candidate, got ${candRes.eligibleCandidates}`);
      }
      if (candRes.ineligibleCandidates !== 1) {
        throw new Error(`Expected exactly 1 ineligible candidate, got ${candRes.ineligibleCandidates}`);
      }
    });

    // 6. Test: Empty batch submission rejected
    let emptyBatchId = '';
    await check('6. Empty batch submission is rejected with HTTP 400', async () => {
      const course = await prisma.course.findFirst({ where: { isActive: true, rules: { some: { isActive: true } } } });
      const batchRes = await request(
        'POST',
        '/api/tc/batches',
        {
          name: `Empty Batch Test ${timestamp}`,
          courseId: course.id,
          startDate: '2026-07-01',
          endDate: '2026-10-01',
        },
        { Authorization: `Bearer ${tcToken}` }
      );
      emptyBatchId = batchRes.id;

      let blocked = false;
      try {
        await request(
          'POST',
          `/api/tc/batches/${emptyBatchId}/submit`,
          {},
          { Authorization: `Bearer ${tcToken}` }
        );
      } catch (err) {
        if (err.status === 400 && err.message.includes('zero candidates')) {
          blocked = true;
        } else {
          throw err;
        }
      }

      if (!blocked) {
        throw new Error('Empty batch submission was not blocked!');
      }
    });

    // 7. Test: Cross Training Centre Ownership Guard
    await check('7. Training Centre A cannot access or upload to Training Centre B batches (HTTP 403)', async () => {
      // Create a second TC in database
      const district = await prisma.district.findFirst();
      const tc2 = await prisma.trainingCentre.create({
        data: {
          code: `TC-SEC-${timestamp}`,
          name: `Second Training Centre ${timestamp}`,
          districtId: district.id,
          address: 'Second TC Address',
          pincode: '834001',
          contactEmail: `tc2.${timestamp}@test.edu`,
          contactPhone: '9876543290',
          accreditationNo: `ACC-TC2-${timestamp}`,
        },
      });

      const course = await prisma.course.findFirst({ where: { isActive: true, rules: { some: { isActive: true } } } });
      const batchTc2 = await prisma.batch.create({
        data: {
          name: `Batch TC2 ${timestamp}`,
          batchNumber: `TC2-CRS-${timestamp}`,
          courseId: course.id,
          trainingCentreId: tc2.id, // Owned by TC 2!
          startDate: new Date('2026-07-01'),
          endDate: new Date('2026-10-01'),
          status: 'DRAFT',
        },
      });

      // TC 1 tries to access TC 2's batch
      let accessBlocked = false;
      try {
        await request('GET', `/api/tc/batches/${batchTc2.id}`, null, {
          Authorization: `Bearer ${tcToken}`,
        });
      } catch (err) {
        if (err.status === 403) accessBlocked = true;
      }

      if (!accessBlocked) {
        throw new Error('TC 1 was unexpectedly allowed to view TC 2 batch!');
      }

      // TC 1 tries to upload to TC 2's batch
      let uploadBlocked = false;
      try {
        await request(
          'POST',
          `/api/tc/batches/${batchTc2.id}/candidates`,
          { candidates: [{ candidateName: 'Hacker', candidateEmail: 'hacker@test.edu', candidatePhone: '9876543210' }] },
          { Authorization: `Bearer ${tcToken}` }
        );
      } catch (err) {
        if (err.status === 403) uploadBlocked = true;
      }

      if (!uploadBlocked) {
        throw new Error('TC 1 was unexpectedly allowed to upload to TC 2 batch!');
      }
    });

    console.log('\n========================================================================');
    console.log(`  ALL ${passed} DATABASE-DRIVEN INTEGRITY TESTS PASSED!               `);
    console.log('========================================================================\n');
  } catch (error) {
    console.error('\nDatabase rules integrity tests failed:', error);
    process.exitCode = 1;
  } finally {
    await cleanupTestEntities();
    await prisma.$disconnect();
  }
}

runDatabaseRulesIntegrityTests();
