import { Timestamp } from 'firebase/firestore';
import {
  localDb,
  toLocalExpense,
  toExpenseDocument,
  type LocalExpenseRecord,
} from '@/lib/db/dexie';
import { syncOutbox, isNetworkOnline } from '@/lib/sync/outboxWorker';
import { fetchExpenses } from '@/hooks/queries/useExpensesQuery';
import { parseExpenseDate, getExpensesByDateRange } from '@/lib/expenses';
import { getLocalMonthString } from '@/lib/date-sharding';
import { withTimeout } from '@/lib/utils/async';
import type {
  IExpenseRepository,
  OutboxSyncResult,
} from './IExpenseRepository';
import type { ExpenseDocument } from '@/types/firestore';
import type { AddExpenseInput, EditExpenseInput } from '@/types/forms';

function notifyOutboxQueued(householdId: string): void {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(
      new CustomEvent('spenddeck:outbox-changed', { detail: { householdId } })
    );
  }
}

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

    const isFromSavings = Boolean(input.fromSavings) && input.type !== 'income';
    const shouldAffectAccount = isFromSavings || Boolean(input.affectAccountBalance);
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
      accountId: input.accountId || (isFromSavings ? 'savings' : 'bank'),
      ...(shouldAffectAccount ? { affectAccountBalance: true } : {}),
      ...(isFromSavings ? { fromSavings: true } : {}),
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
    notifyOutboxQueued(householdId);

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
    previousAffectAccountBalance: boolean = false,
    previousFromSavings: boolean = false
  ): Promise<void> {
    const parsedDate = parseExpenseDate(input.date);
    const month = getLocalMonthString(parsedDate);
    const isFromSavings = Boolean(input.fromSavings) && input.type !== 'income';
    const shouldAffectAccount = isFromSavings || Boolean(input.affectAccountBalance);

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
        accountId: input.accountId || (isFromSavings ? 'savings' : 'cash'),
        affectAccountBalance: shouldAffectAccount ? 1 : 0,
        fromSavings: isFromSavings ? 1 : 0,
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
        previousFromSavings,
      },
      createdAt: Date.now(),
      attempts: 0,
      lastAttemptAt: null,
      error: null,
      status: 'pending',
    });
    notifyOutboxQueued(householdId);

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
    affectAccountBalance: boolean = false,
    fromSavings: boolean = false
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
        fromSavings,
      },
      createdAt: Date.now(),
      attempts: 0,
      lastAttemptAt: null,
      error: null,
      status: 'pending',
    });
    notifyOutboxQueued(householdId);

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
    affectAccountBalance: boolean = false,
    fromSavings: boolean = false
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
        fromSavings,
      },
      createdAt: Date.now(),
      attempts: 0,
      lastAttemptAt: null,
      error: null,
      status: 'pending',
    });
    notifyOutboxQueued(householdId);

    // 3. Eager background dispatch if online
    if (isNetworkOnline()) {
      syncOutbox(householdId).catch(() => {});
    }
  }

  async getExpenses(
    householdId: string,
    months: string[]
  ): Promise<ExpenseDocument[]> {
    const uniqueMonths = Array.from(new Set(months.filter(Boolean)));
    if (uniqueMonths.length === 0) return [];
    const monthSet = new Set(uniqueMonths);

    if (householdId === 'guest_demo_household') {
      try {
        const localRecords = await localDb.expenses
          .where('householdId')
          .equals(householdId)
          .filter((e) => e.isDeleted === 0 && monthSet.has(e.month))
          .toArray();
        localRecords.sort((a, b) => b.date - a.date);
        return localRecords.map(toExpenseDocument);
      } catch {
        return [];
      }
    }

    let allMonthRecords: LocalExpenseRecord[] = [];
    try {
      allMonthRecords = await localDb.expenses
        .where('householdId')
        .equals(householdId)
        .filter((e) => monthSet.has(e.month))
        .toArray();
    } catch {
      allMonthRecords = [];
    }

    // When online, await remote fetch across ALL requested months so uncached historical
    // months in multi-month/custom exports are never omitted by partial local cache.
    if (isNetworkOnline()) {
      try {
        const remoteDocs = await withTimeout(
          fetchExpenses(householdId, uniqueMonths),
          8_000,
          'Remote expenses fetch timed out'
        );
        const pendingMap = new Map(
          allMonthRecords
            .filter((r) => r.syncStatus === 'pending' || r.syncStatus === 'failed')
            .map((r) => [r.id, r])
        );
        const safeRemote = remoteDocs
          .filter((doc) => !pendingMap.has(doc.id))
          .map((doc) => toLocalExpense(doc, 'synced'));

        if (safeRemote.length > 0) {
          try {
            await localDb.expenses.bulkPut(safeRemote);
          } catch {
            // Non-critical cache write failure
          }
        }

        const mergedMap = new Map<string, ExpenseDocument>();
        for (const doc of remoteDocs) {
          if (!pendingMap.has(doc.id) && !doc.isDeleted) {
            mergedMap.set(doc.id, doc);
          }
        }
        pendingMap.forEach((record) => {
          if (record.isDeleted === 0) {
            mergedMap.set(record.id, toExpenseDocument(record));
          }
        });

        return Array.from(mergedMap.values()).sort(
          (a, b) => b.date.toMillis() - a.date.toMillis()
        );
      } catch {
        // Fall back cleanly to local cached records if remote fetch fails
      }
    }

    const activeLocal = allMonthRecords.filter((e) => e.isDeleted === 0);
    activeLocal.sort((a, b) => b.date - a.date);
    return activeLocal.map(toExpenseDocument);
  }

  async getExpensesByDateRange(
    householdId: string,
    startDate: Date,
    endDate: Date
  ): Promise<ExpenseDocument[]> {
    const startMs = startDate.getTime();
    const endMs = endDate.getTime();

    let localRangeRecords: LocalExpenseRecord[] = [];
    try {
      localRangeRecords = await localDb.expenses
        .where('householdId')
        .equals(householdId)
        .filter((e) => e.date >= startMs && e.date <= endMs)
        .toArray();
    } catch {
      localRangeRecords = [];
    }

    if (householdId === 'guest_demo_household') {
      const activeGuest = localRangeRecords.filter((e) => e.isDeleted === 0);
      activeGuest.sort((a, b) => b.date - a.date);
      return activeGuest.map(toExpenseDocument);
    }

    if (isNetworkOnline()) {
      try {
        const remoteDocs = await withTimeout(
          getExpensesByDateRange(householdId, startDate, endDate),
          8_000,
          'Remote range fetch timed out'
        );
        const pendingMap = new Map(
          localRangeRecords
            .filter((r) => r.syncStatus === 'pending' || r.syncStatus === 'failed')
            .map((r) => [r.id, r])
        );
        const mergedMap = new Map<string, ExpenseDocument>();

        for (const doc of remoteDocs) {
          if (!pendingMap.has(doc.id) && !doc.isDeleted) {
            mergedMap.set(doc.id, doc);
          }
        }
        pendingMap.forEach((record) => {
          if (record.isDeleted === 0) {
            mergedMap.set(record.id, toExpenseDocument(record));
          }
        });

        return Array.from(mergedMap.values()).sort(
          (a, b) => b.date.toMillis() - a.date.toMillis()
        );
      } catch {
        // Fall back to local cache
      }
    }

    const activeLocal = localRangeRecords.filter((e) => e.isDeleted === 0);
    activeLocal.sort((a, b) => b.date - a.date);
    return activeLocal.map(toExpenseDocument);
  }

  async syncOutbox(householdId: string): Promise<OutboxSyncResult> {
    return syncOutbox(householdId);
  }
}

export const dexieExpenseRepository = new DexieExpenseRepository();
