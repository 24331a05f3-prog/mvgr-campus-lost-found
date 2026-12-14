import { PostStatus, ClaimStatus } from '../types/models';

const STATUS_MAP: Record<PostStatus, { label: string; classes: string }> = {
  open: {
    label: 'Open',
    classes:
      'bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-950/60 dark:text-blue-200 dark:border-blue-800',
  },
  matched: {
    label: 'Matched',
    classes:
      'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800',
  },
  handed_to_office: {
    label: 'Handed to Office',
    classes:
      'bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-200 dark:border-indigo-800',
  },
  returned: {
    label: 'Returned',
    classes:
      'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800',
  },
  expired: {
    label: 'Expired',
    classes:
      'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  },
};

export function PostStatusBadge({ status }: { status: PostStatus }) {
  const cfg = STATUS_MAP[status] || STATUS_MAP.open;
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cfg.classes}`}
    >
      {cfg.label}
    </span>
  );
}

const CLAIM_MAP: Record<ClaimStatus, { label: string; classes: string }> = {
  pending: {
    label: 'Pending Review',
    classes:
      'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800',
  },
  approved: {
    label: 'Approved',
    classes:
      'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800',
  },
  rejected: {
    label: 'Rejected',
    classes:
      'bg-red-50 text-red-800 border-red-200 dark:bg-red-950/60 dark:text-red-200 dark:border-red-800',
  },
};

export function ClaimStatusBadge({ status }: { status: ClaimStatus }) {
  const cfg = CLAIM_MAP[status];
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cfg.classes}`}
    >
      {cfg.label}
    </span>
  );
}
