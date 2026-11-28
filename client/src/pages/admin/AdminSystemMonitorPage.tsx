import React, { useState, useEffect, useCallback } from 'react';
import {
  Activity,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Loader2,
  Database,
  Server,
  Mail,
  MessageSquare,
  Award,
  BarChart2,
  Zap,
  XCircle,
} from 'lucide-react';
import { adminApi } from '../../services/api';

interface QueueStats {
  certificateQueue?: { waiting: number; active: number; completed: number; failed: number };
  emailQueue?: { waiting: number; active: number; completed: number; failed: number };
  smsQueue?: { waiting: number; active: number; completed: number; failed: number };
  whatsappQueue?: { waiting: number; active: number; completed: number; failed: number };
}

interface HealthStatus {
  status?: string;
  database?: { status: string; latency?: number };
  redis?: { status: string; latency?: number };
  workers?: { status: string; active?: number };
}

interface VerificationStats {
  today?: number;
  week?: number;
  authentic?: number;
  revoked?: number;
}

interface JobEntry {
  id: string;
  jobType: string;
  status: string;
  createdAt: string;
  error?: string;
}

function StatCard({
  label,
  value,
  color,
  icon,
  subtext,
}: {
  label: string;
  value: number | string;
  color: string;
  icon: React.ReactNode;
  subtext?: string;
}) {
  return (
    <div className="bg-slate-950/60 border border-slate-700/40 rounded-xl p-3">
      <div className="flex items-center gap-1.5 mb-1">
        <span className={color}>{icon}</span>
        <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide truncate">{label}</span>
      </div>
      <div className={`text-xl font-bold ${color}`}>{typeof value === 'number' ? value.toLocaleString() : value}</div>
      {subtext && <div className="text-[10px] text-slate-500 mt-0.5">{subtext}</div>}
    </div>
  );
}

function QueueSection({ title, icon, stats }: { title: string; icon: React.ReactNode; stats?: { waiting: number; active: number; completed: number; failed: number } }) {
  const s = stats || { waiting: 0, active: 0, completed: 0, failed: 0 };
  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
      <div className="flex items-center gap-2 mb-4">
        <span className="text-slate-400">{icon}</span>
        <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider">{title}</h3>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <StatCard label="Waiting" value={s.waiting} color="text-amber-400" icon={<Clock className="w-3 h-3" />} />
        <StatCard label="Active" value={s.active} color="text-blue-400" icon={<Zap className="w-3 h-3" />} />
        <StatCard label="Completed" value={s.completed} color="text-emerald-400" icon={<CheckCircle2 className="w-3 h-3" />} />
        <StatCard label="Failed" value={s.failed} color="text-rose-400" icon={<XCircle className="w-3 h-3" />} />
      </div>
    </div>
  );
}

function SkeletonBlock({ className = '' }: { className?: string }) {
  return <div className={`bg-slate-800 rounded-xl animate-pulse ${className}`} />;
}

