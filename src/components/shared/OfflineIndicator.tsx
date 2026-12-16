'use client';

import { useState } from 'react';
import {
  WifiSlash as WifiOff,
  ArrowsClockwise,
  WarningCircle,
} from '@phosphor-icons/react/dist/ssr';
import { AnimatePresence, motion } from 'motion/react';
import { useOutboxStatus } from '@/hooks/useOutboxSync';

export const OfflineIndicator = () => {
  const { pendingCount, failedCount, isSyncing, isOnline, retrySync, syncNow } =
    useOutboxStatus();
  const [isManualTriggering, setIsManualTriggering] = useState(false);

  const showOffline = !isOnline;
  const showFailed = isOnline && !isSyncing && failedCount > 0;
  const showSyncing = isOnline && isSyncing && (pendingCount > 0 || failedCount > 0);
  const showPending = isOnline && !isSyncing && failedCount === 0 && pendingCount > 0;

  const isVisible = showOffline || showFailed || showSyncing || showPending;

  const handleAction = async () => {
    if (isManualTriggering) return;
    setIsManualTriggering(true);
    try {
      if (showFailed) {
        await retrySync();
      } else {
        await syncNow();
      }
    } finally {
      setIsManualTriggering(false);
    }
  };

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          initial={{ y: -50, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -50, opacity: 0 }}
          className="fixed top-2 left-0 right-0 z-[var(--z-toast)] flex justify-center px-3 pointer-events-none"
        >
          <div
            role="status"
            aria-live="polite"
            className={`pointer-events-auto text-xs font-semibold px-3.5 py-1.5 rounded-full shadow-lg flex items-center gap-2 border backdrop-blur ${
              showFailed
                ? 'bg-rose-600 text-white border-rose-400/50'
                : showOffline
                  ? 'bg-amber-500 text-stone-950 border-amber-300/60'
                  : 'bg-theme-elevated text-theme-primary border-theme'
            }`}
          >
            {showOffline ? (
              <>
                <WifiOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {pendingCount > 0
                    ? `Offline • ${pendingCount} change${pendingCount === 1 ? '' : 's'} queued locally`
                    : "You're offline. Changes are saved locally."}
                </span>
              </>
            ) : showFailed ? (
              <>
                <WarningCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {failedCount} change{failedCount === 1 ? '' : 's'} failed to sync
                </span>
                <button
                  type="button"
                  onClick={handleAction}
                  disabled={isManualTriggering}
                  className="ml-1 px-2 py-0.5 rounded-full bg-white/20 hover:bg-white/30 active:bg-white/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:opacity-50 transition-colors"
                >
                  {isManualTriggering ? 'Retrying...' : 'Retry'}
                </button>
              </>
            ) : showSyncing ? (
              <>
                <ArrowsClockwise
                  className="w-3.5 h-3.5 shrink-0 animate-spin"
                  aria-hidden="true"
                />
                <span>
                  Syncing {pendingCount} change{pendingCount === 1 ? '' : 's'}...
                </span>
              </>
            ) : (
              <>
                <ArrowsClockwise className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {pendingCount} pending sync
                </span>
                <button
                  type="button"
                  onClick={handleAction}
                  disabled={isManualTriggering}
                  className="ml-1 px-2 py-0.5 rounded-full bg-theme-accent text-white hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 disabled:opacity-50 transition-opacity"
                >
                  {isManualTriggering ? 'Syncing...' : 'Sync now'}
                </button>
              </>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
