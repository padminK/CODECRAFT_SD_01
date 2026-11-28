import React from 'react';
import { Menu, Shield, ChevronRight, Building } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { NotificationBell } from '../common/NotificationBell';

interface DistrictTopNavbarProps {
  onToggleMobileSidebar: () => void;
  districtName?: string;
  districtCode?: string;
}

export const DistrictTopNavbar: React.FC<DistrictTopNavbarProps> = ({
  onToggleMobileSidebar,
}) => {
  const location = useLocation();
  const { user, context } = useAuth();

  const districtName = context?.district?.name || 'Assigned District';
  const districtCode = context?.district?.code || 'DST-OFFICIAL';

  // Compute clean breadcrumb
  const getBreadcrumb = () => {
    const path = location.pathname;
    if (path === '/do/dashboard') return 'District Overview';
    if (path.includes('/do/batches/pending')) return 'Pending Review Queue';
    if (path.includes('/do/batches/forwarded')) return 'Under Quality Review';
    if (path.includes('/do/batches/approved')) return 'Approved Batches';
    if (path.includes('/do/batches/returned')) return 'Returned Batches';
    if (path.includes('/do/batches/')) return 'Batch Inspection & Audit';
    if (path.includes('/do/batches')) return 'All Batches Registry';
    if (path.includes('/do/centres')) return 'Accredited Training Centres';
    if (path.includes('/do/profile')) return 'Officer Profile';
    return 'District Administration';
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
          <span className="text-slate-400 font-medium">District Officer</span>
          <ChevronRight className="w-3.5 h-3.5 text-slate-600" />
          <span className="text-white font-semibold">{getBreadcrumb()}</span>
        </div>
      </div>

      {/* Right User & Context Badges */}
      <div className="flex items-center gap-3 md:gap-4">
        {/* District Tag */}
        <div className="hidden sm:flex flex-col text-right">
          <span className="text-xs font-semibold text-slate-200">{districtName}</span>
          <span className="text-[10px] text-slate-400 font-mono">
            Jurisdiction Code: {districtCode}
          </span>
        </div>

        {/* Live Notification Bell */}
        <NotificationBell />

        {/* Profile Avatar */}
        <div className="flex items-center gap-2 pl-2 border-l border-slate-800">
          <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-emerald-600 to-teal-500 flex items-center justify-center text-white text-xs font-bold ring-2 ring-emerald-500/20">
            DO
          </div>
          <div className="hidden lg:flex flex-col text-left">
            <span className="text-xs font-semibold text-white leading-tight">{user?.fullName || 'District Officer'}</span>
            <span className="text-[10px] text-emerald-400 flex items-center gap-1 font-medium">
              <Shield className="w-2.5 h-2.5" /> Verified Official
            </span>
          </div>
        </div>
      </div>
    </header>
  );
};

