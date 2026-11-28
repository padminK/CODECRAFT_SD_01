import React, { useState, useEffect, useCallback } from 'react';
import {
  Key,
  Plus,
  RefreshCw,
  Copy,
  CheckCircle2,
  XCircle,
  Eye,
  Loader2,
  AlertTriangle,
  BarChart2,
  Calendar,
  Activity,
} from 'lucide-react';
import { adminApi } from '../../services/api';

interface Partner {
  id: string;
  name: string;
  description?: string;
  apiKey: string;
  isActive: boolean;
  dailyLimit: number;
  monthlyLimit: number;
  createdAt: string;
  lastUsedAt?: string;
  usageToday?: number;
  usageMonth?: number;
}

interface PartnerUsageDay {
  date: string;
  requests: number;
  errors: number;
}

interface CreatePartnerForm {
  name: string;
  description: string;
  dailyLimit: string;
  monthlyLimit: string;
}

function StatusBadge({ isActive }: { isActive: boolean }) {
  return (
    <span
      className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide ${
        isActive ? 'bg-emerald-900/40 text-emerald-300' : 'bg-slate-700 text-slate-400'
      }`}
    >
      {isActive ? 'Active' : 'Inactive'}
    </span>
  );
}

function UsageBar({ value, limit, color }: { value: number; limit: number; color: string }) {
  const pct = limit > 0 ? Math.min(100, Math.round((value / limit) * 100)) : 0;
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-1.5 bg-slate-800 rounded-full overflow-hidden">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
      </div>
      <span className="text-[10px] text-slate-400 w-10 text-right">{pct}%</span>
    </div>
  );
}

export const AdminPartnerManagementPage: React.FC = () => {
  const [partners, setPartners] = useState<Partner[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newKeyModal, setNewKeyModal] = useState<{ key: string; name: string } | null>(null);
  const [usageModal, setUsageModal] = useState<{ partner: Partner; usage: PartnerUsageDay[] } | null>(null);
  const [creating, setCreating] = useState(false);
  const [rotating, setRotating] = useState<string | null>(null);
  const [toggling, setToggling] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [createForm, setCreateForm] = useState<CreatePartnerForm>({
    name: '',
    description: '',
    dailyLimit: '1000',
    monthlyLimit: '30000',
  });
  const [createError, setCreateError] = useState<string | null>(null);

  const fetchPartners = useCallback(async () => {
    try {
      const data = await adminApi.getPartners();
      setPartners(Array.isArray(data) ? data : data?.partners || []);
    } catch {
      // graceful
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPartners();
  }, [fetchPartners]);

  const handleCreate = async () => {
    setCreateError(null);
    if (!createForm.name.trim()) {
      setCreateError('Partner name is required.');
      return;
    }
    setCreating(true);
    try {
      const result = await adminApi.createPartner({
        name: createForm.name.trim(),
        description: createForm.description.trim(),
        dailyLimit: parseInt(createForm.dailyLimit, 10) || 1000,
        monthlyLimit: parseInt(createForm.monthlyLimit, 10) || 30000,
      });
      setShowCreateModal(false);
      setCreateForm({ name: '', description: '', dailyLimit: '1000', monthlyLimit: '30000' });
      if (result?.apiKey) {
        setNewKeyModal({ key: result.apiKey, name: result.name || createForm.name });
      }
      await fetchPartners();
    } catch (err: any) {
      setCreateError(err?.message || 'Failed to create partner.');
    } finally {
      setCreating(false);
    }
  };

  const handleToggleStatus = async (partner: Partner) => {
    setToggling(partner.id);
    try {
      await adminApi.togglePartnerStatus(partner.id, !partner.isActive);
      await fetchPartners();
    } catch {
      // silent
    } finally {
      setToggling(null);
    }
  };

  const handleRotateKey = async (partner: Partner) => {
    if (!window.confirm(`Rotate API key for "${partner.name}"? The old key will be invalidated immediately.`)) return;
    setRotating(partner.id);
    try {
      const result = await adminApi.rotatePartnerKey(partner.id);
      if (result?.apiKey) {
        setNewKeyModal({ key: result.apiKey, name: partner.name });
      }
      await fetchPartners();
    } catch {
      // silent
    } finally {
      setRotating(null);
    }
  };

  const handleViewUsage = async (partner: Partner) => {
    try {
      const usage = await adminApi.getPartnerUsage(partner.id);
      setUsageModal({ partner, usage: usage?.days || usage || [] });
    } catch {
      setUsageModal({ partner, usage: [] });
    }
  };

  const maskKey = (key: string) => {
    if (!key || key.length < 12) return key;
    return `${key.slice(0, 10)}...${key.slice(-6)}`;
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[40vh]">
        <Loader2 className="w-8 h-8 text-purple-400 animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2">
            <Key className="w-6 h-6 text-purple-400" />
            Partner API Management
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Manage third-party partner API keys, usage limits, and access control.
          </p>
        </div>
        <button
          onClick={() => setShowCreateModal(true)}
          className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-semibold inline-flex items-center gap-2 shadow-lg shadow-purple-600/30 transition-colors"
        >
          <Plus className="w-4 h-4" />
          New Partner
        </button>
      </div>

      {/* Partners Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
        {partners.length === 0 ? (
          <div className="p-12 text-center">
            <Key className="w-10 h-10 text-slate-600 mx-auto mb-3" />
            <p className="text-sm text-slate-400">No partner API keys configured.</p>
            <button
              onClick={() => setShowCreateModal(true)}
              className="mt-3 text-purple-400 hover:text-purple-300 text-xs font-semibold"
            >
              Create the first partner →
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950 text-slate-400 uppercase tracking-wider font-semibold border-b border-slate-800">
                <tr>
                  <th className="py-3 px-4">Partner</th>
                  <th className="py-3 px-4">API Key</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Daily Usage</th>
                  <th className="py-3 px-4">Monthly Usage</th>
                  <th className="py-3 px-4">Last Used</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {partners.map((partner) => (
                  <tr key={partner.id} className="hover:bg-slate-800/40 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-bold text-white">{partner.name}</div>
                      {partner.description && (
                        <div className="text-[10px] text-slate-400 truncate max-w-[180px]">{partner.description}</div>
                      )}
                      <div className="text-[10px] text-slate-500 mt-0.5">
                        Since {new Date(partner.createdAt).toLocaleDateString()}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-300 text-[11px]">
                      {maskKey(partner.apiKey)}
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge isActive={partner.isActive} />
                    </td>
                    <td className="py-3 px-4 min-w-[120px]">
                      <div className="text-slate-300 mb-1">
                        {(partner.usageToday || 0).toLocaleString()} / {partner.dailyLimit.toLocaleString()}
                      </div>
                      <UsageBar
                        value={partner.usageToday || 0}
                        limit={partner.dailyLimit}
                        color="bg-sky-500"
                      />
                    </td>
                    <td className="py-3 px-4 min-w-[120px]">
                      <div className="text-slate-300 mb-1">
                        {(partner.usageMonth || 0).toLocaleString()} / {partner.monthlyLimit.toLocaleString()}
                      </div>
                      <UsageBar
                        value={partner.usageMonth || 0}
                        limit={partner.monthlyLimit}
                        color="bg-purple-500"
                      />
                    </td>
                    <td className="py-3 px-4 text-slate-400">
                      {partner.lastUsedAt
                        ? new Date(partner.lastUsedAt).toLocaleDateString()
                        : 'Never'}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => handleViewUsage(partner)}
                          title="View Usage"
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleRotateKey(partner)}
                          disabled={rotating === partner.id}
                          title="Rotate Key"
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-amber-900/40 text-amber-400 transition-colors disabled:opacity-50"
                        >
                          {rotating === partner.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <RefreshCw className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          onClick={() => handleToggleStatus(partner)}
                          disabled={toggling === partner.id}
                          title={partner.isActive ? 'Deactivate' : 'Activate'}
                          className={`p-1.5 rounded-lg transition-colors disabled:opacity-50 ${
                            partner.isActive
                              ? 'bg-slate-800 hover:bg-rose-900/40 text-rose-400'
                              : 'bg-slate-800 hover:bg-emerald-900/40 text-emerald-400'
                          }`}
                        >
                          {toggling === partner.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : partner.isActive ? (
                            <XCircle className="w-3.5 h-3.5" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create Partner Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-md shadow-2xl">
            <div className="p-5 border-b border-slate-800 flex items-center justify-between">
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <Key className="w-4 h-4 text-purple-400" />
                Create New Partner
              </h2>
              <button
                onClick={() => { setShowCreateModal(false); setCreateError(null); }}
                className="text-slate-400 hover:text-white transition-colors"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              {createError && (
                <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-700/40 text-rose-300 text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                  {createError}
                </div>
              )}
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1.5">Partner Name *</label>
                <input
                  type="text"
                  value={createForm.name}
                  onChange={(e) => setCreateForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="e.g. Acme Corp"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-sm focus:outline-none focus:border-purple-500 transition-colors"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1.5">Description</label>
                <input
                  type="text"
                  value={createForm.description}
                  onChange={(e) => setCreateForm((f) => ({ ...f, description: e.target.value }))}
                  placeholder="Optional description"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-sm focus:outline-none focus:border-purple-500 transition-colors"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1.5">Daily Limit</label>
                  <input
                    type="number"
                    min="1"
                    value={createForm.dailyLimit}
                    onChange={(e) => setCreateForm((f) => ({ ...f, dailyLimit: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-sm focus:outline-none focus:border-purple-500 transition-colors"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1.5">Monthly Limit</label>
                  <input
                    type="number"
                    min="1"
                    value={createForm.monthlyLimit}
                    onChange={(e) => setCreateForm((f) => ({ ...f, monthlyLimit: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-sm focus:outline-none focus:border-purple-500 transition-colors"
                  />
                </div>
              </div>
            </div>
            <div className="p-5 border-t border-slate-800 flex justify-end gap-3">
              <button
                onClick={() => { setShowCreateModal(false); setCreateError(null); }}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleCreate}
                disabled={creating}
                className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-50 transition-colors"
              >
                {creating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                Create Partner
              </button>
            </div>
          </div>
        </div>
      )}

      {/* New API Key Modal */}
      {newKeyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="bg-slate-900 border border-amber-500/40 rounded-2xl w-full max-w-lg shadow-2xl">
            <div className="p-5 border-b border-slate-800">
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <Key className="w-4 h-4 text-amber-400" />
                API Key for "{newKeyModal.name}"
              </h2>
              <p className="text-xs text-amber-300 mt-1">
                ⚠️ Save this key now. It will not be shown again.
              </p>
            </div>
            <div className="p-5">
              <div className="bg-slate-950 border border-slate-700 rounded-xl p-4 flex items-center gap-3">
                <code className="flex-1 text-sm font-mono text-emerald-300 break-all">{newKeyModal.key}</code>
                <button
                  onClick={() => copyToClipboard(newKeyModal.key)}
                  className="flex-shrink-0 p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
                  title="Copy to clipboard"
                >
                  {copied ? <CheckCircle2 className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <div className="p-5 border-t border-slate-800 flex justify-end">
              <button
                onClick={() => setNewKeyModal(null)}
                className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-semibold transition-colors"
              >
                Done — I've saved the key
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Usage Detail Modal */}
      {usageModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-2xl shadow-2xl max-h-[80vh] flex flex-col">
            <div className="p-5 border-b border-slate-800 flex items-center justify-between flex-shrink-0">
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <BarChart2 className="w-4 h-4 text-purple-400" />
                Usage — {usageModal.partner.name}
              </h2>
              <button
                onClick={() => setUsageModal(null)}
                className="text-slate-400 hover:text-white transition-colors"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>
            <div className="overflow-y-auto flex-1">
              {usageModal.usage.length === 0 ? (
                <div className="p-8 text-center text-slate-500 text-sm">
                  <Activity className="w-8 h-8 mx-auto mb-2 text-slate-700" />
                  No usage data available.
                </div>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950 text-slate-400 uppercase tracking-wider font-semibold border-b border-slate-800 sticky top-0">
                    <tr>
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4 text-right">Requests</th>
                      <th className="py-3 px-4 text-right">Errors</th>
                      <th className="py-3 px-4 text-right">Error Rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {usageModal.usage.map((day) => {
                      const errRate = day.requests > 0 ? ((day.errors / day.requests) * 100).toFixed(1) : '0.0';
                      return (
                        <tr key={day.date} className="hover:bg-slate-800/40 transition-colors">
                          <td className="py-3 px-4 flex items-center gap-2 text-slate-300">
                            <Calendar className="w-3 h-3 text-slate-500" />
                            {new Date(day.date).toLocaleDateString()}
                          </td>
                          <td className="py-3 px-4 text-right font-semibold text-slate-200">
                            {day.requests.toLocaleString()}
                          </td>
                          <td className="py-3 px-4 text-right text-rose-400">
                            {day.errors.toLocaleString()}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <span className={parseFloat(errRate) > 5 ? 'text-rose-400' : 'text-emerald-400'}>
                              {errRate}%
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
            <div className="p-4 border-t border-slate-800 flex justify-end flex-shrink-0">
              <button
                onClick={() => setUsageModal(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
