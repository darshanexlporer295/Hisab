import { ArrowRight, Plus } from 'lucide-react';
import { DebtTransfer, Expense, GroupMember, MemberBalance } from '../types/models';
import { formatPaiseToInr } from '../lib/paise';
import { formatShortDate, getExpenseCategoryLabel, getInitials } from '../lib/format';

interface OverviewTabProps {
  members: GroupMember[];
  expenses: Expense[];
  balances: MemberBalance[];
  transfers: DebtTransfer[];
  totalSpentPaise: number;
  currentUserNetPaise: number;
  currentUserSharePaise: number;
  currentUserMemberId: string | null;
  onAddExpense: () => void;
  onEditExpense: (expense: Expense) => void;
  onSettleTransfer: (transfer: DebtTransfer) => void;
  onOpenSettlement: () => void;
  onNavigateTab: (tab: 'expenses' | 'balances' | 'activity') => void;
}

export function OverviewTab({
  members,
  expenses,
  balances,
  transfers,
  totalSpentPaise,
  currentUserNetPaise,
  currentUserSharePaise,
  currentUserMemberId,
  onAddExpense,
  onEditExpense,
  onSettleTransfer,
  onOpenSettlement,
  onNavigateTab,
}: OverviewTabProps) {
  const memberName = (id: string) =>
    members.find((m) => m.id === id)?.displayName ?? 'Former member';

  const recentExpenses = expenses.slice(0, 6);

  return (
    <div className="space-y-6">
      {/* Summary metrics strip */}
      <div className="glass-panel rounded-2xl p-6 grid grid-cols-1 sm:grid-cols-3 gap-6 sm:divide-x sm:divide-slate-900/[0.07]">
        <div>
          <p className="text-xs font-medium text-slate-500">Total group spend</p>
          <p className="mt-1.5 text-2xl sm:text-3xl font-semibold tracking-tight font-mono tabular-nums text-slate-900">
            {formatPaiseToInr(totalSpentPaise)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {expenses.length} {expenses.length === 1 ? 'expense' : 'expenses'}
            <span aria-hidden="true"> · </span>
            Your share {formatPaiseToInr(currentUserSharePaise)}
          </p>
        </div>

        <div className="sm:pl-6">
          <p className="text-xs font-medium text-slate-500">Your net balance</p>
          <p
            className={`mt-1.5 text-2xl sm:text-3xl font-semibold tracking-tight font-mono tabular-nums ${
              currentUserNetPaise > 0
                ? 'text-[#047857]'
                : currentUserNetPaise < 0
                ? 'text-[#B84438]'
                : 'text-slate-900'
            }`}
          >
            {currentUserNetPaise === 0
              ? formatPaiseToInr(0)
              : formatPaiseToInr(Math.abs(currentUserNetPaise))}
          </p>
          <p
            className={`mt-1 text-xs font-medium ${
              currentUserNetPaise > 0
                ? 'text-[#047857]'
                : currentUserNetPaise < 0
                ? 'text-[#B84438]'
                : 'text-slate-500'
            }`}
          >
            {currentUserNetPaise > 0
              ? 'Owed to you in this group'
              : currentUserNetPaise < 0
              ? 'You owe in this group'
              : 'You are settled up'}
          </p>
        </div>

        <div className="sm:pl-6 flex flex-col justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Transfers to settle</p>
            <p className="mt-1.5 text-2xl sm:text-3xl font-semibold tracking-tight font-mono tabular-nums text-slate-900">
              {transfers.length}
            </p>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {transfers.length === 0
              ? 'Everyone is settled up'
              : 'Minimum simplified repayments'}
          </p>
        </div>
      </div>

      {/* Main two-column overview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Recent expenses */}
        <section className="lg:col-span-7 glass-panel rounded-2xl p-6">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-900/[0.06]">
            <h2 className="text-base font-semibold text-slate-900">Recent expenses</h2>
            {expenses.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigateTab('expenses')}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors whitespace-nowrap"
              >
                View all
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {recentExpenses.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-sm font-medium text-slate-800">No expenses recorded yet</p>
              <p className="mt-1 text-sm text-slate-500 max-w-xs mx-auto">
                Add your first shared bill to start calculating exact balances across flatmates.
              </p>
              <button
                type="button"
                onClick={onAddExpense}
                className="mt-5 inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 transition-colors"
              >
                <Plus className="w-4 h-4" />
                Add first expense
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-slate-900/[0.06]">
              {recentExpenses.map((expense) => {
                const userSplit = currentUserMemberId
                  ? expense.splits.find((s) => s.memberId === currentUserMemberId)?.amountPaise ?? 0
                  : 0;
                const userPaid = expense.paidByMemberId === currentUserMemberId;
                const userImpact = (userPaid ? expense.amountPaise : 0) - userSplit;

                return (
                  <li key={expense.id}>
                    <button
                      type="button"
                      onClick={() => onEditExpense(expense)}
                      className="w-full py-3.5 text-left flex items-center justify-between gap-4 hover:bg-slate-900/[0.025] -mx-2 px-2 rounded-xl transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate">
                          {expense.title}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500 truncate">
                          {formatShortDate(expense.date)}
                          <span aria-hidden="true"> · </span>
                          {getExpenseCategoryLabel(expense.category)}
                          <span aria-hidden="true"> · </span>
                          Paid by {memberName(expense.paidByMemberId)}
                        </p>
                      </div>

                      <div className="text-right shrink-0">
                        <p className="text-sm font-semibold font-mono tabular-nums text-slate-900">
                          {formatPaiseToInr(expense.amountPaise)}
                        </p>
                        <p
                          className={`mt-0.5 text-xs font-mono tabular-nums ${
                            userImpact > 0
                              ? 'text-[#047857]'
                              : userImpact < 0
                              ? 'text-[#B84438]'
                              : 'text-slate-400'
                          }`}
                        >
                          {userImpact > 0
                            ? `You get ${formatPaiseToInr(userImpact)}`
                            : userImpact < 0
                            ? `You owe ${formatPaiseToInr(Math.abs(userImpact))}`
                            : 'Not involved'}
                        </p>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Simplified settlements & member balances */}
        <div className="lg:col-span-5 space-y-6">
          <section className="glass-panel rounded-2xl p-6">
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-900/[0.06]">
              <h2 className="text-base font-semibold text-slate-900">Who pays whom</h2>
              {members.length >= 2 && (
                <button
                  type="button"
                  onClick={onOpenSettlement}
                  className="text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors whitespace-nowrap"
                >
                  Record custom
                </button>
              )}
            </div>

            {transfers.length === 0 ? (
              <p className="py-6 text-sm text-slate-500">
                All balances are settled up. No transfers needed right now.
              </p>
            ) : (
              <ul className="divide-y divide-slate-900/[0.06]">
                {transfers.map((t) => (
                  <li
                    key={`${t.fromMemberId}-${t.toMemberId}`}
                    className="py-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm text-slate-800">
                        <span className="font-semibold text-slate-900">{t.fromName}</span>
                        <span className="text-slate-500"> pays </span>
                        <span className="font-semibold text-slate-900">{t.toName}</span>
                      </p>
                      <p className="mt-0.5 text-sm font-mono tabular-nums font-semibold text-[#047857]">
                        {formatPaiseToInr(t.amountPaise)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSettleTransfer(t)}
                      className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-medium text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                    >
                      Settle
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="glass-panel rounded-2xl p-6">
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-900/[0.06]">
              <h2 className="text-base font-semibold text-slate-900">Member balances</h2>
              <button
                type="button"
                onClick={() => onNavigateTab('balances')}
                className="text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors whitespace-nowrap"
              >
                Full breakdown
              </button>
            </div>
            <ul className="divide-y divide-slate-900/[0.06]">
              {balances.map((b) => (
                <li key={b.memberId} className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-full bg-slate-900/[0.06] text-slate-700 text-xs font-semibold flex items-center justify-center shrink-0">
                      {getInitials(b.displayName)}
                    </div>
                    <span className="text-sm font-medium text-slate-900 truncate">
                      {b.displayName}
                      {b.memberId === currentUserMemberId && (
                        <span className="text-slate-500 font-normal"> (You)</span>
                      )}
                    </span>
                  </div>
                  <div className="text-right shrink-0">
                    <p
                      className={`text-sm font-mono tabular-nums font-semibold ${
                        b.netPaise > 0
                          ? 'text-[#047857]'
                          : b.netPaise < 0
                          ? 'text-[#B84438]'
                          : 'text-slate-500'
                      }`}
                    >
                      {b.netPaise === 0
                        ? formatPaiseToInr(0)
                        : formatPaiseToInr(b.netPaise, { showSign: true })}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {b.netPaise > 0 ? 'gets back' : b.netPaise < 0 ? 'owes' : 'settled'}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
