import {
  DebtTransfer,
  Expense,
  GroupMember,
  MemberBalance,
  Settlement,
} from '../types/models';

/**
 * Calculates each member's exact integer-paise net balance across expenses and settlements.
 * Convention:
 *   netPaise > 0 => member is owed money
 *   netPaise < 0 => member owes money
 * Invariant: sum(netPaise) === 0 when every expense's splits sum to its amountPaise.
 */
export function computeMemberBalances(
  members: GroupMember[],
  expenses: Expense[],
  settlements: Settlement[]
): MemberBalance[] {
  const byId = new Map<string, MemberBalance>();

  for (const m of members) {
    byId.set(m.id, {
      memberId: m.id,
      displayName: m.displayName,
      linkedUid: m.linkedUid,
      isVirtual: m.isVirtual,
      paidPaise: 0,
      sharePaise: 0,
      settledPaidPaise: 0,
      settledReceivedPaise: 0,
      netPaise: 0,
    });
  }

  const ensureEntry = (memberId: string): MemberBalance => {
    let entry = byId.get(memberId);
    if (!entry) {
      entry = {
        memberId,
        displayName: 'Former member',
        linkedUid: '',
        isVirtual: true,
        paidPaise: 0,
        sharePaise: 0,
        settledPaidPaise: 0,
        settledReceivedPaise: 0,
        netPaise: 0,
      };
      byId.set(memberId, entry);
    }
    return entry;
  };

  for (const expense of expenses) {
    const payer = ensureEntry(expense.paidByMemberId);
    payer.paidPaise += expense.amountPaise;

    for (const split of expense.splits) {
      const participant = ensureEntry(split.memberId);
      participant.sharePaise += split.amountPaise;
    }
  }

  for (const settlement of settlements) {
    const sender = ensureEntry(settlement.fromMemberId);
    const receiver = ensureEntry(settlement.toMemberId);
    sender.settledPaidPaise += settlement.amountPaise;
    receiver.settledReceivedPaise += settlement.amountPaise;
  }

  const balances = Array.from(byId.values()).map((entry) => ({
    ...entry,
    netPaise:
      entry.paidPaise - entry.sharePaise + entry.settledPaidPaise - entry.settledReceivedPaise,
  }));

  balances.sort((a, b) => {
    if (b.netPaise !== a.netPaise) return b.netPaise - a.netPaise;
    return a.displayName.localeCompare(b.displayName);
  });

  return balances;
}

/**
 * Computes simplified minimum-transfer repayment suggestions using a deterministic
 * greedy largest-creditor / largest-debtor matching algorithm in integer paise.
 * Guarantees:
 *   - No self-transfers
 *   - Every transfer amountPaise > 0
 *   - Applying all transfers brings every balance to 0 paise (when total net === 0)
 */
export function simplifyDebts(balances: MemberBalance[]): DebtTransfer[] {
  interface WorkingNode {
    memberId: string;
    displayName: string;
    remaining: number;
  }

  const creditors: WorkingNode[] = balances
    .filter((b) => b.netPaise > 0)
    .map((b) => ({
      memberId: b.memberId,
      displayName: b.displayName,
      remaining: b.netPaise,
    }));

  const debtors: WorkingNode[] = balances
    .filter((b) => b.netPaise < 0)
    .map((b) => ({
      memberId: b.memberId,
      displayName: b.displayName,
      remaining: -b.netPaise,
    }));

  const sortDesc = (a: WorkingNode, b: WorkingNode) => {
    if (b.remaining !== a.remaining) return b.remaining - a.remaining;
    if (a.memberId < b.memberId) return -1;
    if (a.memberId > b.memberId) return 1;
    return 0;
  };

  const transfers: DebtTransfer[] = [];

  while (creditors.length > 0 && debtors.length > 0) {
    creditors.sort(sortDesc);
    debtors.sort(sortDesc);

    const creditor = creditors[0];
    const debtor = debtors[0];

    const settledAmount = Math.min(creditor.remaining, debtor.remaining);
    if (settledAmount <= 0) break;

    if (debtor.memberId !== creditor.memberId) {
      transfers.push({
        fromMemberId: debtor.memberId,
        fromName: debtor.displayName,
        toMemberId: creditor.memberId,
        toName: creditor.displayName,
        amountPaise: settledAmount,
      });
    }

    creditor.remaining -= settledAmount;
    debtor.remaining -= settledAmount;

    if (creditor.remaining === 0) creditors.shift();
    if (debtor.remaining === 0) debtors.shift();
  }

  return transfers;
}

export function findMemberIdForUid(members: GroupMember[], uid: string): string | null {
  const byLinked = members.find((m) => m.linkedUid === uid);
  if (byLinked) return byLinked.id;
  const byId = members.find((m) => m.id === uid);
  return byId ? byId.id : null;
}

export interface GroupFinancialSummary {
  totalSpentPaise: number;
  expenseCount: number;
  settlementCount: number;
  balances: MemberBalance[];
  transfers: DebtTransfer[];
  currentUserMemberId: string | null;
  currentUserNetPaise: number;
  currentUserPaidPaise: number;
  currentUserSharePaise: number;
  totalOwedToUserPaise: number;
  totalUserOwesPaise: number;
}

export function computeGroupSummary(
  members: GroupMember[],
  expenses: Expense[],
  settlements: Settlement[],
  currentUid: string
): GroupFinancialSummary {
  const balances = computeMemberBalances(members, expenses, settlements);
  const transfers = simplifyDebts(balances);
  const totalSpentPaise = expenses.reduce((sum, e) => sum + e.amountPaise, 0);
  const currentUserMemberId = findMemberIdForUid(members, currentUid);
  const userBalance = currentUserMemberId
    ? balances.find((b) => b.memberId === currentUserMemberId)
    : undefined;

  const totalOwedToUserPaise = currentUserMemberId
    ? transfers
        .filter((t) => t.toMemberId === currentUserMemberId)
        .reduce((sum, t) => sum + t.amountPaise, 0)
    : 0;
  const totalUserOwesPaise = currentUserMemberId
    ? transfers
        .filter((t) => t.fromMemberId === currentUserMemberId)
        .reduce((sum, t) => sum + t.amountPaise, 0)
    : 0;

  return {
    totalSpentPaise,
    expenseCount: expenses.length,
    settlementCount: settlements.length,
    balances,
    transfers,
    currentUserMemberId,
    currentUserNetPaise: userBalance?.netPaise ?? 0,
    currentUserPaidPaise: userBalance?.paidPaise ?? 0,
    currentUserSharePaise: userBalance?.sharePaise ?? 0,
    totalOwedToUserPaise,
    totalUserOwesPaise,
  };
}
