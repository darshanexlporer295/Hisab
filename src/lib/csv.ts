import { Expense, Group, GroupMember, Settlement } from '../types/models';
import { paiseToInputString } from './paise';

/**
 * Escapes a value for RFC-4180 CSV and neutralizes spreadsheet formula injection.
 */
export function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  let str = value === null || value === undefined ? '' : String(value);

  // Neutralize formula injection characters in text fields (keep plain negative numbers safe)
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }

  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export interface GroupCsvParams {
  group: Group;
  members: GroupMember[];
  expenses: Expense[];
  settlements: Settlement[];
}

export function buildGroupLedgerCsv({
  group,
  members,
  expenses,
  settlements,
}: GroupCsvParams): string {
  const memberName = (id: string) =>
    members.find((m) => m.id === id)?.displayName ?? 'Former member';

  const headers = [
    'Type',
    'Date',
    'Group',
    'Description',
    'Category_or_Method',
    'Paid_By',
    'Paid_To',
    'Amount_INR',
    'Amount_Paise',
    'Split_Mode',
    'Split_Breakdown',
    'Notes',
  ];

  const rows: string[][] = [headers];

  type CombinedRow =
    | { kind: 'expense'; date: string; data: Expense }
    | { kind: 'settlement'; date: string; data: Settlement };

  const combined: CombinedRow[] = [
    ...expenses.map((data) => ({ kind: 'expense' as const, date: data.date, data })),
    ...settlements.map((data) => ({ kind: 'settlement' as const, date: data.date, data })),
  ].sort((a, b) => b.date.localeCompare(a.date));

  for (const item of combined) {
    if (item.kind === 'expense') {
      const e = item.data;
      const breakdown = e.splits
        .map((s) => `${memberName(s.memberId)}: ${paiseToInputString(s.amountPaise)}`)
        .join('; ');
      rows.push([
        'Expense',
        e.date,
        group.name,
        e.title,
        e.category,
        memberName(e.paidByMemberId),
        '',
        paiseToInputString(e.amountPaise),
        String(e.amountPaise),
        e.splitMode,
        breakdown,
        e.notes,
      ]);
    } else {
      const s = item.data;
      rows.push([
        'Settlement',
        s.date,
        group.name,
        `Settlement (${memberName(s.fromMemberId)} to ${memberName(s.toMemberId)})`,
        s.method,
        memberName(s.fromMemberId),
        memberName(s.toMemberId),
        paiseToInputString(s.amountPaise),
        String(s.amountPaise),
        '',
        '',
        s.notes,
      ]);
    }
  }

  return rows.map((row) => row.map(escapeCsvCell).join(',')).join('\n');
}

export function triggerCsvDownload(filename: string, csvContent: string): void {
  const blob = new Blob([`\uFEFF${csvContent}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
