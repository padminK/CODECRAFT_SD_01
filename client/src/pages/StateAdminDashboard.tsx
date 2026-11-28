import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  ShieldCheck,
  CheckCircle2,
  Layers,
  Clock,
  AlertOctagon,
  Award,
  Users,
  AlertTriangle,
  FileCheck2,
  Activity,
  ArrowRight,
  Eye,
} from 'lucide-react';
import { adminApi } from '../services/api';
import { LoadingSpinner } from '../components/common/LoadingSpinner';

export const StateAdminDashboard: React.FC = () => {
  const [data, setData] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);

  const fetchDashboardData = async () => {
    try {
      setIsLoading(true);
      const res = await adminApi.getDashboard();
      setData(res);
    } catch (err) {
      console.error('Failed to load State Admin Dashboard:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, []);

  if (isLoading && !data) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center">
        <LoadingSpinner />
        <p className="mt-3 text-sm text-slate-400">Loading State Overview & Real-Time Metrics...</p>
      </div>
    );
  }

  const o = data?.overview || {
    totalTrainingCentres: 0,
    totalDistricts: 0,
    totalDistrictOfficers: 0,
    totalQualityOfficers: 0,
    totalBatches: 0,
    pendingAtDo: 0,
    pendingAtQo: 0,
    doReturnedBatches: 0,
    qoReturnedBatches: 0,
    doRejectedBatches: 0,
    qoRejectedBatches: 0,
    approvedBatches: 0,
    totalEligibleCandidates: 0,
    totalIneligibleCandidates: 0,
    totalInvalidCandidates: 0,
    certificatesIssued: 0,
    certificatesRevoked: 0,
  };

  return (
    <div className="space-y-8">
      {/* Page Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2">
            <span>State Governance Overview</span>
            <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-400 border border-purple-500/30">
              Live Database
            </span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Real-time aggregate data across all Training Centres, District Officers, Quality Officers, and candidate certifications.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link
            to="/admin/batches"
            className="px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-semibold text-xs inline-flex items-center gap-2 shadow-lg shadow-purple-600/30 transition-colors"
          >
            <Layers className="w-4 h-4" />
            <span>Manage All Batches</span>
          </Link>
          <Link
            to="/admin/certificates"
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs inline-flex items-center gap-2 border border-slate-700 transition-colors"
          >
            <Award className="w-4 h-4 text-purple-400" />
            <span>Certificates Registry</span>
          </Link>
        </div>
      </div>

      {/* Primary Administration KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 hover:border-slate-700 transition-colors">
          <div className="flex items-center justify-between text-slate-400 text-xs font-semibold uppercase tracking-wider">
            <span>Training Centres</span>
            <Building2 className="w-4 h-4 text-purple-400" />
          </div>
          <div className="text-3xl font-bold text-white mt-3">{o.totalTrainingCentres}</div>
          <div className="text-[11px] text-slate-400 mt-1">Across {o.totalDistricts} Active Districts</div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 hover:border-slate-700 transition-colors">
          <div className="flex items-center justify-between text-slate-400 text-xs font-semibold uppercase tracking-wider">
            <span>District Officers</span>
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-3xl font-bold text-emerald-300 mt-3">{o.totalDistrictOfficers}</div>
          <div className="text-[11px] text-slate-400 mt-1">Active District Verifiers</div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 hover:border-slate-700 transition-colors">
          <div className="flex items-center justify-between text-slate-400 text-xs font-semibold uppercase tracking-wider">
            <span>Quality Officers</span>
            <CheckCircle2 className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-3xl font-bold text-amber-300 mt-3">{o.totalQualityOfficers}</div>
          <div className="text-[11px] text-slate-400 mt-1">State Quality Auditors</div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 hover:border-slate-700 transition-colors">
          <div className="flex items-center justify-between text-slate-400 text-xs font-semibold uppercase tracking-wider">
            <span>Total Batches</span>
            <Layers className="w-4 h-4 text-indigo-400" />
          </div>
          <div className="text-3xl font-bold text-indigo-300 mt-3">{o.totalBatches}</div>
          <div className="text-[11px] text-slate-400 mt-1">State-Wide Registrations</div>
        </div>
      </div>

      {/* Batch Workflow Status Pipeline */}
      <div>
        <h2 className="text-sm font-bold text-slate-300 uppercase tracking-wider mb-3">
          Batch Review & Governance Pipeline
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
          <div className="bg-slate-900 border border-amber-500/20 rounded-xl p-3 bg-amber-500/5">
            <div className="text-[10px] font-bold text-amber-400 uppercase tracking-wide flex items-center gap-1">
              <Clock className="w-3 h-3" /> Pending DO
            </div>
            <div className="text-xl font-bold text-amber-300 mt-1.5">{o.pendingAtDo}</div>
            <div className="text-[10px] text-slate-400 mt-0.5">District Review</div>
          </div>

          <div className="bg-slate-900 border border-sky-500/20 rounded-xl p-3 bg-sky-500/5">
            <div className="text-[10px] font-bold text-sky-400 uppercase tracking-wide flex items-center gap-1">
              <FileCheck2 className="w-3 h-3" /> Pending QO
            </div>
            <div className="text-xl font-bold text-sky-300 mt-1.5">{o.pendingAtQo}</div>
            <div className="text-[10px] text-slate-400 mt-0.5">Quality Audit</div>
          </div>

          <div className="bg-slate-900 border border-orange-500/20 rounded-xl p-3 bg-orange-500/5">
            <div className="text-[10px] font-bold text-orange-400 uppercase tracking-wide flex items-center gap-1">
              <AlertOctagon className="w-3 h-3" /> DO Returned
            </div>
            <div className="text-xl font-bold text-orange-300 mt-1.5">{o.doReturnedBatches}</div>
            <div className="text-[10px] text-slate-400 mt-0.5">TC Correction</div>
          </div>

          <div className="bg-slate-900 border border-yellow-500/20 rounded-xl p-3 bg-yellow-500/5">
            <div className="text-[10px] font-bold text-yellow-400 uppercase tracking-wide flex items-center gap-1">
              <AlertOctagon className="w-3 h-3" /> QO Returned
            </div>
            <div className="text-xl font-bold text-yellow-300 mt-1.5">{o.qoReturnedBatches}</div>
            <div className="text-[10px] text-slate-400 mt-0.5">Audit Findings</div>
          </div>

          <div className="bg-slate-900 border border-rose-500/20 rounded-xl p-3 bg-rose-500/5">
            <div className="text-[10px] font-bold text-rose-400 uppercase tracking-wide flex items-center gap-1">
              <AlertTriangle className="w-3 h-3" /> DO Rejected
            </div>
            <div className="text-xl font-bold text-rose-300 mt-1.5">{o.doRejectedBatches}</div>
            <div className="text-[10px] text-slate-400 mt-0.5">Quarantined</div>
          </div>

          <div className="bg-slate-900 border border-rose-700/20 rounded-xl p-3 bg-rose-700/5">
            <div className="text-[10px] font-bold text-rose-300 uppercase tracking-wide flex items-center gap-1">
              <AlertTriangle className="w-3 h-3" /> QO Rejected
            </div>
            <div className="text-xl font-bold text-rose-200 mt-1.5">{o.qoRejectedBatches}</div>
            <div className="text-[10px] text-slate-400 mt-0.5">Terminal Stop</div>
          </div>

          <div className="bg-slate-900 border border-emerald-500/20 rounded-xl p-3 bg-emerald-500/5">
            <div className="text-[10px] font-bold text-emerald-400 uppercase tracking-wide flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3" /> Approved
            </div>
            <div className="text-xl font-bold text-emerald-300 mt-1.5">{o.approvedBatches}</div>
            <div className="text-[10px] text-slate-400 mt-0.5">Ready/Issued</div>
          </div>
        </div>
      </div>

      {/* Candidate Validation & Certification Summary */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
          <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider mb-4 flex items-center gap-2">
            <Users className="w-4 h-4 text-sky-400" />
            <span>Candidate Eligibility Classification</span>
          </h3>
          <div className="grid grid-cols-3 gap-3">
            <div className="bg-slate-950/60 border border-emerald-500/20 rounded-xl p-3">
              <div className="text-[11px] font-semibold text-emerald-400">Eligible</div>
              <div className="text-2xl font-bold text-emerald-300 mt-1">{o.totalEligibleCandidates}</div>
              <div className="text-[10px] text-slate-400 mt-0.5">Passed Attendance & Exam</div>
            </div>
            <div className="bg-slate-950/60 border border-rose-500/20 rounded-xl p-3">
              <div className="text-[11px] font-semibold text-rose-400">Ineligible</div>
              <div className="text-2xl font-bold text-rose-300 mt-1">{o.totalIneligibleCandidates}</div>
              <div className="text-[10px] text-slate-400 mt-0.5">Failed Thresholds</div>
            </div>
            <div className="bg-slate-950/60 border border-amber-500/20 rounded-xl p-3">
              <div className="text-[11px] font-semibold text-amber-400">Invalid</div>
              <div className="text-2xl font-bold text-amber-300 mt-1">{o.totalInvalidCandidates}</div>
              <div className="text-[10px] text-slate-400 mt-0.5">Data Format Errors</div>
            </div>
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
          <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider mb-4 flex items-center gap-2">
            <Award className="w-4 h-4 text-purple-400" />
            <span>Cryptographic Certificate Status</span>
          </h3>
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-slate-950/60 border border-purple-500/20 rounded-xl p-3">
              <div className="text-[11px] font-semibold text-purple-400">Certificates Issued</div>
              <div className="text-2xl font-bold text-purple-300 mt-1">{o.certificatesIssued}</div>
              <div className="text-[10px] text-slate-400 mt-0.5">SHA-256 Signed & QR Enabled</div>
            </div>
            <div className="bg-slate-950/60 border border-rose-500/20 rounded-xl p-3">
              <div className="text-[11px] font-semibold text-rose-400">Certificates Revoked</div>
              <div className="text-2xl font-bold text-rose-300 mt-1">{o.certificatesRevoked}</div>
              <div className="text-[10px] text-slate-400 mt-0.5">Revocation Notice On Public QR</div>
            </div>
          </div>
        </div>
      </div>

      {/* Recent State-Wide Batches Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div className="p-5 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-white">Recent State-Wide Batches</h2>
            <p className="text-xs text-slate-400">Batches recently registered across all district jurisdictions.</p>
          </div>
          <Link
            to="/admin/batches"
            className="text-xs text-purple-400 hover:text-purple-300 font-semibold inline-flex items-center gap-1"
          >
            <span>View All Batches</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-950 text-slate-400 uppercase tracking-wider font-semibold border-b border-slate-800">
              <tr>
                <th className="py-3 px-4">Batch Details</th>
                <th className="py-3 px-4">Training Centre & District</th>
                <th className="py-3 px-4">Course</th>
                <th className="py-3 px-4 text-center">Candidates</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 font-medium">
              {(!data?.recentBatches || data.recentBatches.length === 0) ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    No batch activity recorded in the database.
                  </td>
                </tr>
              ) : (
                data.recentBatches.map((batch: any) => (
                  <tr key={batch.id} className="hover:bg-slate-800/40 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-bold text-white">{batch.name}</div>
                      <div className="text-[11px] text-slate-400 font-mono">{batch.batchNumber}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-slate-200">{batch.trainingCentre?.name}</div>
                      <div className="text-[10px] text-slate-400">
                        {batch.trainingCentre?.district?.name || 'District Jurisdiction'} &bull; {batch.trainingCentre?.code}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-slate-300">{batch.course?.title}</div>
                      <div className="text-[10px] text-slate-400 font-mono">{batch.course?.code}</div>
                    </td>
                    <td className="py-3 px-4 text-center font-mono">
                      <span className="text-purple-300 font-semibold">{batch._count?.candidates || 0}</span>
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold border bg-slate-800 border-slate-700 text-slate-300">
                        {batch.status.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <Link
                        to={`/admin/batches?search=${batch.batchNumber}`}
                        className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold inline-flex items-center gap-1 transition-colors"
                      >
                        <Eye className="w-3 h-3 text-purple-400" />
                        <span>Inspect</span>
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent State-Wide Audit Trail */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div className="p-5 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Activity className="w-4 h-4 text-purple-400" />
              <span>Immutable State Audit Trail</span>
            </h2>
            <p className="text-xs text-slate-400">Real-time log of administrative and officer decisions.</p>
          </div>
          <Link
            to="/admin/audit-logs"
            className="text-xs text-purple-400 hover:text-purple-300 font-semibold inline-flex items-center gap-1"
          >
            <span>View Full Audit Log</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="divide-y divide-slate-800/60 text-xs">
          {(!data?.recentAuditLogs || data.recentAuditLogs.length === 0) ? (
            <div className="p-6 text-center text-slate-500">No audit records found.</div>
          ) : (
            data.recentAuditLogs.map((log: any) => (
              <div key={log.id} className="p-4 hover:bg-slate-800/40 transition-colors flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-purple-500/10 text-purple-300 border border-purple-500/20">
                      {log.action}
                    </span>
                    <span className="text-slate-300 font-medium">by {log.user?.fullName || log.user?.email || 'System'}</span>
                  </div>
                  {log.details && (
                    <p className="text-[11px] text-slate-400 mt-1 font-mono">
                      {typeof log.details === 'string' ? log.details : JSON.stringify(log.details)}
                    </p>
                  )}
                </div>
                <div className="text-[10px] text-slate-400 text-right whitespace-nowrap">
                  {new Date(log.createdAt).toLocaleString()}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
