export type BatchStatus =
  | 'DRAFT'
  | 'DATA_UPLOADED'
  | 'UNDER_QUALITY_REVIEW'
  | 'QUALITY_REJECTED'
  | 'QUALITY_APPROVED'
  | 'UNDER_DISTRICT_REVIEW'
  | 'DISTRICT_REJECTED'
  | 'APPROVED_FOR_ISSUANCE'
  | 'CERTIFICATES_GENERATING'
  | 'COMPLETED';

export type CandidateBatchStatus =
  | 'ENROLLED'
  | 'ATTENDANCE_FAILED'
  | 'EXAM_FAILED'
  | 'ELIGIBLE_FOR_CERTIFICATE'
  | 'CERTIFIED'
  | 'REJECTED';

export interface Course {
  id: string;
  code: string;
  title: string;
  description?: string;
  level: string;
  durationHours: number;
  minPassingMarks: number;
  minAttendancePct: number;
  hasPractical: boolean;
}

export interface District {
  id: string;
  name: string;
  code: string;
  state: string;
}

export interface BatchCandidate {
  id: string;
  batchId: string;
  candidateCode?: string;
  candidateName: string;
  candidateEmail: string;
  candidatePhone: string;
  dob?: string;
  attendancePct: number;
  theoryMarks?: number;
  practicalMarks?: number;
  totalMarks: number;
  maxMarks?: number;
  grade?: string;
  status: CandidateBatchStatus;
  isApproved: boolean;
  rejectionReason?: string;
  rowNumber?: number;
  trainingCompleted?: boolean;
  trainingCompletionStatus?: string;
  dataValidationStatus?: 'VALID' | 'INVALID';
  trainingEligibility?: string;
  attendanceEligibility?: string;
  theoryEligibility?: string;
  practicalEligibility?: string;
  finalEligibility?: 'ELIGIBLE' | 'INELIGIBLE' | 'INVALID';
  failureReasons?: string[];
  createdAt?: string;
}

export interface ApprovalHistoryItem {
  id: string;
  fromStatus: BatchStatus;
  toStatus: BatchStatus;
  action: string;
  remarks?: string;
  createdAt: string;
  reviewer?: {
    fullName: string;
    email: string;
  };
}

export interface Batch {
  id: string;
  batchNumber: string;
  name: string;
  branchId?: string;
  branchName?: string;
  branchCode?: string;
  branch?: {
    id: string;
    name: string;
    code: string;
    city?: string;
  };
  courseTitle?: string;
  courseCode?: string;
  startDate: string;
  endDate: string;
  description?: string;
  status: BatchStatus;
  totalCandidates: number;
  passedCandidates: number;
  ineligibleCandidates: number;
  invalidCandidates?: number;
  latestRemarks?: string | null;
  createdAt?: string;
  updatedAt?: string;
  course?: Course;
  candidates?: BatchCandidate[];
  approvalHistory?: ApprovalHistoryItem[];
  trainingCentre?: {
    name: string;
    code: string;
    district?: {
      name: string;
    };
  };
}

export interface DashboardStats {
  totalBranches?: number;
  totalBatches: number;
  draftBatches: number;
  pendingApprovals: number;
  returnedBatches: number;
  approvedBatches: number;
  totalCandidates: number;
  candidatesEligible?: number;
  eligibleCandidates?: number;
  candidatesIneligible?: number;
  ineligibleCandidates?: number;
  candidatesInvalid?: number;
  invalidCandidates?: number;
}

export interface DashboardData {
  stats: DashboardStats;
  branches?: Array<{
    id: string;
    name: string;
    code: string;
    city?: string;
    totalBatches: number;
    totalCandidates: number;
    eligibleCandidates: number;
    ineligibleCandidates: number;
    invalidCandidates: number;
    approvedBatches: number;
    pendingBatches: number;
  }>;
  recentBatches: Batch[];
  recentActivity: Array<{
    id: string;
    batchName: string;
    batchNumber: string;
    action: string;
    fromStatus: BatchStatus;
    toStatus: BatchStatus;
    remarks: string | null;
    createdAt: string;
  }>;
}

export interface TrainingCentreProfile {
  user: {
    id: string;
    fullName: string;
    email: string;
    role: string;
  };
  trainingCentre: {
    id: string;
    name: string;
    code: string;
    district: string;
    districtCode: string;
    address: string;
    accreditationNo: string;
    contactEmail: string;
    contactPhone: string;
  };
}

export interface RawCandidateRow {
  rowNumber: number;
  candidateCode?: string | null;
  candidateName: string;
  candidateEmail: string;
  candidatePhone: string;
  dob?: string | null;
  trainingCompleted?: boolean;
  trainingCompletionStatus?: string | null;
  attendancePct: number | string | null;
  theoryMarks: number | string | null;
  practicalMarks: number | string | null;
  totalMarks: number | string | null;
  maxMarks?: number | string | null;
  syntaxStatus: 'VALID' | 'INVALID';
  eligibilityStatus: 'ELIGIBLE' | 'INELIGIBLE' | 'NOT_ASSESSED';
  isEligible?: boolean;
  rejectionReason?: string | null;
  grade?: string | null;
  validationErrors: string[];
  failureCategory?: {
    training?: boolean;
    attendance?: boolean;
    theory?: boolean;
    practical?: boolean;
    overall?: boolean;
  };
}

