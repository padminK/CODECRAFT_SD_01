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

async function runCandidateValidationTestSuite() {
  console.log('================================================================');
  console.log('   SKILLPASS CANDIDATE VALIDATION & ELIGIBILITY TEST SUITE      ');
  console.log('================================================================\n');

  let passed = 0;
  let failed = 0;

  async function testCase(name, fn) {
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

  try {
    // 1. Authenticate All Required Roles
    let tcToken = '';
    let tcId = '';
    let doToken = '';
    let qoToken = '';

    await testCase('1. Authenticate TC, DO, and QO users', async () => {
      const tcRes = await request('POST', '/api/auth/login', {
        email: 'tcadmin@skillpass.edu',
        password: 'password123',
      });
      tcToken = tcRes.token;
      tcId = tcRes.context?.trainingCentre?.id;
      if (!tcToken || !tcId) throw new Error('Failed to authenticate TC');

      const doRes = await request('POST', '/api/auth/login', {
        email: 'do@skillpass.gov.in',
        password: 'password123',
      });
      doToken = doRes.token;
      if (!doToken) throw new Error('Failed to authenticate DO');

      const qoRes = await request('POST', '/api/auth/login', {
        email: 'qo@skillpass.gov.in',
        password: 'password123',
      });
      qoToken = qoRes.token;
      if (!qoToken) throw new Error('Failed to authenticate QO');
    });

    // 2. Fetch Course with Known Rule Version
    let course = null;
    await testCase('2. Fetch Course with Versioned Rules', async () => {
      const data = await request('GET', '/api/tc/courses', null, {
        Authorization: `Bearer ${tcToken}`,
      });
      course = data.find((c) => c.code === 'CS-FSWD-101') || data.find((c) => c.hasActiveRule && c.attendanceRequirement !== null && c.minPassingMarks !== null && (!c.hasPractical || c.minPracticalMarks !== null));
      if (!course) throw new Error('No active course with complete rules found');
    });

    // 3. Create a Test Batch
    let batchId = '';
    await testCase('3. Create Test Batch for Candidate Validation', async () => {
      const batchData = await request(
        'POST',
        '/api/tc/batches',
        {
          name: `Candidate Validation Cohort ${Date.now()}`,
          courseId: course.id,
          startDate: '2026-06-01',
          endDate: '2026-09-01',
          description: 'Automated comprehensive candidate validation test suite',
        },
        { Authorization: `Bearer ${tcToken}` }
      );
      batchId = batchData.id;
      if (!batchId) throw new Error('Failed to create batch');
    });

    // 4. Ingest Mixed Candidates (Eligibles, Ineligibles, and Invalids)
    const testCandidates = [
      // Case 1: Fully Valid & Eligible Candidate
      {
        candidateCode: 'CAN-001',
        candidateName: 'Eligible Alpha',
        candidateEmail: `eligible.alpha.${Date.now()}@test.edu`,
        candidatePhone: '9876543210',
        trainingCompleted: true,
        trainingCompletionStatus: 'COMPLETED',
        attendance: 88, // >= 75%
        theoryMarks: 46, // >= 40
        practicalMarks: 45, // >= 40
        totalMarks: 91,
      },
      // Case 2: Candidate with Training Not Completed -> INELIGIBLE
      {
        candidateCode: 'CAN-002',
        candidateName: 'Training Incomplete Beta',
        candidateEmail: `training.beta.${Date.now()}@test.edu`,
        candidatePhone: '9876543211',
        trainingCompleted: false,
        trainingCompletionStatus: 'INCOMPLETE',
        attendance: 90,
        theoryMarks: 45,
        practicalMarks: 44,
        totalMarks: 89,
      },
      // Case 3: Candidate with Attendance Below Minimum (60% < 75%) -> INELIGIBLE
      {
        candidateCode: 'CAN-003',
        candidateName: 'Low Attendance Gamma',
        candidateEmail: `attendance.gamma.${Date.now()}@test.edu`,
        candidatePhone: '9876543212',
        trainingCompleted: true,
        trainingCompletionStatus: 'COMPLETED',
        attendance: 62, // < 75%
        theoryMarks: 48,
        practicalMarks: 46,
        totalMarks: 94,
      },
      // Case 4: Candidate with Theory Marks Below Minimum (32 < 40) -> INELIGIBLE
      {
        candidateCode: 'CAN-004',
        candidateName: 'Low Theory Delta',
        candidateEmail: `theory.delta.${Date.now()}@test.edu`,
        candidatePhone: '9876543213',
        trainingCompleted: true,
        trainingCompletionStatus: 'COMPLETED',
        attendance: 80,
        theoryMarks: 32, // < 40
        practicalMarks: 45,
        totalMarks: 77,
      },
      // Case 5: Candidate with Practical Marks Below Minimum (25 < 40) -> INELIGIBLE
      {
        candidateCode: 'CAN-005',
        candidateName: 'Low Practical Epsilon',
        candidateEmail: `practical.epsilon.${Date.now()}@test.edu`,
        candidatePhone: '9876543214',
        trainingCompleted: true,
        trainingCompletionStatus: 'COMPLETED',
        attendance: 82,
        theoryMarks: 44,
        practicalMarks: 25, // < 40
        totalMarks: 69,
      },
      // Case 6: Missing Mandatory Information (Empty Name) -> INVALID
      {
        candidateCode: 'CAN-006',
        candidateName: '', // Missing name
        candidateEmail: `missing.name.${Date.now()}@test.edu`,
        candidatePhone: '9876543215',
        trainingCompleted: true,
        trainingCompletionStatus: 'COMPLETED',
        attendance: 85,
        theoryMarks: 45,
        practicalMarks: 45,
        totalMarks: 90,
      },
      // Case 7: Invalid Email and Phone Format -> INVALID
      {
        candidateCode: 'CAN-007',
        candidateName: 'Malformed Contact Zeta',
        candidateEmail: 'not-a-valid-email-format',
        candidatePhone: '12345', // < 10 digits
        trainingCompleted: true,
        trainingCompletionStatus: 'COMPLETED',
        attendance: 85,
        theoryMarks: 45,
        practicalMarks: 45,
        totalMarks: 90,
      },
      // Case 8: Duplicate Candidate in Same Batch -> INVALID
      {
        candidateCode: 'CAN-008',
        candidateName: 'Duplicate Candidate Eta',
        candidateEmail: `eligible.alpha.${Date.now()}@test.edu`, // Duplicate of Alpha
        candidatePhone: '9876543210', // Duplicate phone of Alpha
        trainingCompleted: true,
        trainingCompletionStatus: 'COMPLETED',
        attendance: 85,
        theoryMarks: 45,
        practicalMarks: 45,
        totalMarks: 90,
      },
    ];

    let uploadResult = null;
    await testCase('4. Upload Candidate Batch and Verify Breakdown Counts', async () => {
      uploadResult = await request(
        'POST',
        `/api/tc/batches/${batchId}/candidates`,
        { candidates: testCandidates, fileName: 'automated_test_candidates.json' },
        { Authorization: `Bearer ${tcToken}` }
      );

      // Expected:
      // Total Candidates: 8
      // Eligible: 1 (Alpha)
      // Ineligible: 4 (Beta: training, Gamma: attendance, Delta: theory, Epsilon: practical)
      // Invalid: 3 (Empty Name, Malformed Contact, Duplicate)
      if (uploadResult.totalCandidates !== 8) {
        throw new Error(`Expected 8 total candidates, got ${uploadResult.totalCandidates}`);
      }
      if (uploadResult.eligibleCandidates !== 1) {
        throw new Error(`Expected 1 eligible candidate, got ${uploadResult.eligibleCandidates}`);
      }
      if (uploadResult.ineligibleCandidates !== 4) {
        throw new Error(`Expected 4 ineligible candidates, got ${uploadResult.ineligibleCandidates}`);
      }
      if (uploadResult.invalidCandidates !== 3) {
        throw new Error(`Expected 3 invalid candidates, got ${uploadResult.invalidCandidates}`);
      }
    });

    // 5. Verify Candidate Statuses in Database
    let storedCandidates = [];
    await testCase('5. Verify Ineligible and Invalid Records Persisted in Database', async () => {
      const batchDetails = await request('GET', `/api/tc/batches/${batchId}`, null, {
        Authorization: `Bearer ${tcToken}`,
      });
      storedCandidates = batchDetails.candidates;

      if (storedCandidates.length !== 8) {
        throw new Error(`Expected 8 candidates in database, found ${storedCandidates.length}`);
      }

      // Check Ineligible Candidate Beta (Training)
      const beta = storedCandidates.find((c) => c.candidateEmail.includes('training.beta'));
      if (!beta || beta.finalEligibility !== 'INELIGIBLE' || beta.trainingEligibility !== 'FAILED') {
        throw new Error(`Beta training failure mismatch: ${JSON.stringify(beta)}`);
      }

      // Check Ineligible Candidate Gamma (Attendance)
      const gamma = storedCandidates.find((c) => c.candidateEmail.includes('attendance.gamma'));
      if (!gamma || gamma.finalEligibility !== 'INELIGIBLE' || gamma.attendanceEligibility !== 'FAILED') {
        throw new Error(`Gamma attendance failure mismatch: ${JSON.stringify(gamma)}`);
      }

      // Check Ineligible Candidate Delta (Theory)
      const delta = storedCandidates.find((c) => c.candidateEmail.includes('theory.delta'));
      if (!delta || delta.finalEligibility !== 'INELIGIBLE' || delta.theoryEligibility !== 'FAILED') {
        throw new Error(`Delta theory failure mismatch: ${JSON.stringify(delta)}`);
      }

      // Check Ineligible Candidate Epsilon (Practical)
      const epsilon = storedCandidates.find((c) => c.candidateEmail.includes('practical.epsilon'));
      if (!epsilon || epsilon.finalEligibility !== 'INELIGIBLE' || epsilon.practicalEligibility !== 'FAILED') {
        throw new Error(`Epsilon practical failure mismatch: ${JSON.stringify(epsilon)}`);
      }

      // Check Invalid Records
      const invalidCount = storedCandidates.filter((c) => c.dataValidationStatus === 'INVALID').length;
      if (invalidCount !== 3) {
        throw new Error(`Expected 3 stored invalid records, found ${invalidCount}`);
      }
    });

    // 6. Test Batch Submission Blocking with Invalid Records
    await testCase('6. Block Batch Submission while Invalid Candidates > 0', async () => {
      let blocked = false;
      try {
        await request('POST', `/api/tc/batches/${batchId}/submit`, {}, {
          Authorization: `Bearer ${tcToken}`,
        });
      } catch (err) {
        if (err.status === 400 && err.message.includes('invalid')) {
          blocked = true;
        } else {
          throw err;
        }
      }

      if (!blocked) {
        throw new Error('Batch submission was expected to fail with HTTP 400 for invalid records!');
      }
    });

    // 7. Inline Candidate Correction of Invalid Records
    await testCase('7. Correct Invalid Records via PUT /candidates/:id and Revalidate', async () => {
      // Find the invalid candidate with missing name
      const missingNameCand = storedCandidates.find((c) => !c.candidateName || c.candidateName === '');
      if (missingNameCand) {
        await request(
          'PUT',
          `/api/tc/batches/${batchId}/candidates/${missingNameCand.id}`,
          { candidateName: 'Corrected Candidate Name Six' },
          { Authorization: `Bearer ${tcToken}` }
        );
      }

      // Find the invalid candidate with malformed contact
      const malformedCand = storedCandidates.find((c) => c.candidateEmail === 'not-a-valid-email-format');
      if (malformedCand) {
        await request(
          'PUT',
          `/api/tc/batches/${batchId}/candidates/${malformedCand.id}`,
          {
            candidateEmail: `corrected.contact.${Date.now()}@test.edu`,
            candidatePhone: '9876543299',
          },
          { Authorization: `Bearer ${tcToken}` }
        );
      }

      // Find the duplicate candidate
      const dupCand = storedCandidates.find((c) => c.candidateCode === 'CAN-008');
      if (dupCand) {
        await request(
          'PUT',
          `/api/tc/batches/${batchId}/candidates/${dupCand.id}`,
          {
            candidateEmail: `unique.new.email.${Date.now()}@test.edu`,
            candidatePhone: '9876543298',
          },
          { Authorization: `Bearer ${tcToken}` }
        );
      }

      // Revalidate batch
      const revalResult = await request(
        'POST',
        `/api/tc/batches/${batchId}/validate`,
        {},
        { Authorization: `Bearer ${tcToken}` }
      );

      if (revalResult.invalidCandidates !== 0) {
        throw new Error(`Expected 0 invalid candidates after corrections, got ${revalResult.invalidCandidates}`);
      }
    });

    // 8. Anti-Falsification Security Guard Check (Rule 9)
    await testCase('8. Enforce Anti-Falsification: TC cannot edit marks/attendance to bypass eligibility', async () => {
      const attendanceFailedCand = storedCandidates.find((c) => c.candidateEmail.includes('attendance.gamma'));
      let falsificationBlocked = false;

      try {
        await request(
          'PUT',
          `/api/tc/batches/${batchId}/candidates/${attendanceFailedCand.id}`,
          {
            attendancePct: 95, // Artificially inflating attendance
          },
          { Authorization: `Bearer ${tcToken}` }
        );
      } catch (err) {
        if (err.status === 403) {
          falsificationBlocked = true;
        } else {
          throw err;
        }
      }

      if (!falsificationBlocked) {
        throw new Error('TC was able to edit attendance! Anti-falsification rule was breached.');
      }
    });

    // 9. Batch Submission with Mixed Candidates (0 Invalid, 4 Eligible, 4 Ineligible)
    await testCase('9. Submit Batch with Mixed Eligible and Ineligible Candidates', async () => {
      const submitRes = await request(
        'POST',
        `/api/tc/batches/${batchId}/submit`,
        {},
        { Authorization: `Bearer ${tcToken}` }
      );

      const status = submitRes.batch?.status || submitRes.status;
      if (status !== 'SUBMITTED_TO_DISTRICT') {
        throw new Error(`Expected status SUBMITTED_TO_DISTRICT, got ${status}`);
      }
    });

    // 10. Audit History Preservation
    await testCase('10. Verify Candidate Validation History Audit Trail', async () => {
      const history = await request(
        'GET',
        `/api/tc/batches/${batchId}/validation-history`,
        null,
        { Authorization: `Bearer ${tcToken}` }
      );

      if (!Array.isArray(history) || history.length === 0) {
        throw new Error('Validation history audit trail is empty');
      }
    });

    // 11. Multi-Tier Review Pipeline: DO Approval
    await testCase('11. District Officer Review and Approval', async () => {
      const doApprove = await request(
        'POST',
        `/api/do/batches/${batchId}/approve`,
        { remarks: 'District audit approved with mixed eligibility logged.' },
        { Authorization: `Bearer ${doToken}` }
      );

      const status = doApprove.batch?.status || doApprove.status;
      if (status !== 'UNDER_QUALITY_REVIEW') {
        throw new Error(`Expected UNDER_QUALITY_REVIEW, got ${status}`);
      }
    });

    // 12. Quality Officer Approval & Strict Certificate Issuance Guard
    await testCase('12. Quality Officer Approval and Certificate Issuance Exclusively to Eligible Candidates', async () => {
      const qoApprove = await request(
        'POST',
        `/api/qo/batches/${batchId}/approve`,
        { remarks: 'Quality review approved. Certificates issued exclusively to eligible candidates.' },
        { Authorization: `Bearer ${qoToken}` }
      );

      const status = qoApprove.batch?.status || qoApprove.status;
      if (status !== 'APPROVED_FOR_ISSUANCE' && status !== 'COMPLETED') {
        throw new Error(`Expected APPROVED_FOR_ISSUANCE or COMPLETED, got ${status}`);
      }

      // Check database certificates
      const certificates = await prisma.certificate.findMany({
        where: { batchId },
      });

      // The 4 corrected/eligible candidates should have certificates
      // The 4 ineligible candidates (Beta, Gamma, Delta, Epsilon) must NEVER have certificates
      console.log(`\n   -> Certificates issued: ${certificates.length}`);

      const beta = storedCandidates.find((c) => c.candidateEmail.includes('training.beta'));
      const gamma = storedCandidates.find((c) => c.candidateEmail.includes('attendance.gamma'));
      const delta = storedCandidates.find((c) => c.candidateEmail.includes('theory.delta'));
      const epsilon = storedCandidates.find((c) => c.candidateEmail.includes('practical.epsilon'));

      const ineligibleIds = [beta.id, gamma.id, delta.id, epsilon.id];

      const illegalCerts = certificates.filter((cert) => ineligibleIds.includes(cert.batchCandidateId));
      if (illegalCerts.length > 0) {
        throw new Error(`CRITICAL VIOLATION: Certificates were issued to ineligible candidates! ${JSON.stringify(illegalCerts)}`);
      }

      // Verify ineligible candidates retain failure reasons in database
      const dbIneligibles = await prisma.batchCandidate.findMany({
        where: { id: { in: ineligibleIds } },
      });

      for (const inel of dbIneligibles) {
        if (!inel.failureReasons || inel.finalEligibility !== 'INELIGIBLE') {
          throw new Error(`Ineligible candidate ${inel.id} lost its failure reasons or status!`);
        }
      }
    });

    console.log('\n================================================================');
    console.log(`  ALL ${passed} CANDIDATE VALIDATION & ELIGIBILITY TESTS PASSED!`);
    console.log('================================================================\n');
  } catch (error) {
    console.error('\nTest execution failed:', error);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

runCandidateValidationTestSuite();
