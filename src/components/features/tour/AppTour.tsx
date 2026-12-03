'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { ArrowLeft, ArrowRight, Check, Compass, X } from '@phosphor-icons/react/dist/ssr';
import { useStore } from '@/store';

const TOUR_STORAGE_PREFIX = 'spenddeck_app_tour_v1_';
const REPLAY_EVENT = 'spenddeck:replay-tour';

export function resetAppTour(userId?: string | null): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    localStorage.removeItem(`${TOUR_STORAGE_PREFIX}${userId}`);
    window.dispatchEvent(new CustomEvent(REPLAY_EVENT));
  } catch {
    // ignore storage errors
  }
}

interface TourStep {
  id: string;
  title: string;
  description: string;
  selectors: string[];
}

const TOUR_STEPS: TourStep[] = [
  {
    id: 'hero-balance',
    title: 'Monthly Runway & Safe Daily Spend',
    description:
      'Track your safe daily allowance, pacing status, and total monthly spending here without touching your long-term Savings Reserves.',
    selectors: ['[data-tour="tour-hero-balance"]'],
  },
  {
    id: 'quick-log',
    title: '1-Tap Quick Log Presets',
    description:
      'Tap Chai, Canteen, or any preset to record everyday spends in one tap. Drag handles or arrows let you rank presets by priority.',
    selectors: ['[data-tour="tour-quick-log"]'],
  },
  {
    id: 'add-expense',
    title: 'Log Expenses, Math & Savings Opt-In',
    description:
      'Tap + anytime (or press "N" on desktop) to add expenses with math like 180+45, pick Cash or UPI, and optionally update Savings Reserves.',
    selectors: ['[data-tour="tour-add-expense"]', 'nav button.-mt-6'],
  },
  {
    id: 'navigation',
    title: 'Activity Filters, Analytics & Themes',
    description:
      'Explore deep charts in Analytics, multi-criteria filtering in Activity, or switch themes and export CSV/PDF under More & Settings.',
    selectors: ['[data-tour="tour-analytics-nav"]', 'nav a[href="/analytics"]'],
  },
];

interface RectBox {
  top: number;
  left: number;
  width: number;
  height: number;
}

function findVisibleTarget(selectors: string[]): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  for (const selector of selectors) {
    const matches = Array.from(document.querySelectorAll<HTMLElement>(selector));
    for (const el of matches) {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        return el;
      }
    }
  }
  return null;
}

/**
 * Interactive spotlight walkthrough highlighting live Dashboard and navigation elements.
 * Auto-launches once per user on first Dashboard visit and can be skipped or replayed from Settings.
 */
