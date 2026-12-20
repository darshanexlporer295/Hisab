import { useEffect, useState } from 'react';
import {
  collection,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { getFriendlyErrorMessage, handleFirestoreError, OperationType } from '../firebase/errors';
import { computeGroupSummary } from '../lib/balances';
import { Activity, Expense, Group, GroupMember, Settlement } from '../types/models';

export interface UserGroupsState {
  groups: Group[];
  confirmedGroupIds: string[];
  loading: boolean;
  error: string | null;
}

export function useUserGroups(uid: string | undefined, authReady: boolean): UserGroupsState {
  const [groups, setGroups] = useState<Group[]>([]);
  const [confirmedGroupIds, setConfirmedGroupIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!authReady) return;
    if (!uid) {
      setGroups([]);
      setConfirmedGroupIds([]);
      setLoading(false);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);
    const path = 'groups';
    const q = query(
      collection(db, path),
      where('memberUids', 'array-contains', uid),
      limit(50)
    );

    const unsubscribe = onSnapshot(
      q,
      { includeMetadataChanges: true },
      (snapshot) => {
        const list: Group[] = snapshot.docs.map((d) => ({
          ...(d.data() as Group),
          id: d.id,
        }));
        list.sort((a, b) => a.name.localeCompare(b.name));
        const confirmed = snapshot.docs
          .filter((d) => !d.metadata.hasPendingWrites)
          .map((d) => d.id)
          .sort();
        setGroups(list);
        setConfirmedGroupIds((prev) =>
          prev.length === confirmed.length && prev.every((id, i) => id === confirmed[i])
            ? prev
            : confirmed
        );
        setLoading(false);
      },
      (err) => {
        setError(getFriendlyErrorMessage(err));
        setLoading(false);
        try {
          handleFirestoreError(err, OperationType.LIST, path);
        } catch {
          // Already logged structured error context; UI displays friendly error banner
        }
      }
    );

    return unsubscribe;
  }, [uid, authReady]);

  return { groups, confirmedGroupIds, loading, error };
}

export interface GroupDetailState {
  members: GroupMember[];
  expenses: Expense[];
  settlements: Settlement[];
  activities: Activity[];
  loading: boolean;
  error: string | null;
}

export function useGroupDetail(
  groupId: string | null,
  uid: string | undefined,
  authReady: boolean,
  isConfirmed: boolean
): GroupDetailState {
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [settlements, setSettlements] = useState<Settlement[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [loadedFlags, setLoadedFlags] = useState({
    members: false,
    expenses: false,
    settlements: false,
    activities: false,
  });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!authReady || !uid || !groupId) {
      setMembers([]);
      setExpenses([]);
      setSettlements([]);
      setActivities([]);
      setLoadedFlags({ members: true, expenses: true, settlements: true, activities: true });
      setError(null);
      return;
    }

    // Wait until the parent group document is confirmed on the server before
    // attaching subcollection listeners (avoids race conditions during batch create).
    if (!isConfirmed) {
      setMembers([]);
      setExpenses([]);
      setSettlements([]);
      setActivities([]);
      setLoadedFlags({ members: false, expenses: false, settlements: false, activities: false });
      setError(null);
      return;
    }

    setLoadedFlags({ members: false, expenses: false, settlements: false, activities: false });
    setError(null);

    const onErr = (path: string) => (err: unknown) => {
      setError(getFriendlyErrorMessage(err));
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch {
        // Logged structured context
      }
    };

    const membersPath = `groups/${groupId}/members`;
    const unsubMembers = onSnapshot(
      query(collection(db, membersPath), limit(30)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...(d.data() as GroupMember), id: d.id }))
          .sort((a, b) => a.displayName.localeCompare(b.displayName));
        setMembers(list);
        setLoadedFlags((prev) => ({ ...prev, members: true }));
      },
      onErr(membersPath)
    );

    const expensesPath = `groups/${groupId}/expenses`;
    const unsubExpenses = onSnapshot(
      query(collection(db, expensesPath), orderBy('date', 'desc'), limit(200)),
      (snap) => {
        const list = snap.docs.map((d) => ({ ...(d.data() as Expense), id: d.id }));
        setExpenses(list);
        setLoadedFlags((prev) => ({ ...prev, expenses: true }));
      },
      onErr(expensesPath)
    );

    const settlementsPath = `groups/${groupId}/settlements`;
    const unsubSettlements = onSnapshot(
      query(collection(db, settlementsPath), orderBy('date', 'desc'), limit(200)),
      (snap) => {
        const list = snap.docs.map((d) => ({ ...(d.data() as Settlement), id: d.id }));
        setSettlements(list);
        setLoadedFlags((prev) => ({ ...prev, settlements: true }));
      },
      onErr(settlementsPath)
    );

    const activitiesPath = `groups/${groupId}/activities`;
    const unsubActivities = onSnapshot(
      query(collection(db, activitiesPath), orderBy('createdAt', 'desc'), limit(100)),
      (snap) => {
        const list = snap.docs.map((d) => ({ ...(d.data() as Activity), id: d.id }));
        setActivities(list);
        setLoadedFlags((prev) => ({ ...prev, activities: true }));
      },
      onErr(activitiesPath)
    );

    return () => {
      unsubMembers();
      unsubExpenses();
      unsubSettlements();
      unsubActivities();
    };
  }, [groupId, uid, authReady, isConfirmed]);

  const loading =
    Boolean(groupId && uid && authReady) &&
    (!isConfirmed ||
      !(loadedFlags.members && loadedFlags.expenses && loadedFlags.settlements && loadedFlags.activities));

  return { members, expenses, settlements, activities, loading, error };
}

