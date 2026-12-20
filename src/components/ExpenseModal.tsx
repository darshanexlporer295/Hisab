import React, { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import { AlertCircle, CheckCircle2, Trash2 } from 'lucide-react';
import { ModalSheet } from './ModalSheet';
import {
  Expense,
  ExpenseCategory,
  GroupMember,
  SplitMode,
} from '../types/models';
import {
  bpsToPercentString,
  formatPaiseToInr,
  milliToSharesString,
  paiseToInputString,
  parseInrToPaise,
} from '../lib/paise';
import { computeSplits } from '../lib/splits';
import { EXPENSE_CATEGORIES, SPLIT_MODES, todayIsoDate } from '../lib/format';
import {
  isValidDateString,
  MAX_EXPENSE_NOTES_LENGTH,
  MAX_EXPENSE_TITLE_LENGTH,
  validateExpenseTitle,
} from '../lib/validation';
import { addExpense, deleteExpense, updateExpense } from '../firebase/service';
import { getFriendlyErrorMessage } from '../firebase/errors';

interface ExpenseModalProps {
  open: boolean;
  onClose: () => void;
  groupId: string;
  members: GroupMember[];
  user: User;
  currentUserMemberId: string | null;
  editingExpense?: Expense | null;
}

export function ExpenseModal({
  open,
  onClose,
  groupId,
  members,
  user,
  currentUserMemberId,
  editingExpense,
}: ExpenseModalProps) {
  const isEditing = Boolean(editingExpense);

  const [title, setTitle] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [date, setDate] = useState(todayIsoDate());
  const [category, setCategory] = useState<ExpenseCategory>('groceries');
  const [paidByMemberId, setPaidByMemberId] = useState('');
  const [notes, setNotes] = useState('');
  const [splitMode, setSplitMode] = useState<SplitMode>('equal');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [rawInputs, setRawInputs] = useState<Record<string, string>>({});
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setSubmitting(false);
    setConfirmDelete(false);

    if (editingExpense) {
      setTitle(editingExpense.title);
      setAmountInput(paiseToInputString(editingExpense.amountPaise));
      setDate(editingExpense.date);
      setCategory(editingExpense.category);
      setPaidByMemberId(editingExpense.paidByMemberId);
      setNotes(editingExpense.notes);
      setSplitMode(editingExpense.splitMode);
      setSelectedIds(editingExpense.splits.map((s) => s.memberId));

      const nextInputs: Record<string, string> = {};
      for (const s of editingExpense.splits) {
        if (editingExpense.splitMode === 'exact') {
          nextInputs[s.memberId] = paiseToInputString(s.amountPaise);
        } else if (editingExpense.splitMode === 'percentage') {
          nextInputs[s.memberId] = bpsToPercentString(s.inputValue);
        } else if (editingExpense.splitMode === 'shares') {
          nextInputs[s.memberId] = milliToSharesString(s.inputValue);
        }
      }
      setRawInputs(nextInputs);
    } else {
      setTitle('');
      setAmountInput('');
      setDate(todayIsoDate());
      setCategory('groceries');
      setPaidByMemberId(currentUserMemberId ?? members[0]?.id ?? '');
      setNotes('');
      setSplitMode('equal');
      setSelectedIds(members.map((m) => m.id));
      const initialShares: Record<string, string> = {};
      for (const m of members) {
        initialShares[m.id] = '1';
      }
      setRawInputs(initialShares);
    }
  }, [open, editingExpense, members, currentUserMemberId]);

  const parsedTotalPaise = useMemo(() => {
    const res = parseInrToPaise(amountInput);
    return res === null ? 0 : res;
  }, [amountInput]);

  const splitResult = useMemo(
    () =>
      computeSplits({
        totalPaise: parsedTotalPaise,
        mode: splitMode,
        participantIds: selectedIds,
        rawInputs,
      }),
    [parsedTotalPaise, splitMode, selectedIds, rawInputs]
  );

  const memberById = useMemo(() => {
    const map = new Map<string, GroupMember>();
    for (const m of members) map.set(m.id, m);
    return map;
  }, [members]);

  const handleModeChange = (nextMode: SplitMode) => {
    setSplitMode(nextMode);
    setError(null);

    const active = selectedIds.length > 0 ? selectedIds : members.map((m) => m.id);
    if (nextMode === 'shares') {
      const next: Record<string, string> = {};
      for (const id of active) next[id] = rawInputs[id] && Number(rawInputs[id]) > 0 && splitMode === 'shares' ? rawInputs[id] : '1';
      setRawInputs(next);
    } else if (nextMode === 'percentage') {
      const count = active.length;
      if (count > 0) {
        const sorted = [...active].sort();
        const base = Math.floor(10000 / count);
        const rem = 10000 % count;
        const next: Record<string, string> = {};
        sorted.forEach((id, i) => {
          next[id] = bpsToPercentString(base + (i < rem ? 1 : 0));
        });
        setRawInputs(next);
      }
    } else if (nextMode === 'exact') {
      if (parsedTotalPaise > 0 && active.length > 0) {
        const equalPreview = computeSplits({
          totalPaise: parsedTotalPaise,
          mode: 'equal',
          participantIds: active,
          rawInputs: {},
        });
        const next: Record<string, string> = {};
        for (const s of equalPreview.splits) {
          next[s.memberId] = paiseToInputString(s.amountPaise);
        }
        setRawInputs(next);
      } else {
        setRawInputs({});
      }
    }
  };

  const toggleParticipant = (memberId: string) => {
    setSelectedIds((prev) => {
      const exists = prev.includes(memberId);
      const next = exists ? prev.filter((id) => id !== memberId) : [...prev, memberId];
      if (!exists && splitMode === 'shares' && !rawInputs[memberId]) {
        setRawInputs((curr) => ({ ...curr, [memberId]: '1' }));
      }
      return next;
    });
  };

  const fillEvenly = () => {
    if (selectedIds.length === 0) return;
    if (splitMode === 'percentage') {
      const sorted = [...selectedIds].sort();
      const base = Math.floor(10000 / sorted.length);
      const rem = 10000 % sorted.length;
      const next: Record<string, string> = {};
      sorted.forEach((id, i) => {
        next[id] = bpsToPercentString(base + (i < rem ? 1 : 0));
      });
      setRawInputs(next);
    } else if (splitMode === 'exact' && parsedTotalPaise > 0) {
      const eq = computeSplits({
        totalPaise: parsedTotalPaise,
        mode: 'equal',
        participantIds: selectedIds,
        rawInputs: {},
      });
      const next: Record<string, string> = {};
      for (const s of eq.splits) {
        next[s.memberId] = paiseToInputString(s.amountPaise);
      }
      setRawInputs(next);
    } else if (splitMode === 'shares') {
      const next: Record<string, string> = {};
      for (const id of selectedIds) next[id] = '1';
      setRawInputs(next);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const titleErr = validateExpenseTitle(title);
    if (titleErr) {
      setError(titleErr);
      return;
    }

    const total = parseInrToPaise(amountInput);
    if (total === null || total <= 0) {
      setError('Enter a valid amount greater than ₹0.00 (up to 2 decimal places).');
      return;
    }

    if (!isValidDateString(date)) {
      setError('Choose a valid date.');
      return;
    }

    if (!paidByMemberId) {
      setError('Select who paid for this expense.');
      return;
    }

    if (!splitResult.ok) {
      setError(splitResult.error || 'Check the split amounts before saving.');
      return;
    }

    setSubmitting(true);
    try {
      if (editingExpense) {
        await updateExpense({
          expense: editingExpense,
          title,
          amountPaise: total,
          category,
          paidByMemberId,
          date,
          splitMode,
          splits: splitResult.splits,
          notes,
          actor: user,
        });
      } else {
        await addExpense({
          groupId,
          title,
          amountPaise: total,
          category,
          paidByMemberId,
          date,
          splitMode,
          splits: splitResult.splits,
          notes,
          actor: user,
        });
      }
      onClose();
    } catch (err) {
      setError(getFriendlyErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!editingExpense) return;
    setError(null);
    setSubmitting(true);
    try {
      await deleteExpense({ expense: editingExpense, actor: user });
      onClose();
    } catch (err) {
      setError(getFriendlyErrorMessage(err));
      setSubmitting(false);
    }
  };

  const previewByMember = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of splitResult.splits) map.set(s.memberId, s.amountPaise);
    return map;
  }, [splitResult.splits]);

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title={isEditing ? 'Edit expense' : 'Add expense'}
      subtitle="Amounts are stored as exact integer paise so splits always add up cleanly."
      maxWidthClass="max-w-2xl"
    >
      {error && (
        <div
          role="alert"
          className="mb-4 rounded-xl bg-[#FEF2F0] border border-[#B84438]/20 px-4 py-3 text-sm text-[#99352A]"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
          <div className="sm:col-span-7">
            <label htmlFor="expense-title-input" className="block text-sm font-medium text-slate-700 mb-1.5">
              Description
            </label>
            <input
              id="expense-title-input"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Monthly groceries, Electricity bill"
              maxLength={MAX_EXPENSE_TITLE_LENGTH}
              required
              autoFocus
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-5">
            <label htmlFor="expense-amount-input" className="block text-sm font-medium text-slate-700 mb-1.5">
              Amount (₹)
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 text-sm font-medium">
                ₹
              </span>
              <input
                id="expense-amount-input"
                type="text"
                inputMode="decimal"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder="0.00"
                required
                className="w-full pl-8 pr-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm font-mono tabular-nums text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="expense-payer-select" className="block text-sm font-medium text-slate-700 mb-1.5">
              Paid by
            </label>
            <select
              id="expense-payer-select"
              value={paidByMemberId}
              onChange={(e) => setPaidByMemberId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            >
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.displayName}
                  {m.linkedUid === user.uid ? ' (You)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="expense-date-input" className="block text-sm font-medium text-slate-700 mb-1.5">
              Date
            </label>
            <input
              id="expense-date-input"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="expense-category-select" className="block text-sm font-medium text-slate-700 mb-1.5">
              Category
            </label>
            <select
              id="expense-category-select"
              value={category}
              onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            >
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Split Mode Selector & Live Preview */}
        <div className="pt-4 border-t border-slate-900/[0.08]">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <span className="text-sm font-semibold text-slate-900">Split method</span>
            {splitMode !== 'equal' && (
              <button
                type="button"
                onClick={fillEvenly}
                className="text-xs font-medium text-slate-600 hover:text-slate-900 underline"
              >
                {splitMode === 'shares' ? 'Reset all to 1' : 'Distribute evenly'}
              </button>
            )}
          </div>

          <div
            role="tablist"
            aria-label="Split mode"
            className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-slate-900/[0.05]"
          >
            {SPLIT_MODES.map((m) => (
              <button
                key={m.value}
                type="button"
                role="tab"
                aria-selected={splitMode === m.value}
                onClick={() => handleModeChange(m.value)}
                className={`py-2 px-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  splitMode === m.value
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="mt-3 flex items-center justify-between gap-2">
            <span className="text-xs text-slate-500">
              {selectedIds.length} of {members.length} included
            </span>
            <button
              type="button"
              onClick={() =>
                setSelectedIds(
                  selectedIds.length === members.length ? [] : members.map((m) => m.id)
                )
              }
              className="text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              {selectedIds.length === members.length ? 'Clear all' : 'Select all'}
            </button>
          </div>

          <ul className="mt-2 divide-y divide-slate-900/[0.06] border-t border-b border-slate-900/[0.06]">
            {members.map((m) => {
              const checked = selectedIds.includes(m.id);
              const previewPaise = checked ? previewByMember.get(m.id) ?? 0 : 0;
              return (
                <li
                  key={m.id}
                  className="py-2.5 flex items-center justify-between gap-3"
                >
                  <label className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleParticipant(m.id)}
                      className="w-4 h-4 rounded accent-slate-900 shrink-0"
                    />
                    <span
                      className={`text-sm truncate ${
                        checked ? 'text-slate-900 font-medium' : 'text-slate-400'
                      }`}
                    >
                      {m.displayName}
                      {m.linkedUid === user.uid ? ' (You)' : ''}
                    </span>
                  </label>

                  <div className="flex items-center gap-3 shrink-0">
                    {checked && splitMode !== 'equal' && (
                      <div className="relative flex items-center">
                        {splitMode === 'exact' && (
                          <span className="absolute left-2.5 text-xs text-slate-400">₹</span>
                        )}
                        <input
                          type="text"
                          inputMode="decimal"
                          aria-label={`${m.displayName} ${splitMode} value`}
                          value={rawInputs[m.id] ?? ''}
                          onChange={(e) =>
                            setRawInputs((curr) => ({ ...curr, [m.id]: e.target.value }))
                          }
                          placeholder={splitMode === 'shares' ? '1' : '0'}
                          className={`w-24 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-mono tabular-nums text-right text-slate-900 focus:border-slate-900 focus:outline-none ${
                            splitMode === 'exact' ? 'pl-6 pr-2.5' : splitMode === 'percentage' ? 'pl-2.5 pr-6' : 'px-2.5'
                          }`}
                        />
                        {splitMode === 'percentage' && (
                          <span className="absolute right-2.5 text-xs text-slate-400">%</span>
                        )}
                      </div>
                    )}

                    <span
                      className={`w-24 text-right text-sm font-mono tabular-nums ${
                        checked && splitResult.ok ? 'text-slate-900 font-medium' : 'text-slate-400'
                      }`}
                    >
                      {checked && (splitResult.ok || splitMode === 'exact')
                        ? formatPaiseToInr(previewPaise)
                        : '—'}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>

          {/* Live split validation bar */}
          <div
            className={`mt-3 rounded-xl px-3.5 py-2.5 flex items-center gap-2 text-xs font-medium ${
              parsedTotalPaise <= 0
                ? 'bg-slate-900/[0.04] text-slate-600'
                : splitResult.ok
                ? 'bg-[#ECFDF5] text-[#047857]'
                : 'bg-[#FEF2F0] text-[#B84438]'
            }`}
          >
            {parsedTotalPaise > 0 &&
              (splitResult.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              ))}
            <span className="tabular-nums">{splitResult.summary}</span>
          </div>
          {splitResult.ok && splitResult.remainderPaise > 0 && (
            <p className="mt-1.5 text-xs text-slate-500">
              {splitResult.splits
                .slice(0, splitResult.remainderPaise)
                .map((s) => memberById.get(s.memberId)?.displayName ?? 'Member')
                .join(', ')}{' '}
              receives +₹0.01 to balance the rounding remainder deterministically.
            </p>
          )}
        </div>

        <div>
          <label htmlFor="expense-notes-input" className="block text-sm font-medium text-slate-700 mb-1.5">
            Notes <span className="text-slate-400 font-normal">(optional)</span>
          </label>
          <textarea
            id="expense-notes-input"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={2}
            maxLength={MAX_EXPENSE_NOTES_LENGTH}
            placeholder="Add bill reference, store name, or context..."
            className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 focus:border-slate-900 focus:outline-none resize-none"
          />
        </div>

        <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
          <div>
            {isEditing && !confirmDelete && (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-medium text-[#B84438] hover:bg-[#FEF2F0] transition-colors"
              >
                <Trash2 className="w-4 h-4" />
                Delete
              </button>
            )}
            {isEditing && confirmDelete && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={submitting}
                  className="px-3.5 py-2 rounded-xl bg-[#B84438] text-white text-xs font-medium hover:bg-[#9E382D] transition-colors disabled:opacity-60"
                >
                  Confirm delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="text-xs text-slate-600 hover:text-slate-900"
                >
                  Keep
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-3 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-900/[0.05] transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 transition-colors disabled:opacity-60"
            >
              {submitting
                ? 'Saving...'
                : isEditing
                ? 'Save changes'
                : 'Save expense'}
            </button>
          </div>
        </div>
      </form>
    </ModalSheet>
  );
}
