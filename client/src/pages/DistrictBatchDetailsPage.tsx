import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Building2,
  Users,
  CheckCircle2,
  AlertTriangle,
  Clock,
  ShieldCheck,
  Check,
  X,
  History,
  BookOpen,
  Eye,
  FileText,
  Search,
  RotateCcw,
} from 'lucide-react';
import { doApi } from '../services/api';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { ErrorMessage } from '../components/common/ErrorMessage';

export const DistrictBatchDetailsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [batch, setBatch] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Candidate filtering & search
  const [candidateFilter, setCandidateFilter] = useState<'ALL' | 'ELIGIBLE' | 'INELIGIBLE' | 'INVALID'>('ALL');
  const [candidateSearch, setCandidateSearch] = useState<string>('');

  // Active Tab
  const [activeTab, setActiveTab] = useState<'candidates' | 'timeline' | 'rules'>('candidates');

  // Endorse, Return & Reject Modals
  const [modalAction, setModalAction] = useState<'APPROVE' | 'RETURN' | 'REJECT' | null>(null);
  const [remarks, setRemarks] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const fetchBatch = () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    doApi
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

  const handleActionSubmit = async () => {
    if (!id || !modalAction) return;
    if (modalAction === 'RETURN' && !remarks.trim()) {
      alert('Specific discrepancy remarks are mandatory when returning a batch to the Training Centre.');
      return;
    }
    if (modalAction === 'REJECT' && !remarks.trim()) {
      alert('A mandatory rejection reason is required to reject a batch.');
      return;
    }

    try {
      setActionLoading(true);
      if (modalAction === 'APPROVE') {
        await doApi.approveBatch(id, remarks || 'Endorsed by District Officer. Meets physical criteria.');
        setActionSuccess('Batch successfully endorsed and forwarded to State Quality Audit!');
      } else if (modalAction === 'RETURN') {
        await doApi.returnBatch(id, remarks.trim());
        setActionSuccess('Batch returned to Training Centre with correction remarks.');
      } else if (modalAction === 'REJECT') {
        await doApi.rejectBatch(id, remarks.trim());
        setActionSuccess('Batch officially rejected and closed under District jurisdiction.');
      }
      setModalAction(null);
      setRemarks('');
      fetchBatch();
    } catch (err: any) {
      alert(err.message || 'Operation failed');
    } finally {
      setActionLoading(false);
    }
  };

  if (loading && !batch) {
    return (
      <div className="py-24 flex flex-col items-center justify-center">
        <LoadingSpinner />
        <p className="mt-3 text-xs text-slate-400 font-medium">Loading batch inspection file...</p>
      </div>
    );
  }

  if (error || !batch) {
    return (
      <div className="p-8">
        <ErrorMessage message={error || 'Batch not found'} onRetry={fetchBatch} />
      </div>
    );
  }

  const isPending =
    batch.status === 'SUBMITTED_TO_DISTRICT' ||
    batch.status === 'UNDER_DISTRICT_REVIEW';

  const candidatesList = batch.candidates || [];

  // Filter candidates
  const filteredCandidates = candidatesList.filter((cand: any) => {
    // Status filter
    if (candidateFilter === 'ELIGIBLE' && !cand.isApproved) return false;
    if (candidateFilter === 'INELIGIBLE' && (cand.isApproved || cand.finalEligibility === 'INVALID')) return false;
    if (candidateFilter === 'INVALID' && cand.finalEligibility !== 'INVALID') return false;

    // Search filter
    if (candidateSearch.trim()) {
      const q = candidateSearch.toLowerCase().trim();
      const matchName = cand.candidateName?.toLowerCase().includes(q);
      const matchEmail = cand.candidateEmail?.toLowerCase().includes(q);
      const matchPhone = cand.candidatePhone?.includes(q);
      const matchCode = cand.candidateCode?.toLowerCase().includes(q);
      return matchName || matchEmail || matchPhone || matchCode;
    }
    return true;
  });

  const eligibleCount = candidatesList.filter((c: any) => c.isApproved).length;
  const ineligibleCount = candidatesList.filter((c: any) => !c.isApproved && c.finalEligibility !== 'INVALID').length;
  const invalidCount = candidatesList.filter((c: any) => c.finalEligibility === 'INVALID').length;

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb & Action Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <Link
            to="/do/batches"
            className="p-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            title="Back to Batches"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-white tracking-tight">{batch.name}</h1>
              <span
                className={`px-2.5 py-0.5 rounded text-[10px] font-semibold border ${
                  isPending
                    ? 'bg-amber-500/10 text-amber-400 border-amber-500/30 animate-pulse'
                    : batch.status === 'APPROVED_FOR_ISSUANCE' || batch.status === 'COMPLETED'
                    ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                    : batch.status === 'DO_REJECTED' || batch.status === 'DISTRICT_REJECTED'
                    ? 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                    : batch.status === 'DO_RETURNED'
                    ? 'bg-orange-500/10 text-orange-400 border-orange-500/30'
                    : 'bg-sky-500/10 text-sky-400 border-sky-500/30'
                }`}
              >
                {batch.status === 'DO_RETURNED'
                  ? 'RETURNED FOR CORRECTION'
                  : batch.status === 'DO_REJECTED'
                  ? 'REJECTED'
                  : batch.status.replace(/_/g, ' ')}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5 font-mono">
              Batch Code: <span className="text-slate-200">{batch.batchNumber}</span> &bull; Centre: {batch.trainingCentre?.name}
              {batch.branch && (
                <span className="ml-2 px-1.5 py-0.2 rounded bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
                  Branch: {batch.branch.code || batch.branch.name}
                </span>
              )}
            </p>
          </div>
        </div>

        {/* Action Buttons for Actionable Batches */}
        {isPending && (
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setModalAction('REJECT');
                setRemarks('');
              }}
              className="px-3 py-2 rounded-lg bg-rose-700/20 hover:bg-rose-700/30 border border-rose-600/40 text-rose-300 font-semibold text-xs flex items-center gap-1.5 transition-colors"
            >
              <X className="w-4 h-4" />
              <span>Reject Batch</span>
            </button>
            <button
              onClick={() => {
                setModalAction('RETURN');
                setRemarks('');
              }}
              className="px-3.5 py-2 rounded-lg bg-amber-600/20 hover:bg-amber-600/30 border border-amber-500/30 text-amber-300 font-semibold text-xs flex items-center gap-1.5 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Return to TC</span>
            </button>
            <button
              onClick={() => {
                setModalAction('APPROVE');
                setRemarks('Endorsed by District Officer. Physical verification satisfied.');
              }}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-md shadow-emerald-600/20 flex items-center gap-1.5 transition-all"
            >
              <Check className="w-4 h-4" />
              <span>Endorse & Forward to QO</span>
            </button>
          </div>
        )}
      </div>

      {/* Success Notice */}
      {actionSuccess && (
        <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center justify-between">
          <span>{actionSuccess}</span>
          <button onClick={() => setActionSuccess(null)} className="text-emerald-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Action Banner for Pending Reviews / Finalized States */}
      {isPending ? (
        <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-start sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-amber-500/20 flex items-center justify-center text-amber-400 flex-shrink-0">
              <Clock className="w-4 h-4 animate-pulse" />
            </div>
            <div>
              <h4 className="text-xs font-bold text-amber-300">Action Required: Official District Endorsement</h4>
              <p className="text-[11px] text-amber-400/80 mt-0.5">
                Verify that candidate attendance and practical assessment logs correspond with physical registers. If discrepancies are found, return to the Training Centre with mandatory remarks, or reject the batch if non-compliant.
              </p>
            </div>
          </div>
        </div>
      ) : batch.status === 'DO_REJECTED' || batch.status === 'DISTRICT_REJECTED' ? (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-start gap-3">
          <div className="w-8 h-8 rounded-lg bg-rose-500/20 flex items-center justify-center text-rose-400 flex-shrink-0 mt-0.5">
            <AlertTriangle className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-xs font-bold text-rose-300">Batch Rejected under District Review</h4>
            <p className="text-[11px] text-rose-300/80 mt-0.5">
              This batch has been officially rejected by the District Officer. It will not proceed to Quality Audit.
            </p>
            {batch.approvalHistory && batch.approvalHistory[0]?.remarks && (
              <div className="mt-2 p-2 rounded-lg bg-rose-950/40 border border-rose-500/20 text-xs text-rose-200 font-mono">
                Rejection Reason: "{batch.approvalHistory[0].remarks}"
              </div>
            )}
          </div>
        </div>
      ) : batch.status === 'DO_RETURNED' ? (
        <div className="p-4 rounded-xl bg-orange-500/10 border border-orange-500/30 flex items-start gap-3">
          <div className="w-8 h-8 rounded-lg bg-orange-500/20 flex items-center justify-center text-orange-400 flex-shrink-0 mt-0.5">
            <RotateCcw className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-xs font-bold text-orange-300">Batch Returned to Training Centre</h4>
            <p className="text-[11px] text-orange-300/80 mt-0.5">
              This batch has been returned to the Training Centre for correction of discrepancies.
            </p>
            {batch.approvalHistory && batch.approvalHistory[0]?.remarks && (
              <div className="mt-2 p-2 rounded-lg bg-orange-950/40 border border-orange-500/20 text-xs text-orange-200 font-mono">
                Correction Remarks: "{batch.approvalHistory[0].remarks}"
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-slate-800 flex items-center justify-center text-slate-400 flex-shrink-0">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
          </div>
          <div>
            <h4 className="text-xs font-bold text-slate-200">Governance Status: {batch.status.replace(/_/g, ' ')}</h4>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Batch was processed under District jurisdiction and forwarded along the certification pipeline.
            </p>
          </div>
        </div>
      )}

      {/* Statistics Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">Total Candidates</div>
          <div className="text-xl font-bold text-white mt-1">{candidatesList.length}</div>
          <div className="text-[10px] text-slate-400 mt-0.5">Enrolled Roster</div>
        </div>

        <div className="bg-slate-900 border border-emerald-500/20 rounded-xl p-4 bg-emerald-500/5">
          <div className="text-[10px] font-semibold text-emerald-400 uppercase tracking-wider">Eligible for Certs</div>
          <div className="text-xl font-bold text-emerald-300 mt-1">{eligibleCount}</div>
          <div className="text-[10px] text-emerald-400/70 mt-0.5">Passed All Rules</div>
        </div>

        <div className="bg-slate-900 border border-rose-500/20 rounded-xl p-4 bg-rose-500/5">
          <div className="text-[10px] font-semibold text-rose-400 uppercase tracking-wider">Ineligible Candidates</div>
          <div className="text-xl font-bold text-rose-300 mt-1">{ineligibleCount}</div>
          <div className="text-[10px] text-rose-400/70 mt-0.5">Course Failures</div>
        </div>

        <div className="bg-slate-900 border border-amber-500/20 rounded-xl p-4 bg-amber-500/5">
          <div className="text-[10px] font-semibold text-amber-400 uppercase tracking-wider">Invalid Records</div>
          <div className="text-xl font-bold text-amber-300 mt-1">{invalidCount}</div>
          <div className="text-[10px] text-amber-400/70 mt-0.5">Syntax/Data Errors</div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="text-[10px] font-semibold text-indigo-400 uppercase tracking-wider">Rule Version</div>
          <div className="text-xl font-bold text-white mt-1">v{batch.courseRuleVersion || 1}</div>
          <div className="text-[10px] text-slate-400 mt-0.5">Active Course Rule</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-slate-800 flex gap-4">
        <button
          onClick={() => setActiveTab('candidates')}
          className={`pb-3 text-xs font-semibold flex items-center gap-1.5 transition-colors border-b-2 ${
            activeTab === 'candidates'
              ? 'border-emerald-500 text-emerald-400'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>Candidate Roster & Eligibility ({candidatesList.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('timeline')}
          className={`pb-3 text-xs font-semibold flex items-center gap-1.5 transition-colors border-b-2 ${
            activeTab === 'timeline'
              ? 'border-emerald-500 text-emerald-400'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <History className="w-3.5 h-3.5" />
          <span>Approval Audit Trail ({batch.approvalHistory?.length || 0})</span>
        </button>

        <button
          onClick={() => setActiveTab('rules')}
          className={`pb-3 text-xs font-semibold flex items-center gap-1.5 transition-colors border-b-2 ${
            activeTab === 'rules'
              ? 'border-emerald-500 text-emerald-400'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" />
          <span>Course Rules Applied</span>
        </button>
      </div>

      {/* TAB 1: CANDIDATES */}
      {activeTab === 'candidates' && (
        <div className="space-y-4">
          {/* Sub-filter controls */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              {(['ALL', 'ELIGIBLE', 'INELIGIBLE', 'INVALID'] as const).map((filter) => (
                <button
                  key={filter}
                  onClick={() => setCandidateFilter(filter)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                    candidateFilter === filter
                      ? 'bg-slate-800 text-white border border-slate-700'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {filter}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <input
                type="text"
                placeholder="Search candidate name, email..."
                value={candidateSearch}
                onChange={(e) => setCandidateSearch(e.target.value)}
                className="w-full bg-slate-900 border border-slate-800 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2.5" />
            </div>
          </div>

          {/* Candidates Table */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950/80 text-slate-400 uppercase font-semibold border-b border-slate-800">
                  <tr>
                    <th className="py-3 px-4">Candidate Information</th>
                    <th className="py-3 px-3 text-center">Attendance %</th>
                    <th className="py-3 px-3 text-center">Theory Score</th>
                    <th className="py-3 px-3 text-center">Practical Score</th>
                    <th className="py-3 px-3 text-center">Total & Grade</th>
                    <th className="py-3 px-4">Eligibility Classification & Finding</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 font-medium">
                  {filteredCandidates.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-500 text-xs">
                        No candidates match the specified filter.
                      </td>
                    </tr>
                  ) : (
                    filteredCandidates.map((cand: any) => {
                      const isCandEligible = cand.isApproved && cand.finalEligibility === 'ELIGIBLE';
                      const isCandInvalid = cand.finalEligibility === 'INVALID';

                      return (
                        <tr key={cand.id} className="hover:bg-slate-800/40 transition-colors">
                          <td className="py-3 px-4">
                            <div className="font-bold text-white">{cand.candidateName}</div>
                            <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                              {cand.candidateEmail} &bull; {cand.candidatePhone || 'No Phone'}
                            </div>
                            {cand.candidateCode && (
                              <div className="text-[10px] text-indigo-400 font-mono">ID: {cand.candidateCode}</div>
                            )}
                          </td>

                          <td className="py-3 px-3 text-center font-mono font-semibold">
                            <span
                              className={
                                cand.attendancePct !== null && Number(cand.attendancePct) >= 75
                                  ? 'text-slate-200'
                                  : 'text-rose-400 font-bold'
                              }
                            >
                              {cand.attendancePct !== null ? `${cand.attendancePct}%` : 'N/A'}
                            </span>
                          </td>

                          <td className="py-3 px-3 text-center font-mono text-slate-300">
                            {cand.theoryMarks !== null ? cand.theoryMarks : '-'}
                          </td>

                          <td className="py-3 px-3 text-center font-mono text-slate-300">
                            {cand.practicalMarks !== null ? cand.practicalMarks : '-'}
                          </td>

                          <td className="py-3 px-3 text-center font-mono">
                            <div className="font-bold text-white">{cand.totalMarks !== null ? cand.totalMarks : '-'}</div>
                            <div className="text-[10px] text-indigo-300 font-semibold">{cand.grade || '-'}</div>
                          </td>

                          <td className="py-3 px-4">
                            {isCandEligible ? (
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                                ELIGIBLE FOR CERTIFICATE
                              </span>
                            ) : isCandInvalid ? (
                              <div>
                                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/10 text-amber-400 border border-amber-500/30">
                                  DATA INVALID
                                </span>
                                {cand.failureReasons && cand.failureReasons.length > 0 && (
                                  <p className="text-[10px] text-amber-300/90 mt-1 font-sans">
                                    {cand.failureReasons.join(' | ')}
                                  </p>
                                )}
                              </div>
                            ) : (
                              <div>
                                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/10 text-rose-400 border border-rose-500/30">
                                  INELIGIBLE
                                </span>
                                {cand.failureReasons && cand.failureReasons.length > 0 ? (
                                  <ul className="text-[10px] text-rose-300 mt-1 space-y-0.5 list-disc list-inside">
                                    {cand.failureReasons.map((reason: string, rIdx: number) => (
                                      <li key={rIdx}>{reason}</li>
                                    ))}
                                  </ul>
                                ) : (
                                  <p className="text-[10px] text-rose-300 mt-1">{cand.rejectionReason || 'Did not meet passing criteria.'}</p>
                                )}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: AUDIT TIMELINE */}
      {activeTab === 'timeline' && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-6">
          <h3 className="text-sm font-bold text-white mb-4">Approval & Governance History</h3>
          {(!batch.approvalHistory || batch.approvalHistory.length === 0) ? (
            <p className="text-xs text-slate-500">No review actions recorded yet.</p>
          ) : (
            <div className="space-y-4">
              {batch.approvalHistory.map((h: any, idx: number) => (
                <div key={idx} className="flex items-start gap-3 pb-4 border-b border-slate-800 last:border-0 last:pb-0">
                  <div className="w-8 h-8 rounded-full bg-slate-800 flex items-center justify-center text-slate-300 font-bold text-xs flex-shrink-0">
                    {idx + 1}
                  </div>
                  <div>
                    <div className="text-xs font-bold text-white flex items-center gap-2">
                      <span>{h.action.replace(/_/g, ' ')}</span>
                      <span className="text-[10px] font-mono text-slate-400">
                        ({h.fromStatus} &rarr; {h.toStatus})
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      Reviewer: <span className="text-slate-300 font-medium">{h.reviewer?.fullName || 'District Officer'}</span> &bull; {new Date(h.createdAt).toLocaleString()}
                    </div>
                    {h.remarks && (
                      <div className="mt-2 p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-300 font-mono">
                        "{h.remarks}"
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: COURSE RULES */}
      {activeTab === 'rules' && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-4">
          <h3 className="text-sm font-bold text-white">Course Assessment Criteria & Rules</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800">
              <h4 className="text-xs font-bold text-slate-300 mb-2">General Requirements</h4>
              <ul className="text-xs space-y-2 text-slate-400">
                <li className="flex justify-between">
                  <span>Minimum Attendance %:</span>
                  <span className="font-mono text-white font-bold">{batch.course?.minAttendancePct || 75}%</span>
                </li>
                <li className="flex justify-between">
                  <span>Minimum Passing Marks:</span>
                  <span className="font-mono text-white font-bold">{batch.course?.minPassingMarks || 40}</span>
                </li>
                <li className="flex justify-between">
                  <span>Course Duration:</span>
                  <span className="font-mono text-white">{batch.course?.durationHours || 120} Hours</span>
                </li>
              </ul>
            </div>

            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800">
              <h4 className="text-xs font-bold text-slate-300 mb-2">Practical Assessment</h4>
              <p className="text-xs text-slate-400">
                {batch.course?.hasPractical
                  ? 'Practical evaluation is mandatory for this vocational trade. Candidates must score minimum pass marks in both theory and practical components.'
                  : 'Theoretical assessment only. Practical marks are not required for certificate issuance.'}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Action Review Modal */}
      {modalAction && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-lg w-full p-6 shadow-2xl">
            <h3 className="text-base font-bold text-white mb-1">
              {modalAction === 'APPROVE'
                ? 'Official District Endorsement'
                : modalAction === 'RETURN'
                ? 'Return Batch with Discrepancy Findings'
                : 'Reject Batch (Permanent Action)'}
            </h3>
            <p className="text-xs text-slate-400 mb-4">
              Batch: <span className="text-white font-semibold">{batch.name}</span> ({batch.batchNumber})
            </p>

            {modalAction === 'REJECT' && (
              <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
                <strong>Warning:</strong> Rejecting a batch is a permanent decision. The batch will not proceed to State Quality Audit and cannot be edited or resubmitted by the Training Centre. A detailed rejection reason is mandatory.
              </div>
            )}

            <div className="mb-4">
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                {modalAction === 'APPROVE'
                  ? 'Endorsement Remarks (Optional)'
                  : modalAction === 'RETURN'
                  ? 'Discrepancy / Return Reason (Mandatory)'
                  : 'Rejection Reason (Mandatory)'}
              </label>
              <textarea
                rows={3}
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder={
                  modalAction === 'APPROVE'
                    ? 'e.g., Physical candidate register inspected and attendance logs verified.'
                    : modalAction === 'RETURN'
                    ? 'Detail reasons for return (e.g., Mismatch in candidate theory marks on physical papers).'
                    : 'Detail non-compliance findings justifying batch rejection.'
                }
                className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setModalAction(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actionLoading}
                onClick={handleActionSubmit}
                className={`px-4 py-2 rounded-xl text-white text-xs font-bold shadow-lg ${
                  modalAction === 'APPROVE'
                    ? 'bg-emerald-600 hover:bg-emerald-500 shadow-emerald-600/30'
                    : modalAction === 'RETURN'
                    ? 'bg-amber-600 hover:bg-amber-500 shadow-amber-600/30'
                    : 'bg-rose-700 hover:bg-rose-600 shadow-rose-700/30'
                } disabled:opacity-50`}
              >
                {actionLoading
                  ? 'Processing...'
                  : modalAction === 'APPROVE'
                  ? 'Confirm Endorsement'
                  : modalAction === 'RETURN'
                  ? 'Return Batch'
                  : 'Confirm Rejection'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

