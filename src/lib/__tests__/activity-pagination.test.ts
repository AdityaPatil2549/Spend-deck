import { Timestamp } from 'firebase/firestore';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockGetDocs = vi.fn();
const mockToArray = vi.fn();
const mockEquals = vi.fn(() => ({
  filter: vi.fn(() => ({
    toArray: mockToArray,
  })),
}));

vi.mock('@/lib/firebase/firestore', () => ({
  expensesColRef: vi.fn(() => ({ path: 'mock/expenses' })),
}));

vi.mock('firebase/firestore', async () => {
  const actual = await vi.importActual<typeof import('firebase/firestore')>('firebase/firestore');
  return {
    ...actual,
    query: vi.fn((...args: unknown[]) => ({ args })),
    where: vi.fn((...args: unknown[]) => ({ args })),
    orderBy: vi.fn((...args: unknown[]) => ({ args })),
    limit: vi.fn((...args: unknown[]) => ({ args })),
    startAfter: vi.fn((...args: unknown[]) => ({ args })),
    getDocs: (...args: unknown[]) => mockGetDocs(...args),
  };
});

vi.mock('@/lib/db/dexie', () => ({
  localDb: {
    expenses: {
      where: vi.fn(() => ({
        equals: mockEquals,
      })),
    },
  },
}));

import {
  ACTIVITY_MIN_INITIAL_COUNT,
  ACTIVITY_VIEW_MORE_STEP,
  chunkMonths,
  computeInitialActivityLimit,
  findNextOlderExpenseMonth,
  getLastTwoMonthKeys,
  getRecentMonthTabs,
  listOlderSavedMonths,
  paginateActivityEntries,
} from '@/lib/expenses/activityPagination';
import { getExpensesQueryKey } from '@/hooks/queries/keys';
import { GUEST_HOUSEHOLD_ID } from '@/lib/demo/guestData';
import type { ExpenseDocument } from '@/types/firestore';

function makeExpense(id: string, month: string, isDeleted = false): ExpenseDocument {
  const [year, m] = month.split('-').map(Number);
  const dt = new Date(year, (m || 1) - 1, 15, 12, 0, 0);
  return {
    id,
    householdId: 'user-1',
    amount: 100,
    categoryId: 'cat-food',
    note: `Item ${id}`,
    date: Timestamp.fromDate(dt),
    month,
    isDeleted,
    type: 'expense',
    accountId: 'bank',
    createdBy: 'user-1',
    createdAt: Timestamp.fromDate(dt),
  };
}

