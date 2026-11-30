'use client';

import { useCallback, useMemo } from 'react';
import { isHapticEnabled } from '@/lib/haptics';

/**
 * useHaptic
 * Memoized helper to trigger tactile vibrations on supported mobile devices
 * while respecting the user's haptic preference.
 */
export const useHaptic = () => {
  const trigger = useCallback((pattern: number | number[] = 50) => {
    if (typeof window !== 'undefined' && 'vibrate' in navigator && isHapticEnabled()) {
      try {
        navigator.vibrate(pattern);
      } catch {
        // Silently ignore errors (e.g. if user hasn't interacted with page yet)
      }
    }
  }, []);

  return useMemo(
    () => ({
      /** A very light, quick tap (good for simple toggles/buttons) */
      light: () => trigger(10),
      /** A solid tap (good for primary actions like saving) */
      medium: () => trigger(40),
      /** A heavier thud (good for destructive actions like delete) */
      heavy: () => trigger(80),
      /** Two quick taps (good for success states or level ups) */
      success: () => trigger([30, 60, 40]),
      /** A harsh buzz (good for errors or warnings) */
      error: () => trigger([50, 100, 150]),
    }),
    [trigger]
  );
};
