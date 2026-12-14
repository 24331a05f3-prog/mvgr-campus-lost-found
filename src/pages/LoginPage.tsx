import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Lock, Mail, RotateCcw, ShieldCheck, UserCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { localStore } from '../services/localStore';

export function LoginPage() {
  const { config, demoMode, signInDemo, signInGoogle, sendEmailOtp, resetDemoData } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const demoAccounts = demoMode ? localStore.listDemoAccounts() : [];

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setSubmitting(true);
    try {
      if (demoMode) {
        await signInDemo(email, name);
        navigate('/');
      } else {
        await sendEmailOtp(email);
        setInfo(
          `A sign-in link has been sent to ${email}. Open the link in your college inbox to continue.`
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError(null);
    setSubmitting(true);
    try {
      await signInGoogle();
      navigate('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickDemoLogin = async (demoEmail: string) => {
    setError(null);
    setSubmitting(true);
    try {
      await signInDemo(demoEmail);
      navigate('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-navy-900 via-navy-800 to-navy-900 flex items-center justify-center p-4">
      <div className="max-w-4xl w-full grid md:grid-cols-5 bg-white dark:bg-slate-900 rounded-2xl shadow-2xl overflow-hidden border border-navy-700/40">
        {/* Left Info Column */}
        <div className="md:col-span-2 bg-navy-800 text-white p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-crimson-600/20 border border-crimson-500/40 px-3 py-1 text-xs font-semibold text-crimson-200 mb-4">
              <Lock className="h-3.5 w-3.5" />
              College-Only Portal
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Campus Lost &amp; Found
            </h1>
            <p className="text-navy-200 text-sm mt-2">{config.collegeName}</p>
            <ul className="mt-6 space-y-3 text-sm text-navy-100">
              <li className="flex items-start gap-2">
                <ShieldCheck className="h-4 w-4 text-crimson-400 shrink-0 mt-0.5" />
                <span>
                  Strict <code className="font-mono text-white">@{config.collegeDomain}</code>{' '}
                  domain check enforced on client &amp; server.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>Automatic matching alerts &amp; hidden-detail ownership verification.</span>
              </li>
              <li className="flex items-start gap-2">
                <UserCheck className="h-4 w-4 text-amber-300 shrink-0 mt-0.5" />
                <span>Secure Department Office custody &amp; permanent Return Log.</span>
              </li>
            </ul>
          </div>
          <p className="text-xs text-navy-300 mt-8">
            Personal Gmail, Yahoo, or external accounts are automatically blocked.
          </p>
        </div>

        {/* Right Sign-In Column */}
        <div className="md:col-span-3 p-6 sm:p-8">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Sign in with your college email
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Use your official <span className="font-semibold">@{config.collegeDomain}</span>{' '}
            address.
          </p>

          {error && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2.5 rounded-xl border border-red-300 bg-red-50 dark:bg-red-950/50 dark:border-red-800 p-3.5 text-sm text-red-800 dark:text-red-200"
            >
              <AlertCircle className="h-5 w-5 shrink-0 mt-0.5 text-crimson-600" />
              <div>
                <p className="font-semibold">{error}</p>
                <p className="text-xs mt-0.5">
                  Example valid email: <code>24331a0501@{config.collegeDomain}</code>
                </p>
              </div>
            </div>
          )}

          {info && (
            <div
              role="status"
              className="mt-4 rounded-xl border border-emerald-300 bg-emerald-50 p-3.5 text-sm text-emerald-800"
            >
              {info}
            </div>
          )}

          {!demoMode && (
            <div className="mt-5">
              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={submitting}
                className="w-full touch-target inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2.5 text-sm font-semibold text-slate-800 dark:text-white hover:bg-slate-50 dark:hover:bg-slate-700 transition shadow-sm"
              >
                Continue with College Google Account
              </button>
              <div className="relative my-5 text-center">
                <span className="bg-white dark:bg-slate-900 px-3 text-xs uppercase tracking-wider text-slate-400 relative z-10">
                  Or sign in via Email Link (OTP)
                </span>
                <div className="absolute inset-x-0 top-1/2 border-t border-slate-200 dark:border-slate-800" />
              </div>
            </div>
          )}

          <form onSubmit={handleEmailSubmit} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="college-email"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                College Email Address *
              </label>
              <div className="relative">
                <Mail className="h-4 w-4 text-slate-400 absolute left-3.5 top-3.5" />
                <input
                  id="college-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={`rollnumber@${config.collegeDomain}`}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 pl-10 pr-4 py-2.5 text-sm focus:border-navy-600 focus:ring-2 focus:ring-navy-600/20"
                />
              </div>
            </div>

            {demoMode && (
              <div>
                <label
                  htmlFor="display-name"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Full Name (optional for new demo account)
                </label>
                <input
                  id="display-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Priya Chowdary"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2.5 text-sm focus:border-navy-600 focus:ring-2 focus:ring-navy-600/20"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full touch-target rounded-xl bg-navy-800 hover:bg-navy-700 text-white font-semibold py-2.5 px-4 text-sm transition shadow-sm disabled:opacity-60"
            >
              {submitting
                ? 'Verifying...'
                : demoMode
                  ? 'Sign In to Portal'
                  : 'Send College Email Sign-In Link'}
            </button>
          </form>

          {demoMode && (
            <div className="mt-7 pt-5 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Quick Demo Accounts (Seeded MVGR Data)
                </h3>
                <button
                  type="button"
                  onClick={resetDemoData}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-crimson-600"
                >
                  <RotateCcw className="h-3 w-3" /> Reset Seed
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {demoAccounts.map((acc) => (
                  <button
                    key={acc.uid}
                    type="button"
                    onClick={() => handleQuickDemoLogin(acc.email)}
                    className="text-left rounded-xl border border-slate-200 dark:border-slate-700 hover:border-navy-500 hover:bg-navy-50/50 dark:hover:bg-navy-900/40 p-2.5 transition"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {acc.displayName}
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                          acc.role === 'admin'
                            ? 'bg-amber-100 text-amber-800'
                            : acc.role === 'staff'
                              ? 'bg-crimson-100 text-crimson-700'
                              : 'bg-navy-100 text-navy-800'
                        }`}
                      >
                        {acc.role === 'staff' ? acc.officeName : acc.role}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 truncate mt-0.5">{acc.email}</p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