describe('activityPagination', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockToArray.mockResolvedValue([]);
    mockGetDocs.mockResolvedValue({ empty: true, docs: [] });
  });

  it('returns exact [previousMonth, currentMonth] without overflowing day-31 dates across February or year boundaries', () => {
    expect(getLastTwoMonthKeys(new Date(2026, 2, 31))).toEqual(['2026-02', '2026-03']);
    expect(getLastTwoMonthKeys(new Date(2026, 0, 31))).toEqual(['2025-12', '2026-01']);
    expect(getLastTwoMonthKeys(new Date(2026, 11, 6))).toEqual(['2026-11', '2026-12']);
  });

  it('uses 30 as initial limit when active entries in last 2 months are fewer than 30', () => {
    const refDate = new Date(2026, 11, 6); // 2026-12 and 2026-11
    const expenses: ExpenseDocument[] = [
      ...Array.from({ length: 10 }, (_, i) => makeExpense(`dec-${i}`, '2026-12')),
      ...Array.from({ length: 8 }, (_, i) => makeExpense(`nov-${i}`, '2026-11')),
      ...Array.from({ length: 5 }, (_, i) => makeExpense(`del-${i}`, '2026-11', true)),
      ...Array.from({ length: 40 }, (_, i) => makeExpense(`oct-${i}`, '2026-10')),
    ];

    expect(computeInitialActivityLimit(expenses, refDate)).toBe(ACTIVITY_MIN_INITIAL_COUNT);
  });

  it('expands initial limit to match full last-2-months count when greater than 30', () => {
    const refDate = new Date(2026, 11, 6);
    const expenses: ExpenseDocument[] = [
      ...Array.from({ length: 20 }, (_, i) => makeExpense(`dec-${i}`, '2026-12')),
      ...Array.from({ length: 25 }, (_, i) => makeExpense(`nov-${i}`, '2026-11')),
      ...Array.from({ length: 3 }, (_, i) => makeExpense(`del-${i}`, '2026-12', true)),
      ...Array.from({ length: 50 }, (_, i) => makeExpense(`oct-${i}`, '2026-10')),
    ];

    expect(computeInitialActivityLimit(expenses, refDate)).toBe(45);
  });

  it('paginates entries on View More clicks until all 153 entries are exhausted', () => {
    const totalEntries = Array.from({ length: 153 }, (_, i) => `entry-${i}`);

    const page1 = paginateActivityEntries(totalEntries, 30, 0);
    expect(page1.visibleEntries).toHaveLength(30);
    expect(page1.hasMoreLoaded).toBe(true);
    expect(page1.remainingLoadedCount).toBe(123);

    const page2 = paginateActivityEntries(totalEntries, 30, ACTIVITY_VIEW_MORE_STEP);
    expect(page2.visibleEntries).toHaveLength(60);
    expect(page2.remainingLoadedCount).toBe(93);

    const page5 = paginateActivityEntries(totalEntries, 30, ACTIVITY_VIEW_MORE_STEP * 4);
    expect(page5.visibleEntries).toHaveLength(150);
    expect(page5.hasMoreLoaded).toBe(true);
    expect(page5.remainingLoadedCount).toBe(3);

    const finalPage = paginateActivityEntries(totalEntries, 30, ACTIVITY_VIEW_MORE_STEP * 5);
    expect(finalPage.visibleEntries).toHaveLength(153);
    expect(finalPage.hasMoreLoaded).toBe(false);
    expect(finalPage.remainingLoadedCount).toBe(0);
  });

  it('paginates properly when initial limit exceeds 30 due to busy last 2 months', () => {
    const totalEntries = Array.from({ length: 90 }, (_, i) => `entry-${i}`);

    const initial = paginateActivityEntries(totalEntries, 45, 0);
    expect(initial.visibleEntries).toHaveLength(45);
    expect(initial.remainingLoadedCount).toBe(45);

    const afterOneClick = paginateActivityEntries(totalEntries, 45, ACTIVITY_VIEW_MORE_STEP);
    expect(afterOneClick.visibleEntries).toHaveLength(75);
    expect(afterOneClick.remainingLoadedCount).toBe(15);

    const afterTwoClicks = paginateActivityEntries(totalEntries, 45, ACTIVITY_VIEW_MORE_STEP * 2);
    expect(afterTwoClicks.visibleEntries).toHaveLength(90);
    expect(afterTwoClicks.hasMoreLoaded).toBe(false);
  });

  it('chunks months into Firestore-safe groups of 10 without capping history at 10 months', () => {
    const fifteenMonths = [
      '2026-12',
      '2026-11',
      '2026-10',
      '2026-09',
      '2026-08',
      '2026-07',
      '2026-06',
      '2026-05',
      '2026-04',
      '2026-03',
      '2026-02',
      '2026-01',
      '2025-12',
      '2025-11',
      '2025-10',
      '2026-12', // duplicate ignored
    ];

    const chunks = chunkMonths(fifteenMonths);
    expect(chunks).toHaveLength(2);
    expect(chunks[0]).toHaveLength(10);
    expect(chunks[1]).toHaveLength(5);
    expect(chunks.flat()).toHaveLength(15);

    const queryKey = getExpensesQueryKey('hh-1', fifteenMonths);
    expect(queryKey[2].split(',')).toHaveLength(15);
  });

  it('skips deleted docs and finds the next older active month in Firestore or falls back to null at end of history', async () => {
    mockGetDocs.mockResolvedValueOnce({
      empty: false,
      docs: [
        { data: () => ({ month: '2026-10', isDeleted: true }) },
        { data: () => ({ month: '2026-08', isDeleted: false }) },
      ],
    });

    await expect(findNextOlderExpenseMonth('hh-user-1', '2026-11')).resolves.toBe('2026-08');

    mockGetDocs.mockResolvedValueOnce({
      empty: true,
      docs: [],
    });
    await expect(findNextOlderExpenseMonth('hh-user-1', '2026-08')).resolves.toBeNull();
  });

  it('finds highest older guest month from local Dexie when using guest mode', async () => {
    const origWindow = globalThis.window;
    Object.defineProperty(globalThis, 'window', {
      value: globalThis,
      configurable: true,
    });
    mockToArray.mockResolvedValueOnce([
      { month: '2026-07', isDeleted: 0 },
      { month: '2026-09', isDeleted: 0 },
    ]);

    try {
      await expect(findNextOlderExpenseMonth(GUEST_HOUSEHOLD_ID, '2026-11')).resolves.toBe(
        '2026-09'
      );
    } finally {
      Object.defineProperty(globalThis, 'window', {
        value: origWindow,
        configurable: true,
      });
    }
  });

  it('generates 6 recent month tabs without skipping February on day-31 dates and lists distinct older saved months', async () => {
    const tabs = getRecentMonthTabs(6, new Date(2026, 2, 31));
    expect(tabs.map((t) => t.value)).toEqual([
      '2026-03',
      '2026-02',
      '2026-01',
      '2025-12',
      '2025-11',
      '2025-10',
    ]);

    mockGetDocs
      .mockResolvedValueOnce({
        empty: false,
        docs: [{ data: () => ({ month: '2026-05', isDeleted: false }) }],
      })
      .mockResolvedValueOnce({
        empty: false,
        docs: [{ data: () => ({ month: '2025-12', isDeleted: false }) }],
      })
      .mockResolvedValueOnce({
        empty: true,
        docs: [],
      });

    await expect(listOlderSavedMonths('hh-user-1', '2026-07')).resolves.toEqual([
      '2026-05',
      '2025-12',
    ]);

    const origWindow = globalThis.window;
    Object.defineProperty(globalThis, 'window', {
      value: globalThis,
      configurable: true,
    });
    mockToArray.mockResolvedValueOnce([
      { month: '2026-03', isDeleted: 0 },
      { month: '2026-06', isDeleted: 0 },
      { month: '2026-06', isDeleted: 0 },
      { month: '2025-11', isDeleted: 0 },
    ]);

    try {
      await expect(listOlderSavedMonths(GUEST_HOUSEHOLD_ID, '2026-07')).resolves.toEqual([
        '2026-06',
        '2026-03',
        '2025-11',
      ]);
    } finally {
      Object.defineProperty(globalThis, 'window', {
        value: origWindow,
        configurable: true,
      });
    }
  });
});
