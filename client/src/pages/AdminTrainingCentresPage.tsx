import React, { useState, useEffect } from 'react';
import {
  Search,
  Building2,
  Plus,
  RefreshCw,
  ToggleLeft,
  ToggleRight,
  X,
  CheckCircle2,
  AlertTriangle,
  ChevronRight,
} from 'lucide-react';
import { adminApi } from '../services/api';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { ErrorMessage } from '../components/common/ErrorMessage';

export const AdminTrainingCentresPage: React.FC = () => {
  const [centres, setCentres] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState('');
  const [districts, setDistricts] = useState<any[]>([]);

  // Create TC modal
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    name: '', code: '', districtId: '', accreditationNo: '', address: '', city: '', contactEmail: '', contactPhone: '',
  });
  const [createLoading, setCreateLoading] = useState(false);
  const [createError, setCreateError] = useState('');

  // TC User modal
  const [tcUserModal, setTcUserModal] = useState<any>(null);
  const [tcUserForm, setTcUserForm] = useState({ fullName: '', email: '', password: '' });
  const [tcUserLoading, setTcUserLoading] = useState(false);
  const [tcUserError, setTcUserError] = useState('');
  const [tcUserSuccess, setTcUserSuccess] = useState(false);

  const [toggleLoading, setToggleLoading] = useState<string | null>(null);

  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [cRes, dRes] = await Promise.all([
        adminApi.getTrainingCentres({ search: searchInput || undefined }),
        adminApi.getDistricts(),
      ]);
      setCentres(cRes.data || cRes || []);
      setDistricts(dRes.data || dRes || []);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, []);

  const handleSearch = () => fetchData();

  const handleCreate = async () => {
    if (!createForm.name.trim() || !createForm.code.trim() || !createForm.districtId) {
      setCreateError('Name, code and district are required.');
      return;
    }
    setCreateLoading(true);
    setCreateError('');
    try {
      await adminApi.createTrainingCentre(createForm);
      setCreateOpen(false);
      setCreateForm({ name: '', code: '', districtId: '', accreditationNo: '', address: '', city: '', contactEmail: '', contactPhone: '' });
      fetchData();
    } catch (e: any) {
      setCreateError(e.message);
    } finally {
      setCreateLoading(false);
    }
  };

  const handleToggle = async (tc: any) => {
    setToggleLoading(tc.id);
    try {
      await adminApi.toggleTrainingCentreStatus(tc.id, !tc.isActive);
      fetchData();
    } catch (e: any) {
      alert('Failed: ' + e.message);
    } finally {
      setToggleLoading(null);
    }
  };

  const openTcUserModal = (tc: any) => {
    setTcUserModal(tc);
    setTcUserForm({ fullName: '', email: '', password: '' });
    setTcUserError('');
    setTcUserSuccess(false);
  };

  const handleCreateTcUser = async () => {
    if (!tcUserForm.fullName.trim() || !tcUserForm.email.trim() || !tcUserForm.password.trim()) {
      setTcUserError('All fields are required.');
      return;
    }
    setTcUserLoading(true);
    setTcUserError('');
    try {
      await adminApi.createTcUser({ ...tcUserForm, trainingCentreId: tcUserModal.id });
      setTcUserSuccess(true);
      setTimeout(() => setTcUserModal(null), 1500);
    } catch (e: any) {
      setTcUserError(e.message);
    } finally {
      setTcUserLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Building2 className="w-6 h-6 text-purple-400" /> Training Centres
          </h1>
          <p className="text-sm text-slate-400 mt-1">Manage all accredited training centres across the state.</p>
        </div>
        <button
          onClick={() => { setCreateError(''); setCreateOpen(true); }}
          className="flex items-center gap-2 px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-sm font-semibold transition-colors"
        >
          <Plus className="w-4 h-4" /> Add Training Centre
        </button>
      </div>

      {/* Search */}
      <div className="flex gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search by name, code, district…"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
            className="w-full pl-9 pr-4 py-2 rounded-xl bg-slate-800 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-purple-500"
          />
        </div>
        <button onClick={handleSearch} className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-sm font-semibold transition-colors">Search</button>
        <button onClick={() => { setSearchInput(''); fetchData(); }} className="px-3 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-white text-sm font-semibold transition-colors">
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>

      {/* Table */}
      <div className="bg-slate-900 rounded-2xl border border-slate-800 overflow-hidden">
        {error && <ErrorMessage message={error} />}
        {loading ? (
          <div className="flex items-center justify-center py-20"><LoadingSpinner /></div>
        ) : centres.length === 0 ? (
          <div className="text-center py-16 text-slate-500 text-sm">No training centres found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-xs text-slate-400 uppercase tracking-wider">
                  <th className="px-5 py-3 text-left">Centre</th>
                  <th className="px-5 py-3 text-left">District</th>
                  <th className="px-5 py-3 text-right">Batches</th>
                  <th className="px-5 py-3 text-right">Branches</th>
                  <th className="px-5 py-3 text-center">Status</th>
                  <th className="px-5 py-3 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {centres.map((tc) => (
                  <tr key={tc.id} className="hover:bg-slate-800/40 transition-colors">
                    <td className="px-5 py-3">
                      <p className="font-semibold text-white text-xs">{tc.name}</p>
                      <p className="text-[10px] text-slate-500 font-mono">{tc.code}</p>
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-300">{tc.district?.name || '—'}</td>
                    <td className="px-5 py-3 text-right text-xs text-slate-300">{tc._count?.batches ?? '—'}</td>
                    <td className="px-5 py-3 text-right text-xs text-slate-300">{tc._count?.branches ?? '—'}</td>
                    <td className="px-5 py-3 text-center">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold ${tc.isActive ? 'bg-emerald-900/40 text-emerald-300' : 'bg-red-900/40 text-red-400'}`}>
                        {tc.isActive ? 'ACTIVE' : 'INACTIVE'}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-center">
                      <div className="flex items-center justify-center gap-2">
                        <button
                          onClick={() => openTcUserModal(tc)}
                          className="px-2 py-1 rounded-lg bg-purple-500/10 hover:bg-purple-500/20 text-purple-400 text-xs font-semibold border border-purple-500/20 transition-colors"
                        >
                          Add Login
                        </button>
                        <button
                          onClick={() => handleToggle(tc)}
                          disabled={toggleLoading === tc.id}
                          className={`p-1.5 rounded-lg transition-colors ${tc.isActive ? 'text-emerald-400 hover:bg-emerald-500/10' : 'text-slate-400 hover:bg-slate-700'}`}
                          title={tc.isActive ? 'Deactivate' : 'Activate'}
                        >
                          {toggleLoading === tc.id ? <LoadingSpinner /> : tc.isActive ? <ToggleRight className="w-4 h-4" /> : <ToggleLeft className="w-4 h-4" />}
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

      {/* Create TC Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-lg shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
              <h2 className="text-base font-bold text-white">Add Training Centre</h2>
              <button onClick={() => setCreateOpen(false)} className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                {[
                  { key: 'name', label: 'Centre Name', required: true },
                  { key: 'code', label: 'Centre Code', required: true },
                  { key: 'accreditationNo', label: 'Accreditation No.' },
                  { key: 'address', label: 'Address' },
                  { key: 'city', label: 'City' },
                  { key: 'contactEmail', label: 'Contact Email' },
                  { key: 'contactPhone', label: 'Contact Phone' },
                ].map(({ key, label, required }) => (
                  <div key={key}>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">
                      {label} {required && <span className="text-red-400">*</span>}
                    </label>
                    <input
                      type="text"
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
              </div>
              {createError && <p className="text-xs text-red-400">{createError}</p>}
              <div className="flex gap-3">
                <button onClick={() => setCreateOpen(false)} className="flex-1 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-white text-sm font-semibold transition-colors">Cancel</button>
                <button onClick={handleCreate} disabled={createLoading} className="flex-1 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2">
                  {createLoading ? <LoadingSpinner /> : <><Plus className="w-4 h-4" /> Create Centre</>}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add TC User Modal */}
      {tcUserModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-md shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
              <h2 className="text-base font-bold text-white">Add TC Login — {tcUserModal.name}</h2>
              <button onClick={() => setTcUserModal(null)} className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-6 space-y-4">
              {tcUserSuccess ? (
                <div className="flex items-center gap-3 p-4 rounded-xl bg-emerald-900/20 border border-emerald-500/20 text-emerald-300">
                  <CheckCircle2 className="w-5 h-5" />
                  <span className="text-sm font-semibold">TC user created successfully.</span>
                </div>
              ) : (
                <>
                  {[
                    { key: 'fullName', label: 'Full Name', type: 'text' },
                    { key: 'email', label: 'Email', type: 'email' },
                    { key: 'password', label: 'Password', type: 'password' },
                  ].map(({ key, label, type }) => (
                    <div key={key}>
                      <label className="block text-xs font-semibold text-slate-400 mb-1">{label} <span className="text-red-400">*</span></label>
                      <input
                        type={type}
                        value={(tcUserForm as any)[key]}
                        onChange={(e) => setTcUserForm({ ...tcUserForm, [key]: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-sm text-white focus:outline-none focus:border-purple-500"
                      />
                    </div>
                  ))}
                  {tcUserError && <p className="text-xs text-red-400">{tcUserError}</p>}
                  <div className="flex gap-3">
                    <button onClick={() => setTcUserModal(null)} className="flex-1 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-white text-sm font-semibold transition-colors">Cancel</button>
                    <button onClick={handleCreateTcUser} disabled={tcUserLoading} className="flex-1 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2">
                      {tcUserLoading ? <LoadingSpinner /> : <><Plus className="w-4 h-4" /> Create Login</>}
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

