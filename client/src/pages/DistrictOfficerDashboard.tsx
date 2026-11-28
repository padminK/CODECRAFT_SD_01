import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  FileText,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Users,
  Search,
  Check,
  X,
  ShieldCheck,
  RefreshCw,
  Eye,
  Building2,
  ArrowRight,
  Filter,
  RotateCcw,
} from 'lucide-react';
import { doApi } from '../services/api';
import { LoadingSpinner } from '../components/common/LoadingSpinner';

export const DistrictOfficerDashboard: React.FC = () => {
  const [data, setData] = useState<any>(null);
  const [batches, setBatches] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchTerm, setSearchTerm] = useState('');

  // Endorse, Return & Reject Modal State
  const [activeModalBatch, setActiveModalBatch] = useState<any>(null);
  const [modalAction, setModalAction] = useState<'APPROVE' | 'RETURN' | 'REJECT' | null>(null);
  const [remarks, setRemarks] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  // Candidate Inspection Modal
  const [inspectingBatch, setInspectingBatch] = useState<any>(null);
  const [inspectionLoading, setInspectionLoading] = useState(false);

  const fetchDashboardData = async () => {
    try {
      setIsLoading(true);
      const [dashRes, batchRes] = await Promise.all([
        doApi.getDashboard(),
        doApi.getBatches({ status: statusFilter !== 'ALL' ? statusFilter : undefined, search: searchTerm || undefined }),
      ]);
      setData(dashRes);
      setBatches(batchRes.data || []);
    } catch (err) {
      console.error('Failed to load DO dashboard:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, [statusFilter]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    fetchDashboardData();
  };

  const handleInspectBatch = async (batchId: string) => {
    try {
      setInspectionLoading(true);
      const details = await doApi.getBatchDetails(batchId);
      setInspectingBatch(details);
    } catch (err: any) {
      alert('Failed to load batch inspection details: ' + err.message);
    } finally {
      setInspectionLoading(false);
    }
  };

  const handleActionSubmit = async () => {
    if (!activeModalBatch || !modalAction) return;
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
        await doApi.approveBatch(activeModalBatch.id, remarks || 'Endorsed by District Officer. Forwarded for Quality Audit.');
      } else if (modalAction === 'RETURN') {
        await doApi.returnBatch(activeModalBatch.id, remarks.trim());
      } else if (modalAction === 'REJECT') {
        await doApi.rejectBatch(activeModalBatch.id, remarks.trim());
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
      <div className="py-24 flex flex-col items-center justify-center">
        <LoadingSpinner />
        <p className="mt-3 text-sm text-slate-400">Loading District Governance Portal...</p>
      </div>
    );
  }

  const stats = data?.statistics || {
    totalBatches: 0,
    pendingDistrictReview: 0,
    underQualityReview: 0,
    approvedBatches: 0,
    returnedBatches: 0,
    rejectedBatches: 0,
    totalCandidates: 0,
    totalTrainingCentres: 0,
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-800">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2">
            <span>District Oversight Dashboard</span>
            <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              {data?.district?.name || 'Central District'}
            </span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Review training batch submissions, verify mixed candidate eligibility, and issue official endorsements.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            to="/do/batches/pending"
            className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium text-xs shadow-md shadow-emerald-600/20 flex items-center gap-1.5 transition-all"
          >
            <Clock className="w-4 h-4" />
            <span>Pending Queue ({stats.pendingDistrictReview})</span>
          </Link>
          <Link
            to="/do/batches"
            className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium text-xs border border-slate-700 flex items-center gap-1.5 transition-all"
          >
            <span>All Batches</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {/* Actionable Alert Banner (if pending review batches exist) */}
      {stats.pendingDistrictReview > 0 && (
        <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-start sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-amber-500/20 flex items-center justify-center text-amber-400 flex-shrink-0">
              <Clock className="w-4 h-4 animate-pulse" />
            </div>
            <div>
              <h4 className="text-xs font-bold text-amber-300">
                {stats.pendingDistrictReview} Training Batch{stats.pendingDistrictReview > 1 ? 'es' : ''} Awaiting District Review
              </h4>
              <p className="text-[11px] text-amber-400/80 mt-0.5">
                Physical record inspection and endorsement required before State Quality inspection.
              </p>
            </div>
          </div>
          <button
            onClick={() => setStatusFilter('SUBMITTED_TO_DISTRICT')}
            className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-bold text-xs hover:bg-amber-400 transition-colors whitespace-nowrap"
          >
            Filter Pending
          </button>
        </div>
      )}

      {/* Statistics Cards Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3 sm:gap-4">
        {/* Total Batches */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-sm hover:border-slate-700 transition-colors">
          <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5 text-indigo-400" /> Total Batches
          </div>
          <div className="text-2xl font-bold text-white mt-2">{stats.totalBatches}</div>
          <div className="text-[10px] text-slate-400 mt-1">Under Jurisdiction</div>
        </div>

        {/* Pending District Review */}
        <div className="bg-slate-900 border border-amber-500/30 rounded-xl p-4 bg-amber-500/5 shadow-sm hover:border-amber-500/50 transition-colors">
          <div className="text-[11px] font-semibold text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5" /> Pending Review
          </div>
          <div className="text-2xl font-bold text-amber-300 mt-2">{stats.pendingDistrictReview}</div>
          <div className="text-[10px] text-amber-400/80 mt-1">Requires DO Action</div>
        </div>

        {/* Under Quality Review */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-sm hover:border-slate-700 transition-colors">
          <div className="text-[11px] font-semibold text-sky-400 uppercase tracking-wider flex items-center gap-1.5">
            <RefreshCw className="w-3.5 h-3.5" /> Forwarded to QO
          </div>
          <div className="text-2xl font-bold text-sky-300 mt-2">{stats.underQualityReview}</div>
          <div className="text-[10px] text-slate-400 mt-1">State Quality Audit</div>
        </div>

        {/* Approved Batches */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-sm hover:border-slate-700 transition-colors">
          <div className="text-[11px] font-semibold text-emerald-400 uppercase tracking-wider flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5" /> Approved
          </div>
          <div className="text-2xl font-bold text-emerald-300 mt-2">{stats.approvedBatches}</div>
          <div className="text-[10px] text-slate-400 mt-1">Certificates Issued</div>
        </div>

        {/* Returned Batches */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-sm hover:border-slate-700 transition-colors">
          <div className="text-[11px] font-semibold text-orange-400 uppercase tracking-wider flex items-center gap-1.5">
            <RotateCcw className="w-3.5 h-3.5" /> Returned
          </div>
          <div className="text-2xl font-bold text-orange-300 mt-2">{stats.returnedBatches}</div>
          <div className="text-[10px] text-slate-400 mt-1">For TC Correction</div>
        </div>

        {/* Rejected Batches */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-sm hover:border-slate-700 transition-colors">
          <div className="text-[11px] font-semibold text-rose-400 uppercase tracking-wider flex items-center gap-1.5">
            <X className="w-3.5 h-3.5" /> Rejected
          </div>
          <div className="text-2xl font-bold text-rose-300 mt-2">{stats.rejectedBatches || 0}</div>
          <div className="text-[10px] text-slate-400 mt-1">Non-Compliant</div>
        </div>

        {/* Total Candidates */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-sm hover:border-slate-700 transition-colors">
          <div className="text-[11px] font-semibold text-purple-400 uppercase tracking-wider flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5" /> Candidates
          </div>
          <div className="text-2xl font-bold text-white mt-2">{stats.totalCandidates}</div>
          <div className="text-[10px] text-slate-400 mt-1">In {stats.totalTrainingCentres} Centres</div>
        </div>
      </div>

      {/* Batches Table Section */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-xl">
        <div className="p-4 sm:p-5 border-b border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <span>District Batch Queue</span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 font-mono">
                {batches.length} Records
              </span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Review submissions, verify candidate attendance & marks, and record endorsements.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
            >
              <option value="ALL">All Statuses</option>
              <option value="SUBMITTED_TO_DISTRICT">Pending Review (Actionable)</option>
              <option value="UNDER_QUALITY_REVIEW">Under Quality Audit</option>
              <option value="APPROVED_FOR_ISSUANCE">Approved for Issuance</option>
              <option value="DISTRICT_REJECTED">Returned to TC</option>
            </select>

            <form onSubmit={handleSearch} className="relative flex-1 sm:w-60">
              <input
                type="text"
                placeholder="Search batch or centre..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-200 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            </form>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-950/80 text-slate-400 uppercase tracking-wider font-semibold border-b border-slate-800">
              <tr>
                <th className="py-3 px-4">Batch Number / Name</th>
                <th className="py-3 px-4">Training Centre & Branch</th>
                <th className="py-3 px-4">Course</th>
                <th className="py-3 px-4 text-center">Eligibility Breakdown</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 font-medium">
              {batches.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400 text-xs">
                    No batches found matching the specified district filters.
                  </td>
                </tr>
              ) : (
                batches.map((batch) => {
                  const isPending =
                    batch.status === 'SUBMITTED_TO_DISTRICT' ||
                    batch.status === 'UNDER_DISTRICT_REVIEW';

                  return (
                    <tr key={batch.id} className="hover:bg-slate-800/40 transition-colors">
                      {/* Batch Identifier */}
                      <td className="py-3 px-4">
                        <Link
                          to={`/do/batches/${batch.id}`}
                          className="font-bold text-white hover:text-emerald-400 transition-colors"
                        >
                          {batch.name}
                        </Link>
                        <div className="text-[11px] text-slate-400 font-mono mt-0.5">{batch.batchNumber}</div>
                      </td>

                      {/* Training Centre & Branch */}
                      <td className="py-3 px-4">
                        <div className="text-slate-200 font-semibold">{batch.trainingCentre?.name}</div>
                        <div className="text-[10px] text-slate-400 font-mono flex items-center gap-1.5 mt-0.5">
                          <span>{batch.trainingCentre?.code}</span>
                          {batch.branch && (
                            <span className="px-1.5 py-0.2 rounded bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                              {batch.branch.code || batch.branch.name}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Course */}
                      <td className="py-3 px-4 text-slate-300">
                        <div>{batch.course?.title}</div>
                        <div className="text-[10px] text-slate-400 font-mono">{batch.course?.code}</div>
                      </td>

                      {/* Candidate Breakdown */}
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center gap-1.5 font-mono text-[11px]">
                          <span className="text-emerald-400 font-semibold" title="Eligible Candidates">
                            {batch.passedCandidates ?? 0} Eligible
                          </span>
                          <span className="text-slate-600">/</span>
                          <span className="text-rose-400 font-semibold" title="Ineligible Candidates">
                            {batch.ineligibleCandidates ?? 0} Ineligible
                          </span>
                          {Boolean(batch.invalidCandidates) && (
                            <>
                              <span className="text-slate-600">/</span>
                              <span className="text-amber-400 font-semibold" title="Invalid Records">
                                {batch.invalidCandidates} Invalid
                              </span>
                            </>
                          )}
                        </div>
                      </td>

                      {/* Status Badge */}
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${
                            isPending
                              ? 'bg-amber-500/10 text-amber-400 border-amber-500/30 animate-pulse'
                              : batch.status === 'APPROVED_FOR_ISSUANCE' || batch.status === 'COMPLETED'
                              ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                              : batch.status === 'DO_REJECTED'
                              ? 'bg-rose-500/20 text-rose-300 border-rose-500/40 font-bold'
                              : batch.status === 'DO_RETURNED' || batch.status === 'DISTRICT_REJECTED'
                              ? 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                              : 'bg-sky-500/10 text-sky-400 border-sky-500/30'
                          }`}
                        >
                          {batch.status === 'DO_RETURNED'
                            ? 'RETURNED FOR CORRECTION'
                            : batch.status === 'DO_REJECTED'
                            ? 'REJECTED'
                            : batch.status.replace(/_/g, ' ')}
                        </span>
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <Link
                            to={`/do/batches/${batch.id}`}
                            className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-[11px] inline-flex items-center gap-1 transition-colors"
                            title="Inspect Candidate Eligibility & Reasons"
                          >
                            <Eye className="w-3 h-3 text-emerald-400" /> Inspect
                          </Link>

                          {isPending && (
                            <>
                              <button
                                onClick={() => {
                                  setActiveModalBatch(batch);
                                  setModalAction('APPROVE');
                                  setRemarks('Endorsed by District Officer. Meets physical verification criteria.');
                                }}
                                className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-[11px] inline-flex items-center gap-1 shadow-sm transition-colors"
                                title="Approve batch & forward to QO"
                              >
                                <Check className="w-3 h-3" /> Endorse
                              </button>
                              <button
                                onClick={() => {
                                  setActiveModalBatch(batch);
                                  setModalAction('RETURN');
                                  setRemarks('');
                                }}
                                className="px-2.5 py-1 rounded bg-amber-600/20 hover:bg-amber-600/30 border border-amber-500/30 text-amber-300 font-semibold text-[11px] inline-flex items-center gap-1 transition-colors"
                                title="Return to Training Centre for correction"
                              >
                                <RotateCcw className="w-3 h-3" /> Return
                              </button>
                              <button
                                onClick={() => {
                                  setActiveModalBatch(batch);
                                  setModalAction('REJECT');
                                  setRemarks('');
                                }}
                                className="px-2.5 py-1 rounded bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/30 text-rose-300 font-semibold text-[11px] inline-flex items-center gap-1 transition-colors"
                                title="Reject batch permanently"
                              >
                                <X className="w-3 h-3" /> Reject
                              </button>
                            </>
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

      {/* Action Review Modal */}
      {activeModalBatch && modalAction && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-lg w-full p-6 shadow-2xl">
            <h3 className="text-base font-bold text-white mb-1">
              {modalAction === 'APPROVE'
                ? 'Endorse & Forward to Quality Audit'
                : modalAction === 'RETURN'
                ? 'Return Batch to Training Centre for Correction'
                : 'Reject Batch Permanently'}
            </h3>
            <p className="text-xs text-slate-400 mb-4">
              Batch: <span className="text-white font-semibold">{activeModalBatch.name}</span> ({activeModalBatch.batchNumber}) &bull; Centre: {activeModalBatch.trainingCentre?.name}
            </p>

            {modalAction === 'REJECT' && (
              <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
                <strong>Warning:</strong> Rejecting this batch permanently closes the cohort submission. It cannot be approved or forwarded to Quality Review later. Audit records and candidate logs will remain intact.
              </div>
            )}

            <div className="mb-4">
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                {modalAction === 'APPROVE'
                  ? 'Endorsement Remarks (Optional)'
                  : modalAction === 'RETURN'
                  ? 'Correction Remarks (Mandatory)'
                  : 'Rejection Reason (Mandatory)'}
              </label>
              <textarea
                rows={3}
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder={
                  modalAction === 'APPROVE'
                    ? 'e.g., Physical records and candidate enrolment verified.'
                    : modalAction === 'RETURN'
                    ? 'Specify required corrections (e.g., Candidate attendance log mismatch in physical audit).'
                    : 'Specify official grounds for permanent rejection (e.g., Unaccredited training location detected during inspection).'
                }
                className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500"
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
                  ? 'Confirm Endorsement'
                  : modalAction === 'RETURN'
                  ? 'Return for Correction'
                  : 'Confirm Rejection'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
