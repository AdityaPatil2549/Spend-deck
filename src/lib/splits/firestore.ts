import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
  type CollectionReference,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/index';
import {
  GUEST_HOUSEHOLD_ID,
  loadGuestSplitData,
  saveGuestSplitData,
} from '@/lib/demo/guestData';
import type {
  SplitExpenseDocument,
  SplitGroupDocument,
  SplitGroupMember,
  SplitMode,
  SplitShareAllocation,
} from '@/types/firestore';

const guestSplitGroupListeners = new Set<(groups: SplitGroupDocument[]) => void>();
const guestSplitExpenseListeners = new Set<(expenses: SplitExpenseDocument[]) => void>();

function notifyGuestSplitListeners(): void {
  const { splitGroups, splitExpenses } = loadGuestSplitData();
  const activeExpenses = splitExpenses.filter((e) => !e.isDeleted);
  guestSplitGroupListeners.forEach((cb) => cb(splitGroups));
  guestSplitExpenseListeners.forEach((cb) => cb(activeExpenses));
}

export const splitGroupsColRef = (householdId: string) =>
  collection(db, 'households', householdId, 'split_groups') as CollectionReference<SplitGroupDocument>;

export const splitExpensesColRef = (householdId: string) =>
  collection(db, 'households', householdId, 'split_expenses') as CollectionReference<SplitExpenseDocument>;

export function subscribeSplitGroups(
  householdId: string,
  onData: (groups: SplitGroupDocument[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (householdId === GUEST_HOUSEHOLD_ID) {
    guestSplitGroupListeners.add(onData);
    onData(loadGuestSplitData().splitGroups);
    return () => {
      guestSplitGroupListeners.delete(onData);
    };
  }

  const q = query(splitGroupsColRef(householdId), orderBy('updatedAt', 'desc'));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({ ...d.data(), id: d.id }));
      onData(items);
    },
    (err) => {
      onError?.(err);
    }
  );
}

export function subscribeSplitExpenses(
  householdId: string,
  onData: (expenses: SplitExpenseDocument[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (householdId === GUEST_HOUSEHOLD_ID) {
    guestSplitExpenseListeners.add(onData);
    onData(loadGuestSplitData().splitExpenses.filter((e) => !e.isDeleted));
    return () => {
      guestSplitExpenseListeners.delete(onData);
    };
  }

  // Single-field orderBy avoids composite index requirements; soft-deleted docs are filtered in memory
  const q = query(splitExpensesColRef(householdId), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => ({ ...d.data(), id: d.id }))
        .filter((item) => !item.isDeleted);
      onData(items);
    },
    (err) => {
      onError?.(err);
    }
  );
}

