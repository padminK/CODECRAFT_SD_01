import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  CheckCircle,
  FileCheck2,
  AlertOctagon,
  Award,
  Users,
  Search,
  Check,
  X,
  LogOut,
  Sparkles,
  Eye,
} from 'lucide-react';
import { qoApi } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { NotificationBell } from '../components/common/NotificationBell';

export const QualityOfficerDashboard: React.FC = () => {
  const { user, logout } = useAuth();
  const [data, setData] = useState<any>(null);
  const [batches, setBatches] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('UNDER_QUALITY_REVIEW');
  const [searchTerm, setSearchTerm] = useState('');
  const [activeModalBatch, setActiveModalBatch] = useState<any>(null);
  const [modalAction, setModalAction] = useState<'APPROVE' | 'RETURN' | 'REJECT' | null>(null);
  const [remarks, setRemarks] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  // Candidate Inspection Modal
  const [inspectingBatch, setInspectingBatch] = useState<any>(null);

  const fetchDashboardData = async () => {
    try {
      setIsLoading(true);
      const [dashRes, batchRes] = await Promise.all([
        qoApi.getDashboard(),
        qoApi.getBatches({ status: statusFilter, search: searchTerm }),
      ]);
      setData(dashRes);
      setBatches(batchRes.data || []);
    } catch (err) {
      console.error('Failed to load QO dashboard:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, [statusFilter]);

  const handleInspectBatch = async (batchId: string) => {
    try {
      const details = await qoApi.getBatchDetails(batchId);
      setInspectingBatch(details);
    } catch (err: any) {
      alert('Failed to load batch inspection details: ' + err.message);
    }
  };

  const handleActionSubmit = async () => {
    if (!activeModalBatch || !modalAction) return;
    if ((modalAction === 'RETURN' || modalAction === 'REJECT') && !remarks.trim()) {
      alert(`Remarks detailing ${modalAction === 'REJECT' ? 'terminal rejection reason' : 'quality discrepancy'} are mandatory.`);
      return;
    }

    try {
      setActionLoading(true);
      if (modalAction === 'APPROVE') {
        const res = await qoApi.approveBatch(activeModalBatch.id, remarks);
        alert(res.message || 'Quality audit approved. Certificates issued.');
      } else if (modalAction === 'RETURN') {
        await qoApi.returnBatch(activeModalBatch.id, remarks);
        alert('Batch returned to Training Centre with inspection remarks for correction.');
      } else if (modalAction === 'REJECT') {
        await qoApi.rejectBatch(activeModalBatch.id, remarks);
        alert('Batch permanently rejected. Training Centre locked out.');
      }
      setActiveModalBatch(null);
      setModalAction(null);
      setRemarks('');
      await fetchDashboardData();
    } catch (err: any) {
      alert(err.message || 'Operation failed');
    } finally {
      setActionLoading(false);
    }
  };

  if (isLoading && !data) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center">
        <LoadingSpinner />
        <p className="mt-3 text-sm text-slate-400">Loading State Quality Audit Portal...</p>
      </div>
    );
  }

  const stats = data?.statistics || {
    pendingQualityReview: 0,
    approvedForIssuance: 0,
    qualityRejected: 0,
    qualityTerminalRejected: 0,
    totalBatchesAudited: 0,
    eligibleCandidates: 0,
    ineligibleCandidates: 0,
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Top Header */}
      <header className="h-16 bg-slate-900 border-b border-slate-800 px-6 flex items-center justify-between sticky top-0 z-30">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-amber-500 flex items-center justify-center text-slate-950 shadow-md shadow-amber-500/30">
            <CheckCircle className="w-5 h-5 font-bold" />
          </div>
          <div>
            <div className="font-bold text-white text-base leading-tight flex items-center gap-2">
              SkillPass <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-400 border border-amber-500/30">QUALITY AUDIT</span>
            </div>
            <p className="text-[11px] text-slate-400 font-medium">State Quality Assurance & Certificate Certification Authority</p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <NotificationBell />
          <div className="hidden sm:flex flex-col text-right">
            <span className="text-xs font-semibold text-slate-200">{user?.fullName}</span>
            <span className="text-[10px] text-slate-400 font-mono">{user?.email}</span>
          </div>
          <button
            onClick={() => logout()}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-rose-400 hover:bg-rose-950/30 border border-rose-500/20 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Logout</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Statistics Grid */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
          <div className="bg-slate-900 border border-amber-500/30 rounded-xl p-4 bg-amber-500/5">
            <div className="text-[11px] font-semibold text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
              <FileCheck2 className="w-3.5 h-3.5" /> Pending Audit
            </div>
            <div className="text-2xl font-bold text-amber-300 mt-2">{stats.pendingQualityReview}</div>
            <div className="text-[10px] text-amber-400/80 mt-1">Awaiting Quality Sign-off</div>
          </div>

          <div className="bg-slate-900 border border-emerald-500/30 rounded-xl p-4 bg-emerald-500/5">
            <div className="text-[11px] font-semibold text-emerald-400 uppercase tracking-wider flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5" /> Certificates Approved
            </div>
            <div className="text-2xl font-bold text-emerald-300 mt-2">{stats.approvedForIssuance}</div>
            <div className="text-[10px] text-emerald-400/80 mt-1">Cryptographically Issued</div>
          </div>

          <div className="bg-slate-900 border border-amber-500/20 rounded-xl p-4">
            <div className="text-[11px] font-semibold text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
              <AlertOctagon className="w-3.5 h-3.5" /> Quality Returned
            </div>
            <div className="text-2xl font-bold text-amber-300 mt-2">{stats.qualityRejected}</div>
            <div className="text-[10px] text-slate-400 mt-1">Correction Permitted</div>
          </div>

          <div className="bg-slate-900 border border-rose-500/20 rounded-xl p-4">
            <div className="text-[11px] font-semibold text-rose-400 uppercase tracking-wider flex items-center gap-1.5">
              <AlertOctagon className="w-3.5 h-3.5 text-rose-500" /> Terminal Rejected
            </div>
            <div className="text-2xl font-bold text-rose-300 mt-2">{stats.qualityTerminalRejected}</div>
            <div className="text-[10px] text-slate-400 mt-1">Locked Out</div>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="text-[11px] font-semibold text-sky-400 uppercase tracking-wider flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5" /> Eligible Pass
            </div>
            <div className="text-2xl font-bold text-sky-300 mt-2">{stats.eligibleCandidates}</div>
            <div className="text-[10px] text-slate-400 mt-1">Ready for Certificates</div>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-slate-500" /> Ineligible
            </div>
            <div className="text-2xl font-bold text-slate-300 mt-2">{stats.ineligibleCandidates}</div>
            <div className="text-[10px] text-slate-400 mt-1">Zero Certificates Issued</div>
          </div>
        </div>

        {/* Quality Audit Queue */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-xl">
          <div className="p-4 sm:p-5 border-b border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-white">Quality Inspection & Certificate Issuance Queue</h2>
              <p className="text-xs text-slate-400">Validate candidate eligibility. Certificates will strictly be generated only for eligible candidates.</p>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:ring-1 focus:ring-amber-500"
              >
                <option value="UNDER_QUALITY_REVIEW">Pending Audit (Actionable)</option>
                <option value="APPROVED_FOR_ISSUANCE">Approved / Issued</option>
                <option value="QUALITY_REJECTED">Quality Returned (For Correction)</option>
                <option value="QO_REJECTED">Permanently Rejected</option>
                <option value="ALL">All Batches</option>
              </select>

              <div className="relative flex-1 sm:w-60">
                <input
                  type="text"
                  placeholder="Filter by course, centre..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-200 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-amber-500"
                />
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              </div>
            </div>
          </div>

          {/* Batches Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/80 text-slate-400 uppercase tracking-wider font-semibold border-b border-slate-800">
                <tr>
                  <th className="py-3 px-4">Batch Details</th>
                  <th className="py-3 px-4">Training Centre & District</th>
                  <th className="py-3 px-4">Course & Rule Version</th>
                  <th className="py-3 px-4 text-center">Eligibility Breakdown</th>
                  <th className="py-3 px-4">Audit Status</th>
                  <th className="py-3 px-4 text-right">Quality Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 font-medium">
                {batches.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400 text-xs">
                      No batches in quality review matching the current criteria.
                    </td>
                  </tr>
                ) : (
                  batches.map((batch) => {
                    const isPending = batch.status === 'UNDER_QUALITY_REVIEW';

                    return (
                      <tr key={batch.id} className="hover:bg-slate-800/40 transition-colors">
                        <td className="py-3 px-4">
                          <div className="font-bold text-white">{batch.name}</div>
                          <div className="text-[11px] text-slate-400 font-mono">{batch.batchNumber}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-slate-200">{batch.trainingCentre?.name}</div>
                          <div className="text-[10px] text-slate-400">
                            {batch.trainingCentre?.district?.name} &bull; {batch.trainingCentre?.code}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-slate-300 font-medium">{batch.course?.title}</div>
                          <div className="text-[10px] text-slate-400 font-mono">
                            Pass: {batch.course?.minPassingMarks}% &bull; Att: {batch.course?.minAttendancePct}%
                          </div>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <div className="flex items-center justify-center gap-1.5 font-mono text-[11px]">
                            <span className="text-emerald-400 font-semibold">
                              {batch.passedCandidates ?? 0} Eligible
                            </span>
                            <span className="text-slate-600">/</span>
                            <span className="text-rose-400 font-semibold">
                              {batch.ineligibleCandidates ?? 0} Ineligible
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${
                              isPending
                                ? 'bg-amber-500/10 text-amber-400 border-amber-500/30 animate-pulse'
                                : batch.status === 'APPROVED_FOR_ISSUANCE' || batch.status === 'COMPLETED'
                                ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                                : 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                            }`}
                          >
                            {batch.status.replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => handleInspectBatch(batch.id)}
                              className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-[11px] inline-flex items-center gap-1 transition-colors"
                              title="Audit Candidate Eligibility Details"
                            >
                              <Eye className="w-3 h-3 text-amber-400" /> Audit Candidates
                            </button>

                            {isPending ? (
                              <>
                                <button
                                  onClick={() => {
                                    setActiveModalBatch(batch);
                                    setModalAction('APPROVE');
                                    setRemarks('Quality audit verified. Certificates approved exclusively for eligible candidates.');
                                  }}
                                  className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] inline-flex items-center gap-1 shadow-sm shadow-emerald-600/30 transition-colors"
                                >
                                  <Sparkles className="w-3 h-3" /> Approve & Issue
                                </button>
                                <button
                                  onClick={() => {
                                    setActiveModalBatch(batch);
                                    setModalAction('RETURN');
                                    setRemarks('');
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-amber-600/20 hover:bg-amber-600/30 border border-amber-500/30 text-amber-300 font-semibold text-[11px] inline-flex items-center gap-1 transition-colors"
                                >
                                  <AlertOctagon className="w-3 h-3" /> Return
                                </button>
                                <button
                                  onClick={() => {
                                    setActiveModalBatch(batch);
                                    setModalAction('REJECT');
                                    setRemarks('');
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/30 text-rose-300 font-semibold text-[11px] inline-flex items-center gap-1 transition-colors"
                                >
                                  <X className="w-3 h-3" /> Reject
                                </button>
                              </>
                            ) : batch.status === 'APPROVED_FOR_ISSUANCE' || batch.status === 'COMPLETED' ? (
                              <span className="text-[11px] text-emerald-400 font-mono flex items-center justify-end gap-1">
                                <Check className="w-3.5 h-3.5" /> Certified
                              </span>
                            ) : batch.status === 'QUALITY_REJECTED' ? (
                              <span className="text-[11px] text-amber-400 font-mono flex items-center justify-end gap-1">
                                <AlertOctagon className="w-3.5 h-3.5" /> Returned for Correction
                              </span>
                            ) : batch.status === 'QO_REJECTED' ? (
                              <span className="text-[11px] text-rose-400 font-mono flex items-center justify-end gap-1">
                                <X className="w-3.5 h-3.5" /> Terminal Rejected
                              </span>
                            ) : (
                              <span className="text-[11px] text-slate-400 font-mono flex items-center justify-end gap-1">
                                {batch.status}
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>

      {/* Candidate Eligibility Inspection Modal */}
      {inspectingBatch && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-4xl w-full p-6 shadow-2xl max-h-[85vh] flex flex-col">
            <div className="flex items-start justify-between pb-3 border-b border-slate-800">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <Eye className="w-4 h-4 text-amber-400" /> Quality Officer Candidate Audit
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Batch: <span className="text-white font-semibold">{inspectingBatch.name}</span> ({inspectingBatch.batchNumber}) &bull; Course Rule: v{inspectingBatch.courseRuleVersion}
                </p>
              </div>
              <button
                onClick={() => setInspectingBatch(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Breakdown Pills */}
            <div className="py-3 flex gap-4 text-xs font-mono">
              <span className="px-3 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-300">
                Eligible for Certificates: {inspectingBatch.candidates?.filter((c: any) => c.isApproved).length || 0}
              </span>
              <span className="px-3 py-1 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-300">
                Ineligible (No Cert): {inspectingBatch.candidates?.filter((c: any) => !c.isApproved).length || 0}
              </span>
            </div>

            {/* Candidates Table */}
            <div className="flex-1 overflow-y-auto rounded-xl border border-slate-800 mt-2">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950 text-slate-400 uppercase font-semibold border-b border-slate-800 sticky top-0">
                  <tr>
                    <th className="py-2.5 px-3">Candidate</th>
                    <th className="py-2.5 px-3 text-center">Attendance %</th>
                    <th className="py-2.5 px-3 text-center">Marks %</th>
                    <th className="py-2.5 px-3 text-center">Grade</th>
                    <th className="py-2.5 px-3">Quality Status & Findings</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 font-medium">
                  {(!inspectingBatch.candidates || inspectingBatch.candidates.length === 0) ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-slate-500">
                        No candidate records found in this batch.
                      </td>
                    </tr>
                  ) : (
                    inspectingBatch.candidates.map((cand: any) => (
                      <tr key={cand.id} className="hover:bg-slate-800/40">
                        <td className="py-2.5 px-3">
                          <div className="font-bold text-white">{cand.candidateName}</div>
                          <div className="text-[10px] text-slate-400 font-mono">{cand.candidateEmail}</div>
                        </td>
                        <td className="py-2.5 px-3 text-center font-mono">
                          <span className={Number(cand.attendancePct) >= 75 ? 'text-slate-200' : 'text-rose-400 font-bold'}>
                            {cand.attendancePct}%
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-center font-mono font-bold text-white">
                          {cand.totalMarks}%
                        </td>
                        <td className="py-2.5 px-3 text-center font-bold text-indigo-300">
                          {cand.grade || '-'}
                        </td>
                        <td className="py-2.5 px-3">
                          {cand.isApproved ? (
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                              CERTIFICATE ELIGIBLE
                            </span>
                          ) : (
                            <div>
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/10 text-rose-400 border border-rose-500/30">
                                {cand.status.replace(/_/g, ' ')}
                              </span>
                              {cand.rejectionReason && (
                                <p className="text-[10px] text-rose-300 mt-1 font-sans">
                                  {cand.rejectionReason}
                                </p>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="pt-3 border-t border-slate-800 flex justify-end mt-3">
              <button
                onClick={() => setInspectingBatch(null)}
                className="px-4 py-1.5 rounded-xl bg-slate-800 text-slate-300 text-xs font-semibold"
              >
                Close Audit View
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quality Action Modal */}
      {activeModalBatch && modalAction && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-lg w-full p-6 shadow-2xl">
            <h3 className="text-base font-bold text-white mb-1">
              {modalAction === 'APPROVE'
                ? 'Quality Sign-Off & Certificate Issuance'
                : modalAction === 'RETURN'
                ? 'Return Batch for Correction'
                : 'Terminal Rejection of Batch'}
            </h3>
            <p className="text-xs text-slate-400 mb-4">
              Batch: <span className="text-white font-semibold">{activeModalBatch.name}</span> ({activeModalBatch.batchNumber})
            </p>

            <div className="mb-4">
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                {modalAction === 'APPROVE'
                  ? 'Audit Finding Statement (Optional)'
                  : modalAction === 'RETURN'
                  ? 'Quality Audit Non-Conformance Reason (Mandatory for Return)'
                  : 'Fatal Non-Conformance / Fraud Reason (Mandatory for Permanent Rejection)'}
              </label>
              <textarea
                rows={3}
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder={
                  modalAction === 'APPROVE'
                    ? 'e.g., Eligibility criteria verified against Course Rule v1. Certificates approved exclusively for eligible candidates.'
                    : modalAction === 'RETURN'
                    ? 'e.g., Attendance records require secondary verification by training coordinator.'
                    : 'e.g., Fraudulent candidate identities detected. Terminal rejection.'
                }
                className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setActiveModalBatch(null);
                  setModalAction(null);
                }}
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
                    : 'bg-rose-600 hover:bg-rose-500 shadow-rose-600/30'
                } disabled:opacity-50`}
              >
                {actionLoading
                  ? 'Processing...'
                  : modalAction === 'APPROVE'
                  ? 'Approve & Issue Certificates'
                  : modalAction === 'RETURN'
                  ? 'Return Batch to TC'
                  : 'Permanently Reject Batch'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
