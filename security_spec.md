# Security Specification — Hisab Shared Expense Ledger

## 1. Data Invariants
1. **Identity & Auth**: Every read and write requires an authenticated Firebase user (`request.auth != null`). Write operations require a verified email (`request.auth.token.email_verified == true`).
2. **PII Isolation**: Only `/users/{userId}` stores `email`. Access is strictly owner-only (`request.auth.uid == userId`). Shared group documents, members, expenses, settlements, activities, and invites store zero emails, phones, or addresses.
3. **Master Gate**: Subcollections under `/groups/{groupId}` (`members`, `expenses`, `settlements`, `activities`) derive access from `/groups/{groupId}.memberUids`. Any user not in `memberUids` has zero access to any sub-resource.
4. **Integer Paise Precision**: All `amountPaise` values on expenses and settlements must be strictly positive integers (`1 <= amountPaise <= 1000000000`), and `currency` must equal `'INR'`.
5. **No Self-Settlements**: Settlements require `fromMemberId != toMemberId`.
6. **Immutability**: `id`, `groupId`, `createdBy`, and `createdAt` cannot be modified after creation. Activities are strictly append-only (no updates or deletes).
7. **Temporal Integrity**: `createdAt` and `updatedAt` must equal `request.time`.
8. **Secure Lists**: `allow list` on `/groups` enforces `request.auth.uid in resource.data.memberUids`. `/groupInvites` and `/users` forbid `list` entirely.

## 2. The "Dirty Dozen" Attack Payloads (All Must Fail with `PERMISSION_DENIED`)
1. **PII Snooping (`GET /users/victimUid`)**: Authenticated non-owner attempts to read another user's private profile containing `email`.
2. **Group List Scraping (`LIST /groups`)**: Unfiltered query attempting to list groups without `where('memberUids', 'array-contains', uid)`.
3. **Shadow Field Injection (`CREATE /groups/g1`)**: Adds unexpected ghost field `isAdmin: true` to a group document.
4. **ID Poisoning (`CREATE /groups/<1500-char-id>`)**: Supplies an oversized or invalid-character document ID.
5. **Forged Creator (`CREATE /groups/g1/expenses/e1`)**: Sets `createdBy` to another user's UID.
6. **Unverified Email Write (`CREATE /groups/g1`)**: Writes with `email_verified: false`.
7. **Float or Negative Amount (`CREATE /groups/g1/expenses/e1`)**: Submits `amountPaise: -500` or `amountPaise: 12.5`.
8. **Self-Settlement (`CREATE /groups/g1/settlements/s1`)**: Submits `fromMemberId: "m1", toMemberId: "m1"`.
9. **Oversized Split Array (`CREATE /groups/g1/expenses/e1`)**: Submits `splits` with > 30 items or empty `splits: []`.
10. **Activity Tampering (`UPDATE /groups/g1/activities/a1`)**: Attempts to alter an append-only audit log entry.
11. **Invite Enumeration (`LIST /groupInvites`)**: Attempts to list all invite codes to discover private groups.
12. **Timestamp Spoofing (`CREATE /groups/g1/expenses/e1`)**: Supplies a fake past `createdAt` timestamp instead of `request.time`.
