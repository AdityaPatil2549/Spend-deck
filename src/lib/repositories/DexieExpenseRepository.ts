import { Timestamp } from 'firebase/firestore';
import {
  localDb,
  toLocalExpense,
  toExpenseDocument,
} from '@/lib/db/dexie';
import { syncOutbox, isNetworkOnline } from '@/lib/sync/outboxWorker';
import { fetchExpenses } from '@/hooks/queries/useExpensesQuery';
import { parseExpenseDate, getExpensesByDateRange } from '@/lib/expenses';
import { getLocalMonthString } from '@/lib/date-sharding';
import type {
  IExpenseRepository,
  OutboxSyncResult,
} from './IExpenseRepository';
import type { ExpenseDocument } from '@/types/firestore';
import type { AddExpenseInput, EditExpenseInput } from '@/types/forms';

function generateLocalId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
}

/**
 * Local-First Dexie.js (IndexedDB) implementation of IExpenseRepository.
 * Provides 0ms local reads, offline mutation outbox queuing, and CDC sync to Firestore.
 */
export class DexieExpenseRepository implements IExpenseRepository {
  async addExpense(
    householdId: string,
    userId: string,
    input: AddExpenseInput
  ): Promise<ExpenseDocument> {
    const parsedDate = parseExpenseDate(input.date);
    const month = getLocalMonthString(parsedDate);
    const localId = input.clientId || generateLocalId('local');
    const clientTimestamp = Timestamp.fromDate(parsedDate);
    const nowTimestamp = Timestamp.now();

    const expenseDoc: ExpenseDocument = {
      id: localId,
      amount: input.amount,
      categoryId: input.categoryId,
      note: input.note?.trim() || null,
      date: clientTimestamp,
      month,
      isDeleted: false,
      type: input.type || 'expense',
      createdAt: nowTimestamp,
      createdBy: userId,
      accountId: input.accountId || 'bank',
      ...(input.affectAccountBalance ? { affectAccountBalance: true } : {}),
      householdId,
    };

    const isGuest = householdId === 'guest_demo_household';

    // 1. Immediately store in local Dexie database (0ms latency)
    await localDb.expenses.put(toLocalExpense(expenseDoc, isGuest ? 'synced' : 'pending'));

    if (isGuest) {
      return expenseDoc;
    }

    // 2. Queue mutation in Outbox
    await localDb.outbox.add({
      mutationId: generateLocalId('mut'),
      householdId,
      type: 'add',
      payload: {
        userId,
        input: { ...input, clientId: localId },
        localId,
      },
      createdAt: Date.now(),
      attempts: 0,
      lastAttemptAt: null,
      error: null,
      status: 'pending',
    });

    // 3. Eager background dispatch if network is available
    if (isNetworkOnline()) {
      syncOutbox(householdId).catch(() => {});
    }

    return expenseDoc;
  }

  async editExpense(
    householdId: string,
    input: EditExpenseInput,
    previousAmount: number,
    previousMonth: string,
    previousType: 'expense' | 'income' = 'expense',
    previousAccountId: string = 'cash',
    previousAffectAccountBalance: boolean = false
  ): Promise<void> {
    const parsedDate = parseExpenseDate(input.date);
    const month = getLocalMonthString(parsedDate);

    const isGuest = householdId === 'guest_demo_household';

    // 1. Update local IndexedDB record
    const existing = await localDb.expenses.get(input.id);
    if (existing) {
      await localDb.expenses.update(input.id, {
        amount: input.amount,
        categoryId: input.categoryId,
        note: input.note?.trim() || null,
        date: parsedDate.getTime(),
        month,
        type: input.type || 'expense',
        accountId: input.accountId || 'cash',
        affectAccountBalance: input.affectAccountBalance ? 1 : 0,
        updatedAt: Date.now(),
        syncStatus: isGuest ? 'synced' : 'pending',
      });
    }

    if (isGuest) return;

    // 2. Queue in Outbox
    await localDb.outbox.add({
      mutationId: generateLocalId('mut'),
      householdId,
      type: 'edit',
      payload: {
        input,
        previousAmount,
        previousMonth,
        previousType,
        previousAccountId,
        previousAffectAccountBalance,
      },
      createdAt: Date.now(),
      attempts: 0,
      lastAttemptAt: null,
      error: null,
      status: 'pending',
    });

    // 3. Eager background dispatch if online
    if (isNetworkOnline()) {
      syncOutbox(householdId).catch(() => {});
    }
  }

  async softDeleteExpense(
    householdId: string,
    expenseId: string,
    amount: number,
    month: string,
    type: 'expense' | 'income' = 'expense',
    accountId: string = 'cash',
    affectAccountBalance: boolean = false
  ): Promise<void> {
    const isGuest = householdId === 'guest_demo_household';

    // 1. Mark as deleted in local IndexedDB
    const existing = await localDb.expenses.get(expenseId);
    if (existing) {
      await localDb.expenses.update(expenseId, {
        isDeleted: 1,
        updatedAt: Date.now(),
        syncStatus: isGuest ? 'synced' : 'pending',
      });
    }

    if (isGuest) return;

    // 2. Queue in Outbox
    await localDb.outbox.add({
      mutationId: generateLocalId('mut'),
      householdId,
      type: 'delete',
      payload: {
        expenseId,
        amount,
        month,
        expType: type,
        accountId,
        affectAccountBalance,
      },
      createdAt: Date.now(),
      attempts: 0,
      lastAttemptAt: null,
      error: null,
      status: 'pending',
    });

    // 3. Eager background dispatch if online
    if (isNetworkOnline()) {
      syncOutbox(householdId).catch(() => {});
    }
  }

