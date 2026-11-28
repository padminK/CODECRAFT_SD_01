import React, { useState, useEffect } from 'react';
import {
  Activity,
  Filter,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Search,
} from 'lucide-react';
import { adminApi } from '../services/api';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { ErrorMessage } from '../components/common/ErrorMessage';

const ACTION_OPTIONS = [
  '', 'CREATE', 'UPDATE', 'DELETE', 'APPROVE', 'REJECT', 'RETURN',
  'REVOKE', 'ACTIVATE', 'DEACTIVATE', 'SUBMIT', 'RESUBMIT', 'LOGIN',
];

const ENTITY_OPTIONS = [
  '', 'Batch', 'Certificate', 'TrainingCentre', 'User', 'CourseRule',
  'Course', 'District', 'BatchApprovalHistory', 'BatchCandidate',
];

function actionColor(action: string) {
  const map: Record<string, string> = {
    APPROVE: 'bg-emerald-900/40 text-emerald-300',
    REJECT: 'bg-red-900/40 text-red-400',
    RETURN: 'bg-orange-900/40 text-orange-300',
    REVOKE: 'bg-red-900/60 text-red-400',
    CREATE: 'bg-blue-900/40 text-blue-300',
    UPDATE: 'bg-amber-900/40 text-amber-300',
    DELETE: 'bg-red-900/40 text-red-400',
    SUBMIT: 'bg-purple-900/40 text-purple-300',
    LOGIN: 'bg-slate-700 text-slate-300',
  };
  return map[action] || 'bg-slate-700 text-slate-300';
}

export const AdminAuditLogsPage: React.FC = () => {
  const [logs, setLogs] = useState<any[]>([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 20, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [actionFilter, setActionFilter] = useState('');
  const [entityFilter, setEntityFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [searchInput, setSearchInput] = useState('');

  const fetchLogs = () => {
    setLoading(true);
    setError(null);
    adminApi
      .getAuditLogs({
        page: currentPage,
        limit: 20,
        action: actionFilter || undefined,
        entityType: entityFilter || undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        search: searchInput || undefined,
      })
      .then((res) => {
        setLogs(res.data || []);
        setPagination(res.pagination || { total: 0, page: 1, limit: 20, totalPages: 1 });
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchLogs();
  }, [currentPage, actionFilter, entityFilter, dateFrom, dateTo]);

  const handleReset = () => {
    setActionFilter('');
    setEntityFilter('');
    setDateFrom('');
    setDateTo('');
    setSearchInput('');
    setCurrentPage(1);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          <Activity className="w-6 h-6 text-purple-400" /> Audit Logs
        </h1>
        <p className="text-sm text-slate-400 mt-1">Immutable record of all state-level administrative actions and system events.</p>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <select
          value={actionFilter}
          onChange={(e) => { setActionFilter(e.target.value); setCurrentPage(1); }}
          className="px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-sm text-white focus:outline-none focus:border-purple-500"
        >
          {ACTION_OPTIONS.map((a) => <option key={a} value={a}>{a || 'All Actions'}</option>)}
        </select>
        <select
          value={entityFilter}
          onChange={(e) => { setEntityFilter(e.target.value); setCurrentPage(1); }}
          className="px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-sm text-white focus:outline-none focus:border-purple-500"
        >
          {ENTITY_OPTIONS.map((e) => <option key={e} value={e}>{e || 'All Entity Types'}</option>)}
        </select>
        <input
          type="date"
          value={dateFrom}
          onChange={(e) => { setDateFrom(e.target.value); setCurrentPage(1); }}
          className="px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-sm text-white focus:outline-none focus:border-purple-500"
          title="From date"
        />
        <input
          type="date"
          value={dateTo}
          onChange={(e) => { setDateTo(e.target.value); setCurrentPage(1); }}
          className="px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-sm text-white focus:outline-none focus:border-purple-500"
          title="To date"
        />
        <button
          onClick={handleReset}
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
        ) : logs.length === 0 ? (
          <div className="text-center py-16 text-slate-500 text-sm">No audit log entries found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-xs text-slate-400 uppercase tracking-wider">
                  <th className="px-5 py-3 text-left">Timestamp</th>
                  <th className="px-5 py-3 text-left">Action</th>
                  <th className="px-5 py-3 text-left">Entity</th>
                  <th className="px-5 py-3 text-left">Performed By</th>
                  <th className="px-5 py-3 text-left">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-800/40 transition-colors">
                    <td className="px-5 py-3 text-xs text-slate-400 whitespace-nowrap">
                      {log.createdAt ? new Date(log.createdAt).toLocaleString() : '—'}
                    </td>
                    <td className="px-5 py-3">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold ${actionColor(log.action)}`}>
                        {log.action}
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      <p className="text-xs text-slate-300">{log.entityType}</p>
                      {log.entityId && <p className="text-[10px] text-slate-500 font-mono">{log.entityId.slice(0, 8)}…</p>}
                    </td>
                    <td className="px-5 py-3">
                      {log.user ? (
                        <div>
                          <p className="text-xs text-white">{log.user.fullName || log.user.email}</p>
                          <p className="text-[10px] text-slate-500">{log.user.role}</p>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-500">{log.userId ? log.userId.slice(0, 8) + '…' : 'System'}</span>
                      )}
                    </td>
                    <td className="px-5 py-3 max-w-xs">
                      {log.details ? (
                        <p className="text-[10px] text-slate-400 truncate font-mono">
                          {typeof log.details === 'object' ? JSON.stringify(log.details) : String(log.details)}
                        </p>
                      ) : (
                        <span className="text-slate-600 text-xs">—</span>
                      )}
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
          <span>{pagination.total} total log entries</span>
          <div className="flex items-center gap-2">
            <button disabled={currentPage <= 1} onClick={() => setCurrentPage((p) => p - 1)} className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors">
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-3 py-1 rounded-lg bg-slate-800 text-white text-xs font-semibold">{currentPage} / {pagination.totalPages}</span>
            <button disabled={currentPage >= pagination.totalPages} onClick={() => setCurrentPage((p) => p + 1)} className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors">
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

