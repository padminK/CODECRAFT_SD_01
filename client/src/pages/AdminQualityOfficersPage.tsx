import React, { useState, useEffect } from 'react';
import {
  CheckCircle2,
  Plus,
  X,
  ToggleLeft,
  ToggleRight,
} from 'lucide-react';
import { adminApi } from '../services/api';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { ErrorMessage } from '../components/common/ErrorMessage';

export const AdminQualityOfficersPage: React.FC = () => {
  const [officers, setOfficers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toggleLoading, setToggleLoading] = useState<string | null>(null);

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({ fullName: '', email: '', phone: '', password: '' });
  const [createLoading, setCreateLoading] = useState(false);
  const [createError, setCreateError] = useState('');
  const [createSuccess, setCreateSuccess] = useState(false);

  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.getQualityOfficers();
      setOfficers(res.data || res || []);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, []);

  const handleCreate = async () => {
    if (!createForm.fullName.trim() || !createForm.email.trim() || !createForm.password.trim()) {
      setCreateError('Full name, email and password are required.');
      return;
    }
    setCreateLoading(true);
    setCreateError('');
    try {
      await adminApi.createQualityOfficer(createForm);
      setCreateSuccess(true);
      setTimeout(() => {
        setCreateOpen(false);
        setCreateSuccess(false);
        setCreateForm({ fullName: '', email: '', phone: '', password: '' });
        fetchData();
      }, 1500);
    } catch (e: any) {
      setCreateError(e.message);
    } finally {
      setCreateLoading(false);
    }
  };

  const handleToggleStatus = async (officer: any) => {
    setToggleLoading(officer.id);
    try {
      const newStatus = officer.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
      await adminApi.toggleQoStatus(officer.id, newStatus);
      fetchData();
    } catch (e: any) {
      alert('Failed: ' + e.message);
    } finally {
      setToggleLoading(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <CheckCircle2 className="w-6 h-6 text-purple-400" /> Quality Officers
          </h1>
          <p className="text-sm text-slate-400 mt-1">Manage Quality Officer accounts for state-level batch quality review.</p>
        </div>
        <button
          onClick={() => { setCreateError(''); setCreateSuccess(false); setCreateOpen(true); }}
          className="flex items-center gap-2 px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-sm font-semibold transition-colors"
        >
          <Plus className="w-4 h-4" /> Add Quality Officer
        </button>
      </div>

      <div className="bg-slate-900 rounded-2xl border border-slate-800 overflow-hidden">
        {error && <ErrorMessage message={error} />}
        {loading ? (
          <div className="flex items-center justify-center py-20"><LoadingSpinner /></div>
        ) : officers.length === 0 ? (
          <div className="text-center py-16 text-slate-500 text-sm">No quality officers found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-xs text-slate-400 uppercase tracking-wider">
                  <th className="px-5 py-3 text-left">Officer</th>
                  <th className="px-5 py-3 text-right">Reviews</th>
                  <th className="px-5 py-3 text-left">Member Since</th>
                  <th className="px-5 py-3 text-center">Status</th>
                  <th className="px-5 py-3 text-center">Toggle</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {officers.map((o) => (
                  <tr key={o.id} className="hover:bg-slate-800/40 transition-colors">
                    <td className="px-5 py-3">
                      <p className="font-semibold text-white text-xs">{o.fullName}</p>
                      <p className="text-[10px] text-slate-500">{o.email}</p>
                      {o.phone && <p className="text-[10px] text-slate-600">{o.phone}</p>}
                    </td>
                    <td className="px-5 py-3 text-right text-xs text-slate-300">{o._count?.batchApprovalHistory ?? o.reviewCount ?? '—'}</td>
                    <td className="px-5 py-3 text-xs text-slate-400">
                      {o.createdAt ? new Date(o.createdAt).toLocaleDateString() : '—'}
                    </td>
                    <td className="px-5 py-3 text-center">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold ${o.status === 'ACTIVE' ? 'bg-emerald-900/40 text-emerald-300' : 'bg-red-900/40 text-red-400'}`}>
                        {o.status}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-center">
                      <button
                        onClick={() => handleToggleStatus(o)}
                        disabled={toggleLoading === o.id}
                        className={`p-1.5 rounded-lg transition-colors ${o.status === 'ACTIVE' ? 'text-emerald-400 hover:bg-emerald-500/10' : 'text-slate-400 hover:bg-slate-700'}`}
                        title={o.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                      >
                        {toggleLoading === o.id ? <LoadingSpinner /> : o.status === 'ACTIVE' ? <ToggleRight className="w-4 h-4" /> : <ToggleLeft className="w-4 h-4" />}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create QO Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-md shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
              <h2 className="text-base font-bold text-white">Add Quality Officer</h2>
              <button onClick={() => setCreateOpen(false)} className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-6 space-y-4">
              {createSuccess ? (
                <div className="flex items-center gap-3 p-4 rounded-xl bg-emerald-900/20 border border-emerald-500/20 text-emerald-300">
                  <CheckCircle2 className="w-5 h-5" />
                  <span className="text-sm font-semibold">Quality Officer created successfully.</span>
                </div>
              ) : (
                <>
                  {[
                    { key: 'fullName', label: 'Full Name', type: 'text', required: true },
                    { key: 'email', label: 'Email', type: 'email', required: true },
                    { key: 'phone', label: 'Phone', type: 'text', required: false },
                    { key: 'password', label: 'Password', type: 'password', required: true },
                  ].map(({ key, label, type, required }) => (
                    <div key={key}>
                      <label className="block text-xs font-semibold text-slate-400 mb-1">
                        {label} {required && <span className="text-red-400">*</span>}
                      </label>
                      <input
                        type={type}
                        value={(createForm as any)[key]}
                        onChange={(e) => setCreateForm({ ...createForm, [key]: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-sm text-white focus:outline-none focus:border-purple-500"
                      />
                    </div>
                  ))}
                  {createError && <p className="text-xs text-red-400">{createError}</p>}
                  <div className="flex gap-3">
                    <button onClick={() => setCreateOpen(false)} className="flex-1 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-white text-sm font-semibold transition-colors">Cancel</button>
                    <button onClick={handleCreate} disabled={createLoading} className="flex-1 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2">
                      {createLoading ? <LoadingSpinner /> : <><Plus className="w-4 h-4" /> Create Officer</>}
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