  async restoreExpense(
    householdId: string,
    expenseId: string,
    amount: number,
    month: string,
    type: 'expense' | 'income' = 'expense',
    accountId: string = 'cash',
    affectAccountBalance: boolean = false
  ): Promise<void> {
    const isGuest = householdId === 'guest_demo_household';

    // 1. Mark as active in local IndexedDB
    const existing = await localDb.expenses.get(expenseId);
    if (existing) {
      await localDb.expenses.update(expenseId, {
        isDeleted: 0,
        updatedAt: Date.now(),
        syncStatus: isGuest ? 'synced' : 'pending',
      });
    }

    if (isGuest) return;

    // 2. Queue in Outbox
    await localDb.outbox.add({
      mutationId: generateLocalId('mut'),
      householdId,
      type: 'restore',
      payload: {
        expenseId,
        amount,
        month,
        expType: type,
        accountId,
        affectAccountBalance,
      },
      createdAt: Date.now(),
      attempts: 0,
      lastAttemptAt: null,
      error: null,
      status: 'pending',
    });

    // 3. Eager background dispatch if online
    if (isNetworkOnline()) {
      syncOutbox(householdId).catch(() => {});
    }
  }

  async getExpenses(
    householdId: string,
    months: string[]
  ): Promise<ExpenseDocument[]> {
    if (householdId === 'guest_demo_household') {
      try {
        const localRecords = await localDb.expenses
          .where('householdId')
          .equals(householdId)
          .filter((e) => e.isDeleted === 0 && months.includes(e.month))
          .toArray();
        localRecords.sort((a, b) => b.date - a.date);
        return localRecords.map(toExpenseDocument);
      } catch {
        return [];
      }
    }

    // 1. Query Dexie for instantaneous local results
    try {
      const localRecords = await localDb.expenses
        .where('householdId')
        .equals(householdId)
        .filter((e) => e.isDeleted === 0 && months.includes(e.month))
        .toArray();

      if (localRecords.length > 0) {
        localRecords.sort((a, b) => b.date - a.date);
        const cachedDocs = localRecords.map(toExpenseDocument);

        // Concurrently refresh from remote cloud in background without clobbering pending local writes
        if (isNetworkOnline()) {
          fetchExpenses(householdId, months)
            .then(async (remoteDocs) => {
              const allMonthRecords = await localDb.expenses
                .where('householdId')
                .equals(householdId)
                .filter((e) => months.includes(e.month))
                .toArray();
              const pendingIds = new Set(
                allMonthRecords.filter((r) => r.syncStatus === 'pending').map((r) => r.id)
              );
              const safeRemote = remoteDocs
                .filter((doc) => !pendingIds.has(doc.id))
                .map((doc) => toLocalExpense(doc, 'synced'));
              if (safeRemote.length > 0) {
                await localDb.expenses.bulkPut(safeRemote);
              }
            })
            .catch(() => {});
        }

        return cachedDocs;
      }
    } catch {
      // Fall through to remote fetch if IndexedDB read encounters an issue
    }

    // 2. If no local records exist, fetch from remote and cache to Dexie
    if (isNetworkOnline()) {
      const remoteDocs = await fetchExpenses(householdId, months);
      if (remoteDocs.length > 0) {
        try {
          const records = remoteDocs.map((doc) => toLocalExpense(doc, 'synced'));
          await localDb.expenses.bulkPut(records);
        } catch {
          // Non-critical cache write failure
        }
      }
      return remoteDocs;
    }

    return [];
  }

  async getExpensesByDateRange(
    householdId: string,
    startDate: Date,
    endDate: Date
  ): Promise<ExpenseDocument[]> {
    // For date range reports, if local records exist for the range, use them
    try {
      const startMs = startDate.getTime();
      const endMs = endDate.getTime();

      const localRecords = await localDb.expenses
        .where('householdId')
        .equals(householdId)
        .filter((e) => e.isDeleted === 0 && e.date >= startMs && e.date <= endMs)
        .toArray();

      if (localRecords.length > 0) {
        localRecords.sort((a, b) => b.date - a.date);
        return localRecords.map(toExpenseDocument);
      }
    } catch {
      // Fall through
    }

    if (householdId === 'guest_demo_household') {
      return [];
    }

    return getExpensesByDateRange(householdId, startDate, endDate);
  }

  async syncOutbox(householdId: string): Promise<OutboxSyncResult> {
    return syncOutbox(householdId);
  }
}

export const dexieExpenseRepository = new DexieExpenseRepository();
