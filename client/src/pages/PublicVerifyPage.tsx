import React, { useState, useEffect } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Search,
  Award,
  Building,
  Calendar,
  Hash,
  ArrowLeft,
  QrCode,
} from 'lucide-react';
import { publicApi } from '../services/api';
import { LoadingSpinner } from '../components/common/LoadingSpinner';

export const PublicVerifyPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const tokenFromUrl = searchParams.get('token') || '';

  const [inputCode, setInputCode] = useState(tokenFromUrl || 'SKP-2026-CERT-001');
  const [result, setResult] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const performVerification = async (codeToVerify: string) => {
    if (!codeToVerify.trim()) return;

    try {
      setIsLoading(true);
      setErrorMessage(null);
      const res = await publicApi.verifyCertificate(codeToVerify.trim());
      setResult(res);
    } catch (err: any) {
      setResult(null);
      setErrorMessage(err.message || 'Certificate verification failed.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (tokenFromUrl) {
      performVerification(tokenFromUrl);
    }
  }, [tokenFromUrl]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    performVerification(inputCode);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col selection:bg-emerald-500 selection:text-white">
      {/* Top Navbar */}
      <header className="h-16 bg-slate-900 border-b border-slate-800 px-6 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-emerald-600 flex items-center justify-center text-white shadow-md shadow-emerald-600/30">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <span className="font-extrabold text-white text-base tracking-tight">
            SkillPass <span className="text-emerald-400 font-mono text-xs uppercase">Registry</span>
          </span>
        </Link>
        <Link
          to="/login"
          className="text-xs font-semibold text-slate-300 hover:text-white px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 transition-colors"
        >
          Staff & Candidate Login &rarr;
        </Link>
      </header>

      {/* Main Body */}
      <main className="flex-1 max-w-3xl w-full mx-auto px-4 py-12 flex flex-col items-center">
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-semibold mb-3">
            <CheckCircle2 className="w-3.5 h-3.5" /> Public Certificate Verification Authority
          </div>
          <h1 className="text-3xl font-extrabold text-white tracking-tight">
            Verify Vocational Credentials
          </h1>
          <p className="mt-2 text-xs text-slate-400 max-w-lg mx-auto">
            Check the authenticity of state-issued skill certificates using the Certificate Number or QR verification token.
          </p>
        </div>

        {/* Verification Input Box */}
        <form onSubmit={handleSubmit} className="w-full max-w-xl mb-8">
          <div className="relative rounded-2xl shadow-2xl bg-slate-900 border border-slate-800 p-2 flex items-center">
            <Search className="w-5 h-5 text-slate-400 ml-3" />
            <input
              type="text"
              required
              value={inputCode}
              onChange={(e) => setInputCode(e.target.value)}
              placeholder="e.g. SKP-2026-CERT-001 or vtok-..."
              className="w-full bg-transparent border-0 px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={isLoading}
              className="py-2.5 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition-colors shadow-lg shadow-emerald-600/30 disabled:opacity-50"
            >
              {isLoading ? 'Verifying...' : 'Verify Now'}
            </button>
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500 px-2">
            <span>Demo: Try <code className="text-slate-400">SKP-2026-CERT-001</code> or <code className="text-slate-400">vtok-aarav-patel-2026</code></span>
          </div>
        </form>

        {/* Result Card */}
        {isLoading && (
          <div className="py-12 flex flex-col items-center">
            <LoadingSpinner />
            <p className="mt-3 text-xs text-slate-400">Querying cryptographic certificate ledger...</p>
          </div>
        )}

        {errorMessage && (
          <div className="w-full max-w-xl p-5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-3">
            <XCircle className="w-6 h-6 flex-shrink-0 text-rose-400" />
            <div>
              <div className="font-bold text-sm">Certificate Verification Failed</div>
              <div className="text-rose-400/90 mt-0.5">{errorMessage}</div>
            </div>
          </div>
        )}

        {result && (
          <div className="w-full max-w-xl bg-slate-900 border border-emerald-500/40 rounded-3xl p-6 sm:p-8 shadow-2xl relative overflow-hidden">
            {/* Stamp Badge */}
            <div className="flex items-start justify-between border-b border-slate-800 pb-5 mb-5">
              <div>
                <div className="flex items-center gap-2 text-emerald-400 font-extrabold text-sm uppercase tracking-wider">
                  <CheckCircle2 className="w-5 h-5" /> Authenticated & Valid
                </div>
                <h2 className="text-xl font-bold text-white mt-1">
                  {result.candidate?.name}
                </h2>
                <div className="text-xs text-slate-400 mt-0.5 font-mono">
                  Cert No: <span className="text-slate-200 font-semibold">{result.certificateNumber}</span>
                </div>
              </div>

              <div className="w-14 h-14 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                <Award className="w-8 h-8" />
              </div>
            </div>

            {/* Verification Metadata Grid */}
            <div className="space-y-4 text-xs">
              <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800">
                <div className="text-[10px] text-slate-400 uppercase font-semibold mb-1">
                  Vocational Qualification
                </div>
                <div className="text-sm font-bold text-white">{result.course?.title}</div>
                <div className="text-slate-400 mt-0.5">
                  Course Code: {result.course?.code} &bull; Duration: {result.course?.durationHours} Hours &bull; Level: {result.course?.level}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
                  <div className="text-[10px] text-slate-400 uppercase font-semibold mb-1">
                    Accredited Training Centre
                  </div>
                  <div className="font-bold text-slate-200">{result.trainingCentre?.name}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    {result.trainingCentre?.district}, {result.trainingCentre?.state}
                  </div>
                  <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                    Accreditation: {result.trainingCentre?.accreditationNo}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
                  <div className="text-[10px] text-slate-400 uppercase font-semibold mb-1">
                    Performance & Grade
                  </div>
                  <div className="text-base font-bold text-emerald-400 font-mono">
                    {result.candidate?.grade || 'PASSED'}
                  </div>
                  <div className="text-slate-400 mt-0.5">
                    Total Marks: <span className="font-mono text-white">{result.candidate?.totalMarks}%</span>
                  </div>
                </div>
              </div>

              {/* Cryptographic Hash */}
              <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 font-mono text-[10px] text-slate-400 break-all">
                <div className="text-[9px] uppercase tracking-wider text-slate-500 mb-0.5 font-sans">
                  Cryptographic Verification Fingerprint (SHA-256)
                </div>
                {result.uniqueHash}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

