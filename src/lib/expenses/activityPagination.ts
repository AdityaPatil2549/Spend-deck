import { format, startOfMonth, subMonths } from 'date-fns';
import {
  getDocs,
  limit,
  orderBy,
  query,
  startAfter,
  where,
  type Query,
  type QueryDocumentSnapshot,
  type QuerySnapshot,
} from 'firebase/firestore';
import { localDb } from '@/lib/db/dexie';
import { GUEST_HOUSEHOLD_ID } from '@/lib/demo/guestData';
import { expensesColRef } from '@/lib/firebase/firestore';
import type { ExpenseDocument } from '@/types/firestore';

export const ACTIVITY_MIN_INITIAL_COUNT = 30;
export const ACTIVITY_VIEW_MORE_STEP = 30;
export const FIRESTORE_IN_QUERY_LIMIT = 10;
const OLDER_MONTH_PROBE_BATCH = 25;

/**
 * Splits a list of month keys into deduplicated, sorted chunks bounded by Firestore's `in` limit (10).
 */
export function chunkMonths(
  months: ReadonlyArray<string>,
  chunkSize: number = FIRESTORE_IN_QUERY_LIMIT
): string[][] {
  const uniqueSorted = Array.from(new Set(months.filter(Boolean))).sort();
  if (uniqueSorted.length === 0) return [];

  const safeSize = Math.max(1, Math.floor(chunkSize));
  const chunks: string[][] = [];
  for (let i = 0; i < uniqueSorted.length; i += safeSize) {
    chunks.push(uniqueSorted.slice(i, i + safeSize));
  }
  return chunks;
}

/**
 * Returns `[previousMonth, currentMonth]` in `yyyy-MM` format using startOfMonth
 * so day-29..31 dates never skip shorter months like February.
 */
export function getLastTwoMonthKeys(referenceDate: Date = new Date()): [string, string] {
  const currentMonthStart = startOfMonth(referenceDate);
  const previousMonthStart = subMonths(currentMonthStart, 1);
  return [format(previousMonthStart, 'yyyy-MM'), format(currentMonthStart, 'yyyy-MM')];
}

/**
 * Computes initial visible entry count for Activity:
 * `max(30, active entries inside the last 2 calendar months)`.
 */
export function computeInitialActivityLimit(
  expenses: ReadonlyArray<Pick<ExpenseDocument, 'month' | 'isDeleted'>>,
  referenceDate: Date = new Date()
): number {
  const [prevMonth, currMonth] = getLastTwoMonthKeys(referenceDate);
  let recentCount = 0;
  for (const expense of expenses) {
    if (!expense.isDeleted && (expense.month === currMonth || expense.month === prevMonth)) {
      recentCount += 1;
    }
  }
  return Math.max(ACTIVITY_MIN_INITIAL_COUNT, recentCount);
}

/**
 * Slices sorted/filtered entries up to `initialLimit + extraCount` and reports remaining loaded count.
 */
export function paginateActivityEntries<T>(
  entries: readonly T[],
  initialLimit: number,
  extraCount: number
): {
  visibleEntries: T[];
  displayLimit: number;
  hasMoreLoaded: boolean;
  remainingLoadedCount: number;
} {
  const safeInitial = Math.max(0, Math.floor(initialLimit));
  const safeExtra = Math.max(0, Math.floor(extraCount));
  const displayLimit = safeInitial + safeExtra;
  const visibleEntries = entries.slice(0, displayLimit);
  const remainingLoadedCount = Math.max(0, entries.length - visibleEntries.length);
  return {
    visibleEntries,
    displayLimit,
    hasMoreLoaded: remainingLoadedCount > 0,
    remainingLoadedCount,
  };
}

async function findNextOlderLocalMonth(
  householdId: string,
  beforeMonth: string
): Promise<string | null> {
  if (typeof window === 'undefined') return null;

  const olderRecords = await localDb.expenses
    .where('householdId')
    .equals(householdId)
    .filter((record) => record.isDeleted === 0 && record.month < beforeMonth)
    .toArray();

  let highestMonth: string | null = null;
  for (const record of olderRecords) {
    if (!highestMonth || record.month > highestMonth) {
      highestMonth = record.month;
    }
  }
  return highestMonth;
}

