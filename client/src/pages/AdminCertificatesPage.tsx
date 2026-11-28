import React, { useState, useEffect } from 'react';
import {
  Search,
  Award,
  Filter,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  ShieldOff,
  ExternalLink,
  X,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import { adminApi } from '../services/api';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { ErrorMessage } from '../components/common/ErrorMessage';

function CertStatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    ISSUED: 'bg-emerald-900/40 text-emerald-300 border border-emerald-500/20',
    REVOKED: 'bg-red-900/40 text-red-400 border border-red-500/20',
    DRAFT: 'bg-slate-700 text-slate-300',
    EXPIRED: 'bg-orange-900/40 text-orange-300',
  };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide ${map[status] || 'bg-slate-700 text-slate-300'}`}>
      {status}
    </span>
  );
}

export const AdminCertificatesPage: React.FC = () => {
  const [certs, setCerts] = useState<any[]>([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 15, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [currentPage, setCurrentPage] = useState(1);

  // Revoke modal
  const [revokeTarget, setRevokeTarget] = useState<any>(null);
  const [revokeReason, setRevokeReason] = useState('');
  const [revokeLoading, setRevokeLoading] = useState(false);
  const [revokeError, setRevokeError] = useState('');
  const [revokeSuccess, setRevokeSuccess] = useState(false);

  const fetchCerts = () => {
    setLoading(true);
    setError(null);
    adminApi
      .getCertificates({
        search: appliedSearch || undefined,
        status: statusFilter !== 'ALL' ? statusFilter : undefined,
        page: currentPage,
        limit: 15,
      })
      .then((res) => {
        setCerts(res.data || []);
        setPagination(res.pagination || { total: 0, page: 1, limit: 15, totalPages: 1 });
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchCerts();
  }, [appliedSearch, statusFilter, currentPage]);

  const handleSearch = () => {
    setCurrentPage(1);
    setAppliedSearch(searchInput);
  };

  const openRevoke = (cert: any) => {
    setRevokeTarget(cert);
    setRevokeReason('');
    setRevokeError('');
    setRevokeSuccess(false);
  };

  const handleRevoke = async () => {
    if (!revokeReason.trim()) {
      setRevokeError('A revocation reason is required.');
      return;
    }
    setRevokeLoading(true);
    setRevokeError('');
    try {
      await adminApi.revokeCertificate(revokeTarget.id, revokeReason.trim());
      setRevokeSuccess(true);
      setTimeout(() => {
        setRevokeTarget(null);
        fetchCerts();
      }, 1500);
    } catch (e: any) {
      setRevokeError(e.message);
    } finally {
      setRevokeLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          <Award className="w-6 h-6 text-purple-400" /> Certificate Registry
        </h1>
        <p className="text-sm text-slate-400 mt-1">Monitor issued certificates and manage revocations across the state.</p>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-56">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search by cert number, candidate name, email…"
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
          <option value="ALL">All Statuses</option>
          <option value="ISSUED">Issued</option>
          <option value="REVOKED">Revoked</option>
          <option value="DRAFT">Draft</option>
          <option value="EXPIRED">Expired</option>
        </select>
        <button onClick={handleSearch} className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-sm font-semibold flex items-center gap-2 transition-colors">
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
        ) : certs.length === 0 ? (
          <div className="text-center py-16 text-slate-500 text-sm">No certificates found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-xs text-slate-400 uppercase tracking-wider">
                  <th className="px-5 py-3 text-left">Certificate No.</th>
                  <th className="px-5 py-3 text-left">Candidate</th>
                  <th className="px-5 py-3 text-left">Course</th>
                  <th className="px-5 py-3 text-left">Status</th>
                  <th className="px-5 py-3 text-left">Issued</th>
                  <th className="px-5 py-3 text-left">Revocation</th>
                  <th className="px-5 py-3 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {certs.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-800/40 transition-colors">
                    <td className="px-5 py-3">
                      <p className="text-xs font-mono text-white">{c.certificateNumber}</p>
                    </td>
                    <td className="px-5 py-3">
                      <p className="text-xs font-semibold text-white">{c.candidate?.name || c.candidateName || '—'}</p>
                      <p className="text-[10px] text-slate-500">{c.candidate?.email || c.candidateEmail || ''}</p>
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-300">{c.course?.name || c.courseName || '—'}</td>
                    <td className="px-5 py-3"><CertStatusBadge status={c.status} /></td>
                    <td className="px-5 py-3 text-xs text-slate-400">
                      {c.issuedAt ? new Date(c.issuedAt).toLocaleDateString() : '—'}
                    </td>
                    <td className="px-5 py-3">
                      {c.status === 'REVOKED' ? (
                        <div>
                          <p className="text-[10px] text-red-400">{c.revocationReason || 'No reason'}</p>
                          <p className="text-[10px] text-slate-500">{c.revokedAt ? new Date(c.revokedAt).toLocaleDateString() : ''}</p>
                          {c.revokedBy && <p className="text-[10px] text-slate-500">By: {c.revokedBy}</p>}
                        </div>
                      ) : (
                        <span className="text-slate-600 text-xs">—</span>
                      )}
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex items-center justify-center gap-2">
                        {c.verificationToken && (
                          <a
                            href={`/verify?token=${c.verificationToken}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-300 text-xs transition-colors"
                            title="Public Verify"
                          >
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                        {c.status === 'ISSUED' && (
                          <button
                            onClick={() => openRevoke(c)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-red-900/30 hover:bg-red-900/50 text-red-400 text-xs font-semibold transition-colors border border-red-500/20"
                          >
                            <ShieldOff className="w-3 h-3" /> Revoke
                          </button>
                        )}
                      </div>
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
          <span>{pagination.total} total certificates</span>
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

      {/* Revoke Modal */}
      {revokeTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-md shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
              <h2 className="text-base font-bold text-red-400 flex items-center gap-2">
                <ShieldOff className="w-4 h-4" /> Revoke Certificate
              </h2>
              <button onClick={() => setRevokeTarget(null)} className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              {revokeSuccess ? (
                <div className="flex items-center gap-3 p-4 rounded-xl bg-emerald-900/20 border border-emerald-500/20 text-emerald-300">
                  <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
                  <span className="text-sm font-semibold">Certificate revoked successfully.</span>
                </div>
              ) : (
                <>
                  <div className="p-4 rounded-xl bg-slate-800 border border-slate-700">
                    <p className="text-xs text-slate-400">Certificate No.</p>
                    <p className="text-sm font-mono text-white mt-0.5">{revokeTarget.certificateNumber}</p>
                    <p className="text-xs text-slate-400 mt-2">Candidate</p>
                    <p className="text-sm font-semibold text-white mt-0.5">{revokeTarget.candidate?.name || revokeTarget.candidateName}</p>
                  </div>
                  <div className="p-3 rounded-xl bg-red-900/20 border border-red-500/20 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />
                    <p className="text-xs text-red-300">This action is permanent. The certificate will be marked REVOKED and the public verify link will show it as invalid.</p>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-2">
                      Revocation Reason <span className="text-red-400">*</span>
                    </label>
                    <textarea
                      rows={3}
                      value={revokeReason}
                      onChange={(e) => setRevokeReason(e.target.value)}
                      placeholder="Enter mandatory revocation reason…"
                      className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-red-500 resize-none"
                    />
                  </div>
                  {revokeError && <p className="text-xs text-red-400">{revokeError}</p>}
                  <div className="flex gap-3">
                    <button onClick={() => setRevokeTarget(null)} className="flex-1 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-white text-sm font-semibold transition-colors">
                      Cancel
                    </button>
                    <button
                      onClick={handleRevoke}
                      disabled={revokeLoading}
                      className="flex-1 py-2 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2"
                    >
                      {revokeLoading ? <LoadingSpinner /> : <><ShieldOff className="w-4 h-4" /> Confirm Revoke</>}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

