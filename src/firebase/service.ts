import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import { db } from './config';
import { handleFirestoreError, OperationType } from './errors';
import {
  Activity,
  ActivityType,
  Expense,
  ExpenseCategory,
  Group,
  GroupCategory,
  GroupInvite,
  GroupMember,
  Settlement,
  SettlementMethod,
  SplitEntry,
  SplitMode,
} from '../types/models';
import { generateId, generateInviteCode } from '../lib/format';
import {
  MAX_ACTIVITY_SUMMARY_LENGTH,
  MAX_AMOUNT_PAISE,
  MAX_DISPLAY_NAME_LENGTH,
  MAX_EXPENSE_NOTES_LENGTH,
  MAX_EXPENSE_TITLE_LENGTH,
  MAX_GROUP_DESCRIPTION_LENGTH,
  MAX_GROUP_MEMBERS,
  MAX_GROUP_NAME_LENGTH,
  MAX_SETTLEMENT_NOTES_LENGTH,
  MAX_USER_NAME_LENGTH,
  sanitizeText,
} from '../lib/validation';
import { formatPaiseToInr } from '../lib/paise';

function actorDisplayName(user: User): string {
  const raw = user.displayName?.trim() || user.email?.split('@')[0] || 'Member';
  return sanitizeText(raw, MAX_DISPLAY_NAME_LENGTH);
}

function buildActivityPayload(params: {
  groupId: string;
  type: ActivityType;
  actor: User;
  summary: string;
  amountPaise?: number;
  relatedId?: string;
}): Activity {
  const id = generateId('act');
  return {
    id,
    groupId: params.groupId,
    type: params.type,
    actorUid: params.actor.uid,
    actorName: actorDisplayName(params.actor),
    summary: sanitizeText(params.summary, MAX_ACTIVITY_SUMMARY_LENGTH),
    amountPaise: Math.max(0, Math.min(MAX_AMOUNT_PAISE, Math.trunc(params.amountPaise ?? 0))),
    relatedId: (params.relatedId ?? '').slice(0, 128),
    createdAt: serverTimestamp(),
  };
}

export async function upsertUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const displayName = sanitizeText(
    user.displayName?.trim() || user.email?.split('@')[0] || 'User',
    MAX_USER_NAME_LENGTH
  );
  const email = (user.email ?? '').trim().slice(0, 254);
  const photoURL = (user.photoURL ?? '').trim().slice(0, 512);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName,
        email,
        photoURL,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName,
        email,
        photoURL,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function createGroup(params: {
  name: string;
  description: string;
  category: GroupCategory;
  initialMemberNames: string[];
  user: User;
}): Promise<Group> {
  const groupId = generateId('grp');
  const inviteCode = generateInviteCode();
  const cleanName = sanitizeText(params.name, MAX_GROUP_NAME_LENGTH);
  const cleanDesc = sanitizeText(params.description, MAX_GROUP_DESCRIPTION_LENGTH);
  const ownerName = actorDisplayName(params.user);

  const uniqueNames = Array.from(
    new Set(
      params.initialMemberNames
        .map((n) => sanitizeText(n, MAX_DISPLAY_NAME_LENGTH))
        .filter((n) => n.length > 0 && n.toLowerCase() !== ownerName.toLowerCase())
    )
  ).slice(0, MAX_GROUP_MEMBERS - 1);

  const groupData: Group = {
    id: groupId,
    name: cleanName,
    description: cleanDesc,
    category: params.category,
    currency: 'INR',
    inviteCode,
    createdBy: params.user.uid,
    memberUids: [params.user.uid],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'groups', groupId), groupData);

    const ownerMember: GroupMember = {
      id: params.user.uid,
      groupId,
      displayName: ownerName,
      linkedUid: params.user.uid,
      role: 'owner',
      isVirtual: false,
      addedBy: params.user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    batch.set(doc(db, 'groups', groupId, 'members', params.user.uid), ownerMember);

    for (const memberName of uniqueNames) {
      const memberId = generateId('mem');
      const virtualMember: GroupMember = {
        id: memberId,
        groupId,
        displayName: memberName,
        linkedUid: '',
        role: 'member',
        isVirtual: true,
        addedBy: params.user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      batch.set(doc(db, 'groups', groupId, 'members', memberId), virtualMember);
    }

    const inviteData: GroupInvite = {
      inviteCode,
      groupId,
      groupName: cleanName,
      createdBy: params.user.uid,
      active: true,
      createdAt: serverTimestamp(),
    };
    batch.set(doc(db, 'groupInvites', inviteCode), inviteData);

    const activity = buildActivityPayload({
      groupId,
      type: 'group_created',
      actor: params.user,
      summary: `${ownerName} created "${cleanName}"${
        uniqueNames.length > 0 ? ` with ${uniqueNames.join(', ')}` : ''
      }.`,
      relatedId: groupId,
    });
    batch.set(doc(db, 'groups', groupId, 'activities', activity.id), activity);

    await batch.commit();
    return groupData;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `groups/${groupId}`);
  }
}

