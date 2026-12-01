'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Compass,
  SlidersHorizontal,
  Sparkles,
  Upload,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { useStore } from '@/store';

const GUIDE_STORAGE_PREFIX = 'spenddeck_beginner_guide_dismissed_';

export function resetBeginnerGuide(userId?: string | null): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    localStorage.removeItem(`${GUIDE_STORAGE_PREFIX}${userId}`);
  } catch {
    // ignore storage errors
  }
}

interface GuideStep {
  id: string;
  shortLabel: string;
  title: string;
  description: string;
  tip: string;
  ctaLabel: string;
  href?: string;
  action?: 'add-expense';
  icon: 'budget' | 'zap' | 'users' | 'upload';
}

const GUIDE_STEPS: GuideStep[] = [
  {
    id: 'budget',
    shortLabel: '1. Budget',
    title: 'Set your monthly target & daily safe limit',
    description:
      'SpendDeck divides your remaining monthly budget by the days left in the month so you always know how much headroom you have today.',
    tip: 'Go to Onboarding or Category Limits anytime to set or adjust your monthly allowance.',
    ctaLabel: 'Set Monthly Budget',
    href: '/onboarding',
    icon: 'budget',
  },
  {
    id: 'log',
    shortLabel: '2. Quick Log',
    title: 'Log expenses in 3 seconds (even math!)',
    description:
      'Tap a preset on the Fast Log bar below, press "N" on desktop, or tap "+" to record spending—type expressions like 120+45 right inside Amount.',
    tip: 'Add #hashtags like #goa-trip in notes to auto-group events, and entries save offline automatically.',
    ctaLabel: 'Log First Expense',
    action: 'add-expense',
    icon: 'zap',
  },
  {
    id: 'splits',
    shortLabel: '3. Splits & Bills',
    title: 'Split flat bills & track recurring commitments',
    description:
      'Track shared roommate expenses with automatic debt simplification under Split Bills, and schedule hostel rent or subscriptions under Commitments.',
    tip: 'Save roommates’ UPI IDs and mark scheduled bills paid in one tap.',
    ctaLabel: 'Open Split Bills',
    href: '/split',
    icon: 'users',
  },
  {
    id: 'import',
    shortLabel: '4. Import & Themes',
    title: 'Bring existing spreadsheets & pick your theme',
    description:
      'Already have expenses in a bank statement, Excel, or CSV from another app? Import any column layout cleanly under Settings, and pick from 20 themes.',
    tip: 'You can export everything back out anytime as CSV or PDF.',
    ctaLabel: 'Import CSV / Excel',
    href: '/settings/import',
    icon: 'upload',
  },
];

