import { AlertTriangle, CheckCircle2, Circle, Clock } from 'lucide-react';
import { Post, PostStatus } from '../types/models';
import { daysUntil, formatDateTime } from '../utils/dateUtils';

const STEPS: Array<{ key: PostStatus; label: string }> = [
  { key: 'open', label: 'Open' },
  { key: 'matched', label: 'Matched' },
  { key: 'handed_to_office', label: 'Handed to Office' },
  { key: 'returned', label: 'Returned' },
  { key: 'expired', label: 'Expired' },
];

export function PostTimeline({
  post,
  reminderDays = 5,
}: {
  post: Post;
  reminderDays?: number;
}) {
  const eventByStatus = new Map<PostStatus, string>();
  for (const ev of post.statusHistory || []) {
    if (!eventByStatus.has(ev.status)) {
      eventByStatus.set(ev.status, ev.at);
    }
  }

  const remainingDays = daysUntil(post.expiresAt);
  const showExpiryWarning =
    post.status !== 'returned' &&
    post.status !== 'expired' &&
    remainingDays <= reminderDays;

  return (
    <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
          Item Status Timeline
        </h2>
        {post.status !== 'returned' && post.status !== 'expired' && (
          <span className="inline-flex items-center gap-1 text-xs text-slate-500">
            <Clock className="h-3.5 w-3.5" />
            {remainingDays > 0
              ? `Auto-expires in ${remainingDays} day(s)`
              : 'Scheduled for expiry'}
          </span>
        )}
      </div>

      {showExpiryWarning && (
        <div className="flex items-start gap-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 p-3 text-xs text-amber-800 dark:text-amber-200">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>
            This post is nearing its 30-day expiry ({Math.max(0, remainingDays)} day(s) left). A
            reminder notification has been triggered.
          </span>
        </div>
      )}

      {post.status === 'expired' && post.officeTransferFlag && (
        <div className="flex items-start gap-2 rounded-xl bg-crimson-50 dark:bg-crimson-950/40 border border-crimson-200 dark:border-crimson-800 p-3 text-xs text-crimson-800 dark:text-crimson-200">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>
            <strong>Move to central office:</strong> This found item expired unclaimed at{' '}
            {post.officeName || 'the department office'} and is flagged for transfer.
          </span>
        </div>
      )}

      {/* Horizontal / Stacked Timeline */}
      <ol className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {STEPS.map((step) => {
          const ts = eventByStatus.get(step.key);
          const isCurrent = post.status === step.key;
          const isReached = Boolean(ts) || isCurrent;
          const isExpiredStep = step.key === 'expired';

          return (
            <li
              key={step.key}
              className={`rounded-xl border p-3 transition ${
                isCurrent
                  ? isExpiredStep
                    ? 'border-slate-400 bg-slate-100 dark:bg-slate-800'
                    : 'border-navy-600 bg-navy-50/70 dark:bg-navy-900/40'
                  : isReached
                    ? 'border-emerald-200 bg-emerald-50/50 dark:border-emerald-900 dark:bg-emerald-950/20'
                    : 'border-slate-200 dark:border-slate-800 opacity-60'
              }`}
            >
              <div className="flex items-center gap-1.5">
                {isReached ? (
                  <CheckCircle2
                    className={`h-4 w-4 shrink-0 ${
                      isExpiredStep ? 'text-slate-600' : 'text-emerald-600'
                    }`}
                  />
                ) : (
                  <Circle className="h-4 w-4 shrink-0 text-slate-400" />
                )}
                <span className="text-xs font-bold">{step.label}</span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                {ts ? formatDateTime(ts) : 'Pending'}
              </p>
            </li>
          );
        })}
      </ol>

      {/* Detailed Audit History */}
      {post.statusHistory && post.statusHistory.length > 0 && (
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
          {post.statusHistory.map((ev, idx) => (
            <div
              key={`${ev.status}-${idx}`}
              className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400"
            >
              <span>
                <strong className="uppercase text-[11px] text-navy-700 dark:text-navy-300">
                  {ev.status.replace(/_/g, ' ')}
                </strong>
                {ev.note ? ` — ${ev.note}` : ''}
                {ev.byName ? ` (${ev.byName})` : ''}
              </span>
              <span className="text-[11px] text-slate-400">{formatDateTime(ev.at)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
