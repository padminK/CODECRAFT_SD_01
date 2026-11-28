import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldAlert, ArrowLeft } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const UnauthorizedPage: React.FC = () => {
  const { user, logout } = useAuth();

  const getDashboardPath = () => {
    if (!user) return '/login';
    switch (user.role) {
      case 'TRAINING_CENTRE':
      case 'TRAINING_CENTRE_ADMIN':
        return '/tc/dashboard';
      case 'DISTRICT_OFFICER':
        return '/do/dashboard';
      case 'QUALITY_OFFICER':
        return '/qo/dashboard';
      case 'STATE_ADMIN':
        return '/admin/dashboard';
      case 'CANDIDATE':
        return '/candidate/dashboard';
      default:
        return '/login';
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center px-4">
      <div className="max-w-md w-full text-center bg-slate-900 border border-slate-800 rounded-2xl p-8 shadow-2xl">
        <div className="w-16 h-16 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-400 flex items-center justify-center mx-auto mb-5">
          <ShieldAlert className="w-8 h-8" />
        </div>
        <h1 className="text-2xl font-bold text-white mb-2">Access Denied (403)</h1>
        <p className="text-sm text-slate-400 mb-6">
          Your account role (<span className="font-mono text-amber-400 font-semibold">{user?.role || 'Guest'}</span>) is not authorized to access this specific portal section.
        </p>

        <div className="flex flex-col gap-3">
          <Link
            to={getDashboardPath()}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-medium text-sm transition-colors shadow-lg shadow-indigo-600/20"
          >
            <ArrowLeft className="w-4 h-4" />
            Go to Your Authorized Dashboard
          </Link>
          <button
            onClick={() => logout()}
            className="w-full py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium text-sm transition-colors"
          >
            Switch Account (Logout)
          </button>
        </div>
      </div>
    </div>
  );
};

