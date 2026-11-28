import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  PlusCircle,
  UploadCloud,
  Layers,
  Clock,
  AlertOctagon,
  CheckCircle2,
  UserCheck,
  LogOut,
  Building2,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

interface SidebarProps {
  onCloseMobile?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ onCloseMobile }) => {
  const navigate = useNavigate();
  const { context, logout } = useAuth();

  const handleLogout = async () => {
    if (window.confirm('Are you sure you want to log out of the Training Centre portal?')) {
      await logout();
      navigate('/login');
    }
  };

  const navItems = [
    { label: 'Dashboard', path: '/tc/dashboard', icon: LayoutDashboard },
    { label: 'Create Batch', path: '/tc/batches/create', icon: PlusCircle },
    { label: 'Upload Candidates', path: '/tc/batches/upload', icon: UploadCloud },
    { label: 'All Batches', path: '/tc/batches', icon: Layers },
    { label: 'Pending Approvals', path: '/tc/batches/pending', icon: Clock },
    { label: 'Returned Batches', path: '/tc/batches/returned', icon: AlertOctagon, badge: 'Needs Attention' },
    { label: 'Approved Batches', path: '/tc/batches/approved', icon: CheckCircle2 },
    { label: 'Profile', path: '/tc/profile', icon: UserCheck },
  ];

  const tcName = context?.trainingCentre?.name || 'National Vocational Inst.';
  const tcCode = context?.trainingCentre?.code || 'TC-SKILL-101';

  return (
    <aside className="w-64 bg-slate-900 border-r border-slate-800 flex flex-col h-full text-slate-300 select-none">
      {/* Brand Header */}
      <div className="h-16 px-5 flex items-center gap-3 border-b border-slate-800 bg-slate-950/60">
        <div className="w-9 h-9 rounded-lg bg-indigo-600 flex items-center justify-center text-white shadow-md shadow-indigo-600/30">
          <ShieldCheck className="w-5 h-5" />
        </div>
        <div>
          <div className="font-bold text-white text-base leading-tight tracking-tight flex items-center gap-1.5">
            SkillPass <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">TC</span>
          </div>
          <p className="text-[11px] text-slate-400 font-medium">Training Centre Portal</p>
        </div>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        <div className="px-3 pb-2 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
          Batch Operations
        </div>
        {navItems.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            onClick={onCloseMobile}
            className={({ isActive }) =>
              `flex items-center justify-between px-3 py-2.5 rounded-lg text-xs font-medium transition-all ${
                isActive
                  ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/20 font-semibold'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
              }`
            }
          >
            <div className="flex items-center gap-2.5">
              <item.icon className="w-4 h-4" />
              <span>{item.label}</span>
            </div>
            {item.badge && (
              <span className="w-2 h-2 rounded-full bg-rose-500 ring-2 ring-slate-900 animate-pulse" />
            )}
          </NavLink>
        ))}
      </nav>

      {/* Centre Affiliation Card */}
      <div className="px-3 pb-3">
        <div className="p-3 rounded-lg bg-slate-950/60 border border-slate-800 text-[11px]">
          <div className="flex items-center gap-2 text-indigo-400 font-semibold mb-1">
            <Building2 className="w-3.5 h-3.5" />
            <span>Accredited Centre</span>
          </div>
          <p className="text-slate-200 font-medium truncate">{tcName}</p>
          <p className="text-slate-400 font-mono text-[10px]">Code: {tcCode}</p>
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
