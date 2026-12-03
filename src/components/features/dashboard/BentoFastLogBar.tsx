'use client';

import React, { useMemo, useState } from 'react';
import { useStore } from '@/store';
import { useAddExpenseMutation } from '@/hooks/mutations/useExpenseMutations';
import { formatCurrency } from '@/lib/utils';
import { triggerHaptic } from '@/lib/haptics';
import { getLocalMonthString } from '@/lib/date-sharding';
import { normalizeAccounts } from '@/lib/accounts/normalize';
import { DEFAULT_QUICK_ADD_PRESETS } from '@/lib/user/index';
import { Plus, Lightning, SpinnerGap, SlidersHorizontal } from '@phosphor-icons/react/dist/ssr';
import { AddExpenseMorph } from '@/components/features/expenses/AddExpenseMorph';
import { CategoryIcon } from '@/components/shared/CategoryIcon';
import { QuickAddManager } from '@/components/features/settings/QuickAddManager';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/Dialog';
import type { QuickAddPreset } from '@/types/firestore';

export const BentoFastLogBar: React.FC = () => {
  const {
    user,
    householdId,
    accounts: rawAccounts,
    budget,
    categoriesMap,
    adjustTotalSpentOptimistic,
    addToast,
    quickAddPresets,
  } = useStore();

  const addExpenseMutation = useAddExpenseMutation();
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [isManageOpen, setIsManageOpen] = useState(false);

  const normalizedAccounts = useMemo(
    () => normalizeAccounts(rawAccounts),
    [rawAccounts]
  );

  const activePresets =
    quickAddPresets !== null ? quickAddPresets : DEFAULT_QUICK_ADD_PRESETS;

  const handleQuickAdd = async (preset: QuickAddPreset) => {
    if (!user) {
      addToast({ type: 'error', message: 'Please sign in to record expenses.' });
      return;
    }
    if (loadingId !== null) return;

    triggerHaptic('medium');
    setLoadingId(preset.id);

    const now = new Date();
    const expenseMonth = getLocalMonthString(now);
    const activeHouseholdId = householdId || user.uid;
    const defaultAccountId =
      normalizedAccounts.find((a) => a.id === 'bank' || a.type === 'bank')?.id ||
      normalizedAccounts[0]?.id ||
      'bank';

    try {
      await addExpenseMutation.mutateAsync({
        householdId: activeHouseholdId,
        userId: user.uid,
        input: {
          amount: preset.amount,
          categoryId: preset.categoryId,
          note: preset.note,
          date: now.toISOString(),
          accountId: defaultAccountId,
          type: 'expense',
        },
      });

      if (!budget?.id || budget.id === expenseMonth) {
        adjustTotalSpentOptimistic(preset.amount);
      }

      const limit = budget?.categoryBudgets?.[preset.categoryId];
      if (limit && (!budget?.id || budget.id === expenseMonth)) {
        const { expenses } = useStore.getState();
        const newTotal = expenses
          .filter(
            (e) =>
              !e.isDeleted &&
              e.categoryId === preset.categoryId &&
              e.type !== 'income' &&
              e.month === expenseMonth
          )
          .reduce((sum, e) => sum + e.amount, 0);
        const oldTotal = newTotal - preset.amount;
        const oldPct = oldTotal / limit;
        const newPct = newTotal / limit;
        const catName = categoriesMap.get(preset.categoryId)?.name || 'Category';

        if (oldPct < 1 && newPct >= 1) {
          addToast({ type: 'error', message: `You exceeded your ${catName} limit!` });
        } else if (oldPct < 0.9 && newPct >= 0.9) {
          addToast({ type: 'warning', message: `You reached 90% of your ${catName} limit.` });
        } else if (oldPct < 0.5 && newPct >= 0.5) {
          addToast({ type: 'warning', message: `You reached 50% of your ${catName} limit.` });
        }
      }

      addToast({
        type: 'success',
        message: `Logged ${preset.note} (${formatCurrency(preset.amount)})`,
      });
      triggerHaptic('heavy');
    } catch (error) {
      console.error('Failed to quick add expense:', error);
      addToast({ type: 'error', message: 'Failed to record expense. Please try again.' });
    } finally {
      setLoadingId(null);
    }
  };

  return (
    <>
      <div className="w-full rounded-2xl p-3 md:p-6 bg-theme-surface border border-theme-border/60 shadow-sm flex flex-col lg:flex-row items-start lg:items-center justify-between gap-2.5 md:gap-4">
        {/* Title & Guidance */}
        <div className="flex items-center justify-between w-full lg:w-auto gap-3 flex-shrink-0">
          <div className="flex items-center gap-2.5 md:gap-3">
            <div className="w-7 h-7 md:w-9 md:h-9 rounded-xl bg-theme-accent text-theme-on-accent flex items-center justify-center">
              <Lightning weight="duotone" className="w-3.5 h-3.5 md:w-4 md:h-4" />
            </div>
            <div>
              <h3 className="text-xs md:text-sm font-semibold text-theme-primary tracking-tight leading-none">
                Quick Log
              </h3>
              <p className="hidden md:block text-xs text-theme-secondary mt-1">
                Tap any preset to add a transaction
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsManageOpen(true)}
            aria-label="Add or edit Quick Log options"
            className="lg:hidden inline-flex items-center gap-1.5 px-2.5 py-1 md:px-3 md:py-1.5 rounded-xl bg-theme-base hover:bg-theme-elevated border border-theme-border text-xs font-semibold text-theme-primary transition-colors cursor-pointer shrink-0"
          >
            <SlidersHorizontal weight="duotone" className="w-3.5 h-3.5 text-theme-accent" aria-hidden="true" />
            <span>Options</span>
          </button>
        </div>

        {/* Preset Action Buttons */}
        <div className="flex items-center gap-1.5 md:gap-2 flex-nowrap overflow-x-auto scrollbar-none md:flex-wrap md:overflow-visible w-full lg:w-auto py-0.5">
          {activePresets.map((preset) => {
            const isBusy = loadingId === preset.id;
            const cat = categoriesMap.get(preset.categoryId);
            const iconName = cat?.icon || preset.icon || 'Tag';

            return (
              <button
                key={preset.id}
                onClick={() => handleQuickAdd(preset)}
                disabled={loadingId !== null}
                type="button"
                className="group flex items-center gap-1.5 md:gap-2 px-2.5 py-1.5 md:px-3 md:py-2 rounded-xl bg-theme-base hover:bg-theme-surface-hover border border-theme-border/60 hover:border-theme-accent/40 active:scale-95 transition-colors disabled:opacity-50 text-xs font-medium text-theme-primary cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent"
              >
                <span className="w-5 h-5 md:w-6 md:h-6 rounded-lg bg-theme-accent/10 text-theme-accent flex items-center justify-center flex-shrink-0">
                  {isBusy ? (
                    <SpinnerGap className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <CategoryIcon iconName={iconName} size={13} />
                  )}
                </span>

                <span className="font-medium whitespace-nowrap">{preset.note}</span>

                <span className="px-1.5 py-0.5 rounded-md bg-theme-elevated text-theme-primary font-mono font-semibold text-xs tabular-nums whitespace-nowrap">
                  ₹{preset.amount}
                </span>
              </button>
            );
          })}

          {/* Manage / Add Quick Log Presets */}
          <button
            type="button"
            onClick={() => setIsManageOpen(true)}
            aria-label="Add Quick Log option"
            className="hidden lg:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-theme-base hover:bg-theme-elevated border border-dashed border-theme-border hover:border-theme-accent/50 text-theme-primary transition-colors font-semibold text-xs active:scale-95 cursor-pointer shrink-0 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent"
          >
            <SlidersHorizontal weight="duotone" className="w-3.5 h-3.5 text-theme-accent" aria-hidden="true" />
            <span>Add / Edit Options</span>
          </button>

          {/* Custom One-Off Expense Trigger */}
          <AddExpenseMorph className="flex items-center gap-1.5 px-3 py-1.5 md:px-3.5 md:py-2 rounded-xl bg-theme-primary hover:opacity-90 text-theme-on-primary transition-colors font-semibold text-xs active:scale-95 cursor-pointer shrink-0 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent">
            <Plus weight="bold" className="w-3.5 h-3.5" />
            <span>Custom</span>
          </AddExpenseMorph>
        </div>
      </div>

      {/* Customize Quick Log Options Dialog */}
      <Dialog open={isManageOpen} onOpenChange={setIsManageOpen}>
        <DialogContent className="sm:max-w-lg max-h-[88dvh] overflow-y-auto bg-theme-surface border-theme-border rounded-2xl">
          <DialogHeader>
            <DialogTitle className="font-display text-lg font-semibold text-theme-primary">
              Customize Quick Log
            </DialogTitle>
            <DialogDescription className="text-xs text-theme-secondary">
              Add, edit, or reorder your 1-tap Dashboard presets via drag or priority arrows.
            </DialogDescription>
          </DialogHeader>
          <QuickAddManager />
        </DialogContent>
      </Dialog>
    </>
  );
};
