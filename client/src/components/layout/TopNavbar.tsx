import React from 'react';
import { Menu, Shield, ChevronRight } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { NotificationBell } from '../common/NotificationBell';

interface TopNavbarProps {
  onToggleMobileSidebar: () => void;
  centreName?: string;
  centreCode?: string;
  districtName?: string;
}

export const TopNavbar: React.FC<TopNavbarProps> = ({
  onToggleMobileSidebar,
}) => {
  const location = useLocation();
  const { user, context } = useAuth();

  const centreName = context?.trainingCentre?.name || 'National Vocational Inst.';
  const centreCode = context?.trainingCentre?.code || 'TC-SKILL-101';
  const districtName = context?.trainingCentre?.district || 'Central Capital District';

  // Compute clean breadcrumb
  const getBreadcrumb = () => {
    const path = location.pathname;
    if (path.includes('/tc/dashboard')) return 'Dashboard Overview';
    if (path.includes('/tc/batches/create')) return 'Create New Batch';
    if (path.includes('/tc/batches/upload')) return 'Upload Candidate Records';
    if (path.includes('/tc/batches/pending')) return 'Pending Approvals';
    if (path.includes('/tc/batches/returned')) return 'Returned Batches';
    if (path.includes('/tc/batches/approved')) return 'Approved Batches';
    if (path.includes('/tc/batches/')) return 'Batch Details & Audit Log';
    if (path.includes('/tc/batches')) return 'All Batches Registry';
    if (path.includes('/tc/profile')) return 'Training Centre Profile';
    return 'Training Centre';
  };

  return (
    <header className="h-16 bg-slate-900 border-b border-slate-800 px-4 md:px-6 flex items-center justify-between sticky top-0 z-30 shadow-sm">
      <div className="flex items-center gap-3">
        <button
          onClick={onToggleMobileSidebar}
          className="md:hidden p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 focus:outline-none"
          aria-label="Toggle navigation"
        >
          <Menu className="w-5 h-5" />
        </button>

        {/* Breadcrumb Info */}
        <div className="flex items-center gap-2 text-xs">
          <span className="text-slate-400 font-medium">Training Centre</span>
          <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
          <span className="text-white font-semibold">{getBreadcrumb()}</span>
        </div>
      </div>

      {/* Right User & Context Badges */}
      <div className="flex items-center gap-3 md:gap-4">
        {/* District Tag */}
        <div className="hidden sm:flex flex-col text-right">
          <span className="text-xs font-semibold text-slate-200">{centreName}</span>
          <span className="text-[10px] text-slate-400 font-mono">
            {districtName} &bull; {centreCode}
          </span>
        </div>

        {/* Live Notification Bell */}
        <NotificationBell />

        {/* Profile Avatar */}
        <div className="flex items-center gap-2 pl-2 border-l border-slate-800">
          <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-indigo-600 to-violet-500 flex items-center justify-center text-white text-xs font-bold ring-2 ring-indigo-500/20">
            TC
          </div>
          <div className="hidden lg:flex flex-col text-left">
            <span className="text-xs font-semibold text-white leading-tight">{user?.fullName || 'Centre Admin'}</span>
            <span className="text-[10px] text-emerald-400 flex items-center gap-1">
              <Shield className="w-2.5 h-2.5" /> Verified TC
            </span>
          </div>
        </div>
      </div>
    </header>
  );
};
