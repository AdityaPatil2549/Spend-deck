import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Timestamp } from 'firebase/firestore';

// Mock env and Firebase to isolate test runner from network and credentials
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

vi.mock('@/lib/expenses', () => ({
  parseExpenseDate: (d: string) => new Date(d),
  getExpensesByDateRange: vi.fn().mockResolvedValue([]),
  addExpense: vi.fn().mockImplementation(async (_hId, userId, input) => ({
    id: input.clientId || `remote_${Date.now()}`,
    amount: input.amount,
    categoryId: input.categoryId,
    note: input.note || null,
    date: { toMillis: () => new Date(input.date).getTime() },
    month: '2026-11',
    isDeleted: false,
    type: input.type || 'expense',
    accountId: input.accountId || 'cash',
    createdBy: userId,
    createdAt: { toMillis: () => Date.now() },
  })),
  editExpense: vi.fn().mockResolvedValue(undefined),
  softDeleteExpense: vi.fn().mockResolvedValue(undefined),
  restoreExpense: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('@/hooks/queries/useExpensesQuery', () => ({
  fetchExpenses: vi.fn().mockResolvedValue([]),
}));

vi.mock('@/lib/budget', () => ({
  setBudgetAmount: vi.fn().mockResolvedValue(undefined),
  setCategoryBudget: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('@/lib/accounts', () => ({
  updateAccountBalance: vi.fn().mockResolvedValue(undefined),
  transferAccountBalances: vi.fn().mockResolvedValue(undefined),
}));

import { addExpense, editExpense, softDeleteExpense } from '@/lib/expenses';
import { setBudgetAmount, setCategoryBudget } from '@/lib/budget';
import { updateAccountBalance, transferAccountBalances } from '@/lib/accounts';
import {
  SpendWiseLocalDB,
  toLocalExpense,
  toExpenseDocument,
  localDb,
} from '@/lib/db/dexie';
import {
  enqueueOutboxMutation,
  getOutboxStatus,
  getPendingOutboxCount,
  isNetworkOnline,
  retryFailedOutbox,
  syncOutbox,
  MAX_RETRY_ATTEMPTS,
} from '@/lib/sync/outboxWorker';
import { DexieExpenseRepository } from '@/lib/repositories/DexieExpenseRepository';
import { getExpenseRepository, expenseRepository } from '@/lib/repositories';
import type { ExpenseDocument } from '@/types/firestore';

describe('Phase 4: Local-First Dexie.js & Outbox Sync Architecture', () => {
  beforeEach(async () => {
    // Clear in-memory IndexedDB tables before each test
    await localDb.expenses.clear();
    await localDb.outbox.clear();
    vi.clearAllMocks();
  });

  describe('SpendWiseLocalDB & Document Transformers', () => {
    it('initializes IndexedDB tables with compound indexes', () => {
      const db = new SpendWiseLocalDB();
      expect(db.expenses).toBeDefined();
      expect(db.outbox).toBeDefined();
      expect(db.tables.map((t) => t.name)).toContain('expenses');
      expect(db.tables.map((t) => t.name)).toContain('outbox');
    });

    it('converts Firestore ExpenseDocument to Dexie LocalExpenseRecord cleanly', () => {
      const mockDoc: ExpenseDocument = {
        id: 'exp_123',
        amount: 45000,
        categoryId: 'groceries',
        note: 'Weekly essentials',
        date: Timestamp.fromDate(new Date('2026-11-20T10:00:00Z')),
        month: '2026-11',
        isDeleted: false,
        type: 'expense',
        accountId: 'bank',
        createdBy: 'user_abc',
        createdAt: Timestamp.fromDate(new Date('2026-11-20T10:05:00Z')),
        householdId: 'house_xyz',
      };

      const record = toLocalExpense(mockDoc, 'synced');
      expect(record.id).toBe('exp_123');
      expect(record.amount).toBe(45000);
      expect(record.isDeleted).toBe(0);
      expect(record.syncStatus).toBe('synced');
      expect(typeof record.date).toBe('number');
      expect(typeof record.createdAt).toBe('number');

      // Round-trip back to ExpenseDocument
      const roundTrip = toExpenseDocument(record);
      expect(roundTrip.id).toBe(mockDoc.id);
      expect(roundTrip.amount).toBe(mockDoc.amount);
      expect(roundTrip.isDeleted).toBe(false);
      expect(roundTrip.date.toMillis()).toBe(mockDoc.date.toMillis());
    });
  });

  describe('IndexedDB CRUD & Compound Queries', () => {
    it('inserts, updates and queries local expenses by month and deletion status', async () => {
      const now = Date.now();
      await localDb.expenses.bulkPut([
        {
          id: 'exp_1',
          householdId: 'house_1',
          amount: 15000,
          categoryId: 'food',
          note: null,
          date: now - 1000,
          month: '2026-11',
          isDeleted: 0,
          type: 'expense',
          accountId: 'cash',
          createdBy: 'user_1',
          createdAt: now - 1000,
          updatedAt: null,
          syncStatus: 'synced',
        },
        {
          id: 'exp_2',
          householdId: 'house_1',
          amount: 25000,
          categoryId: 'bills',
          note: 'Power bill',
          date: now,
          month: '2026-11',
          isDeleted: 0,
          type: 'expense',
          accountId: 'bank',
          createdBy: 'user_1',
          createdAt: now,
          updatedAt: null,
          syncStatus: 'pending',
        },
        {
          id: 'exp_3',
          householdId: 'house_1',
          amount: 5000,
          categoryId: 'snacks',
          note: null,
          date: now - 2000,
          month: '2026-10',
          isDeleted: 0,
          type: 'expense',
          accountId: 'cash',
          createdBy: 'user_1',
          createdAt: now - 2000,
          updatedAt: null,
          syncStatus: 'synced',
        },
        {
          id: 'exp_4',
          householdId: 'house_1',
          amount: 8000,
          categoryId: 'transit',
          note: null,
          date: now,
          month: '2026-11',
          isDeleted: 1, // Deleted
          type: 'expense',
          accountId: 'cash',
          createdBy: 'user_1',
          createdAt: now,
          updatedAt: null,
          syncStatus: 'synced',
        },
      ]);

      // Query active items for November 2026
      const novExpenses = await localDb.expenses
        .where('householdId')
        .equals('house_1')
        .filter((e) => e.isDeleted === 0 && e.month === '2026-11')
        .toArray();

      expect(novExpenses).toHaveLength(2);
      expect(novExpenses.map((e) => e.id)).toEqual(expect.arrayContaining(['exp_1', 'exp_2']));

      // Soft delete exp_2
      await localDb.expenses.update('exp_2', { isDeleted: 1, syncStatus: 'pending' });
      const updatedNovExpenses = await localDb.expenses
        .where('householdId')
        .equals('house_1')
        .filter((e) => e.isDeleted === 0 && e.month === '2026-11')
        .toArray();

      expect(updatedNovExpenses).toHaveLength(1);
      expect(updatedNovExpenses[0].id).toBe('exp_1');
    });
  });

  describe('Outbox Synchronization Mechanics', () => {
    it('accurately tracks pending outbox mutations count', async () => {
      expect(await getPendingOutboxCount('house_test')).toBe(0);

      await localDb.outbox.add({
        mutationId: 'mut_1',
        householdId: 'house_test',
        type: 'add',
        payload: { userId: 'u1', input: { amount: 5000, categoryId: 'food', date: '2026-11-20' } },
        createdAt: Date.now(),
        attempts: 0,
        lastAttemptAt: null,
        error: null,
        status: 'pending',
      });

      await localDb.outbox.add({
        mutationId: 'mut_2',
        householdId: 'house_test',
        type: 'delete',
        payload: { expenseId: 'exp_1', amount: 5000, month: '2026-11' },
        createdAt: Date.now() + 10,
        attempts: 0,
        lastAttemptAt: null,
        error: null,
        status: 'pending',
      });

      expect(await getPendingOutboxCount('house_test')).toBe(2);
      expect(await getPendingOutboxCount('other_house')).toBe(0);
    });

    it('processes queued mutations through syncOutbox cleanly', async () => {
      await localDb.outbox.add({
        mutationId: 'mut_sync_1',
        householdId: 'house_sync',
        type: 'add',
        payload: { userId: 'u1', input: { amount: 3000, categoryId: 'coffee', date: '2026-11-20' } },
        createdAt: Date.now(),
        attempts: 0,
        lastAttemptAt: null,
        error: null,
        status: 'pending',
      });

      const result = await syncOutbox('house_sync');
      expect(result.syncedCount).toBe(1);
      expect(result.failedCount).toBe(0);

      // Verify outbox entry was completed and deleted from queue
      expect(await getPendingOutboxCount('house_sync')).toBe(0);
    });

    it('respects MAX_RETRY_ATTEMPTS threshold on persistent failure', () => {
      expect(MAX_RETRY_ATTEMPTS).toBe(5);
      expect(isNetworkOnline()).toBe(true);
    });
  });

  describe('Repository Pattern Abstraction', () => {
    it('exports a singleton repository matching IExpenseRepository contract', () => {
      const repo = getExpenseRepository();
      expect(repo).toBeDefined();
      expect(repo).toBe(expenseRepository);
      expect(typeof repo.addExpense).toBe('function');
      expect(typeof repo.editExpense).toBe('function');
      expect(typeof repo.softDeleteExpense).toBe('function');
      expect(typeof repo.restoreExpense).toBe('function');
      expect(typeof repo.getExpenses).toBe('function');
    });

    it('DexieExpenseRepository saves immediately to IndexedDB and queues outbox item', async () => {
      const repo = new DexieExpenseRepository();

      const created = await repo.addExpense('house_repo_test', 'user_1', {
        amount: 7500,
        categoryId: 'groceries',
        date: '2026-11-20',
        note: 'Fresh milk & bread',
        type: 'expense',
        accountId: 'cash',
      });

      expect(created.id).toMatch(/^local_/);
      expect(created.amount).toBe(7500);

      // Verify persisted in Dexie
      const localItem = await localDb.expenses.get(created.id);
      expect(localItem).toBeDefined();
      expect(localItem?.amount).toBe(7500);
      expect(localItem?.syncStatus).toBe('pending');

      // Verify queued in outbox
      const outboxItems = await localDb.outbox
        .where('householdId')
        .equals('house_repo_test')
        .toArray();
      expect(outboxItems).toHaveLength(1);
      expect(outboxItems[0].type).toBe('add');
    });

    it('coalesces concurrent syncOutbox calls per household without duplicate execution', async () => {
      await localDb.outbox.add({
        mutationId: 'mut_mutex_1',
        householdId: 'house_mutex_test',
        type: 'add',
        payload: {
          userId: 'u1',
          input: { amount: 125, categoryId: 'food', date: '2026-11-29' },
          localId: 'local_mutex_1',
        },
        createdAt: Date.now(),
        attempts: 0,
        lastAttemptAt: null,
        error: null,
        status: 'pending',
      });

      const [r1, r2] = await Promise.all([
        syncOutbox('house_mutex_test'),
        syncOutbox('house_mutex_test'),
      ]);

      expect(r1).toBe(r2);
      expect(r1.syncedCount).toBe(1);
      expect(await getPendingOutboxCount('house_mutex_test')).toBe(0);
    });

    it('skips Firestore outbox persistence in guest_demo_household', async () => {
      const repo = new DexieExpenseRepository();
      const created = await repo.addExpense('guest_demo_household', 'guest_demo_user', {
        amount: 60,
        categoryId: 'snacks',
        date: '2026-11-29',
        note: 'Guest chai',
        type: 'expense',
        accountId: 'acc_upi',
      });

      expect(created.id).toMatch(/^local_/);
      expect(await getPendingOutboxCount('guest_demo_household')).toBe(0);
    });

    it('uses canonical clientId cleanly without leaving duplicate expenses after syncOutbox', async () => {
      const repo = new DexieExpenseRepository();
      const created = await repo.addExpense('house_dedup_test', 'user_1', {
        amount: 180,
        categoryId: 'food',
        date: '2026-12-16',
        note: 'Coffee',
        type: 'expense',
        accountId: 'bank',
        clientId: 'local_canonical_999',
      });

      expect(created.id).toBe('local_canonical_999');

      const result = await syncOutbox('house_dedup_test');
      expect(result.syncedCount).toBe(1);

      const allRecords = await localDb.expenses
        .where('householdId')
        .equals('house_dedup_test')
        .toArray();
      expect(allRecords).toHaveLength(1);
      expect(allRecords[0].id).toBe('local_canonical_999');
      expect(allRecords[0].syncStatus).toBe('synced');
    });

    it('blocks dependent delete when add fails so deleted offline expense is never resurrected', async () => {
      const repo = new DexieExpenseRepository();
      vi.stubGlobal('navigator', { onLine: false });
      try {
        const created = await repo.addExpense('house_causal_test', 'user_1', {
          amount: 250,
          categoryId: 'food',
          date: '2026-12-16',
          note: 'Lunch',
          type: 'expense',
          accountId: 'cash',
          clientId: 'local_causal_1',
        });
        await repo.softDeleteExpense('house_causal_test', created.id, 250, '2026-12', 'expense', 'cash', false, false);
      } finally {
        vi.unstubAllGlobals();
      }

      // Fail the first add attempt transiently when coming back online
      vi.mocked(addExpense).mockRejectedValueOnce(new Error('network timeout'));

      const pass1 = await syncOutbox('house_causal_test');
      expect(pass1.failedCount).toBe(1);
      expect(pass1.syncedCount).toBe(0);
      // softDeleteExpense MUST NOT have been called when add failed
      expect(vi.mocked(softDeleteExpense)).not.toHaveBeenCalled();
      expect(await getPendingOutboxCount('house_causal_test')).toBe(2);

      // Next sync pass succeeds in strict order: add then delete
      const pass2 = await syncOutbox('house_causal_test');
      expect(pass2.syncedCount).toBe(2);
      expect(pass2.failedCount).toBe(0);
      expect(vi.mocked(addExpense)).toHaveBeenCalledTimes(2);
      expect(vi.mocked(softDeleteExpense)).toHaveBeenCalledTimes(1);
      expect(await getPendingOutboxCount('house_causal_test')).toBe(0);

      const finalRec = await localDb.expenses.get('local_causal_1');
      expect(finalRec?.isDeleted).toBe(1);
      expect(finalRec?.syncStatus).toBe('synced');
    });

    it('keeps syncStatus pending until all queued mutations for an expense complete', async () => {
      const repo = new DexieExpenseRepository();
      vi.stubGlobal('navigator', { onLine: false });
      try {
        const created = await repo.addExpense('house_chain_test', 'user_1', {
          amount: 100,
          categoryId: 'food',
          date: '2026-12-16',
          note: 'Tea',
          type: 'expense',
          accountId: 'bank',
          clientId: 'local_chain_1',
        });
        await repo.editExpense(
          'house_chain_test',
          {
            id: created.id,
            amount: 150,
            categoryId: 'food',
            date: '2026-12-16',
            note: 'Tea + Snack',
            type: 'expense',
            accountId: 'bank',
          },
          100,
          '2026-12'
        );
      } finally {
        vi.unstubAllGlobals();
      }

      let syncStatusDuringEdit: string | undefined;
      vi.mocked(editExpense).mockImplementationOnce(async () => {
        const mid = await localDb.expenses.get('local_chain_1');
        syncStatusDuringEdit = mid?.syncStatus;
      });

      const res = await syncOutbox('house_chain_test');
      expect(res.syncedCount).toBe(2);
      expect(syncStatusDuringEdit).toBe('pending');
      const finalRec = await localDb.expenses.get('local_chain_1');
      expect(finalRec?.syncStatus).toBe('synced');
      expect(finalRec?.amount).toBe(150);
    });

    it('cancels un-synced failed add + offline delete without hitting remote softDeleteExpense', async () => {
      const now = Date.now();
      await localDb.expenses.put({
        id: 'local_dead_1',
        householdId: 'house_cancel_test',
        amount: 500,
        categoryId: 'food',
        note: null,
        date: now,
        month: '2026-12',
        isDeleted: 1,
        type: 'expense',
        accountId: 'cash',
        createdBy: 'user_1',
        createdAt: now,
        updatedAt: now,
        syncStatus: 'failed',
      });

      await localDb.outbox.add({
        mutationId: 'mut_dead_add',
        householdId: 'house_cancel_test',
        type: 'add',
        payload: {
          userId: 'user_1',
          input: { amount: 500, categoryId: 'food', date: '2026-12-16', clientId: 'local_dead_1' },
          localId: 'local_dead_1',
        },
        createdAt: now,
        attempts: MAX_RETRY_ATTEMPTS,
        lastAttemptAt: now,
        error: 'network error',
        status: 'failed',
      });

      await localDb.outbox.add({
        mutationId: 'mut_dead_del',
        householdId: 'house_cancel_test',
        type: 'delete',
        payload: { expenseId: 'local_dead_1', amount: 500, month: '2026-12' },
        createdAt: now + 5,
        attempts: 0,
        lastAttemptAt: null,
        error: null,
        status: 'pending',
      });

      const res = await syncOutbox('house_cancel_test');
      expect(res.syncedCount).toBe(1);
      expect(vi.mocked(softDeleteExpense)).not.toHaveBeenCalled();
      expect(await localDb.outbox.where('householdId').equals('house_cancel_test').count()).toBe(0);
      const localRec = await localDb.expenses.get('local_dead_1');
      expect(localRec?.syncStatus).toBe('synced');
      expect(localRec?.isDeleted).toBe(1);
    });

    it('queues and syncs offline budget, category cap, and account mutations and supports retryFailedOutbox', async () => {
      await enqueueOutboxMutation(
        'house_meta_test',
        'budget_amount',
        { budgetAmount: 12000, month: '2026-12' },
        false
      );
      await enqueueOutboxMutation(
        'house_meta_test',
        'category_budget',
        { categoryId: 'food', amount: 4000, month: '2026-12' },
        false
      );
      await enqueueOutboxMutation(
        'house_meta_test',
        'account_balance',
        { accountId: 'savings', amountChange: 500 },
        false
      );
      await enqueueOutboxMutation(
        'house_meta_test',
        'account_transfer',
        { sourceAccountId: 'bank', targetAccountId: 'savings', amount: 300 },
        false
      );

      vi.mocked(transferAccountBalances).mockRejectedValueOnce(new Error('offline'));
      const firstRun = await syncOutbox('house_meta_test');
      expect(firstRun.syncedCount).toBe(3);
      expect(firstRun.failedCount).toBe(1);
      expect(vi.mocked(setBudgetAmount)).toHaveBeenCalledWith('house_meta_test', 12000, '2026-12');
      expect(vi.mocked(setCategoryBudget)).toHaveBeenCalledWith('house_meta_test', 'food', 4000, '2026-12');
      expect(vi.mocked(updateAccountBalance)).toHaveBeenCalledWith('house_meta_test', 'savings', 500);

      // Force failure into 'failed' state, then verify retryFailedOutbox recovers it
      const remaining = await localDb.outbox.where('householdId').equals('house_meta_test').toArray();
      expect(remaining).toHaveLength(1);
      await localDb.outbox.update(remaining[0].id!, { status: 'failed', attempts: MAX_RETRY_ATTEMPTS });

      const statusBeforeRetry = await getOutboxStatus('house_meta_test');
      expect(statusBeforeRetry.failedCount).toBe(1);

      const retryRes = await retryFailedOutbox('house_meta_test');
      expect(retryRes.syncedCount).toBe(1);
      expect(vi.mocked(transferAccountBalances)).toHaveBeenCalledTimes(2);
      const statusAfterRetry = await getOutboxStatus('house_meta_test');
      expect(statusAfterRetry.pendingCount).toBe(0);
      expect(statusAfterRetry.failedCount).toBe(0);
    });
  });
});
