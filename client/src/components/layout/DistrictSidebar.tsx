import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Clock,
  Layers,
  RefreshCw,
  CheckCircle2,
  AlertOctagon,
  Building2,
  UserCheck,
  LogOut,
  MapPin,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

interface DistrictSidebarProps {
  onCloseMobile?: () => void;
}

export const DistrictSidebar: React.FC<DistrictSidebarProps> = ({ onCloseMobile }) => {
  const navigate = useNavigate();
  const { user, context, logout } = useAuth();

  const handleLogout = async () => {
    if (window.confirm('Are you sure you want to log out of the District Governance portal?')) {
      await logout();
      navigate('/login');
    }
  };

  const navItems = [
    { label: 'Dashboard', path: '/do/dashboard', icon: LayoutDashboard },
    { label: 'Pending Review', path: '/do/batches/pending', icon: Clock, badge: 'Actionable' },
    { label: 'All Batches', path: '/do/batches', icon: Layers },
    { label: 'Under Quality Review', path: '/do/batches/forwarded', icon: RefreshCw },
    { label: 'Approved Batches', path: '/do/batches/approved', icon: CheckCircle2 },
    { label: 'Returned Batches', path: '/do/batches/returned', icon: AlertOctagon },
    { label: 'Training Centres', path: '/do/centres', icon: Building2 },
    { label: 'Officer Profile', path: '/do/profile', icon: UserCheck },
  ];

  const districtName = context?.district?.name || 'Assigned District';
  const districtCode = context?.district?.code || 'DST-OFFICIAL';

  return (
    <aside className="w-64 bg-slate-900 border-r border-slate-800 flex flex-col h-full text-slate-300 select-none">
      {/* Brand Header */}
      <div className="h-16 px-5 flex items-center gap-3 border-b border-slate-800 bg-slate-950/60">
        <div className="w-9 h-9 rounded-lg bg-emerald-600 flex items-center justify-center text-white shadow-md shadow-emerald-600/30">
          <ShieldCheck className="w-5 h-5" />
        </div>
        <div>
          <div className="font-bold text-white text-base leading-tight tracking-tight flex items-center gap-1.5">
            SkillPass <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">DO</span>
          </div>
          <p className="text-[11px] text-slate-400 font-medium">District Officer Portal</p>
        </div>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        <div className="px-3 pb-2 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
          District Oversight
        </div>
        {navItems.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            onClick={onCloseMobile}
            className={({ isActive }) =>
              `flex items-center justify-between px-3 py-2.5 rounded-lg text-xs font-medium transition-all ${
                isActive
                  ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/20 font-semibold'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
              }`
            }
          >
            <div className="flex items-center gap-2.5">
              <item.icon className="w-4 h-4" />
              <span>{item.label}</span>
            </div>
            {item.badge && (
              <span className="px-1.5 py-0.5 text-[9px] font-bold rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">
                {item.badge}
              </span>
            )}
          </NavLink>
        ))}
      </nav>

      {/* District Jurisdiction Card */}
      <div className="px-3 pb-3">
        <div className="p-3 rounded-lg bg-slate-950/60 border border-slate-800 text-[11px]">
          <div className="flex items-center gap-2 text-emerald-400 font-semibold mb-1">
            <MapPin className="w-3.5 h-3.5" />
            <span>District Jurisdiction</span>
          </div>
          <p className="text-slate-200 font-medium truncate">{districtName}</p>
          <p className="text-slate-400 font-mono text-[10px]">Code: {districtCode}</p>
        </div>
      </div>

      {/* Logout Action */}
      <div className="p-3 border-t border-slate-800">
        <button
          onClick={handleLogout}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-rose-400 hover:text-rose-300 hover:bg-rose-950/30 transition-colors"
        >
          <LogOut className="w-4 h-4" />
          <span>Logout</span>
        </button>
      </div>
    </aside>
  );
};

