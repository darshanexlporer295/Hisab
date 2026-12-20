import { SplitEntry, SplitMode } from '../types/models';
import { formatPaiseToInr, parseInrToPaise, parsePercentToBps, parseSharesToMilli } from './paise';
import { MAX_AMOUNT_PAISE, MAX_GROUP_MEMBERS } from './validation';

export interface SplitComputationInput {
  totalPaise: number;
  mode: SplitMode;
  participantIds: string[];
  /** Raw string inputs keyed by memberId for exact (₹), percentage (%), or shares modes */
  rawInputs: Record<string, string>;
}

export interface SplitComputationResult {
  ok: boolean;
  splits: SplitEntry[];
  /** Remainder paise that were distributed deterministically (+1 paisa each) */
  remainderPaise: number;
  /** Signed difference for exact (target - sum in paise) or percentage (10000 - sum in bps) */
  difference: number;
  /** Human-readable error when invalid */
  error: string | null;
  /** Summary label for live preview (e.g. "Assigned ₹1,000.00 of ₹1,000.00") */
  summary: string;
}

/**
 * Deterministic largest-remainder (Hamilton) allocation using integer arithmetic (BigInt)
 * so floating-point precision can never alter paise assignments or total sums.
 * Ties break deterministically by memberId ascending (lexicographic UTF-16 code unit order).
 */
function allocateByWeights(
  totalPaise: number,
  weighted: Array<{ memberId: string; weight: number }>
): { splits: SplitEntry[]; remainderPaise: number } {
  const totalWeight = weighted.reduce((acc, w) => acc + BigInt(w.weight), 0n);
  if (totalWeight <= 0n) {
    throw new Error('Total weight must be greater than zero.');
  }

  const totalBig = BigInt(totalPaise);
  const provisional = weighted.map((item) => {
    const numerator = totalBig * BigInt(item.weight);
    const floorShare = Number(numerator / totalWeight);
    const remainder = numerator % totalWeight;
    return {
      memberId: item.memberId,
      weight: item.weight,
      floorShare,
      remainder,
    };
  });

  const allocatedSum = provisional.reduce((acc, p) => acc + p.floorShare, 0);
  const leftoverPaise = totalPaise - allocatedSum;

  const ranked = [...provisional].sort((a, b) => {
    if (b.remainder !== a.remainder) {
      return b.remainder > a.remainder ? 1 : -1;
    }
    if (a.memberId < b.memberId) return -1;
    if (a.memberId > b.memberId) return 1;
    return 0;
  });

  const bonusSet = new Set<string>();
  for (let i = 0; i < leftoverPaise; i++) {
    bonusSet.add(ranked[i].memberId);
  }

  const splits: SplitEntry[] = provisional
    .map((p) => ({
      memberId: p.memberId,
      amountPaise: p.floorShare + (bonusSet.has(p.memberId) ? 1 : 0),
      inputValue: p.weight,
    }))
    .sort((a, b) => (a.memberId < b.memberId ? -1 : a.memberId > b.memberId ? 1 : 0));

  return { splits, remainderPaise: leftoverPaise };
}