/**
 * Finds the most recent month strictly before `beforeMonth` containing at least one non-deleted expense.
 * Uses a single-field Firestore range+orderBy query (no composite index required), jumping cleanly across empty months.
 */
export async function findNextOlderExpenseMonth(
  householdId: string | null,
  beforeMonth: string
): Promise<string | null> {
  if (!householdId || !beforeMonth) return null;

  if (householdId === GUEST_HOUSEHOLD_ID) {
    return findNextOlderLocalMonth(householdId, beforeMonth);
  }

  try {
    let cursorDoc: QueryDocumentSnapshot<ExpenseDocument> | null = null;

    // Step past soft-deleted records if a batch happens to contain only tombstones
    for (let page = 0; page < 10; page++) {
      const colRef = expensesColRef(householdId);
      const q: Query<ExpenseDocument> = cursorDoc
        ? query(
            colRef,
            where('month', '<', beforeMonth),
            orderBy('month', 'desc'),
            startAfter(cursorDoc),
            limit(OLDER_MONTH_PROBE_BATCH)
          )
        : query(
            colRef,
            where('month', '<', beforeMonth),
            orderBy('month', 'desc'),
            limit(OLDER_MONTH_PROBE_BATCH)
          );

      const snapshot: QuerySnapshot<ExpenseDocument> = await getDocs(q);
      if (snapshot.empty) {
        return findNextOlderLocalMonth(householdId, beforeMonth);
      }

      for (const docSnap of snapshot.docs) {
        const data = docSnap.data();
        if (!data.isDeleted && typeof data.month === 'string' && data.month < beforeMonth) {
          return data.month;
        }
      }

      if (snapshot.docs.length < OLDER_MONTH_PROBE_BATCH) {
        return findNextOlderLocalMonth(householdId, beforeMonth);
      }
      cursorDoc = snapshot.docs[snapshot.docs.length - 1];
    }

    return findNextOlderLocalMonth(householdId, beforeMonth);
  } catch {
    return findNextOlderLocalMonth(householdId, beforeMonth);
  }
}

export interface MonthTabOption {
  label: string;
  value: string;
}

/**
 * Generates recent calendar month tabs anchored to startOfMonth to avoid day-31 overflow.
 */
export function getRecentMonthTabs(
  count: number = 6,
  referenceDate: Date = new Date()
): MonthTabOption[] {
  const safeCount = Math.max(1, Math.floor(count));
  const anchor = startOfMonth(referenceDate);
  const months: MonthTabOption[] = [];
  for (let i = 0; i < safeCount; i++) {
    const d = subMonths(anchor, i);
    months.push({
      label: format(d, 'MMMM'),
      value: format(d, 'yyyy-MM'),
    });
  }
  return months;
}

/**
 * Discovers all distinct saved months older than `beforeMonth` containing non-deleted expenses,
 * sorted newest-first (`yyyy-MM`).
 */
export async function listOlderSavedMonths(
  householdId: string | null,
  beforeMonth: string,
  maxMonths: number = 36
): Promise<string[]> {
  if (!householdId || !beforeMonth) return [];

  if (householdId === GUEST_HOUSEHOLD_ID) {
    if (typeof window === 'undefined') return [];
    const olderRecords = await localDb.expenses
      .where('householdId')
      .equals(householdId)
      .filter((record) => record.isDeleted === 0 && record.month < beforeMonth)
      .toArray();
    return Array.from(new Set(olderRecords.map((r) => r.month))).sort((a, b) =>
      b.localeCompare(a)
    );
  }

  const found: string[] = [];
  let cursor = beforeMonth;
  for (let i = 0; i < maxMonths; i++) {
    const next = await findNextOlderExpenseMonth(householdId, cursor);
    if (!next || next >= cursor) break;
    found.push(next);
    cursor = next;
  }

  return found;
}