export async function createSplitGroup(
  householdId: string,
  userId: string,
  payload: {
    name: string;
    emoji?: string;
    isDirect?: boolean;
    simplifyDebts?: boolean;
    members: SplitGroupMember[];
  }
): Promise<string> {
  const sanitizedMembers: SplitGroupMember[] = payload.members.map((m) => ({
    id: m.id,
    name: m.name.trim(),
    ...(m.upiId?.trim() ? { upiId: m.upiId.trim() } : {}),
    ...(m.isSelf ? { isSelf: true } : {}),
  }));

  if (householdId === GUEST_HOUSEHOLD_ID) {
    const { splitGroups } = loadGuestSplitData();
    const now = Timestamp.now();
    const newId = `guest_group_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const newGroup: SplitGroupDocument = {
      id: newId,
      name: payload.name.trim(),
      emoji: payload.emoji || (payload.isDirect ? 'Handshake' : 'Home'),
      isDirect: !!payload.isDirect,
      simplifyDebts: payload.simplifyDebts ?? true,
      members: sanitizedMembers,
      createdBy: userId,
      createdAt: now,
      updatedAt: now,
    };
    saveGuestSplitData({ splitGroups: [newGroup, ...splitGroups] });
    notifyGuestSplitListeners();
    return newId;
  }

  const docRef = await addDoc(splitGroupsColRef(householdId), {
    name: payload.name.trim(),
    emoji: payload.emoji || (payload.isDirect ? 'Handshake' : 'Home'),
    isDirect: !!payload.isDirect,
    simplifyDebts: payload.simplifyDebts ?? true,
    members: sanitizedMembers,
    createdBy: userId,
    createdAt: serverTimestamp() as SplitGroupDocument['createdAt'],
    updatedAt: serverTimestamp() as SplitGroupDocument['updatedAt'],
  } as Omit<SplitGroupDocument, 'id'> as SplitGroupDocument);

  return docRef.id;
}

export async function updateSplitGroupSimplify(
  householdId: string,
  groupId: string,
  simplifyDebts: boolean
): Promise<void> {
  if (householdId === GUEST_HOUSEHOLD_ID) {
    const { splitGroups } = loadGuestSplitData();
    const now = Timestamp.now();
    saveGuestSplitData({
      splitGroups: splitGroups.map((g) =>
        g.id === groupId ? { ...g, simplifyDebts, updatedAt: now } : g
      ),
    });
    notifyGuestSplitListeners();
    return;
  }

  await updateDoc(doc(db, 'households', householdId, 'split_groups', groupId), {
    simplifyDebts,
    updatedAt: serverTimestamp(),
  });
}

export async function addSplitExpense(
  householdId: string,
  userId: string,
  payload: {
    groupId: string;
    description: string;
    totalPaise: number;
    paidById: string;
    paidByName: string;
    mode: SplitMode;
    allocations: SplitShareAllocation[];
    categoryId?: string;
    isSettlement?: boolean;
  }
): Promise<string> {
  if (householdId === GUEST_HOUSEHOLD_ID) {
    const { splitGroups, splitExpenses } = loadGuestSplitData();
    const now = Timestamp.now();
    const newId = `guest_split_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const newExp: SplitExpenseDocument = {
      id: newId,
      groupId: payload.groupId,
      description: payload.description.trim(),
      totalPaise: payload.totalPaise,
      paidById: payload.paidById,
      paidByName: payload.paidByName,
      mode: payload.mode,
      allocations: payload.allocations,
      ...(payload.categoryId ? { categoryId: payload.categoryId } : {}),
      isSettlement: !!payload.isSettlement,
      isDeleted: false,
      createdBy: userId,
      createdAt: now,
      updatedAt: now,
    };
    saveGuestSplitData({
      splitExpenses: [newExp, ...splitExpenses],
      splitGroups: splitGroups.map((g) =>
        g.id === payload.groupId ? { ...g, updatedAt: now } : g
      ),
    });
    notifyGuestSplitListeners();
    return newId;
  }

  const docData: Record<string, unknown> = {
    groupId: payload.groupId,
    description: payload.description.trim(),
    totalPaise: payload.totalPaise,
    paidById: payload.paidById,
    paidByName: payload.paidByName,
    mode: payload.mode,
    allocations: payload.allocations,
    isSettlement: !!payload.isSettlement,
    isDeleted: false,
    createdBy: userId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (payload.categoryId) {
    docData.categoryId = payload.categoryId;
  }

  const docRef = await addDoc(
    splitExpensesColRef(householdId),
    docData as unknown as SplitExpenseDocument
  );

  await updateDoc(doc(db, 'households', householdId, 'split_groups', payload.groupId), {
    updatedAt: serverTimestamp(),
  });

  return docRef.id;
}

export async function softDeleteSplitExpense(
  householdId: string,
  splitExpenseId: string
): Promise<void> {
  if (householdId === GUEST_HOUSEHOLD_ID) {
    const { splitExpenses } = loadGuestSplitData();
    const now = Timestamp.now();
    saveGuestSplitData({
      splitExpenses: splitExpenses.map((e) =>
        e.id === splitExpenseId ? { ...e, isDeleted: true, updatedAt: now } : e
      ),
    });
    notifyGuestSplitListeners();
    return;
  }

  await updateDoc(doc(db, 'households', householdId, 'split_expenses', splitExpenseId), {
    isDeleted: true,
    updatedAt: serverTimestamp(),
  });
}