export interface OverallBalanceMap {
  byGroupNetPaise: Record<string, number>;
  totalNetPaise: number;
  totalOwedToYouPaise: number;
  totalYouOwePaise: number;
  loading: boolean;
}

/**
 * Fetches compact one-time snapshots for all confirmed non-active groups so the sidebar can
 * display real per-group and overall net balances without redundant reads or pending-write errors.
 */
export function useOverallBalances(
  groups: Group[],
  confirmedGroupIds: string[],
  uid: string | undefined,
  authReady: boolean,
  activeGroupId: string | null,
  activeGroupNetPaise: number | null,
  refreshToken: number
): OverallBalanceMap {
  const [byGroupNetPaise, setByGroupNetPaise] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(false);

  const confirmedKey = confirmedGroupIds.join(',');

  useEffect(() => {
    if (!authReady || !uid || confirmedGroupIds.length === 0) {
      setByGroupNetPaise({});
      setLoading(false);
      return;
    }

    const targets = confirmedGroupIds.filter((id) => id !== activeGroupId);
    if (targets.length === 0) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    const currentUid = uid;
    setLoading(true);

    async function loadAll() {
      const next: Record<string, number> = {};
      await Promise.all(
        targets.map(async (groupId) => {
          try {
            const [mSnap, eSnap, sSnap] = await Promise.all([
              getDocs(query(collection(db, 'groups', groupId, 'members'), limit(30))),
              getDocs(query(collection(db, 'groups', groupId, 'expenses'), limit(200))),
              getDocs(query(collection(db, 'groups', groupId, 'settlements'), limit(200))),
            ]);
            const members = mSnap.docs.map((d) => ({ ...(d.data() as GroupMember), id: d.id }));
            const expenses = eSnap.docs.map((d) => ({ ...(d.data() as Expense), id: d.id }));
            const settlements = sSnap.docs.map((d) => ({ ...(d.data() as Settlement), id: d.id }));
            const summary = computeGroupSummary(members, expenses, settlements, currentUid);
            next[groupId] = summary.currentUserNetPaise;
          } catch (err) {
            console.error(`Failed to compute summary for group ${groupId}:`, err);
            next[groupId] = 0;
          }
        })
      );
      if (!cancelled) {
        setByGroupNetPaise((prev) => ({ ...prev, ...next }));
        setLoading(false);
      }
    }

    void loadAll();
    return () => {
      cancelled = true;
    };
  }, [authReady, uid, confirmedKey, activeGroupId, refreshToken]);

  const merged: Record<string, number> = { ...byGroupNetPaise };
  if (activeGroupId && activeGroupNetPaise !== null) {
    merged[activeGroupId] = activeGroupNetPaise;
  }

  let totalNetPaise = 0;
  let totalOwedToYouPaise = 0;
  let totalYouOwePaise = 0;

  for (const g of groups) {
    const net = merged[g.id] ?? 0;
    totalNetPaise += net;
    if (net > 0) totalOwedToYouPaise += net;
    if (net < 0) totalYouOwePaise += Math.abs(net);
  }

  return {
    byGroupNetPaise: merged,
    totalNetPaise,
    totalOwedToYouPaise,
    totalYouOwePaise,
    loading,
  };
}
