'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, useDragControls } from 'motion/react';
import { X } from '@phosphor-icons/react/dist/ssr';
import { useViewport } from '@/hooks/useViewport';
import { useHaptic } from '@/hooks/useHaptic';
import { acquireBodyScrollLock } from '@/lib/utils/scrollLock';

interface BottomSheetProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  /** Raise stacking above parent dialogs/modals (e.g. nested date/time pickers) */
  elevated?: boolean;
  children: React.ReactNode;
}

/**
 * Responsive BottomSheet & Modal:
 * - Mobile / Android: Native-feeling bottom sheet with handle-driven drag-down to dismiss and safe-area offsets.
 * - Desktop: Centered modal dialog with backdrop blur, focus handling, and Escape key dismissal.
 * - WCAG 2.1 AA Compliant: Comprehensive Focus Trap & Keyboard Navigation loop.
 */
export const BottomSheet = ({ isOpen, onClose, title, elevated = false, children }: BottomSheetProps) => {
  const [mounted, setMounted] = useState(false);
  const sheetRef = useRef<HTMLDivElement>(null);
  const previousActiveElement = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    setMounted(true);
  }, []);

  const dragControls = useDragControls();
  const { viewportHeight } = useViewport();
  const haptic = useHaptic();

  // WCAG 2.1 AA Focus Trap & Keyboard Physics (depends strictly on isOpen so typing never steals focus)
  useEffect(() => {
    if (!isOpen) return;

    previousActiveElement.current = document.activeElement as HTMLElement | null;

    const sheetNode = sheetRef.current;
    if (!sheetNode) return;

    const focusableSelectors =
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const formInputSelectors =
      'input:not([disabled]):not([type="hidden"]), textarea:not([disabled]), select:not([disabled])';

    const focusTimer = window.setTimeout(() => {
      const formInputs = Array.from(
        sheetNode.querySelectorAll<HTMLElement>(formInputSelectors)
      ).filter((el) => el.offsetParent !== null);

      if (formInputs.length > 0) {
        formInputs[0]?.focus();
        return;
      }

      const focusableElements = Array.from(
        sheetNode.querySelectorAll<HTMLElement>(focusableSelectors)
      ).filter((el) => el.offsetParent !== null);

      focusableElements[0]?.focus();
    }, 50);

    const handleKeyDown = (e: KeyboardEvent) => {
      // Only the topmost stacked dialog should handle Escape and Tab focus trapping
      const openDialogs = document.querySelectorAll('[role="dialog"][aria-modal="true"]');
      if (openDialogs.length > 0 && openDialogs[openDialogs.length - 1] !== sheetNode) {
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current();
        return;
      }

      if (e.key === 'Tab') {
        const currentFocusables = Array.from(
          sheetNode.querySelectorAll<HTMLElement>(focusableSelectors)
        ).filter((el) => el.offsetParent !== null);

        if (currentFocusables.length === 0) return;

        const firstElement = currentFocusables[0];
        const lastElement = currentFocusables[currentFocusables.length - 1];

        if (e.shiftKey) {
          if (document.activeElement === firstElement) {
            e.preventDefault();
            lastElement.focus();
          }
        } else {
          if (document.activeElement === lastElement) {
            e.preventDefault();
            firstElement.focus();
          }
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', handleKeyDown);
      if (previousActiveElement.current && typeof previousActiveElement.current.focus === 'function') {
        previousActiveElement.current.focus();
      }
    };
  }, [isOpen]);

  // Prevent background body scroll when sheet is open (ref-counted across stacked modals)
  useEffect(() => {
    if (!isOpen) return;
    haptic.light();
    return acquireBodyScrollLock();
  }, [isOpen, haptic]);

  if (!mounted) return null;

  const overlayZClass = elevated ? 'z-[70]' : 'z-[var(--z-overlay)]';
  const sheetZClass = elevated ? 'z-[75]' : 'z-[var(--z-sheet)]';

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            key="backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className={`fixed inset-0 ${overlayZClass} bg-black/60 backdrop-blur-sm`}
            onClick={() => onCloseRef.current()}
            aria-hidden="true"
          />

          {/* Sheet / Desktop Modal Dialog */}
          <div className={`fixed inset-0 ${sheetZClass} flex items-end md:items-center justify-center p-0 md:p-6 pointer-events-none`}>
            <motion.div
              key="sheet"
              ref={sheetRef}
              drag="y"
              dragControls={dragControls}
              dragListener={false}
              dragConstraints={{ top: 0, bottom: 0 }}
              dragElastic={{ top: 0, bottom: 0.5 }}
              onDragEnd={(_, info) => {
                if (info.offset.y > 100 || info.velocity.y > 400) {
                  onCloseRef.current();
                }
              }}
              initial={{ y: '100%', opacity: 0.8 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: '100%', opacity: 0 }}
              transition={{
                type: 'spring',
                stiffness: 340,
                damping: 32,
                mass: 0.8,
              }}
              className="w-full max-w-lg md:max-w-xl pointer-events-auto outline-none"
              role="dialog"
              aria-modal="true"
              aria-label={title ?? 'Transaction modal'}
            >
              <div
                className="bg-theme-base rounded-t-2xl md:rounded-2xl shadow-xl md:border md:border-theme-border/60 pb-safe md:pb-0 overflow-hidden flex flex-col"
                style={{ maxHeight: viewportHeight ? `${viewportHeight * 0.9}px` : '90dvh' }}
              >
                {/* Drag Handle (Mobile only — drag is bound strictly here so inputs stay selectable) */}
                <div
                  onPointerDown={(e) => dragControls.start(e)}
                  className="flex flex-col items-center pt-2.5 pb-1 md:hidden cursor-grab active:cursor-grabbing touch-none"
                >
                  <div className="w-12 h-1.5 rounded-full bg-theme-border/80" />
                </div>

                {/* Header */}
                {title && (
                  <div className="flex items-center justify-between px-6 pt-3 pb-2 border-b border-theme-border/20">
                    <h2 className="text-lg font-bold text-theme-primary">{title}</h2>
                    <button
                      type="button"
                      onClick={() => onCloseRef.current()}
                      className="p-2 -mr-2 rounded-full hover:bg-theme-elevated transition-colors touch-target"
                      aria-label="Close modal"
                    >
                      <X className="w-5 h-5 text-theme-secondary" />
                    </button>
                  </div>
                )}

                {/* Content */}
                <div className="px-6 py-4 overflow-y-auto flex-1">{children}</div>
              </div>
            </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>,
    document.body
  );
};
