'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams, useRouter, usePathname } from 'next/navigation';
import { format, getDaysInMonth, parse, endOfMonth } from 'date-fns';
import { useStore } from '@/store';
import { AnimatedNumber } from '@/components/ui/motion/animated-number';
import { AnimatedGroup } from '@/components/ui/motion/animated-group';
import { ScrollProgress } from '@/components/ui/motion/scroll-progress';
import { TransactionSkeletonGroup } from '@/components/ui/Skeleton';
import { ProgressBar, type ProgressVariant } from '@/components/ui/ProgressBar';
import { CategoryIcon } from '@/components/shared/CategoryIcon';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { DEFAULT_CATEGORY_ID } from '@/config/categories';
import { CURRENCY_SYMBOL } from '@/config/constants';
import { calculateSpendPercentage, calculateVelocityMetrics } from '@/lib/finance-math';
import { fromPaise, sumRupees, toPaise } from '@/lib/money';
import { getRecentMonthTabs, listOlderSavedMonths } from '@/lib/expenses/activityPagination';
import { setBudgetAmount, setCategoryBudget } from '@/lib/budget';
import { formatCurrency } from '@/lib/utils';
import { useHydrated } from '@/hooks/useHydrated';
import {
  ArrowRight,
  CalendarDots as CalendarIcon,
  CaretDown,
  CaretLeft,
  CaretRight,
  Check,
  SlidersHorizontal,
  Target,
  TrendUp as TrendingUp,
  WarningCircle,
} from '@phosphor-icons/react/dist/ssr';

const MONTHLY_BUDGET_PRESETS = [5000, 10000, 15000, 25000];
type CategoryFilterMode = 'all' | 'capped' | 'active';

function getProgressVariant(percentageUsed: number, hasLimit: boolean): ProgressVariant {
  if (!hasLimit) return 'accent';
  if (percentageUsed >= 100) return 'danger';
  if (percentageUsed >= 85) return 'warning';
  return 'positive';
}

