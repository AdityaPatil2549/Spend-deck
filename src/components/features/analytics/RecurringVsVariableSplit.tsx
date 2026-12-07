'use client';

import React, { useMemo } from 'react';
import { motion } from 'motion/react';
import {
  ArrowsClockwise as RefreshCw,
  ShoppingBag,
  ShieldWarning as ShieldAlert,
  TrendUp as TrendingUp,
  Check,
} from '@phosphor-icons/react/dist/ssr';
import { CURRENCY_SYMBOL } from '@/config/constants';
import type { ExpenseDocument } from '@/types/firestore';

interface RecurringVsVariableSplitProps {
  expenses: ExpenseDocument[];
  categoriesMap: Map<string, { name: string; color?: string }>;
}

const RECURRING_KEYWORDS = [
  'rent', 'hostel', 'tuition', 'wifi', 'recharge', 'bill', 'subscription', 
  'academic', 'course', 'insurance', 'fees', 'maintenance', 'broadband'
];

export const RecurringVsVariableSplit: React.FC<RecurringVsVariableSplitProps> = ({
  expenses,
  categoriesMap,
}) => {
  const { recurringTotal, variableTotal, recurringPct, variablePct, recurringCats, variableCats } =
    useMemo(() => {
      let rTotal = 0;
      let vTotal = 0;
      const rMap: Record<string, number> = {};
      const vMap: Record<string, number> = {};

      expenses.forEach((e) => {
        if (e.type !== 'income' && !e.fromSavings) {
          const cat = categoriesMap.get(e.categoryId);
          const name = (cat?.name || '').toLowerCase();
          const isRecurring = RECURRING_KEYWORDS.some((kw) => name.includes(kw));

          if (isRecurring) {
            rTotal += e.amount;
            rMap[e.categoryId] = (rMap[e.categoryId] || 0) + e.amount;
          } else {
            vTotal += e.amount;
            vMap[e.categoryId] = (vMap[e.categoryId] || 0) + e.amount;
          }
        }
      });

      const total = rTotal + vTotal;
      const rPct = total > 0 ? (rTotal / total) * 100 : 0;
      const vPct = total > 0 ? (vTotal / total) * 100 : 0;

      return {
        recurringTotal: rTotal,
        variableTotal: vTotal,
        totalSpent: total,
        recurringPct: rPct,
        variablePct: vPct,
        recurringCats: Object.entries(rMap).sort((a, b) => b[1] - a[1]),
        variableCats: Object.entries(vMap).sort((a, b) => b[1] - a[1]),
      };
    }, [expenses, categoriesMap]);

  const isHighRecurringRisk = recurringPct > 65;
  const isHealthyBalance = recurringPct >= 30 && recurringPct <= 60;

  return (
    <div className="p-3.5 md:p-6 rounded-2xl bg-theme-surface border border-theme-border/60 shadow-sm">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 md:gap-4 mb-3.5 md:mb-6">
        <div>
          <div className="flex items-center gap-2 mb-0.5 md:mb-1">
            <span className="p-1.5 rounded-lg bg-theme-accent/10 text-theme-accent">
              <RefreshCw className="w-4 h-4 stroke-[2]" />
            </span>
            <span className="text-xs font-medium text-theme-secondary">
              Recurring Cost Breakdown
            </span>
          </div>
          <h3 className="font-sans text-lg md:text-2xl font-semibold text-theme-primary tracking-tight">
            Recurring vs. Discretionary Split
          </h3>
          <p className="hidden md:block text-xs sm:text-sm text-theme-secondary mt-1">
            Compares fixed monthly commitments against flexible daily spending.
          </p>
        </div>

        {/* Status Pill */}
        <div className="flex items-center gap-2">
          {isHighRecurringRisk ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-theme-danger/10 text-theme-danger border border-theme-danger/25 text-xs font-medium">
              <ShieldAlert className="w-3.5 h-3.5" /> High Fixed Burden ({recurringPct.toFixed(0)}%)
            </span>
          ) : isHealthyBalance ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-theme-positive/10 text-theme-positive border border-theme-positive/25 text-xs font-medium">
              <Check className="w-3.5 h-3.5" /> Balanced Ratio ({recurringPct.toFixed(0)}% fixed)
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-theme-accent/10 text-theme-accent border border-theme-accent/25 text-xs font-medium">
              <TrendingUp className="w-3.5 h-3.5" /> High Discretionary Buffer
            </span>
          )}
        </div>
      </div>

      {/* Visual Dual-Bar Track */}
      <div className="space-y-3 mb-6">
        <div className="flex justify-between items-center text-xs font-medium">
          <span className="flex items-center gap-1.5 text-theme-accent">
            <RefreshCw className="w-3.5 h-3.5" />
            Fixed Commitments ({recurringPct.toFixed(1)}%)
          </span>
          <span className="flex items-center gap-1.5 text-theme-warning">
            <ShoppingBag className="w-3.5 h-3.5" />
            Variable / Discretionary ({variablePct.toFixed(1)}%)
          </span>
        </div>

        <div className="w-full h-3.5 rounded-full bg-theme-elevated overflow-hidden flex p-0.5 border border-theme-border/40">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${recurringPct}%` }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="h-full rounded-l-full bg-theme-accent"
          />
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${variablePct}%` }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="h-full rounded-r-full bg-theme-warning"
          />
        </div>
      </div>

      {/* Two Column Breakdown Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* Left: Fixed Commitments */}
        <div className="p-4 rounded-xl bg-theme-base border border-theme-border/50 space-y-3">
          <div className="flex justify-between items-center">
            <span className="text-xs font-medium text-theme-secondary">
              Fixed Obligations
            </span>
            <span className="text-sm font-semibold text-theme-accent font-mono tabular-nums">
              {CURRENCY_SYMBOL}{recurringTotal.toLocaleString('en-IN')}
            </span>
          </div>

          <div className="space-y-1.5">
            {recurringCats.length === 0 ? (
              <p className="text-xs text-theme-tertiary">No fixed recurring commitments logged this month.</p>
            ) : (
              recurringCats.map(([catId, amt]) => {
                const cat = categoriesMap.get(catId);
                return (
                  <div key={catId} className="flex justify-between items-center text-xs">
                    <span className="text-theme-primary">{cat?.name || 'Fixed'}</span>
                    <span className="font-mono text-theme-secondary tabular-nums">
                      {CURRENCY_SYMBOL}{amt.toLocaleString('en-IN')}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Variable Discretionary Spends */}
        <div className="p-4 rounded-2xl bg-theme-surface/50 border border-theme-border/30 space-y-3">
          <div className="flex justify-between items-center">
            <span className="text-xs font-bold text-theme-secondary uppercase tracking-wider">
              Variable Daily Outflows
            </span>
            <span className="text-sm font-bold text-amber-400 font-mono tabular-nums">
              {CURRENCY_SYMBOL}{variableTotal.toLocaleString('en-IN')}
            </span>
          </div>

          <div className="space-y-1.5">
            {variableCats.length === 0 ? (
              <p className="text-xs text-theme-tertiary">No variable expenses logged yet.</p>
            ) : (
              variableCats.slice(0, 5).map(([catId, amt]) => {
                const cat = categoriesMap.get(catId);
                return (
                  <div key={catId} className="flex justify-between items-center text-xs">
                    <span className="text-theme-primary truncate max-w-[140px]">{cat?.name || 'Variable'}</span>
                    <span className="font-mono text-theme-secondary tabular-nums">
                      {CURRENCY_SYMBOL}{amt.toLocaleString('en-IN')}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
