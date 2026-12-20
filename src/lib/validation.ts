// Constants synchronized verbatim with firebase-blueprint.json and firestore.rules
export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
export const DATE_PATTERN = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;

export const MAX_ID_LENGTH = 128;
export const MAX_DISPLAY_NAME_LENGTH = 60;
export const MAX_USER_NAME_LENGTH = 80;
export const MAX_GROUP_NAME_LENGTH = 60;
export const MAX_GROUP_DESCRIPTION_LENGTH = 240;
export const MAX_INVITE_CODE_LENGTH = 32;
export const MIN_INVITE_CODE_LENGTH = 8;
export const MAX_GROUP_MEMBERS = 30;
export const MAX_EXPENSE_TITLE_LENGTH = 100;
export const MAX_EXPENSE_NOTES_LENGTH = 500;
export const MAX_SETTLEMENT_NOTES_LENGTH = 300;
export const MAX_ACTIVITY_SUMMARY_LENGTH = 240;
export const MAX_AMOUNT_PAISE = 1_000_000_000; // ₹1,00,00,000.00 (1 crore)

export function isValidId(value: string): boolean {
  return (
    typeof value === 'string' &&
    value.length >= 1 &&
    value.length <= MAX_ID_LENGTH &&
    ID_PATTERN.test(value)
  );
}

export function isValidDateString(value: string): boolean {
  if (typeof value !== 'string' || !DATE_PATTERN.test(value)) {
    return false;
  }
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function sanitizeText(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

export function validateGroupName(name: string): string | null {
  const trimmed = name.trim();
  if (!trimmed) return 'Enter a group name.';
  if (trimmed.length > MAX_GROUP_NAME_LENGTH) {
    return `Group name must be ${MAX_GROUP_NAME_LENGTH} characters or fewer.`;
  }
  return null;
}

export function validateMemberName(name: string): string | null {
  const trimmed = name.trim();
  if (!trimmed) return 'Enter a flatmate name.';
  if (trimmed.length > MAX_DISPLAY_NAME_LENGTH) {
    return `Name must be ${MAX_DISPLAY_NAME_LENGTH} characters or fewer.`;
  }
  return null;
}

export function validateExpenseTitle(title: string): string | null {
  const trimmed = title.trim();
  if (!trimmed) return 'Enter a description for this expense.';
  if (trimmed.length > MAX_EXPENSE_TITLE_LENGTH) {
    return `Description must be ${MAX_EXPENSE_TITLE_LENGTH} characters or fewer.`;
  }
  return null;
}

export function validateInviteCode(code: string): string | null {
  const trimmed = code.trim();
  if (
    trimmed.length < MIN_INVITE_CODE_LENGTH ||
    trimmed.length > MAX_INVITE_CODE_LENGTH ||
    !ID_PATTERN.test(trimmed)
  ) {
    return 'Enter a valid invite code (letters, numbers, hyphens, or underscores).';
  }
  return null;
}
