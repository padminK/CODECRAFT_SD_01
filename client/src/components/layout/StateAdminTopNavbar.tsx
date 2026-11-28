import React from 'react';
import { Menu, ShieldCheck, Award, Layers } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Link } from 'react-router-dom';
import { NotificationBell } from '../common/NotificationBell';

interface StateAdminTopNavbarProps {
  onToggleMobileSidebar: () => void;
}

export const StateAdminTopNavbar: React.FC<StateAdminTopNavbarProps> = ({
  onToggleMobileSidebar,
}) => {
  const { user } = useAuth();

  return (
    <header className="h-16 bg-slate-900 border-b border-slate-800 px-4 md:px-8 flex items-center justify-between sticky top-0 z-30">
      <div className="flex items-center gap-3">
        <button
          onClick={onToggleMobileSidebar}
          className="p-2 -ml-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 md:hidden"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2">
          <span className="hidden sm:inline-block w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
          <span className="text-xs font-semibold text-slate-200">
            State Governance Authority
          </span>
          <span className="hidden md:inline-block text-[11px] text-slate-500">&bull;</span>
          <span className="hidden md:inline-block text-xs text-purple-400 font-mono">
            Full Audit & Verification Jurisdiction
          </span>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <Link
          to="/admin/batches"
          className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold border border-slate-700 transition-colors"
        >
          <Layers className="w-3.5 h-3.5 text-purple-400" />
          <span>Batches</span>
        </Link>

        <Link
          to="/admin/certificates"
          className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-600/10 hover:bg-purple-600/20 text-purple-300 text-xs font-semibold border border-purple-500/20 transition-colors"
        >
          <Award className="w-3.5 h-3.5 text-purple-400" />
          <span>Certificates</span>
        </Link>

        <div className="flex items-center gap-2 pl-3 border-l border-slate-800">
          {/* Live Notification Bell */}
          <NotificationBell />
          <div className="w-8 h-8 rounded-full bg-purple-500/20 border border-purple-500/40 flex items-center justify-center text-purple-300 font-bold text-xs">
            {user?.fullName?.slice(0, 2).toUpperCase() || 'SA'}
          </div>
          <span className="text-xs font-semibold text-white hidden md:inline">
            {user?.fullName}
          </span>
        </div>
      </div>
    </header>
  );
};

