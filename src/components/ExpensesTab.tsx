import { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Pencil, Plus, Search, X } from 'lucide-react';
import { Expense, ExpenseCategory, GroupMember } from '../types/models';
import { formatPaiseToInr } from '../lib/paise';
import {
  EXPENSE_CATEGORIES,
  formatShortDate,
  getExpenseCategoryLabel,
  getSplitModeLabel,
} from '../lib/format';

interface ExpensesTabProps {
  members: GroupMember[];
  expenses: Expense[];
  currentUserMemberId: string | null;
  onAddExpense: () => void;
  onEditExpense: (expense: Expense) => void;
}

export function ExpensesTab({
  members,
  expenses,
  currentUserMemberId,
  onAddExpense,
  onEditExpense,
}: ExpensesTabProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<ExpenseCategory | 'all'>('all');
  const [payerFilter, setPayerFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc'>(
    'date_desc'
  );
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const memberName = (id: string) =>
    members.find((m) => m.id === id)?.displayName ?? 'Former member';

  const hasFilters = search.trim() !== '' || categoryFilter !== 'all' || payerFilter !== 'all';

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = expenses.filter((e) => {
      if (categoryFilter !== 'all' && e.category !== categoryFilter) return false;
      if (payerFilter !== 'all' && e.paidByMemberId !== payerFilter) return false;
      if (q) {
        const matchTitle = e.title.toLowerCase().includes(q);
        const matchNotes = e.notes.toLowerCase().includes(q);
        const matchPayer = memberName(e.paidByMemberId).toLowerCase().includes(q);
        if (!matchTitle && !matchNotes && !matchPayer) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (sortBy === 'date_desc') return b.date.localeCompare(a.date);
      if (sortBy === 'date_asc') return a.date.localeCompare(b.date);
      if (sortBy === 'amount_desc') return b.amountPaise - a.amountPaise;
      return a.amountPaise - b.amountPaise;
    });

    return list;
  }, [expenses, search, categoryFilter, payerFilter, sortBy, members]);

  const filteredTotalPaise = useMemo(
    () => filtered.reduce((acc, e) => acc + e.amountPaise, 0),
    [filtered]
  );

  return (
    <section className="glass-panel rounded-2xl p-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-900/[0.06]">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Expense ledger</h2>
          <p className="mt-0.5 text-xs text-slate-500 font-mono tabular-nums">
            Showing {filtered.length} of {expenses.length}
            <span aria-hidden="true"> · </span>
            Total {formatPaiseToInr(filteredTotalPaise)}
          </p>
        </div>

        <button
          type="button"
          onClick={onAddExpense}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Add expense
        </button>
      </div>

      {/* Filter toolbar */}
      <div className="py-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 border-b border-slate-900/[0.06]">
        <div className="lg:col-span-5 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search description, payer, or notes..."
            aria-label="Search expenses"
            className="w-full pl-9 pr-3.5 py-2 rounded-xl bg-white/80 border border-slate-200 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
          />
        </div>

        <div className="lg:col-span-2">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as ExpenseCategory | 'all')}
            aria-label="Filter by category"
            className="w-full px-3 py-2 rounded-xl bg-white/80 border border-slate-200 text-sm text-slate-700 focus:border-slate-900 focus:outline-none"
          >
            <option value="all">All categories</option>
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-3">
          <select
            value={payerFilter}
            onChange={(e) => setPayerFilter(e.target.value)}
            aria-label="Filter by payer"
            className="w-full px-3 py-2 rounded-xl bg-white/80 border border-slate-200 text-sm text-slate-700 focus:border-slate-900 focus:outline-none"
          >
            <option value="all">All payers</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.displayName}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-2">
          <select
            value={sortBy}
            onChange={(e) =>
              setSortBy(
                e.target.value as 'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc'
              )
            }
            aria-label="Sort expenses"
            className="w-full px-3 py-2 rounded-xl bg-white/80 border border-slate-200 text-sm text-slate-700 focus:border-slate-900 focus:outline-none"
          >
            <option value="date_desc">Newest first</option>
            <option value="date_asc">Oldest first</option>
            <option value="amount_desc">Highest amount</option>
            <option value="amount_asc">Lowest amount</option>
          </select>
        </div>
      </div>

      {hasFilters && (
        <div className="pt-3 flex items-center justify-end">
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setCategoryFilter('all');
              setPayerFilter('all');
            }}
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
          >
            <X className="w-3.5 h-3.5" />
            Clear filters
          </button>
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="py-14 text-center">
          <p className="text-sm font-medium text-slate-800">
            {expenses.length === 0 ? 'No expenses yet' : 'No matching expenses'}
          </p>
          <p className="mt-1 text-sm text-slate-500">
            {expenses.length === 0
              ? 'Add a shared bill to track who paid and how it splits.'
              : 'Try adjusting your search or filter selections.'}
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-slate-900/[0.06] mt-1">
          {filtered.map((expense) => {
            const expanded = expandedId === expense.id;
            const userSplit = currentUserMemberId
              ? expense.splits.find((s) => s.memberId === currentUserMemberId)?.amountPaise ?? 0
              : 0;
            const userPaid = expense.paidByMemberId === currentUserMemberId;
            const userImpact = (userPaid ? expense.amountPaise : 0) - userSplit;

            return (
              <li key={expense.id} className="py-3.5">
                <div className="flex items-start justify-between gap-4">
                  <button
                    type="button"
                    onClick={() => setExpandedId(expanded ? null : expense.id)}
                    aria-expanded={expanded}
                    className="flex-1 min-w-0 text-left flex items-start gap-2.5 group"
                  >
                    <span className="mt-0.5 text-slate-400 group-hover:text-slate-700 transition-colors shrink-0">
                      {expanded ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {expense.title}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {formatShortDate(expense.date)}
                        <span aria-hidden="true"> · </span>
                        {getExpenseCategoryLabel(expense.category)}
                        <span aria-hidden="true"> · </span>
                        Paid by {memberName(expense.paidByMemberId)}
                        <span aria-hidden="true"> · </span>
                        {getSplitModeLabel(expense.splitMode)}
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right">
                      <p className="text-sm font-semibold font-mono tabular-nums text-slate-900">
                        {formatPaiseToInr(expense.amountPaise)}
                      </p>
                      <p
                        className={`text-xs font-mono tabular-nums ${
                          userImpact > 0
                            ? 'text-[#047857]'
                            : userImpact < 0
                            ? 'text-[#B84438]'
                            : 'text-slate-400'
                        }`}
                      >
                        {userImpact > 0
                          ? `+${formatPaiseToInr(userImpact)} owed`
                          : userImpact < 0
                          ? `−${formatPaiseToInr(Math.abs(userImpact))} owe`
                          : 'Settled'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onEditExpense(expense)}
                      aria-label={`Edit ${expense.title}`}
                      className="p-2 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-900/[0.05] transition-colors"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {expanded && (
                  <div className="mt-3 ml-6 pl-4 border-l border-slate-900/10 space-y-2">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-1.5 text-xs">
                      {expense.splits.map((s) => (
                        <div key={s.memberId} className="flex items-center justify-between gap-2 py-0.5">
                          <span className="text-slate-600 truncate">
                            {memberName(s.memberId)}
                          </span>
                          <span className="font-mono tabular-nums text-slate-900 font-medium shrink-0">
                            {formatPaiseToInr(s.amountPaise)}
                          </span>
                        </div>
                      ))}
                    </div>
                    {expense.notes && (
                      <p className="text-xs text-slate-500 pt-1">
                        Note: {expense.notes}
                      </p>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
