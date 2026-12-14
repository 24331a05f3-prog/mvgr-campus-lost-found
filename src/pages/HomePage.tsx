import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  ClipboardList,
  PlusCircle,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function HomePage() {
  const { user, config } = useAuth();

  return (
    <div className="space-y-8">
      {/* Hero Section */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-navy-900 via-navy-800 to-navy-700 text-white p-6 sm:p-10 shadow-lg">
        <div className="max-w-3xl relative z-10">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/10 border border-white/20 px-3 py-1 text-xs font-semibold text-navy-100 mb-4">
            <ShieldCheck className="h-3.5 w-3.5 text-crimson-400" />
            Verified @{config.collegeDomain} Campus Network
          </div>
          <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight leading-tight">
            Lost something on campus? Found an item in class or the library?
          </h1>
          <p className="mt-3 text-sm sm:text-base text-navy-100 leading-relaxed max-w-2xl">
            Report lost or found items at {config.collegeName}. Our portal automatically matches
            reports, keeps your email private, verifies true owners via hidden details, and
            coordinates safe pickup through Department Offices.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              to="/my-reports"
              className="touch-target inline-flex items-center gap-2 rounded-xl bg-white/15 hover:bg-white/25 px-4 py-2.5 text-sm font-semibold text-white transition border border-white/20"
            >
              <ClipboardList className="h-4 w-4" />
              My Past Reports &amp; Claims
            </Link>
            {(user?.role === 'staff' || user?.role === 'admin') && (
              <Link
                to="/office"
                className="touch-target inline-flex items-center gap-2 rounded-xl bg-crimson-600 hover:bg-crimson-700 px-4 py-2.5 text-sm font-semibold text-white transition shadow-sm"
              >
                <Building2 className="h-4 w-4" />
                Open Office Desk ({user.officeName || 'Staff'})
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* Four Main Action Cards */}
      <section aria-label="Main Portal Actions">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          {/* 1. Report Found */}
          <Link
            to="/report/found"
            className="group relative flex flex-col justify-between rounded-2xl bg-white dark:bg-slate-900 p-6 sm:p-7 border-2 border-slate-200 dark:border-slate-800 hover:border-crimson-600 dark:hover:border-crimson-500 shadow-sm hover:shadow-md transition"
          >
            <div>
              <div className="flex items-center justify-between mb-4">
                <div className="h-12 w-12 rounded-xl bg-crimson-50 dark:bg-crimson-950/60 text-crimson-600 dark:text-crimson-400 flex items-center justify-center">
                  <PlusCircle className="h-7 w-7" />
                </div>
                <span className="text-xs font-bold uppercase tracking-wider text-crimson-600 dark:text-crimson-400">
                  Step 1 • Finder
                </span>
              </div>
              <h2 className="text-xl font-bold text-navy-900 dark:text-white group-hover:text-crimson-600 transition">
                Report Found
              </h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                Found a wallet, ID card, bottle, or phone? Log it with a private verification detail
                and choose department office custody.
              </p>
            </div>
            <div className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-crimson-600 dark:text-crimson-400">
              Post Found Item <ArrowRight className="h-4 w-4 group-hover:translate-x-1 transition" />
            </div>
          </Link>

          {/* 2. Report Lost */}
          <Link
            to="/report/lost"
            className="group relative flex flex-col justify-between rounded-2xl bg-white dark:bg-slate-900 p-6 sm:p-7 border-2 border-slate-200 dark:border-slate-800 hover:border-navy-600 dark:hover:border-navy-400 shadow-sm hover:shadow-md transition"
          >
            <div>
              <div className="flex items-center justify-between mb-4">
                <div className="h-12 w-12 rounded-xl bg-navy-50 dark:bg-navy-900/60 text-navy-700 dark:text-navy-300 flex items-center justify-center">
                  <Sparkles className="h-7 w-7" />
                </div>
                <span className="text-xs font-bold uppercase tracking-wider text-navy-700 dark:text-navy-300">
                  Step 1 • Owner
                </span>
              </div>
              <h2 className="text-xl font-bold text-navy-900 dark:text-white group-hover:text-navy-600 transition">
                Report Lost
              </h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                Describe what you lost and where. We automatically scan found reports and email you
                when a match appears.
              </p>
            </div>
            <div className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-navy-700 dark:text-navy-300">
              Post Lost Item <ArrowRight className="h-4 w-4 group-hover:translate-x-1 transition" />
            </div>
          </Link>

          {/* 3. Browse Lost Items */}
          <Link
            to="/browse/lost"
            className="group relative flex flex-col justify-between rounded-2xl bg-white dark:bg-slate-900 p-6 sm:p-7 border-2 border-slate-200 dark:border-slate-800 hover:border-navy-600 dark:hover:border-navy-400 shadow-sm hover:shadow-md transition"
          >
            <div>
              <div className="flex items-center justify-between mb-4">
                <div className="h-12 w-12 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 flex items-center justify-center">
                  <Search className="h-7 w-7" />
                </div>
                <span className="text-xs font-bold uppercase tracking-wider text-blue-700 dark:text-blue-300">
                  Open Reports
                </span>
              </div>
              <h2 className="text-xl font-bold text-navy-900 dark:text-white group-hover:text-navy-600 transition">
                Browse Lost Items
              </h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                Check if someone is looking for an item you spotted on campus and message them
                securely inside the portal.
              </p>
            </div>
            <div className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700 dark:text-blue-300">
              View Lost Feed <ArrowRight className="h-4 w-4 group-hover:translate-x-1 transition" />
            </div>
          </Link>

          {/* 4. Browse Found Items */}
          <Link
            to="/browse/found"
            className="group relative flex flex-col justify-between rounded-2xl bg-white dark:bg-slate-900 p-6 sm:p-7 border-2 border-slate-200 dark:border-slate-800 hover:border-emerald-600 dark:hover:border-emerald-500 shadow-sm hover:shadow-md transition"
          >
            <div>
              <div className="flex items-center justify-between mb-4">
                <div className="h-12 w-12 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center">
                  <Search className="h-7 w-7" />
                </div>
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  Claim &amp; Verify
                </span>
              </div>
              <h2 className="text-xl font-bold text-navy-900 dark:text-white group-hover:text-emerald-700 transition">
                Browse Found Items
              </h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                Search items found by students or held at Department Offices. Submit ownership proof
                with "This is mine".
              </p>
            </div>
            <div className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 dark:text-emerald-400">
              View Found Feed <ArrowRight className="h-4 w-4 group-hover:translate-x-1 transition" />
            </div>
          </Link>
        </div>
      </section>
    </div>
  );
}
