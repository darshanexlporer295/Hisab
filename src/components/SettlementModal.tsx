import React, { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import { ModalSheet } from './ModalSheet';
import { DebtTransfer, GroupMember, SettlementMethod } from '../types/models';
import { formatPaiseToInr, paiseToInputString, parseInrToPaise } from '../lib/paise';
import { SETTLEMENT_METHODS, todayIsoDate } from '../lib/format';
import { isValidDateString, MAX_SETTLEMENT_NOTES_LENGTH } from '../lib/validation';
import { addSettlement } from '../firebase/service';
import { getFriendlyErrorMessage } from '../firebase/errors';

interface SettlementModalProps {
  open: boolean;
  onClose: () => void;
  groupId: string;
  members: GroupMember[];
  user: User;
  suggestedTransfer?: DebtTransfer | null;
}

export function SettlementModal({
  open,
  onClose,
  groupId,
  members,
  user,
  suggestedTransfer,
}: SettlementModalProps) {
  const [fromMemberId, setFromMemberId] = useState('');
  const [toMemberId, setToMemberId] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [date, setDate] = useState(todayIsoDate());
  const [method, setMethod] = useState<SettlementMethod>('upi');
  const [notes, setNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setSubmitting(false);
    setDate(todayIsoDate());
    setMethod('upi');
    setNotes('');

    if (suggestedTransfer) {
      setFromMemberId(suggestedTransfer.fromMemberId);
      setToMemberId(suggestedTransfer.toMemberId);
      setAmountInput(paiseToInputString(suggestedTransfer.amountPaise));
    } else {
      setFromMemberId(members[0]?.id ?? '');
      setToMemberId(members[1]?.id ?? '');
      setAmountInput('');
    }
  }, [open, suggestedTransfer, members]);

  const parsedPaise = useMemo(() => {
    const val = parseInrToPaise(amountInput);
    return val === null ? 0 : val;
  }, [amountInput]);

  const settlementHint = useMemo(() => {
    if (
      !suggestedTransfer ||
      fromMemberId !== suggestedTransfer.fromMemberId ||
      toMemberId !== suggestedTransfer.toMemberId ||
      parsedPaise <= 0
    ) {
      return null;
    }
    const diff = suggestedTransfer.amountPaise - parsedPaise;
    if (diff === 0) {
      return { tone: 'emerald', text: 'Full settlement — clears this suggested transfer.' };
    }
    if (diff > 0) {
      return {
        tone: 'neutral',
        text: `Partial settlement — ${formatPaiseToInr(diff)} will remain on this transfer.`,
      };
    }
    return {
      tone: 'coral',
      text: `Exceeds suggested transfer by ${formatPaiseToInr(Math.abs(diff))}.`,
    };
  }, [suggestedTransfer, fromMemberId, toMemberId, parsedPaise]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!fromMemberId || !toMemberId) {
      setError('Select both who paid and who received.');
      return;
    }
    if (fromMemberId === toMemberId) {
      setError('Payer and recipient must be different members.');
      return;
    }
    const amountPaise = parseInrToPaise(amountInput);
    if (amountPaise === null || amountPaise <= 0) {
      setError('Enter a valid amount greater than ₹0.00.');
      return;
    }
    if (!isValidDateString(date)) {
      setError('Choose a valid date.');
      return;
    }

    const fromName = members.find((m) => m.id === fromMemberId)?.displayName ?? 'Member';
    const toName = members.find((m) => m.id === toMemberId)?.displayName ?? 'Member';

    setSubmitting(true);
    try {
      await addSettlement({
        groupId,
        fromMemberId,
        toMemberId,
        fromName,
        toName,
        amountPaise,
        date,
        method,
        notes,
        actor: user,
      });
      onClose();
    } catch (err) {
      setError(getFriendlyErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title="Record settlement"
      subtitle="Log a partial or full repayment between two members."
    >
      {error && (
        <div
          role="alert"
          className="mb-4 rounded-xl bg-[#FEF2F0] border border-[#B84438]/20 px-4 py-3 text-sm text-[#99352A]"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="settlement-from-select" className="block text-sm font-medium text-slate-700 mb-1.5">
              Paid by
            </label>
            <select
              id="settlement-from-select"
              value={fromMemberId}
              onChange={(e) => setFromMemberId(e.target.value)}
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
            <label htmlFor="settlement-to-select" className="block text-sm font-medium text-slate-700 mb-1.5">
              Paid to
            </label>
            <select
              id="settlement-to-select"
              value={toMemberId}
              onChange={(e) => setToMemberId(e.target.value)}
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
        </div>

        <div>
          <label htmlFor="settlement-amount-input" className="block text-sm font-medium text-slate-700 mb-1.5">
            Amount (₹)
          </label>
          <div className="relative">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 text-sm font-medium">
              ₹
            </span>
            <input
              id="settlement-amount-input"
              type="text"
              inputMode="decimal"
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              placeholder="0.00"
              required
              autoFocus
              className="w-full pl-8 pr-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm font-mono tabular-nums text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>
          {settlementHint && (
            <p
              className={`mt-2 text-xs font-medium ${
                settlementHint.tone === 'emerald'
                  ? 'text-[#047857]'
                  : settlementHint.tone === 'coral'
                  ? 'text-[#B84438]'
                  : 'text-slate-600'
              }`}
            >
              {settlementHint.text}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="settlement-method-select" className="block text-sm font-medium text-slate-700 mb-1.5">
              Payment method
            </label>
            <select
              id="settlement-method-select"
              value={method}
              onChange={(e) => setMethod(e.target.value as SettlementMethod)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            >
              {SETTLEMENT_METHODS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="settlement-date-input" className="block text-sm font-medium text-slate-700 mb-1.5">
              Date
            </label>
            <input
              id="settlement-date-input"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label htmlFor="settlement-notes-input" className="block text-sm font-medium text-slate-700 mb-1.5">
            Reference / note <span className="text-slate-400 font-normal">(optional)</span>
          </label>
          <input
            id="settlement-notes-input"
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={MAX_SETTLEMENT_NOTES_LENGTH}
            placeholder="e.g. GPay UTR or partial payment note"
            className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
          />
        </div>

        <div className="pt-3 flex items-center justify-end gap-3">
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
            {submitting ? 'Recording...' : 'Record settlement'}
          </button>
        </div>
      </form>
    </ModalSheet>
  );
}
