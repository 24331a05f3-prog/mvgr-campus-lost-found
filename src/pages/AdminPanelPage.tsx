import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart3,
  Check,
  Flag,
  MapPin,
  Plus,
  Shield,
  Tag,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { portalService } from '../services/portalService';
import {
  CategoryOption,
  ModerationReport,
  PortalStats,
  StaffWhitelistEntry,
} from '../types/models';
import { formatDateTime } from '../utils/dateUtils';

export function AdminPanelPage() {
  const { user, config, refreshUserAndNotifications } = useAuth();
  const [stats, setStats] = useState<PortalStats | null>(null);
  const [staffList, setStaffList] = useState<StaffWhitelistEntry[]>([]);
  const [reports, setReports] = useState<ModerationReport[]>([]);
  const [categories, setCategories] = useState<CategoryOption[]>(config.categories);
  const [locations, setLocations] = useState<string[]>(config.locations);
  const [expiryDays, setExpiryDays] = useState(config.expiryDays);
  const [reminderDays, setReminderDays] = useState(config.reminderDaysBeforeExpiry);

  // Add staff form
  const [staffEmail, setStaffEmail] = useState('');
  const [staffName, setStaffName] = useState('');
  const [staffOffice, setStaffOffice] = useState(config.offices[0]?.id || 'cse_office');

  // Add category / location
  const [newCatLabel, setNewCatLabel] = useState('');
  const [newCatHighValue, setNewCatHighValue] = useState(false);
  const [newLocation, setNewLocation] = useState('');

  const [banner, setBanner] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAdmin = async () => {
    if (!user || user.role !== 'admin') return;
    const [st, stf, reps, cfg] = await Promise.all([
      portalService.computeStats(),
      portalService.listStaffWhitelist(),
      portalService.listModerationReports(user),
      portalService.getConfig(),
    ]);
    setStats(st);
    setStaffList(stf);
    setReports(reps);
    setCategories(cfg.categories);
    setLocations(cfg.locations);
    setExpiryDays(cfg.expiryDays);
    setReminderDays(cfg.reminderDaysBeforeExpiry);
  };

  useEffect(() => {
    loadAdmin();
  }, [user?.uid]);

  if (!user || user.role !== 'admin') {
    return (
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-red-200 p-8 text-center">
        <p className="font-bold text-lg text-crimson-600">Admin Access Required</p>
        <p className="text-sm text-slate-500 mt-1">
          Only portal administrators can access this console.
        </p>
      </div>
    );
  }

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await portalService.addOrUpdateStaffWhitelist(user, {
        email: staffEmail,
        name: staffName,
        officeId: staffOffice,
      });
      setStaffEmail('');
      setStaffName('');
      setBanner('Approved staff account saved.');
      await loadAdmin();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add staff email.');
    }
  };

  const handleRemoveStaff = async (email: string) => {
    await portalService.removeStaffWhitelist(user, email);
    setBanner(`Removed ${email} from office staff list.`);
    await loadAdmin();
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatLabel.trim()) return;
    const id = newCatLabel
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_');
    const updated = [...categories, { id, label: newCatLabel.trim(), highValue: newCatHighValue }];
    await portalService.updatePortalTaxonomy(user, { categories: updated });
    setNewCatLabel('');
    setNewCatHighValue(false);
    setBanner('Category added.');
    await refreshUserAndNotifications();
    await loadAdmin();
  };

  const handleDeleteCategory = async (id: string) => {
    const updated = categories.filter((c) => c.id !== id);
    await portalService.updatePortalTaxonomy(user, { categories: updated });
    await refreshUserAndNotifications();
    await loadAdmin();
  };

  const handleAddLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLocation.trim()) return;
    const updated = [...locations, newLocation.trim()];
    await portalService.updatePortalTaxonomy(user, { locations: updated });
    setNewLocation('');
    setBanner('Campus location added.');
    await refreshUserAndNotifications();
    await loadAdmin();
  };

  const handleDeleteLocation = async (loc: string) => {
    const updated = locations.filter((l) => l !== loc);
    await portalService.updatePortalTaxonomy(user, { locations: updated });
    await refreshUserAndNotifications();
    await loadAdmin();
  };

  const handleSaveExpiryConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    await portalService.updatePortalTaxonomy(user, {
      expiryDays: Number(expiryDays),
      reminderDaysBeforeExpiry: Number(reminderDays),
    });
    setBanner('Expiry & reminder schedule updated.');
    await refreshUserAndNotifications();
  };

  const handleResolveReport = async (reportId: string, action: 'dismiss' | 'remove_post') => {
    await portalService.resolveModerationReport(user, reportId, action);
    setBanner(action === 'remove_post' ? 'Post removed from portal.' : 'Report dismissed.');
    await loadAdmin();
  };

  return (
    <div className="space-y-8">
      <div className="rounded-2xl bg-navy-800 text-white p-6 flex items-center justify-between">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-300">
            <Shield className="h-4 w-4" /> Portal Administration
          </div>
          <h1 className="text-2xl font-extrabold mt-1">Admin Control Center</h1>
          <p className="text-xs text-navy-200 mt-0.5">
            Manage Department Office staff, categories, campus locations, and reported posts.
          </p>
        </div>
      </div>

      {banner && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-800">
          {banner}
        </div>
      )}
      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* Analytics / Stats */}
      {stats && (
        <section className="space-y-4">
          <h2 className="text-lg font-bold flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-navy-700 dark:text-navy-300" />
            Portal Overview &amp; Department Statistics
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {[
              { label: 'Total Posted', val: stats.totalPosts },
              { label: 'Matched', val: stats.matchedPosts },
              { label: 'Returned', val: stats.returnedPosts },
              { label: 'Expired', val: stats.expiredPosts },
              {
                label: 'Avg Time to Return',
                val: stats.avgHoursToReturn !== null ? `${stats.avgHoursToReturn} hrs` : '—',
              },
            ].map((s) => (
              <div
                key={s.label}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-sm"
              >
                <p className="text-xs text-slate-500 font-medium">{s.label}</p>
                <p className="text-2xl font-extrabold text-navy-900 dark:text-white mt-1">
                  {s.val}
                </p>
              </div>
            ))}
          </div>

          <div className="overflow-x-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
                <tr>
                  <th className="px-4 py-3 font-semibold">Department Office</th>
                  <th className="px-4 py-3 font-semibold">Incoming</th>
                  <th className="px-4 py-3 font-semibold">Currently Held</th>
                  <th className="px-4 py-3 font-semibold">Returned</th>
                  <th className="px-4 py-3 font-semibold">Expired / Transfer</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {stats.byDepartment.map((d) => (
                  <tr key={d.officeId}>
                    <td className="px-4 py-2.5 font-semibold">{d.officeName}</td>
                    <td className="px-4 py-2.5">{d.incoming}</td>
                    <td className="px-4 py-2.5">{d.held}</td>
                    <td className="px-4 py-2.5 text-emerald-700 dark:text-emerald-400 font-bold">
                      {d.returned}
                    </td>
                    <td className="px-4 py-2.5 text-amber-700 dark:text-amber-400">
                      {d.expiredFlagged}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Moderation Queue */}
      <section className="space-y-3">
        <h2 className="text-lg font-bold flex items-center gap-2">
          <Flag className="h-5 w-5 text-crimson-600" />
          Reported Posts ({reports.filter((r) => r.status === 'open').length} open)
        </h2>
        {reports.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 text-sm text-slate-500">
            No reported posts in queue.
          </div>
        ) : (
          <div className="space-y-3">
            {reports.map((r) => (
              <div
                key={r.id}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-crimson-100 text-crimson-700 px-2 py-0.5 text-[11px] font-bold uppercase">
                      {r.reason}
                    </span>
                    <span className="text-xs font-semibold uppercase text-slate-500">
                      Status: {r.status}
                    </span>
                  </div>
                  <Link
                    to={`/posts/${r.postId}`}
                    className="font-bold text-sm hover:underline block mt-1"
                  >
                    {r.postTitle}
                  </Link>
                  <p className="text-xs text-slate-500">
                    Reported by {r.reporterName} • {formatDateTime(r.createdAt)}
                    {r.details ? ` — "${r.details}"` : ''}
                  </p>
                </div>

                {r.status === 'open' && (
                  <div className="flex gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleResolveReport(r.id, 'dismiss')}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-semibold"
                    >
                      <Check className="h-3.5 w-3.5" /> Dismiss
                    </button>
                    <button
                      type="button"
                      onClick={() => handleResolveReport(r.id, 'remove_post')}
                      className="inline-flex items-center gap-1 rounded-xl bg-crimson-600 text-white px-3 py-1.5 text-xs font-semibold"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Remove Post
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Approved Department Office Staff */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
        <h2 className="text-lg font-bold flex items-center gap-2">
          <UserPlus className="h-5 w-5 text-navy-700 dark:text-navy-300" />
          Approved Department Office Staff (1 Department per Account)
        </h2>

        <form onSubmit={handleAddStaff} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <input
            type="email"
            required
            value={staffEmail}
            onChange={(e) => setStaffEmail(e.target.value)}
            placeholder={`staff@${config.collegeDomain}`}
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
          />
          <input
            type="text"
            required
            value={staffName}
            onChange={(e) => setStaffName(e.target.value)}
            placeholder="Staff Name"
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
          />
          <select
            value={staffOffice}
            onChange={(e) => setStaffOffice(e.target.value)}
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
          >
            {config.offices.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="rounded-xl bg-navy-800 hover:bg-navy-700 text-white px-4 py-2 text-sm font-semibold"
          >
            Approve Staff
          </button>
        </form>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {staffList.map((s) => (
            <div key={s.email} className="py-2.5 flex items-center justify-between gap-2 text-sm">
              <div>
                <span className="font-semibold">{s.name}</span>{' '}
                <span className="text-xs text-slate-500">({s.email})</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="rounded-full bg-indigo-100 text-indigo-800 px-2.5 py-0.5 text-xs font-semibold">
                  {s.officeName}
                </span>
                <button
                  type="button"
                  onClick={() => handleRemoveStaff(s.email)}
                  className="text-xs text-crimson-600 hover:underline"
                >
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Categories, Locations & Expiry */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Categories */}
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
          <h2 className="text-lg font-bold flex items-center gap-2">
            <Tag className="h-5 w-5 text-navy-700 dark:text-navy-300" /> Categories
          </h2>
          <form onSubmit={handleAddCategory} className="flex flex-wrap gap-2">
            <input
              type="text"
              value={newCatLabel}
              onChange={(e) => setNewCatLabel(e.target.value)}
              placeholder="New category name"
              className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
            />
            <label className="inline-flex items-center gap-1.5 text-xs font-medium px-2">
              <input
                type="checkbox"
                checked={newCatHighValue}
                onChange={(e) => setNewCatHighValue(e.target.checked)}
              />
              High Value
            </label>
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-xl bg-navy-800 text-white px-3 py-2 text-xs font-semibold"
            >
              <Plus className="h-4 w-4" /> Add
            </button>
          </form>
          <div className="flex flex-wrap gap-2">
            {categories.map((c) => (
              <span
                key={c.id}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-slate-700 px-3 py-1 text-xs"
              >
                {c.label}
                {c.highValue && <span className="text-crimson-600 font-bold">(HV)</span>}
                <button
                  type="button"
                  onClick={() => handleDeleteCategory(c.id)}
                  className="text-slate-400 hover:text-crimson-600"
                  aria-label={`Remove ${c.label}`}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        </section>

        {/* Campus Locations */}
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
          <h2 className="text-lg font-bold flex items-center gap-2">
            <MapPin className="h-5 w-5 text-crimson-600" /> Campus Locations
          </h2>
          <form onSubmit={handleAddLocation} className="flex gap-2">
            <input
              type="text"
              value={newLocation}
              onChange={(e) => setNewLocation(e.target.value)}
              placeholder="New campus block or landmark"
              className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-xl bg-navy-800 text-white px-3 py-2 text-xs font-semibold"
            >
              <Plus className="h-4 w-4" /> Add
            </button>
          </form>
          <div className="flex flex-wrap gap-2">
            {locations.map((loc) => (
              <span
                key={loc}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-slate-700 px-3 py-1 text-xs"
              >
                {loc}
                <button
                  type="button"
                  onClick={() => handleDeleteLocation(loc)}
                  className="text-slate-400 hover:text-crimson-600"
                  aria-label={`Remove ${loc}`}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        </section>
      </div>

      {/* Expiry Configuration */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6">
        <h2 className="text-base font-bold mb-3">Configurable Post Expiry Policy</h2>
        <form onSubmit={handleSaveExpiryConfig} className="flex flex-wrap items-end gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Auto-expire after (days)</label>
            <input
              type="number"
              min={1}
              max={365}
              value={expiryDays}
              onChange={(e) => setExpiryDays(Number(e.target.value))}
              className="w-32 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">
              Reminder email before expiry (days)
            </label>
            <input
              type="number"
              min={1}
              max={60}
              value={reminderDays}
              onChange={(e) => setReminderDays(Number(e.target.value))}
              className="w-32 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            className="rounded-xl bg-navy-800 text-white px-4 py-2 text-sm font-semibold"
          >
            Save Expiry Settings
          </button>
        </form>
      </section>
    </div>
  );
}
