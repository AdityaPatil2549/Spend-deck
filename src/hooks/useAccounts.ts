'use client';

import { useEffect } from 'react';
import { subscribeOutboxSyncCompleted } from '@/lib/sync/outboxWorker';
import { useStore } from '@/store';

/**
 * useAccountsLoader
 * Hydrates cached accounts immediately and refreshes from Firestore on mount, online recovery, and outbox sync.
 */
export const useAccountsLoader = (householdId: string | null) => {
  const loadAccounts = useStore((s) => s.loadAccounts);

  useEffect(() => {
    if (!householdId || householdId === 'guest_demo_household') {
      return;
    }

    loadAccounts(householdId);

    const refresh = () => {
      loadAccounts(householdId);
    };

    if (typeof window === 'undefined') {
      return;
    }

    window.addEventListener('online', refresh);
    const unsubSync = subscribeOutboxSyncCompleted((syncedHousehold) => {
      if (syncedHousehold === householdId) {
        refresh();
      }
    });

    return () => {
      window.removeEventListener('online', refresh);
      unsubSync();
    };
  }, [householdId, loadAccounts]);
};
