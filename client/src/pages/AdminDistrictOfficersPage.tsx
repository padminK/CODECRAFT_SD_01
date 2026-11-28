import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  Plus,
  RefreshCw,
  X,
  CheckCircle2,
  ToggleLeft,
  ToggleRight,
  MapPin,
} from 'lucide-react';
import { adminApi } from '../services/api';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { ErrorMessage } from '../components/common/ErrorMessage';

export const AdminDistrictOfficersPage: React.FC = () => {
  const [officers, setOfficers] = useState<any[]>([]);
  const [districts, setDistricts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toggleLoading, setToggleLoading] = useState<string | null>(null);

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({ fullName: '', email: '', phone: '', password: '', districtId: '' });
  const [createLoading, setCreateLoading] = useState(false);
  const [createError, setCreateError] = useState('');
  const [createSuccess, setCreateSuccess] = useState(false);

  // Reassign modal
  const [reassignTarget, setReassignTarget] = useState<any>(null);
  const [newDistrictId, setNewDistrictId] = useState('');
  const [reassignLoading, setReassignLoading] = useState(false);
  const [reassignError, setReassignError] = useState('');

  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [oRes, dRes] = await Promise.all([adminApi.getDistrictOfficers(), adminApi.getDistricts()]);
      setOfficers(oRes.data || oRes || []);
      setDistricts(dRes.data || dRes || []);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, []);

  const handleCreate = async () => {
    if (!createForm.fullName.trim() || !createForm.email.trim() || !createForm.password.trim() || !createForm.districtId) {
      setCreateError('All fields including district are required.');
      return;
    }
    setCreateLoading(true);
    setCreateError('');
    try {
      await adminApi.createDistrictOfficer(createForm);
      setCreateSuccess(true);
      setTimeout(() => { setCreateOpen(false); setCreateSuccess(false); setCreateForm({ fullName: '', email: '', phone: '', password: '', districtId: '' }); fetchData(); }, 1500);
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
      await adminApi.toggleDoStatus(officer.id, newStatus);
      fetchData();
    } catch (e: any) {
      alert('Failed: ' + e.message);
    } finally {
      setToggleLoading(null);
    }
  };

  const openReassign = (officer: any) => {
    setReassignTarget(officer);
    setNewDistrictId(officer.districtAssignments?.[0]?.district?.id || '');
    setReassignError('');
  };

  const handleReassign = async () => {
    if (!newDistrictId) { setReassignError('Select a district.'); return; }
    setReassignLoading(true);
    setReassignError('');
    try {
      await adminApi.updateDoDistrict(reassignTarget.id, newDistrictId);
      setReassignTarget(null);
      fetchData();
    } catch (e: any) {
      setReassignError(e.message);
    } finally {
      setReassignLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <ShieldCheck className="w-6 h-6 text-purple-400" /> District Officers
          </h1>
          <p className="text-sm text-slate-400 mt-1">Manage District Officer accounts and their district assignments.</p>
        </div>
        <button
          onClick={() => { setCreateError(''); setCreateSuccess(false); setCreateOpen(true); }}
          className="flex items-center gap-2 px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-sm font-semibold transition-colors"
        >
          <Plus className="w-4 h-4" /> Add District Officer
        </button>
      </div>

      <div className="bg-slate-900 rounded-2xl border border-slate-800 overflow-hidden">
        {error && <ErrorMessage message={error} />}
        {loading ? (
          <div className="flex items-center justify-center py-20"><LoadingSpinner /></div>
        ) : officers.length === 0 ? (
          <div className="text-center py-16 text-slate-500 text-sm">No district officers found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-xs text-slate-400 uppercase tracking-wider">
                  <th className="px-5 py-3 text-left">Officer</th>
                  <th className="px-5 py-3 text-left">Assigned District</th>
                  <th className="px-5 py-3 text-right">Reviews</th>
                  <th className="px-5 py-3 text-center">Status</th>
                  <th className="px-5 py-3 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {officers.map((o) => {
                  const district = o.districtAssignments?.[0]?.district || o.district;
                  return (
                    <tr key={o.id} className="hover:bg-slate-800/40 transition-colors">
                      <td className="px-5 py-3">
                        <p className="font-semibold text-white text-xs">{o.fullName}</p>
                        <p className="text-[10px] text-slate-500">{o.email}</p>
                      </td>
                      <td className="px-5 py-3">
                        {district ? (
                          <span className="inline-flex items-center gap-1 text-xs text-slate-300">
                            <MapPin className="w-3 h-3 text-purple-400" /> {district.name}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-500">Unassigned</span>
                        )}
                      </td>
                      <td className="px-5 py-3 text-right text-xs text-slate-300">{o._count?.batchApprovalHistory ?? o.reviewCount ?? '—'}</td>
                      <td className="px-5 py-3 text-center">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold ${o.status === 'ACTIVE' ? 'bg-emerald-900/40 text-emerald-300' : 'bg-red-900/40 text-red-400'}`}>
                          {o.status}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-center">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            onClick={() => openReassign(o)}
                            className="px-2 py-1 rounded-lg bg-purple-500/10 hover:bg-purple-500/20 text-purple-400 text-xs font-semibold border border-purple-500/20 transition-colors"
                          >
                            Reassign
                          </button>
                          <button
                            onClick={() => handleToggleStatus(o)}
                            disabled={toggleLoading === o.id}
                            className={`p-1.5 rounded-lg transition-colors ${o.status === 'ACTIVE' ? 'text-emerald-400 hover:bg-emerald-500/10' : 'text-slate-400 hover:bg-slate-700'}`}
                            title={o.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                          >
                            {toggleLoading === o.id ? <LoadingSpinner /> : o.status === 'ACTIVE' ? <ToggleRight className="w-4 h-4" /> : <ToggleLeft className="w-4 h-4" />}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create DO Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-md shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
              <h2 className="text-base font-bold text-white">Add District Officer</h2>
              <button onClick={() => setCreateOpen(false)} className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-6 space-y-4">
              {createSuccess ? (
                <div className="flex items-center gap-3 p-4 rounded-xl bg-emerald-900/20 border border-emerald-500/20 text-emerald-300">
                  <CheckCircle2 className="w-5 h-5" />
                  <span className="text-sm font-semibold">District Officer created successfully.</span>
                </div>
              ) : (
                <>
                  {[
                    { key: 'fullName', label: 'Full Name', type: 'text' },
                    { key: 'email', label: 'Email', type: 'email' },
                    { key: 'phone', label: 'Phone', type: 'text' },
                    { key: 'password', label: 'Password', type: 'password' },
                  ].map(({ key, label, type }) => (
                    <div key={key}>
                      <label className="block text-xs font-semibold text-slate-400 mb-1">{label} <span className="text-red-400">*</span></label>
                      <input
                        type={type}
                        value={(createForm as any)[key]}
                        onChange={(e) => setCreateForm({ ...createForm, [key]: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-sm text-white focus:outline-none focus:border-purple-500"
                      />
                    </div>
                  ))}
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">District <span className="text-red-400">*</span></label>
                    <select
                      value={createForm.districtId}
                      onChange={(e) => setCreateForm({ ...createForm, districtId: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-sm text-white focus:outline-none focus:border-purple-500"
                    >
                      <option value="">Select District</option>
                      {districts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                    </select>
                  </div>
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

      {/* Reassign District Modal */}
      {reassignTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-sm shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
              <h2 className="text-base font-bold text-white">Reassign District</h2>
              <button onClick={() => setReassignTarget(null)} className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-6 space-y-4">
              <p className="text-sm text-slate-300">Reassigning district for <strong>{reassignTarget.fullName}</strong></p>
              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">New District</label>
                <select
                  value={newDistrictId}
                  onChange={(e) => setNewDistrictId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-sm text-white focus:outline-none focus:border-purple-500"
                >
                  <option value="">Select District</option>
                  {districts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </div>
              {reassignError && <p className="text-xs text-red-400">{reassignError}</p>}
              <div className="flex gap-3">
                <button onClick={() => setReassignTarget(null)} className="flex-1 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-white text-sm font-semibold transition-colors">Cancel</button>
                <button onClick={handleReassign} disabled={reassignLoading} className="flex-1 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2">
                  {reassignLoading ? <LoadingSpinner /> : 'Reassign'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

