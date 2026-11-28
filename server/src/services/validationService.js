import xlsx from 'xlsx';
import { PrismaClient, CandidateBatchStatus } from '@prisma/client';

const prisma = new PrismaClient();

/**
 * Flexible column header normalizer:
 * Matches column keys case-insensitively, ignoring spaces, underscores, and special characters.
 */
export function extractColumnValue(row, possibleKeys) {
  const normalizedRow = {};
  for (const key of Object.keys(row)) {
    const cleanKey = key.toLowerCase().trim().replace(/[^a-z0-9]/g, '');
    normalizedRow[cleanKey] = row[key];
  }

  for (const key of possibleKeys) {
    const cleanKey = key.toLowerCase().trim().replace(/[^a-z0-9]/g, '');
    if (normalizedRow[cleanKey] !== undefined && normalizedRow[cleanKey] !== null) {
      const val = normalizedRow[cleanKey];
      if (typeof val === 'string') {
        const trimmed = val.trim();
        return trimmed === '' ? null : trimmed;
      }
      return val;
    }
  }
  return null;
}

/**
 * Parse an uploaded spreadsheet file (.xlsx, .xls, .csv) into structured candidate objects.
 * Never silently replace missing values with defaults.
 */
export function parseSpreadsheet(filePath) {
  const workbook = xlsx.readFile(filePath, { cellDates: true, raw: false });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('Spreadsheet does not contain any sheets or data.');
  }

  const worksheet = workbook.Sheets[firstSheetName];
  const rawRows = xlsx.utils.sheet_to_json(worksheet, { defval: null });

  if (rawRows.length === 0) {
    throw new Error('Spreadsheet is empty. No candidate data rows detected.');
  }

  return rawRows.map((row, index) => {
    return {
      rowNumber: index + 2,
      candidateCode: extractColumnValue(row, [
        'Candidate ID',
        'CandidateID',
        'Student ID',
        'StudentID',
        'Registration No',
        'RegistrationNo',
        'Reg No',
        'Roll No',
        'Enrollment No',
      ]),
      candidateName: extractColumnValue(row, [
        'Candidate Name',
        'CandidateName',
        'Student Name',
        'StudentName',
        'Full Name',
        'FullName',
        'Name',
        'Learner Name',
      ]),
      candidateEmail: extractColumnValue(row, [
        'Candidate Email',
        'CandidateEmail',
        'Email',
        'Email Address',
        'EmailAddress',
        'Email ID',
        'Student Email',
      ]),
      candidatePhone: extractColumnValue(row, [
        'Candidate Phone',
        'CandidatePhone',
        'Phone Number',
        'PhoneNumber',
        'Phone',
        'Mobile Number',
        'MobileNumber',
        'Mobile',
        'Contact',
      ]),
      dob: extractColumnValue(row, ['Date of Birth', 'DOB', 'Birth Date', 'BirthDate', 'DateOfBirth']),
      trainingCompletionStatus: extractColumnValue(row, [
        'Training Completion Status',
        'Training Status',
        'Training Completed',
        'TrainingCompleted',
        'Training',
        'Course Completed',
        'Status of Training',
      ]),
      attendancePct: extractColumnValue(row, [
        'Attendance Percentage',
        'Attendance %',
        'Attendance%',
        'Attendance',
        'AttendancePct',
        'Attendance_Percentage',
      ]),
      theoryMarks: extractColumnValue(row, [
        'Theory Marks',
        'TheoryMarks',
        'Theory Score',
        'Theory',
        'Theory Exam',
        'Theory_Marks',
      ]),
      maxTheoryMarks: extractColumnValue(row, [
        'Maximum Theory Marks',
        'Max Theory Marks',
        'MaxTheoryMarks',
        'Theory Max',
        'Max Theory',
      ]),
      practicalMarks: extractColumnValue(row, [
        'Practical Marks',
        'PracticalMarks',
        'Practical Score',
        'Practical',
        'Practical Exam',
        'Practical_Marks',
        'Viva',
      ]),
      maxPracticalMarks: extractColumnValue(row, [
        'Maximum Practical Marks',
        'Max Practical Marks',
        'MaxPracticalMarks',
        'Practical Max',
        'Max Practical',
      ]),
      totalMarks: extractColumnValue(row, [
        'Marks Obtained',
        'Total Marks',
        'TotalMarks',
        'Final Score',
        'Score',
        'Marks',
        'Result',
      ]),
      maxMarks: extractColumnValue(row, [
        'Maximum Marks',
        'Max Marks',
        'MaximumMarks',
        'MaxMarks',
        'Total Possible Marks',
        'Out Of',
        'Max Score',
      ]),
    };
  });
}

