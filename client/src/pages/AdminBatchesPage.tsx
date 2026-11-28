import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  Eye,
  Filter,
  ChevronLeft,
  ChevronRight,
  Layers,
  Clock,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  RefreshCw,
  ArrowRightCircle,
  X,
} from 'lucide-react';
import { adminApi } from '../services/api';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { ErrorMessage } from '../components/common/ErrorMessage';

const ALL_STATUSES = [
  'ALL',
  'DRAFT',
  'DATA_UPLOADED',
  'SUBMITTED_TO_DISTRICT',
  'UNDER_DISTRICT_REVIEW',
  'DO_RETURNED',
  'DO_REJECTED',
  'UNDER_QUALITY_REVIEW',
  'QUALITY_REJECTED',
  'QO_REJECTED',
  'APPROVED_FOR_ISSUANCE',
  'COMPLETED',
];

const statusColors: Record<string, string> = {
  DRAFT: 'bg-slate-700 text-slate-300',
  DATA_UPLOADED: 'bg-blue-900/40 text-blue-300',
  SUBMITTED_TO_DISTRICT: 'bg-yellow-900/40 text-yellow-300',
  UNDER_DISTRICT_REVIEW: 'bg-amber-900/40 text-amber-300',
  DO_RETURNED: 'bg-orange-900/40 text-orange-300',
  DO_REJECTED: 'bg-red-900/40 text-red-400',
  UNDER_QUALITY_REVIEW: 'bg-purple-900/40 text-purple-300',
  QUALITY_REJECTED: 'bg-rose-900/40 text-rose-300',
  QO_REJECTED: 'bg-red-900/60 text-red-400',
  APPROVED_FOR_ISSUANCE: 'bg-emerald-900/40 text-emerald-300',
  COMPLETED: 'bg-green-900/40 text-green-300',
};

