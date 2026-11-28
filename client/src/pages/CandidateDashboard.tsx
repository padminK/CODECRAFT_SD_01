import React from 'react';
import { Link } from 'react-router-dom';
import { Award, ArrowRight, ShieldCheck } from 'lucide-react';

export const CandidateDashboard: React.FC = () => {
  return (
    <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center space-y-6 shadow-2xl">
        <div className="w-16 h-16 bg-purple-600/20 border border-purple-500/30 rounded-2xl flex items-center justify-center mx-auto text-purple-400">
          <Award className="w-8 h-8" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-white">Public Certificate Verification</h1>
          <p className="text-sm text-slate-400 mt-2">
            SkillPass candidate accounts have transitioned to direct cryptographic public verification. No login is required to inspect and verify authentic credentials.
          </p>
        </div>
        <div className="p-4 rounded-xl bg-slate-800 border border-slate-700 text-xs text-slate-300 flex items-center gap-3 text-left">
          <ShieldCheck className="w-5 h-5 text-emerald-400 flex-shrink-0" />
          <span>Enter your certificate number or scan the QR code printed on your official certificate.</span>
        </div>
        <Link
          to="/verify"
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-sm font-semibold transition-colors shadow-lg shadow-purple-600/30"
        >
          Go to Public Verification <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    </div>
  );
};