export const BeginnerGuideCard: React.FC = () => {
  const user = useStore((s) => s.user);
  const budget = useStore((s) => s.budget);
  const expenses = useStore((s) => s.expenses);
  const openBottomSheet = useStore((s) => s.openBottomSheet);

  const [isVisible, setIsVisible] = useState(false);
  const [activeStepIndex, setActiveStepIndex] = useState(0);

  useEffect(() => {
    if (!user?.uid || typeof window === 'undefined') {
      setIsVisible(false);
      return;
    }
    try {
      const dismissed = localStorage.getItem(`${GUIDE_STORAGE_PREFIX}${user.uid}`) === 'true';
      setIsVisible(!dismissed);
    } catch {
      setIsVisible(true);
    }
  }, [user?.uid]);

  const handleDismiss = () => {
    if (user?.uid && typeof window !== 'undefined') {
      try {
        localStorage.setItem(`${GUIDE_STORAGE_PREFIX}${user.uid}`, 'true');
      } catch {
        // ignore
      }
    }
    setIsVisible(false);
  };

  if (!isVisible) return null;

  const activeStep = GUIDE_STEPS[activeStepIndex] || GUIDE_STEPS[0];
  const hasBudgetSet = (budget?.budgetAmount || 0) > 0;
  const hasLoggedExpense = expenses.some((e) => !e.isDeleted);

  const renderStepIcon = (icon: GuideStep['icon']) => {
    switch (icon) {
      case 'budget':
        return <SlidersHorizontal className="w-4 h-4" />;
      case 'zap':
        return <Zap className="w-4 h-4" />;
      case 'users':
        return <Users className="w-4 h-4" />;
      case 'upload':
        return <Upload className="w-4 h-4" />;
    }
  };

  return (
    <section
      aria-label="Beginner quick-start guide"
      data-testid="beginner-guide-card"
      className="mb-4 rounded-3xl bg-theme-surface/90 border border-theme-accent/35 p-4 sm:p-5 shadow-sm relative overflow-hidden"
    >
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-2xl bg-theme-accent/15 text-theme-accent flex items-center justify-center shrink-0">
            <Compass className="w-4 h-4 stroke-[2.2]" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="font-sans text-sm sm:text-base font-bold text-theme-primary tracking-tight">
                Beginner Guide — How SpendDeck Works
              </h2>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-theme-accent/15 text-theme-accent border border-theme-accent/25">
                <Sparkles className="w-3 h-3" />
                First-Time Tour
              </span>
            </div>
            <p className="text-xs text-theme-secondary">
              4 quick steps to get comfortable (you can reopen this anytime from Settings).
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss beginner guide"
          className="p-1.5 rounded-full text-theme-secondary hover:text-theme-primary hover:bg-theme-elevated transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Interactive Step Selector Pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 mb-3 scrollbar-none">
        {GUIDE_STEPS.map((step, idx) => {
          const isActive = idx === activeStepIndex;
          const isCompleted =
            (step.id === 'budget' && hasBudgetSet) ||
            (step.id === 'log' && hasLoggedExpense);

          return (
            <button
              key={step.id}
              type="button"
              onClick={() => setActiveStepIndex(idx)}
              aria-pressed={isActive}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap border transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent ${
                isActive
                  ? 'bg-theme-accent text-theme-on-accent border-theme-accent shadow-sm'
                  : 'bg-theme-base/70 text-theme-primary border-theme-border/60 hover:border-theme-accent/50'
              }`}
            >
              {isCompleted ? (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              ) : (
                renderStepIcon(step.icon)
              )}
              <span>{step.shortLabel}</span>
            </button>
          );
        })}
      </div>

      {/* Active Step Details */}
      <div className="rounded-2xl bg-theme-base/70 border border-theme-border/50 p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <h3 className="text-sm font-bold text-theme-primary">{activeStep.title}</h3>
          <p className="text-xs text-theme-secondary leading-relaxed">
            {activeStep.description}
          </p>
          <p className="text-[11px] text-theme-secondary flex items-center gap-1.5 pt-0.5">
            <BookOpen className="w-3.5 h-3.5 text-theme-accent shrink-0" />
            <span>{activeStep.tip}</span>
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap sm:flex-nowrap">
          {activeStep.action === 'add-expense' ? (
            <button
              type="button"
              onClick={() => openBottomSheet()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-theme-accent hover:bg-theme-accent-hover text-theme-on-accent text-xs font-bold transition-all active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent"
            >
              <span>{activeStep.ctaLabel}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : activeStep.href ? (
            <Link
              href={activeStep.href}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-theme-accent hover:bg-theme-accent-hover text-theme-on-accent text-xs font-bold transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent"
            >
              <span>{activeStep.ctaLabel}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          ) : null}

          {activeStepIndex < GUIDE_STEPS.length - 1 ? (
            <button
              type="button"
              onClick={() => setActiveStepIndex((prev) => Math.min(GUIDE_STEPS.length - 1, prev + 1))}
              className="px-3 py-2 rounded-xl bg-theme-surface border border-theme-border/60 hover:bg-theme-elevated text-theme-primary text-xs font-semibold transition-colors cursor-pointer"
            >
              Next Step
            </button>
          ) : (
            <button
              type="button"
              onClick={handleDismiss}
              className="px-3 py-2 rounded-xl bg-theme-surface border border-theme-border/60 hover:bg-theme-elevated text-theme-primary text-xs font-semibold transition-colors cursor-pointer"
            >
              Got it, hide guide
            </button>
          )}
        </div>
      </div>
    </section>
  );
};