export async function updateGroupDetails(params: {
  group: Group;
  name: string;
  description: string;
  category: GroupCategory;
  actor: User;
}): Promise<void> {
  const cleanName = sanitizeText(params.name, MAX_GROUP_NAME_LENGTH);
  const cleanDesc = sanitizeText(params.description, MAX_GROUP_DESCRIPTION_LENGTH);
  const groupRef = doc(db, 'groups', params.group.id);

  try {
    const batch = writeBatch(db);
    batch.update(groupRef, {
      name: cleanName,
      description: cleanDesc,
      category: params.category,
      updatedAt: serverTimestamp(),
    });

    if (params.group.createdBy === params.actor.uid && params.group.inviteCode && cleanName !== params.group.name) {
      batch.update(doc(db, 'groupInvites', params.group.inviteCode), {
        groupName: cleanName,
      });
    }

    const activity = buildActivityPayload({
      groupId: params.group.id,
      type: 'group_updated',
      actor: params.actor,
      summary: `${actorDisplayName(params.actor)} updated group details for "${cleanName}".`,
      relatedId: params.group.id,
    });
    batch.set(doc(db, 'groups', params.group.id, 'activities', activity.id), activity);

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `groups/${params.group.id}`);
  }
}

export async function rotateGroupInviteCode(params: {
  group: Group;
  actor: User;
}): Promise<string> {
  const newCode = generateInviteCode();
  const groupId = params.group.id;

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'groups', groupId), {
      inviteCode: newCode,
      updatedAt: serverTimestamp(),
    });

    if (params.group.inviteCode) {
      batch.update(doc(db, 'groupInvites', params.group.inviteCode), {
        active: false,
      });
    }

    const invite: GroupInvite = {
      inviteCode: newCode,
      groupId,
      groupName: params.group.name,
      createdBy: params.actor.uid,
      active: true,
      createdAt: serverTimestamp(),
    };
    batch.set(doc(db, 'groupInvites', newCode), invite);

    await batch.commit();
    return newCode;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `groupInvites/${newCode}`);
  }
}

export async function lookupInviteByCode(inviteCode: string): Promise<GroupInvite | null> {
  const cleanCode = inviteCode.trim().toUpperCase();
  const path = `groupInvites/${cleanCode}`;
  try {
    const snap = await getDoc(doc(db, 'groupInvites', cleanCode));
    if (!snap.exists()) return null;
    const data = snap.data() as GroupInvite;
    return data.active ? data : null;
  } catch (error) {
    // Missing or inactive invite codes are denied by rules; return null cleanly
    const msg = error instanceof Error ? error.message.toLowerCase() : '';
    if (msg.includes('permission')) return null;
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function joinGroupByInvite(params: {
  inviteCode: string;
  user: User;
}): Promise<{ groupId: string; groupName: string }> {
  const cleanCode = params.inviteCode.trim().toUpperCase();
  const invite = await lookupInviteByCode(cleanCode);
  if (!invite) {
    throw new Error('This invite code is invalid or no longer active.');
  }

  const groupId = invite.groupId;
  const userName = actorDisplayName(params.user);

  // If already a member, return smoothly
  try {
    const existingGroupSnap = await getDoc(doc(db, 'groups', groupId));
    if (existingGroupSnap.exists()) {
      const g = existingGroupSnap.data() as Group;
      if (g.memberUids.includes(params.user.uid)) {
        return { groupId, groupName: g.name };
      }
    }
  } catch {
    // Expected permission denied before joining; proceed with atomic join batch
  }

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'groups', groupId), {
      memberUids: arrayUnion(params.user.uid),
      lastJoinCode: cleanCode,
      updatedAt: serverTimestamp(),
    });

    const member: GroupMember = {
      id: params.user.uid,
      groupId,
      displayName: userName,
      linkedUid: params.user.uid,
      role: 'member',
      isVirtual: false,
      addedBy: params.user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    batch.set(doc(db, 'groups', groupId, 'members', params.user.uid), member);

    const activity = buildActivityPayload({
      groupId,
      type: 'member_joined',
      actor: params.user,
      summary: `${userName} joined the group using an invite code.`,
      relatedId: params.user.uid,
    });
    batch.set(doc(db, 'groups', groupId, 'activities', activity.id), activity);

    await batch.commit();
    return { groupId, groupName: invite.groupName };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `groups/${groupId}`);
  }
}

