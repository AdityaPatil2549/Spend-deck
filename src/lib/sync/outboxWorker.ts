import {
  localDb,
  type OutboxMutationRecord,
  type OutboxMutationType,
} from '@/lib/db/dexie';
import {
  addExpense,
  editExpense,
  softDeleteExpense,
  restoreExpense,
} from '@/lib/expenses';
import { setBudgetAmount, setCategoryBudget } from '@/lib/budget';
import { updateAccountBalance, transferAccountBalances } from '@/lib/accounts';
import type { OutboxSyncResult } from '@/lib/repositories/IExpenseRepository';
import { logger } from '@/lib/telemetry/logger';
import { isTransientNetworkError, withTimeout } from '@/lib/utils/async';
import type { AddExpenseInput, EditExpenseInput } from '@/types/forms';

export const MAX_RETRY_ATTEMPTS = 5;
export const MUTATION_TIMEOUT_MS = 12_000;
const STALE_PROCESSING_MS = 30_000;

const activeSyncLocks = new Map<string, Promise<OutboxSyncResult>>();
const syncingHouseholds = new Set<string>();
const outboxStatusListeners = new Set<(householdId: string) => void>();
const outboxCompletedListeners = new Set<(householdId: string) => void>();

export interface OutboxSyncOptions {
  force?: boolean;
  respectBackoff?: boolean;
  resetAllFailed?: boolean;
}

export interface OutboxStatusSnapshot {
  pendingCount: number;
  failedCount: number;
  isSyncing: boolean;
}

/**
 * Checks if the current runtime environment is connected to the network.
 */
export function isNetworkOnline(): boolean {
  if (typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean') {
    return navigator.onLine;
  }
  return true;
}

export function subscribeOutboxStatus(listener: (householdId: string) => void): () => void {
  outboxStatusListeners.add(listener);
  return () => {
    outboxStatusListeners.delete(listener);
  };
}

export function subscribeOutboxSyncCompleted(
  listener: (householdId: string) => void
): () => void {
  outboxCompletedListeners.add(listener);
  return () => {
    outboxCompletedListeners.delete(listener);
  };
}

export function notifyOutboxChanged(householdId: string): void {
  outboxStatusListeners.forEach((listener) => {
    try {
      listener(householdId);
    } catch {
      // ignore subscriber errors
    }
  });
}

function notifyOutboxSyncCompleted(householdId: string): void {
  outboxCompletedListeners.forEach((listener) => {
    try {
      listener(householdId);
    } catch {
      // ignore subscriber errors
    }
  });
}

