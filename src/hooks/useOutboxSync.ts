'use client';

import { useCallback, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  startOutboxSyncListener,
  getOutboxStatus,
  subscribeOutboxStatus,
  subscribeOutboxSyncCompleted,
  retryFailedOutbox,
  syncOutbox,
  isNetworkOnline,
} from '@/lib/sync/outboxWorker';
import { EXPENSES_QUERY_KEY } from '@/hooks/queries/keys';
import { useStore } from '@/store';

export interface OutboxTelemetry {
  pendingCount: number;
  failedCount: number;
  isSyncing: boolean;
  isOnline: boolean;
  retrySync: () => Promise<void>;
  syncNow: () => Promise<void>;
}

/**
 * React hook exposing reactive outbox sync telemetry & manual retry controls
 * without spawning duplicate background sync listeners.
 */
export function useOutboxStatus(): OutboxTelemetry {
  const householdId = useStore((s) => s.householdId);
  const [pendingCount, setPendingCount] = useState<number>(0);
  const [failedCount, setFailedCount] = useState<number>(0);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [isOnline, setIsOnline] = useState<boolean>(() => isNetworkOnline());

  useEffect(() => {
    if (typeof window === 'undefined') return;
    setIsOnline(isNetworkOnline());
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    if (!householdId || householdId === 'guest_demo_household') {
      setPendingCount(0);
      setFailedCount(0);
      setIsSyncing(false);
      return;
    }

    let cancelled = false;
    const refreshStatus = () => {
      getOutboxStatus(householdId)
        .then((status) => {
          if (cancelled) return;
          setPendingCount(status.pendingCount);
          setFailedCount(status.failedCount);
          setIsSyncing(status.isSyncing);
        })
        .catch(() => {});
    };

    refreshStatus();

    const unsubStatus = subscribeOutboxStatus((changedHousehold) => {
      if (changedHousehold === householdId) {
        refreshStatus();
      }
    });

    const handleCustomOutboxEvent = (event: Event) => {
      const detail = (event as CustomEvent<{ householdId?: string }>).detail;
      if (!detail?.householdId || detail.householdId === householdId) {
        refreshStatus();
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('spenddeck:outbox-changed', handleCustomOutboxEvent);
    }

    const interval = setInterval(refreshStatus, 5000);

    return () => {
      cancelled = true;
      unsubStatus();
      if (typeof window !== 'undefined') {
        window.removeEventListener('spenddeck:outbox-changed', handleCustomOutboxEvent);
      }
      clearInterval(interval);
    };
  }, [householdId]);

  const retrySync = useCallback(async () => {
    if (!householdId || householdId === 'guest_demo_household') return;
    await retryFailedOutbox(householdId);
  }, [householdId]);

  const syncNow = useCallback(async () => {
    if (!householdId || householdId === 'guest_demo_household') return;
    await syncOutbox(householdId, { force: true });
  }, [householdId]);

  return { pendingCount, failedCount, isSyncing, isOnline, retrySync, syncNow };
}

/**
 * React hook mounted once at root level to run the Dexie Outbox background replication worker
 * and invalidate React Query caches whenever queued mutations finish syncing.
 */
export function useOutboxSync(): OutboxTelemetry {
  const householdId = useStore((s) => s.householdId);
  const queryClient = useQueryClient();
  const status = useOutboxStatus();

  useEffect(() => {
    if (!householdId || householdId === 'guest_demo_household') return;

    const unsubscribeWorker = startOutboxSyncListener(householdId);
    const unsubscribeCompleted = subscribeOutboxSyncCompleted((syncedHousehold) => {
      if (syncedHousehold === householdId) {
        queryClient.invalidateQueries({ queryKey: [EXPENSES_QUERY_KEY, householdId] });
        queryClient.invalidateQueries({ queryKey: ['budget', householdId] });
      }
    });

    return () => {
      unsubscribeWorker();
      unsubscribeCompleted();
    };
  }, [householdId, queryClient]);

  return status;
}
