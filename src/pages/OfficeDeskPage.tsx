import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Archive,
  Building2,
  CheckCircle2,
  Download,
  Eye,
  FileCheck,
  Inbox,
  PackageCheck,
  Search,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { portalService } from '../services/portalService';
import { Claim, Post, ReturnLogEntry } from '../types/models';
import { ClaimStatusBadge, PostStatusBadge } from '../components/StatusBadge';
import { formatDateTime, toLocalDateTimeInputValue } from '../utils/dateUtils';
import { downloadCsv } from '../utils/csvExport';
import { getCategoryLabel } from '../config/portalDefaults';

type OfficeTab = 'incoming' | 'held' | 'claims' | 'return_log' | 'expired';

export function OfficeDeskPage() {
  const { user, config, refreshUserAndNotifications } = useAuth();
  const [selectedOfficeId, setSelectedOfficeId] = useState(
    user?.officeId || config.offices[0]?.id || 'cse_office'
  );
  const [tab, setTab] = useState<OfficeTab>('incoming');

  const [incoming, setIncoming] = useState<Post[]>([]);
  const [held, setHeld] = useState<Post[]>([]);
  const [claims, setClaims] = useState<Claim[]>([]);
  const [returnLogs, setReturnLogs] = useState<ReturnLogEntry[]>([]);
  const [expiredItems, setExpiredItems] = useState<Post[]>([]);
  const [hiddenMap, setHiddenMap] = useState<Record<string, string>>({});

  // Search filters
  const [heldSearch, setHeldSearch] = useState('');
  const [heldCategory, setHeldCategory] = useState('all');
  const [logSearch, setLogSearch] = useState('');

  // Release modal
  const [releaseTarget, setReleaseTarget] = useState<{
    post: Post;
    claim?: Claim;
  } | null>(null);
  const [collectorName, setCollectorName] = useState('');
  const [collectorRoll, setCollectorRoll] = useState('');
  const [releasedAt, setReleasedAt] = useState(() => toLocalDateTimeInputValue());
  const [releaseNote, setReleaseNote] = useState('');
  const [banner, setBanner] = useState<string | null>(null);

  const loadOfficeData = async () => {
    if (!user) return;
    const officeId = user.role === 'staff' ? user.officeId : selectedOfficeId;
    const [inc, hld, clm, logs, exp] = await Promise.all([
      portalService.listOfficeIncoming(user, officeId),
      portalService.listOfficeHeld(user, officeId),
      portalService.listOfficePendingClaims(user, officeId),
      portalService.listReturnLogs(officeId),
      portalService.listOfficeExpiredTransfer(user, officeId),
    ]);
    setIncoming(inc);
    setHeld(hld);
    setClaims(clm);
    setReturnLogs(logs);
    setExpiredItems(exp);

    // Fetch hidden details (authorized for staff/admin only)
    const uniquePostIds = Array.from(
      new Set([...inc, ...hld, ...exp].map((p) => p.id).concat(clm.map((c) => c.postId)))
    );
    const entries = await Promise.all(
      uniquePostIds.map(async (id) => [id, (await portalService.getHiddenDetail(id, user)) || ''] as const)
    );
    setHiddenMap(Object.fromEntries(entries));
  };

  useEffect(() => {
    loadOfficeData();
  }, [user?.uid, selectedOfficeId]);

  if (!user || (user.role !== 'staff' && user.role !== 'admin')) {
    return (
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-red-200 p-8 text-center">
        <p className="font-bold text-lg text-crimson-600">Office Desk Access Restricted</p>
        <p className="text-sm text-slate-500 mt-1">
          Only admin-approved Department Office staff accounts can open this area.
        </p>
      </div>
    );
  }

  const activeOffice =
    config.offices.find((o) => o.id === (user.role === 'staff' ? user.officeId : selectedOfficeId)) ||
    config.offices[0];

  const handleConfirmReceived = async (postId: string) => {
    await portalService.confirmOfficeReceipt(user, postId);
    setBanner('Confirmed physical receipt. Status updated to "Handed to Office".');
    await refreshUserAndNotifications();
    await loadOfficeData();
  };

  const handleRejectReceived = async (postId: string) => {
    const reason = window.prompt('Reason for rejecting handoff (e.g., Item never dropped off):');
    if (reason === null) return;
    await portalService.rejectOfficeReceipt(user, postId, reason || 'Item never handed in.');
    setBanner('Incoming handoff rejected.');
    await loadOfficeData();
  };

  const handleReviewClaim = async (claimId: string, decision: 'approved' | 'rejected') => {
    const note =
      decision === 'rejected'
        ? window.prompt('Rejection note for claimant (optional):') || undefined
        : window.prompt('Verification note (optional):') || undefined;
    await portalService.reviewClaim(user, claimId, decision, note);
    setBanner(`Claim ${decision}. Claimant notified by email.`);
    await refreshUserAndNotifications();
    await loadOfficeData();
  };

  const openReleaseModal = (post: Post, claim?: Claim) => {
    setReleaseTarget({ post, claim });
    setCollectorName(claim?.claimantName || '');
    setCollectorRoll('');
    setReleasedAt(toLocalDateTimeInputValue());
    setReleaseNote('');
  };

  const handleSubmitRelease = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!releaseTarget) return;
    await portalService.releaseItemToCollector(user, {
      postId: releaseTarget.post.id,
      collectorName,
      collectorRollNumber: collectorRoll,
      releasedAt: new Date(releasedAt).toISOString(),
      note: releaseNote,
      claimId: releaseTarget.claim?.id,
    });
    setReleaseTarget(null);
    setBanner('Item released and recorded permanently in the immutable Return Log.');
    await refreshUserAndNotifications();
    await loadOfficeData();
  };

  const handleCentralTransfer = async (postId: string) => {
    await portalService.markCentralOfficeMoved(user, postId);
    setBanner('Item marked as transferred to Central Student Affairs Office.');
    await loadOfficeData();
  };

  const filteredHeld = held.filter((p) => {
    if (heldCategory !== 'all' && p.category !== heldCategory) return false;
    if (heldSearch.trim()) {
      const q = heldSearch.toLowerCase();
      if (!`${p.title} ${p.description} ${p.location}`.toLowerCase().includes(q)) return false;
    }
    return true;
  });

  const filteredLogs = returnLogs.filter((l) => {
    if (!logSearch.trim()) return true;
    const q = logSearch.toLowerCase();
    return `${l.postTitle} ${l.collectorName} ${l.collectorRollNumber} ${l.releasedByName}`
      .toLowerCase()
      .includes(q);
  });

  const handleExportCsv = () => {
    downloadCsv(
      `mvgr-return-log-${activeOffice?.id || 'office'}.csv`,
      [
        'Log ID',
        'Item Title',
        'Category',
        'Office',
        'Collector Name',
        'Roll Number / ID',
        'Released At',
        'Released By',
        'Note',
      ],
      filteredLogs.map((l) => [
        l.id,
        l.postTitle,
        l.category,
        l.officeName,
        l.collectorName,
        l.collectorRollNumber,
        formatDateTime(l.releasedAt),
        l.releasedByName,
        l.note || '',
      ])
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl bg-navy-800 text-white p-6 shadow-md">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-crimson-300">
            <Building2 className="h-4 w-4" /> Staff-Only Office Desk
          </div>
          <h1 className="text-2xl font-extrabold mt-1">{activeOffice?.name}</h1>
          <p className="text-xs text-navy-200 mt-0.5">
            {activeOffice?.building} • {activeOffice?.hours}
          </p>
        </div>

        {user.role === 'admin' && (
          <div>
            <label htmlFor="admin-office-switch" className="block text-[11px] text-navy-200 mb-1">
              Viewing Office (Admin)
            </label>
            <select
              id="admin-office-switch"
              value={selectedOfficeId}
              onChange={(e) => setSelectedOfficeId(e.target.value)}
              className="rounded-xl bg-navy-900 border border-navy-600 text-white px-3 py-2 text-sm"
            >
              {config.offices.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {banner && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-800">
          {banner}
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        {[
          { id: 'incoming' as const, label: 'Incoming', count: incoming.length, icon: Inbox },
          { id: 'held' as const, label: 'Held Items', count: held.length, icon: PackageCheck },
          { id: 'claims' as const, label: 'Claims & Release', count: claims.length, icon: FileCheck },
          { id: 'return_log' as const, label: 'Return Log', count: returnLogs.length, icon: Archive },
          {
            id: 'expired' as const,
            label: 'Expired / Transfer',
            count: expiredItems.length,
            icon: AlertTriangle,
          },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition ${
                active
                  ? 'bg-navy-800 text-white shadow-sm'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{t.label}</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] ${
                  active ? 'bg-crimson-600 text-white' : 'bg-slate-100 dark:bg-slate-800'
                }`}
              >
                {t.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: Incoming */}
      {tab === 'incoming' && (
        <section className="space-y-3">
          <h2 className="text-lg font-bold">Incoming Items Awaiting Physical Confirmation</h2>
          {incoming.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500">
              No pending incoming drop-offs for {activeOffice?.name}.
            </div>
          ) : (
            incoming.map((post) => (
              <div
                key={post.id}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-base">{post.title}</span>
                    <PostStatusBadge status={post.status} />
                  </div>
                  <p className="text-xs text-slate-500">
                    Finder: {post.authorName} • Found at {post.location} •{' '}
                    {formatDateTime(post.createdAt)}
                  </p>
                  {hiddenMap[post.id] && (
                    <p className="text-xs bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-lg px-2.5 py-1.5 text-amber-900 dark:text-amber-200 mt-1">
                      <strong>Hidden Detail:</strong> {hiddenMap[post.id]}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleConfirmReceived(post.id)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 text-xs font-semibold"
                  >
                    <CheckCircle2 className="h-4 w-4" /> Confirm received
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRejectReceived(post.id)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-red-300 text-crimson-600 hover:bg-red-50 px-4 py-2 text-xs font-semibold"
                  >
                    <XCircle className="h-4 w-4" /> Reject
                  </button>
                </div>
              </div>
            ))
          )}
        </section>
      )}

      {/* TAB 2: Held Inventory */}
      {tab === 'held' && (
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3 justify-between">
            <h2 className="text-lg font-bold">Items Currently Held at {activeOffice?.name}</h2>
            <div className="flex gap-2">
              <div className="relative">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="search"
                  value={heldSearch}
                  onChange={(e) => setHeldSearch(e.target.value)}
                  placeholder="Search held items..."
                  className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 pl-9 pr-3 py-1.5 text-sm"
                />
              </div>
              <select
                value={heldCategory}
                onChange={(e) => setHeldCategory(e.target.value)}
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-sm"
              >
                <option value="all">All Categories</option>
                {config.categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {filteredHeld.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500">
              No items currently held matching your filters.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredHeld.map((post) => (
                <div
                  key={post.id}
                  className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-xs font-semibold text-navy-700 dark:text-navy-300">
                        {getCategoryLabel(post.category, config.categories)}
                      </span>
                      <h3 className="font-bold text-base">{post.title}</h3>
                    </div>
                    <PostStatusBadge status={post.status} />
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400">{post.description}</p>
                  {hiddenMap[post.id] && (
                    <p className="text-xs bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-lg px-2.5 py-1.5 text-amber-900 dark:text-amber-200">
                      <strong>Hidden Detail:</strong> {hiddenMap[post.id]}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => openReleaseModal(post)}
                      className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 text-xs font-semibold"
                    >
                      Release item (Check College ID)
                    </button>
                    <Link
                      to={`/posts/${post.id}`}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-semibold"
                    >
                      <Eye className="h-3.5 w-3.5" /> View Post
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 3: Pending / Approved Claims */}
      {tab === 'claims' && (
        <section className="space-y-3">
          <h2 className="text-lg font-bold">Claims for Items in {activeOffice?.name}</h2>
          {claims.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500">
              No pending or approved claims awaiting release.
            </div>
          ) : (
            claims.map((claim) => {
              const post = held.find((p) => p.id === claim.postId) || incoming.find((p) => p.id === claim.postId);
              return (
                <div
                  key={claim.id}
                  className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3 shadow-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <Link
                        to={`/posts/${claim.postId}`}
                        className="font-bold text-base hover:underline"
                      >
                        {claim.postTitle}
                      </Link>
                      <p className="text-xs text-slate-500">
                        Claimant: <strong>{claim.claimantName}</strong> • Attempt #
                        {claim.attemptNumber}/3
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-navy-100 text-navy-800 px-2.5 py-0.5 text-xs font-bold">
                        {claim.similarityScore}% match
                      </span>
                      <ClaimStatusBadge status={claim.status} />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-800 p-3 border border-slate-200 dark:border-slate-700">
                      <span className="font-bold block mb-1">Claimant&apos;s Answer:</span>
                      <p>{claim.answerText}</p>
                    </div>
                    <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 p-3 border border-amber-200 dark:border-amber-800">
                      <span className="font-bold block mb-1">Finder&apos;s Hidden Detail:</span>
                      <p>{hiddenMap[claim.postId] || '—'}</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {claim.status === 'pending' && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleReviewClaim(claim.id, 'approved')}
                          className="rounded-xl bg-navy-800 hover:bg-navy-700 text-white px-3.5 py-2 text-xs font-semibold"
                        >
                          Approve Claim &amp; Send Pickup Info
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReviewClaim(claim.id, 'rejected')}
                          className="rounded-xl border border-red-300 text-crimson-600 px-3.5 py-2 text-xs font-semibold"
                        >
                          Reject Claim
                        </button>
                      </>
                    )}
                    {post && (
                      <button
                        type="button"
                        onClick={() => openReleaseModal(post, claim)}
                        className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 text-xs font-semibold"
                      >
                        Check College ID &amp; Release Item
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </section>
      )}

      {/* TAB 4: Permanent Return Log */}
      {tab === 'return_log' && (
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold">Permanent Return Log (Read-Only)</h2>
              <p className="text-xs text-slate-500">
                Records cannot be edited or deleted once an item is released.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <div className="relative">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="search"
                  value={logSearch}
                  onChange={(e) => setLogSearch(e.target.value)}
                  placeholder="Search collector or roll no..."
                  className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 pl-9 pr-3 py-1.5 text-sm"
                />
              </div>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 rounded-xl bg-navy-800 hover:bg-navy-700 text-white px-4 py-2 text-xs font-semibold"
              >
                <Download className="h-4 w-4" /> Export CSV
              </button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-700">
                <tr>
                  <th className="px-4 py-3 font-semibold">Item</th>
                  <th className="px-4 py-3 font-semibold">Collector Name</th>
                  <th className="px-4 py-3 font-semibold">Roll No / College ID</th>
                  <th className="px-4 py-3 font-semibold">Released At</th>
                  <th className="px-4 py-3 font-semibold">Released By</th>
                  <th className="px-4 py-3 font-semibold">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredLogs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      No return log records yet.
                    </td>
                  </tr>
                ) : (
                  filteredLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="px-4 py-3 font-semibold">{log.postTitle}</td>
                      <td className="px-4 py-3">{log.collectorName}</td>
                      <td className="px-4 py-3 font-mono text-xs">{log.collectorRollNumber}</td>
                      <td className="px-4 py-3 text-xs">{formatDateTime(log.releasedAt)}</td>
                      <td className="px-4 py-3 text-xs">{log.releasedByName}</td>
                      <td className="px-4 py-3 text-xs text-slate-500">{log.note || '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 5: Expired / Central Office Transfer */}
      {tab === 'expired' && (
        <section className="space-y-3">
          <h2 className="text-lg font-bold">Expired / Unclaimed Items (Move to Central Office)</h2>
          {expiredItems.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500">
              No expired unclaimed items in {activeOffice?.name}.
            </div>
          ) : (
            expiredItems.map((post) => (
              <div
                key={post.id}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold">{post.title}</span>
                    <span className="rounded-full bg-crimson-100 text-crimson-700 px-2.5 py-0.5 text-[11px] font-bold">
                      {post.officeTransferFlag ? 'Move to central office' : 'Expired'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Expired on {formatDateTime(post.expiresAt)} • Held at {post.officeName}
                  </p>
                </div>
                {post.officeId !== 'central_office' && (
                  <button
                    type="button"
                    onClick={() => handleCentralTransfer(post.id)}
                    className="rounded-xl bg-navy-800 hover:bg-navy-700 text-white px-4 py-2 text-xs font-semibold shrink-0"
                  >
                    Mark Moved to Central Office
                  </button>
                )}
              </div>
            ))
          )}
        </section>
      )}

      {/* Release Item Modal (Mandatory Collector Details) */}
      {releaseTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSubmitRelease}
            className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-slate-200 dark:border-slate-700"
          >
            <h3 className="text-lg font-bold">Release Item &amp; Record Return Log</h3>
            <p className="text-xs text-slate-500">
              Verify the student&apos;s physical MVGR College ID card before releasing{' '}
              <strong>{releaseTarget.post.title}</strong>. This entry cannot be edited afterwards.
            </p>
            <div>
              <label htmlFor="collector-name" className="block text-xs font-semibold mb-1">
                Collector&apos;s Full Name *
              </label>
              <input
                id="collector-name"
                type="text"
                required
                value={collectorName}
                onChange={(e) => setCollectorName(e.target.value)}
                placeholder="e.g., Ananya Sharma"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="collector-roll" className="block text-xs font-semibold mb-1">
                Roll Number / College ID Number *
              </label>
              <input
                id="collector-roll"
                type="text"
                required
                value={collectorRoll}
                onChange={(e) => setCollectorRoll(e.target.value)}
                placeholder="e.g., 24331A0501"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm uppercase"
              />
            </div>
            <div>
              <label htmlFor="release-time" className="block text-xs font-semibold mb-1">
                Date &amp; Time of Release *
              </label>
              <input
                id="release-time"
                type="datetime-local"
                required
                value={releasedAt}
                onChange={(e) => setReleasedAt(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="release-note" className="block text-xs font-semibold mb-1">
                Optional Staff Note
              </label>
              <textarea
                id="release-note"
                rows={2}
                value={releaseNote}
                onChange={(e) => setReleaseNote(e.target.value)}
                placeholder="e.g., Checked original ID card and verified wallpaper."
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setReleaseTarget(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 text-sm font-semibold"
              >
                Confirm Release &amp; Save Log
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
