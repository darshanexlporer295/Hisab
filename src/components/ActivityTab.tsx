import { Activity } from '../types/models';
import { formatTimestamp } from '../lib/format';
import { formatPaiseToInr } from '../lib/paise';

interface ActivityTabProps {
  activities: Activity[];
}

function activityTypeLabel(type: Activity['type']): string {
  switch (type) {
    case 'group_created':
      return 'Group created';
    case 'group_updated':
      return 'Group updated';
    case 'member_added':
      return 'Member added';
    case 'member_joined':
      return 'Member joined';
    case 'member_removed':
      return 'Member removed';
    case 'expense_added':
      return 'Expense added';
    case 'expense_updated':
      return 'Expense edited';
    case 'expense_deleted':
      return 'Expense deleted';
    case 'settlement_added':
      return 'Settlement recorded';
    case 'settlement_deleted':
      return 'Settlement removed';
  }
}

export function ActivityTab({ activities }: ActivityTabProps) {
  return (
    <section className="glass-panel rounded-2xl p-6">
      <div className="pb-4 border-b border-slate-900/[0.06]">
        <h2 className="text-base font-semibold text-slate-900">Activity log</h2>
        <p className="mt-0.5 text-xs text-slate-500">
          Chronological record of expenses, edits, members, and repayments.
        </p>
      </div>

      {activities.length === 0 ? (
        <p className="py-12 text-center text-sm text-slate-500">
          No activity recorded yet.
        </p>
      ) : (
        <ul className="divide-y divide-slate-900/[0.06]">
          {activities.map((a) => (
            <li key={a.id} className="py-3.5 flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="text-sm text-slate-900 leading-snug">{a.summary}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {activityTypeLabel(a.type)}
                  <span aria-hidden="true"> · </span>
                  {a.actorName}
                  <span aria-hidden="true"> · </span>
                  {formatTimestamp(a.createdAt)}
                </p>
              </div>
              {a.amountPaise > 0 && (
                <span className="text-sm font-mono tabular-nums font-medium text-slate-700 shrink-0">
                  {formatPaiseToInr(a.amountPaise)}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
