'use client';

import { useEffect, useRef, useState } from 'react';
import { query, where, onSnapshot, Unsubscribe } from 'firebase/firestore';
import { expensesColRef } from '@/lib/firebase/firestore';
import { useStore } from '@/store';
import { chunkMonths } from '@/lib/expenses/activityPagination';
import type { ExpenseDocument } from '@/types/firestore';
import { useQueryClient } from '@tanstack/react-query';
import { getExpensesQueryKey } from '@/hooks/queries/useExpensesQuery';
import { localDb, toLocalExpense, toExpenseDocument } from '@/lib/db/dexie';
import { subscribeOutboxSyncCompleted } from '@/lib/sync/outboxWorker';
import { logger } from '@/lib/telemetry/logger';

/**
 * useExpensesListener — Canonical local-first + real-time Firestore listener for expenses.
 * Hydrates immediately from Dexie, subscribes to Firestore shards without overwriting pending
 * local outbox mutations, removes remotely soft-deleted synced records, and syncs Query + Zustand.
 */
export const useExpensesListener = (householdId: string | null, months: string[]): void => {
  const { setExpenses, setExpensesLoading } = useStore();
  const queryClient = useQueryClient();
  const unsubscribesRef = useRef<Unsubscribe[]>([]);
  const [reconnectTick, setReconnectTick] = useState(0);
  const monthChunks = chunkMonths(months);
  const monthsKey = monthChunks.flat().join(',');

  useEffect(() => {
    if (typeof window === 'undefined' || !householdId || householdId === 'guest_demo_household') {
      return;
    }
    const triggerReconnect = () => setReconnectTick((t) => t + 1);
    window.addEventListener('online', triggerReconnect);
    const unsubSync = subscribeOutboxSyncCompleted((syncedHousehold) => {
      if (syncedHousehold === householdId) {
        triggerReconnect();
      }
    });
    return () => {
      window.removeEventListener('online', triggerReconnect);
      unsubSync();
    };
  }, [householdId]);

  useEffect(() => {
    if (!householdId || !monthsKey) {
      setExpenses([]);
      setExpensesLoading(false);
      return;
    }

    const uniqueMonths = monthsKey.split(',').filter(Boolean);
    const uniqueMonthSet = new Set(uniqueMonths);
    const queryKey = getExpensesQueryKey(householdId, uniqueMonths);

    if (householdId === 'guest_demo_household') {
      let cancelledGuest = false;
      setExpensesLoading(true);
      if (typeof window !== 'undefined') {
        localDb.expenses
          .where('householdId')
          .equals(householdId)
          .filter((e) => e.isDeleted === 0 && uniqueMonthSet.has(e.month))
          .toArray()
          .then((localRecords) => {
            if (cancelledGuest) return;
            localRecords.sort((a, b) => b.date - a.date);
            const localDocs = localRecords.map(toExpenseDocument);
            queryClient.setQueryData(queryKey, localDocs);
            setExpenses(localDocs);
            setExpensesLoading(false);
          })
          .catch(() => {
            if (!cancelledGuest) setExpensesLoading(false);
          });
      } else {
        setExpensesLoading(false);
      }
      return () => {
        cancelledGuest = true;
      };
    }

    setExpensesLoading(true);
    let cancelled = false;
    const chunks = chunkMonths(uniqueMonths);

    // 1. Instant local Dexie hydration so offline startups with memoryLocalCache render immediately
    if (typeof window !== 'undefined') {
      localDb.expenses
        .where('householdId')
        .equals(householdId)
        .filter((e) => e.isDeleted === 0 && uniqueMonthSet.has(e.month))
        .toArray()
        .then((localRecords) => {
          if (cancelled || localRecords.length === 0) return;
          localRecords.sort((a, b) => b.date - a.date);
          const localDocs = localRecords.map(toExpenseDocument);
          queryClient.setQueryData(queryKey, localDocs);
          setExpenses(localDocs);
          setExpensesLoading(false);
        })
        .catch(() => {});
    }

    // 2. Kill orphaned listeners before spawning chunked connections
    if (unsubscribesRef.current.length > 0) {
      unsubscribesRef.current.forEach((unsub) => unsub());
      unsubscribesRef.current = [];
    }

    const chunkRemoteMap = new Map<number, ExpenseDocument[]>();
    const settledChunks = new Set<number>();

    const mergeNonBrowserChunks = () => {
      const mergedById = new Map<string, ExpenseDocument>();
      chunkRemoteMap.forEach((docs) => {
        for (const doc of docs) {
          mergedById.set(doc.id, doc);
        }
      });
      return Array.from(mergedById.values()).sort(
        (a, b) => b.date.toMillis() - a.date.toMillis()
      );
    };

    unsubscribesRef.current = chunks.map((chunk, chunkIndex) => {
      const chunkMonthSet = new Set(chunk);
      const q = query(expensesColRef(householdId), where('month', 'in', chunk));

      return onSnapshot(
        q,
        async (snap) => {
          if (cancelled) return;

          const remoteChunkExpenses: ExpenseDocument[] = snap.docs
            .map((d) => ({ ...d.data(), id: d.id, householdId } as ExpenseDocument))
            .filter((e) => !e.isDeleted);

          if (typeof window === 'undefined') {
            chunkRemoteMap.set(chunkIndex, remoteChunkExpenses);
            settledChunks.add(chunkIndex);
            const sorted = mergeNonBrowserChunks();
            queryClient.setQueryData(queryKey, sorted);
            setExpenses(sorted);
            if (settledChunks.size >= chunks.length) {
              setExpensesLoading(false);
            }
            return;
          }

          try {
            const existingChunkLocal = await localDb.expenses
              .where('householdId')
              .equals(householdId)
              .filter((r) => chunkMonthSet.has(r.month))
              .toArray();

            const preserveOfflineCache =
              snap.metadata.fromCache &&
              remoteChunkExpenses.length === 0 &&
              existingChunkLocal.length > 0;

            if (!preserveOfflineCache) {
              const pendingMap = new Map(
                existingChunkLocal
                  .filter((r) => r.syncStatus === 'pending' || r.syncStatus === 'failed')
                  .map((r) => [r.id, r])
              );
              const remoteIds = new Set(remoteChunkExpenses.map((e) => e.id));

              // Remove synced local items only when confirmed by an authoritative server snapshot
              if (!snap.metadata.fromCache) {
                const staleSyncedIds = existingChunkLocal
                  .filter((r) => r.syncStatus === 'synced' && !remoteIds.has(r.id))
                  .map((r) => r.id);
                if (staleSyncedIds.length > 0) {
                  await localDb.expenses.bulkDelete(staleSyncedIds);
                }
              }

              // Only persist remote docs that do not have a pending local mutation
              const recordsToPut = remoteChunkExpenses
                .filter((doc) => !pendingMap.has(doc.id))
                .map((doc) => toLocalExpense(doc, 'synced'));
              if (recordsToPut.length > 0) {
                await localDb.expenses.bulkPut(recordsToPut);
              }
            }

            // Reconstruct merged canonical active view across all loaded months
            const allLoadedLocal = await localDb.expenses
              .where('householdId')
              .equals(householdId)
              .filter((r) => r.isDeleted === 0 && uniqueMonthSet.has(r.month))
              .toArray();

            allLoadedLocal.sort((a, b) => b.date - a.date);
            const dedupedLocal = Array.from(
              new Map(allLoadedLocal.map((item) => [item.id, item])).values()
            );
            const merged = dedupedLocal.map(toExpenseDocument);
            settledChunks.add(chunkIndex);

            if (!cancelled) {
              queryClient.setQueryData(queryKey, merged);
              setExpenses(merged);
              if (settledChunks.size >= chunks.length) {
                setExpensesLoading(false);
              }
            }
          } catch (err) {
            logger.error('[useExpensesListener] Local reconciliation error', err);
            chunkRemoteMap.set(chunkIndex, remoteChunkExpenses);
            settledChunks.add(chunkIndex);
            const sorted = mergeNonBrowserChunks();
            if (!cancelled) {
              queryClient.setQueryData(queryKey, sorted);
              setExpenses(sorted);
              if (settledChunks.size >= chunks.length) {
                setExpensesLoading(false);
              }
            }
          }
        },
        (error) => {
          logger.error('[useExpensesListener]', error);
          settledChunks.add(chunkIndex);
          if (settledChunks.size >= chunks.length) {
            setExpensesLoading(false);
          }
        }
      );
    });

    return () => {
      cancelled = true;
      unsubscribesRef.current.forEach((unsub) => unsub());
      unsubscribesRef.current = [];
    };
  }, [householdId, monthsKey, reconnectTick, setExpenses, setExpensesLoading, queryClient]);
};
