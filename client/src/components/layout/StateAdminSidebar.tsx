import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Layers,
  Award,
  Building2,
  ShieldCheck,
  CheckCircle2,
  BookOpen,
  Activity,
  LogOut,
  ShieldAlert,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

interface StateAdminSidebarProps {
  onCloseMobile?: () => void;
}

export const StateAdminSidebar: React.FC<StateAdminSidebarProps> = ({ onCloseMobile }) => {
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  const handleLogout = async () => {
    if (window.confirm('Are you sure you want to log out of the State Administration portal?')) {
      await logout();
      navigate('/login');
    }
  };

  const navItems = [
    { label: 'Overview', path: '/admin/dashboard', icon: LayoutDashboard },
    { label: 'All Batches', path: '/admin/batches', icon: Layers },
    { label: 'Certificates', path: '/admin/certificates', icon: Award },
    { label: 'Training Centres', path: '/admin/training-centres', icon: Building2 },
    { label: 'District Officers', path: '/admin/district-officers', icon: ShieldCheck },
    { label: 'Quality Officers', path: '/admin/quality-officers', icon: CheckCircle2 },
    { label: 'Course Rules', path: '/admin/course-rules', icon: BookOpen },
    { label: 'Audit Logs', path: '/admin/audit-logs', icon: Activity },
  ];

  return (
    <aside className="w-64 bg-slate-900 border-r border-slate-800 flex flex-col h-full text-slate-300 select-none">
      {/* Brand Header */}
      <div className="h-16 px-5 flex items-center gap-3 border-b border-slate-800 bg-slate-950/60">
        <div className="w-9 h-9 rounded-lg bg-purple-600 flex items-center justify-center text-white shadow-md shadow-purple-600/30">
          <ShieldAlert className="w-5 h-5 font-bold" />
        </div>
        <div>
          <div className="font-bold text-white text-base leading-tight tracking-tight flex items-center gap-1.5">
            SkillPass <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-400 border border-purple-500/30">ADMIN</span>
          </div>
          <p className="text-[11px] text-slate-400 font-medium">State Governance Authority</p>
        </div>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        <div className="px-3 pb-2 text-[10px] font-bold tracking-wider text-slate-500 uppercase">
          State Administration
        </div>

        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.path}
              to={item.path}
              onClick={onCloseMobile}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all group ${
                  isActive
                    ? 'bg-purple-600 text-white shadow-lg shadow-purple-600/20'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                }`
              }
            >
              <Icon className="w-4 h-4 flex-shrink-0" />
              <span className="flex-1 truncate">{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      {/* Bottom Profile & Logout */}
      <div className="p-3 border-t border-slate-800 bg-slate-950/40">
        <div className="flex items-center gap-3 px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 mb-2">
          <div className="w-8 h-8 rounded-lg bg-purple-500/20 border border-purple-500/30 flex items-center justify-center text-purple-400 font-bold text-xs">
            SA
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold text-white truncate">{user?.fullName || 'State Administrator'}</p>
            <p className="text-[10px] text-slate-400 truncate">{user?.email}</p>
          </div>
        </div>

        <button
          onClick={handleLogout}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-rose-400 hover:bg-rose-500/10 border border-rose-500/20 transition-colors"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign Out</span>
        </button>
      </div>
    </aside>
  );
};

