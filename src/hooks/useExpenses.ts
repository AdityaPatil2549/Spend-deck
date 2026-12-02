'use client';

import { useEffect, useRef } from 'react';
import { query, where, onSnapshot, Unsubscribe } from 'firebase/firestore';
import { expensesColRef } from '@/lib/firebase/firestore';
import { useStore } from '@/store';
import { EXPENSES_PAGE_SIZE } from '@/config/constants';
import type { ExpenseDocument } from '@/types/firestore';
import { useQueryClient } from '@tanstack/react-query';
import { getExpensesQueryKey } from '@/hooks/queries/useExpensesQuery';
import { localDb, toLocalExpense, toExpenseDocument } from '@/lib/db/dexie';
import { logger } from '@/lib/telemetry/logger';

/**
 * useExpensesListener — Canonical local-first + real-time Firestore listener for expenses.
 * Hydrates immediately from Dexie, subscribes to Firestore shards without overwriting pending
 * local outbox mutations, removes remotely soft-deleted synced records, and syncs Query + Zustand.
 */
export const useExpensesListener = (householdId: string | null, months: string[]): void => {
  const { setExpenses, setExpensesLoading } = useStore();
  const queryClient = useQueryClient();
  const unsubscribeRef = useRef<Unsubscribe | null>(null);
  const monthsKey = Array.from(new Set(months)).sort().slice(0, 10).join(',');

  useEffect(() => {
    if (!householdId || !monthsKey) {
      setExpenses([]);
      setExpensesLoading(false);
      return;
    }

    if (householdId === 'guest_demo_household') {
      const uniqueMonths = monthsKey.split(',');
      const queryKey = getExpensesQueryKey(householdId, uniqueMonths);
      let cancelledGuest = false;
      if (typeof window !== 'undefined') {
        localDb.expenses
          .where('householdId')
          .equals(householdId)
          .filter((e) => e.isDeleted === 0 && uniqueMonths.includes(e.month))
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
    const uniqueMonths = monthsKey.split(',');
    const queryKey = getExpensesQueryKey(householdId, uniqueMonths);

    // 1. Instant local Dexie hydration so offline startups with memoryLocalCache render immediately
    if (typeof window !== 'undefined') {
      localDb.expenses
        .where('householdId')
        .equals(householdId)
        .filter((e) => e.isDeleted === 0 && uniqueMonths.includes(e.month))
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

    // 2. Kill orphaned listeners before spawning a new connection
    if (unsubscribeRef.current) {
      unsubscribeRef.current();
      unsubscribeRef.current = null;
    }

    const q = query(
      expensesColRef(householdId),
      where('month', 'in', uniqueMonths)
    );

    unsubscribeRef.current = onSnapshot(
      q,
      async (snap) => {
        if (cancelled) return;

        const remoteExpenses: ExpenseDocument[] = snap.docs
          .map((d) => ({ ...d.data(), id: d.id, householdId } as ExpenseDocument))
          .filter((e) => !e.isDeleted);

        if (typeof window === 'undefined') {
          const sorted = remoteExpenses
            .sort((a, b) => b.date.toMillis() - a.date.toMillis())
            .slice(0, EXPENSES_PAGE_SIZE * uniqueMonths.length);
          queryClient.setQueryData(queryKey, sorted);
          setExpenses(sorted);
          setExpensesLoading(false);
          return;
        }

        try {
          const existingLocal = await localDb.expenses
            .where('householdId')
            .equals(householdId)
            .filter((r) => uniqueMonths.includes(r.month))
            .toArray();

          // With memoryLocalCache, an offline startup emits an empty fromCache snapshot;
          // never delete cached Dexie expenses until an authoritative server snapshot arrives.
          if (snap.metadata.fromCache && remoteExpenses.length === 0 && existingLocal.length > 0) {
            const preserved = existingLocal
              .filter((r) => r.isDeleted === 0)
              .map(toExpenseDocument)
              .sort((a, b) => b.date.toMillis() - a.date.toMillis())
              .slice(0, EXPENSES_PAGE_SIZE * uniqueMonths.length);
            if (!cancelled) {
              queryClient.setQueryData(queryKey, preserved);
              setExpenses(preserved);
              setExpensesLoading(false);
            }
            return;
          }

          const pendingMap = new Map(
            existingLocal.filter((r) => r.syncStatus === 'pending').map((r) => [r.id, r])
          );
          const remoteIds = new Set(remoteExpenses.map((e) => e.id));

          // Remove synced local items only when confirmed by an authoritative server snapshot
          if (!snap.metadata.fromCache) {
            const staleSyncedIds = existingLocal
              .filter((r) => r.syncStatus === 'synced' && !remoteIds.has(r.id))
              .map((r) => r.id);
            if (staleSyncedIds.length > 0) {
              await localDb.expenses.bulkDelete(staleSyncedIds);
            }
          }

          // Only persist remote docs that do not have a pending local mutation
          const recordsToPut = remoteExpenses
            .filter((doc) => !pendingMap.has(doc.id))
            .map((doc) => toLocalExpense(doc, 'synced'));
          if (recordsToPut.length > 0) {
            await localDb.expenses.bulkPut(recordsToPut);
          }

          // Reconstruct merged canonical active view (remote synced + local pending)
          const mergedMap = new Map<string, ExpenseDocument>();
          remoteExpenses.forEach((doc) => {
            if (!pendingMap.has(doc.id)) {
              mergedMap.set(doc.id, doc);
            }
          });
          pendingMap.forEach((record) => {
            if (record.isDeleted === 0) {
              mergedMap.set(record.id, toExpenseDocument(record));
            }
          });

          const merged = Array.from(mergedMap.values())
            .sort((a, b) => b.date.toMillis() - a.date.toMillis())
            .slice(0, EXPENSES_PAGE_SIZE * uniqueMonths.length);

          if (!cancelled) {
            queryClient.setQueryData(queryKey, merged);
            setExpenses(merged);
            setExpensesLoading(false);
          }
        } catch (err) {
          logger.error('[useExpensesListener] Local reconciliation error', err);
          const sorted = remoteExpenses
            .sort((a, b) => b.date.toMillis() - a.date.toMillis())
            .slice(0, EXPENSES_PAGE_SIZE * uniqueMonths.length);
          if (!cancelled) {
            queryClient.setQueryData(queryKey, sorted);
            setExpenses(sorted);
            setExpensesLoading(false);
          }
        }
      },
      (error) => {
        logger.error('[useExpensesListener]', error);
        setExpensesLoading(false);
      }
    );

    return () => {
      cancelled = true;
      if (unsubscribeRef.current) {
        unsubscribeRef.current();
        unsubscribeRef.current = null;
      }
    };
  }, [householdId, monthsKey, setExpenses, setExpensesLoading, queryClient]);
};
