'use client';

import React, { useState } from 'react';
import { useStore } from '@/store';
import { useAddExpenseMutation } from '@/hooks/mutations/useExpenseMutations';
import { formatCurrency } from '@/lib/utils';
import { triggerHaptic } from '@/lib/haptics';
import { Plus, Zap, Coffee, Utensils, Bus, FileText, ShoppingBag, Loader2 } from 'lucide-react';
import { AddExpenseMorph } from '@/components/features/expenses/AddExpenseMorph';
import type { QuickAddPreset } from '@/types/firestore';

const STUDENT_PRESETS: QuickAddPreset[] = [
  { id: 'chai', amount: 15, categoryId: 'snacks', note: 'Chai', icon: 'Coffee', color: '#f59e0b' },
  { id: 'canteen', amount: 40, categoryId: 'food', note: 'Canteen Meal', icon: 'Utensils', color: '#10b981' },
  { id: 'metro', amount: 30, categoryId: 'transport', note: 'Metro / Auto', icon: 'BusFront', color: '#3b82f6' },
  { id: 'xerox', amount: 20, categoryId: 'stationery', note: 'Xerox / Notes', icon: 'FileText', color: '#6b7280' },
  { id: 'snacks', amount: 100, categoryId: 'food', note: 'Evening Snacks', icon: 'ShoppingBag', color: '#ef4444' },
];

export const BentoFastLogBar: React.FC = () => {
  const {
    user,
    householdId,
    accounts,
    adjustTotalSpentOptimistic,
    addToast,
    quickAddPresets,
  } = useStore();

  const addExpenseMutation = useAddExpenseMutation();
  const [loadingId, setLoadingId] = useState<string | null>(null);

  const activePresets =
    quickAddPresets && quickAddPresets.length > 0 ? quickAddPresets : STUDENT_PRESETS;

  const handleQuickAdd = async (preset: QuickAddPreset) => {
    if (!user) return;

    // Tactile haptic pulse
    triggerHaptic('medium');
    setLoadingId(preset.id);

    const now = new Date();
    const defaultUpiAccountId =
      accounts.find((a) => a.id === 'bank' || a.type === 'bank')?.id || 'bank';

    try {
      const data = {
        amount: preset.amount,
        categoryId: preset.categoryId,
        note: preset.note,
        date: now.toISOString(),
        accountId: defaultUpiAccountId,
      };

      await addExpenseMutation.mutateAsync({
        householdId: householdId || user.uid,
        userId: user.uid,
        input: data,
      });

      adjustTotalSpentOptimistic(preset.amount);
      addToast({ type: 'success', message: `Logged ${preset.note} (${formatCurrency(preset.amount)})` });
      triggerHaptic('heavy');
    } catch (error) {
      console.error('Failed to quick add expense:', error);
      addToast({ type: 'error', message: 'Failed to record expense. Rolled back.' });
    } finally {
      setLoadingId(null);
    }
  };

  return (
    <div className="w-full rounded-2xl p-5 sm:p-6 bg-theme-surface border border-theme-border/60 shadow-sm flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
      {/* Title & Guidance */}
      <div className="flex items-center gap-3 flex-shrink-0">
        <div className="w-9 h-9 rounded-xl bg-theme-accent text-theme-on-accent flex items-center justify-center">
          <Zap className="w-4 h-4 stroke-[2]" />
        </div>
        <div>
          <h3 className="text-sm font-semibold text-theme-primary tracking-tight leading-none">
            Quick Log
          </h3>
          <p className="text-xs text-theme-secondary mt-1">
            Tap any preset to add a transaction
          </p>
        </div>
      </div>

      {/* Preset Action Buttons */}
      <div className="flex items-center gap-2 flex-wrap w-full lg:w-auto py-0.5">
        {activePresets.map((preset) => {
          const isBusy = loadingId === preset.id;

          return (
            <button
              key={preset.id}
              onClick={() => handleQuickAdd(preset)}
              disabled={loadingId !== null}
              type="button"
              className="group flex items-center gap-2 px-3 py-2 rounded-xl bg-theme-base hover:bg-theme-surface-hover border border-theme-border/60 hover:border-theme-accent/40 active:scale-95 transition-colors disabled:opacity-50 text-xs font-medium text-theme-primary cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent"
            >
              <span className="w-6 h-6 rounded-lg bg-theme-accent/10 text-theme-accent flex items-center justify-center flex-shrink-0">
                {isBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : preset.id === 'chai' ? (
                  <Coffee className="w-3.5 h-3.5" aria-hidden="true" />
                ) : preset.id === 'canteen' ? (
                  <Utensils className="w-3.5 h-3.5" aria-hidden="true" />
                ) : preset.id === 'metro' ? (
                  <Bus className="w-3.5 h-3.5" aria-hidden="true" />
                ) : preset.id === 'xerox' ? (
                  <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
                )}
              </span>

              <span className="font-medium whitespace-nowrap">{preset.note}</span>

              <span className="px-1.5 py-0.5 rounded-md bg-theme-elevated text-theme-primary font-mono font-semibold text-xs tabular-nums whitespace-nowrap">
                ₹{preset.amount}
              </span>
            </button>
          );
        })}

        {/* Custom Expense Trigger */}
        <AddExpenseMorph className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-theme-primary hover:opacity-90 text-theme-on-primary transition-colors font-semibold text-xs active:scale-95 cursor-pointer shrink-0 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent">
          <Plus className="w-3.5 h-3.5 stroke-[2]" />
          <span>Custom</span>
        </AddExpenseMorph>
      </div>
    </div>
  );
};
