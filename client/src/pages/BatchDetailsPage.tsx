import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  Building2,
  Users,
  CheckCircle2,
  AlertTriangle,
  Send,
  UploadCloud,
  FileText,
  Clock,
  ShieldCheck,
  ShieldAlert,
  Download,
  RefreshCw,
  Edit,
  X,
  History,
  BookOpen,
  Check,
} from 'lucide-react';
import { tcApi } from '../services/api';
import { Batch, BatchCandidate } from '../types';
import { StatusBadge } from '../components/common/StatusBadge';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { ErrorMessage } from '../components/common/ErrorMessage';

export const BatchDetailsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [batch, setBatch] = useState<Batch | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Filter state for candidates
  const [candidateFilter, setCandidateFilter] = useState<'ALL' | 'ELIGIBLE' | 'INELIGIBLE' | 'INVALID'>('ALL');

  // Actions state
  const [revalidating, setRevalidating] = useState<boolean>(false);
  const [downloadingReport, setDownloadingReport] = useState<boolean>(false);
  const [submittingReview, setSubmittingReview] = useState<boolean>(false);
  const [submitRemarks, setSubmitRemarks] = useState<string>('');
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // Active tab
  const [activeTab, setActiveTab] = useState<'candidates' | 'timeline' | 'history'>('candidates');
  const [validationHistory, setValidationHistory] = useState<any[]>([]);
  const [loadingHistory, setLoadingHistory] = useState<boolean>(false);

  // Inline Candidate Edit Modal
  const [editingCandidate, setEditingCandidate] = useState<BatchCandidate | null>(null);
  const [editForm, setEditForm] = useState({
    candidateName: '',
    candidateEmail: '',
    candidatePhone: '',
    dob: '',
    candidateCode: '',
  });
  const [savingEdit, setSavingEdit] = useState<boolean>(false);

  const fetchBatch = () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    tcApi
      .getBatchDetails(id)
      .then((data) => {
        setBatch(data);
        setLoading(false);
      })
      .catch((err) => {
        setError(err.message);
        setLoading(false);
      });
  };

  useEffect(() => {
    fetchBatch();
  }, [id]);

  const fetchHistory = async () => {
    if (!id) return;
    try {
      setLoadingHistory(true);
      const hist = await tcApi.getValidationHistory(id);
      setValidationHistory(hist || []);
    } catch (err) {
      console.error('Failed to load validation history:', err);
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleRevalidate = async () => {
    if (!id) return;
    try {
      setRevalidating(true);
      setActionSuccess(null);
      const res = await tcApi.revalidateBatch(id);
      setActionSuccess(
        `Batch re-validation complete: ${res.eligibleCandidates} eligible, ${res.ineligibleCandidates} ineligible, ${res.invalidCandidates} invalid.`
      );
      fetchBatch();
    } catch (err: any) {
      alert('Re-validation failed: ' + err.message);
    } finally {
      setRevalidating(false);
    }
  };

  const handleDownloadReport = async () => {
    if (!id || !batch) return;
    try {
      setDownloadingReport(true);
      await tcApi.downloadValidationReport(id, batch.batchNumber);
    } catch (err: any) {
      alert('Failed to download validation report: ' + err.message);
    } finally {
      setDownloadingReport(false);
    }
  };

  const handleOpenEdit = (cand: BatchCandidate) => {
    setEditingCandidate(cand);
    setEditForm({
      candidateName: cand.candidateName || '',
      candidateEmail: cand.candidateEmail || '',
      candidatePhone: cand.candidatePhone || '',
      dob: cand.dob ? String(cand.dob).slice(0, 10) : '',
      candidateCode: cand.candidateCode || '',
    });
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || !editingCandidate) return;
    try {
      setSavingEdit(true);
      await tcApi.updateCandidate(id, editingCandidate.id, editForm);
      setEditingCandidate(null);
      fetchBatch();
    } catch (err: any) {
      alert(err.message || 'Failed to update candidate record');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleSubmitForReview = async () => {
    if (!id || !batch) return;
    if (batch.candidates && batch.candidates.length === 0) {
      alert('Please upload candidate data before submitting this batch.');
      return;
    }

    if (batch.invalidCandidates && batch.invalidCandidates > 0) {
      alert(
        `Cannot submit batch with ${batch.invalidCandidates} invalid records. Please correct the invalid records before submission.`
      );
      return;
    }

    setSubmittingReview(true);
    setActionSuccess(null);

    try {
      const res = await tcApi.submitBatch(id, submitRemarks || undefined);
      setActionSuccess('Batch successfully submitted for district officer quality inspection.');
      setSubmitRemarks('');
      fetchBatch();
    } catch (err: any) {
      alert('Submission failed: ' + err.message);
    } finally {
      setSubmittingReview(false);
    }
  };

  if (loading) return <LoadingSpinner message="Fetching batch details and candidate validation records..." size="lg" />;
  if (error) return <ErrorMessage message={error} onRetry={fetchBatch} />;
  if (!batch) return null;

  const isReturned = batch.status === 'QUALITY_REJECTED' || batch.status === 'DISTRICT_REJECTED';
  const isDraft = batch.status === 'DRAFT' || batch.status === 'DATA_UPLOADED';
  const canEditOrUpload = isDraft || isReturned;

  const allCandidates = batch.candidates || [];
  const eligibleCandidates = allCandidates.filter((c) => c.finalEligibility === 'ELIGIBLE' || c.isApproved);
  const ineligibleCandidates = allCandidates.filter(
    (c) => c.finalEligibility === 'INELIGIBLE' || (!c.isApproved && c.dataValidationStatus !== 'INVALID')
  );
  const invalidCandidatesList = allCandidates.filter(
    (c) => c.finalEligibility === 'INVALID' || c.dataValidationStatus === 'INVALID'
  );

  // Failure category breakdown
  const trainingFailuresCount = allCandidates.filter((c) => c.trainingEligibility === 'FAILED').length;
  const attendanceFailuresCount = allCandidates.filter((c) => c.attendanceEligibility === 'FAILED').length;
  const theoryFailuresCount = allCandidates.filter((c) => c.theoryEligibility === 'FAILED').length;
  const practicalFailuresCount = allCandidates.filter((c) => c.practicalEligibility === 'FAILED').length;

  // Filtered list according to tab filter
  const displayedCandidates = allCandidates.filter((c) => {
    if (candidateFilter === 'ELIGIBLE') return c.finalEligibility === 'ELIGIBLE' || c.isApproved;
    if (candidateFilter === 'INELIGIBLE')
      return c.finalEligibility === 'INELIGIBLE' || (!c.isApproved && c.dataValidationStatus !== 'INVALID');
    if (candidateFilter === 'INVALID')
      return c.finalEligibility === 'INVALID' || c.dataValidationStatus === 'INVALID';
    return true;
  });

  const latestRejectionHistory = batch.approvalHistory?.find(
    (h) => h.toStatus === 'QUALITY_REJECTED' || h.toStatus === 'DISTRICT_REJECTED'
  );

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Top Breadcrumb & Action Row */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <Link
            to="/tc/batches"
            className="p-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl font-bold text-white tracking-tight">{batch.name}</h1>
              <StatusBadge status={batch.status} size="sm" />
              {batch.branch && (
                <span className="inline-flex items-center text-xs px-2 py-0.5 rounded bg-violet-950/80 text-violet-300 border border-violet-700/60 font-semibold">
                  Branch: {batch.branch.name} ({batch.branch.code})
                </span>
              )}
            </div>
            <p className="text-xs font-mono text-indigo-400 mt-0.5">{batch.batchNumber}</p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Download Excel Validation Report */}
          {allCandidates.length > 0 && (
            <button
              onClick={handleDownloadReport}
              disabled={downloadingReport}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors"
              title="Export complete validation results to Excel"
            >
              <Download className="w-3.5 h-3.5 text-emerald-400" />
              <span>{downloadingReport ? 'Exporting...' : 'Export Validation Excel'}</span>
            </button>
          )}

          {/* Re-validate */}
          {canEditOrUpload && allCandidates.length > 0 && (
            <button
              onClick={handleRevalidate}
              disabled={revalidating}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-indigo-300 border border-indigo-500/30 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${revalidating ? 'animate-spin' : ''}`} />
              <span>{revalidating ? 'Revalidating...' : 'Revalidate Candidates'}</span>
            </button>
          )}

          {/* Upload / Replace Candidates */}
          {canEditOrUpload && (
            <Link
              to={`/tc/batches/upload?batchId=${batch.id}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors"
            >
              <UploadCloud className="w-3.5 h-3.5 text-indigo-400" />
              <span>{allCandidates.length > 0 ? 'Replace Candidates' : 'Upload Candidates'}</span>
            </Link>
          )}

          {/* Submit Batch */}
          {canEditOrUpload && allCandidates.length > 0 && (
            <button
              onClick={handleSubmitForReview}
              disabled={submittingReview || (batch.invalidCandidates !== undefined && batch.invalidCandidates > 0)}
              className="inline-flex items-center gap-2 px-4 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white shadow-sm shadow-indigo-600/30 transition-colors"
            >
              <Send className="w-3.5 h-3.5" />
              <span>
                {submittingReview
                  ? 'Submitting...'
                  : isReturned
                  ? 'Resubmit Batch for Review'
                  : 'Submit for Quality Review'}
              </span>
            </button>
          )}
        </div>
      </div>

      {actionSuccess && (
        <div className="p-4 rounded-xl bg-emerald-950/40 border border-emerald-800/60 text-xs text-emerald-300 flex items-center gap-3">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 flex-shrink-0" />
          <span>{actionSuccess}</span>
        </div>
      )}

      {/* Prominent Officer Remarks Alert */}
      {isReturned && latestRejectionHistory && (
        <div className="p-4 rounded-xl bg-rose-950/40 border border-rose-800/60 text-rose-200 space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-bold text-rose-300 uppercase tracking-wider">
            <ShieldAlert className="w-4 h-4 text-rose-400" />
            <span>Inspection Return Remarks from Verification Officer</span>
          </div>
          <p className="text-xs text-rose-100 bg-rose-950/60 p-3 rounded-lg border border-rose-900/60 italic">
            "{latestRejectionHistory.remarks || 'No detailed remark specified.'}"
          </p>
        </div>
      )}

      {/* Primary Classification Counters Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800">
          <div className="text-xs text-slate-400 mb-1 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-indigo-400" />
            <span>Total Uploaded</span>
          </div>
          <div className="text-2xl font-bold text-white">{batch.totalCandidates}</div>
          <div className="text-[10px] text-slate-400 mt-1">Full Ingested Records</div>
        </div>

        <div className="p-4 rounded-xl bg-slate-900/60 border border-emerald-500/30 bg-emerald-500/5">
          <div className="text-xs text-emerald-400 font-semibold mb-1 flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Eligible Candidates</span>
          </div>
          <div className="text-2xl font-bold text-emerald-300">{batch.passedCandidates}</div>
          <div className="text-[10px] text-emerald-400/80 mt-1">Passed Rules & Assessment</div>
        </div>

        <div className="p-4 rounded-xl bg-slate-900/60 border border-amber-500/30 bg-amber-500/5">
          <div className="text-xs text-amber-400 font-semibold mb-1 flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>Ineligible Candidates</span>
          </div>
          <div className="text-2xl font-bold text-amber-300">{batch.ineligibleCandidates}</div>
          <div className="text-[10px] text-amber-400/80 mt-1">Retained / Zero Certificate</div>
        </div>

        <div
          className={`p-4 rounded-xl border ${
            batch.invalidCandidates && batch.invalidCandidates > 0
              ? 'bg-rose-500/10 border-rose-500/40 text-rose-300'
              : 'bg-slate-900/60 border-slate-800 text-slate-400'
          }`}
        >
          <div className="text-xs font-semibold mb-1 flex items-center gap-1.5">
            <ShieldAlert className="w-3.5 h-3.5 text-rose-400" />
            <span>Invalid Data Records</span>
          </div>
          <div className="text-2xl font-bold text-white">{batch.invalidCandidates ?? 0}</div>
          <div className="text-[10px] mt-1">
            {batch.invalidCandidates && batch.invalidCandidates > 0
              ? 'Blocks submission until corrected'
              : 'Zero syntax errors detected'}
          </div>
        </div>
      </div>

      {/* Failure Category Breakdown */}
      <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 text-xs">
        <div className="font-semibold text-slate-300 mb-2">Failure Category Breakdown:</div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-[11px] font-mono">
          <div className="p-2 rounded-lg bg-slate-900 border border-slate-800 flex justify-between items-center">
            <span className="text-slate-400">Training Incomplete:</span>
            <span className={trainingFailuresCount > 0 ? 'text-rose-400 font-bold' : 'text-slate-500'}>
              {trainingFailuresCount}
            </span>
          </div>
          <div className="p-2 rounded-lg bg-slate-900 border border-slate-800 flex justify-between items-center">
            <span className="text-slate-400">Attendance Failed:</span>
            <span className={attendanceFailuresCount > 0 ? 'text-amber-400 font-bold' : 'text-slate-500'}>
              {attendanceFailuresCount}
            </span>
          </div>
          <div className="p-2 rounded-lg bg-slate-900 border border-slate-800 flex justify-between items-center">
            <span className="text-slate-400">Theory Failed:</span>
            <span className={theoryFailuresCount > 0 ? 'text-amber-400 font-bold' : 'text-slate-500'}>
              {theoryFailuresCount}
            </span>
          </div>
          <div className="p-2 rounded-lg bg-slate-900 border border-slate-800 flex justify-between items-center">
            <span className="text-slate-400">Practical Failed:</span>
            <span className={practicalFailuresCount > 0 ? 'text-amber-400 font-bold' : 'text-slate-500'}>
              {practicalFailuresCount}
            </span>
          </div>
        </div>
      </div>

      {/* Tabs Header */}
      <div className="border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <button
            onClick={() => setActiveTab('candidates')}
            className={`pb-3 text-xs font-semibold transition-all relative ${
              activeTab === 'candidates'
                ? 'text-indigo-400 border-b-2 border-indigo-500'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Candidate Validation Records ({allCandidates.length})
          </button>
          <button
            onClick={() => setActiveTab('timeline')}
            className={`pb-3 text-xs font-semibold transition-all relative ${
              activeTab === 'timeline'
                ? 'text-indigo-400 border-b-2 border-indigo-500'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Approval Timeline ({batch.approvalHistory?.length || 0})
          </button>
          <button
            onClick={() => {
              setActiveTab('history');
              fetchHistory();
            }}
            className={`pb-3 text-xs font-semibold transition-all relative ${
              activeTab === 'history'
                ? 'text-indigo-400 border-b-2 border-indigo-500'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Validation Audit History
          </button>
        </div>

        {/* Candidate Filter Pills when on candidates tab */}
        {activeTab === 'candidates' && allCandidates.length > 0 && (
          <div className="flex gap-1 pb-2">
            <button
              onClick={() => setCandidateFilter('ALL')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                candidateFilter === 'ALL' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              All ({allCandidates.length})
            </button>
            <button
              onClick={() => setCandidateFilter('ELIGIBLE')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                candidateFilter === 'ELIGIBLE'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-800 text-emerald-400 hover:bg-slate-700'
              }`}
            >
              Eligible ({eligibleCandidates.length})
            </button>
            <button
              onClick={() => setCandidateFilter('INELIGIBLE')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                candidateFilter === 'INELIGIBLE'
                  ? 'bg-amber-600 text-white'
                  : 'bg-slate-800 text-amber-400 hover:bg-slate-700'
              }`}
            >
              Ineligible ({ineligibleCandidates.length})
            </button>
            <button
              onClick={() => setCandidateFilter('INVALID')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                candidateFilter === 'INVALID'
                  ? 'bg-rose-600 text-white'
                  : 'bg-slate-800 text-rose-400 hover:bg-slate-700'
              }`}
            >
              Invalid ({invalidCandidatesList.length})
            </button>
          </div>
        )}
      </div>

      {/* TAB 1: Candidates Table */}
      {activeTab === 'candidates' && (
        <div className="space-y-4">
          {displayedCandidates.length === 0 ? (
            <div className="text-center py-12 p-6 rounded-xl border border-dashed border-slate-800 bg-slate-900/30">
              <Users className="w-10 h-10 text-slate-400 mx-auto mb-3" />
              <h3 className="text-sm font-semibold text-white">No Candidate Records in this Category</h3>
              <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                No candidates match the filter "{candidateFilter}".
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/40">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 bg-slate-900/80 text-[11px] uppercase tracking-wider text-slate-400">
                    <th className="py-2.5 px-3">#</th>
                    <th className="py-2.5 px-3">Candidate Info</th>
                    <th className="py-2.5 px-3 text-center">Training</th>
                    <th className="py-2.5 px-3 text-center">Attendance %</th>
                    <th className="py-2.5 px-3 text-center">Theory</th>
                    <th className="py-2.5 px-3 text-center">Practical</th>
                    <th className="py-2.5 px-3 text-center">Total</th>
                    <th className="py-2.5 px-3">Classification & Reasons</th>
                    {canEditOrUpload && <th className="py-2.5 px-3 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/50">
                  {displayedCandidates.map((cand, idx) => {
                    const isInvalid = cand.finalEligibility === 'INVALID' || cand.dataValidationStatus === 'INVALID';
                    const isEligible = cand.finalEligibility === 'ELIGIBLE' || cand.isApproved;

                    return (
                      <tr key={cand.id} className="hover:bg-slate-800/30 transition-colors">
                        <td className="py-2.5 px-3 font-mono text-slate-400">{cand.rowNumber || idx + 1}</td>
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-white">{cand.candidateName}</div>
                          <div className="text-[10px] font-mono text-slate-400">
                            {cand.candidateEmail} &bull; {cand.candidatePhone || 'No Phone'}
                          </div>
                          {cand.candidateCode && (
                            <div className="text-[9px] font-mono text-indigo-400">ID: {cand.candidateCode}</div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center font-mono">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              cand.trainingEligibility === 'FAILED'
                                ? 'bg-rose-500/10 text-rose-400'
                                : 'bg-slate-800 text-slate-300'
                            }`}
                          >
                            {cand.trainingCompletionStatus || 'COMPLETED'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-center font-mono">
                          <span
                            className={
                              cand.attendancePct !== null && Number(cand.attendancePct) >= 75
                                ? 'text-slate-200'
                                : 'text-amber-400 font-bold'
                            }
                          >
                            {cand.attendancePct !== null ? `${cand.attendancePct}%` : '-'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-center font-mono text-slate-300">
                          {cand.theoryMarks ?? '-'}
                        </td>
                        <td className="py-2.5 px-3 text-center font-mono text-slate-300">
                          {cand.practicalMarks ?? '-'}
                        </td>
                        <td className="py-2.5 px-3 text-center font-mono font-bold text-white">
                          {cand.totalMarks ?? '-'}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-1.5 mb-1">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                                isInvalid
                                  ? 'bg-purple-500/10 text-purple-400 border-purple-500/30'
                                  : isEligible
                                  ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                                  : 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                              }`}
                            >
                              {cand.finalEligibility || (isEligible ? 'ELIGIBLE' : 'INELIGIBLE')}
                            </span>
                          </div>
                          {cand.rejectionReason && (
                            <div
                              className={`text-[10px] p-1.5 rounded border max-w-sm ${
                                isInvalid
                                  ? 'bg-purple-950/30 border-purple-900/40 text-purple-300'
                                  : 'bg-rose-950/30 border-rose-900/40 text-rose-300'
                              }`}
                            >
                              {cand.rejectionReason}
                            </div>
                          )}
                        </td>
                        {canEditOrUpload && (
                          <td className="py-2.5 px-3 text-right">
                            <button
                              onClick={() => handleOpenEdit(cand)}
                              className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-[10px] inline-flex items-center gap-1 transition-colors"
                              title="Correct candidate record"
                            >
                              <Edit className="w-3 h-3" /> Correct
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Approval Timeline */}
      {activeTab === 'timeline' && (
        <div className="p-6 rounded-xl bg-slate-900/60 border border-slate-800 space-y-6">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Clock className="w-4 h-4 text-indigo-400" />
            <span>Audit Trail & Workflow History</span>
          </h3>

          {!batch.approvalHistory || batch.approvalHistory.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">No approval events recorded for this batch yet.</p>
          ) : (
            <div className="relative pl-6 space-y-6 border-l-2 border-slate-800">
              {batch.approvalHistory.map((item) => (
                <div key={item.id} className="relative text-xs">
                  <div
                    className={`absolute -left-[31px] top-0 w-3 h-3 rounded-full border-2 border-slate-900 ${
                      item.action.includes('REJECT')
                        ? 'bg-rose-500'
                        : item.action.includes('APPROVE')
                        ? 'bg-emerald-500'
                        : 'bg-indigo-500'
                    }`}
                  />
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white">{item.action.replace(/_/g, ' ')}</span>
                    <span className="text-[11px] font-mono text-slate-400">
                      {new Date(item.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <div className="text-[11px] text-indigo-400 font-medium mt-0.5">
                    Transition: <span className="text-slate-400">{item.fromStatus}</span> &rarr;{' '}
                    <span className="text-slate-200">{item.toStatus}</span>
                  </div>
                  {item.reviewer && (
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      Officer: <span className="text-slate-300">{item.reviewer.fullName}</span> ({item.reviewer.email})
                    </div>
                  )}
                  {item.remarks && (
                    <div className="mt-2 text-xs text-slate-200 bg-slate-950/80 p-3 rounded-lg border border-slate-800 italic">
                      "{item.remarks}"
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Validation Audit History */}
      {activeTab === 'history' && (
        <div className="p-6 rounded-xl bg-slate-900/60 border border-slate-800 space-y-4">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <History className="w-4 h-4 text-purple-400" />
            <span>Preserved Validation Attempts Timeline</span>
          </h3>

          {loadingHistory ? (
            <LoadingSpinner message="Fetching validation history..." />
          ) : validationHistory.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">No validation history snapshots found.</p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-950/60">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-900 text-slate-400 font-semibold border-b border-slate-800 text-[10px] uppercase">
                  <tr>
                    <th className="py-2 px-3">Attempt</th>
                    <th className="py-2 px-3">Candidate</th>
                    <th className="py-2 px-3">Data Status</th>
                    <th className="py-2 px-3">Attendance</th>
                    <th className="py-2 px-3">Final Classification</th>
                    <th className="py-2 px-3">Recorded Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/50">
                  {validationHistory.map((hist) => (
                    <tr key={hist.id} className="hover:bg-slate-900/30">
                      <td className="py-2 px-3 font-mono font-bold text-indigo-400">Run #{hist.validationAttempt}</td>
                      <td className="py-2 px-3">
                        <div className="font-semibold text-white">{hist.candidateName}</div>
                        <div className="text-[10px] text-slate-400 font-mono">{hist.candidateEmail}</div>
                      </td>
                      <td className="py-2 px-3">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            hist.dataValidationStatus === 'VALID'
                              ? 'bg-emerald-500/10 text-emerald-400'
                              : 'bg-rose-500/10 text-rose-400'
                          }`}
                        >
                          {hist.dataValidationStatus}
                        </span>
                      </td>
                      <td className="py-2 px-3 font-mono text-slate-300">
                        {hist.measuredValues?.attendancePct ? `${hist.measuredValues.attendancePct}%` : '-'}
                      </td>
                      <td className="py-2 px-3">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            hist.finalEligibility === 'ELIGIBLE'
                              ? 'bg-emerald-500/10 text-emerald-400'
                              : hist.finalEligibility === 'INVALID'
                              ? 'bg-purple-500/10 text-purple-400'
                              : 'bg-amber-500/10 text-amber-400'
                          }`}
                        >
                          {hist.finalEligibility}
                        </span>
                      </td>
                      <td className="py-2 px-3 font-mono text-[10px] text-slate-400">
                        {new Date(hist.createdAt).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Inline Candidate Edit Modal */}
      {editingCandidate && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl">
            <div className="flex items-start justify-between mb-3">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <Edit className="w-4 h-4 text-indigo-400" /> Correct Candidate Data
                </h3>
                <p className="text-xs text-slate-400">
                  Row #{editingCandidate.rowNumber} &bull; Current Status: {editingCandidate.finalEligibility}
                </p>
              </div>
              <button
                onClick={() => setEditingCandidate(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-300 font-semibold mb-1">Candidate Name</label>
                <input
                  type="text"
                  required
                  value={editForm.candidateName}
                  onChange={(e) => setEditForm({ ...editForm, candidateName: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-white"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">Email Address</label>
                <input
                  type="email"
                  required
                  value={editForm.candidateEmail}
                  onChange={(e) => setEditForm({ ...editForm, candidateEmail: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-white"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">Phone Number (10+ digits)</label>
                <input
                  type="text"
                  required
                  value={editForm.candidatePhone}
                  onChange={(e) => setEditForm({ ...editForm, candidatePhone: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-white"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">Candidate ID / Code (Optional)</label>
                <input
                  type="text"
                  value={editForm.candidateCode}
                  onChange={(e) => setEditForm({ ...editForm, candidateCode: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-white"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">Date of Birth</label>
                <input
                  type="date"
                  value={editForm.dob}
                  onChange={(e) => setEditForm({ ...editForm, dob: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-white"
                />
              </div>

              <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-300 text-[11px]">
                Note: Per accreditation governance rules, attendance and assessment marks cannot be manually modified to
                falsify eligibility.
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditingCandidate(null)}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold disabled:opacity-50"
                >
                  {savingEdit ? 'Validating...' : 'Save & Revalidate'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
