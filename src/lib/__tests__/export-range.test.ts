import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Timestamp } from 'firebase/firestore';

vi.mock('@/config/env', () => ({
  env: new Proxy({} as Record<string, string>, {
    get: () => 'stub_env_property',
  }),
}));

vi.mock('@/lib/firebase', () => ({
  app: {},
  auth: {},
  db: {},
}));

const mockFetchExpenses = vi.fn();
vi.mock('@/hooks/queries/useExpensesQuery', () => ({
  fetchExpenses: (...args: unknown[]) => mockFetchExpenses(...args),
}));

vi.mock('@/lib/sync/outboxWorker', () => ({
  syncOutbox: vi.fn().mockResolvedValue({ syncedCount: 0, failedCount: 0, errors: [] }),
  isNetworkOnline: vi.fn(() => true),
}));

import { localDb } from '@/lib/db/dexie';
import { dexieExpenseRepository } from '@/lib/repositories/DexieExpenseRepository';
import type { ExpenseDocument } from '@/types/firestore';

function makeDoc(id: string, householdId: string, month: string): ExpenseDocument {
  const [y, m] = month.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, 15, 12, 0, 0);
  return {
    id,
    householdId,
    amount: 250,
    categoryId: 'food',
    note: `Entry ${month}`,
    date: Timestamp.fromDate(dt),
    month,
    isDeleted: false,
    type: 'expense',
    accountId: 'bank',
    createdBy: 'u1',
    createdAt: Timestamp.fromDate(dt),
  };
}

describe('Multi-month & Custom Range Export Repository Fetch', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await localDb.expenses.clear();
  });

  it('awaits remote multi-month expenses when online even if only current month is cached in Dexie', async () => {
    const decCachedMs = new Date(2026, 11, 5, 12, 0, 0).getTime();
    await localDb.expenses.put({
      id: 'dec-cached',
      householdId: 'hh-export-1',
      amount: 100,
      categoryId: 'food',
      note: 'Current Month Cached',
      date: decCachedMs,
      month: '2026-12',
      isDeleted: 0,
      type: 'expense',
      accountId: 'bank',
      createdBy: 'u1',
      createdAt: decCachedMs,
      updatedAt: null,
      syncStatus: 'synced',
    });

    await localDb.expenses.put({
      id: 'oct-pending',
      householdId: 'hh-export-1',
      amount: 400,
      categoryId: 'food',
      note: 'Offline Pending Entry',
      date: new Date(2026, 9, 10, 12, 0, 0).getTime(),
      month: '2026-10',
      isDeleted: 0,
      type: 'expense',
      accountId: 'cash',
      createdBy: 'u1',
      createdAt: Date.now(),
      updatedAt: null,
      syncStatus: 'pending',
    });

    mockFetchExpenses.mockResolvedValueOnce([
      makeDoc('jul-remote', 'hh-export-1', '2026-07'),
      makeDoc('aug-remote', 'hh-export-1', '2026-08'),
      makeDoc('dec-cached', 'hh-export-1', '2026-12'),
    ]);

    const result = await dexieExpenseRepository.getExpenses('hh-export-1', [
      '2026-07',
      '2026-08',
      '2026-10',
      '2026-12',
    ]);

    expect(mockFetchExpenses).toHaveBeenCalledTimes(1);
    const ids = result.map((r) => r.id);
    expect(ids).toContain('jul-remote');
    expect(ids).toContain('aug-remote');
    expect(ids).toContain('oct-pending');
    expect(ids).toContain('dec-cached');
    expect(result).toHaveLength(4);
  });

  it('returns all requested older months in Guest Mode from IndexedDB without restricting to current month', async () => {
    await localDb.expenses.bulkPut([
      {
        id: 'guest-jul',
        householdId: 'guest_demo_household',
        amount: 300,
        categoryId: 'food',
        note: 'Guest July',
        date: new Date(2026, 6, 20, 12, 0, 0).getTime(),
        month: '2026-07',
        isDeleted: 0,
        type: 'expense',
        accountId: 'bank',
        createdBy: 'guest',
        createdAt: Date.now(),
        updatedAt: null,
        syncStatus: 'synced',
      },
      {
        id: 'guest-dec',
        householdId: 'guest_demo_household',
        amount: 150,
        categoryId: 'food',
        note: 'Guest December',
        date: new Date(2026, 11, 2, 12, 0, 0).getTime(),
        month: '2026-12',
        isDeleted: 0,
        type: 'expense',
        accountId: 'bank',
        createdBy: 'guest',
        createdAt: Date.now(),
        updatedAt: null,
        syncStatus: 'synced',
      },
    ]);

    const result = await dexieExpenseRepository.getExpenses('guest_demo_household', [
      '2026-07',
      '2026-08',
      '2026-12',
    ]);

    expect(result.map((r) => r.id)).toEqual(['guest-dec', 'guest-jul']);
  });
});
