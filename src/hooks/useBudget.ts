'use client';

import { useEffect, useState } from 'react';
import { onSnapshot } from 'firebase/firestore';
import { budgetDocRef } from '@/lib/firebase/firestore';
import { readCachedBudget, writeCachedBudget } from '@/lib/budget/cache';
import {
  hasPendingBudgetMutation,
  subscribeOutboxSyncCompleted,
} from '@/lib/sync/outboxWorker';
import { useStore } from '@/store';
import type { BudgetDocument } from '@/types/firestore';

/**
 * useBudgetListener — Real-time Firestore listener for the budget document
 * backed by persistent local cache across reloads, offline startups, and reconnects.
 */
export const useBudgetListener = (householdId: string | null, month: string): void => {
  const { setBudget, setBudgetLoading } = useStore();
  const [reconnectTick, setReconnectTick] = useState(0);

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
    if (!householdId) {
      setBudget(null);
      setBudgetLoading(false);
      return;
    }

    if (householdId === 'guest_demo_household') {
      setBudgetLoading(false);
      return;
    }

    const cachedBudget = readCachedBudget(householdId, month);
    if (cachedBudget) {
      setBudget(cachedBudget);
      setBudgetLoading(false);
    } else {
      setBudgetLoading(true);
    }

    let cancelled = false;
    const ref = budgetDocRef(householdId, month);
    const unsubscribe = onSnapshot(
      ref,
      async (snap) => {
        if (cancelled) return;
        const hasPending = await hasPendingBudgetMutation(householdId, month);
        if (cancelled) return;

        if (snap.exists()) {
          if (hasPending) {
            setBudgetLoading(false);
            return;
          }
          const remoteBudget = { ...snap.data(), id: snap.id } as BudgetDocument;
          setBudget(remoteBudget);
          writeCachedBudget(householdId, month, remoteBudget);
        } else if (!snap.metadata.fromCache && !hasPending) {
          setBudget(null);
          writeCachedBudget(householdId, month, null);
        }
        setBudgetLoading(false);
      },
      (error) => {
        console.error('[useBudgetListener]', error);
        setBudgetLoading(false);
      }
    );

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [householdId, month, reconnectTick, setBudget, setBudgetLoading]);
};
