import React, { useState } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import {
  ShieldCheck,
  Lock,
  Mail,
  AlertCircle,
  Building2,
  CheckCircle,
  FileBadge,
  UserCheck,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Quick Demo account selector for effortless evaluation
  const demoAccounts = [
    {
      roleName: 'TC 1 (Central)',
      email: 'tcadmin@skillpass.edu',
      desc: 'National Vocational Inst (TC-101)',
      icon: Building2,
      badgeColor: 'border-indigo-500/30 text-indigo-400 bg-indigo-500/10',
    },
    {
      roleName: 'DO 1 (Central)',
      email: 'do@skillpass.gov.in',
      desc: 'Central Capital District Officer',
      icon: UserCheck,
      badgeColor: 'border-emerald-500/30 text-emerald-400 bg-emerald-500/10',
    },
    {
      roleName: 'DO 2 (North)',
      email: 'do2@skillpass.gov.in',
      desc: 'Northern Coastal District Officer',
      icon: UserCheck,
      badgeColor: 'border-teal-500/30 text-teal-400 bg-teal-500/10',
    },
    {
      roleName: 'Quality Officer',
      email: 'qo@skillpass.gov.in',
      desc: 'State Quality Auditor',
      icon: CheckCircle,
      badgeColor: 'border-amber-500/30 text-amber-400 bg-amber-500/10',
    },
    {
      roleName: 'State Admin',
      email: 'admin@skillpass.gov.in',
      desc: 'Full Platform Governance',
      icon: ShieldCheck,
      badgeColor: 'border-purple-500/30 text-purple-400 bg-purple-500/10',
    },
  ];

  const handleSelectDemo = (demoEmail: string) => {
    setEmail(demoEmail);
    setPassword('password123');
    setErrorMessage(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      setErrorMessage('Please enter both email and password.');
      return;
    }

    try {
      setIsLoading(true);
      setErrorMessage(null);
      const { primaryRole } = await login(email, password);

      // Redirect based on destination or role
      const fromPath = (location.state as any)?.from?.pathname;
      if (fromPath && fromPath !== '/login') {
        navigate(fromPath, { replace: true });
        return;
      }

      switch (primaryRole) {
        case 'TRAINING_CENTRE':
        case 'TRAINING_CENTRE_ADMIN':
          navigate('/tc/dashboard', { replace: true });
          break;
        case 'DISTRICT_OFFICER':
          navigate('/do/dashboard', { replace: true });
          break;
        case 'QUALITY_OFFICER':
          navigate('/qo/dashboard', { replace: true });
          break;
        case 'STATE_ADMIN':
          navigate('/admin/dashboard', { replace: true });
          break;
        default:
          navigate('/tc/dashboard', { replace: true });
      }
    } catch (err: any) {
      setErrorMessage(err.response?.data?.error || err.message || 'Authentication failed.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col justify-center py-12 sm:px-6 lg:px-8 text-slate-100 selection:bg-indigo-500 selection:text-white">
      {/* Background Glow */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -left-40 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl"></div>
        <div className="absolute top-1/2 -right-40 w-96 h-96 bg-purple-500/10 rounded-full blur-3xl"></div>
      </div>

      <div className="sm:mx-auto sm:w-full sm:max-w-md relative z-10">
        {/* Brand Header */}
        <div className="flex justify-center mb-3">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-indigo-600 to-violet-500 flex items-center justify-center text-white shadow-xl shadow-indigo-600/30 ring-4 ring-indigo-500/10">
            <ShieldCheck className="w-8 h-8" />
          </div>
        </div>
        <h2 className="text-center text-3xl font-extrabold text-white tracking-tight">
          SkillPass Portal
        </h2>
        <p className="mt-2 text-center text-xs text-slate-400">
          Decentralized Certificate Issuance, Quality Audit & Verification Platform
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-xl relative z-10 px-4 sm:px-0">
        <div className="bg-slate-900/90 backdrop-blur-xl py-8 px-6 sm:px-10 shadow-2xl rounded-2xl border border-slate-800">
          {/* Demo Credentials Quick Switcher */}
          <div className="mb-6 p-3.5 bg-slate-950/70 border border-slate-800 rounded-xl">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-400 mb-2.5">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Select Pre-Seeded Role to Test Instantly:</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {demoAccounts.map((acc) => (
                <button
                  type="button"
                  key={acc.roleName}
                  onClick={() => handleSelectDemo(acc.email)}
                  className={`text-left p-2 rounded-lg border text-[11px] font-medium transition-all ${acc.badgeColor} hover:brightness-125 focus:ring-2 focus:ring-indigo-500/50`}
                >
                  <div className="flex items-center gap-1.5 font-bold">
                    <acc.icon className="w-3.5 h-3.5" />
                    <span>{acc.roleName}</span>
                  </div>
                  <div className="text-[10px] text-slate-400 truncate mt-0.5">{acc.email}</div>
                </button>
              ))}
            </div>
          </div>

          {errorMessage && (
            <div className="mb-5 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          <form className="space-y-4" onSubmit={handleSubmit}>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Official Email Address
              </label>
              <div className="relative rounded-xl shadow-sm">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Mail className="h-4 w-4" />
                </div>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@skillpass.edu or .gov.in"
                  className="block w-full pl-10 pr-4 py-2.5 bg-slate-950/60 border border-slate-700/80 rounded-xl text-white placeholder-slate-400 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-colors"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Password
              </label>
              <div className="relative rounded-xl shadow-sm">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Lock className="h-4 w-4" />
                </div>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="block w-full pl-10 pr-4 py-2.5 bg-slate-950/60 border border-slate-700/80 rounded-xl text-white placeholder-slate-400 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-colors"
                />
              </div>
              <p className="mt-1 text-[11px] text-slate-400">
                Default seeded password for all demo accounts is <span className="font-mono text-slate-300 font-semibold">password123</span>
              </p>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={isLoading}
                className="w-full flex justify-center items-center py-2.5 px-4 border border-transparent rounded-xl text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-slate-900 focus:ring-indigo-500 shadow-lg shadow-indigo-600/30 transition-all disabled:opacity-50"
              >
                {isLoading ? 'Verifying Credentials...' : 'Sign In to Portal'}
              </button>
            </div>
          </form>

          {/* Public Verification Link */}
          <div className="mt-6 pt-5 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
            <span>Are you an employer or verifier?</span>
            <Link
              to="/verify"
              className="text-indigo-400 hover:text-indigo-300 font-semibold hover:underline flex items-center gap-1"
            >
              Verify Certificate Directly &rarr;
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};

