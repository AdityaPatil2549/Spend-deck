'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { format, getDaysInMonth, parseISO } from 'date-fns';
import { useStore } from '@/store';
import { setBudgetAmount, setCategoryBudget } from '@/lib/budget';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { CategoryIcon } from '@/components/shared/CategoryIcon';
import { CURRENCY_SYMBOL } from '@/config/constants';
import { formatCurrency } from '@/lib/utils';
import { ArrowLeft, Check, Target, WarningCircle } from '@phosphor-icons/react/dist/ssr';
import { useHydrated } from '@/hooks/useHydrated';

const MONTHLY_BUDGET_PRESETS = [5000, 10000, 15000, 25000];

export default function CategoryLimitsPage() {
  const router = useRouter();
  const isHydrated = useHydrated();
  const user = useStore((s) => s.user);
  const householdId = useStore((s) => s.householdId);
  const categories = useStore((s) => s.categories);
  const budget = useStore((s) => s.budget);
  const setBudgetAmountOptimistic = useStore((s) => s.setBudgetAmountOptimistic);
  const setCategoryBudgetOptimistic = useStore((s) => s.setCategoryBudgetOptimistic);
  const selectedMonth = useStore((s) => s.selectedMonth);
  const addToast = useStore((s) => s.addToast);

  const [overallBudget, setOverallBudget] = useState<string>('');
  const [overallError, setOverallError] = useState<string>('');
  const [budgets, setBudgets] = useState<Record<string, string>>({});

  useEffect(() => {
    setOverallBudget(
      budget?.budgetAmount !== undefined && budget?.budgetAmount !== null
        ? String(budget.budgetAmount)
        : '0'
    );
    setOverallError('');
  }, [budget?.budgetAmount, selectedMonth]);

  useEffect(() => {
    const initial: Record<string, string> = {};
    if (budget?.categoryBudgets) {
      for (const [catId, amount] of Object.entries(budget.categoryBudgets)) {
        initial[catId] = String(amount);
      }
    }
    setBudgets(initial);
  }, [budget?.categoryBudgets, selectedMonth]);

  const expenseCategories = useMemo(
    () => categories.filter((c) => c.type !== 'income'),
    [categories]
  );

  const { monthLabel, daysInMonth } = useMemo(() => {
    const parsed = selectedMonth ? parseISO(`${selectedMonth}-01`) : new Date();
    const safeDate = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
    return {
      monthLabel: format(safeDate, 'MMMM yyyy'),
      daysInMonth: Math.max(getDaysInMonth(safeDate), 1),
    };
  }, [selectedMonth]);

  const parsedOverallAmount = useMemo(() => {
    const num = Number(overallBudget);
    if (!overallBudget.trim() || Number.isNaN(num) || num < 0 || !Number.isFinite(num)) {
      return 0;
    }
    return Math.round(num * 100) / 100;
  }, [overallBudget]);

  const totalCategoryCaps = useMemo(() => {
    return expenseCategories.reduce((sum, cat) => {
      const val = budgets[cat.id];
      if (!val || Number.isNaN(Number(val))) return sum;
      return sum + Math.max(0, Math.round(Number(val) * 100) / 100);
    }, 0);
  }, [expenseCategories, budgets]);

  const dailyAverageLimit = useMemo(
    () => Math.floor(parsedOverallAmount / daysInMonth),
    [parsedOverallAmount, daysInMonth]
  );

  const [isSaving, setIsSaving] = useState(false);
  const [isSavingOverall, setIsSavingOverall] = useState(false);

  const validateOverallBudget = (): number | null => {
    const trimmedOverall = overallBudget.trim();
    const parsedOverall = Number(trimmedOverall);
    if (
      trimmedOverall === '' ||
      Number.isNaN(parsedOverall) ||
      parsedOverall < 0 ||
      !Number.isFinite(parsedOverall)
    ) {
      setOverallError('Enter a valid monthly budget (0 or more).');
      return null;
    }
    return Math.round(parsedOverall * 100) / 100;
  };

  const savedOverallAmount = Number(budget?.budgetAmount ?? 0);
  const hasOverallChange =
    overallBudget.trim() !== '' &&
    !Number.isNaN(Number(overallBudget)) &&
    Math.round(Math.max(0, Number(overallBudget)) * 100) / 100 !== savedOverallAmount;

  const handleSaveOverall = async () => {
    if (!user) return;
    const nextOverallAmount = validateOverallBudget();
    if (nextOverallAmount === null) return;

    const overallChanged = !budget || savedOverallAmount !== nextOverallAmount;
    const targetHousehold = householdId || user.uid;
    const isGuestDemo = targetHousehold === 'guest_demo_household';

    setIsSavingOverall(true);
    try {
      if (!isGuestDemo && overallChanged) {
        await setBudgetAmount(targetHousehold, nextOverallAmount, selectedMonth);
      }
      if (overallChanged || !budget) {
        setBudgetAmountOptimistic(nextOverallAmount, selectedMonth);
      }
      addToast({ type: 'success', message: 'Overall monthly budget saved!' });
    } catch {
      addToast({ type: 'error', message: 'Failed to update overall monthly budget' });
    } finally {
      setIsSavingOverall(false);
    }
  };

  const handleSave = async () => {
    if (!user) return;
    const nextOverallAmount = validateOverallBudget();
    if (nextOverallAmount === null) return;

    const overallChanged =
      !budget || Number(budget.budgetAmount ?? 0) !== nextOverallAmount;

    const targetHousehold = householdId || user.uid;
    const isGuestDemo = targetHousehold === 'guest_demo_household';
    setIsSaving(true);
    try {
      const categoryUpdates: Array<{ catId: string; amount: number }> = [];
      for (const cat of expenseCategories) {
        const val = budgets[cat.id];
        if (val && !Number.isNaN(Number(val))) {
          const amount = Math.max(0, Math.round(Number(val) * 100) / 100);
          if (budget?.categoryBudgets?.[cat.id] !== amount) {
            categoryUpdates.push({ catId: cat.id, amount });
          }
        } else if (val === '' && budget?.categoryBudgets?.[cat.id] !== undefined) {
          categoryUpdates.push({ catId: cat.id, amount: 0 });
        }
      }

      if (!isGuestDemo) {
        const tasks: Array<Promise<void>> = [];
        if (overallChanged) {
          tasks.push(setBudgetAmount(targetHousehold, nextOverallAmount, selectedMonth));
        }
        for (const { catId, amount } of categoryUpdates) {
          tasks.push(setCategoryBudget(targetHousehold, catId, amount, selectedMonth));
        }
        if (tasks.length > 0) {
          await Promise.all(tasks);
        }
      }

      if (overallChanged) {
        setBudgetAmountOptimistic(nextOverallAmount, selectedMonth);
      }
      for (const { catId, amount } of categoryUpdates) {
        setCategoryBudgetOptimistic(catId, amount);
      }

      addToast({
        type: 'success',
        message: overallChanged && categoryUpdates.length === 0
          ? 'Monthly budget updated!'
          : 'Budget & category limits updated!',
      });
      router.back();
    } catch {
      addToast({ type: 'error', message: 'Failed to update budget limits' });
    } finally {
      setIsSaving(false);
    }
  };

  if (!isHydrated) return null;

  return (
    <div className="text-theme-primary flex flex-col font-body w-full max-w-3xl mx-auto pt-1 md:pt-4 pb-6">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 mb-5">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => router.back()}
            aria-label="Go back"
            className="p-2.5 -ml-2.5 rounded-full hover:bg-theme-surface transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent shrink-0"
          >
            <ArrowLeft className="w-5 h-5 sm:w-6 sm:h-6 text-theme-primary" />
          </button>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-theme-primary truncate">
              Budget & Category Limits
            </h1>
            <p className="text-xs sm:text-sm text-theme-secondary">
              {monthLabel}
            </p>
          </div>
        </div>
      </div>

        {/* Overall Monthly Budget Card */}
        <section
          aria-labelledby="overall-monthly-budget-heading"
          className="bg-theme-surface p-4 sm:p-5 rounded-2xl border border-theme-border shadow-sm mb-6 space-y-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-theme-accent/10 text-theme-accent flex items-center justify-center shrink-0">
                <Target className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2
                  id="overall-monthly-budget-heading"
                  className="text-base font-bold text-theme-primary"
                >
                  Overall Monthly Budget
                </h2>
                <p className="text-xs text-theme-secondary">
                  Total spending allowance across all categories for {monthLabel}.
                </p>
              </div>
            </div>

            <Button
              type="button"
              size="sm"
              variant={!budget || hasOverallChange ? 'primary' : 'outline'}
              onClick={handleSaveOverall}
              isLoading={isSavingOverall}
              disabled={isSaving}
              className="shrink-0"
            >
              {!hasOverallChange && budget ? (
                <>
                  <Check className="w-3.5 h-3.5" weight="bold" aria-hidden="true" />
                  <span>Saved</span>
                </>
              ) : (
                <span>Save</span>
              )}
            </Button>
          </div>

          <div>
            <div
              className={`relative flex items-center gap-2 rounded-xl bg-theme-base border transition-colors px-3.5 py-2 sm:px-4 sm:py-2.5 ${
                overallError
                  ? 'border-theme-danger focus-within:ring-2 focus-within:ring-theme-danger/25'
                  : 'border-theme-border focus-within:border-theme-accent focus-within:ring-2 focus-within:ring-theme-accent/20'
              }`}
            >
              <span
                className="text-2xl sm:text-3xl font-semibold font-mono text-theme-secondary select-none pointer-events-none shrink-0"
                aria-hidden="true"
              >
                {CURRENCY_SYMBOL}
              </span>
              <input
                type="number"
                min="0"
                step="any"
                inputMode="decimal"
                placeholder="0"
                aria-label="Overall monthly budget"
                aria-invalid={!!overallError}
                aria-describedby={overallError ? 'overall-budget-error' : undefined}
                value={overallBudget}
                onChange={(e) => {
                  setOverallBudget(e.target.value);
                  if (overallError) setOverallError('');
                }}
                className="w-full min-w-0 bg-transparent text-2xl sm:text-3xl font-semibold font-mono tracking-tight tabular-nums text-theme-primary placeholder:text-theme-tertiary focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
              />
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const next = Math.max(0, parsedOverallAmount - 500);
                    setOverallBudget(String(next));
                    if (overallError) setOverallError('');
                  }}
                  aria-label="Decrease monthly budget by 500"
                  className="px-2 py-1 rounded-lg bg-theme-surface hover:bg-theme-elevated border border-theme-border/70 text-xs font-mono font-semibold text-theme-secondary hover:text-theme-primary active:scale-95 transition-colors cursor-pointer"
                >
                  -500
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = parsedOverallAmount + 500;
                    setOverallBudget(String(next));
                    if (overallError) setOverallError('');
                  }}
                  aria-label="Increase monthly budget by 500"
                  className="px-2 py-1 rounded-lg bg-theme-surface hover:bg-theme-elevated border border-theme-border/70 text-xs font-mono font-semibold text-theme-secondary hover:text-theme-primary active:scale-95 transition-colors cursor-pointer"
                >
                  +500
                </button>
              </div>
            </div>
            {overallError && (
              <p id="overall-budget-error" className="mt-1.5 text-xs text-theme-danger" role="alert">
                {overallError}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {MONTHLY_BUDGET_PRESETS.map((preset) => {
              const isSelected = parsedOverallAmount === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setOverallBudget(String(preset));
                    setOverallError('');
                  }}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-theme-accent text-theme-on-accent border-theme-accent'
                      : 'bg-theme-base text-theme-secondary border-theme-border hover:border-theme-accent/60 hover:text-theme-primary'
                  }`}
                >
                  {formatCurrency(preset)}
                </button>
              );
            })}

            {totalCategoryCaps > 0 && totalCategoryCaps !== parsedOverallAmount && (
              <button
                type="button"
                onClick={() => {
                  setOverallBudget(String(totalCategoryCaps));
                  setOverallError('');
                }}
                className="px-3 py-1.5 rounded-full text-xs font-semibold border border-theme-accent/30 bg-theme-accent/10 text-theme-accent hover:bg-theme-accent/15 transition-colors cursor-pointer"
              >
                Match category caps ({formatCurrency(totalCategoryCaps)})
              </button>
            )}
          </div>

          <div className="pt-3 border-t border-theme-border/60 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-theme-secondary">
              {parsedOverallAmount > 0 ? (
                <>
                  Daily target: <strong className="text-theme-primary">{formatCurrency(dailyAverageLimit)}/day</strong> ({daysInMonth} days)
                </>
              ) : (
                'Set above 0 to activate daily safe-spend tracking.'
              )}
            </span>

            {totalCategoryCaps > 0 && parsedOverallAmount > 0 && (
              totalCategoryCaps > parsedOverallAmount ? (
                <span className="inline-flex items-center gap-1 font-medium text-theme-warning">
                  <WarningCircle className="w-3.5 h-3.5 shrink-0" />
                  Category caps exceed overall by {formatCurrency(totalCategoryCaps - parsedOverallAmount)}
                </span>
              ) : (
                <span className="text-theme-secondary">
                  {formatCurrency(parsedOverallAmount - totalCategoryCaps)} unallocated buffer
                </span>
              )
            )}
          </div>
        </section>

        {/* Category Limits Header */}
        <div className="flex items-baseline justify-between gap-2 mb-3">
          <div>
            <h2 className="text-base font-bold text-theme-primary">Category Limits</h2>
            <p className="text-xs sm:text-sm text-theme-secondary">
              Set specific monthly allowances per category. Leave blank for no limit.
            </p>
          </div>
          {totalCategoryCaps > 0 && (
            <span className="text-xs font-semibold text-theme-secondary tabular-nums shrink-0">
              {formatCurrency(totalCategoryCaps)} total
            </span>
          )}
        </div>

        {/* Categories List */}
        <div className="flex-1 space-y-2.5 sm:space-y-3">
          {expenseCategories.map((cat) => (
            <div key={cat.id} className="flex items-center gap-3 bg-theme-surface p-3.5 sm:p-4 rounded-2xl border border-theme-border shadow-sm">
              <div
                className="w-10 h-10 sm:w-12 sm:h-12 rounded-full flex items-center justify-center shrink-0"
                style={{ backgroundColor: `${cat.color}22`, color: cat.color }}
              >
                <CategoryIcon iconName={cat.icon || 'Package'} size={22} />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[15px] sm:text-[16px] font-semibold text-theme-primary truncate">{cat.name}</p>
              </div>
              <div className="w-32 shrink-0">
                <Input
                  type="number"
                  min="0"
                  step="any"
                  inputMode="decimal"
                  prefix={CURRENCY_SYMBOL}
                  placeholder="0"
                  aria-label={`Monthly limit for ${cat.name}`}
                  value={budgets[cat.id] || ''}
                  onChange={(e) => setBudgets((prev) => ({ ...prev, [cat.id]: e.target.value }))}
                  className="!text-right text-[15px] sm:text-[16px] font-mono font-semibold tabular-nums [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                />
              </div>
            </div>
          ))}
        </div>

        {/* Save Button */}
        <div className="mt-6 pt-5 border-t border-theme-border">
          <Button fullWidth onClick={handleSave} isLoading={isSaving} size="lg">
            Save Budget Limits
          </Button>
        </div>
    </div>
  );
}
