import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import * as xlsx from 'xlsx';
import {
  UploadCloud,
  FileSpreadsheet,
  AlertCircle,
  CheckCircle2,
  XCircle,
  Download,
  Check,
  Send,
  Layers,
  HelpCircle,
  AlertTriangle,
  FileDown,
  Filter,
  ArrowRight,
} from 'lucide-react';
import { tcApi } from '../services/api';
import { Batch, RawCandidateRow, Course } from '../types';
import { LoadingSpinner } from '../components/common/LoadingSpinner';

/**
 * Flexible header normalizer matching server-side logic
 */
function extractColumn(row: any, possibleKeys: string[]): any {
  const normalizedRow: Record<string, any> = {};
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
        return trimmed.length > 0 ? trimmed : null;
      }
      return val;
    }
  }
  return null;
}

export const UploadCandidatesPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const initialBatchId = searchParams.get('batchId') || '';

  const [batches, setBatches] = useState<Batch[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [selectedBatchId, setSelectedBatchId] = useState<string>(initialBatchId);
  const [loadingBatches, setLoadingBatches] = useState<boolean>(true);

  // File & Parsing State
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [parsedRows, setParsedRows] = useState<RawCandidateRow[]>([]);
  const [activeFilter, setActiveFilter] = useState<'ALL' | 'ELIGIBLE' | 'INELIGIBLE' | 'INVALID'>('ALL');
  const [dragActive, setDragActive] = useState<boolean>(false);
  const [parsingError, setParsingError] = useState<string | null>(null);

  // Submission State
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [serverResult, setServerResult] = useState<any | null>(null);

  useEffect(() => {
    Promise.all([tcApi.getBatches({ limit: 50 }), tcApi.getCourses()])
      .then(([batchesRes, coursesRes]) => {
        setBatches(batchesRes.data);
        setCourses(coursesRes);
        if (!selectedBatchId && batchesRes.data.length > 0) {
          const preferred =
            batchesRes.data.find((b) => b.status === 'DRAFT' || b.status.includes('REJECTED')) ||
            batchesRes.data[0];
          setSelectedBatchId(preferred.id);
        }
        setLoadingBatches(false);
      })
      .catch((err) => {
        setParsingError('Failed to fetch batch data: ' + err.message);
        setLoadingBatches(false);
      });
  }, []);

  const selectedBatch = batches.find((b) => b.id === selectedBatchId);
  const selectedCourse = courses.find((c) => c.code === selectedBatch?.courseCode || c.title === selectedBatch?.courseTitle);

  const hasActiveCourseRule = Boolean(
    selectedCourse &&
    selectedCourse.currentRuleVersion &&
    selectedCourse.attendanceRequirement !== null &&
    selectedCourse.minPassingMarks !== null
  );

  const minAttendance = hasActiveCourseRule ? Number(selectedCourse!.attendanceRequirement) : null;
  const minPassingMarks = hasActiveCourseRule ? Number(selectedCourse!.minPassingMarks) : null;
  const minTheoryMarks = hasActiveCourseRule && (selectedCourse as any).minTheoryMarks !== null ? Number((selectedCourse as any).minTheoryMarks) : null;
  const minPracticalMarks = hasActiveCourseRule && (selectedCourse as any).minPracticalMarks !== null ? Number((selectedCourse as any).minPracticalMarks) : null;
  const hasPractical = selectedCourse?.hasPractical === true;

  // Sample CSV generator for training centre operators
  const downloadSampleTemplate = () => {
    const csvContent =
      'Candidate ID,Candidate Name,Candidate Email,Candidate Phone,Date of Birth,Training Status,Attendance Percentage,Theory Marks,Practical Marks\n' +
      'CAN-2026-001,Anand Kumar,anand.k@example.com,9876543210,2001-05-15,COMPLETED,88.5,45,46\n' +
      'CAN-2026-002,Sneha Roy,sneha.roy@example.com,9876543211,2000-08-20,COMPLETED,92.0,48,47\n' +
      'CAN-2026-003,Pooja Sharma,pooja.s@example.com,9876543212,1999-11-10,INCOMPLETE,85.0,42,44\n' + // Training incomplete -> Ineligible
      'CAN-2026-004,Vikas Verma,vikas.v@example.com,9876543213,2002-01-25,COMPLETED,65.0,44,45\n' + // Attendance below 75% -> Ineligible
      'CAN-2026-005,Rajesh Singh,rajesh.s@example.com,9876543214,2000-03-12,COMPLETED,82.0,32,45\n' + // Theory below 40 -> Ineligible
      'CAN-2026-006,,missing.name@example.com,9876543215,2001-09-09,COMPLETED,80.0,40,40\n'; // Missing name -> Invalid

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'SkillPass_Candidate_Upload_Template.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  /**
   * Unified Spreadsheet Parser (.xlsx, .xls, .csv) using XLSX library
   */
  const processWorkbookData = (workbook: xlsx.WorkBook) => {
    try {
      const firstSheetName = workbook.SheetNames[0];
      if (!firstSheetName) {
        setParsingError('The spreadsheet file has no sheets or data.');
        return;
      }

      const worksheet = workbook.Sheets[firstSheetName];
      const rawJson = xlsx.utils.sheet_to_json<any>(worksheet, { defval: null });

      if (rawJson.length === 0) {
        setParsingError('Spreadsheet contains zero candidate rows.');
        return;
      }

      const rows: RawCandidateRow[] = [];
      const seenEmails = new Map<string, number>();
      const seenPhones = new Map<string, number>();

      rawJson.forEach((row, idx) => {
        const rowNum = idx + 2; // Row number in spreadsheet (header is row 1)
        const rowErrors: string[] = [];

        // 1. Candidate ID / Code
        const rawCode = extractColumn(row, [
          'Candidate ID',
          'CandidateID',
          'Student ID',
          'StudentID',
          'Registration No',
          'RegistrationNo',
          'Reg No',
          'Roll No',
        ]);
        const candidateCode = rawCode ? String(rawCode).trim() : null;

        // 2. Candidate Name
        const rawName = extractColumn(row, ['Candidate Name', 'CandidateName', 'Student Name', 'Full Name', 'Name', 'Learner Name']);
        const name = rawName !== null && rawName !== undefined ? String(rawName).trim() : '';
        if (!name) {
          rowErrors.push('Candidate Name is required.');
        } else if (name.length < 2) {
          rowErrors.push('Candidate Name must have at least 2 characters.');
        }

        // 3. Email
        const rawEmail = extractColumn(row, ['Candidate Email', 'CandidateEmail', 'Email', 'Email Address', 'Email ID']);
        const email = rawEmail !== null && rawEmail !== undefined ? String(rawEmail).toLowerCase().trim() : '';
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!email) {
          rowErrors.push('Candidate Email is required.');
        } else if (!emailRegex.test(email)) {
          rowErrors.push(`Invalid email address format: "${email}".`);
        }

        // 4. Phone
        const rawPhone = extractColumn(row, ['Candidate Phone', 'CandidatePhone', 'Phone Number', 'Phone', 'Mobile Number', 'Mobile', 'Contact']);
        const phone = rawPhone !== null && rawPhone !== undefined ? String(rawPhone).trim() : '';
        const phoneDigits = phone.replace(/[^0-9]/g, '');
        if (!phone) {
          rowErrors.push('Candidate Phone Number is required.');
        } else if (phoneDigits.length < 10) {
          rowErrors.push(`Phone number must have at least 10 digits: "${phone}".`);
        }

        // 5. Date of Birth
        const rawDob = extractColumn(row, ['Date of Birth', 'DOB', 'Birth Date', 'BirthDate', 'DateOfBirth']);
        let dobStr: string | null = null;
        if (rawDob) {
          dobStr = String(rawDob).trim();
        }

        // 6. Training Completion Status
        const rawTraining = extractColumn(row, [
          'Training Completion Status',
          'Training Status',
          'Training Completed',
          'TrainingCompleted',
          'Training',
          'Course Completed',
          'Status of Training',
        ]);
        let isTrainingCompleted = true;
        let trainingStatusStr = 'COMPLETED';
        if (rawTraining !== null && rawTraining !== undefined) {
          const normTr = String(rawTraining).toLowerCase().trim();
          if (['incomplete', 'failed', 'false', 'no', 'n', 'pending', '0'].includes(normTr)) {
            isTrainingCompleted = false;
            trainingStatusStr = 'INCOMPLETE';
          } else if (['exempted', 'waived'].includes(normTr)) {
            isTrainingCompleted = true;
            trainingStatusStr = 'EXEMPTED';
          } else {
            isTrainingCompleted = true;
            trainingStatusStr = 'COMPLETED';
          }
        }

        // 7. Attendance
        const rawAttendance = extractColumn(row, [
          'Attendance Percentage',
          'Attendance %',
          'Attendance%',
          'Attendance',
          'AttendancePct',
          'Attendance_Percentage',
        ]);

        let parsedAttendance: number | null = null;
        if (rawAttendance === null || rawAttendance === undefined || String(rawAttendance).trim() === '') {
          rowErrors.push('Attendance is required.');
        } else {
          const cleanedAtt = String(rawAttendance).replace(/%/g, '').trim();
          const attNum = Number(cleanedAtt);

          if (isNaN(attNum)) {
            rowErrors.push(`Attendance must be a numeric value: "${rawAttendance}".`);
          } else if (attNum < 0 || attNum > 100) {
            rowErrors.push(`Attendance must be between 0 and 100 (provided: ${attNum}%).`);
          } else {
            parsedAttendance = attNum;
          }
        }

        // 8. Marks
        const rawTheory = extractColumn(row, ['Theory Marks', 'TheoryMarks', 'Theory Score', 'Theory', 'Theory Exam']);
        const rawPractical = extractColumn(row, ['Practical Marks', 'PracticalMarks', 'Practical Score', 'Practical', 'Practical Exam', 'Viva']);
        const rawTotal = extractColumn(row, ['Marks Obtained', 'Total Marks', 'MarksObtained', 'TotalMarks', 'Final Score', 'Score', 'Marks']);
        const rawMax = extractColumn(row, ['Maximum Marks', 'Max Marks', 'MaximumMarks', 'MaxMarks', 'Total Possible Marks', 'Out Of']);

        let parsedTheory: number | null = null;
        let parsedPractical: number | null = null;
        let parsedTotal: number | null = null;
        let parsedMax = 100;

        if (rawTheory !== null && rawTheory !== undefined && String(rawTheory).trim() !== '') {
          const th = Number(rawTheory);
          if (isNaN(th)) {
            rowErrors.push(`Theory marks must be a numeric value: "${rawTheory}".`);
          } else if (th < 0) {
            rowErrors.push('Theory marks cannot be negative.');
          } else {
            parsedTheory = th;
          }
        }

        if (rawPractical !== null && rawPractical !== undefined && String(rawPractical).trim() !== '') {
          const pr = Number(rawPractical);
          if (isNaN(pr)) {
            rowErrors.push(`Practical marks must be a numeric value: "${rawPractical}".`);
          } else if (pr < 0) {
            rowErrors.push('Practical marks cannot be negative.');
          } else {
            parsedPractical = pr;
          }
        }

        if (rawTotal !== null && rawTotal !== undefined && String(rawTotal).trim() !== '') {
          const tot = Number(rawTotal);
          if (isNaN(tot)) {
            rowErrors.push(`Total marks must be a numeric value: "${rawTotal}".`);
          } else if (tot < 0) {
            rowErrors.push('Total marks cannot be negative.');
          } else {
            parsedTotal = tot;
          }
        }

        if (parsedTotal === null && parsedTheory !== null) {
          parsedTotal = parsedTheory + (parsedPractical !== null ? parsedPractical : 0);
        }

        if (parsedTotal === null && parsedTheory === null && parsedPractical === null) {
          rowErrors.push('Assessment marks are required.');
        }

        if (rawMax !== null && rawMax !== undefined && String(rawMax).trim() !== '') {
          const m = Number(rawMax);
          if (!isNaN(m) && m > 0) parsedMax = m;
        }

        if (parsedTotal !== null && parsedTotal > parsedMax) {
          rowErrors.push(`Marks obtained (${parsedTotal}) cannot exceed Maximum Marks (${parsedMax}).`);
        }

        // 9. Duplicates check within batch
        if (email) {
          if (seenEmails.has(email)) {
            rowErrors.push(`Duplicate email detected in row ${seenEmails.get(email)}: "${email}".`);
          } else {
            seenEmails.set(email, rowNum);
          }
        }

        if (phoneDigits) {
          if (seenPhones.has(phoneDigits)) {
            rowErrors.push(`Duplicate phone number detected in row ${seenPhones.get(phoneDigits)}: "${phone}".`);
          } else {
            seenPhones.set(phoneDigits, rowNum);
          }
        }

        // 10. ELIGIBILITY EVALUATION
        const isSyntaxValid = rowErrors.length === 0;

        let eligibilityStatus: 'ELIGIBLE' | 'INELIGIBLE' | 'NOT_ASSESSED' = 'NOT_ASSESSED';
        let isEligible = false;
        const eligibilityReasons: string[] = [];
        const failureCategory = {
          training: false,
          attendance: false,
          theory: false,
          practical: false,
          overall: false,
        };
        let grade: string | null = null;

        if (isSyntaxValid) {
          const att = parsedAttendance !== null ? parsedAttendance : 0;
          const score = parsedTotal !== null ? parsedTotal : 0;

          if (!hasActiveCourseRule) {
            eligibilityReasons.push('Course rule version is missing or inactive in database. Automatic eligibility is denied.');
          }

          // Check Training Completion
          if (!isTrainingCompleted) {
            failureCategory.training = true;
            eligibilityReasons.push('Training incomplete or not certified.');
          }

          // Check Attendance
          if (minAttendance !== null && att < minAttendance) {
            failureCategory.attendance = true;
            eligibilityReasons.push(`Attendance (${att}%) is below minimum requirement (${minAttendance}%).`);
          }

          // Check Theory
          if (minTheoryMarks !== null && parsedTheory !== null && parsedTheory < minTheoryMarks) {
            failureCategory.theory = true;
            eligibilityReasons.push(`Theory score (${parsedTheory}) is below minimum passing marks (${minTheoryMarks}).`);
          }

          // Check Practical (if applicable)
          if (hasPractical) {
            if (parsedPractical === null) {
              failureCategory.practical = true;
              eligibilityReasons.push('Practical exam score is required for this course.');
            } else if (minPracticalMarks !== null && parsedPractical < minPracticalMarks) {
              failureCategory.practical = true;
              eligibilityReasons.push(`Practical score (${parsedPractical}) is below minimum passing marks (${minPracticalMarks}).`);
            }
          }

          // Check Overall Passing Marks
          if (minPassingMarks !== null && score < minPassingMarks) {
            failureCategory.overall = true;
            eligibilityReasons.push(`Total marks (${score}/${parsedMax}) below overall passing threshold (${minPassingMarks}).`);
          }

          if (eligibilityReasons.length > 0) {
            eligibilityStatus = 'INELIGIBLE';
            isEligible = false;
          } else {
            eligibilityStatus = 'ELIGIBLE';
            isEligible = true;
          }

          if (score >= 90) grade = 'A+';
          else if (score >= 80) grade = 'A';
          else if (score >= 70) grade = 'B+';
          else if (score >= 60) grade = 'B';
          else if (score >= minPassingMarks) grade = 'C';
          else grade = 'F';
        }

        rows.push({
          rowNumber: rowNum,
          candidateCode,
          candidateName: name || (rawName ? String(rawName) : 'Missing Name'),
          candidateEmail: email || (rawEmail ? String(rawEmail) : 'Missing Email'),
          candidatePhone: phone || (rawPhone ? String(rawPhone) : 'Missing Phone'),
          dob: dobStr,
          trainingCompleted: isTrainingCompleted,
          trainingCompletionStatus: trainingStatusStr,
          attendancePct: parsedAttendance !== null ? parsedAttendance : rawAttendance,
          theoryMarks: parsedTheory !== null ? parsedTheory : rawTheory,
          practicalMarks: parsedPractical !== null ? parsedPractical : rawPractical,
          totalMarks: parsedTotal !== null ? parsedTotal : rawTotal,
          maxMarks: parsedMax,
          syntaxStatus: isSyntaxValid ? 'VALID' : 'INVALID',
          eligibilityStatus,
          isEligible,
          rejectionReason: eligibilityReasons.length > 0 ? eligibilityReasons.join('; ') : null,
          grade,
          validationErrors: rowErrors,
          failureCategory,
        });
      });

      setParsedRows(rows);
      setParsingError(null);
      setServerResult(null);
    } catch (err: any) {
      setParsingError('Failed to parse spreadsheet: ' + err.message);
    }
  };

  const handleFileUpload = (file: File) => {
    if (!file) return;
    setSelectedFile(file);
    setFileName(file.name);

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const buffer = e.target?.result;
        const workbook = xlsx.read(buffer, { type: 'array', cellDates: true });
        processWorkbookData(workbook);
      } catch (err: any) {
        setParsingError('Error reading spreadsheet file: ' + err.message);
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileUpload(e.dataTransfer.files[0]);
    }
  };

  // Export current parsed preview report as Excel
  const exportPreviewReport = () => {
    if (parsedRows.length === 0) return;

    const exportData = parsedRows.map((r) => ({
      'Row Number': r.rowNumber,
      'Candidate ID': r.candidateCode || 'N/A',
      'Candidate Name': r.candidateName,
      'Candidate Email': r.candidateEmail,
      'Candidate Phone': r.candidatePhone,
      'Date of Birth': r.dob || 'N/A',
      'Training Status': r.trainingCompletionStatus || 'COMPLETED',
      'Attendance %': r.attendancePct !== null ? `${r.attendancePct}%` : 'Missing',
      'Theory Marks': r.theoryMarks ?? '-',
      'Practical Marks': r.practicalMarks ?? '-',
      'Total Marks': r.totalMarks ?? '-',
      'Maximum Marks': r.maxMarks || 100,
      'Data Syntax Status': r.syntaxStatus,
      'Course Eligibility Status': r.eligibilityStatus,
      'Syntax Validation Errors': r.validationErrors.join(' | ') || 'None',
      'Eligibility Failure Reasons': r.rejectionReason || 'None (Eligible)',
    }));

    const ws = xlsx.utils.json_to_sheet(exportData);
    const wb = xlsx.utils.book_new();
    xlsx.utils.book_append_sheet(wb, ws, 'Validation_Report');
    xlsx.writeFile(wb, `SkillPass_Preview_Report_Batch_${selectedBatch?.batchNumber || 'New'}.xlsx`);
  };

  // Submit all candidate batch data to backend (storing valid, ineligible, and invalid)
  const handleSubmitBatchData = async () => {
    if (!selectedBatchId) {
      setParsingError('Please select a target batch first.');
      return;
    }

    if (parsedRows.length === 0) {
      setParsingError('No candidate records found to submit.');
      return;
    }

    setSubmitting(true);
    setParsingError(null);

    try {
      let result;
      if (selectedFile) {
        // Upload the actual file directly to the backend
        result = await tcApi.uploadSpreadsheetFile(selectedBatchId, selectedFile);
      } else {
        // Fallback to structured upload (saving ALL rows)
        result = await tcApi.uploadCandidates(selectedBatchId, parsedRows, fileName || 'upload.csv');
      }

      setServerResult(result);
      setSubmitting(false);
    } catch (err: any) {
      setParsingError('Upload failed: ' + (err.response?.data?.error || err.message));
      setSubmitting(false);
    }
  };

  if (loadingBatches) {
    return <LoadingSpinner message="Loading batch registry and course rules..." size="lg" />;
  }

  const validCount = parsedRows.filter((r) => r.syntaxStatus === 'VALID').length;
  const invalidCount = parsedRows.filter((r) => r.syntaxStatus === 'INVALID').length;
  const eligibleCount = parsedRows.filter((r) => r.eligibilityStatus === 'ELIGIBLE').length;
  const ineligibleCount = parsedRows.filter((r) => r.eligibilityStatus === 'INELIGIBLE').length;

  const trainingFailures = parsedRows.filter((r) => r.failureCategory?.training).length;
  const attendanceFailures = parsedRows.filter((r) => r.failureCategory?.attendance).length;
  const theoryFailures = parsedRows.filter((r) => r.failureCategory?.theory).length;
  const practicalFailures = parsedRows.filter((r) => r.failureCategory?.practical).length;

  const filteredRows = parsedRows.filter((r) => {
    if (activeFilter === 'ELIGIBLE') return r.eligibilityStatus === 'ELIGIBLE';
    if (activeFilter === 'INELIGIBLE') return r.eligibilityStatus === 'INELIGIBLE';
    if (activeFilter === 'INVALID') return r.syntaxStatus === 'INVALID';
    return true;
  });

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-800">
        <div>
          <h1 className="text-xl font-bold text-white tracking-tight">Candidate Spreadsheet Upload & Preview</h1>
          <p className="text-xs text-slate-400">
            Automated verification engine with strict syntax checking, versioned course rules, and mixed eligibility classification.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {parsedRows.length > 0 && (
            <button
              onClick={exportPreviewReport}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors"
            >
              <FileDown className="w-3.5 h-3.5 text-indigo-400" />
              <span>Export Report (.xlsx)</span>
            </button>
          )}

          <button
            onClick={downloadSampleTemplate}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700 transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-indigo-400" />
            <span>Download Template CSV</span>
          </button>
        </div>
      </div>

      {/* Target Batch Selector */}
      <div className="p-5 rounded-xl bg-slate-900/60 border border-slate-800 space-y-3">
        <label className="block text-xs font-semibold text-slate-300 flex items-center gap-2">
          <Layers className="w-4 h-4 text-indigo-400" />
          <span>Target Cohort / Batch</span>
        </label>
        <select
          value={selectedBatchId}
          onChange={(e) => {
            setSelectedBatchId(e.target.value);
            setServerResult(null);
            if (parsedRows.length > 0 && selectedFile) {
              handleFileUpload(selectedFile);
            }
          }}
          className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-700/80 text-xs text-white focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
        >
          {batches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.batchNumber} - {b.name} ({b.courseTitle || b.courseCode}) [{b.status.replace(/_/g, ' ')}]
            </option>
          ))}
        </select>

        {selectedBatch && (
          hasActiveCourseRule ? (
            <div className="text-[11px] text-slate-400 flex flex-wrap gap-4 pt-1">
              <span><strong>Course:</strong> {selectedBatch.courseTitle}</span>
              <span><strong>Rule Version:</strong> <span className="text-indigo-400 font-bold">v{selectedCourse?.currentRuleVersion}</span></span>
              <span><strong>Min. Attendance:</strong> <span className="text-indigo-400 font-bold">{minAttendance}%</span></span>
              <span><strong>Min. Passing Marks:</strong> <span className="text-indigo-400 font-bold">{minPassingMarks}</span></span>
              <span><strong>Theory Min:</strong> <span className="text-indigo-400 font-bold">{minTheoryMarks ?? 'N/A'}</span></span>
              {hasPractical && <span><strong>Practical Min:</strong> <span className="text-indigo-400 font-bold">{minPracticalMarks ?? 'N/A'}</span></span>}
              <span><strong>Current Status:</strong> <span className="font-mono text-slate-300">{selectedBatch.status}</span></span>
            </div>
          ) : (
            <div className="p-2.5 rounded-lg bg-rose-950/40 border border-rose-800/60 text-rose-300 text-xs flex items-center gap-2 mt-2">
              <AlertCircle className="w-4 h-4 text-rose-400 flex-shrink-0" />
              <span>
                <strong>Configuration Error:</strong> Course "{selectedBatch.courseTitle}" does not have an active approved versioned rule configured in the database.
                Automatic eligibility evaluation is halted. Contact State Administrator to configure course rules.
              </span>
            </div>
          )
        )}
      </div>

      {/* Drag & Drop Upload Zone */}
      <div
        onDragEnter={handleDrag}
        onDragLeave={handleDrag}
        onDragOver={handleDrag}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        className={`p-8 rounded-xl border-2 border-dashed cursor-pointer text-center transition-all ${
          dragActive
            ? 'border-indigo-500 bg-indigo-950/20'
            : 'border-slate-800 bg-slate-900/30 hover:bg-slate-900/60 hover:border-slate-700'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx,.xls,.csv"
          className="hidden"
          onChange={(e) => {
            if (e.target.files && e.target.files[0]) {
              handleFileUpload(e.target.files[0]);
            }
          }}
        />
        <div className="w-12 h-12 rounded-full bg-slate-800 text-indigo-400 flex items-center justify-center mx-auto mb-3">
          <UploadCloud className="w-6 h-6" />
        </div>
        <div className="text-sm font-semibold text-white">
          {fileName ? fileName : 'Click or drag and drop your Excel (.xlsx, .xls) or CSV file here'}
        </div>
        <p className="text-xs text-slate-400 mt-1">
          Parses candidate identification, training status, attendance percentage, theory marks, and practical exam marks.
        </p>
      </div>

      {parsingError && (
        <div className="p-4 rounded-xl bg-rose-950/40 border border-rose-800/60 text-xs text-rose-300 flex items-center gap-3">
          <AlertCircle className="w-5 h-5 text-rose-400 flex-shrink-0" />
          <span>{parsingError}</span>
        </div>
      )}

      {/* Server Submission Success Card */}
      {serverResult && (
        <div className="p-5 rounded-xl bg-emerald-950/40 border border-emerald-800/60 text-xs text-emerald-200 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-emerald-300">
            <CheckCircle2 className="w-5 h-5" />
            <span>Candidate Data Successfully Ingested & Verified by Backend</span>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-center">
            <div className="p-2.5 rounded bg-emerald-950/60 border border-emerald-800/40">
              <div className="text-lg font-bold text-white">
                {serverResult.totalCandidates ?? serverResult.validCandidates ?? parsedRows.length}
              </div>
              <div className="text-[10px] text-emerald-400">Total Candidates Saved</div>
            </div>
            <div className="p-2.5 rounded bg-emerald-950/60 border border-emerald-800/40">
              <div className="text-lg font-bold text-emerald-300">
                {serverResult.eligibleCandidates ?? serverResult.passedCandidates ?? serverResult.passedCount}
              </div>
              <div className="text-[10px] text-emerald-400">Eligible for Certificate</div>
            </div>
            <div className="p-2.5 rounded bg-emerald-950/60 border border-emerald-800/40">
              <div className="text-lg font-bold text-amber-300">
                {serverResult.ineligibleCandidates ?? serverResult.ineligibleCount}
              </div>
              <div className="text-[10px] text-amber-400">Ineligible (Failed/Attendance)</div>
            </div>
            <div className="p-2.5 rounded bg-emerald-950/60 border border-emerald-800/40">
              <div className="text-lg font-bold text-rose-300">
                {serverResult.invalidCandidates ?? serverResult.invalidRecordsCount ?? 0}
              </div>
              <div className="text-[10px] text-rose-400">Invalid Records (Need Fix)</div>
            </div>
          </div>

          {(serverResult.invalidCandidates > 0 || (serverResult.invalidRecordsCount && serverResult.invalidRecordsCount > 0)) && (
            <div className="p-3 rounded-lg bg-amber-950/40 border border-amber-800/60 text-amber-200 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0" />
              <span>
                This batch contains invalid candidate records. You can correct them directly on the Batch Details page.
                Batch submission to the District Officer will remain locked until all invalid records are corrected.
              </span>
            </div>
          )}

          <div className="pt-2 flex justify-end">
            <Link
              to={`/tc/batches/${selectedBatchId}`}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white shadow"
            >
              <span>Go to Batch Details & Manage Candidates</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      )}

      {/* Candidate Data Preview Table */}
      {parsedRows.length > 0 && !serverResult && (
        <div className="space-y-4">
          {/* Summary Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800">
              <div className="text-xs text-slate-400">Total Uploaded</div>
              <div className="text-2xl font-bold text-white mt-1">{parsedRows.length}</div>
              <div className="text-[10px] text-slate-500 mt-1">Spreadsheet rows evaluated</div>
            </div>

            <div className="p-3.5 rounded-xl bg-indigo-950/30 border border-indigo-800/40">
              <div className="text-xs text-indigo-300">Eligible Candidates</div>
              <div className="text-2xl font-bold text-indigo-400 mt-1">{eligibleCount}</div>
              <div className="text-[10px] text-indigo-400/80 mt-1">Ready for certificate upon approval</div>
            </div>

            <div className="p-3.5 rounded-xl bg-amber-950/30 border border-amber-800/40">
              <div className="text-xs text-amber-300">Ineligible Candidates</div>
              <div className="text-2xl font-bold text-amber-400 mt-1">{ineligibleCount}</div>
              <div className="text-[10px] text-amber-400/80 mt-1">Preserved; 0 certificates issued</div>
            </div>

            <div className="p-3.5 rounded-xl bg-rose-950/30 border border-rose-800/40">
              <div className="text-xs text-rose-300">Invalid Records</div>
              <div className="text-2xl font-bold text-rose-400 mt-1">{invalidCount}</div>
              <div className="text-[10px] text-rose-400/80 mt-1">Blocks submission until resolved</div>
            </div>
          </div>

          {/* Ineligible Breakdown Tag bar (when ineligibles present) */}
          {ineligibleCount > 0 && (
            <div className="p-3 rounded-xl bg-slate-900/40 border border-slate-800 flex flex-wrap items-center gap-3 text-xs">
              <span className="text-slate-400 font-medium flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                <span>Eligibility Failures Breakdown:</span>
              </span>
              {trainingFailures > 0 && (
                <span className="px-2 py-0.5 rounded-md bg-amber-950/60 border border-amber-800/60 text-amber-300 text-[11px]">
                  Training Incomplete: <strong>{trainingFailures}</strong>
                </span>
              )}
              {attendanceFailures > 0 && (
                <span className="px-2 py-0.5 rounded-md bg-amber-950/60 border border-amber-800/60 text-amber-300 text-[11px]">
                  Attendance Below {minAttendance}%: <strong>{attendanceFailures}</strong>
                </span>
              )}
              {theoryFailures > 0 && (
                <span className="px-2 py-0.5 rounded-md bg-amber-950/60 border border-amber-800/60 text-amber-300 text-[11px]">
                  Theory Below {minTheoryMarks}: <strong>{theoryFailures}</strong>
                </span>
              )}
              {practicalFailures > 0 && (
                <span className="px-2 py-0.5 rounded-md bg-amber-950/60 border border-amber-800/60 text-amber-300 text-[11px]">
                  Practical Below {minPracticalMarks}: <strong>{practicalFailures}</strong>
                </span>
              )}
            </div>
          )}

          {/* Action and Filter Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-900/60 p-4 rounded-xl border border-slate-800">
            {/* Filter Tabs */}
            <div className="flex items-center gap-1 p-1 bg-slate-950 rounded-lg border border-slate-800">
              <button
                onClick={() => setActiveFilter('ALL')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                  activeFilter === 'ALL'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                All ({parsedRows.length})
              </button>
              <button
                onClick={() => setActiveFilter('ELIGIBLE')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                  activeFilter === 'ELIGIBLE'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Eligible ({eligibleCount})
              </button>
              <button
                onClick={() => setActiveFilter('INELIGIBLE')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                  activeFilter === 'INELIGIBLE'
                    ? 'bg-amber-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Ineligible ({ineligibleCount})
              </button>
              <button
                onClick={() => setActiveFilter('INVALID')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                  activeFilter === 'INVALID'
                    ? 'bg-rose-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Invalid ({invalidCount})
              </button>
            </div>

            {/* Commit Button */}
            <button
              onClick={handleSubmitBatchData}
              disabled={submitting || parsedRows.length === 0}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white shadow-sm shadow-indigo-600/30 transition-colors"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{submitting ? 'Committing Candidates...' : `Commit ${parsedRows.length} Candidates to Batch`}</span>
            </button>
          </div>

          {invalidCount > 0 && (
            <div className="p-3.5 rounded-xl bg-amber-950/20 border border-amber-800/40 text-xs text-amber-300 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
              <div>
                <strong>Notice:</strong> This spreadsheet contains <strong>{invalidCount} invalid records</strong> (missing fields or formatting errors).
                You can commit the batch now to save all records into the database. You will then be able to correct the invalid records directly on the Batch Details page.
                Batch submission to the District Officer will remain blocked until all invalid records are resolved.
              </div>
            </div>
          )}

          {/* Candidate Table */}
          <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/40">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-800 bg-slate-900/80 text-[11px] uppercase tracking-wider text-slate-400">
                  <th className="py-2.5 px-3">Excel Row</th>
                  <th className="py-2.5 px-3">Candidate Info</th>
                  <th className="py-2.5 px-3 text-center">Training</th>
                  <th className="py-2.5 px-3 text-center">Attendance %</th>
                  <th className="py-2.5 px-3 text-center">Theory</th>
                  <th className="py-2.5 px-3 text-center">Practical</th>
                  <th className="py-2.5 px-3 text-center">Total Marks</th>
                  <th className="py-2.5 px-3 text-center">Syntax Status</th>
                  <th className="py-2.5 px-3 text-center">Course Eligibility</th>
                  <th className="py-2.5 px-3">Validation Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/50">
                {filteredRows.map((row) => (
                  <tr
                    key={row.rowNumber}
                    className={`transition-colors ${
                      row.syntaxStatus === 'INVALID'
                        ? 'bg-rose-950/20 hover:bg-rose-950/30'
                        : row.eligibilityStatus === 'INELIGIBLE'
                        ? 'bg-amber-950/10 hover:bg-slate-800/30'
                        : 'hover:bg-slate-800/30'
                    }`}
                  >
                    <td className="py-2.5 px-3 font-mono font-bold text-slate-400">
                      Row {row.rowNumber}
                    </td>

                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-white">{row.candidateName}</div>
                      <div className="text-[10px] font-mono text-slate-400">
                        {row.candidateEmail} &bull; {row.candidatePhone}
                      </div>
                      {row.candidateCode && (
                        <div className="text-[10px] font-mono text-indigo-400">ID: {row.candidateCode}</div>
                      )}
                    </td>

                    <td className="py-2.5 px-3 text-center font-mono">
                      {row.trainingCompleted ? (
                        <span className="text-emerald-400 text-[11px] font-semibold">Completed</span>
                      ) : (
                        <span className="text-amber-400 text-[11px] font-semibold">Incomplete</span>
                      )}
                    </td>

                    <td className="py-2.5 px-3 text-center font-mono">
                      {row.attendancePct !== null && row.attendancePct !== undefined ? (
                        <span
                          className={`font-semibold ${
                            Number(row.attendancePct) >= minAttendance
                              ? 'text-slate-200'
                              : Number(row.attendancePct) >= 0 && Number(row.attendancePct) <= 100
                              ? 'text-amber-400'
                              : 'text-rose-400 font-bold'
                          }`}
                        >
                          {row.attendancePct}%
                        </span>
                      ) : (
                        <span className="text-rose-400 italic text-[10px]">Missing</span>
                      )}
                    </td>

                    <td className="py-2.5 px-3 text-center font-mono text-slate-300">
                      {row.theoryMarks !== null && row.theoryMarks !== undefined ? (
                        <span className={Number(row.theoryMarks) < minTheoryMarks ? 'text-amber-400 font-semibold' : ''}>
                          {row.theoryMarks}
                        </span>
                      ) : '-'}
                    </td>

                    <td className="py-2.5 px-3 text-center font-mono text-slate-300">
                      {row.practicalMarks !== null && row.practicalMarks !== undefined ? (
                        <span className={Number(row.practicalMarks) < minPracticalMarks ? 'text-amber-400 font-semibold' : ''}>
                          {row.practicalMarks}
                        </span>
                      ) : '-'}
                    </td>

                    <td className="py-2.5 px-3 text-center font-mono font-bold text-white">
                      {row.totalMarks !== null && row.totalMarks !== undefined ? (
                        <span>{row.totalMarks} <span className="text-[10px] text-slate-400 font-normal">/ {row.maxMarks || 100}</span></span>
                      ) : (
                        <span className="text-rose-400 italic text-[10px]">Missing</span>
                      )}
                    </td>

                    {/* Syntax Status Pill */}
                    <td className="py-2.5 px-3 text-center">
                      {row.syntaxStatus === 'VALID' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-emerald-950/80 text-emerald-300 border border-emerald-800/80">
                          <Check className="w-3 h-3" /> VALID
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-rose-950/80 text-rose-300 border border-rose-800/80">
                          <XCircle className="w-3 h-3" /> INVALID
                        </span>
                      )}
                    </td>

                    {/* Eligibility Status Pill */}
                    <td className="py-2.5 px-3 text-center">
                      {row.eligibilityStatus === 'ELIGIBLE' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-indigo-950/80 text-indigo-300 border border-indigo-800/80">
                          <CheckCircle2 className="w-3 h-3" /> ELIGIBLE
                        </span>
                      ) : row.eligibilityStatus === 'INELIGIBLE' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-amber-950/80 text-amber-300 border border-amber-800/80">
                          <AlertTriangle className="w-3 h-3" /> INELIGIBLE
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-medium uppercase bg-slate-800 text-slate-400">
                          NOT ASSESSED
                        </span>
                      )}
                    </td>

                    {/* Validation Details */}
                    <td className="py-2.5 px-3">
                      {row.validationErrors.length > 0 ? (
                        <div className="space-y-0.5">
                          {row.validationErrors.map((err, eIdx) => (
                            <div key={eIdx} className="text-[10px] text-rose-300 font-medium flex items-start gap-1">
                              <span className="text-rose-400 mt-0.5">&bull;</span>
                              <span>{err}</span>
                            </div>
                          ))}
                        </div>
                      ) : row.rejectionReason ? (
                        <div className="text-[10px] text-amber-300/90 font-medium">
                          {row.rejectionReason}
                        </div>
                      ) : (
                        <span className="text-[10px] text-emerald-400 font-medium">Ready for issuance</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