export function AppTour() {
  const user = useStore((s) => s.user);
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<RectBox | null>(null);
  const [viewport, setViewport] = useState({ width: 1280, height: 800 });

  const storageKey = user?.uid ? `${TOUR_STORAGE_PREFIX}${user.uid}` : null;

  const persistClose = useCallback(
    (status: 'completed' | 'skipped') => {
      setIsOpen(false);
      if (storageKey && typeof window !== 'undefined') {
        try {
          localStorage.setItem(storageKey, status);
        } catch {
          // ignore storage errors
        }
      }
    },
    [storageKey]
  );

  // Auto-open on first Dashboard visit if tour hasn't been completed or skipped yet
  useEffect(() => {
    if (!storageKey || pathname !== '/dashboard' || typeof window === 'undefined') {
      setIsOpen(false);
      return;
    }

    let timer: number | undefined;
    try {
      const seen = localStorage.getItem(storageKey);
      if (!seen) {
        timer = window.setTimeout(() => {
          const heroReady = findVisibleTarget(TOUR_STEPS[0].selectors);
          if (heroReady) {
            setStepIndex(0);
            setIsOpen(true);
          }
        }, 450);
      }
    } catch {
      // ignore storage errors
    }

    const handleReplay = () => {
      setStepIndex(0);
      setIsOpen(true);
    };

    window.addEventListener(REPLAY_EVENT, handleReplay);
    return () => {
      if (timer !== undefined) window.clearTimeout(timer);
      window.removeEventListener(REPLAY_EVENT, handleReplay);
    };
  }, [storageKey, pathname]);

  const measureCurrentTarget = useCallback(() => {
    if (!isOpen || typeof window === 'undefined') return;
    setViewport({ width: window.innerWidth, height: window.innerHeight });

    const step = TOUR_STEPS[stepIndex];
    if (!step) return;
    const el = findVisibleTarget(step.selectors);
    if (!el) {
      setTargetRect(null);
      return;
    }

    const rect = el.getBoundingClientRect();
    const pad = 6;
    setTargetRect({
      top: Math.max(4, rect.top - pad),
      left: Math.max(4, rect.left - pad),
      width: Math.min(window.innerWidth - 8, rect.width + pad * 2),
      height: Math.min(window.innerHeight - 8, rect.height + pad * 2),
    });
  }, [isOpen, stepIndex]);

  // Scroll step target cleanly into view and track resize/scroll
  useEffect(() => {
    if (!isOpen) return;
    const step = TOUR_STEPS[stepIndex];
    const el = step ? findVisibleTarget(step.selectors) : null;
    if (el) {
      try {
        el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
      } catch {
        // ignore older browser behavior option error
      }
    }

    const rafId = window.requestAnimationFrame(measureCurrentTarget);
    const settleTimer = window.setTimeout(measureCurrentTarget, 260);
    window.addEventListener('resize', measureCurrentTarget);
    window.addEventListener('scroll', measureCurrentTarget, true);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(settleTimer);
      window.removeEventListener('resize', measureCurrentTarget);
      window.removeEventListener('scroll', measureCurrentTarget, true);
    };
  }, [isOpen, stepIndex, measureCurrentTarget]);

  // Keyboard navigation inside tour
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        persistClose('skipped');
      } else if (e.key === 'ArrowRight') {
        if (stepIndex < TOUR_STEPS.length - 1) {
          setStepIndex((prev) => prev + 1);
        } else {
          persistClose('completed');
        }
      } else if (e.key === 'ArrowLeft' && stepIndex > 0) {
        setStepIndex((prev) => prev - 1);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, stepIndex, persistClose]);

  if (!isOpen || !user?.uid || pathname !== '/dashboard') return null;

  const currentStep = TOUR_STEPS[stepIndex];
  const isLastStep = stepIndex === TOUR_STEPS.length - 1;

  // Compute clamped popover placement so it clears BottomNav on phones & stays inside viewport
  const popoverWidth = Math.min(344, viewport.width - 24);
  const safeBottomInset = viewport.width < 768 ? 96 : 20;
  const estimatedHeight = 205;
  const gap = 12;

  let popoverTop = Math.max(16, (viewport.height - estimatedHeight) / 2);
  let popoverLeft = Math.max(12, (viewport.width - popoverWidth) / 2);

  if (targetRect) {
    const targetBottom = targetRect.top + targetRect.height;
    const spaceBelow = viewport.height - safeBottomInset - (targetBottom + gap);
    const spaceAbove = targetRect.top - 12 - gap;

    if (spaceBelow >= estimatedHeight) {
      popoverTop = targetBottom + gap;
    } else if (spaceAbove >= estimatedHeight) {
      popoverTop = Math.max(12, targetRect.top - estimatedHeight - gap);
    } else {
      popoverTop = Math.max(
        12,
        Math.min(viewport.height - safeBottomInset - estimatedHeight, targetBottom + gap)
      );
    }

    const centeredLeft = targetRect.left + targetRect.width / 2 - popoverWidth / 2;
    popoverLeft = Math.max(12, Math.min(viewport.width - popoverWidth - 12, centeredLeft));
  }

  return (
    <div
      data-testid="app-tour-overlay"
      className="fixed inset-0 z-[70]"
      aria-live="polite"
    >
      {/* Interactive dimmer click layer (when spotlight isn't present fallback darkens cleanly) */}
      <button
        type="button"
        aria-label="Skip interactive app tour"
        onClick={() => persistClose('skipped')}
        className={`fixed inset-0 w-full h-full cursor-default ${
          targetRect ? 'bg-transparent' : 'bg-black/70'
        }`}
      />

      {/* Spotlight Cutout Frame */}
      {targetRect && (
        <div
          aria-hidden="true"
          className="fixed pointer-events-none rounded-2xl border-2 border-theme-accent transition-all duration-200"
          style={{
            top: targetRect.top,
            left: targetRect.left,
            width: targetRect.width,
            height: targetRect.height,
            boxShadow: '0 0 0 9999px rgba(9, 9, 11, 0.74)',
          }}
        />
      )}

      {/* Floating Tour Popover */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="app-tour-title"
        data-testid="app-tour-popover"
        className="fixed z-[75] rounded-2xl bg-theme-surface border border-theme-border shadow-2xl p-4 sm:p-5 space-y-3.5 transition-all duration-200"
        style={{
          top: popoverTop,
          left: popoverLeft,
          width: popoverWidth,
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-theme-accent/15 text-theme-accent text-[11px] font-semibold">
            <Compass className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              Step {stepIndex + 1} of {TOUR_STEPS.length}
            </span>
          </div>

          <button
            type="button"
            data-testid="app-tour-skip"
            onClick={() => persistClose('skipped')}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-theme-secondary hover:text-theme-primary hover:bg-theme-elevated transition-colors cursor-pointer"
          >
            <span>Skip</span>
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-1">
          <h2 id="app-tour-title" className="text-sm sm:text-base font-bold text-theme-primary">
            {currentStep.title}
          </h2>
          <p className="text-xs text-theme-secondary leading-relaxed">
            {currentStep.description}
          </p>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            {TOUR_STEPS.map((s, idx) => (
              <span
                key={s.id}
                className={`h-1.5 rounded-full transition-all ${
                  idx === stepIndex ? 'w-5 bg-theme-accent' : 'w-1.5 bg-theme-border'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-2">
            {stepIndex > 0 && (
              <button
                type="button"
                data-testid="app-tour-back"
                onClick={() => setStepIndex((prev) => prev - 1)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-theme-border bg-theme-base hover:bg-theme-elevated text-xs font-semibold text-theme-secondary hover:text-theme-primary transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Back</span>
              </button>
            )}

            <button
              type="button"
              data-testid="app-tour-next"
              onClick={() => {
                if (isLastStep) {
                  persistClose('completed');
                } else {
                  setStepIndex((prev) => prev + 1);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-theme-accent hover:opacity-90 text-theme-on-accent text-xs font-semibold transition-opacity cursor-pointer"
            >
              <span>{isLastStep ? 'Done' : 'Next'}</span>
              {isLastStep ? (
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
