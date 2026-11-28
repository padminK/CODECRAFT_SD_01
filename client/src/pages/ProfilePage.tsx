import React, { useState, useEffect } from 'react';
import { Building2, ShieldCheck, Mail, Phone, MapPin, Award, UserCheck } from 'lucide-react';
import { tcApi } from '../services/api';
import { TrainingCentreProfile } from '../types';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { ErrorMessage } from '../components/common/ErrorMessage';

export const ProfilePage: React.FC = () => {
  const [profile, setProfile] = useState<TrainingCentreProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchProfile = () => {
    setLoading(true);
    setError(null);
    tcApi
      .getProfile()
      .then((data) => {
        setProfile(data);
        setLoading(false);
      })
      .catch((err) => {
        setError(err.message);
        setLoading(false);
      });
  };

  useEffect(() => {
    fetchProfile();
  }, []);

  if (loading) return <LoadingSpinner message="Loading Training Centre Profile..." size="lg" />;
  if (error) return <ErrorMessage message={error} onRetry={fetchProfile} />;
  if (!profile) return null;

  const { trainingCentre, user } = profile;

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Header Banner */}
      <div className="p-6 rounded-2xl bg-gradient-to-r from-indigo-900/40 via-purple-900/20 to-slate-900 border border-indigo-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-xl bg-indigo-600 flex items-center justify-center text-white shadow-lg shadow-indigo-600/30">
            <Building2 className="w-7 h-7" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-white tracking-tight">{trainingCentre.name}</h1>
            <p className="text-xs text-indigo-300 font-mono mt-0.5">Registration Code: {trainingCentre.code}</p>
          </div>
        </div>

        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-950/80 text-emerald-300 border border-emerald-800/60 self-start sm:self-center">
          <ShieldCheck className="w-4 h-4" />
          <span>Accredited Centre</span>
        </span>
      </div>

      {/* Grid Information */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Centre Information */}
        <div className="p-5 rounded-xl bg-slate-900/60 border border-slate-800 space-y-4">
          <h3 className="text-sm font-bold text-white border-b border-slate-800 pb-2.5 flex items-center gap-2">
            <Award className="w-4 h-4 text-indigo-400" />
            <span>Accreditation & Jurisdiction</span>
          </h3>

          <div className="space-y-3 text-xs">
            <div>
              <span className="text-slate-400 block text-[11px]">Accreditation Number</span>
              <span className="text-white font-mono font-semibold">{trainingCentre.accreditationNo}</span>
            </div>

            <div>
              <span className="text-slate-400 block text-[11px]">Assigned District</span>
              <span className="text-white font-semibold flex items-center gap-1 mt-0.5">
                <MapPin className="w-3.5 h-3.5 text-emerald-400" />
                {trainingCentre.district} ({trainingCentre.districtCode})
              </span>
            </div>

            <div>
              <span className="text-slate-400 block text-[11px]">Campus Address</span>
              <span className="text-slate-200">{trainingCentre.address}</span>
            </div>

            <div>
              <span className="text-slate-400 block text-[11px]">Official Email</span>
              <span className="text-indigo-400 font-mono flex items-center gap-1 mt-0.5">
                <Mail className="w-3.5 h-3.5" />
                {trainingCentre.contactEmail}
              </span>
            </div>

            <div>
              <span className="text-slate-400 block text-[11px]">Contact Telephone</span>
              <span className="text-slate-200 font-mono flex items-center gap-1 mt-0.5">
                <Phone className="w-3.5 h-3.5" />
                {trainingCentre.contactPhone}
              </span>
            </div>
          </div>
        </div>

        {/* Primary Operator / User */}
        <div className="p-5 rounded-xl bg-slate-900/60 border border-slate-800 space-y-4">
          <h3 className="text-sm font-bold text-white border-b border-slate-800 pb-2.5 flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-emerald-400" />
            <span>Authenticated Administrator</span>
          </h3>

          <div className="space-y-3 text-xs">
            <div>
              <span className="text-slate-400 block text-[11px]">Officer Name</span>
              <span className="text-white font-semibold text-sm">{user.fullName}</span>
            </div>

            <div>
              <span className="text-slate-400 block text-[11px]">Account Email</span>
              <span className="text-indigo-400 font-mono">{user.email}</span>
            </div>

            <div>
              <span className="text-slate-400 block text-[11px]">Assigned Role</span>
              <span className="inline-block mt-1 px-2.5 py-0.5 rounded bg-indigo-950/60 text-indigo-300 border border-indigo-800/40 text-[10px] font-mono font-semibold uppercase">
                {user.role}
              </span>
            </div>

            <div className="p-3 rounded-lg bg-slate-950/60 border border-slate-800 text-[11px] text-slate-400 space-y-1">
              <span className="font-semibold text-slate-200 block">RBAC Capabilities:</span>
              <p>&bull; Create & manage training cohort batches</p>
              <p>&bull; Ingest candidate performance & attendance spreadsheets</p>
              <p>&bull; Submit batches for Quality Officer inspection</p>
              <p>&bull; Resubmit returned batches with correction remarks</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