/**
 * Validates candidate rows against syntax and course versioned rules.
 * Strictly separates:
 * 1. Data Syntax Validation (VALID / INVALID)
 * 2. Training Eligibility (SATISFIED / FAILED)
 * 3. Attendance Eligibility (SATISFIED / FAILED)
 * 4. Theory Eligibility (SATISFIED / FAILED / NOT_APPLICABLE)
 * 5. Practical Eligibility (SATISFIED / FAILED / NOT_APPLICABLE)
 * 6. Final Eligibility Classification (ELIGIBLE / INELIGIBLE / INVALID)
 */
export async function validateCandidateRows(batchId, rows, courseRule, trainingCentreId, courseHasPractical = true) {
  const ruleConfigErrors = [];

  if (!courseRule || courseRule.isActive === false) {
    ruleConfigErrors.push('No active versioned course rule is assigned or available in the database for this course.');
  } else {
    if (courseRule.minAttendancePct === null || courseRule.minAttendancePct === undefined || isNaN(Number(courseRule.minAttendancePct))) {
      ruleConfigErrors.push('Course rule is incomplete: minimum attendance percentage is not configured in the database.');
    }
    if (courseRule.minPassingMarks === null || courseRule.minPassingMarks === undefined || isNaN(Number(courseRule.minPassingMarks))) {
      ruleConfigErrors.push('Course rule is incomplete: minimum passing marks threshold is not configured in the database.');
    }
    if (courseRule.maxMarks === null || courseRule.maxMarks === undefined || isNaN(Number(courseRule.maxMarks))) {
      ruleConfigErrors.push('Course rule is incomplete: maximum marks threshold is not configured in the database.');
    }
    if (courseHasPractical) {
      if (courseRule.minPracticalMarks === null || courseRule.minPracticalMarks === undefined || isNaN(Number(courseRule.minPracticalMarks))) {
        ruleConfigErrors.push('Course rule is incomplete: practical assessment is enabled but minimum practical marks threshold is not configured.');
      }
      if (courseRule.maxPracticalMarks === null || courseRule.maxPracticalMarks === undefined || isNaN(Number(courseRule.maxPracticalMarks))) {
        ruleConfigErrors.push('Course rule is incomplete: practical assessment is enabled but maximum practical marks threshold is not configured.');
      }
    }
  }

  const hasValidCourseRule = ruleConfigErrors.length === 0;

  const minAttendance = hasValidCourseRule ? Number(courseRule.minAttendancePct) : null;
  const minPassingMarks = hasValidCourseRule ? Number(courseRule.minPassingMarks) : null;
  const defaultMaxMarks = hasValidCourseRule ? Number(courseRule.maxMarks) : null;
  const minTheoryMarks = hasValidCourseRule && courseRule.minTheoryMarks !== null && courseRule.minTheoryMarks !== undefined ? Number(courseRule.minTheoryMarks) : null;
  const maxTheoryMarksRule = hasValidCourseRule && courseRule.maxTheoryMarks !== null && courseRule.maxTheoryMarks !== undefined ? Number(courseRule.maxTheoryMarks) : null;
  const minPracticalMarks = hasValidCourseRule && courseHasPractical && courseRule.minPracticalMarks !== null && courseRule.minPracticalMarks !== undefined ? Number(courseRule.minPracticalMarks) : null;
  const maxPracticalMarksRule = hasValidCourseRule && courseHasPractical && courseRule.maxPracticalMarks !== null && courseRule.maxPracticalMarks !== undefined ? Number(courseRule.maxPracticalMarks) : null;
  const requireTraining = hasValidCourseRule && courseRule.requireTrainingCompletion !== undefined ? Boolean(courseRule.requireTrainingCompletion) : true;
  const requiresDob = hasValidCourseRule ? Boolean(courseRule.requiresDob) : false;

  const validationErrors = [];
  const processedCandidates = [];

  const seenEmailsInBatch = new Map();
  const seenPhonesInBatch = new Map();
  const seenCodesInBatch = new Map();

  // Failure category breakdown counters
  let trainingFailures = 0;
  let attendanceFailures = 0;
  let theoryFailures = 0;
  let practicalFailures = 0;

  for (let idx = 0; idx < rows.length; idx++) {
    const r = rows[idx];
    const rowNum = r.rowNumber || idx + 2;
    const syntaxErrors = [];
    const eligibilityFailures = [];

    // -------------------------------------------------------------
    // SECTION 1: SYNTAX VALIDATION (Data Integrity)
    // -------------------------------------------------------------

    // 1. Mandatory Name
    const rawName = r.candidateName !== undefined && r.candidateName !== null ? r.candidateName : r.name;
    const nameStr = rawName !== undefined && rawName !== null ? String(rawName).trim() : '';
    if (!nameStr) {
      syntaxErrors.push({ column: 'Candidate Name', message: 'Candidate Name is required and cannot be empty.' });
    } else if (nameStr.length < 2) {
      syntaxErrors.push({ column: 'Candidate Name', message: 'Candidate Name must be at least 2 characters long.' });
    }

    // 2. Email Validation
    const rawEmail = r.candidateEmail !== undefined && r.candidateEmail !== null ? r.candidateEmail : r.email;
    const emailStr = rawEmail !== undefined && rawEmail !== null ? String(rawEmail).toLowerCase().trim() : '';
    const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
    if (!emailStr) {
      syntaxErrors.push({ column: 'Email', message: 'Candidate Email is required.' });
    } else if (!emailRegex.test(emailStr)) {
      syntaxErrors.push({ column: 'Email', message: `Invalid email address format: "${emailStr}".` });
    }

    // 3. Phone Validation
    const rawPhoneVal = r.candidatePhone !== undefined && r.candidatePhone !== null ? r.candidatePhone : r.phone;
    const rawPhone = rawPhoneVal !== undefined && rawPhoneVal !== null ? String(rawPhoneVal).trim() : '';
    const phoneClean = rawPhone.replace(/[^0-9]/g, '');
    if (!rawPhone) {
      syntaxErrors.push({ column: 'Phone Number', message: 'Candidate Phone Number is required.' });
    } else if (phoneClean.length < 10) {
      syntaxErrors.push({ column: 'Phone Number', message: `Phone number must be at least 10 digits (provided: "${rawPhone}").` });
    }

    // 4. Candidate ID / Code
    const candidateCode = r.candidateCode !== undefined && r.candidateCode !== null ? String(r.candidateCode).trim() : null;

    // 5. Date of Birth
    let parsedDob = null;
    const rawDob = r.dob !== undefined && r.dob !== null ? r.dob : r.dateOfBirth;
    if (requiresDob && (rawDob === null || rawDob === undefined || String(rawDob).trim() === '')) {
      syntaxErrors.push({ column: 'Date of Birth', message: 'Date of Birth is mandatory under this course rule version.' });
    } else if (rawDob !== null && rawDob !== undefined && String(rawDob).trim() !== '') {
      const d = new Date(rawDob);
      if (isNaN(d.getTime())) {
        syntaxErrors.push({ column: 'Date of Birth', message: `Invalid Date of Birth format: "${rawDob}".` });
      } else {
        parsedDob = d;
      }
    }

    // 6. Attendance Syntax
    let parsedAttendance = null;
    const rawAttendance = r.attendancePct !== undefined && r.attendancePct !== null ? r.attendancePct : r.attendance;
    if (rawAttendance === null || rawAttendance === undefined || String(rawAttendance).trim() === '') {
      syntaxErrors.push({ column: 'Attendance Percentage', message: 'Attendance is required and cannot be empty.' });
    } else {
      const cleanedAttendance = String(rawAttendance).replace(/%/g, '').trim();
      const attNum = Number(cleanedAttendance);

      if (isNaN(attNum)) {
        syntaxErrors.push({ column: 'Attendance Percentage', message: `Attendance must be a numeric percentage: "${rawAttendance}".` });
      } else if (attNum < 0 || attNum > 100) {
        syntaxErrors.push({ column: 'Attendance Percentage', message: `Attendance must be between 0 and 100 (provided: ${attNum}%).` });
      } else {
        parsedAttendance = attNum;
      }
    }

    // 7. Training Completion Status
    const rawTraining = r.trainingCompletionStatus !== undefined && r.trainingCompletionStatus !== null
      ? r.trainingCompletionStatus
      : r.trainingCompleted;

    let isTrainingCompleted = true;
    let trainingStatusStr = 'COMPLETED';

    if (rawTraining !== null && rawTraining !== undefined) {
      const normalizedTraining = String(rawTraining).toLowerCase().trim();
      if (['incomplete', 'failed', 'false', 'no', 'n', 'pending', '0'].includes(normalizedTraining)) {
        isTrainingCompleted = false;
        trainingStatusStr = 'INCOMPLETE';
      } else if (['exempted', 'waived'].includes(normalizedTraining)) {
        isTrainingCompleted = true;
        trainingStatusStr = 'EXEMPTED';
      } else {
        isTrainingCompleted = true;
        trainingStatusStr = 'COMPLETED';
      }
    }

    // 8. Theory Marks Syntax
    let theory = null;
    let maxTheory = maxTheoryMarksRule;
    const rawTheory = r.theoryMarks;
    const rawMaxTheory = r.maxTheoryMarks;

    if (rawMaxTheory !== null && rawMaxTheory !== undefined && String(rawMaxTheory).trim() !== '') {
      const maxThNum = Number(rawMaxTheory);
      if (!isNaN(maxThNum) && maxThNum > 0) maxTheory = maxThNum;
    }

    if (rawTheory !== null && rawTheory !== undefined && String(rawTheory).trim() !== '') {
      const thNum = Number(rawTheory);
      if (isNaN(thNum)) {
        syntaxErrors.push({ column: 'Theory Marks', message: `Theory marks must be a numeric score: "${rawTheory}".` });
      } else if (thNum < 0) {
        syntaxErrors.push({ column: 'Theory Marks', message: 'Theory marks cannot be negative.' });
      } else if (thNum > maxTheory) {
        syntaxErrors.push({ column: 'Theory Marks', message: `Theory marks (${thNum}) cannot exceed Maximum Theory Marks (${maxTheory}).` });
      } else {
        theory = thNum;
      }
    }

    // 9. Practical Marks Syntax
    let practical = null;
    let maxPractical = maxPracticalMarksRule;
    const rawPractical = r.practicalMarks;
    const rawMaxPractical = r.maxPracticalMarks;

    if (rawMaxPractical !== null && rawMaxPractical !== undefined && String(rawMaxPractical).trim() !== '') {
      const maxPrNum = Number(rawMaxPractical);
      if (!isNaN(maxPrNum) && maxPrNum > 0) maxPractical = maxPrNum;
    }

    if (rawPractical !== null && rawPractical !== undefined && String(rawPractical).trim() !== '') {
      const prNum = Number(rawPractical);
      if (isNaN(prNum)) {
        syntaxErrors.push({ column: 'Practical Marks', message: `Practical marks must be a numeric score: "${rawPractical}".` });
      } else if (prNum < 0) {
        syntaxErrors.push({ column: 'Practical Marks', message: 'Practical marks cannot be negative.' });
      } else if (prNum > maxPractical) {
        syntaxErrors.push({ column: 'Practical Marks', message: `Practical marks (${prNum}) cannot exceed Maximum Practical Marks (${maxPractical}).` });
      } else {
        practical = prNum;
      }
    }

    // 10. Total Marks Syntax
    let total = null;
    let max = defaultMaxMarks;
    const rawTotal = r.totalMarks;
    const rawMax = r.maxMarks;

    if (rawMax !== null && rawMax !== undefined && String(rawMax).trim() !== '') {
      const maxNum = Number(rawMax);
      if (!isNaN(maxNum) && maxNum > 0) max = maxNum;
    }

    if (rawTotal !== null && rawTotal !== undefined && String(rawTotal).trim() !== '') {
      const totNum = Number(rawTotal);
      if (isNaN(totNum)) {
        syntaxErrors.push({ column: 'Total Marks', message: `Total marks must be a numeric score: "${rawTotal}".` });
      } else if (totNum < 0) {
        syntaxErrors.push({ column: 'Total Marks', message: 'Total marks cannot be negative.' });
      } else {
        total = totNum;
      }
    }

    // Auto-calculate total marks if omitted but components exist
    if (total === null && theory !== null) {
      total = theory + (practical !== null ? practical : 0);
    }

    // Missing marks check
    if (total === null && theory === null && practical === null) {
      syntaxErrors.push({ column: 'Total Marks', message: 'Candidate assessment marks are required.' });
    }

    if (total !== null && total > max) {
      syntaxErrors.push({ column: 'Total Marks', message: `Marks obtained (${total}) cannot exceed Maximum Marks (${max}).` });
    }

    // 11. Duplicate Checks within Batch
    if (emailStr) {
      if (seenEmailsInBatch.has(emailStr)) {
        syntaxErrors.push({
          column: 'Email',
          message: `Duplicate email detected: "${emailStr}" was already present in row ${seenEmailsInBatch.get(emailStr)}.`,
        });
      } else {
        seenEmailsInBatch.set(emailStr, rowNum);
      }
    }

    if (phoneClean) {
      if (seenPhonesInBatch.has(phoneClean)) {
        syntaxErrors.push({
          column: 'Phone Number',
          message: `Duplicate phone number detected: "${rawPhone}" was already present in row ${seenPhonesInBatch.get(phoneClean)}.`,
        });
      } else {
        seenPhonesInBatch.set(phoneClean, rowNum);
      }
    }

    if (candidateCode) {
      if (seenCodesInBatch.has(candidateCode)) {
        syntaxErrors.push({
          column: 'Candidate ID',
          message: `Duplicate Candidate ID detected: "${candidateCode}" was already present in row ${seenCodesInBatch.get(candidateCode)}.`,
        });
      } else {
        seenCodesInBatch.set(candidateCode, rowNum);
      }
    }

    // 12. Cross-Batch Active Duplicate Check
    if (emailStr && trainingCentreId) {
      const existingEnrollment = await prisma.batchCandidate.findFirst({
        where: {
          candidateEmail: emailStr,
          batchId: { not: batchId },
          batch: {
            trainingCentreId,
            status: { notIn: ['COMPLETED', 'QUALITY_REJECTED', 'DISTRICT_REJECTED'] },
          },
        },
        include: { batch: { select: { batchNumber: true, name: true } } },
      });

      if (existingEnrollment) {
        syntaxErrors.push({
          column: 'Email',
          message: `Candidate is already enrolled in another active cohort (${existingEnrollment.batch.batchNumber}).`,
        });
      }
    }

    // -------------------------------------------------------------
    // SECTION 2: TRAINING & ASSESSMENT ELIGIBILITY EVALUATION
    // -------------------------------------------------------------
    const isSyntaxValid = syntaxErrors.length === 0;

    let dataValidationStatus = isSyntaxValid ? 'VALID' : 'INVALID';
    let trainingEligibility = 'NOT_APPLICABLE';
    let attendanceEligibility = 'SATISFIED';
    let theoryEligibility = 'NOT_APPLICABLE';
    let practicalEligibility = 'NOT_APPLICABLE';
    let finalEligibility = 'INVALID';
    let isApproved = false;
    let candidateBatchStatus = CandidateBatchStatus.ENROLLED;
    let grade = null;

    if (isSyntaxValid) {
      const att = parsedAttendance !== null ? parsedAttendance : 0;
      const score = total !== null ? total : 0;

      // 0. Course Rule Integrity Check (Requirement 5: Missing course rules never result in automatic eligibility)
      if (!hasValidCourseRule) {
        eligibilityFailures.push(...ruleConfigErrors);
      }

      // 1. Training Completion Check
      if (requireTraining) {
        if (!isTrainingCompleted) {
          trainingEligibility = 'FAILED';
          trainingFailures++;
          eligibilityFailures.push('Candidate has not completed mandatory vocational training requirements.');
        } else {
          trainingEligibility = 'SATISFIED';
        }
      }

      // 2. Attendance Check
      if (minAttendance !== null) {
        if (att < minAttendance) {
          attendanceEligibility = 'FAILED';
          attendanceFailures++;
          eligibilityFailures.push(`Attendance (${att}%) is below course minimum requirement (${minAttendance}%).`);
        } else {
          attendanceEligibility = 'SATISFIED';
        }
      }

      // 3. Theory Check
      if (theory !== null && minTheoryMarks !== null) {
        if (theory < minTheoryMarks) {
          theoryEligibility = 'FAILED';
          theoryFailures++;
          eligibilityFailures.push(`Theory score (${theory}/${maxTheory}) is below minimum passing threshold (${minTheoryMarks}).`);
        } else {
          theoryEligibility = 'SATISFIED';
        }
      }

      // 4. Practical Check (when required by course)
      if (courseHasPractical) {
        if (practical === null) {
          practicalEligibility = 'FAILED';
          practicalFailures++;
          eligibilityFailures.push('Practical examination score is required for this course.');
        } else if (minPracticalMarks !== null && practical < minPracticalMarks) {
          practicalEligibility = 'FAILED';
          practicalFailures++;
          eligibilityFailures.push(`Practical score (${practical}/${maxPractical}) is below minimum passing threshold (${minPracticalMarks}).`);
        } else {
          practicalEligibility = 'SATISFIED';
        }
      } else {
        practicalEligibility = 'NOT_APPLICABLE';
      }

      // 5. Overall Marks Threshold Check
      if (minPassingMarks !== null && score < minPassingMarks) {
        eligibilityFailures.push(`Total examination score (${score}/${max}) is below passing threshold (${minPassingMarks}).`);
      }

      // Final Classification
      if (eligibilityFailures.length === 0) {
        finalEligibility = 'ELIGIBLE';
        isApproved = true;
        candidateBatchStatus = CandidateBatchStatus.ELIGIBLE_FOR_CERTIFICATE;
      } else {
        finalEligibility = 'INELIGIBLE';
        isApproved = false;

        if (attendanceEligibility === 'FAILED' && (theoryEligibility === 'FAILED' || practicalEligibility === 'FAILED' || score < minPassingMarks)) {
          candidateBatchStatus = CandidateBatchStatus.REJECTED;
        } else if (attendanceEligibility === 'FAILED') {
          candidateBatchStatus = CandidateBatchStatus.ATTENDANCE_FAILED;
        } else {
          candidateBatchStatus = CandidateBatchStatus.EXAM_FAILED;
        }
      }

      // Grade calculation
      if (score >= 90) grade = 'A+';
      else if (score >= 80) grade = 'A';
      else if (score >= 70) grade = 'B+';
      else if (score >= 60) grade = 'B';
      else if (score >= minPassingMarks) grade = 'C';
      else grade = 'F';
    } else {
      // Row is INVALID
      finalEligibility = 'INVALID';
      isApproved = false;
      candidateBatchStatus = CandidateBatchStatus.REJECTED;

      // Record to validationErrors array
      syntaxErrors.forEach((err) => {
        validationErrors.push({
          rowNumber: rowNum,
          columnName: err.column,
          providedValue: String(r[err.column] || ''),
          errorMessage: err.message,
          errorCode: 'SYNTAX_INVALID',
        });
      });
    }

    const allReasons = isSyntaxValid ? eligibilityFailures : syntaxErrors.map((e) => `${e.column}: ${e.message}`);
    const rejectionReasonText = allReasons.length > 0 ? allReasons.join(' | ') : null;

    processedCandidates.push({
      id: r.id || undefined,
      batchId,
      rowNumber: rowNum,
      candidateCode,
      candidateName: nameStr || `Row #${rowNum} Candidate`,
      candidateEmail: emailStr || `invalid.row.${rowNum}.${batchId.slice(0, 8)}@unregistered.local`,
      candidatePhone: phoneClean || null,
      dob: parsedDob,
      attendancePct: parsedAttendance,
      theoryMarks: theory,
      practicalMarks: practical,
      totalMarks: total,
      maxMarks: max,
      grade,
      status: candidateBatchStatus,
      isApproved,
      rejectionReason: rejectionReasonText,
      trainingCompleted: isTrainingCompleted,
      trainingCompletionStatus: trainingStatusStr,
      dataValidationStatus,
      trainingEligibility,
      attendanceEligibility,
      theoryEligibility,
      practicalEligibility,
      finalEligibility,
      failureReasons: allReasons,
      validationDetails: {
        measuredValues: {
          attendancePct: parsedAttendance,
          theoryMarks: theory,
          practicalMarks: practical,
          totalMarks: total,
          trainingCompleted: isTrainingCompleted,
        },
        requiredThresholds: {
          minAttendancePct: minAttendance,
          minPassingMarks,
          minTheoryMarks,
          minPracticalMarks,
          courseRuleVersion: courseRule ? courseRule.version : null,
          ruleStatus: hasValidCourseRule ? 'ACTIVE_AND_COMPLETE' : 'INVALID_OR_MISSING',
        },
        courseRuleVersion: courseRule ? courseRule.version : null,
        validatedAt: new Date().toISOString(),
      },
    });
  }

  const eligibleCount = processedCandidates.filter((c) => c.finalEligibility === 'ELIGIBLE').length;
  const ineligibleCount = processedCandidates.filter((c) => c.finalEligibility === 'INELIGIBLE').length;
  const invalidCount = processedCandidates.filter((c) => c.finalEligibility === 'INVALID').length;
  const validCount = processedCandidates.filter((c) => c.dataValidationStatus === 'VALID').length;

  return {
    totalRows: rows.length,
    processedCandidates,
    validationErrors,
    validCount,
    eligibleCount,
    ineligibleCount,
    invalidCount,
    failureBreakdown: {
      trainingFailures,
      attendanceFailures,
      theoryFailures,
      practicalFailures,
    },
  };
}
