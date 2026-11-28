import React, { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Search,
  Eye,
  Check,
  X,
  ChevronLeft,
  ChevronRight,
  Filter,
  FileText,
  Clock,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import { doApi } from '../services/api';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { ErrorMessage } from '../components/common/ErrorMessage';
import { EmptyState } from '../components/common/EmptyState';

interface DistrictBatchesPageProps {
  defaultStatusFilter?: string;
  pageTitle?: string;
  pageSubtitle?: string;
}

export const DistrictBatchesPage: React.FC<DistrictBatchesPageProps> = ({
  defaultStatusFilter,
  pageTitle = 'District Batch Registry',
  pageSubtitle = 'Monitor, inspect candidate rosters, and endorse vocational training batches across the district.',
}) => {
  const [searchParams, setSearchParams] = useSearchParams();

  const currentStatusParam = searchParams.get('status') || defaultStatusFilter || 'ALL';
  const currentPageParam = parseInt(searchParams.get('page') || '1', 10);
  const currentSearchParam = searchParams.get('search') || '';

  const [batches, setBatches] = useState<any[]>([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 10, totalPages: 1 });
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Search input local state
  const [searchInput, setSearchInput] = useState<string>(currentSearchParam);

  // Modal actions
  const [activeModalBatch, setActiveModalBatch] = useState<any>(null);
  const [modalAction, setModalAction] = useState<'APPROVE' | 'RETURN' | 'REJECT' | null>(null);
  const [remarks, setRemarks] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  const fetchBatches = () => {
    setLoading(true);
    setError(null);
    doApi
      .getBatches({
        status: currentStatusParam !== 'ALL' ? currentStatusParam : undefined,
        search: currentSearchParam || undefined,
        page: currentPageParam,
        limit: 10,
      })
      .then((res) => {
        setBatches(res.data || []);
        setPagination(res.pagination || { total: 0, page: 1, limit: 10, totalPages: 1 });
        setLoading(false);
      })
      .catch((err) => {
        setError(err.message);
        setLoading(false);
      });
  };

  useEffect(() => {
    fetchBatches();
  }, [currentStatusParam, currentPageParam, currentSearchParam]);

  const handleStatusFilterChange = (status: string) => {
    const nextParams = new URLSearchParams(searchParams);
    if (status === 'ALL') {
      nextParams.delete('status');
    } else {
      nextParams.set('status', status);
    }
    nextParams.set('page', '1');
    setSearchParams(nextParams);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nextParams = new URLSearchParams(searchParams);
    if (searchInput.trim()) {
      nextParams.set('search', searchInput.trim());
    } else {
      nextParams.delete('search');
    }
    nextParams.set('page', '1');
    setSearchParams(nextParams);
  };

  const handlePageChange = (newPage: number) => {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('page', newPage.toString());
    setSearchParams(nextParams);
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
        await doApi.approveBatch(activeModalBatch.id, remarks || 'Endorsed by District Officer. Meets physical criteria.');
      } else if (modalAction === 'RETURN') {
        await doApi.returnBatch(activeModalBatch.id, remarks.trim());
      } else if (modalAction === 'REJECT') {
        await doApi.rejectBatch(activeModalBatch.id, remarks.trim());
      }
      setActiveModalBatch(null);
      setModalAction(null);
      setRemarks('');
      fetchBatches();
    } catch (err: any) {
      alert(err.message || 'Action failed');
    } finally {
      setActionLoading(false);
    }
  };

  const filterTabs = [
    { label: 'All Batches', value: 'ALL' },
    { label: 'Pending DO Review', value: 'SUBMITTED_TO_DISTRICT' },
    { label: 'Under Quality Review', value: 'UNDER_QUALITY_REVIEW' },
    { label: 'Returned for Correction', value: 'DO_RETURNED' },
    { label: 'Rejected', value: 'DO_REJECTED' },
    { label: 'Approved', value: 'APPROVED_FOR_ISSUANCE' },
  ];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-800">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">{pageTitle}</h1>
          <p className="text-xs text-slate-400 mt-1">{pageSubtitle}</p>
        </div>
      </div>

      {/* Filter Tabs & Search Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        {/* Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
          {filterTabs.map((tab) => (
            <button
              key={tab.value}
              onClick={() => handleStatusFilterChange(tab.value)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                currentStatusParam === tab.value
                  ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/30'
                  : 'bg-slate-900 text-slate-400 hover:text-white hover:bg-slate-800 border border-slate-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Search */}
        <form onSubmit={handleSearchSubmit} className="relative flex-1 max-w-sm">
          <input
            type="text"
            placeholder="Search by batch, code, or centre..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="w-full bg-slate-900 border border-slate-800 rounded-lg pl-9 pr-4 py-2 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
          />
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
        </form>
      </div>

      {/* Batches Table View */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-sm">
        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center">
            <LoadingSpinner />
            <p className="mt-3 text-xs text-slate-400 font-medium">Loading district batch records...</p>
          </div>
        ) : error ? (
          <div className="p-8">
            <ErrorMessage message={error} onRetry={fetchBatches} />
          </div>
        ) : batches.length === 0 ? (
          <div className="py-16">
            <EmptyState
              title="No Batches Found"
              description="No batch records match the selected status or search filter in this district."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-950/80 border-b border-slate-800 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                  <th className="py-3 px-4">Batch Number / Name</th>
                  <th className="py-3 px-4">Training Centre & Branch</th>
                  <th className="py-3 px-4">Course</th>
                  <th className="py-3 px-4 text-center">Eligibility Breakdown</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800 text-xs">
                {batches.map((batch) => {
                  const isPending =
                    batch.status === 'SUBMITTED_TO_DISTRICT' ||
                    batch.status === 'UNDER_DISTRICT_REVIEW';

                  return (
                    <tr key={batch.id} className="hover:bg-slate-800/40 transition-colors">
                      <td className="py-3 px-4">
                        <Link
                          to={`/do/batches/${batch.id}`}
                          className="font-bold text-white hover:text-emerald-400 transition-colors"
                        >
                          {batch.name}
                        </Link>
                        <div className="text-[11px] text-slate-400 font-mono mt-0.5">{batch.batchNumber}</div>
                      </td>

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

                      <td className="py-3 px-4 text-slate-300">
                        <div>{batch.course?.title}</div>
                        <div className="text-[10px] text-slate-400 font-mono">{batch.course?.code}</div>
                      </td>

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

                      <td className="py-3 px-4">
                        <span
                          className={`px-2.5 py-1 rounded text-[10px] font-semibold border ${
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
                      </td>

                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <Link
                            to={`/do/batches/${batch.id}`}
                            className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-[11px] inline-flex items-center gap-1 transition-colors"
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
                              >
                                <RotateCcw className="w-3 h-3" /> Return
                              </button>
                              <button
                                onClick={() => {
                                  setActiveModalBatch(batch);
                                  setModalAction('REJECT');
                                  setRemarks('');
                                }}
                                className="px-2.5 py-1 rounded bg-rose-700/20 hover:bg-rose-700/30 border border-rose-600/40 text-rose-300 font-semibold text-[11px] inline-flex items-center gap-1 transition-colors"
                              >
                                <X className="w-3 h-3" /> Reject
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Toolbar */}
        {!loading && batches.length > 0 && (
          <div className="p-4 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-400">
            <div>
              Showing <span className="text-white font-semibold">{batches.length}</span> of{' '}
              <span className="text-white font-semibold">{pagination.total}</span> batches
            </div>
            <div className="flex items-center gap-2">
              <button
                disabled={pagination.page <= 1}
                onClick={() => handlePageChange(pagination.page - 1)}
                className="p-1.5 rounded-lg border border-slate-800 bg-slate-950 text-slate-300 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                title="Previous Page"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-2 font-medium">
                Page {pagination.page} of {pagination.totalPages}
              </span>
              <button
                disabled={pagination.page >= pagination.totalPages}
                onClick={() => handlePageChange(pagination.page + 1)}
                className="p-1.5 rounded-lg border border-slate-800 bg-slate-950 text-slate-300 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                title="Next Page"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Action Review Modal */}
      {activeModalBatch && modalAction && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-lg w-full p-6 shadow-2xl">
            <h3 className="text-base font-bold text-white mb-1">
              {modalAction === 'APPROVE'
                ? 'Endorse & Forward to Quality Audit'
                : modalAction === 'RETURN'
                ? 'Return Batch to Training Centre'
                : 'Reject Batch (Permanent Action)'}
            </h3>
            <p className="text-xs text-slate-400 mb-4">
              Batch: <span className="text-white font-semibold">{activeModalBatch.name}</span> ({activeModalBatch.batchNumber}) &bull; Centre: {activeModalBatch.trainingCentre?.name}
            </p>

            {modalAction === 'REJECT' && (
              <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
                <strong>Warning:</strong> Rejecting a batch is a permanent decision. The batch will not move to Quality Audit and cannot be edited or resubmitted by the Training Centre. A clear rejection reason is mandatory.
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
                    ? 'e.g., Physical records and candidate enrolment verified.'
                    : modalAction === 'RETURN'
                    ? 'Specify discrepancies (e.g., Candidate attendance log mismatch in physical audit).'
                    : 'Detail non-compliance findings justifying batch rejection.'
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

