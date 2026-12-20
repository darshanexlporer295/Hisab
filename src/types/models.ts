export type GroupCategory = 'flat' | 'trip' | 'groceries' | 'dining' | 'household' | 'other';

export type ExpenseCategory =
  | 'rent'
  | 'groceries'
  | 'utilities'
  | 'food'
  | 'travel'
  | 'household'
  | 'entertainment'
  | 'other';

export type SplitMode = 'equal' | 'exact' | 'percentage' | 'shares';

export type SettlementMethod = 'upi' | 'cash' | 'bank_transfer' | 'card' | 'other';

export type ActivityType =
  | 'group_created'
  | 'group_updated'
  | 'member_added'
  | 'member_joined'
  | 'member_removed'
  | 'expense_added'
  | 'expense_updated'
  | 'expense_deleted'
  | 'settlement_added'
  | 'settlement_deleted';

export interface SplitEntry {
  memberId: string;
  /** Exact allocated share in integer paise */
  amountPaise: number;
  /**
   * Original user input value preserved for editing:
   * - equal: 1
   * - exact: amountPaise (integer paise)
   * - percentage: basis points (100.00% = 10000)
   * - shares: milli-shares (1 share = 1000)
   */
  inputValue: number;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Group {
  id: string;
  name: string;
  description: string;
  category: GroupCategory;
  currency: 'INR';
  inviteCode: string;
  createdBy: string;
  memberUids: string[];
  lastJoinCode?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GroupMember {
  id: string;
  groupId: string;
  displayName: string;
  /** Firebase UID when linked to a Google account, empty string for managed flatmates */
  linkedUid: string;
  role: 'owner' | 'member';
  isVirtual: boolean;
  addedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Expense {
  id: string;
  groupId: string;
  title: string;
  amountPaise: number;
  currency: 'INR';
  category: ExpenseCategory;
  paidByMemberId: string;
  date: string; // YYYY-MM-DD
  splitMode: SplitMode;
  splits: SplitEntry[];
  notes: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Settlement {
  id: string;
  groupId: string;
  fromMemberId: string;
  toMemberId: string;
  amountPaise: number;
  currency: 'INR';
  date: string; // YYYY-MM-DD
  method: SettlementMethod;
  notes: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Activity {
  id: string;
  groupId: string;
  type: ActivityType;
  actorUid: string;
  actorName: string;
  summary: string;
  amountPaise: number;
  relatedId: string;
  createdAt?: unknown;
}

export interface GroupInvite {
  inviteCode: string;
  groupId: string;
  groupName: string;
  createdBy: string;
  active: boolean;
  createdAt?: unknown;
}

export interface MemberBalance {
  memberId: string;
  displayName: string;
  linkedUid: string;
  isVirtual: boolean;
  paidPaise: number;
  sharePaise: number;
  settledPaidPaise: number;
  settledReceivedPaise: number;
  /** Positive = member is owed money; Negative = member owes money */
  netPaise: number;
}

export interface DebtTransfer {
  fromMemberId: string;
  fromName: string;
  toMemberId: string;
  toName: string;
  amountPaise: number;
}