export function computeSplits(input: SplitComputationInput): SplitComputationResult {
  const { totalPaise, mode, participantIds, rawInputs } = input;
  const uniqueIds = Array.from(new Set(participantIds)).sort((a, b) =>
    a < b ? -1 : a > b ? 1 : 0
  );

  if (!Number.isInteger(totalPaise) || totalPaise <= 0) {
    return {
      ok: false,
      splits: [],
      remainderPaise: 0,
      difference: 0,
      error: 'Enter an expense amount greater than ₹0.00.',
      summary: 'Enter an amount to preview splits.',
    };
  }

  if (totalPaise > MAX_AMOUNT_PAISE) {
    return {
      ok: false,
      splits: [],
      remainderPaise: 0,
      difference: 0,
      error: `Amount cannot exceed ${formatPaiseToInr(MAX_AMOUNT_PAISE)}.`,
      summary: 'Amount exceeds limit.',
    };
  }

  if (uniqueIds.length === 0) {
    return {
      ok: false,
      splits: [],
      remainderPaise: 0,
      difference: 0,
      error: 'Select at least one member to split this expense.',
      summary: 'No members selected.',
    };
  }

  if (uniqueIds.length > MAX_GROUP_MEMBERS) {
    return {
      ok: false,
      splits: [],
      remainderPaise: 0,
      difference: 0,
      error: `Expenses can be split among at most ${MAX_GROUP_MEMBERS} members.`,
      summary: 'Too many members selected.',
    };
  }

  if (mode === 'equal') {
    const count = uniqueIds.length;
    const base = Math.floor(totalPaise / count);
    const remainder = totalPaise % count;
    const splits: SplitEntry[] = uniqueIds.map((memberId, index) => ({
      memberId,
      amountPaise: base + (index < remainder ? 1 : 0),
      inputValue: 1,
    }));
    const note =
      remainder > 0
        ? `Split equally (${remainder} leftover paisa distributed deterministically).`
        : `Split equally across ${count} ${count === 1 ? 'person' : 'people'}.`;
    return {
      ok: true,
      splits,
      remainderPaise: remainder,
      difference: 0,
      error: null,
      summary: note,
    };
  }

  if (mode === 'exact') {
    const splits: SplitEntry[] = [];
    let sum = 0;

    for (const memberId of uniqueIds) {
      const raw = (rawInputs[memberId] ?? '').trim();
      if (raw === '') {
        splits.push({ memberId, amountPaise: 0, inputValue: 0 });
        continue;
      }
      const parsed = parseInrToPaise(raw);
      if (parsed === null) {
        return {
          ok: false,
          splits: [],
          remainderPaise: 0,
          difference: 0,
          error: 'Enter valid rupee amounts (up to 2 decimal places).',
          summary: 'Invalid amount entered.',
        };
      }
      sum += parsed;
      splits.push({ memberId, amountPaise: parsed, inputValue: parsed });
    }

    const diff = totalPaise - sum;
    if (diff !== 0) {
      const label =
        diff > 0
          ? `${formatPaiseToInr(diff)} left to assign`
          : `${formatPaiseToInr(Math.abs(diff))} over the total`;
      return {
        ok: false,
        splits,
        remainderPaise: 0,
        difference: diff,
        error: `Exact amounts must add up to ${formatPaiseToInr(totalPaise)} (${label}).`,
        summary: `Assigned ${formatPaiseToInr(sum)} of ${formatPaiseToInr(totalPaise)} · ${label}`,
      };
    }

    return {
      ok: true,
      splits,
      remainderPaise: 0,
      difference: 0,
      error: null,
      summary: `Assigned ${formatPaiseToInr(sum)} of ${formatPaiseToInr(totalPaise)}.`,
    };
  }

  if (mode === 'percentage') {
    const weighted: Array<{ memberId: string; weight: number }> = [];
    let sumBps = 0;

    for (const memberId of uniqueIds) {
      const raw = (rawInputs[memberId] ?? '').trim();
      if (raw === '') {
        weighted.push({ memberId, weight: 0 });
        continue;
      }
      const bps = parsePercentToBps(raw);
      if (bps === null) {
        return {
          ok: false,
          splits: [],
          remainderPaise: 0,
          difference: 0,
          error: 'Enter valid percentages between 0 and 100 (up to 2 decimal places).',
          summary: 'Invalid percentage entered.',
        };
      }
      sumBps += bps;
      weighted.push({ memberId, weight: bps });
    }

    const diffBps = 10000 - sumBps;
    const sumPercentStr = `${(sumBps / 100).toFixed(2).replace(/\.00$/, '')}%`;

    if (diffBps !== 0) {
      const diffLabel = `${(Math.abs(diffBps) / 100).toFixed(2).replace(/\.00$/, '')}%`;
      const direction = diffBps > 0 ? `${diffLabel} remaining` : `${diffLabel} over`;
      return {
        ok: false,
        splits: [],
        remainderPaise: 0,
        difference: diffBps,
        error: `Percentages must add up to 100% (${direction}).`,
        summary: `Assigned ${sumPercentStr} of 100% · ${direction}`,
      };
    }

    const { splits, remainderPaise } = allocateByWeights(totalPaise, weighted);
    return {
      ok: true,
      splits,
      remainderPaise,
      difference: 0,
      error: null,
      summary:
        remainderPaise > 0
          ? `100% allocated (${remainderPaise} leftover paisa distributed deterministically).`
          : '100% allocated across selected members.',
    };
  }

  // mode === 'shares'
  const weighted: Array<{ memberId: string; weight: number }> = [];
  let sumMilli = 0;

  for (const memberId of uniqueIds) {
    const raw = (rawInputs[memberId] ?? '').trim();
    if (raw === '') {
      weighted.push({ memberId, weight: 0 });
      continue;
    }
    const milli = parseSharesToMilli(raw);
    if (milli === null) {
      return {
        ok: false,
        splits: [],
        remainderPaise: 0,
        difference: 0,
        error: 'Enter valid share weights (non-negative, up to 3 decimal places).',
        summary: 'Invalid shares entered.',
      };
    }
    sumMilli += milli;
    weighted.push({ memberId, weight: milli });
  }

  if (sumMilli <= 0) {
    return {
      ok: false,
      splits: [],
      remainderPaise: 0,
      difference: 0,
      error: 'Enter at least one share weight greater than 0.',
      summary: 'Total shares must be greater than 0.',
    };
  }

  const { splits, remainderPaise } = allocateByWeights(totalPaise, weighted);
  const totalSharesStr = (sumMilli / 1000).toFixed(3).replace(/\.?0+$/, '');
  return {
    ok: true,
    splits,
    remainderPaise,
    difference: 0,
    error: null,
    summary:
      remainderPaise > 0
        ? `Split across ${totalSharesStr} total shares (${remainderPaise} leftover paisa distributed deterministically).`
        : `Split across ${totalSharesStr} total shares.`,
  };
}
