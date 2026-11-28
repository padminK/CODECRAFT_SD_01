import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Layers,
  FileEdit,
  Clock,
  AlertTriangle,
  CheckCircle2,
  Users,
  PlusCircle,
  UploadCloud,
  ChevronRight,
  ArrowUpRight,
  ShieldAlert,
} from 'lucide-react';
import { tcApi } from '../services/api';
import { DashboardData } from '../types';
import { StatusBadge } from '../components/common/StatusBadge';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { ErrorMessage } from '../components/common/ErrorMessage';

export const DashboardPage: React.FC = () => {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedBranch, setSelectedBranch] = useState<string>('');
  const navigate = useNavigate();

  const fetchDashboard = (branchId?: string) => {
    setLoading(true);
    setError(null);
    tcApi
      .getDashboard(branchId ? { branchId } : undefined)
      .then((res) => {
        setData(res);
        setLoading(false);
      })
      .catch((err) => {
        setError(err.message);
        setLoading(false);
      });
  };

  useEffect(() => {
    fetchDashboard(selectedBranch);
  }, [selectedBranch]);

  if (loading) return <LoadingSpinner message="Loading Training Centre Dashboard..." size="lg" />;
  if (error) return <ErrorMessage message={error} onRetry={() => fetchDashboard(selectedBranch)} />;
  if (!data) return null;

  const { stats, recentBatches, recentActivity } = data;

  const statCards = [
    ...(stats.totalBranches !== undefined && stats.totalBranches > 0
      ? [
          {
            title: 'Total Branches',
            value: stats.totalBranches,
            icon: Building2,
            color: 'text-violet-400',
            bg: 'bg-violet-500/10 border-violet-500/20',
            link: '/tc/batches',
          },
        ]
      : []),
    {
      title: 'Total Batches',
      value: stats.totalBatches,
      icon: Layers,
      color: 'text-indigo-400',
      bg: 'bg-indigo-500/10 border-indigo-500/20',
      link: '/tc/batches',
    },
    {
      title: 'Eligible Candidates',
      value: stats.candidatesEligible ?? stats.eligibleCandidates ?? 0,
      icon: CheckCircle2,
      color: 'text-emerald-400',
      bg: 'bg-emerald-500/10 border-emerald-500/20',
      link: '/tc/batches',
    },
    {
      title: 'Ineligible Candidates',
      value: stats.candidatesIneligible ?? stats.ineligibleCandidates ?? 0,
      icon: AlertTriangle,
      color: 'text-amber-400',
      bg: 'bg-amber-500/10 border-amber-500/20',
      link: '/tc/batches',
    },
    {
      title: 'Pending Approvals',
      value: stats.pendingApprovals,
      icon: Clock,
      color: 'text-blue-400',
      bg: 'bg-blue-500/10 border-blue-500/20',
      link: '/tc/batches/pending',
    },
    {
      title: 'Approved Batches',
      value: stats.approvedBatches,
      icon: CheckCircle2,
      color: 'text-teal-400',
      bg: 'bg-teal-500/10 border-teal-500/20',
      link: '/tc/batches/approved',
    },
    {
      title: 'Returned Batches',
      value: stats.returnedBatches,
      icon: AlertTriangle,
      color: 'text-rose-400',
      bg: 'bg-rose-500/10 border-rose-500/20',
      link: '/tc/batches/returned',
      alert: stats.returnedBatches > 0,
    },
    {
      title: 'Total Candidates',
      value: stats.totalCandidates,
      icon: Users,
      color: 'text-sky-400',
      bg: 'bg-sky-500/10 border-sky-500/20',
      link: '/tc/batches',
    },
  ];

  return (
    <div className="space-y-8">
      {/* Top Welcome & Quick Actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2 border-b border-slate-800/80">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Training Centre Dashboard</h1>
          <p className="text-xs text-slate-400 mt-1">
            Manage course cohorts, upload candidate assessments, and monitor government verification workflows.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          {data.branches && data.branches.length > 0 && (
            <select
              value={selectedBranch}
              onChange={(e) => setSelectedBranch(e.target.value)}
              className="px-3 py-2 rounded-lg text-xs bg-slate-900 border border-slate-700 text-slate-200 focus:outline-none focus:border-indigo-500 font-medium"
            >
              <option value="">All Branches ({data.branches.length})</option>
              {data.branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.code})
                </option>
              ))}
            </select>
          )}
          <Link
            to="/tc/batches/create"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm shadow-indigo-600/30 transition-colors"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Create Batch</span>
          </Link>
          <Link
            to="/tc/batches/upload"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors"
          >
            <UploadCloud className="w-4 h-4" />
            <span>Upload Candidates</span>
          </Link>
        </div>
      </div>

      {/* Returned Batch Alert Banner (if any) */}
      {stats.returnedBatches > 0 && (
        <div className="p-4 rounded-xl bg-rose-950/40 border border-rose-800/60 flex items-start justify-between gap-4 text-rose-200">
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-rose-400 flex-shrink-0 mt-0.5" />
            <div>
              <h4 className="text-sm font-semibold text-rose-300">
                Action Required: {stats.returnedBatches} Batch(es) Returned by Verification Officers
              </h4>
              <p className="text-xs text-rose-300/80 mt-0.5">
                Quality or District Officers have requested clarifications or corrections before certificate issuance.
              </p>
            </div>
          </div>
          <Link
            to="/tc/batches/returned"
            className="flex-shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-900/60 hover:bg-rose-900 text-rose-100 border border-rose-700/60 transition-colors"
          >
            <span>Review Batches</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      )}

      {/* Statistics Cards Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5">
        {statCards.map((card) => (
          <div
            key={card.title}
            onClick={() => navigate(card.link)}
            className={`p-4 rounded-xl border ${card.bg} cursor-pointer hover:border-slate-600/80 transition-all group flex flex-col justify-between`}
          >
            <div className="flex items-center justify-between mb-3">
              <card.icon className={`w-5 h-5 ${card.color}`} />
              <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-white transition-colors" />
            </div>
            <div>
              <div className="text-2xl font-bold text-white tracking-tight">{card.value}</div>
              <div className="text-[11px] font-medium text-slate-400 mt-0.5 truncate">{card.title}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Branch Performance Overview (if branches exist) */}
      {data.branches && data.branches.length > 0 && (
        <div className="rounded-xl bg-slate-900/60 border border-slate-800 p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800/80">
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-violet-400" />
              <h3 className="text-sm font-semibold text-white">Branch Locations & Cohorts</h3>
            </div>
            <span className="text-xs text-slate-400">
              {data.branches.length} Registered Branch{data.branches.length > 1 ? 'es' : ''}
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {data.branches.map((br) => (
              <div
                key={br.id}
                onClick={() => setSelectedBranch(selectedBranch === br.id ? '' : br.id)}
                className={`p-4 rounded-xl border transition-all cursor-pointer ${
                  selectedBranch === br.id
                    ? 'bg-violet-950/30 border-violet-500/80 ring-1 ring-violet-500/50'
                    : 'bg-slate-950/60 border-slate-800/80 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-white truncate">{br.name}</span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-800 text-indigo-300">
                    {br.code}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 mt-3 pt-3 border-t border-slate-800/60 text-center">
                  <div>
                    <div className="text-xs font-semibold text-slate-300">{br.totalBatches}</div>
                    <div className="text-[10px] text-slate-400">Batches</div>
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-emerald-400">{br.eligibleCandidates}</div>
                    <div className="text-[10px] text-slate-400">Eligible</div>
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-slate-400">{br.totalCandidates}</div>
                    <div className="text-[10px] text-slate-400">Total</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Recent Batches & Activity Split */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent Batches Table (2 Cols) */}
        <div className="lg:col-span-2 rounded-xl bg-slate-900/60 border border-slate-800 p-5 flex flex-col">
          <div className="flex items-center justify-between pb-4 border-b border-slate-800">
            <div>
              <h3 className="text-sm font-bold text-white">Recent Batches</h3>
              <p className="text-[11px] text-slate-400">Latest active batches managed by your training centre</p>
            </div>
            <Link
              to="/tc/batches"
              className="text-xs text-indigo-400 hover:text-indigo-300 font-semibold inline-flex items-center gap-1"
            >
              <span>View All</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="mt-4 flex-1 overflow-x-auto">
            {recentBatches.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400">No batches created yet.</div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                    <th className="py-2.5 px-3">Batch Code & Name</th>
                    <th className="py-2.5 px-3">Course</th>
                    <th className="py-2.5 px-3 text-center">Candidates</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {recentBatches.map((batch) => (
                    <tr key={batch.id} className="hover:bg-slate-800/30 transition-colors">
                      <td className="py-3 px-3">
                        <div className="font-semibold text-white">{batch.name}</div>
                        <div className="text-[10px] font-mono text-indigo-400">{batch.batchNumber}</div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="text-slate-300 max-w-[180px] truncate">{batch.courseTitle}</div>
                        <div className="text-[10px] font-mono text-slate-400">{batch.courseCode}</div>
                      </td>
                      <td className="py-3 px-3 text-center">
                        <span className="font-semibold text-slate-200">{batch.totalCandidates}</span>
                        {batch.totalCandidates > 0 && (
                          <div className="text-[10px] text-slate-400">
                            <span className="text-emerald-400">{batch.passedCandidates} passed</span>
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <StatusBadge status={batch.status} size="sm" />
                      </td>
                      <td className="py-3 px-3 text-right">
                        <Link
                          to={`/tc/batches/${batch.id}`}
                          className="px-2.5 py-1 rounded bg-slate-800 hover:bg-indigo-600 text-slate-300 hover:text-white font-medium transition-colors inline-block"
                        >
                          View
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* Recent Activity / Audit History (1 Col) */}
        <div className="rounded-xl bg-slate-900/60 border border-slate-800 p-5 flex flex-col">
          <div className="pb-4 border-b border-slate-800">
            <h3 className="text-sm font-bold text-white">Workflow Timeline</h3>
            <p className="text-[11px] text-slate-400">Real-time inspection & approval notifications</p>
          </div>

          <div className="mt-4 flex-1 space-y-4 overflow-y-auto max-h-[380px] pr-1">
            {recentActivity.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400">No recent workflow activity.</div>
            ) : (
              recentActivity.map((act) => (
                <div key={act.id} className="relative pl-5 border-l-2 border-slate-800 text-xs">
                  <span
                    className={`absolute -left-[5px] top-0.5 w-2 h-2 rounded-full ${
                      act.action.includes('REJECT')
                        ? 'bg-rose-500'
                        : act.action.includes('APPROVE')
                        ? 'bg-emerald-500'
                        : 'bg-indigo-500'
                    }`}
                  />
                  <div className="flex items-center justify-between text-[10px] text-slate-400 mb-0.5">
                    <span className="font-mono text-indigo-400 font-semibold">{act.batchNumber}</span>
                    <span>{new Date(act.createdAt).toLocaleDateString()}</span>
                  </div>
                  <div className="font-semibold text-slate-200">{act.action.replace(/_/g, ' ')}</div>
                  {act.remarks && (
                    <p className="mt-1 text-[11px] text-slate-400 bg-slate-950/60 p-2 rounded border border-slate-850 italic">
                      "{act.remarks}"
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