function generateMutationId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `mut_${crypto.randomUUID()}`;
  }
  return `mut_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
}

/**
 * Queues a durable mutation into Dexie outbox and triggers background sync when online.
 */
export async function enqueueOutboxMutation(
  householdId: string,
  type: OutboxMutationType,
  payload: Record<string, unknown>,
  triggerImmediateSync: boolean = true
): Promise<void> {
  if (!householdId || householdId === 'guest_demo_household') {
    return;
  }

  await localDb.outbox.add({
    mutationId: generateMutationId(),
    householdId,
    type,
    payload,
    createdAt: Date.now(),
    attempts: 0,
    lastAttemptAt: null,
    error: null,
    status: 'pending',
  });

  notifyOutboxChanged(householdId);

  if (triggerImmediateSync && isNetworkOnline()) {
    void syncOutbox(householdId).catch(() => {});
  }
}

function getMutationExpenseId(mutation: OutboxMutationRecord): string | null {
  const { type, payload } = mutation;
  if (type === 'add') {
    const input = payload.input as AddExpenseInput | undefined;
    return input?.clientId?.trim() || (payload.localId as string | undefined) || null;
  }
  if (type === 'edit') {
    const input = payload.input as EditExpenseInput | undefined;
    return input?.id || null;
  }
  if (type === 'delete' || type === 'restore') {
    return (payload.expenseId as string | undefined) || null;
  }
  return null;
}

function getEntityKey(mutation: OutboxMutationRecord): string | null {
  const expenseId = getMutationExpenseId(mutation);
  if (expenseId) return `expense:${expenseId}`;

  const { type, payload } = mutation;
  if (type === 'budget_amount') {
    return `budget:${String(payload.month ?? '')}`;
  }
  if (type === 'category_budget') {
    return `budget_cat:${String(payload.month ?? '')}:${String(payload.categoryId ?? '')}`;
  }
  if (type === 'account_balance') {
    return `account:${String(payload.accountId ?? '')}`;
  }
  if (type === 'account_transfer') {
    return 'account_transfer';
  }
  return null;
}

async function countActiveMutationsForExpense(
  householdId: string,
  expenseId: string
): Promise<number> {
  const all = await localDb.outbox
    .where('householdId')
    .equals(householdId)
    .filter((item) => {
      if (item.status === 'completed') return false;
      return getMutationExpenseId(item) === expenseId;
    })
    .toArray();
  return all.length;
}

/**
 * Processes the queued mutations in the outbox in strict chronological order
 * protected by an in-memory promise mutex + optional browser Web Lock.
 */
export async function syncOutbox(
  householdId: string,
  options?: OutboxSyncOptions
): Promise<OutboxSyncResult> {
  if (!householdId || householdId === 'guest_demo_household') {
    return { syncedCount: 0, failedCount: 0, errors: [] };
  }

  const existingPromise = activeSyncLocks.get(householdId);
  if (existingPromise) {
    return existingPromise;
  }

  const runWorker = async (): Promise<OutboxSyncResult> => {
    if (typeof navigator !== 'undefined' && 'locks' in navigator && navigator.locks) {
      return await navigator.locks.request(`spendwise_outbox_${householdId}`, () =>
        drainOutboxQueue(householdId, options)
      );
    }
    return await drainOutboxQueue(householdId, options);
  };

  const lockPromise = runWorker().finally(() => {
    activeSyncLocks.delete(householdId);
  });

  activeSyncLocks.set(householdId, lockPromise);
  return lockPromise;
}

export async function retryFailedOutbox(householdId: string): Promise<OutboxSyncResult> {
  return syncOutbox(householdId, { force: true, resetAllFailed: true });
}

async function drainOutboxQueue(
  householdId: string,
  options?: OutboxSyncOptions
): Promise<OutboxSyncResult> {
  if (!isNetworkOnline()) {
    return {
      syncedCount: 0,
      failedCount: 0,
      errors: ['Device is currently offline; synchronization deferred.'],
    };
  }

  const result: OutboxSyncResult = {
    syncedCount: 0,
    failedCount: 0,
    errors: [],
  };

  syncingHouseholds.add(householdId);
  notifyOutboxChanged(householdId);

  try {
    const now = Date.now();
    const allForHousehold = await localDb.outbox
      .where('householdId')
      .equals(householdId)
      .toArray();

    for (const item of allForHousehold) {
      if (!item.id) continue;

      // Recover any stale 'processing' items (e.g. crashed tab or previous timeout)
      if (
        item.status === 'processing' &&
        now - (item.lastAttemptAt ?? item.createdAt) > STALE_PROCESSING_MS
      ) {
        await localDb.outbox.update(item.id, { status: 'pending' });
        continue;
      }

      // Auto-recover transient network failures when reconnecting or retrying manually
      if (
        item.status === 'failed' &&
        (options?.resetAllFailed || (options?.force && isTransientNetworkError(item.error ?? '')))
      ) {
        await localDb.outbox.update(item.id, {
          status: 'pending',
          attempts: 0,
          error: null,
        });
      }
    }

    const pendingMutations = await localDb.outbox
      .where('householdId')
      .equals(householdId)
      .filter((item) => item.status === 'pending' && item.attempts < MAX_RETRY_ATTEMPTS)
      .sortBy('createdAt');

    if (pendingMutations.length === 0) {
      return result;
    }

    const blockedEntityKeys = new Set<string>();

    for (const mutation of pendingMutations) {
      if (!mutation.id) continue;

      if (!isNetworkOnline()) {
        break;
      }

      const entityKey = getEntityKey(mutation);
      if (entityKey && blockedEntityKeys.has(entityKey)) {
        continue;
      }

      if (
        options?.respectBackoff &&
        !options.force &&
        mutation.attempts > 0 &&
        mutation.lastAttemptAt
      ) {
        const backoffMs = Math.min(60_000, 1_500 * Math.pow(2, mutation.attempts - 1));
        if (Date.now() - mutation.lastAttemptAt < backoffMs) {
          if (entityKey) blockedEntityKeys.add(entityKey);
          continue;
        }
      }

      // Cancel out an un-synced 'failed' add + offline 'delete' locally without resurrecting
      const expenseId = getMutationExpenseId(mutation);
      if (mutation.type === 'delete' && expenseId) {
        const unSyncedFailedAdds = await localDb.outbox
          .where('householdId')
          .equals(householdId)
          .filter(
            (item) =>
              item.id !== mutation.id &&
              item.type === 'add' &&
              item.status === 'failed' &&
              getMutationExpenseId(item) === expenseId
          )
          .toArray();

        if (unSyncedFailedAdds.length > 0) {
          for (const addMut of unSyncedFailedAdds) {
            if (addMut.id) await localDb.outbox.delete(addMut.id);
          }
          await localDb.outbox.delete(mutation.id);
          const localExp = await localDb.expenses.get(expenseId);
          if (localExp) {
            await localDb.expenses.update(expenseId, {
              isDeleted: 1,
              syncStatus: 'synced',
            });
          }
          result.syncedCount += 1;
          notifyOutboxChanged(householdId);
          continue;
        }
      }

      await localDb.outbox.update(mutation.id, {
        status: 'processing',
        lastAttemptAt: Date.now(),
      });

      try {
        const resolvedExpenseId = await withTimeout(
          executeMutation(mutation),
          MUTATION_TIMEOUT_MS,
          `Outbox ${mutation.type} timed out after ${MUTATION_TIMEOUT_MS}ms`
        );

        await localDb.outbox.delete(mutation.id);

        if (resolvedExpenseId) {
          const remainingForEntity = await countActiveMutationsForExpense(
            householdId,
            resolvedExpenseId
          );
          if (remainingForEntity === 0) {
            const localExp = await localDb.expenses.get(resolvedExpenseId);
            if (localExp) {
              await localDb.expenses.update(resolvedExpenseId, {
                ...(mutation.type === 'delete'
                  ? { isDeleted: 1 }
                  : mutation.type === 'restore'
                    ? { isDeleted: 0 }
                    : {}),
                syncStatus: 'synced',
              });
            }
          }
        }

        result.syncedCount += 1;
        notifyOutboxChanged(householdId);
      } catch (err) {
        const errorMsg = err instanceof Error ? err.message : String(err);
        const newAttempts = mutation.attempts + 1;
        const finalStatus = newAttempts >= MAX_RETRY_ATTEMPTS ? 'failed' : 'pending';

        await localDb.outbox.update(mutation.id, {
          status: finalStatus,
          attempts: newAttempts,
          error: errorMsg,
        });

        if (finalStatus === 'failed' && expenseId) {
          const localExp = await localDb.expenses.get(expenseId);
          if (localExp) {
            await localDb.expenses.update(expenseId, { syncStatus: 'failed' });
          }
        }

        if (entityKey) {
          blockedEntityKeys.add(entityKey);
        }

        result.failedCount += 1;
        result.errors.push(`Mutation ${mutation.mutationId} (${mutation.type}): ${errorMsg}`);

        logger.error('Outbox sync mutation failed', {
          mutationId: mutation.mutationId,
          type: mutation.type,
          attempts: newAttempts,
          error: errorMsg,
        });

        notifyOutboxChanged(householdId);
      }
    }
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    result.errors.push(`Outbox processing failed: ${errorMsg}`);
    logger.error('Fatal outbox processing exception', { error: errorMsg });
  } finally {
    syncingHouseholds.delete(householdId);
    notifyOutboxChanged(householdId);
    if (result.syncedCount > 0) {
      notifyOutboxSyncCompleted(householdId);
    }
  }

  return result;
}

/**
 * Executes a single outbox mutation against Firestore and returns the canonical
 * expense ID (for expense mutations) without prematurely clearing `syncStatus`.
 */
async function executeMutation(mutation: OutboxMutationRecord): Promise<string | null> {
  const { householdId, type, payload } = mutation;

  switch (type) {
    case 'add': {
      const { userId, input, localId } = payload as {
        userId: string;
        input: AddExpenseInput;
        localId?: string;
      };

      const targetInput: AddExpenseInput =
        localId && !input.clientId ? { ...input, clientId: localId } : input;
      const remoteExpense = await addExpense(householdId, userId, targetInput);

      if (localId && localId !== remoteExpense.id) {
        const existingLocal = await localDb.expenses.get(localId);
        if (existingLocal) {
          await localDb.expenses.delete(localId);
          const { id: _oldId, ...rest } = existingLocal;
          void _oldId;
          await localDb.expenses.put({
            ...rest,
            id: remoteExpense.id,
          });
        }
      }

      const existing = await localDb.expenses.get(remoteExpense.id);
      if (!existing) {
        await localDb.expenses.put({
          id: remoteExpense.id,
          householdId,
          amount: remoteExpense.amount,
          categoryId: remoteExpense.categoryId,
          note: remoteExpense.note,
          date: remoteExpense.date.toMillis(),
          month: remoteExpense.month,
          isDeleted: 0,
          type: remoteExpense.type || 'expense',
          accountId: remoteExpense.accountId || (remoteExpense.fromSavings ? 'savings' : 'cash'),
          affectAccountBalance: remoteExpense.affectAccountBalance ? 1 : 0,
          fromSavings: remoteExpense.fromSavings ? 1 : 0,
          createdBy: remoteExpense.createdBy || userId,
          createdAt: remoteExpense.createdAt.toMillis(),
          updatedAt: null,
          syncStatus: 'pending',
        });
      }
      return remoteExpense.id;
    }

    case 'edit': {
      const {
        input,
        previousAmount,
        previousMonth,
        previousType,
        previousAccountId,
        previousAffectAccountBalance,
        previousFromSavings,
      } = payload as {
        input: EditExpenseInput;
        previousAmount: number;
        previousMonth: string;
        previousType?: 'expense' | 'income';
        previousAccountId?: string;
        previousAffectAccountBalance?: boolean;
        previousFromSavings?: boolean;
      };

      await editExpense(
        householdId,
        input,
        previousAmount,
        previousMonth,
        previousType,
        previousAccountId,
        previousAffectAccountBalance,
        previousFromSavings
      );
      return input.id;
    }

    case 'delete': {
      const { expenseId, amount, month, expType, accountId, affectAccountBalance, fromSavings } =
        payload as {
          expenseId: string;
          amount: number;
          month: string;
          expType?: 'expense' | 'income';
          accountId?: string;
          affectAccountBalance?: boolean;
          fromSavings?: boolean;
        };

      await softDeleteExpense(
        householdId,
        expenseId,
        amount,
        month,
        expType,
        accountId,
        affectAccountBalance,
        fromSavings
      );
      return expenseId;
    }

    case 'restore': {
      const { expenseId, amount, month, expType, accountId, affectAccountBalance, fromSavings } =
        payload as {
          expenseId: string;
          amount: number;
          month: string;
          expType?: 'expense' | 'income';
          accountId?: string;
          affectAccountBalance?: boolean;
          fromSavings?: boolean;
        };

      await restoreExpense(
        householdId,
        expenseId,
        amount,
        month,
        expType,
        accountId,
        affectAccountBalance,
        fromSavings
      );
      return expenseId;
    }

    case 'budget_amount': {
      const { budgetAmount, month } = payload as { budgetAmount: number; month: string };
      await setBudgetAmount(householdId, budgetAmount, month);
      return null;
    }

    case 'category_budget': {
      const { categoryId, amount, month } = payload as {
        categoryId: string;
        amount: number;
        month: string;
      };
      await setCategoryBudget(householdId, categoryId, amount, month);
      return null;
    }

    case 'account_balance': {
      const { accountId, amountChange } = payload as {
        accountId: string;
        amountChange: number;
      };
      await updateAccountBalance(householdId, accountId, amountChange);
      return null;
    }

    case 'account_transfer': {
      const { sourceAccountId, targetAccountId, amount } = payload as {
        sourceAccountId: string;
        targetAccountId: string;
        amount: number;
      };
      await transferAccountBalances(householdId, sourceAccountId, targetAccountId, amount);
      return null;
    }

    default:
      throw new Error(`Unknown outbox mutation type: ${type}`);
  }
}

/**
 * Returns the count of pending outbox items awaiting sync for a household.
 */
export async function getPendingOutboxCount(householdId: string): Promise<number> {
  try {
    return await localDb.outbox
      .where('householdId')
      .equals(householdId)
      .filter((m) => m.status === 'pending' || m.status === 'processing')
      .count();
  } catch {
    return 0;
  }
}

export async function getOutboxStatus(householdId: string): Promise<OutboxStatusSnapshot> {
  if (!householdId || householdId === 'guest_demo_household') {
    return { pendingCount: 0, failedCount: 0, isSyncing: false };
  }

  try {
    const items = await localDb.outbox.where('householdId').equals(householdId).toArray();
    let pendingCount = 0;
    let failedCount = 0;
    for (const item of items) {
      if (item.status === 'pending' || item.status === 'processing') {
        pendingCount += 1;
      } else if (item.status === 'failed') {
        failedCount += 1;
      }
    }
    return {
      pendingCount,
      failedCount,
      isSyncing: syncingHouseholds.has(householdId),
    };
  } catch {
    return {
      pendingCount: 0,
      failedCount: 0,
      isSyncing: syncingHouseholds.has(householdId),
    };
  }
}

export async function hasPendingBudgetMutation(
  householdId: string,
  month: string
): Promise<boolean> {
  try {
    const count = await localDb.outbox
      .where('householdId')
      .equals(householdId)
      .filter(
        (m) =>
          (m.status === 'pending' || m.status === 'processing' || m.status === 'failed') &&
          ((m.type === 'budget_amount' || m.type === 'category_budget') &&
            m.payload?.month === month)
      )
      .count();
    return count > 0;
  } catch {
    return false;
  }
}

export async function hasPendingAccountMutation(householdId: string): Promise<boolean> {
  try {
    const count = await localDb.outbox
      .where('householdId')
      .equals(householdId)
      .filter(
        (m) =>
          (m.status === 'pending' || m.status === 'processing' || m.status === 'failed') &&
          (m.type === 'account_balance' ||
            m.type === 'account_transfer' ||
            ((m.type === 'add' || m.type === 'edit' || m.type === 'delete' || m.type === 'restore') &&
              Boolean(
                (m.payload?.input as { affectAccountBalance?: boolean; fromSavings?: boolean } | undefined)
                  ?.affectAccountBalance ||
                  (m.payload?.input as { fromSavings?: boolean } | undefined)?.fromSavings ||
                  m.payload?.affectAccountBalance ||
                  m.payload?.fromSavings
              )))
      )
      .count();
    return count > 0;
  } catch {
    return false;
  }
}

/**
 * Subscribes to browser online events and visibility changes to flush outbox mutations.
 * Returns an unsubscription callback to prevent memory leaks.
 */
export function startOutboxSyncListener(householdId: string): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }

  const triggerHeartbeatSync = () => {
    if (isNetworkOnline()) {
      syncOutbox(householdId, { respectBackoff: true }).catch((err) => {
        logger.error('Background outbox trigger failed', { error: String(err) });
      });
    }
  };

  const triggerOnlineSync = () => {
    if (isNetworkOnline()) {
      syncOutbox(householdId, { force: true }).catch((err) => {
        logger.error('Online outbox reconnect sync failed', { error: String(err) });
      });
    }
  };

  const handleVisibilityChange = () => {
    if (document.visibilityState === 'visible') {
      triggerHeartbeatSync();
    }
  };

  window.addEventListener('online', triggerOnlineSync);
  document.addEventListener('visibilitychange', handleVisibilityChange);

  const intervalId = window.setInterval(triggerHeartbeatSync, 45_000);

  // Initial trigger if online
  triggerOnlineSync();

  return () => {
    window.removeEventListener('online', triggerOnlineSync);
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    window.clearInterval(intervalId);
  };
}
