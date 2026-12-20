import { ExpenseCategory, GroupCategory, SettlementMethod, SplitMode } from '../types/models';

export const GROUP_CATEGORIES: Array<{ value: GroupCategory; label: string }> = [
  { value: 'flat', label: 'Flat' },
  { value: 'trip', label: 'Trip' },
  { value: 'groceries', label: 'Groceries' },
  { value: 'dining', label: 'Dining' },
  { value: 'household', label: 'Household' },
  { value: 'other', label: 'Other' },
];

export const EXPENSE_CATEGORIES: Array<{ value: ExpenseCategory; label: string }> = [
  { value: 'rent', label: 'Rent' },
  { value: 'groceries', label: 'Groceries' },
  { value: 'utilities', label: 'Utilities' },
  { value: 'food', label: 'Food & Dining' },
  { value: 'travel', label: 'Travel' },
  { value: 'household', label: 'Household' },
  { value: 'entertainment', label: 'Entertainment' },
  { value: 'other', label: 'Other' },
];

export const SPLIT_MODES: Array<{ value: SplitMode; label: string; hint: string }> = [
  { value: 'equal', label: 'Equal', hint: 'Split evenly among selected members' },
  { value: 'exact', label: 'Exact (₹)', hint: 'Specify exact rupee amounts' },
  { value: 'percentage', label: 'Percent (%)', hint: 'Must add up to 100%' },
  { value: 'shares', label: 'Shares', hint: 'Split proportionally by weight' },
];

export const SETTLEMENT_METHODS: Array<{ value: SettlementMethod; label: string }> = [
  { value: 'upi', label: 'UPI' },
  { value: 'bank_transfer', label: 'Bank transfer' },
  { value: 'cash', label: 'Cash' },
  { value: 'card', label: 'Card' },
  { value: 'other', label: 'Other' },
];

export function getExpenseCategoryLabel(cat: ExpenseCategory): string {
  return EXPENSE_CATEGORIES.find((c) => c.value === cat)?.label ?? 'Other';
}

export function getGroupCategoryLabel(cat: GroupCategory): string {
  return GROUP_CATEGORIES.find((c) => c.value === cat)?.label ?? 'Other';
}

export function getSettlementMethodLabel(method: SettlementMethod): string {
  return SETTLEMENT_METHODS.find((m) => m.value === method)?.label ?? 'Other';
}

export function getSplitModeLabel(mode: SplitMode): string {
  switch (mode) {
    case 'equal':
      return 'Equal split';
    case 'exact':
      return 'Exact amounts';
    case 'percentage':
      return 'Percentage split';
    case 'shares':
      return 'By shares';
  }
}

export function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatShortDate(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatTimestamp(value: unknown): string {
  if (!value) return 'Just now';
  let date: Date | null = null;
  if (typeof value === 'object' && value !== null && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
    date = (value as { toDate: () => Date }).toDate();
  } else if (value instanceof Date) {
    date = value;
  } else if (typeof value === 'string' || typeof value === 'number') {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) date = parsed;
  }
  if (!date) return 'Just now';

  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: date.getFullYear() === new Date().getFullYear() ? undefined : 'numeric',
  });
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function generateId(prefix = 'id'): string {
  const bytes = new Uint8Array(9);
  crypto.getRandomValues(bytes);
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return `${prefix}_${out}`;
}

export function generateInviteCode(): string {
  const bytes = new Uint8Array(10);
  crypto.getRandomValues(bytes);
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return `${out.slice(0, 5)}-${out.slice(5)}`;
}

export function slugifyFilename(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'hisab-group'
  );
}
