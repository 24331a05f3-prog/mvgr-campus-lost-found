import { Link } from 'react-router-dom';
import { Building2, Calendar, Clock, MapPin, Package, User } from 'lucide-react';
import { Post } from '../types/models';
import { getCategoryLabel } from '../config/portalDefaults';
import { useAuth } from '../context/AuthContext';
import { PostStatusBadge } from './StatusBadge';
import { formatDateOnly, timeAgo } from '../utils/dateUtils';

export function PostCard({ post }: { post: Post }) {
  const { config } = useAuth();
  const categoryLabel = getCategoryLabel(post.category, config.categories);

  return (
    <article className="flex flex-col justify-between rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm hover:shadow-md hover:border-navy-300 dark:hover:border-navy-700 transition overflow-hidden">
      <div>
        {/* Photo or clean placeholder */}
        <Link to={`/posts/${post.id}`} className="block relative h-44 bg-slate-100 dark:bg-slate-800">
          {post.photoUrl ? (
            <img
              src={post.photoUrl}
              alt={post.title}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="h-full w-full flex flex-col items-center justify-center text-slate-400 dark:text-slate-500">
              <Package className="h-10 w-10 mb-1.5" />
              <span className="text-xs font-medium">{categoryLabel}</span>
            </div>
          )}
          <div className="absolute top-3 left-3 flex items-center gap-1.5">
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase shadow-sm ${
                post.type === 'found'
                  ? 'bg-crimson-600 text-white'
                  : 'bg-navy-800 text-white'
              }`}
            >
              {post.type}
            </span>
            <PostStatusBadge status={post.status} />
          </div>
        </Link>

        {/* Body */}
        <div className="p-4 sm:p-5 space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-semibold text-navy-700 dark:text-navy-300">
              {categoryLabel}
            </span>
            <span className="inline-flex items-center gap-1" title={post.createdAt}>
              <Clock className="h-3.5 w-3.5" />
              {timeAgo(post.createdAt)}
            </span>
          </div>

          <Link to={`/posts/${post.id}`} className="block">
            <h3 className="text-base font-bold text-slate-900 dark:text-white line-clamp-2 hover:text-navy-700 dark:hover:text-navy-300">
              {post.title}
            </h3>
          </Link>

          <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
            {post.description}
          </p>

          <div className="pt-1 space-y-1 text-xs text-slate-600 dark:text-slate-300">
            <div className="flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-crimson-600 shrink-0" />
              <span className="truncate">{post.location}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-slate-400 shrink-0" />
              <span>{formatDateOnly(post.incidentAt)}</span>
            </div>

            {post.type === 'found' && (
              <div className="flex items-center gap-1.5 pt-1 font-medium text-navy-800 dark:text-navy-200">
                {post.custodyType === 'office' ? (
                  <>
                    <Building2 className="h-3.5 w-3.5 text-indigo-600 shrink-0" />
                    <span className="truncate">
                      Held at: {post.officeName}
                      {post.officeConfirmed ? ' (Confirmed)' : ' (Handoff pending)'}
                    </span>
                  </>
                ) : (
                  <>
                    <User className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                    <span>Held by finder ({post.authorName})</span>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Footer CTA */}
      <div className="px-4 sm:px-5 pb-4 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
        <Link
          to={`/posts/${post.id}`}
          className={`w-full text-center touch-target inline-flex items-center justify-center rounded-xl px-4 py-2 text-xs font-bold transition ${
            post.type === 'found'
              ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
              : 'bg-navy-800 hover:bg-navy-700 text-white'
          }`}
        >
          {post.type === 'found' ? 'This is mine / View Details' : 'I found this / Contact Owner'}
        </Link>
      </div>
    </article>
  );
}
