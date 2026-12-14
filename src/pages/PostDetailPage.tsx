import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  Camera,
  CheckCircle2,
  EyeOff,
  Flag,
  MapPin,
  MessageSquare,
  Phone,
  ShieldCheck,
  Sparkles,
  User,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { portalService } from '../services/portalService';
import { Claim, Post, ReportReason } from '../types/models';
import { PostStatusBadge, ClaimStatusBadge } from '../components/StatusBadge';
import { PostTimeline } from '../components/PostTimeline';
import { formatDateTime } from '../utils/dateUtils';
import { getCategoryLabel } from '../config/portalDefaults';
import { compressImageFile } from '../utils/imageUtils';

export function PostDetailPage() {
  const { postId } = useParams<{ postId: string }>();
  const { user, config, refreshUserAndNotifications } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const navState = location.state as { justCreated?: boolean; matchedCount?: number } | null;

  const [post, setPost] = useState<Post | null>(null);
  const [hiddenDetail, setHiddenDetail] = useState<string | null>(null);
  const [matches, setMatches] = useState<
    Array<{ post: Post; score: number; reasons: string[] }>
  >([]);
  const [claims, setClaims] = useState<Claim[]>([]);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [loading, setLoading] = useState(true);

  // Claim form state
  const [showClaimForm, setShowClaimForm] = useState(false);
  const [claimAnswer, setClaimAnswer] = useState('');
  const [claimPhotoPreview, setClaimPhotoPreview] = useState<string | null>(null);
  const [claimPhotoBlob, setClaimPhotoBlob] = useState<Blob | null>(null);
  const [claimError, setClaimError] = useState<string | null>(null);
  const [claimSuccess, setClaimSuccess] = useState<string | null>(null);
  const [submittingClaim, setSubmittingClaim] = useState(false);

  // Messaging state
  const [msgBody, setMsgBody] = useState('');
  const [msgSent, setMsgSent] = useState<string | null>(null);

  // Report modal state
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState<ReportReason>('fake');
  const [reportDetails, setReportDetails] = useState('');
  const [reportBanner, setReportBanner] = useState<string | null>(null);

  const loadAll = async () => {
    if (!postId || !user) return;
    setLoading(true);
    const p = await portalService.getPostById(postId);
    setPost(p);
    if (p) {
      const [secret, possibleMatches, postClaims, attempts] = await Promise.all([
        portalService.getHiddenDetail(p.id, user),
        portalService.getPossibleMatchesForPost(p.id),
        portalService.listClaimsForPost(p.id, user),
        portalService.getClaimAttemptsForUser(p.id, user.uid),
      ]);
      setHiddenDetail(secret);
      setMatches(possibleMatches);
      setClaims(postClaims);
      setFailedAttempts(attempts);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadAll();
  }, [postId, user?.uid]);

  if (loading) {
    return <div className="h-64 rounded-2xl bg-slate-200 dark:bg-slate-800 animate-pulse" />;
  }

  if (!post || !user) {
    return (
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-10 text-center">
        <p className="font-bold text-lg">Post not found</p>
        <p className="text-sm text-slate-500 mt-1">It may have been deleted or removed.</p>
        <Link
          to="/"
          className="mt-4 inline-block rounded-xl bg-navy-800 text-white px-4 py-2 text-sm font-semibold"
        >
          Back to Home
        </Link>
      </div>
    );
  }

  const isOwner = post.authorUid === user.uid;
  const isStaffOrAdmin = user.role === 'staff' || user.role === 'admin';
  const canReviewClaims =
    (post.custodyType === 'office' &&
      ((user.role === 'staff' && user.officeId === post.officeId) || user.role === 'admin')) ||
    (post.custodyType !== 'office' && (isOwner || user.role === 'admin'));

  const myClaims = claims.filter((c) => c.claimantUid === user.uid);
  const hasPendingClaim = myClaims.some((c) => c.status === 'pending');
  const attemptsLeft = Math.max(0, 3 - failedAttempts);

  const handleClaimProofChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setClaimError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const processed = await compressImageFile(file);
      setClaimPhotoPreview(processed.dataUrl);
      setClaimPhotoBlob(processed.blob);
    } catch (err) {
      setClaimError(err instanceof Error ? err.message : 'Invalid proof image.');
    }
  };

  const handleSubmitClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    setClaimError(null);
    setClaimSuccess(null);
    setSubmittingClaim(true);
    try {
      let proofUrl: string | undefined;
      if (claimPhotoPreview && claimPhotoBlob) {
        proofUrl = await portalService.uploadPhoto(
          user.uid,
          'claims',
          claimPhotoBlob,
          claimPhotoPreview
        );
      }
      await portalService.submitClaim(user, {
        postId: post.id,
        answerText: claimAnswer,
        proofPhotoUrl: proofUrl,
      });
      setClaimSuccess(
        'Your ownership claim has been submitted! The finder or Department Office staff will review your hidden-detail answer.'
      );
      setShowClaimForm(false);
      setClaimAnswer('');
      setClaimPhotoPreview(null);
      await refreshUserAndNotifications();
      await loadAll();
    } catch (err) {
      setClaimError(err instanceof Error ? err.message : 'Claim submission failed.');
    } finally {
      setSubmittingClaim(false);
    }
  };

  const handleReviewClaim = async (claimId: string, decision: 'approved' | 'rejected') => {
    const note =
      decision === 'rejected'
        ? window.prompt('Optional reason for rejection:') || undefined
        : window.prompt('Optional verification note:') || undefined;
    await portalService.reviewClaim(user, claimId, decision, note);
    await refreshUserAndNotifications();
    await loadAll();
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msgBody.trim()) return;
    const thread = await portalService.sendMessageToPostOwner(user, post.id, msgBody);
    setMsgBody('');
    setMsgSent(`Message sent to ${post.authorName}!`);
    await refreshUserAndNotifications();
    setTimeout(() => navigate(`/messages?thread=${thread.id}`), 600);
  };

  const handleReportPost = async (e: React.FormEvent) => {
    e.preventDefault();
    await portalService.reportPost(user, post.id, reportReason, reportDetails);
    setReportOpen(false);
    setReportDetails('');
    setReportBanner('Thank you. This post has been flagged for Admin review.');
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-navy-700 dark:text-navy-300 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" /> Back
        </button>

        {!isOwner && (
          <button
            type="button"
            onClick={() => setReportOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-crimson-600 hover:border-crimson-300"
          >
            <Flag className="h-3.5 w-3.5" /> Report post
          </button>
        )}
      </div>

      {navState?.justCreated && (
        <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-4 text-sm text-emerald-900 dark:text-emerald-200">
          <strong>Report published!</strong>{' '}
          {navState.matchedCount && navState.matchedCount > 0
            ? `We automatically detected ${navState.matchedCount} possible match(es) and notified the owner.`
            : 'We will notify you by email if a matching item is posted.'}
        </div>
      )}

      {reportBanner && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-sm text-amber-800">
          {reportBanner}
        </div>
      )}

      {/* Main Post Overview Card */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
          {post.photoUrl && (
            <div className="bg-slate-100 dark:bg-slate-800 max-h-96 overflow-hidden flex items-center justify-center">
              <img
                src={post.photoUrl}
                alt={post.title}
                className="w-full max-h-96 object-contain"
              />
            </div>
          )}

          <div className="p-6 space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-full px-3 py-0.5 text-xs font-bold uppercase ${
                  post.type === 'found'
                    ? 'bg-crimson-600 text-white'
                    : 'bg-navy-800 text-white'
                }`}
              >
                {post.type}
              </span>
              <PostStatusBadge status={post.status} />
              <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-3 py-0.5 text-xs font-medium">
                {getCategoryLabel(post.category, config.categories)}
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
              {post.title}
            </h1>

            <p className="text-sm sm:text-base text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
              {post.description}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 text-sm text-slate-600 dark:text-slate-300">
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-crimson-600 shrink-0" />
                <span>
                  <strong>Location:</strong> {post.location}
                </span>
              </div>
              <div>
                <strong>Date &amp; Time:</strong> {formatDateTime(post.incidentAt)}
              </div>
              <div className="flex items-center gap-2">
                <User className="h-4 w-4 text-slate-400 shrink-0" />
                <span>
                  <strong>Posted by:</strong> {post.authorName}
                </span>
              </div>
              {post.sharePhone && post.contactPhone ? (
                <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400">
                  <Phone className="h-4 w-4 shrink-0" />
                  <span>
                    <strong>Phone:</strong> {post.contactPhone}
                  </span>
                </div>
              ) : (
                <div className="text-xs text-slate-500">
                  Contact via in-portal messaging only (email &amp; phone kept private)
                </div>
              )}
            </div>

            {/* Custody Banner for Found items */}
            {post.type === 'found' && (
              <div className="rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/30 p-4 text-sm">
                {post.custodyType === 'office' ? (
                  <div className="flex items-start gap-2.5">
                    <Building2 className="h-5 w-5 text-indigo-700 dark:text-indigo-300 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold text-indigo-950 dark:text-indigo-100">
                        Custody: {post.officeName}
                      </p>
                      <p className="text-xs text-indigo-800 dark:text-indigo-300 mt-0.5">
                        {post.officeConfirmed
                          ? 'Physical receipt confirmed by Department Office staff.'
                          : post.officeRejected
                            ? `Office notice: ${post.officeRejectionReason}`
                            : 'Finder selected this office — awaiting physical confirmation by staff.'}
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="font-medium text-indigo-950 dark:text-indigo-100">
                    Custody: Held directly by the finder ({post.authorName}).
                  </p>
                )}
              </div>
            )}

            {/* Private Hidden Detail (ONLY visible to owner, staff, admin) */}
            {post.type === 'found' && hiddenDetail && (isOwner || isStaffOrAdmin) && (
              <div className="rounded-xl border-2 border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 p-4">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-900 dark:text-amber-200">
                  <EyeOff className="h-4 w-4" />
                  Private Hidden Detail (Visible only to owner &amp; staff)
                </div>
                <p className="text-sm font-medium text-amber-950 dark:text-amber-100 mt-1">
                  {hiddenDetail}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Right Action Column: Claim or Contact */}
        <div className="space-y-5">
          {/* Found Item Claim Box */}
          {post.type === 'found' && !isOwner && post.status !== 'returned' && post.status !== 'expired' && (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border-2 border-emerald-200 dark:border-emerald-800 p-5 space-y-4 shadow-sm">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-emerald-600" />
                <h2 className="text-lg font-bold">Ownership Claim</h2>
              </div>

              {claimSuccess && (
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800">
                  {claimSuccess}
                </div>
              )}

              {myClaims.length > 0 && (
                <div className="space-y-2">
                  {myClaims.map((c) => (
                    <div
                      key={c.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 text-xs space-y-1.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold">Your Claim #{c.attemptNumber}</span>
                        <ClaimStatusBadge status={c.status} />
                      </div>
                      {c.status === 'approved' && c.pickupInstructions && (
                        <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/40 p-2.5 text-emerald-900 dark:text-emerald-200">
                          <strong>Pickup Instructions:</strong> {c.pickupInstructions}
                        </div>
                      )}
                      {c.status === 'rejected' && c.reviewNote && (
                        <p className="text-red-600">Note: {c.reviewNote}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {attemptsLeft === 0 ? (
                <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-800">
                  You have reached the maximum limit of 3 failed claim attempts for this item.
                </div>
              ) : hasPendingClaim ? (
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Your claim is currently under review. You will be notified once verified.
                </p>
              ) : !showClaimForm ? (
                <div className="space-y-2">
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    To prove ownership, describe the hidden detail (sticker, scratch, contents,
                    wallpaper) that wasn&apos;t shared publicly. ({attemptsLeft} of 3 attempts left)
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowClaimForm(true)}
                    className="w-full touch-target rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2.5 px-4 text-sm shadow-sm transition"
                  >
                    This is mine
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmitClaim} className="space-y-3">
                  {claimError && (
                    <div className="flex items-start gap-2 rounded-lg bg-red-50 border border-red-200 p-2.5 text-xs text-red-700">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      <span>{claimError}</span>
                    </div>
                  )}
                  <div>
                    <label htmlFor="claim-answer" className="block text-xs font-semibold mb-1">
                      Describe the hidden detail * ({attemptsLeft} attempts left)
                    </label>
                    <textarea
                      id="claim-answer"
                      required
                      rows={3}
                      minLength={3}
                      value={claimAnswer}
                      onChange={(e) => setClaimAnswer(e.target.value)}
                      placeholder="Describe unique marks, contents inside, wallpaper, sticker, etc."
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="claim-proof"
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-navy-700 dark:text-navy-300 cursor-pointer hover:underline"
                    >
                      <Camera className="h-3.5 w-3.5" /> Add optional proof photo
                      <input
                        id="claim-proof"
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleClaimProofChange}
                        className="sr-only"
                      />
                    </label>
                    {claimPhotoPreview && (
                      <img
                        src={claimPhotoPreview}
                        alt="Proof preview"
                        className="mt-2 h-20 w-20 rounded-lg object-cover border"
                      />
                    )}
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={submittingClaim}
                      className="flex-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-2 text-xs"
                    >
                      {submittingClaim ? 'Submitting...' : 'Submit Claim'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowClaimForm(false)}
                      className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* In-Portal Messaging Card */}
          {!isOwner && (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3 shadow-sm">
              <div className="flex items-center gap-2">
                <MessageSquare className="h-5 w-5 text-navy-700 dark:text-navy-300" />
                <h2 className="text-base font-bold">
                  {post.type === 'lost' ? 'I found this — Contact Owner' : 'Message Finder'}
                </h2>
              </div>
              <p className="text-xs text-slate-500">
                Messages are sent safely inside the portal and trigger an email alert without
                exposing email addresses.
              </p>
              {msgSent && (
                <p className="text-xs font-semibold text-emerald-700">{msgSent}</p>
              )}
              <form onSubmit={handleSendMessage} className="space-y-2.5">
                <textarea
                  rows={3}
                  required
                  value={msgBody}
                  onChange={(e) => setMsgBody(e.target.value)}
                  placeholder={
                    post.type === 'lost'
                      ? 'Tell the owner where you spotted or handed in their item...'
                      : 'Ask a clarifying question without asking for the hidden detail...'
                  }
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  className="w-full touch-target rounded-xl bg-navy-800 hover:bg-navy-700 text-white font-semibold py-2.5 text-sm"
                >
                  Send Portal Message
                </button>
              </form>
            </div>
          )}

          {/* Owner Quick Action */}
          {isOwner && post.status !== 'returned' && post.status !== 'expired' && (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
              <h2 className="text-base font-bold">Owner Actions</h2>
              <button
                type="button"
                onClick={async () => {
                  await portalService.markPostResolved(user, post.id);
                  await loadAll();
                }}
                className="w-full touch-target rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-2.5 text-sm"
              >
                Mark as Resolved / Returned
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Claims Review Section (for Finder or Department Office Staff) */}
      {post.type === 'found' && canReviewClaims && (
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
          <h2 className="text-lg font-bold">
            Verification Claims Received ({claims.length})
          </h2>
          {claims.length === 0 ? (
            <p className="text-sm text-slate-500">No ownership claims submitted yet.</p>
          ) : (
            <div className="space-y-3">
              {claims.map((claim) => (
                <div
                  key={claim.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm">{claim.claimantName}</span>
                      <ClaimStatusBadge status={claim.status} />
                      <span className="rounded-full bg-navy-100 dark:bg-navy-900 text-navy-800 dark:text-navy-200 px-2.5 py-0.5 text-xs font-bold">
                        {claim.similarityScore}% keyword similarity
                      </span>
                      <span className="text-xs text-slate-500">
                        Attempt #{claim.attemptNumber}/3
                      </span>
                    </div>
                    <p className="text-sm text-slate-700 dark:text-slate-300">
                      <strong>Claimant Answer:</strong> {claim.answerText}
                    </p>
                    {claim.matchedKeywords.length > 0 && (
                      <p className="text-xs text-emerald-700 dark:text-emerald-400">
                        Matched keywords: {claim.matchedKeywords.join(', ')}
                      </p>
                    )}
                    {claim.proofPhotoUrl && (
                      <img
                        src={claim.proofPhotoUrl}
                        alt="Claimant proof"
                        className="h-20 w-20 rounded-lg object-cover border mt-1"
                      />
                    )}
                  </div>

                  {claim.status === 'pending' && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleReviewClaim(claim.id, 'approved')}
                        className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 text-xs font-semibold"
                      >
                        <CheckCircle2 className="h-4 w-4" /> Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReviewClaim(claim.id, 'rejected')}
                        className="inline-flex items-center gap-1 rounded-xl bg-crimson-600 hover:bg-crimson-700 text-white px-3.5 py-2 text-xs font-semibold"
                      >
                        <XCircle className="h-4 w-4" /> Reject
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Status Timeline & Expiry */}
      <PostTimeline post={post} reminderDays={config.reminderDaysBeforeExpiry} />

      {/* Possible Matches Section */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-amber-500" />
          <h2 className="text-lg font-bold">Possible Matches ({matches.length})</h2>
        </div>
        {matches.length === 0 ? (
          <p className="text-sm text-slate-500">
            No automatic matches above the threshold yet. We check automatically whenever a new{' '}
            {post.type === 'lost' ? 'found' : 'lost'} item is posted.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {matches.map((m) => (
              <Link
                key={m.post.id}
                to={`/posts/${m.post.id}`}
                className="rounded-xl border border-slate-200 dark:border-slate-700 hover:border-navy-500 p-4 transition flex flex-col justify-between gap-2 bg-slate-50/60 dark:bg-slate-800/40"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-sm text-navy-900 dark:text-white">
                    {m.post.title}
                  </span>
                  <span className="rounded-full bg-amber-100 text-amber-900 px-2.5 py-0.5 text-xs font-bold shrink-0">
                    {m.score}% Match
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                  {m.post.description}
                </p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {m.reasons.map((r) => (
                    <span
                      key={r}
                      className="rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2 py-0.5 text-[11px] text-slate-600 dark:text-slate-300"
                    >
                      {r}
                    </span>
                  ))}
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Report Post Modal */}
      {reportOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleReportPost}
            className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-slate-200 dark:border-slate-700"
          >
            <h3 className="text-lg font-bold">Report Post for Admin Review</h3>
            <div>
              <label className="block text-xs font-semibold mb-1">Reason *</label>
              <select
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value as ReportReason)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
              >
                <option value="fake">Fake or misleading report</option>
                <option value="spam">Spam / duplicate post</option>
                <option value="inappropriate">Inappropriate content or harassment</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Details (optional)</label>
              <textarea
                rows={3}
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                placeholder="Explain why this post should be reviewed..."
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-crimson-600 text-white px-4 py-2 text-sm font-semibold"
              >
                Submit Report
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
