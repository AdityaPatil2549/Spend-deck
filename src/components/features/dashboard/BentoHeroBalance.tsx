'use client';

import React from 'react';
import { AnimatedNumber } from '@/components/ui/motion/animated-number';
import { DropdownMenu } from '@/components/ui/DropdownMenu';
import { StatusPill } from '@/components/ui/StatusPill';
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/Tooltip';
import {
  Warning as AlertTriangle,
  CheckCircle as CheckCircle2,
  DotsThree as MoreHorizontal,
  WarningCircle as AlertCircle,
  Gauge,
} from '@phosphor-icons/react/dist/ssr';
import { formatCurrency } from '@/lib/utils';
import { calculateVelocityMetrics } from '@/lib/finance-math';
import { CURRENCY_SYMBOL } from '@/config/constants';

interface BentoHeroBalanceProps {
  balance: number;
  totalSpent: number;
  budgetAmount: number;
  totalIncome: number;
  isOverBudget: boolean;
}

export const BentoHeroBalance: React.FC<BentoHeroBalanceProps> = ({
  balance,
  totalSpent,
  budgetAmount,
  totalIncome,
  isOverBudget,
}) => {
  const velocity = calculateVelocityMetrics(totalSpent, budgetAmount, new Date());
  const { safeDailySpend, daysInMonth, currentDay, daysRemaining, paceVariance } = velocity;

  const spendPercentage = Math.min(100, Math.round((totalSpent / (budgetAmount || 1)) * 100));
  const monthProgressPct = Math.min(98, Math.max(2, Math.round((currentDay / daysInMonth) * 100)));

  const isTight = !isOverBudget && safeDailySpend < 200 && budgetAmount > 0;
  const isAheadOfPace = !isOverBudget && paceVariance < -200 && budgetAmount > 0;

  return (
    <div
      className={`relative w-full rounded-2xl overflow-hidden border bg-theme-surface transition-colors flex flex-col justify-between p-4 md:p-6 md:min-h-[340px] shadow-sm ${
        isOverBudget
          ? 'border-theme-danger/45'
          : isTight || isAheadOfPace
          ? 'border-theme-warning/45'
          : 'border-theme-border/60'
      }`}
    >
      {/* Header Row: Status Pill & Context Menu */}
      <div className="flex justify-between items-center gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          {isOverBudget ? (
            <StatusPill variant="danger">
              <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
              Budget Exceeded
            </StatusPill>
          ) : isTight ? (
            <StatusPill variant="warning">
              <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
              Tight Runway
            </StatusPill>
          ) : (
            <StatusPill variant="positive">
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              Pacing On Track
            </StatusPill>
          )}

          {budgetAmount > 0 && (
            <StatusPill variant="neutral" className="font-mono">
              <Gauge className="w-3.5 h-3.5 text-theme-accent" aria-hidden="true" />
              {paceVariance >= 0
                ? `${formatCurrency(paceVariance)} under pace`
                : `${formatCurrency(Math.abs(paceVariance))} ahead of pace`}
            </StatusPill>
          )}
        </div>

        <DropdownMenu
          align="right"
          trigger={
            <button
              type="button"
              aria-label="Dashboard actions"
              className="text-theme-secondary hover:text-theme-primary transition-colors cursor-pointer p-2 -mr-2 rounded-full hover:bg-theme-surface-hover/80 active:scale-95 flex items-center justify-center"
            >
              <MoreHorizontal className="w-5 h-5 stroke-[2]" />
            </button>
          }
          items={[
            { label: 'Adjust Budget Limits', icon: 'edit_note', href: '/expenses?edit=limits' },
            { label: 'Deep Spend Analytics', icon: 'analytics', href: '/analytics' },
            { label: 'Export Tax & Statement', icon: 'download', href: '/settings/export' },
          ]}
        />
      </div>

      {/* Available Balance Hero */}
      <div className="my-2 md:my-4 space-y-1 md:space-y-1.5">
        <p className="text-xs font-medium text-theme-secondary">
          {isOverBudget ? 'Budget Deficit' : 'Remaining This Month'}
        </p>
        <div className="flex items-baseline gap-1.5">
          <h2 className="font-sans text-3xl md:text-5xl font-semibold leading-none text-theme-primary tracking-tight tabular-nums flex items-baseline">
            {isOverBudget && <span className="mr-1 text-theme-danger font-bold">-</span>}
            <span className="font-sans text-2xl md:text-4xl font-semibold text-theme-secondary mr-1 select-none">
              {CURRENCY_SYMBOL}
            </span>
            <AnimatedNumber value={Math.abs(balance)} />
          </h2>
        </div>

        {/* Safe Daily Spend Runway Pill */}
        <div className="pt-1 md:pt-1.5 flex items-center gap-2 text-xs flex-wrap">
          <Tooltip>
            <TooltipTrigger asChild>
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-theme-base border border-theme-border/50 text-theme-secondary hover:border-theme-accent/40 transition-colors cursor-help">
                <span className="w-2 h-2 rounded-full bg-theme-accent shrink-0" />
                <span>
                  Safe Daily Spend:{' '}
                  <strong className="text-theme-primary font-semibold tabular-nums font-mono">
                    {formatCurrency(safeDailySpend)}
                  </strong>{' '}
                  <span className="text-theme-secondary">({daysRemaining}d left)</span>
                </span>
              </div>
            </TooltipTrigger>
            <TooltipContent side="bottom" className="max-w-xs text-center leading-relaxed">
              Target: Remaining {CURRENCY_SYMBOL}{Math.max(0, balance).toLocaleString('en-IN')} / {daysRemaining} days left = {CURRENCY_SYMBOL}{safeDailySpend}/day
            </TooltipContent>
          </Tooltip>
        </div>
      </div>

      {/* Metrics Split & Progress Bar with Vertical "Today" Pace Needle */}
      <div className="relative z-10 space-y-2.5 pt-3 md:space-y-3 md:pt-4 border-t border-theme-border/30">
        <div className="flex justify-between text-xs tabular-nums gap-2 flex-wrap">
          <span className="text-theme-secondary flex items-center gap-1">
            Spent:{' '}
            <strong className="text-theme-primary font-semibold">
              {CURRENCY_SYMBOL}&nbsp;<AnimatedNumber value={totalSpent} />
            </strong>
          </span>
          <span className="text-theme-secondary flex items-center gap-1">
            Income:{' '}
            <strong className="text-theme-positive font-semibold">
              {CURRENCY_SYMBOL}&nbsp;<AnimatedNumber value={totalIncome} />
            </strong>
          </span>
          <span className="text-theme-secondary flex items-center gap-1">
            Limit:{' '}
            <strong className="text-theme-primary font-semibold">
              {CURRENCY_SYMBOL}&nbsp;<AnimatedNumber value={budgetAmount} />
            </strong>
          </span>
        </div>

        {/* Pace Needle Bar Container */}
        <div className="relative pt-4">
          {/* Today Pace Marker Tag */}
          <div
            className="absolute top-0 -translate-x-1/2 flex flex-col items-center pointer-events-none z-20"
            style={{ left: `${monthProgressPct}%` }}
            title={`Day ${currentDay} of ${daysInMonth} (${monthProgressPct}% through month)`}
          >
            <span className="px-1.5 py-0.5 rounded bg-theme-primary text-theme-on-primary text-xs font-mono font-semibold leading-none shadow-sm whitespace-nowrap">
              Today · D{currentDay}
            </span>
          </div>

          <div className="relative w-full h-3 bg-theme-elevated/80 rounded-full overflow-visible p-0.5 border border-theme-border/30">
            <div className="w-full h-full rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-700 ease-out ${
                  isOverBudget
                    ? 'bg-theme-danger'
                    : isTight || isAheadOfPace
                    ? 'bg-theme-warning'
                    : 'bg-theme-positive'
                }`}
                style={{ width: `${spendPercentage}%` }}
              />
            </div>

            {/* Vertical Pace Needle Line */}
            <div
              className="absolute -top-1 -bottom-1 w-0.5 bg-theme-primary rounded-full z-10 ring-2 ring-theme-surface pointer-events-none"
              style={{ left: `${monthProgressPct}%` }}
              aria-hidden="true"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
