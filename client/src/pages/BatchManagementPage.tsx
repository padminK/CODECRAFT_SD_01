import React, { useState, useEffect } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import {
  Search,
  PlusCircle,
  Eye,
  Edit3,
  RotateCcw,
  UploadCloud,
  ChevronLeft,
  ChevronRight,
  Filter,
} from 'lucide-react';
import { tcApi } from '../services/api';
import { Batch } from '../types';
import { StatusBadge } from '../components/common/StatusBadge';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { ErrorMessage } from '../components/common/ErrorMessage';
import { EmptyState } from '../components/common/EmptyState';

interface BatchManagementPageProps {
  defaultStatusFilter?: string;
  pageTitle?: string;
  pageSubtitle?: string;
}

export const BatchManagementPage: React.FC<BatchManagementPageProps> = ({
  defaultStatusFilter,
  pageTitle = 'Batch Management Registry',
  pageSubtitle = 'Monitor cohort lifecycle, manage candidate rosters, and track verification progress.',
}) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const currentStatusParam = searchParams.get('status') || defaultStatusFilter || 'ALL';
  const currentPageParam = parseInt(searchParams.get('page') || '1', 10);
  const currentSearchParam = searchParams.get('search') || '';
  const currentBranchParam = searchParams.get('branchId') || '';

  const [batches, setBatches] = useState<Batch[]>([]);
  const [branches, setBranches] = useState<any[]>([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 10, totalPages: 1 });
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Search input local state
  const [searchInput, setSearchInput] = useState<string>(currentSearchParam);

  useEffect(() => {
    tcApi.getBranches().then(setBranches).catch(() => {});
  }, []);

  const fetchBatches = () => {
    setLoading(true);
    setError(null);
    tcApi
      .getBatches({
        status: currentStatusParam !== 'ALL' ? currentStatusParam : undefined,
        search: currentSearchParam || undefined,
        branchId: currentBranchParam || undefined,
        page: currentPageParam,
        limit: 10,
      })
      .then((res) => {
        setBatches(res.data);
        setPagination(res.pagination);
        setLoading(false);
      })
      .catch((err) => {
        setError(err.message);
        setLoading(false);
      });
  };

  useEffect(() => {
    fetchBatches();
  }, [currentStatusParam, currentPageParam, currentSearchParam, currentBranchParam]);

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

  const filterTabs = [
    { label: 'All Batches', value: 'ALL' },
    { label: 'Drafts', value: 'DRAFT' },
    { label: 'Under Review', value: 'UNDER_QUALITY_REVIEW' },
    { label: 'Returned', value: 'QUALITY_REJECTED' },
    { label: 'Approved', value: 'APPROVED_FOR_ISSUANCE' },
  ];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-800">
        <div>
          <h1 className="text-xl font-bold text-white tracking-tight">{pageTitle}</h1>
          <p className="text-xs text-slate-400">{pageSubtitle}</p>
        </div>
        <Link
          to="/tc/batches/create"
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm shadow-indigo-600/30 transition-colors"
        >
          <PlusCircle className="w-4 h-4" />
          <span>New Batch</span>
        </Link>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 bg-slate-900/60 p-3.5 rounded-xl border border-slate-800">
        {/* Status Filter Tabs */}
        <div className="flex items-center gap-1 overflow-x-auto pb-1 md:pb-0">
          <Filter className="w-3.5 h-3.5 text-slate-400 mr-1.5 flex-shrink-0" />
          {filterTabs.map((tab) => (
            <button
              key={tab.value}
              onClick={() => handleStatusFilterChange(tab.value)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                currentStatusParam === tab.value
                  ? 'bg-indigo-600 text-white shadow-sm font-semibold'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Branch Filter & Search */}
        <div className="flex items-center gap-2">
          {branches.length > 0 && (
            <select
              value={currentBranchParam}
              onChange={(e) => {
                const next = new URLSearchParams(searchParams);
                if (e.target.value) next.set('branchId', e.target.value);
                else next.delete('branchId');
                next.set('page', '1');
                setSearchParams(next);
              }}
              className="px-3 py-1.5 rounded-lg text-xs bg-slate-950 border border-slate-800 text-slate-200 focus:outline-none focus:border-indigo-500 font-medium"
            >
              <option value="">All Branches ({branches.length})</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.code})
                </option>
              ))}
            </select>
          )}

          {/* Search Bar */}
          <form onSubmit={handleSearchSubmit} className="relative min-w-[240px]">
            <input
              type="text"
              placeholder="Search by code, batch name..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="w-full pl-9 pr-4 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
            />
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2" />
          </form>
        </div>
      </div>

      {/* Main Table Content */}
      {loading ? (
        <LoadingSpinner message="Fetching batch records from database..." size="lg" />
      ) : error ? (
        <ErrorMessage message={error} onRetry={fetchBatches} />
      ) : batches.length === 0 ? (
        <EmptyState
          title="No Batches Found"
          description={
            currentSearchParam
              ? `No batch records matched your search query "${currentSearchParam}".`
              : 'There are no batches in this category yet.'
          }
          actionText="Create New Batch"
          actionLink="/tc/batches/create"
        />
      ) : (
        <div className="space-y-4">
          <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/40">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-800 bg-slate-900/80 text-[11px] uppercase tracking-wider text-slate-400">
                  <th className="py-3 px-3.5">Batch Code & Name</th>
                  <th className="py-3 px-3.5">Course</th>
                  <th className="py-3 px-3 text-center">Total</th>
                  <th className="py-3 px-3 text-center text-emerald-400">Eligible</th>
                  <th className="py-3 px-3 text-center text-rose-400">Ineligible</th>
                  <th className="py-3 px-3.5">Created Date</th>
                  <th className="py-3 px-3.5">Workflow Status</th>
                  <th className="py-3 px-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/50">
                {batches.map((batch) => {
                  const isReturned =
                    batch.status === 'QUALITY_REJECTED' || batch.status === 'DISTRICT_REJECTED';
                  const isDraft = batch.status === 'DRAFT';

                  return (
                    <tr key={batch.id} className="hover:bg-slate-800/30 transition-colors">
                      <td className="py-3.5 px-3.5">
                        <Link
                          to={`/tc/batches/${batch.id}`}
                          className="font-semibold text-white hover:text-indigo-400 transition-colors block"
                        >
                          {batch.name}
                        </Link>
                        <span className="font-mono text-[10px] text-indigo-400">{batch.batchNumber}</span>
                        {batch.branchName && (
                          <span className="ml-2 inline-flex items-center text-[10px] px-1.5 py-0.2 rounded bg-violet-950/60 text-violet-300 border border-violet-800/40 font-medium">
                            {batch.branchName}
                          </span>
                        )}
                        {batch.latestRemarks && isReturned && (
                          <div className="mt-1 text-[10px] text-rose-300 line-clamp-1 italic">
                            Remark: {batch.latestRemarks}
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-3.5">
                        <div className="text-slate-200 max-w-[200px] truncate">{batch.courseTitle}</div>
                        <div className="font-mono text-[10px] text-slate-400">{batch.courseCode}</div>
                      </td>

                      <td className="py-3.5 px-3 text-center font-bold text-slate-200">
                        {batch.totalCandidates}
                      </td>

                      <td className="py-3.5 px-3 text-center font-bold text-emerald-400">
                        {batch.passedCandidates}
                      </td>

                      <td className="py-3.5 px-3 text-center font-bold text-rose-400">
                        {batch.ineligibleCandidates}
                      </td>

                      <td className="py-3.5 px-3.5 text-slate-400 text-[11px]">
                        {batch.createdAt ? new Date(batch.createdAt).toLocaleDateString() : 'N/A'}
                      </td>

                      <td className="py-3.5 px-3.5">
                        <StatusBadge status={batch.status} size="sm" />
                      </td>

                      <td className="py-3.5 px-3.5 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <Link
                            to={`/tc/batches/${batch.id}`}
                            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors"
                            title="View Full Details"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </Link>

                          {isDraft && (
                            <Link
                              to={`/tc/batches/upload?batchId=${batch.id}`}
                              className="p-1.5 rounded-lg bg-indigo-950/60 hover:bg-indigo-900 text-indigo-300 border border-indigo-800/40 transition-colors"
                              title="Upload Candidate Spreadsheet"
                            >
                              <UploadCloud className="w-3.5 h-3.5" />
                            </Link>
                          )}

                          {isReturned && (
                            <Link
                              to={`/tc/batches/${batch.id}?action=resubmit`}
                              className="p-1.5 rounded-lg bg-rose-950/60 hover:bg-rose-900 text-rose-300 border border-rose-800/40 transition-colors"
                              title="Resubmit Batch with Remarks"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </Link>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination Toolbar */}
          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-between text-xs text-slate-400 px-2">
              <div>
                Showing page <span className="font-semibold text-white">{pagination.page}</span> of{' '}
                <span className="font-semibold text-white">{pagination.totalPages}</span> (Total{' '}
                {pagination.total} batches)
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => handlePageChange(pagination.page - 1)}
                  disabled={pagination.page <= 1}
                  className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:text-white disabled:opacity-40"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  onClick={() => handlePageChange(pagination.page + 1)}
                  disabled={pagination.page >= pagination.totalPages}
                  className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:text-white disabled:opacity-40"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
