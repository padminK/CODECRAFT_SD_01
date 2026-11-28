import React from 'react';
import {
  ShieldCheck,
  UserCheck,
  Mail,
  Phone,
  MapPin,
  Building2,
  Calendar,
  CheckCircle2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const DistrictProfilePage: React.FC = () => {
  const { user, context } = useAuth();

  const district = context?.district || {
    name: 'Central Capital District',
    code: 'DST-CENTRAL',
    state: 'National Skill Territory',
  };

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Header */}
      <div className="pb-2 border-b border-slate-800">
        <h1 className="text-2xl font-bold text-white tracking-tight">District Officer Profile</h1>
        <p className="text-xs text-slate-400 mt-1">
          Official identity and regional governance credentials for vocational education oversight.
        </p>
      </div>

      {/* Main Profile Card */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 sm:p-8 shadow-sm">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5 pb-6 border-b border-slate-800">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-emerald-600 to-teal-500 flex items-center justify-center text-white text-2xl font-extrabold shadow-lg shadow-emerald-600/20 ring-4 ring-emerald-500/10">
            DO
          </div>
          <div className="flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-bold text-white">{user?.fullName || 'District Officer'}</h2>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                DISTRICT OFFICER
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Authorized Government Official &bull; SkillPass Governance Network
            </p>
          </div>
        </div>

        {/* Credentials Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-6">
          <div className="space-y-4">
            <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Account Information</h3>
            <div className="space-y-3 text-xs">
              <div>
                <span className="text-slate-500 block text-[11px]">Official Email</span>
                <span className="text-white font-medium flex items-center gap-1.5 mt-0.5 font-mono">
                  <Mail className="w-3.5 h-3.5 text-slate-400" />
                  {user?.email || 'do@skillpass.gov.in'}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block text-[11px]">Contact Phone</span>
                <span className="text-white font-medium flex items-center gap-1.5 mt-0.5 font-mono">
                  <Phone className="w-3.5 h-3.5 text-slate-400" />
                  {user?.phone || '+91 98765 43210'}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block text-[11px]">Role Permission</span>
                <span className="text-emerald-400 font-semibold flex items-center gap-1.5 mt-0.5">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  First-Level Administrative Review & Endorsement
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Jurisdiction Assignment</h3>
            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5 text-xs">
              <div className="flex items-center gap-2 text-emerald-400 font-bold">
                <MapPin className="w-4 h-4" />
                <span>{district.name}</span>
              </div>
              <div className="text-[11px] text-slate-400 font-mono">
                Jurisdiction Code: <span className="text-slate-200">{district.code}</span>
              </div>
              <div className="text-[11px] text-slate-400">
                State / Region: <span className="text-slate-200">{district.state || 'National Territory'}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Governance Scope Notice */}
        <div className="mt-8 p-4 rounded-xl bg-emerald-500/5 border border-emerald-500/20 text-xs text-slate-300">
          <div className="flex items-center gap-2 font-bold text-emerald-400 mb-1">
            <CheckCircle2 className="w-4 h-4" />
            <span>District Oversight Mandate</span>
          </div>
          <p className="text-slate-400 text-[11px] leading-relaxed">
            As a designated District Officer, your sign-off confirms that Training Centre batch records, attendance percentage thresholds, and candidate trade enrolment have undergone field audit verification. Endorsed batches are immediately dispatched to the State Quality Officer for secondary quality assessment.
          </p>
        </div>
      </div>
    </div>
  );
};