export const AdminSystemMonitorPage: React.FC = () => {
  const [queueStats, setQueueStats] = useState<QueueStats | null>(null);
  const [healthStatus, setHealthStatus] = useState<HealthStatus | null>(null);
  const [verificationStats, setVerificationStats] = useState<VerificationStats | null>(null);
  const [jobs, setJobs] = useState<JobEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [retrying, setRetrying] = useState<string | null>(null);

  const fetchAll = useCallback(async () => {
    try {
      const [qStats, health, vStats, jobsData] = await Promise.allSettled([
        adminApi.getQueueStats(),
        adminApi.getSystemHealth(),
        adminApi.getVerificationStats(),
        adminApi.getJobs({ limit: 20 }),
      ]);

      if (qStats.status === 'fulfilled') setQueueStats(qStats.value);
      if (health.status === 'fulfilled') setHealthStatus(health.value);
      if (vStats.status === 'fulfilled') setVerificationStats(vStats.value);
      if (jobsData.status === 'fulfilled') setJobs(jobsData.value?.jobs || jobsData.value || []);
      setLastUpdated(new Date());
    } catch {
      // graceful - partial data shown
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
    const interval = setInterval(fetchAll, 30000);
    return () => clearInterval(interval);
  }, [fetchAll]);

  const handleRetryJob = async (jobId: string) => {
    setRetrying(jobId);
    try {
      await adminApi.retryJob(jobId);
      await fetchAll();
    } catch {
      // silent
    } finally {
      setRetrying(null);
    }
  };

  const getHealthDot = (status?: string) => {
    if (!status) return 'bg-slate-500';
    if (status === 'ok' || status === 'connected' || status === 'healthy') return 'bg-emerald-400';
    if (status === 'degraded') return 'bg-amber-400';
    return 'bg-rose-400';
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <SkeletonBlock className="h-6 w-56 mb-2" />
            <SkeletonBlock className="h-4 w-80" />
          </div>
          <SkeletonBlock className="h-8 w-24" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <SkeletonBlock key={i} className="h-48" />
          ))}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <SkeletonBlock key={i} className="h-40" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2">
            <Activity className="w-6 h-6 text-purple-400" />
            System Monitor
            <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-400 border border-purple-500/30">
              Live
            </span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Real-time queue depths, job execution stats, and system health. Auto-refreshes every 30 seconds.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {lastUpdated && (
            <span className="text-[11px] text-slate-500">
              Updated: {lastUpdated.toLocaleTimeString()}
            </span>
          )}
          <button
            onClick={fetchAll}
            className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold inline-flex items-center gap-2 border border-slate-700 transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {/* System Health Bar */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
        <h2 className="text-xs font-bold text-slate-300 uppercase tracking-wider mb-4 flex items-center gap-2">
          <Server className="w-4 h-4 text-purple-400" />
          System Health
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[
            {
              label: 'Database',
              status: healthStatus?.database?.status,
              detail: healthStatus?.database?.latency ? `${healthStatus.database.latency}ms` : undefined,
              icon: <Database className="w-4 h-4" />,
            },
            {
              label: 'Redis',
              status: healthStatus?.redis?.status,
              detail: healthStatus?.redis?.latency ? `${healthStatus.redis.latency}ms` : undefined,
              icon: <Zap className="w-4 h-4" />,
            },
            {
              label: 'Workers',
              status: healthStatus?.workers?.status,
              detail: healthStatus?.workers?.active != null ? `${healthStatus.workers.active} active` : undefined,
              icon: <Activity className="w-4 h-4" />,
            },
          ].map((item) => (
            <div key={item.label} className="flex items-center gap-3 p-3 rounded-xl bg-slate-950/60 border border-slate-700/40">
              <div className="text-slate-400">{item.icon}</div>
              <div className="flex-1">
                <div className="text-xs font-semibold text-slate-200">{item.label}</div>
                {item.detail && <div className="text-[10px] text-slate-500">{item.detail}</div>}
              </div>
              <div className="flex items-center gap-1.5">
                <div className={`w-2 h-2 rounded-full ${getHealthDot(item.status)}`} />
                <span className="text-[10px] font-semibold text-slate-400 capitalize">
                  {item.status || 'Unknown'}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Queue Stats */}
      <div>
        <h2 className="text-sm font-bold text-slate-300 uppercase tracking-wider mb-3">Job Queues</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <QueueSection
            title="Certificate Queue"
            icon={<Award className="w-4 h-4" />}
            stats={queueStats?.certificateQueue}
          />
          <QueueSection
            title="Email Queue"
            icon={<Mail className="w-4 h-4" />}
            stats={queueStats?.emailQueue}
          />
          <QueueSection
            title="SMS Queue"
            icon={<MessageSquare className="w-4 h-4" />}
            stats={queueStats?.smsQueue}
          />
          <QueueSection
            title="WhatsApp Queue"
            icon={<MessageSquare className="w-4 h-4" />}
            stats={queueStats?.whatsappQueue}
          />
        </div>
      </div>

      {/* Verification Stats */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
        <h2 className="text-xs font-bold text-slate-300 uppercase tracking-wider mb-4 flex items-center gap-2">
          <BarChart2 className="w-4 h-4 text-purple-400" />
          Verification Stats
        </h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <StatCard label="Today" value={verificationStats?.today ?? 0} color="text-sky-400" icon={<Activity className="w-3 h-3" />} />
          <StatCard label="This Week" value={verificationStats?.week ?? 0} color="text-indigo-400" icon={<BarChart2 className="w-3 h-3" />} />
          <StatCard label="Authentic" value={verificationStats?.authentic ?? 0} color="text-emerald-400" icon={<CheckCircle2 className="w-3 h-3" />} />
          <StatCard label="Revoked" value={verificationStats?.revoked ?? 0} color="text-rose-400" icon={<XCircle className="w-3 h-3" />} />
        </div>
      </div>

      {/* Recent Jobs */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
        <div className="p-5 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Activity className="w-4 h-4 text-purple-400" />
              Recent Job Executions
            </h2>
            <p className="text-xs text-slate-400">Latest background job runs and their status.</p>
          </div>
        </div>
        <div className="overflow-x-auto">
          {jobs.length === 0 ? (
            <div className="p-8 text-center text-slate-500 text-sm">No job execution records found.</div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950 text-slate-400 uppercase tracking-wider font-semibold border-b border-slate-800">
                <tr>
                  <th className="py-3 px-4">Job Type</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Created At</th>
                  <th className="py-3 px-4">Error</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {jobs.map((job) => (
                  <tr key={job.id} className="hover:bg-slate-800/40 transition-colors">
                    <td className="py-3 px-4 font-mono text-purple-300">{job.jobType}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide ${
                          job.status === 'COMPLETED'
                            ? 'bg-emerald-900/40 text-emerald-300'
                            : job.status === 'FAILED'
                            ? 'bg-rose-900/40 text-rose-300'
                            : job.status === 'PROCESSING'
                            ? 'bg-blue-900/40 text-blue-300'
                            : 'bg-slate-700 text-slate-300'
                        }`}
                      >
                        {job.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-400">
                      {new Date(job.createdAt).toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-rose-400 max-w-[200px] truncate font-mono text-[10px]">
                      {job.error || '—'}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {job.status === 'FAILED' && (
                        <button
                          onClick={() => handleRetryJob(job.id)}
                          disabled={retrying === job.id}
                          className="px-2.5 py-1 rounded-lg bg-amber-900/30 hover:bg-amber-900/60 text-amber-300 text-xs font-semibold inline-flex items-center gap-1 transition-colors disabled:opacity-50"
                        >
                          {retrying === job.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <RefreshCw className="w-3 h-3" />
                          )}
                          Retry
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};
