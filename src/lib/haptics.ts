export const HAPTIC_STORAGE_KEY = 'spendwise_haptic_enabled';

export function isHapticEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return localStorage.getItem(HAPTIC_STORAGE_KEY) !== 'false';
  } catch {
    return true;
  }
}

export function setHapticEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(HAPTIC_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // ignore storage failures
  }
}

export const triggerHaptic = (type: 'light' | 'medium' | 'heavy' | 'warning' = 'light') => {
  if (typeof window === 'undefined' || !('vibrate' in navigator) || !isHapticEnabled()) return;
  try {
    switch (type) {
      case 'light':   navigator.vibrate(8); break;           // Keypad digit tap
      case 'medium':  navigator.vibrate(15); break;          // Category chip select
      case 'heavy':   navigator.vibrate(30); break;          // Expense log success
      case 'warning': navigator.vibrate([25, 50, 25]); break; // Budget >85% alert
    }
  } catch { /* Gracefully ignore unsupported desktop browsers */ }
};
