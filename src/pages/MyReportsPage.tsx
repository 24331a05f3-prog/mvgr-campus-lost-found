import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle, Edit3, MapPin, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { portalService } from '../services/portalService';
import { Claim, Post } from '../types/models';
import { ClaimStatusBadge, PostStatusBadge } from '../components/StatusBadge';
import { formatDateTime } from '../utils/dateUtils';
import { getCategoryLabel } from '../config/portalDefaults';

export function MyReportsPage() {
  const { user, config, refreshUserAndNotifications } = useAuth();
  const [posts, setPosts] = useState<Post[]>([]);
  const [claims, setClaims] = useState<Claim[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingPost, setEditingPost] = useState<Post | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editLoc, setEditLoc] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadData = async () => {
    if (!user) return;
    setLoading(true);
    const [myPosts, myClaims] = await Promise.all([
      portalService.listPosts({ authorUid: user.uid, includeInactive: true }),
      portalService.listClaimsByUser(user.uid),
    ]);
    setPosts(myPosts);
    setClaims(myClaims);
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, [user?.uid]);

  const handleResolve = async (postId: string) => {
    if (!user) return;
    await portalService.markPostResolved(user, postId);
    setFeedback('Post marked as resolved / returned.');
    await refreshUserAndNotifications();
    await loadData();
  };

  const handleDelete = async (postId: string) => {
    if (!user) return;
    await portalService.deletePost(user, postId);
    setFeedback('Post deleted.');
    await loadData();
  };

  const openEdit = (p: Post) => {
    setEditingPost(p);
    setEditTitle(p.title);
    setEditDesc(p.description);
    setEditLoc(p.location);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !editingPost) return;
    await portalService.updatePost(user, editingPost.id, {
      title: editTitle,
      description: editDesc,
      location: editLoc,
    });
    setEditingPost(null);
    setFeedback('Post updated.');
    await loadData();
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
          My Past Reports &amp; Claims
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Manage your lost/found posts and track ownership claims you submitted.
        </p>
      </div>

      {feedback && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-800">
          {feedback}
        </div>
      )}

      {/* My Posts */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">My Lost &amp; Found Posts ({posts.length})</h2>
          <div className="flex gap-2">
            <Link
              to="/report/lost"
              className="rounded-lg bg-navy-800 text-white px-3 py-1.5 text-xs font-semibold"
            >
              + Lost
            </Link>
            <Link
              to="/report/found"
              className="rounded-lg bg-crimson-600 text-white px-3 py-1.5 text-xs font-semibold"
            >
              + Found
            </Link>
          </div>
        </div>

        {loading ? (
          <div className="h-32 rounded-2xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
        ) : posts.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500">
            You haven&apos;t posted any lost or found items yet.
          </div>
        ) : (
          <div className="space-y-3">
            {posts.map((post) => (
              <div
                key={post.id}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-bold uppercase ${
                        post.type === 'found'
                          ? 'bg-crimson-100 text-crimson-700'
                          : 'bg-navy-100 text-navy-800'
                      }`}
                    >
                      {post.type}
                    </span>
                    <PostStatusBadge status={post.status} />
                    <span className="text-xs text-slate-500">
                      {getCategoryLabel(post.category, config.categories)}
                    </span>
                  </div>
                  <Link
                    to={`/posts/${post.id}`}
                    className="block text-base font-bold text-slate-900 dark:text-white hover:underline"
                  >
                    {post.title}
                  </Link>
                  <p className="text-xs text-slate-500 flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5" /> {post.location} • Posted{' '}
                    {formatDateTime(post.createdAt)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Link
                    to={`/posts/${post.id}`}
                    className="rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Open
                  </Link>
                  {post.status !== 'returned' && post.status !== 'expired' && (
                    <button
                      type="button"
                      onClick={() => handleResolve(post.id)}
                      className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-xs font-semibold"
                    >
                      <CheckCircle className="h-3.5 w-3.5" /> Mark as resolved
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openEdit(post)}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <Edit3 className="h-3.5 w-3.5" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(post.id)}
                    className="inline-flex items-center gap-1 rounded-xl border border-red-200 text-crimson-600 px-3 py-1.5 text-xs font-semibold hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* My Submitted Claims */}
      <section className="space-y-4">
        <h2 className="text-lg font-bold">My Claims &amp; Results ({claims.length})</h2>
        {claims.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500">
            You haven&apos;t submitted any claims on found items yet.
          </div>
        ) : (
          <div className="space-y-3">
            {claims.map((claim) => (
              <div
                key={claim.id}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-2 shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Link
                    to={`/posts/${claim.postId}`}
                    className="font-bold text-slate-900 dark:text-white hover:underline"
                  >
                    {claim.postTitle}
                  </Link>
                  <ClaimStatusBadge status={claim.status} />
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  <strong>Your submitted proof:</strong> {claim.answerText}
                </p>
                <p className="text-[11px] text-slate-500">
                  Attempt #{claim.attemptNumber} of 3 • Submitted {formatDateTime(claim.createdAt)}
                </p>
                {claim.status === 'approved' && claim.pickupInstructions && (
                  <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-3 text-xs text-emerald-900 dark:text-emerald-200">
                    <strong>Pickup Instructions:</strong> {claim.pickupInstructions}
                  </div>
                )}
                {claim.status === 'rejected' && claim.reviewNote && (
                  <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 p-3 text-xs text-red-800 dark:text-red-200">
                    <strong>Reviewer Note:</strong> {claim.reviewNote}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Edit Post Modal */}
      {editingPost && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveEdit}
            className="bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl border border-slate-200 dark:border-slate-700"
          >
            <h3 className="text-lg font-bold">Edit Post</h3>
            <div>
              <label className="block text-xs font-semibold mb-1">Title</label>
              <input
                type="text"
                required
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Location</label>
              <select
                value={editLoc}
                onChange={(e) => setEditLoc(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
              >
                {config.locations.map((loc) => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Description</label>
              <textarea
                rows={3}
                required
                value={editDesc}
                onChange={(e) => setEditDesc(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingPost(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-navy-800 text-white px-4 py-2 text-sm font-semibold"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