export async function addVirtualMember(params: {
  groupId: string;
  displayName: string;
  actor: User;
}): Promise<GroupMember> {
  const memberId = generateId('mem');
  const cleanName = sanitizeText(params.displayName, MAX_DISPLAY_NAME_LENGTH);
  const memberData: GroupMember = {
    id: memberId,
    groupId: params.groupId,
    displayName: cleanName,
    linkedUid: '',
    role: 'member',
    isVirtual: true,
    addedBy: params.actor.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'groups', params.groupId, 'members', memberId), memberData);

    const activity = buildActivityPayload({
      groupId: params.groupId,
      type: 'member_added',
      actor: params.actor,
      summary: `${actorDisplayName(params.actor)} added ${cleanName} to the group.`,
      relatedId: memberId,
    });
    batch.set(doc(db, 'groups', params.groupId, 'activities', activity.id), activity);

    await batch.commit();
    return memberData;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `groups/${params.groupId}/members/${memberId}`);
  }
}

export async function updateMemberName(params: {
  groupId: string;
  memberId: string;
  displayName: string;
}): Promise<void> {
  const cleanName = sanitizeText(params.displayName, MAX_DISPLAY_NAME_LENGTH);
  const path = `groups/${params.groupId}/members/${params.memberId}`;
  try {
    await updateDoc(doc(db, 'groups', params.groupId, 'members', params.memberId), {
      displayName: cleanName,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeGroupMember(params: {
  group: Group;
  member: GroupMember;
  actor: User;
}): Promise<void> {
  const path = `groups/${params.group.id}/members/${params.member.id}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'groups', params.group.id, 'members', params.member.id));

    if (
      params.member.linkedUid &&
      params.member.linkedUid !== params.group.createdBy &&
      params.group.createdBy === params.actor.uid
    ) {
      batch.update(doc(db, 'groups', params.group.id), {
        memberUids: arrayRemove(params.member.linkedUid),
        updatedAt: serverTimestamp(),
      });
    }

    const activity = buildActivityPayload({
      groupId: params.group.id,
      type: 'member_removed',
      actor: params.actor,
      summary: `${actorDisplayName(params.actor)} removed ${params.member.displayName}.`,
      relatedId: params.member.id,
    });
    batch.set(doc(db, 'groups', params.group.id, 'activities', activity.id), activity);

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteGroup(groupId: string): Promise<void> {
  const path = `groups/${groupId}`;
  try {
    await deleteDoc(doc(db, 'groups', groupId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function addExpense(params: {
  groupId: string;
  title: string;
  amountPaise: number;
  category: ExpenseCategory;
  paidByMemberId: string;
  date: string;
  splitMode: SplitMode;
  splits: SplitEntry[];
  notes: string;
  actor: User;
}): Promise<Expense> {
  const expenseId = generateId('exp');
  const cleanTitle = sanitizeText(params.title, MAX_EXPENSE_TITLE_LENGTH);
  const cleanNotes = sanitizeText(params.notes, MAX_EXPENSE_NOTES_LENGTH);

  const expenseData: Expense = {
    id: expenseId,
    groupId: params.groupId,
    title: cleanTitle,
    amountPaise: Math.trunc(params.amountPaise),
    currency: 'INR',
    category: params.category,
    paidByMemberId: params.paidByMemberId,
    date: params.date,
    splitMode: params.splitMode,
    splits: params.splits.map((s) => ({
      memberId: s.memberId,
      amountPaise: Math.trunc(s.amountPaise),
      inputValue: s.inputValue,
    })),
    notes: cleanNotes,
    createdBy: params.actor.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'groups', params.groupId, 'expenses', expenseId), expenseData);

    const activity = buildActivityPayload({
      groupId: params.groupId,
      type: 'expense_added',
      actor: params.actor,
      summary: `${actorDisplayName(params.actor)} added "${cleanTitle}" (${formatPaiseToInr(params.amountPaise)}).`,
      amountPaise: params.amountPaise,
      relatedId: expenseId,
    });
    batch.set(doc(db, 'groups', params.groupId, 'activities', activity.id), activity);

    await batch.commit();
    return expenseData;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `groups/${params.groupId}/expenses/${expenseId}`);
  }
}

export async function updateExpense(params: {
  expense: Expense;
  title: string;
  amountPaise: number;
  category: ExpenseCategory;
  paidByMemberId: string;
  date: string;
  splitMode: SplitMode;
  splits: SplitEntry[];
  notes: string;
  actor: User;
}): Promise<void> {
  const { groupId, id: expenseId } = params.expense;
  const cleanTitle = sanitizeText(params.title, MAX_EXPENSE_TITLE_LENGTH);
  const cleanNotes = sanitizeText(params.notes, MAX_EXPENSE_NOTES_LENGTH);

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'groups', groupId, 'expenses', expenseId), {
      title: cleanTitle,
      amountPaise: Math.trunc(params.amountPaise),
      category: params.category,
      paidByMemberId: params.paidByMemberId,
      date: params.date,
      splitMode: params.splitMode,
      splits: params.splits.map((s) => ({
        memberId: s.memberId,
        amountPaise: Math.trunc(s.amountPaise),
        inputValue: s.inputValue,
      })),
      notes: cleanNotes,
      updatedAt: serverTimestamp(),
    });

    const activity = buildActivityPayload({
      groupId,
      type: 'expense_updated',
      actor: params.actor,
      summary: `${actorDisplayName(params.actor)} updated "${cleanTitle}" to ${formatPaiseToInr(params.amountPaise)}.`,
      amountPaise: params.amountPaise,
      relatedId: expenseId,
    });
    batch.set(doc(db, 'groups', groupId, 'activities', activity.id), activity);

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `groups/${groupId}/expenses/${expenseId}`);
  }
}

export async function deleteExpense(params: {
  expense: Expense;
  actor: User;
}): Promise<void> {
  const { groupId, id: expenseId, title, amountPaise } = params.expense;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'groups', groupId, 'expenses', expenseId));

    const activity = buildActivityPayload({
      groupId,
      type: 'expense_deleted',
      actor: params.actor,
      summary: `${actorDisplayName(params.actor)} deleted "${title}" (${formatPaiseToInr(amountPaise)}).`,
      amountPaise,
      relatedId: expenseId,
    });
    batch.set(doc(db, 'groups', groupId, 'activities', activity.id), activity);

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `groups/${groupId}/expenses/${expenseId}`);
  }
}

export async function addSettlement(params: {
  groupId: string;
  fromMemberId: string;
  toMemberId: string;
  fromName: string;
  toName: string;
  amountPaise: number;
  date: string;
  method: SettlementMethod;
  notes: string;
  actor: User;
}): Promise<Settlement> {
  const settlementId = generateId('stl');
  const cleanNotes = sanitizeText(params.notes, MAX_SETTLEMENT_NOTES_LENGTH);

  const settlementData: Settlement = {
    id: settlementId,
    groupId: params.groupId,
    fromMemberId: params.fromMemberId,
    toMemberId: params.toMemberId,
    amountPaise: Math.trunc(params.amountPaise),
    currency: 'INR',
    date: params.date,
    method: params.method,
    notes: cleanNotes,
    createdBy: params.actor.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'groups', params.groupId, 'settlements', settlementId), settlementData);

    const activity = buildActivityPayload({
      groupId: params.groupId,
      type: 'settlement_added',
      actor: params.actor,
      summary: `${params.fromName} paid ${params.toName} ${formatPaiseToInr(params.amountPaise)}.`,
      amountPaise: params.amountPaise,
      relatedId: settlementId,
    });
    batch.set(doc(db, 'groups', params.groupId, 'activities', activity.id), activity);

    await batch.commit();
    return settlementData;
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `groups/${params.groupId}/settlements/${settlementId}`
    );
  }
}

export async function deleteSettlement(params: {
  settlement: Settlement;
  fromName: string;
  toName: string;
  actor: User;
}): Promise<void> {
  const { groupId, id: settlementId, amountPaise } = params.settlement;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'groups', groupId, 'settlements', settlementId));

    const activity = buildActivityPayload({
      groupId,
      type: 'settlement_deleted',
      actor: params.actor,
      summary: `${actorDisplayName(params.actor)} removed settlement (${params.fromName} to ${params.toName}, ${formatPaiseToInr(amountPaise)}).`,
      amountPaise,
      relatedId: settlementId,
    });
    batch.set(doc(db, 'groups', groupId, 'activities', activity.id), activity);

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `groups/${groupId}/settlements/${settlementId}`);
  }
}
