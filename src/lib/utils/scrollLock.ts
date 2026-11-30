let activeLockCount = 0;
let previousOverflow = '';

/**
 * Reference-counted document body scroll lock so stacked modals/sheets
 * never prematurely re-enable background scrolling while another layer is open.
 */
export function acquireBodyScrollLock(): () => void {
  if (typeof document === 'undefined') {
    return () => {};
  }

  if (activeLockCount === 0) {
    previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  activeLockCount += 1;

  let released = false;
  return () => {
    if (released || typeof document === 'undefined') return;
    released = true;
    activeLockCount = Math.max(0, activeLockCount - 1);
    if (activeLockCount === 0) {
      document.body.style.overflow = previousOverflow;
    }
  };
}
