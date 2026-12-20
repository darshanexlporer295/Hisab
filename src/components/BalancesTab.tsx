import { useState } from 'react';
import { User } from 'firebase/auth';
import { ArrowRight, Trash2 } from 'lucide-react';
import {
  DebtTransfer,
  GroupMember,
  MemberBalance,
  Settlement,
} from '../types/models';
import { formatPaiseToInr } from '../lib/paise';
import { formatShortDate, getSettlementMethodLabel } from '../lib/format';
import { deleteSettlement } from '../firebase/service';
import { getFriendlyErrorMessage } from '../firebase/errors';

interface BalancesTabProps {
  members: GroupMember[];
  balances: MemberBalance[];
  transfers: DebtTransfer[];
  settlements: Settlement[];
  user: User;
  onSettleTransfer: (transfer: DebtTransfer) => void;
  onOpenSettlement: () => void;
}

export function BalancesTab({
  members,
  balances,
  transfers,
  settlements,
  user,
  onSettleTransfer,
  onOpenSettlement,
}: BalancesTabProps) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const memberName = (id: string) =>
    members.find((m) => m.id === id)?.displayName ?? 'Former member';

  const handleDeleteSettlement = async (settlement: Settlement) => {
    setError(null);
    setDeleting(true);
    try {
      await deleteSettlement({
        settlement,
        fromName: memberName(settlement.fromMemberId),
        toName: memberName(settlement.toMemberId),
        actor: user,
      });
      setConfirmDeleteId(null);
    } catch (err) {
      setError(getFriendlyErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {error && (
        <div
          role="alert"
          className="rounded-xl bg-[#FEF2F0] border border-[#B84438]/20 px-4 py-3 text-sm text-[#99352A]"
        >
          {error}
        </div>
      )}

      {/* Simplified transfer plan */}
      <section className="glass-panel rounded-2xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-900/[0.06]">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Simplified settlement plan
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Minimum number of repayments to bring every member to ₹0.00.
            </p>
          </div>
          {members.length >= 2 && (
            <button
              type="button"
              onClick={onOpenSettlement}
              className="px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              Record settlement
            </button>
          )}
        </div>

        {transfers.length === 0 ? (
          <p className="py-8 text-sm text-slate-500 text-center">
            Everyone is completely settled up. No transfers pending.
          </p>
        ) : (
          <ul className="divide-y divide-slate-900/[0.06]">
            {transfers.map((t) => (
              <li
                key={`${t.fromMemberId}-${t.toMemberId}`}
                className="py-4 flex flex-wrap items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="text-sm font-semibold text-slate-900">{t.fromName}</span>
                  <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                  <span className="text-sm font-semibold text-slate-900">{t.toName}</span>
                </div>
                <div className="flex items-center gap-4 shrink-0">
                  <span className="text-base font-semibold font-mono tabular-nums text-[#047857]">
                    {formatPaiseToInr(t.amountPaise)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onSettleTransfer(t)}
                    className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-medium text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap"
                  >
                    Record payment
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Per-member breakdown table */}
      <section className="glass-panel rounded-2xl p-6 overflow-hidden">
        <div className="pb-4 border-b border-slate-900/[0.06]">
          <h2 className="text-base font-semibold text-slate-900">Member breakdown</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Net balance equals Paid minus Share plus Settlements sent minus Settlements received.
          </p>
        </div>

        <div className="overflow-x-auto -mx-6 px-6">
          <table className="w-full min-w-[600px] text-sm">
            <thead>
              <tr className="text-left text-xs font-medium text-slate-500 border-b border-slate-900/[0.06]">
                <th className="py-3 pr-4">Member</th>
                <th className="py-3 px-3 text-right">Paid</th>
                <th className="py-3 px-3 text-right">Share</th>
                <th className="py-3 px-3 text-right">Sent</th>
                <th className="py-3 px-3 text-right">Received</th>
                <th className="py-3 pl-3 text-right">Net balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-900/[0.06]">
              {balances.map((b) => (
                <tr key={b.memberId}>
                  <td className="py-3.5 pr-4 font-medium text-slate-900 whitespace-nowrap">
                    {b.displayName}
                  </td>
                  <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                    {formatPaiseToInr(b.paidPaise)}
                  </td>
                  <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                    {formatPaiseToInr(b.sharePaise)}
                  </td>
                  <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                    {formatPaiseToInr(b.settledPaidPaise)}
                  </td>
                  <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                    {formatPaiseToInr(b.settledReceivedPaise)}
                  </td>
                  <td
                    className={`py-3.5 pl-3 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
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
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Settlement history */}
      <section className="glass-panel rounded-2xl p-6">
        <div className="pb-4 border-b border-slate-900/[0.06]">
          <h2 className="text-base font-semibold text-slate-900">Recorded settlements</h2>
        </div>

        {settlements.length === 0 ? (
          <p className="py-8 text-sm text-slate-500 text-center">
            No repayments recorded yet.
          </p>
        ) : (
          <ul className="divide-y divide-slate-900/[0.06]">
            {settlements.map((s) => {
              const confirming = confirmDeleteId === s.id;
              return (
                <li
                  key={s.id}
                  className="py-3.5 flex flex-wrap items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900">
                      {memberName(s.fromMemberId)} paid {memberName(s.toMemberId)}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {formatShortDate(s.date)}
                      <span aria-hidden="true"> · </span>
                      {getSettlementMethodLabel(s.method)}
                      {s.notes && (
                        <>
                          <span aria-hidden="true"> · </span>
                          {s.notes}
                        </>
                      )}
                    </p>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-sm font-semibold font-mono tabular-nums text-[#047857]">
                      {formatPaiseToInr(s.amountPaise)}
                    </span>
                    {confirming ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleDeleteSettlement(s)}
                          disabled={deleting}
                          className="px-2.5 py-1 rounded-lg bg-[#B84438] text-white text-xs font-medium hover:bg-[#9E382D] transition-colors disabled:opacity-50"
                        >
                          Remove
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="text-xs text-slate-500 hover:text-slate-800"
                        >
                          Keep
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(s.id)}
                        aria-label={`Remove settlement from ${memberName(s.fromMemberId)} to ${memberName(s.toMemberId)}`}
                        className="p-2 rounded-lg text-slate-400 hover:text-[#B84438] hover:bg-[#FEF2F0] transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