function BudgetsControlCenterContent() {
  const isHydrated = useHydrated();
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const [isMonthPickerOpen, setIsMonthPickerOpen] = useState(false);
  const [olderSavedMonths, setOlderSavedMonths] = useState<string[]>([]);
  const [isLoadingOlderMonths, setIsLoadingOlderMonths] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilterMode>('all');
  const [isEditingLimits, setIsEditingLimits] = useState<boolean>(
    searchParams.get('edit') === 'limits'
  );
  const monthPickerRef = useRef<HTMLDivElement>(null);

  const user = useStore((s) => s.user);
  const householdId = useStore((s) => s.householdId);
  const expenses = useStore((s) => s.expenses);
  const categories = useStore((s) => s.categories);
  const categoriesMap = useStore((s) => s.categoriesMap);
  const budget = useStore((s) => s.budget);
  const isExpensesLoading = useStore((s) => s.isExpensesLoading);
  const selectedMonth = useStore((s) => s.selectedMonth);
  const setSelectedMonth = useStore((s) => s.setSelectedMonth);
  const setBudgetAmountOptimistic = useStore((s) => s.setBudgetAmountOptimistic);
  const setCategoryBudgetOptimistic = useStore((s) => s.setCategoryBudgetOptimistic);
  const addToast = useStore((s) => s.addToast);

  useEffect(() => {
    if (searchParams.get('edit') === 'limits') {
      setIsEditingLimits(true);
    }
  }, [searchParams]);

  const recentMonths = useMemo(() => getRecentMonthTabs(6), []);
  const currentMonthKey = recentMonths[0]?.value ?? format(new Date(), 'yyyy-MM');
  const oldestQuickMonth = recentMonths[recentMonths.length - 1]?.value ?? currentMonthKey;
  const activeMonthKey = selectedMonth || currentMonthKey;

  const selectedMonthDate = useMemo(
    () => parse(activeMonthKey, 'yyyy-MM', new Date(2000, 0, 1)),
    [activeMonthKey]
  );

  const currentYear = Number(currentMonthKey.slice(0, 4)) || new Date().getFullYear();
  const [pickerYear, setPickerYear] = useState<number>(() => selectedMonthDate.getFullYear());

  useEffect(() => {
    setPickerYear(selectedMonthDate.getFullYear());
  }, [selectedMonthDate]);

  useEffect(() => {
    if (!isMonthPickerOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (monthPickerRef.current && !monthPickerRef.current.contains(event.target as Node)) {
        setIsMonthPickerOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsMonthPickerOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMonthPickerOpen]);

  useEffect(() => {
    if (!householdId || !oldestQuickMonth) {
      setOlderSavedMonths([]);
      setIsLoadingOlderMonths(false);
      return;
    }

    let cancelled = false;
    setIsLoadingOlderMonths(true);
    listOlderSavedMonths(householdId, oldestQuickMonth)
      .then((months) => {
        if (!cancelled) {
          setOlderSavedMonths(months);
          setIsLoadingOlderMonths(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setOlderSavedMonths([]);
          setIsLoadingOlderMonths(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [householdId, oldestQuickMonth]);

  const savedOlderMonthSet = useMemo(() => new Set(olderSavedMonths), [olderSavedMonths]);
  const isOlderMonthSelected = useMemo(
    () => Boolean(selectedMonth) && !recentMonths.some((m) => m.value === selectedMonth),
    [selectedMonth, recentMonths]
  );

  const monthLabel = useMemo(
    () => format(selectedMonthDate, 'MMMM yyyy'),
    [selectedMonthDate]
  );

  const monthDateRangeQuery = useMemo(() => {
    const start = `${activeMonthKey}-01`;
    const end = format(endOfMonth(selectedMonthDate), 'yyyy-MM-dd');
    return { start, end };
  }, [activeMonthKey, selectedMonthDate]);

  const isCurrentBudgetDoc = Boolean(budget && (!selectedMonth || budget.id === selectedMonth));
  const activeBudgetDoc = isCurrentBudgetDoc ? budget : null;

  // Month expenditure (non-deleted expenses only)
  const monthExpenseOnly = useMemo(
    () =>
      expenses.filter(
        (e) => !e.isDeleted && e.type !== 'income' && (!selectedMonth || e.month === selectedMonth)
      ),
    [expenses, selectedMonth]
  );

  const monthSpentSum = useMemo(
    () => sumRupees(monthExpenseOnly.map((e) => e.amount)),
    [monthExpenseOnly]
  );
  const totalSpent = activeBudgetDoc?.totalSpent ?? monthSpentSum;
  const savedOverallAmount = Number(activeBudgetDoc?.budgetAmount ?? 0);

  const summaryReferenceDate = useMemo(() => {
    const now = new Date();
    if (activeMonthKey === currentMonthKey) return now;
    const [y, m] = activeMonthKey.split('-').map(Number);
    if (!y || !m) return now;
    return new Date(y, m, 0);
  }, [activeMonthKey, currentMonthKey]);

  const velocity = useMemo(
    () => calculateVelocityMetrics(totalSpent, savedOverallAmount, summaryReferenceDate),
    [totalSpent, savedOverallAmount, summaryReferenceDate]
  );

  // Per-category spending in integer paise
  const categorySpentMap = useMemo(() => {
    const paiseMap = new Map<string, number>();
    for (const e of monthExpenseOnly) {
      const prev = paiseMap.get(e.categoryId) ?? 0;
      paiseMap.set(e.categoryId, prev + toPaise(e.amount));
    }
    const rupeeMap = new Map<string, number>();
    paiseMap.forEach((p, catId) => {
      rupeeMap.set(catId, fromPaise(p));
    });
    return rupeeMap;
  }, [monthExpenseOnly]);

  const topCategory = useMemo(() => {
    if (categorySpentMap.size === 0) return { name: 'None', amount: 0, percent: 0 };
    let topId = DEFAULT_CATEGORY_ID;
    let maxAmt = 0;
    categorySpentMap.forEach((amt, catId) => {
      if (amt > maxAmt) {
        maxAmt = amt;
        topId = catId;
      }
    });
    const catInfo = categoriesMap.get(topId) || categoriesMap.get(DEFAULT_CATEGORY_ID);
    const denominator = monthSpentSum || totalSpent;
    const percent = denominator > 0 ? (maxAmt / denominator) * 100 : 0;
    return {
      name: catInfo?.name || 'Unknown',
      amount: maxAmt,
      percent,
    };
  }, [categorySpentMap, categoriesMap, monthSpentSum, totalSpent]);

  const expenseCategories = useMemo(
    () => categories.filter((c) => c.type !== 'income'),
    [categories]
  );

  // Limit editor state (merged from /settings/limits)
  const [overallBudgetInput, setOverallBudgetInput] = useState<string>('');
  const [overallError, setOverallError] = useState<string>('');
  const [categoryCapInputs, setCategoryCapInputs] = useState<Record<string, string>>({});
  const [isSavingOverall, setIsSavingOverall] = useState(false);
  const [isSavingAll, setIsSavingAll] = useState(false);

  const syncEditorFromStore = useCallback(() => {
    setOverallBudgetInput(
      activeBudgetDoc?.budgetAmount !== undefined && activeBudgetDoc?.budgetAmount !== null
        ? String(activeBudgetDoc.budgetAmount)
        : '0'
    );
    setOverallError('');
    const nextCaps: Record<string, string> = {};
    if (activeBudgetDoc?.categoryBudgets) {
      for (const [catId, amount] of Object.entries(activeBudgetDoc.categoryBudgets)) {
        nextCaps[catId] = amount > 0 ? String(amount) : '';
      }
    }
    setCategoryCapInputs(nextCaps);
  }, [activeBudgetDoc]);

  useEffect(() => {
    syncEditorFromStore();
  }, [syncEditorFromStore, activeMonthKey]);

  const parsedOverallInput = useMemo(() => {
    const num = Number(overallBudgetInput);
    if (!overallBudgetInput.trim() || Number.isNaN(num) || num < 0 || !Number.isFinite(num)) {
      return 0;
    }
    return Math.round(num * 100) / 100;
  }, [overallBudgetInput]);

  const savedCategoryCapsTotal = useMemo(() => {
    return expenseCategories.reduce((sum, cat) => {
      const val = activeBudgetDoc?.categoryBudgets?.[cat.id] ?? 0;
      return sum + (val > 0 ? val : 0);
    }, 0);
  }, [expenseCategories, activeBudgetDoc?.categoryBudgets]);

  const draftCategoryCapsTotal = useMemo(() => {
    return expenseCategories.reduce((sum, cat) => {
      const val = categoryCapInputs[cat.id];
      if (!val || Number.isNaN(Number(val))) return sum;
      return sum + Math.max(0, Math.round(Number(val) * 100) / 100);
    }, 0);
  }, [expenseCategories, categoryCapInputs]);

  const daysInMonth = Math.max(getDaysInMonth(selectedMonthDate), 1);
  const draftDailyTarget = Math.floor(parsedOverallInput / daysInMonth);

  const hasOverallChange =
    overallBudgetInput.trim() !== '' &&
    !Number.isNaN(Number(overallBudgetInput)) &&
    Math.round(Math.max(0, Number(overallBudgetInput)) * 100) / 100 !== savedOverallAmount;

  const hasCategoryCapChanges = useMemo(() => {
    return expenseCategories.some((cat) => {
      const raw = categoryCapInputs[cat.id] ?? '';
      const draft = raw.trim() && !Number.isNaN(Number(raw))
        ? Math.max(0, Math.round(Number(raw) * 100) / 100)
        : 0;
      const saved = activeBudgetDoc?.categoryBudgets?.[cat.id] ?? 0;
      return draft !== saved;
    });
  }, [expenseCategories, categoryCapInputs, activeBudgetDoc?.categoryBudgets]);

  const validateOverallBudget = (): number | null => {
    const trimmed = overallBudgetInput.trim();
    const parsed = Number(trimmed);
    if (trimmed === '' || Number.isNaN(parsed) || parsed < 0 || !Number.isFinite(parsed)) {
      setOverallError('Enter a valid monthly budget (0 or more).');
      return null;
    }
    return Math.round(parsed * 100) / 100;
  };

  const handleSaveOverall = async () => {
    if (!user) return;
    const nextOverall = validateOverallBudget();
    if (nextOverall === null) return;

    const overallChanged = !activeBudgetDoc || savedOverallAmount !== nextOverall;
    const targetHousehold = householdId || user.uid;
    const isGuestDemo = targetHousehold === 'guest_demo_household';

    setIsSavingOverall(true);
    try {
      if (!isGuestDemo && overallChanged) {
        await setBudgetAmount(targetHousehold, nextOverall, activeMonthKey);
      }
      if (overallChanged || !activeBudgetDoc) {
        setBudgetAmountOptimistic(nextOverall, activeMonthKey);
      }
      addToast({ type: 'success', message: 'Overall monthly budget saved!' });
    } catch {
      addToast({ type: 'error', message: 'Failed to update overall monthly budget' });
    } finally {
      setIsSavingOverall(false);
    }
  };

  const handleSaveAllLimits = async () => {
    if (!user) return;
    const nextOverall = validateOverallBudget();
    if (nextOverall === null) return;

    const overallChanged = !activeBudgetDoc || savedOverallAmount !== nextOverall;
    const targetHousehold = householdId || user.uid;
    const isGuestDemo = targetHousehold === 'guest_demo_household';

    setIsSavingAll(true);
    try {
      const categoryUpdates: Array<{ catId: string; amount: number }> = [];
      for (const cat of expenseCategories) {
        const val = categoryCapInputs[cat.id];
        if (val && !Number.isNaN(Number(val))) {
          const amount = Math.max(0, Math.round(Number(val) * 100) / 100);
          if ((activeBudgetDoc?.categoryBudgets?.[cat.id] ?? 0) !== amount) {
            categoryUpdates.push({ catId: cat.id, amount });
          }
        } else if ((!val || val.trim() === '') && (activeBudgetDoc?.categoryBudgets?.[cat.id] ?? 0) > 0) {
          categoryUpdates.push({ catId: cat.id, amount: 0 });
        }
      }

      if (!isGuestDemo) {
        const tasks: Array<Promise<void>> = [];
        if (overallChanged) {
          tasks.push(setBudgetAmount(targetHousehold, nextOverall, activeMonthKey));
        }
        for (const { catId, amount } of categoryUpdates) {
          tasks.push(setCategoryBudget(targetHousehold, catId, amount, activeMonthKey));
        }
        if (tasks.length > 0) {
          await Promise.all(tasks);
        }
      }

      if (overallChanged || !activeBudgetDoc) {
        setBudgetAmountOptimistic(nextOverall, activeMonthKey);
      }
      for (const { catId, amount } of categoryUpdates) {
        setCategoryBudgetOptimistic(catId, amount);
      }

      addToast({
        type: 'success',
        message:
          overallChanged && categoryUpdates.length === 0
            ? 'Monthly budget updated!'
            : 'Budget & category limits updated!',
      });
      setIsEditingLimits(false);
      if (searchParams.get('edit') === 'limits') {
        router.replace(pathname, { scroll: false });
      }
    } catch {
      addToast({ type: 'error', message: 'Failed to update budget limits' });
    } finally {
      setIsSavingAll(false);
    }
  };

  const handleToggleEditLimits = () => {
    if (isEditingLimits) {
      syncEditorFromStore();
      setIsEditingLimits(false);
      if (searchParams.get('edit') === 'limits') {
        router.replace(pathname, { scroll: false });
      }
    } else {
      syncEditorFromStore();
      setCategoryFilter('all');
      setIsEditingLimits(true);
    }
  };

  const handleSelectMonth = (monthKey: string) => {
    setSelectedMonth(monthKey);
    setIsMonthPickerOpen(false);
  };

  const categoryRows = useMemo(() => {
    return expenseCategories
      .map((cat) => {
        const spent = categorySpentMap.get(cat.id) ?? 0;
        const savedLimit = activeBudgetDoc?.categoryBudgets?.[cat.id] ?? 0;
        const capPct = savedLimit > 0 ? calculateSpendPercentage(spent, savedLimit) : 0;
        const sharePct = totalSpent > 0 ? calculateSpendPercentage(spent, totalSpent) : 0;
        return {
          cat,
          spent,
          savedLimit,
          capPct,
          sharePct,
          remaining: fromPaise(toPaise(savedLimit) - toPaise(spent)),
        };
      })
      .filter((row) => {
        if (isEditingLimits || categoryFilter === 'all') return true;
        if (categoryFilter === 'capped') return row.savedLimit > 0;
        return row.spent > 0 || row.savedLimit > 0;
      });
  }, [expenseCategories, categorySpentMap, activeBudgetDoc?.categoryBudgets, totalSpent, isEditingLimits, categoryFilter]);

  const totalFrac = totalSpent % 1 !== 0 ? (totalSpent % 1).toFixed(2).substring(1) : '';
  const topFrac = topCategory.amount % 1 !== 0 ? (topCategory.amount % 1).toFixed(2).substring(1) : '';

  if (!isHydrated) {
    return (
      <div className="bg-theme-base text-theme-primary flex min-h-screen font-body w-full p-6">
        <TransactionSkeletonGroup count={6} />
      </div>
    );
  }

  return (
    <div className="bg-theme-base text-theme-primary flex min-h-screen font-body w-full">
      <ScrollProgress className="top-0 z-50 bg-theme-accent" />

      <div className="flex-1 w-full pb-8 md:py-2 md:px-8 md:pb-32 overflow-y-auto">
        {/* Page Header & Month Controls */}
        <div className="max-w-6xl mx-auto mb-5 md:mb-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-4 md:mb-6">
            <div>
              <span className="text-xs font-sans font-semibold text-theme-accent px-2 py-0.5 md:px-2.5 rounded-md bg-theme-accent/10 border border-theme-accent/20">
                Monthly Budget
              </span>
              <h1 className="font-sans text-xl md:text-3xl font-bold text-theme-primary tracking-tight mt-1">
                Budgets
              </h1>
              <p className="hidden md:block text-xs text-theme-secondary mt-0.5">
                Monthly spending caps, daily pacing, and category allowances for {monthLabel}
              </p>
            </div>

            <div className="flex items-center gap-2 self-start sm:self-auto">
              <Link
                href={`/transactions?date=custom&from=${monthDateRangeQuery.start}&to=${monthDateRangeQuery.end}`}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-theme-surface hover:bg-theme-elevated border border-theme-border/60 text-xs font-semibold text-theme-secondary hover:text-theme-primary transition-colors shadow-sm"
              >
                <span>View Activity</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>

              <Button
                type="button"
                size="sm"
                variant={isEditingLimits ? 'outline' : 'primary'}
                data-testid="budgets-edit-limits-toggle"
                onClick={handleToggleEditLimits}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isEditingLimits ? 'Done Editing' : 'Edit Limits'}</span>
              </Button>
            </div>
          </div>

          {/* Month Selector Strip */}
          <div className="flex items-center justify-between gap-4 pb-3 md:pb-4 border-b border-theme-border/30">
            <div className="relative w-full flex items-center gap-4">
              <nav className="flex gap-4 overflow-x-auto min-w-0 hide-scrollbar snap-x" aria-label="Budget months">
                {recentMonths.map((m) => {
                  const isActive = activeMonthKey === m.value;
                  return (
                    <button
                      key={m.value}
                      type="button"
                      onClick={() => handleSelectMonth(m.value)}
                      className={`snap-start whitespace-nowrap pb-2 font-sans text-xs uppercase tracking-wider font-semibold transition-colors cursor-pointer ${
                        isActive
                          ? 'text-theme-accent border-b-2 border-theme-accent'
                          : 'text-theme-secondary hover:text-theme-primary'
                      }`}
                    >
                      {m.label}
                    </button>
                  );
                })}
              </nav>

              {/* Older Months Selector */}
              <div ref={monthPickerRef} className="relative flex-shrink-0">
                <button
                  type="button"
                  data-testid="budget-select-month-trigger"
                  aria-expanded={isMonthPickerOpen}
                  aria-haspopup="dialog"
                  onClick={() => setIsMonthPickerOpen((prev) => !prev)}
                  className={`whitespace-nowrap pb-2 inline-flex items-center gap-1.5 font-sans text-xs uppercase tracking-wider font-semibold transition-colors cursor-pointer ${
                    isOlderMonthSelected || isMonthPickerOpen
                      ? 'text-theme-accent border-b-2 border-theme-accent'
                      : 'text-theme-secondary hover:text-theme-primary'
                  }`}
                >
                  <CalendarIcon className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {isOlderMonthSelected
                      ? format(selectedMonthDate, 'MMM yyyy')
                      : 'Select Month'}
                  </span>
                  <CaretDown
                    className={`w-3 h-3 transition-transform duration-150 ${
                      isMonthPickerOpen ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>

                {isMonthPickerOpen && (
                  <div
                    role="dialog"
                    aria-label="Select budget month"
                    data-testid="budget-month-picker-popover"
                    className="absolute right-0 md:left-0 top-full mt-2 w-72 max-w-[calc(100vw-2rem)] z-40 rounded-2xl bg-theme-surface border border-theme-border shadow-xl p-3.5 space-y-3"
                  >
                    {olderSavedMonths.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-theme-tertiary">
                          Saved Older Months
                        </p>
                        <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                          {olderSavedMonths.map((monthKey) => {
                            const active = activeMonthKey === monthKey;
                            const parsed = parse(monthKey, 'yyyy-MM', new Date(2000, 0, 1));
                            return (
                              <button
                                key={monthKey}
                                type="button"
                                data-testid={`saved-older-month-${monthKey}`}
                                onClick={() => handleSelectMonth(monthKey)}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                                  active
                                    ? 'bg-theme-accent text-theme-on-accent font-semibold'
                                    : 'bg-theme-base hover:bg-theme-elevated border border-theme-border/60 text-theme-primary'
                                }`}
                              >
                                {format(parsed, 'MMM yyyy')}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {isLoadingOlderMonths && olderSavedMonths.length === 0 && (
                      <p className="text-[11px] text-theme-tertiary">Checking saved months...</p>
                    )}

                    <div className="space-y-2 pt-1 border-t border-theme-border/40">
                      <div className="flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() => setPickerYear((y) => y - 1)}
                          aria-label="Previous year"
                          className="p-1.5 rounded-lg hover:bg-theme-elevated text-theme-secondary hover:text-theme-primary transition-colors cursor-pointer"
                        >
                          <CaretLeft className="w-3.5 h-3.5" />
                        </button>
                        <span className="text-xs font-mono font-semibold text-theme-primary">
                          {pickerYear}
                        </span>
                        <button
                          type="button"
                          onClick={() => setPickerYear((y) => Math.min(currentYear, y + 1))}
                          disabled={pickerYear >= currentYear}
                          aria-label="Next year"
                          className="p-1.5 rounded-lg hover:bg-theme-elevated text-theme-secondary hover:text-theme-primary disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                        >
                          <CaretRight className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="grid grid-cols-4 gap-1.5">
                        {Array.from({ length: 12 }, (_, idx) => {
                          const monthKey = `${pickerYear}-${String(idx + 1).padStart(2, '0')}`;
                          const isFuture = monthKey > currentMonthKey;
                          const isSelected = activeMonthKey === monthKey;
                          const hasSavedEntries = savedOlderMonthSet.has(monthKey);
                          const shortLabel = format(new Date(pickerYear, idx, 1), 'MMM');

                          return (
                            <button
                              key={monthKey}
                              type="button"
                              disabled={isFuture}
                              data-testid={`month-grid-${monthKey}`}
                              onClick={() => handleSelectMonth(monthKey)}
                              className={`relative py-1.5 px-2 rounded-lg text-xs font-medium transition-colors ${
                                isSelected
                                  ? 'bg-theme-accent text-theme-on-accent font-semibold cursor-pointer'
                                  : isFuture
                                    ? 'text-theme-tertiary/40 cursor-not-allowed'
                                    : 'text-theme-primary hover:bg-theme-elevated bg-theme-base/60 cursor-pointer'
                              }`}
                            >
                              <span>{shortLabel}</span>
                              {hasSavedEntries && !isSelected && (
                                <span
                                  className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-theme-accent"
                                  aria-hidden="true"
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Compact Phone Summary Strip (< 768px only) */}
        <div className="md:hidden mb-5 rounded-2xl bg-theme-surface border border-theme-border/60 shadow-sm divide-y divide-theme-border/40">
          <div className="grid grid-cols-3 divide-x divide-theme-border/50">
            <div className="p-3 min-w-0">
              <span className="block text-[11px] font-medium text-theme-secondary truncate">
                Spent
              </span>
              <span className="block text-sm font-semibold text-theme-primary tabular-nums truncate mt-0.5">
                {formatCurrency(totalSpent)}
              </span>
            </div>
            <div className="p-3 min-w-0">
              <span className="block text-[11px] font-medium text-theme-secondary truncate">
                {savedOverallAmount > 0
                  ? velocity.isOverBudget
                    ? 'Over Budget'
                    : 'Remaining'
                  : 'Top Category'}
              </span>
              <span
                className={`block text-sm font-semibold tabular-nums font-mono truncate mt-0.5 ${
                  savedOverallAmount > 0 && velocity.isOverBudget
                    ? 'text-theme-danger'
                    : 'text-theme-accent'
                }`}
              >
                {savedOverallAmount > 0
                  ? formatCurrency(Math.abs(velocity.remainingBudget))
                  : topCategory.name}
              </span>
            </div>
            <div className="p-3 min-w-0">
              <span className="block text-[11px] font-medium text-theme-secondary truncate">
                Safe / Day
              </span>
              <span className="block text-sm font-semibold text-theme-primary tabular-nums truncate mt-0.5">
                {formatCurrency(velocity.safeDailySpend)}
              </span>
            </div>
          </div>

          {savedOverallAmount > 0 && (
            <div className="px-3 py-2.5 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-theme-secondary">
                <span>Monthly limit: {formatCurrency(savedOverallAmount)}</span>
                <span className="font-mono font-semibold text-theme-primary">
                  {velocity.percentageUsed}%
                </span>
              </div>
              <ProgressBar
                value={totalSpent}
                max={savedOverallAmount}
                variant={getProgressVariant(velocity.percentageUsed, true)}
                label="Monthly budget progress"
              />
            </div>
          )}
        </div>

        {/* Desktop Summary Grid (>= 768px) */}
        <div className="hidden md:block">
          <AnimatedGroup preset="scale" className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-5 mb-8">
            {/* Monthly Limit & Spent */}
            <div className="rounded-2xl p-5 sm:p-6 bg-theme-surface border border-theme-border/60 shadow-sm flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="font-sans text-xs font-medium text-theme-secondary">
                  Total Spent
                </span>
                {savedOverallAmount > 0 && (
                  <span className="text-xs font-mono font-semibold text-theme-secondary tabular-nums">
                    of {formatCurrency(savedOverallAmount)} ({velocity.percentageUsed}%)
                  </span>
                )}
              </div>
              <span className="font-sans text-3xl sm:text-4xl font-semibold text-theme-primary flex items-baseline tracking-tight tabular-nums">
                {CURRENCY_SYMBOL}
                <AnimatedNumber value={Math.floor(totalSpent)} />
                {totalFrac && <span className="text-xl text-theme-tertiary">{totalFrac}</span>}
              </span>
              <div className="mt-4 space-y-2">
                {savedOverallAmount > 0 ? (
                  <>
                    <ProgressBar
                      value={totalSpent}
                      max={savedOverallAmount}
                      variant={getProgressVariant(velocity.percentageUsed, true)}
                      label="Overall monthly budget utilization"
                    />
                    <div className="flex items-center justify-between text-xs">
                      <span
                        className={
                          velocity.isOverBudget
                            ? 'text-theme-danger font-semibold'
                            : 'text-theme-secondary'
                        }
                      >
                        {velocity.isOverBudget
                          ? `Over limit by ${formatCurrency(Math.abs(velocity.remainingBudget))}`
                          : `${formatCurrency(velocity.remainingBudget)} remaining`}
                      </span>
                      <span className="text-theme-tertiary font-mono">
                        {velocity.daysRemaining}d left
                      </span>
                    </div>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsEditingLimits(true)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-theme-accent hover:underline cursor-pointer"
                  >
                    <Target className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Set a monthly budget cap</span>
                  </button>
                )}
              </div>
            </div>

            {/* Safe Daily Spend & Pacing */}
            <div className="rounded-2xl p-5 sm:p-6 bg-theme-surface border border-theme-border/60 shadow-sm flex flex-col justify-between">
              <span className="font-sans text-xs font-medium text-theme-secondary mb-2">
                Safe Daily Spend
              </span>
              <span className="font-sans text-3xl sm:text-4xl font-semibold text-theme-primary flex items-baseline tracking-tight tabular-nums">
                {formatCurrency(velocity.safeDailySpend)}
              </span>
              <div className="mt-auto pt-4 flex items-center justify-between gap-2 text-xs text-theme-secondary">
                <span className="inline-flex items-center gap-1.5">
                  <TrendingUp className="w-3.5 h-3.5 text-theme-accent" aria-hidden="true" />
                  {savedOverallAmount > 0
                    ? velocity.paceVariance >= 0
                      ? `${formatCurrency(velocity.paceVariance)} under pace`
                      : `${formatCurrency(Math.abs(velocity.paceVariance))} ahead of pace`
                    : 'Set a limit for daily runway'}
                </span>
                {totalSpent > 0 && (
                  <span className="text-theme-tertiary font-mono tabular-nums">
                    Avg {formatCurrency(velocity.dailyAverage)}/d
                  </span>
                )}
              </div>
            </div>

            {/* Top Category & Category Caps Allocation */}
            <div className="rounded-2xl p-5 sm:p-6 bg-theme-surface border border-theme-border/60 shadow-sm flex flex-col justify-between">
              <span className="font-sans text-xs font-medium text-theme-secondary mb-2">
                Top Category
              </span>
              <span className="font-sans text-2xl font-semibold text-theme-primary mb-1 truncate">
                {topCategory.name}
              </span>
              <span className="font-sans text-base font-semibold text-theme-accent flex items-baseline gap-0 tabular-nums font-mono">
                {CURRENCY_SYMBOL}
                <AnimatedNumber value={Math.floor(topCategory.amount)} />
                {topFrac}
              </span>
              <div className="mt-auto pt-4 space-y-2">
                <div className="w-full bg-theme-elevated rounded-full h-1.5 overflow-hidden">
                  <div
                    className="bg-theme-accent h-full rounded-full transition-all duration-1000"
                    style={{ width: `${Math.min(100, topCategory.percent)}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-xs text-theme-secondary">
                  <span>{Math.round(topCategory.percent)}% of outflow</span>
                  {savedCategoryCapsTotal > 0 && (
                    <span className="font-mono tabular-nums text-theme-tertiary">
                      {formatCurrency(savedCategoryCapsTotal)} capped
                    </span>
                  )}
                </div>
              </div>
            </div>
          </AnimatedGroup>
        </div>

        {/* Inline Overall Monthly Limit Editor (shown when editing limits) */}
        {isEditingLimits && (
          <section
            aria-labelledby="overall-monthly-budget-heading"
            data-testid="overall-budget-editor"
            className="max-w-6xl mx-auto bg-theme-surface p-4 sm:p-5 rounded-2xl border border-theme-accent/35 shadow-sm mb-6 space-y-4"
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
                variant={!activeBudgetDoc || hasOverallChange ? 'primary' : 'outline'}
                onClick={handleSaveOverall}
                isLoading={isSavingOverall}
                disabled={isSavingAll}
                className="shrink-0"
              >
                {!hasOverallChange && activeBudgetDoc ? (
                  <>
                    <Check className="w-3.5 h-3.5" weight="bold" aria-hidden="true" />
                    <span>Saved</span>
                  </>
                ) : (
                  <span>Save Limit</span>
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
                  value={overallBudgetInput}
                  onChange={(e) => {
                    setOverallBudgetInput(e.target.value);
                    if (overallError) setOverallError('');
                  }}
                  className="w-full min-w-0 bg-transparent text-2xl sm:text-3xl font-semibold font-mono tracking-tight tabular-nums text-theme-primary placeholder:text-theme-tertiary focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                />
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const next = Math.max(0, parsedOverallInput - 500);
                      setOverallBudgetInput(String(next));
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
                      const next = parsedOverallInput + 500;
                      setOverallBudgetInput(String(next));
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
                const isSelected = parsedOverallInput === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setOverallBudgetInput(String(preset));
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

              {draftCategoryCapsTotal > 0 && draftCategoryCapsTotal !== parsedOverallInput && (
                <button
                  type="button"
                  onClick={() => {
                    setOverallBudgetInput(String(draftCategoryCapsTotal));
                    setOverallError('');
                  }}
                  className="px-3 py-1.5 rounded-full text-xs font-semibold border border-theme-accent/30 bg-theme-accent/10 text-theme-accent hover:bg-theme-accent/15 transition-colors cursor-pointer"
                >
                  Match category caps ({formatCurrency(draftCategoryCapsTotal)})
                </button>
              )}
            </div>

            <div className="pt-3 border-t border-theme-border/60 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-theme-secondary">
                {parsedOverallInput > 0 ? (
                  <>
                    Daily target: <strong className="text-theme-primary">{formatCurrency(draftDailyTarget)}/day</strong> ({daysInMonth} days)
                  </>
                ) : (
                  'Set above 0 to activate daily safe-spend tracking.'
                )}
              </span>

              {draftCategoryCapsTotal > 0 && parsedOverallInput > 0 && (
                draftCategoryCapsTotal > parsedOverallInput ? (
                  <span className="inline-flex items-center gap-1 font-medium text-theme-warning">
                    <WarningCircle className="w-3.5 h-3.5 shrink-0" />
                    Category caps exceed overall by {formatCurrency(draftCategoryCapsTotal - parsedOverallInput)}
                  </span>
                ) : (
                  <span className="text-theme-secondary">
                    {formatCurrency(parsedOverallInput - draftCategoryCapsTotal)} unallocated buffer
                  </span>
                )
              )}
            </div>
          </section>
        )}

        {/* Category Budgets & Pacing Section */}
        <section className="max-w-6xl mx-auto" aria-labelledby="category-budgets-heading">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <h2
                id="category-budgets-heading"
                className="font-sans text-lg md:text-xl font-bold text-theme-primary"
              >
                Category Budgets
              </h2>
              <p className="text-xs text-theme-secondary">
                {isEditingLimits
                  ? 'Set per-category caps beside live monthly spending. Leave blank for no cap.'
                  : 'Spent vs. allowance per category. Tap a row to inspect its transactions.'}
              </p>
            </div>

            {!isEditingLimits && (
              <div className="flex items-center gap-1.5 bg-theme-surface border border-theme-border/60 p-1 rounded-xl self-start sm:self-auto">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'capped', label: 'With Limits' },
                    { id: 'active', label: 'Has Spend' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setCategoryFilter(tab.id)}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      categoryFilter === tab.id
                        ? 'bg-theme-accent text-theme-on-accent shadow-sm'
                        : 'text-theme-secondary hover:text-theme-primary'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {isExpensesLoading ? (
            <div className="pt-2">
              <TransactionSkeletonGroup count={5} />
            </div>
          ) : categoryRows.length === 0 ? (
            <div className="rounded-2xl border border-theme-border/60 bg-theme-surface p-8 text-center space-y-3">
              <p className="text-sm font-semibold text-theme-primary">
                {categoryFilter === 'capped'
                  ? `No category caps set for ${monthLabel}`
                  : `No category spending recorded in ${monthLabel}`}
              </p>
              <p className="text-xs text-theme-secondary">
                {categoryFilter === 'capped'
                  ? 'Switch to All or tap Edit Limits to assign monthly category allowances.'
                  : 'Log an expense or switch the filter to All to configure category caps.'}
              </p>
              <div className="flex items-center justify-center gap-2 pt-1">
                <Button type="button" size="sm" variant="outline" onClick={() => setCategoryFilter('all')}>
                  Show All Categories
                </Button>
                <Button type="button" size="sm" onClick={handleToggleEditLimits}>
                  Edit Limits
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {categoryRows.map(({ cat, spent, savedLimit, capPct, sharePct, remaining }) => {
                const hasCap = savedLimit > 0;
                const progressMax = hasCap ? savedLimit : Math.max(totalSpent, spent, 1);
                const progressVariant = getProgressVariant(capPct, hasCap);
                const drilldownHref = `/transactions?cat=${encodeURIComponent(cat.id)}&date=custom&from=${monthDateRangeQuery.start}&to=${monthDateRangeQuery.end}`;

                return (
                  <div
                    key={cat.id}
                    data-testid={`budget-category-row-${cat.id}`}
                    className="rounded-2xl border border-theme-border/60 bg-theme-surface p-4 shadow-sm transition-colors hover:border-theme-accent/35"
                  >
                    <div className="flex items-center gap-3.5">
                      <div
                        className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center shrink-0"
                        style={{ backgroundColor: `${cat.color}22`, color: cat.color }}
                      >
                        <CategoryIcon iconName={cat.icon || 'Package'} size={22} />
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-baseline justify-between gap-2 mb-1.5">
                          <Link
                            href={drilldownHref}
                            className="font-sans text-sm sm:text-base font-semibold text-theme-primary hover:text-theme-accent transition-colors truncate inline-flex items-center gap-1"
                            aria-label={`View ${cat.name} transactions for ${monthLabel}`}
                          >
                            <span className="truncate">{cat.name}</span>
                            {!isEditingLimits && (
                              <ArrowRight className="w-3.5 h-3.5 opacity-60 shrink-0" aria-hidden="true" />
                            )}
                          </Link>

                          {!isEditingLimits && (
                            <span className="text-xs sm:text-sm font-mono tabular-nums shrink-0">
                              <strong className="text-theme-primary font-semibold">
                                {formatCurrency(spent)}
                              </strong>
                              {hasCap ? (
                                <span className="text-theme-tertiary">
                                  {' '}
                                  / {formatCurrency(savedLimit)}
                                </span>
                              ) : (
                                <span className="text-theme-tertiary"> · No cap</span>
                              )}
                            </span>
                          )}
                        </div>

                        <ProgressBar
                          value={spent}
                          max={progressMax}
                          variant={progressVariant}
                          label={`${cat.name} monthly spend progress`}
                        />

                        <div className="flex items-center justify-between gap-2 mt-1.5 text-[11px] sm:text-xs">
                          {hasCap ? (
                            <>
                              <span
                                className={
                                  remaining < 0
                                    ? 'text-theme-danger font-semibold'
                                    : capPct >= 85
                                      ? 'text-theme-warning font-medium'
                                      : 'text-theme-secondary'
                                }
                              >
                                {remaining < 0
                                  ? `Over cap by ${formatCurrency(Math.abs(remaining))}`
                                  : `${formatCurrency(remaining)} left`}
                              </span>
                              <span className="font-mono font-semibold tabular-nums text-theme-secondary">
                                {capPct}%
                              </span>
                            </>
                          ) : (
                            <>
                              <span className="text-theme-secondary">
                                {isEditingLimits
                                  ? `Spent this month: ${formatCurrency(spent)}`
                                  : spent > 0
                                    ? `${Math.round(sharePct)}% of monthly spend`
                                    : 'No spend yet'}
                              </span>
                              {!isEditingLimits && (
                                <button
                                  type="button"
                                  onClick={handleToggleEditLimits}
                                  className="text-theme-accent font-semibold hover:underline cursor-pointer"
                                >
                                  Set cap
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </div>

                      {isEditingLimits && (
                        <div className="w-28 sm:w-36 shrink-0">
                          <Input
                            type="number"
                            min="0"
                            step="any"
                            inputMode="decimal"
                            prefix={CURRENCY_SYMBOL}
                            placeholder="0"
                            aria-label={`Monthly limit for ${cat.name}`}
                            value={categoryCapInputs[cat.id] || ''}
                            onChange={(e) =>
                              setCategoryCapInputs((prev) => ({
                                ...prev,
                                [cat.id]: e.target.value,
                              }))
                            }
                            className="!text-right text-sm sm:text-base font-mono font-semibold tabular-nums [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {isEditingLimits && (
            <div className="mt-6 pt-5 border-t border-theme-border/60 flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-3">
              <Button
                type="button"
                variant="outline"
                onClick={handleToggleEditLimits}
                disabled={isSavingAll}
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={handleSaveAllLimits}
                isLoading={isSavingAll}
                disabled={isSavingOverall && !hasOverallChange && !hasCategoryCapChanges}
                size="lg"
              >
                Save Budget &amp; Category Limits
              </Button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export default function ExpensesPage() {
  return (
    <Suspense
      fallback={
        <div className="bg-theme-base text-theme-primary flex min-h-screen font-body w-full p-6">
          <TransactionSkeletonGroup count={6} />
        </div>
      }
    >
      <BudgetsControlCenterContent />
    </Suspense>
  );
}
