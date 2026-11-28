import React, { useState, useEffect } from 'react';
import {
  Building2,
  MapPin,
  Mail,
  Phone,
  Layers,
  Users,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { doApi } from '../services/api';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { ErrorMessage } from '../components/common/ErrorMessage';
import { EmptyState } from '../components/common/EmptyState';

export const DistrictCentresPage: React.FC = () => {
  const [centres, setCentres] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const fetchCentres = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await doApi.getTrainingCentres();
      setCentres(data || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load accredited centres');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCentres();
  }, []);

  const filteredCentres = centres.filter((c) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    return (
      c.name?.toLowerCase().includes(q) ||
      c.code?.toLowerCase().includes(q) ||
      c.accreditationNo?.toLowerCase().includes(q) ||
      c.address?.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-800">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Accredited Training Centres</h1>
          <p className="text-xs text-slate-400 mt-1">
            Directory of approved vocational institutes and operating branches under this District jurisdiction.
          </p>
        </div>

        {/* Search */}
        <div className="relative w-full sm:w-72">
          <input
            type="text"
            placeholder="Search centre, code or accreditation..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-slate-900 border border-slate-800 rounded-lg pl-9 pr-4 py-2 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
          />
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="py-24 flex flex-col items-center justify-center">
          <LoadingSpinner />
          <p className="mt-3 text-xs text-slate-400">Loading district training centres...</p>
        </div>
      ) : error ? (
        <div className="p-8">
          <ErrorMessage message={error} onRetry={fetchCentres} />
        </div>
      ) : filteredCentres.length === 0 ? (
        <div className="py-16">
          <EmptyState
            title="No Training Centres Found"
            description="No accredited centres match your search criteria in this district."
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredCentres.map((centre) => (
            <div
              key={centre.id}
              className="bg-slate-900 border border-slate-800 rounded-xl p-5 hover:border-slate-700 transition-all flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="w-9 h-9 rounded-lg bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 flex items-center justify-center flex-shrink-0">
                    <Building2 className="w-5 h-5" />
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${
                      centre.isActive
                        ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                        : 'bg-rose-500/10 text-rose-400 border-rose-500/20'
                    }`}
                  >
                    {centre.isActive ? 'ACTIVE' : 'INACTIVE'}
                  </span>
                </div>

                <h3 className="font-bold text-white text-sm mt-3">{centre.name}</h3>
                <div className="text-[11px] font-mono text-indigo-400 mt-0.5">
                  Code: {centre.code} &bull; Acc: {centre.accreditationNo}
                </div>

                <div className="mt-3 space-y-1.5 text-xs text-slate-400 border-t border-slate-800/80 pt-3">
                  <div className="flex items-center gap-2">
                    <MapPin className="w-3.5 h-3.5 text-slate-500 flex-shrink-0" />
                    <span className="truncate">{centre.address || 'District Campus'}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Mail className="w-3.5 h-3.5 text-slate-500 flex-shrink-0" />
                    <span className="truncate">{centre.contactEmail}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Phone className="w-3.5 h-3.5 text-slate-500 flex-shrink-0" />
                    <span>{centre.contactPhone}</span>
                  </div>
                </div>

                {/* Branches Preview */}
                {centre.branches && centre.branches.length > 0 && (
                  <div className="mt-3 pt-3 border-t border-slate-800/80">
                    <span className="text-[10px] uppercase font-semibold text-slate-500 tracking-wider">
                      Operating Branches ({centre.branches.length})
                    </span>
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                      {centre.branches.map((b: any) => (
                        <span
                          key={b.id}
                          className="px-2 py-0.5 rounded bg-slate-950 text-slate-300 font-mono text-[10px] border border-slate-800"
                        >
                          {b.code} ({b.name})
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-4 pt-3 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
                <span className="flex items-center gap-1 font-mono">
                  <Layers className="w-3.5 h-3.5 text-slate-500" />
                  {centre._count?.batches || 0} Batches
                </span>
                <span className="flex items-center gap-1 font-mono">
                  <Users className="w-3.5 h-3.5 text-slate-500" />
                  {centre._count?.staff || 0} Staff
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