function StatusBadge({ status }: { status: string }) {
  const cls = statusColors[status] || 'bg-slate-700 text-slate-300';
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide ${cls}`}>
      {status.replace(/_/g, ' ')}
    </span>
  );
}

export const AdminBatchesPage: React.FC = () => {
  const [batches, setBatches] = useState<any[]>([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 15, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [detailModal, setDetailModal] = useState<any>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const fetchBatches = () => {
    setLoading(true);
    setError(null);
    adminApi
      .getBatches({
        status: statusFilter !== 'ALL' ? statusFilter : undefined,
        search: appliedSearch || undefined,
        page: currentPage,
        limit: 15,
      })
      .then((res) => {
        setBatches(res.data || []);
        setPagination(res.pagination || { total: 0, page: 1, limit: 15, totalPages: 1 });
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchBatches();
  }, [statusFilter, appliedSearch, currentPage]);

  const handleSearch = () => {
    setCurrentPage(1);
    setAppliedSearch(searchInput);
  };

  const openDetail = async (id: string) => {
    setDetailLoading(true);
    setDetailModal({});
    try {
      const res = await adminApi.getBatchDetails(id);
      setDetailModal(res);
    } catch (e: any) {
      setDetailModal({ error: e.message });
    } finally {
      setDetailLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          <Layers className="w-6 h-6 text-purple-400" /> All Batches
        </h1>
        <p className="text-sm text-slate-400 mt-1">Complete state-wide batch registry across all training centres and districts.</p>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-56">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search batch name, number, TC…"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
            className="w-full pl-9 pr-4 py-2 rounded-xl bg-slate-800 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-purple-500"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => { setStatusFilter(e.target.value); setCurrentPage(1); }}
          className="px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-sm text-white focus:outline-none focus:border-purple-500"
        >
          {ALL_STATUSES.map((s) => (
            <option key={s} value={s}>{s === 'ALL' ? 'All Statuses' : s.replace(/_/g, ' ')}</option>
          ))}
        </select>
        <button
          onClick={handleSearch}
          className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-sm font-semibold flex items-center gap-2 transition-colors"
        >
          <Filter className="w-4 h-4" /> Apply
        </button>
        <button
          onClick={() => { setSearchInput(''); setAppliedSearch(''); setStatusFilter('ALL'); setCurrentPage(1); }}
          className="px-4 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-white text-sm font-semibold flex items-center gap-2 transition-colors"
        >
          <RefreshCw className="w-4 h-4" /> Reset
        </button>
      </div>

      {/* Table */}
      <div className="bg-slate-900 rounded-2xl border border-slate-800 overflow-hidden">
        {error && <ErrorMessage message={error} />}
        {loading ? (
          <div className="flex items-center justify-center py-20"><LoadingSpinner /></div>
        ) : batches.length === 0 ? (
          <div className="text-center py-16 text-slate-500 text-sm">No batches found matching the current filters.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-xs text-slate-400 uppercase tracking-wider">
                  <th className="px-5 py-3 text-left">Batch</th>
                  <th className="px-5 py-3 text-left">Training Centre</th>
                  <th className="px-5 py-3 text-left">Course</th>
                  <th className="px-5 py-3 text-left">Status</th>
                  <th className="px-5 py-3 text-right">Candidates</th>
                  <th className="px-5 py-3 text-left">Created</th>
                  <th className="px-5 py-3 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {batches.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-800/40 transition-colors">
                    <td className="px-5 py-3">
                      <p className="font-semibold text-white text-xs">{b.name}</p>
                      <p className="text-[10px] text-slate-500 font-mono">{b.batchNumber}</p>
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-300">{b.trainingCentre?.name || '—'}</td>
                    <td className="px-5 py-3 text-xs text-slate-300">{b.course?.name || '—'}</td>
                    <td className="px-5 py-3"><StatusBadge status={b.status} /></td>
                    <td className="px-5 py-3 text-right text-xs text-slate-300">{b._count?.candidates ?? b.candidateCount ?? '—'}</td>
                    <td className="px-5 py-3 text-xs text-slate-400">
                      {b.createdAt ? new Date(b.createdAt).toLocaleDateString() : '—'}
                    </td>
                    <td className="px-5 py-3 text-center">
                      <button
                        onClick={() => openDetail(b.id)}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-purple-500/10 hover:bg-purple-500/20 text-purple-400 text-xs font-semibold transition-colors border border-purple-500/20"
                      >
                        <Eye className="w-3 h-3" /> View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Pagination */}
      {pagination.totalPages > 1 && (
        <div className="flex items-center justify-between text-sm text-slate-400">
          <span>{pagination.total} total batches</span>
          <div className="flex items-center gap-2">
            <button
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage((p) => p - 1)}
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-3 py-1 rounded-lg bg-slate-800 text-white text-xs font-semibold">
              {currentPage} / {pagination.totalPages}
            </span>
            <button
              disabled={currentPage >= pagination.totalPages}
              onClick={() => setCurrentPage((p) => p + 1)}
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Detail Modal */}
      {detailModal !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-3xl max-h-[85vh] flex flex-col shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
              <h2 className="text-base font-bold text-white">Batch Details</h2>
              <button onClick={() => setDetailModal(null)} className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 transition-colors">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="overflow-y-auto p-6 flex-1">
              {detailLoading ? (
                <div className="flex items-center justify-center py-12"><LoadingSpinner /></div>
              ) : detailModal.error ? (
                <ErrorMessage message={detailModal.error} />
              ) : (
                <div className="space-y-5">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-xs text-slate-500 mb-1">Batch Name</p>
                      <p className="text-sm font-semibold text-white">{detailModal.name}</p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500 mb-1">Batch Number</p>
                      <p className="text-sm font-mono text-slate-300">{detailModal.batchNumber}</p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500 mb-1">Status</p>
                      {detailModal.status && <StatusBadge status={detailModal.status} />}
                    </div>
                    <div>
                      <p className="text-xs text-slate-500 mb-1">Training Centre</p>
                      <p className="text-sm text-slate-300">{detailModal.trainingCentre?.name || '—'}</p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500 mb-1">Course</p>
                      <p className="text-sm text-slate-300">{detailModal.course?.name || '—'}</p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500 mb-1">District</p>
                      <p className="text-sm text-slate-300">{detailModal.district?.name || detailModal.trainingCentre?.district?.name || '—'}</p>
                    </div>
                  </div>

                  {/* Approval History */}
                  {detailModal.approvalHistory && detailModal.approvalHistory.length > 0 && (
                    <div>
                      <h3 className="text-xs font-bold text-slate-400 uppercase mb-3">Approval History</h3>
                      <div className="space-y-2">
                        {detailModal.approvalHistory.map((h: any, i: number) => (
                          <div key={i} className="bg-slate-800 rounded-xl p-3 border border-slate-700">
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-xs font-semibold text-white">{h.action?.replace(/_/g, ' ')}</span>
                              <span className="text-[10px] text-slate-500">{h.createdAt ? new Date(h.createdAt).toLocaleString() : ''}</span>
                            </div>
                            <p className="text-xs text-slate-400">{h.remarks || 'No remarks'}</p>
                            {h.reviewer && <p className="text-[10px] text-slate-500 mt-1">By: {h.reviewer.fullName || h.reviewer.email}</p>}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

