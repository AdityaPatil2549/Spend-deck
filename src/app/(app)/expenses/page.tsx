'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams, useRouter, usePathname } from 'next/navigation';
import { format, getDate, getDaysInMonth, parse } from 'date-fns';
import { useStore } from '@/store';
import { AnimatedNumber } from '@/components/ui/motion/animated-number';
import { ScrollProgress } from '@/components/ui/motion/scroll-progress';
import { TransactionSkeletonGroup } from '@/components/ui/Skeleton';
import { ProgressBar, type ProgressVariant } from '@/components/ui/ProgressBar';
import { CategoryIcon } from '@/components/shared/CategoryIcon';
import { MonthTimelineSelector } from '@/components/shared/MonthTimelineSelector';
import { StatusPill } from '@/components/ui/StatusPill';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { DEFAULT_CATEGORY_ID } from '@/config/categories';
import { CURRENCY_SYMBOL } from '@/config/constants';
import { calculateSpendPercentage, calculateVelocityMetrics } from '@/lib/finance-math';
import { fromPaise, sumRupees, toPaise } from '@/lib/money';
import { isMonthlyBudgetExpense } from '@/lib/expenses/filters';
import { setBudgetAmount, setCategoryBudget } from '@/lib/budget';
import { enqueueOutboxMutation, isNetworkOnline } from '@/lib/sync/outboxWorker';
import { isTransientNetworkError, withTimeout } from '@/lib/utils/async';
import { formatCurrency } from '@/lib/utils';
import { useHydrated } from '@/hooks/useHydrated';
import {
  ArrowRight,
  Check,
  PencilSimple,
  ShieldCheck,
  SlidersHorizontal,
  Target,
  TrendUp as TrendingUp,
  WarningCircle,
  X,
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

  const [categoryFilter, setCategoryFilter] = useState<CategoryFilterMode>('all');
  const [isEditingLimits, setIsEditingLimits] = useState<boolean>(
    searchParams.get('edit') === 'limits'
  );
  const [isEditingOverall, setIsEditingOverall] = useState<boolean>(false);
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);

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

  const currentMonthKey = useMemo(() => format(new Date(), 'yyyy-MM'), []);
  const activeMonthKey = selectedMonth || currentMonthKey;
  const isCurrentCalendarMonth = activeMonthKey === currentMonthKey;

  const selectedMonthDate = useMemo(
    () => parse(activeMonthKey, 'yyyy-MM', new Date(2000, 0, 1)),
    [activeMonthKey]
  );

  const monthLabel = useMemo(() => format(selectedMonthDate, 'MMMM yyyy'), [selectedMonthDate]);

  const isCurrentBudgetDoc = Boolean(budget && (!selectedMonth || budget.id === selectedMonth));
  const activeBudgetDoc = isCurrentBudgetDoc ? budget : null;

  // Month expenditure (non-deleted Monthly Budget expenses only; excludes From Savings)
  const monthExpenseOnly = useMemo(
    () =>
      expenses.filter(
        (e) => isMonthlyBudgetExpense(e) && (!selectedMonth || e.month === selectedMonth)
      ),
    [expenses, selectedMonth]
  );

  const monthSpentSum = useMemo(
    () => sumRupees(monthExpenseOnly.map((e) => e.amount)),
    [monthExpenseOnly]
  );
  const totalSpent = monthSpentSum || activeBudgetDoc?.totalSpent || 0;
  const savedOverallAmount = Number(activeBudgetDoc?.budgetAmount ?? 0);

  const summaryReferenceDate = useMemo(() => {
    const now = new Date();
    if (isCurrentCalendarMonth) return now;
    const [y, m] = activeMonthKey.split('-').map(Number);
    if (!y || !m) return now;
    return new Date(y, m, 0);
  }, [activeMonthKey, isCurrentCalendarMonth]);

  const velocity = useMemo(
    () => calculateVelocityMetrics(totalSpent, savedOverallAmount, summaryReferenceDate),
    [totalSpent, savedOverallAmount, summaryReferenceDate]
  );

  const daysInMonth = Math.max(getDaysInMonth(selectedMonthDate), 1);
  const currentDayInMonth = isCurrentCalendarMonth
    ? Math.min(daysInMonth, Math.max(getDate(new Date()), 1))
    : daysInMonth;
  const monthProgressPct = Math.min(100, Math.round((currentDayInMonth / daysInMonth) * 100));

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

  // Limit editor state
  const [overallBudgetInput, setOverallBudgetInput] = useState<string>('');
  const [overallError, setOverallError] = useState<string>('');
  const [categoryCapInputs, setCategoryCapInputs] = useState<Record<string, string>>({});
  const [isSavingOverall, setIsSavingOverall] = useState(false);
  const [savingCategoryId, setSavingCategoryId] = useState<string | null>(null);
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

  const cappedCount = useMemo(
    () => expenseCategories.filter((cat) => (activeBudgetDoc?.categoryBudgets?.[cat.id] ?? 0) > 0).length,
    [expenseCategories, activeBudgetDoc?.categoryBudgets]
  );

  const draftCategoryCapsTotal = useMemo(() => {
    return expenseCategories.reduce((sum, cat) => {
      const val = categoryCapInputs[cat.id];
      if (!val || Number.isNaN(Number(val))) return sum;
      return sum + Math.max(0, Math.round(Number(val) * 100) / 100);
    }, 0);
  }, [expenseCategories, categoryCapInputs]);

  const draftDailyTarget = Math.floor(parsedOverallInput / daysInMonth);

  const hasOverallChange =
    overallBudgetInput.trim() !== '' &&
    !Number.isNaN(Number(overallBudgetInput)) &&
    Math.round(Math.max(0, Number(overallBudgetInput)) * 100) / 100 !== savedOverallAmount;

  const hasCategoryCapChanges = useMemo(() => {
    return expenseCategories.some((cat) => {
      const raw = categoryCapInputs[cat.id] ?? '';
      const draft =
        raw.trim() && !Number.isNaN(Number(raw))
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

  const persistBudgetAmount = async (targetHousehold: string, amount: number, month: string): Promise<boolean> => {
    if (!isNetworkOnline()) {
      await enqueueOutboxMutation(targetHousehold, 'budget_amount', { budgetAmount: amount, month }, false);
      return true;
    }
    try {
      await withTimeout(setBudgetAmount(targetHousehold, amount, month), 6_000, 'Budget save timed out');
      return false;
    } catch (err) {
      if (!isNetworkOnline() || isTransientNetworkError(err)) {
        await enqueueOutboxMutation(targetHousehold, 'budget_amount', { budgetAmount: amount, month }, false);
        return true;
      }
      throw err;
    }
  };

  const persistCategoryBudget = async (
    targetHousehold: string,
    catId: string,
    amount: number,
    month: string
  ): Promise<boolean> => {
    if (!isNetworkOnline()) {
      await enqueueOutboxMutation(
        targetHousehold,
        'category_budget',
        { categoryId: catId, amount, month },
        false
      );
      return true;
    }
    try {
      await withTimeout(setCategoryBudget(targetHousehold, catId, amount, month), 6_000, 'Category cap save timed out');
      return false;
    } catch (err) {
      if (!isNetworkOnline() || isTransientNetworkError(err)) {
        await enqueueOutboxMutation(
          targetHousehold,
          'category_budget',
          { categoryId: catId, amount, month },
          false
        );
        return true;
      }
      throw err;
    }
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
      let queuedOffline = false;
      if (!isGuestDemo && overallChanged) {
        queuedOffline = await persistBudgetAmount(targetHousehold, nextOverall, activeMonthKey);
      }
      if (overallChanged || !activeBudgetDoc) {
        setBudgetAmountOptimistic(nextOverall, activeMonthKey);
      }
      setIsEditingOverall(false);
      addToast({
        type: 'success',
        message: queuedOffline
          ? 'Monthly budget saved locally (will sync when online)'
          : 'Overall monthly budget saved!',
      });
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

      let queuedOffline = false;
      if (!isGuestDemo) {
        const tasks: Array<Promise<boolean>> = [];
        if (overallChanged) {
          tasks.push(persistBudgetAmount(targetHousehold, nextOverall, activeMonthKey));
        }
        for (const { catId, amount } of categoryUpdates) {
          tasks.push(persistCategoryBudget(targetHousehold, catId, amount, activeMonthKey));
        }
        if (tasks.length > 0) {
          const results = await Promise.all(tasks);
          queuedOffline = results.some(Boolean);
        }
      }

      if (overallChanged || !activeBudgetDoc) {
        setBudgetAmountOptimistic(nextOverall, activeMonthKey);
      }
      for (const { catId, amount } of categoryUpdates) {
        setCategoryBudgetOptimistic(catId, amount, activeMonthKey);
      }

      addToast({
        type: 'success',
        message: queuedOffline
          ? 'Budget changes saved locally (will sync when online)'
          : overallChanged && categoryUpdates.length === 0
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

  const handleSaveCategoryCap = async (catId: string, catName: string) => {
    if (!user) return;
    const raw = (categoryCapInputs[catId] ?? '').trim();
    const parsed = raw === '' ? 0 : Number(raw);
    if (Number.isNaN(parsed) || parsed < 0 || !Number.isFinite(parsed)) {
      addToast({ type: 'error', message: `Enter a valid limit for ${catName} (0 or more).` });
      return;
    }

    const amount = Math.round(parsed * 100) / 100;
    const saved = activeBudgetDoc?.categoryBudgets?.[catId] ?? 0;
    if (amount === saved && activeBudgetDoc) return;

    const targetHousehold = householdId || user.uid;
    const isGuestDemo = targetHousehold === 'guest_demo_household';

    setSavingCategoryId(catId);
    try {
      let queuedOffline = false;
      if (!isGuestDemo) {
        queuedOffline = await persistCategoryBudget(targetHousehold, catId, amount, activeMonthKey);
      }
      setCategoryBudgetOptimistic(catId, amount, activeMonthKey);
      setCategoryCapInputs((prev) => ({
        ...prev,
        [catId]: amount > 0 ? String(amount) : '',
      }));
      if (editingCategoryId === catId) {
        setEditingCategoryId(null);
      }
      addToast({
        type: 'success',
        message: queuedOffline
          ? `${catName} limit saved locally (will sync when online)`
          : amount > 0
            ? `${catName} limit saved (${formatCurrency(amount)})`
            : `${catName} cap cleared`,
      });
    } catch {
      addToast({ type: 'error', message: `Failed to save ${catName} limit` });
    } finally {
      setSavingCategoryId(null);
    }
  };

  const handleStartSingleCategoryEdit = (catId: string, savedLimit: number) => {
    setCategoryCapInputs((prev) => ({
      ...prev,
      [catId]: savedLimit > 0 ? String(savedLimit) : '',
    }));
    setEditingCategoryId(catId);
  };

  const handleCancelSingleCategoryEdit = (catId: string, savedLimit: number) => {
    setCategoryCapInputs((prev) => ({
      ...prev,
      [catId]: savedLimit > 0 ? String(savedLimit) : '',
    }));
    setEditingCategoryId(null);
  };

  const handleStartOverallEdit = () => {
    syncEditorFromStore();
    setIsEditingOverall(true);
  };

  const handleCancelOverallEdit = () => {
    syncEditorFromStore();
    setIsEditingOverall(false);
  };

  const handleToggleEditLimits = () => {
    if (isEditingLimits) {
      syncEditorFromStore();
      setIsEditingLimits(false);
      setIsEditingOverall(false);
      setEditingCategoryId(null);
      if (searchParams.get('edit') === 'limits') {
        router.replace(pathname, { scroll: false });
      }
    } else {
      syncEditorFromStore();
      setIsEditingOverall(false);
      setEditingCategoryId(null);
      setCategoryFilter('all');
      setIsEditingLimits(true);
    }
  };

  // Build Category Envelope models with daily headroom, live draft preview, and smart overview sorting
  const allCategoryModels = useMemo(() => {
    return expenseCategories.map((cat) => {
      const spent = categorySpentMap.get(cat.id) ?? 0;
      const savedLimit = activeBudgetDoc?.categoryBudgets?.[cat.id] ?? 0;
      const rawDraft = (categoryCapInputs[cat.id] ?? '').trim();
      const parsedDraft = rawDraft === '' ? 0 : Number(rawDraft);
      const draftLimit =
        !Number.isNaN(parsedDraft) && parsedDraft >= 0 && Number.isFinite(parsedDraft)
          ? Math.round(parsedDraft * 100) / 100
          : savedLimit;
      const isRowEditing = isEditingLimits || editingCategoryId === cat.id;
      const effectiveLimit = isRowEditing ? draftLimit : savedLimit;
      const capPct = effectiveLimit > 0 ? calculateSpendPercentage(spent, effectiveLimit) : 0;
      const sharePct = totalSpent > 0 ? calculateSpendPercentage(spent, totalSpent) : 0;
      const remaining = fromPaise(toPaise(effectiveLimit) - toPaise(spent));
      const safePerDay =
        effectiveLimit > 0 && remaining > 0
          ? Math.floor(remaining / Math.max(velocity.daysRemaining, 1))
          : 0;
      return {
        cat,
        spent,
        savedLimit,
        draftLimit,
        effectiveLimit,
        isCapDirty: draftLimit !== savedLimit,
        capPct,
        sharePct,
        remaining,
        safePerDay,
      };
    });
  }, [
    expenseCategories,
    categorySpentMap,
    activeBudgetDoc?.categoryBudgets,
    categoryCapInputs,
    isEditingLimits,
    editingCategoryId,
    totalSpent,
    velocity.daysRemaining,
  ]);

  const categoryRows = useMemo(() => {
    const filtered = allCategoryModels.filter((row) => {
      if (isEditingLimits || editingCategoryId === row.cat.id || categoryFilter === 'all') return true;
      if (categoryFilter === 'capped') return row.savedLimit > 0;
      return row.spent > 0 || row.savedLimit > 0;
    });

    if (isEditingLimits) {
      // Keep stable configured order while editing limits so rows never shift under focus
      return filtered;
    }

    // Prioritize over-cap / active envelopes first, then uncapped spending, then idle categories
    return [...filtered].sort((a, b) => {
      if (a.savedLimit > 0 && b.savedLimit === 0) return -1;
      if (a.savedLimit === 0 && b.savedLimit > 0) return 1;
      if (a.savedLimit > 0 && b.savedLimit > 0 && b.capPct !== a.capPct) {
        return b.capPct - a.capPct;
      }
      return b.spent - a.spent;
    });
  }, [allCategoryModels, isEditingLimits, editingCategoryId, categoryFilter]);

  // Actionable planner insights: uncapped spend leakage & hottest watchlist envelope
  const plannerInsights = useMemo(() => {
    const uncappedWithSpend = allCategoryModels.filter((r) => r.savedLimit === 0 && r.spent > 0);
    const uncappedTotal = sumRupees(uncappedWithSpend.map((r) => r.spent));
    const watchlist = allCategoryModels
      .filter((r) => r.savedLimit > 0 && r.capPct >= 85)
      .sort((a, b) => b.capPct - a.capPct);
    return {
      uncappedCount: uncappedWithSpend.length,
      uncappedTotal,
      topWatch: watchlist[0] ?? null,
    };
  }, [allCategoryModels]);

  const totalFrac = totalSpent % 1 !== 0 ? (totalSpent % 1).toFixed(2).substring(1) : '';
  const heroPrimaryAmount =
    savedOverallAmount > 0 ? Math.abs(velocity.remainingBudget) : totalSpent;

  const runwayTone: 'positive' | 'warning' | 'danger' | 'neutral' =
    savedOverallAmount <= 0
      ? 'neutral'
      : velocity.isOverBudget
        ? 'danger'
        : velocity.percentageUsed >= 85 || velocity.paceVariance < 0
          ? 'warning'
          : 'positive';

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
        <div className="max-w-6xl mx-auto space-y-6">
          {/* Editorial Riviera Masthead */}
          <header className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div>
                <span className="text-xs font-sans font-semibold text-theme-accent px-2.5 py-0.5 rounded-md bg-theme-accent/10 border border-theme-accent/20 inline-flex items-center gap-1.5">
                  <span>Monthly Treasury</span>
                  <span aria-hidden="true">·</span>
                  <span>{monthLabel}</span>
                </span>
                <h1 className="font-headline text-2xl md:text-4xl font-semibold text-theme-primary tracking-tight mt-1.5">
                  Budgets
                </h1>
                <p className="hidden md:block text-xs sm:text-sm text-theme-secondary mt-0.5">
                  Allocate your monthly allowance, protect category envelopes, and pace daily spend.
                </p>
              </div>

              <div className="flex items-center gap-2 self-start sm:self-auto">
                <Link
                  href={`/transactions?month=${activeMonthKey}`}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-theme-surface hover:bg-theme-elevated border border-theme-border text-xs font-semibold text-theme-secondary hover:text-theme-primary transition-colors shadow-sm"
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

            <MonthTimelineSelector
              value={activeMonthKey}
              onChange={(m) => setSelectedMonth(m)}
              householdId={householdId}
              testIdPrefix="budget"
            />
          </header>

          {/* Editorial Runway Hero Card */}
          <section
            aria-label="Monthly budget runway overview"
            className="rounded-2xl bg-theme-surface border border-theme-border shadow-sm overflow-hidden"
          >
            <div className="grid grid-cols-1 lg:grid-cols-12">
              {/* Left Focal Runway Panel */}
              <div className="lg:col-span-7 p-5 sm:p-7 flex flex-col justify-between lg:border-r lg:border-theme-border/60">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <StatusPill variant={runwayTone}>
                      {savedOverallAmount <= 0 ? (
                        <>
                          <Target className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>No Monthly Cap</span>
                        </>
                      ) : velocity.isOverBudget ? (
                        <>
                          <WarningCircle className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Over Monthly Cap</span>
                        </>
                      ) : velocity.percentageUsed >= 85 ? (
                        <>
                          <WarningCircle className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Approaching Limit</span>
                        </>
                      ) : (
                        <>
                          <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Healthy Runway</span>
                        </>
                      )}
                    </StatusPill>

                    {savedOverallAmount > 0 && (
                      <button
                        type="button"
                        data-testid="overall-budget-adjust-btn"
                        onClick={isEditingOverall ? handleCancelOverallEdit : handleStartOverallEdit}
                        className="text-xs font-mono font-semibold text-theme-secondary hover:text-theme-accent transition-colors cursor-pointer"
                      >
                        {isEditingOverall ? 'Close Editor' : `Cap: ${formatCurrency(savedOverallAmount)} · Adjust`}
                      </button>
                    )}
                  </div>

                  <p className="text-xs font-medium text-theme-secondary pt-1">
                    {savedOverallAmount <= 0
                      ? `Total Spent in ${monthLabel}`
                      : velocity.isOverBudget
                        ? `Over Monthly Cap in ${monthLabel}`
                        : `Remaining Allowance · ${monthLabel}`}
                  </p>

                  <div className="flex items-baseline gap-2 flex-wrap">
                    <h2 className="font-headline text-3xl sm:text-5xl font-semibold leading-none tracking-tight text-theme-primary tabular-nums flex items-baseline">
                      {savedOverallAmount > 0 && velocity.isOverBudget && (
                        <span className="mr-1 text-theme-danger">-</span>
                      )}
                      <span className="text-2xl sm:text-3xl text-theme-secondary mr-1 select-none">
                        {CURRENCY_SYMBOL}
                      </span>
                      <AnimatedNumber value={Math.floor(heroPrimaryAmount)} />
                      {savedOverallAmount <= 0 && totalFrac && (
                        <span className="text-xl text-theme-tertiary">{totalFrac}</span>
                      )}
                    </h2>
                  </div>
                </div>

                {/* Pace Needle Utilization Bar */}
                <div className="mt-6 pt-4 border-t border-theme-border/40 space-y-2.5">
                  {savedOverallAmount > 0 ? (
                    <>
                      <div className="flex items-center justify-between text-xs tabular-nums">
                        <span className="text-theme-secondary">
                          Spent{' '}
                          <strong className="text-theme-primary font-mono font-semibold">
                            {formatCurrency(totalSpent)}
                          </strong>
                        </span>
                        <span className="font-mono font-semibold text-theme-primary">
                          {velocity.percentageUsed}% utilized
                        </span>
                      </div>

                      <div className={`relative ${isCurrentCalendarMonth ? 'pt-5' : 'pt-1'}`}>
                        {isCurrentCalendarMonth && (
                          <div
                            className="absolute top-0 -translate-x-1/2 flex flex-col items-center pointer-events-none z-20"
                            style={{ left: `${monthProgressPct}%` }}
                            title={`Day ${currentDayInMonth} of ${daysInMonth} (${monthProgressPct}% through month)`}
                          >
                            <span className="px-1.5 py-0.5 rounded bg-theme-primary text-theme-on-primary text-[10px] font-mono font-semibold leading-none shadow-sm whitespace-nowrap">
                              Today · D{currentDayInMonth}
                            </span>
                          </div>
                        )}

                        <div
                          role="progressbar"
                          aria-label="Overall monthly budget utilization"
                          aria-valuemin={0}
                          aria-valuemax={savedOverallAmount}
                          aria-valuenow={Math.round(totalSpent)}
                          className="relative w-full h-3 bg-theme-elevated/80 rounded-full overflow-visible p-0.5 border border-theme-border/40"
                        >
                          <div className="w-full h-full rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-700 ease-out ${
                                velocity.isOverBudget
                                  ? 'bg-theme-danger'
                                  : velocity.percentageUsed >= 85 || velocity.paceVariance < 0
                                    ? 'bg-theme-warning'
                                    : 'bg-theme-positive'
                              }`}
                              style={{ width: `${Math.min(100, velocity.percentageUsed)}%` }}
                            />
                          </div>

                          {isCurrentCalendarMonth && (
                            <div
                              className="absolute -top-1 -bottom-1 w-0.5 bg-theme-primary rounded-full z-10 ring-2 ring-theme-surface pointer-events-none"
                              style={{ left: `${monthProgressPct}%` }}
                              aria-hidden="true"
                            />
                          )}
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <p className="text-xs text-theme-secondary">
                        Set a monthly cap to unlock daily safe-spend guidance and envelope pace tracking.
                      </p>
                      <Button
                        type="button"
                        size="sm"
                        data-testid="overall-budget-set-btn"
                        onClick={handleStartOverallEdit}
                      >
                        Set Monthly Cap
                      </Button>
                    </div>
                  )}
                </div>
              </div>

              {/* Right Treasury Telemetry Rail */}
              <div className="lg:col-span-5 bg-theme-base/55 border-t lg:border-t-0 border-theme-border/60 p-5 sm:p-7 flex flex-col justify-between divide-y divide-theme-border/50">
                <div className="pb-3.5 flex items-center justify-between gap-3">
                  <div>
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-theme-tertiary block">
                      Safe Daily Allowance
                    </span>
                    <span className="text-lg sm:text-xl font-headline font-semibold text-theme-primary tabular-nums">
                      {formatCurrency(velocity.safeDailySpend)}
                      <span className="text-xs font-sans font-normal text-theme-secondary">/day</span>
                    </span>
                  </div>
                  <div className="text-right text-xs">
                    <span className="font-mono font-semibold text-theme-primary block tabular-nums">
                      {isCurrentCalendarMonth ? `${velocity.daysRemaining}d left` : `${daysInMonth}d cycle`}
                    </span>
                    <span className="text-theme-secondary font-mono tabular-nums">
                      Avg {formatCurrency(velocity.dailyAverage)}/d
                    </span>
                  </div>
                </div>

                <div className="py-3.5 flex items-center justify-between gap-3">
                  <div>
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-theme-tertiary block">
                      Envelope Allocation
                    </span>
                    <span className="text-base sm:text-lg font-mono font-semibold text-theme-primary tabular-nums">
                      {formatCurrency(savedCategoryCapsTotal)}
                    </span>
                  </div>
                  <div className="text-right text-xs">
                    <span className="font-semibold text-theme-primary block">
                      {cappedCount} envelope{cappedCount === 1 ? '' : 's'}
                    </span>
                    {savedOverallAmount > 0 && savedCategoryCapsTotal > 0 ? (
                      savedCategoryCapsTotal > savedOverallAmount ? (
                        <span className="text-theme-warning font-medium">
                          +{formatCurrency(savedCategoryCapsTotal - savedOverallAmount)} over cap
                        </span>
                      ) : (
                        <span className="text-theme-secondary">
                          {formatCurrency(savedOverallAmount - savedCategoryCapsTotal)} flex reserve
                        </span>
                      )
                    ) : (
                      <span className="text-theme-secondary">No category caps</span>
                    )}
                  </div>
                </div>

                <div className="pt-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-theme-tertiary block">
                      Top Spend Driver
                    </span>
                    <span className="text-sm sm:text-base font-semibold text-theme-primary truncate block">
                      {topCategory.name}
                    </span>
                  </div>
                  <div className="text-right text-xs shrink-0">
                    <span className="font-mono font-semibold text-theme-accent block tabular-nums">
                      {formatCurrency(topCategory.amount)}
                    </span>
                    <span className="text-theme-secondary font-mono tabular-nums">
                      {Math.round(topCategory.percent)}% of outflow
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Planner Action Insights (Uncapped Drift + Hot Envelope Alert) */}
          {!isEditingLimits &&
            (plannerInsights.uncappedTotal > 0 || plannerInsights.topWatch !== null) && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {plannerInsights.uncappedTotal > 0 && (
                  <div className="rounded-2xl bg-theme-surface border border-theme-border/80 px-4 py-3 flex items-center justify-between gap-3 shadow-sm">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-8 h-8 rounded-xl bg-theme-accent/10 text-theme-accent flex items-center justify-center shrink-0">
                        <TrendingUp className="w-4 h-4" aria-hidden="true" />
                      </span>
                      <p className="text-xs text-theme-secondary leading-relaxed">
                        <strong className="text-theme-primary font-mono tabular-nums">
                          {formatCurrency(plannerInsights.uncappedTotal)}
                        </strong>{' '}
                        spent across {plannerInsights.uncappedCount} uncapped{' '}
                        {plannerInsights.uncappedCount === 1 ? 'category' : 'categories'}.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleToggleEditLimits}
                      className="text-xs font-semibold text-theme-accent hover:underline shrink-0 cursor-pointer"
                    >
                      Set Caps
                    </button>
                  </div>
                )}

                {plannerInsights.topWatch && (
                  <div className="rounded-2xl bg-theme-surface border border-theme-warning/40 px-4 py-3 flex items-center justify-between gap-3 shadow-sm">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-8 h-8 rounded-xl bg-theme-warning/10 text-theme-warning flex items-center justify-center shrink-0">
                        <WarningCircle className="w-4 h-4" aria-hidden="true" />
                      </span>
                      <p className="text-xs text-theme-secondary leading-relaxed truncate">
                        <strong className="text-theme-primary">
                          {plannerInsights.topWatch.cat.name}
                        </strong>{' '}
                        envelope is at{' '}
                        <strong className="text-theme-warning font-mono tabular-nums">
                          {plannerInsights.topWatch.capPct}%
                        </strong>{' '}
                        ({plannerInsights.topWatch.remaining < 0
                          ? `over by ${formatCurrency(Math.abs(plannerInsights.topWatch.remaining))}`
                          : `${formatCurrency(plannerInsights.topWatch.remaining)} left`})
                      </p>
                    </div>
                    <Link
                      href={`/transactions?cat=${encodeURIComponent(plannerInsights.topWatch.cat.id)}&month=${activeMonthKey}`}
                      className="text-xs font-semibold text-theme-primary hover:text-theme-accent shrink-0"
                    >
                      Inspect
                    </Link>
                  </div>
                )}
              </div>
            )}

          {/* Inline Overall Monthly Limit Editor (independent from category cards) */}
          {(isEditingOverall || isEditingLimits) && (
            <section
              aria-labelledby="overall-monthly-budget-heading"
              data-testid="overall-budget-editor"
              className="bg-theme-surface p-4 sm:p-6 rounded-2xl border border-theme-accent/40 shadow-sm space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-theme-accent/10 text-theme-accent flex items-center justify-center shrink-0">
                    <Target className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h2
                      id="overall-monthly-budget-heading"
                      className="font-headline text-lg font-semibold text-theme-primary"
                    >
                      Overall Monthly Budget
                    </h2>
                    <p className="text-xs text-theme-secondary">
                      Total spending allowance across all envelopes for {monthLabel}.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {isEditingOverall && !isEditingLimits && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={handleCancelOverallEdit}
                      disabled={isSavingOverall}
                      aria-label="Cancel editing overall monthly budget"
                      className="px-2.5"
                    >
                      <X className="w-3.5 h-3.5" />
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant={!activeBudgetDoc || hasOverallChange ? 'primary' : 'outline'}
                    data-testid="save-overall-budget-btn"
                    onClick={handleSaveOverall}
                    isLoading={isSavingOverall}
                    disabled={isSavingAll}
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
                      Daily target:{' '}
                      <strong className="text-theme-primary font-mono">
                        {formatCurrency(draftDailyTarget)}/day
                      </strong>{' '}
                      ({daysInMonth} days)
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
                      {formatCurrency(parsedOverallInput - draftCategoryCapsTotal)} unallocated reserve
                    </span>
                  )
                )}
              </div>
            </section>
          )}

          {/* Category Envelopes Editorial Grid */}
          <section aria-labelledby="category-budgets-heading" className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2
                  id="category-budgets-heading"
                  className="font-headline text-xl md:text-2xl font-semibold text-theme-primary tracking-tight"
                >
                  Category Envelopes
                </h2>
                <p className="text-xs text-theme-secondary mt-0.5">
                  {isEditingLimits
                    ? 'Assign monthly limits alongside current spend. Leave blank for no cap.'
                    : 'Compare category spending against limits and tap an envelope to inspect its transactions.'}
                </p>
              </div>

              {!isEditingLimits && (
                <div className="flex items-center gap-1 bg-theme-surface border border-theme-border p-1 rounded-xl self-start sm:self-auto shadow-sm">
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: 'capped', label: 'Capped' },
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
              <div className="rounded-2xl border border-theme-border bg-theme-surface p-8 text-center space-y-3">
                <p className="font-headline text-base font-semibold text-theme-primary">
                  {categoryFilter === 'capped'
                    ? `No category envelopes set for ${monthLabel}`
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
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {categoryRows.map(({ cat, spent, savedLimit, effectiveLimit, isCapDirty, capPct, sharePct, remaining, safePerDay }) => {
                  const hasCap = effectiveLimit > 0;
                  const isRowEditing = isEditingLimits || editingCategoryId === cat.id;
                  const progressMax = hasCap ? effectiveLimit : Math.max(totalSpent, spent, 1);
                  const progressVariant = getProgressVariant(capPct, hasCap);
                  const drilldownHref = `/transactions?cat=${encodeURIComponent(cat.id)}&month=${activeMonthKey}`;
                  const envelopeTone: 'positive' | 'warning' | 'danger' | 'neutral' = !hasCap
                    ? 'neutral'
                    : remaining < 0
                      ? 'danger'
                      : capPct >= 85
                        ? 'warning'
                        : 'positive';

                  return (
                    <article
                      key={cat.id}
                      data-testid={`budget-category-row-${cat.id}`}
                      className={`rounded-2xl border bg-theme-surface p-4 sm:p-5 shadow-sm transition-colors flex flex-col justify-between gap-3 ${
                        hasCap && remaining < 0
                          ? 'border-theme-danger/45'
                          : hasCap && capPct >= 85
                            ? 'border-theme-warning/45'
                            : isRowEditing
                              ? 'border-theme-accent/60'
                              : 'border-theme-border hover:border-theme-accent/40'
                      }`}
                    >
                      <div
                        className={
                          isRowEditing
                            ? 'flex flex-col sm:flex-row sm:items-center justify-between gap-3'
                            : 'flex items-start justify-between gap-3'
                        }
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border border-theme-border/30"
                            style={{ backgroundColor: `${cat.color}1E`, color: cat.color }}
                          >
                            <CategoryIcon iconName={cat.icon || 'Package'} size={20} />
                          </div>

                          <div className="min-w-0">
                            <Link
                              href={drilldownHref}
                              className="font-sans text-sm sm:text-base font-semibold text-theme-primary hover:text-theme-accent transition-colors inline-flex items-center gap-1 truncate max-w-full"
                              aria-label={`View ${cat.name} transactions for ${monthLabel}`}
                            >
                              <span className="truncate">{cat.name}</span>
                              {!isRowEditing && (
                                <ArrowRight className="w-3.5 h-3.5 opacity-60 shrink-0" aria-hidden="true" />
                              )}
                            </Link>
                            <p className="text-[11px] font-mono tabular-nums text-theme-secondary">
                              {hasCap ? (
                                <>
                                  <strong className="text-theme-primary font-semibold">
                                    {formatCurrency(spent)}
                                  </strong>{' '}
                                  / {formatCurrency(effectiveLimit)}
                                </>
                              ) : (
                                <>
                                  <strong className="text-theme-primary font-semibold">
                                    {formatCurrency(spent)}
                                  </strong>{' '}
                                  spent
                                </>
                              )}
                            </p>
                          </div>
                        </div>

                        {!isRowEditing ? (
                          <StatusPill variant={envelopeTone} className="shrink-0">
                            {hasCap
                              ? remaining < 0
                                ? 'Over Cap'
                                : capPct >= 85
                                  ? `${capPct}% Used`
                                  : `${capPct}%`
                              : 'Uncapped'}
                          </StatusPill>
                        ) : (
                          <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-auto">
                            <div className="w-28">
                              <Input
                                type="number"
                                min="0"
                                step="any"
                                inputMode="decimal"
                                autoFocus={editingCategoryId === cat.id}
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
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' && isCapDirty) {
                                    e.preventDefault();
                                    void handleSaveCategoryCap(cat.id, cat.name);
                                  } else if (e.key === 'Escape' && editingCategoryId === cat.id) {
                                    e.preventDefault();
                                    handleCancelSingleCategoryEdit(cat.id, savedLimit);
                                  }
                                }}
                                className="!text-right text-sm font-mono font-semibold tabular-nums [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                              />
                            </div>
                            <Button
                              type="button"
                              size="sm"
                              variant={isCapDirty ? 'primary' : 'outline'}
                              data-testid={`save-category-cap-${cat.id}`}
                              aria-label={`Save limit for ${cat.name}`}
                              isLoading={savingCategoryId === cat.id}
                              disabled={!isCapDirty || isSavingAll}
                              onClick={() => handleSaveCategoryCap(cat.id, cat.name)}
                              className="px-2.5 shrink-0"
                            >
                              {!isCapDirty && savedLimit > 0 ? (
                                <>
                                  <Check className="w-3.5 h-3.5" weight="bold" aria-hidden="true" />
                                  <span className="sr-only">Saved</span>
                                </>
                              ) : (
                                <span>Save</span>
                              )}
                            </Button>
                            {editingCategoryId === cat.id && !isEditingLimits && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                aria-label={`Cancel editing limit for ${cat.name}`}
                                onClick={() => handleCancelSingleCategoryEdit(cat.id, savedLimit)}
                                className="px-2 shrink-0"
                              >
                                <X className="w-3.5 h-3.5" aria-hidden="true" />
                              </Button>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <ProgressBar
                          value={spent}
                          max={progressMax}
                          variant={progressVariant}
                          label={`${cat.name} monthly spend progress`}
                        />

                        <div className="flex items-center justify-between gap-2 text-[11px] sm:text-xs">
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
                                  ? `Over by ${formatCurrency(Math.abs(remaining))}`
                                  : `${formatCurrency(remaining)} left`}
                              </span>
                              <div className="flex items-center gap-2.5 shrink-0">
                                <span className="font-mono tabular-nums text-theme-tertiary">
                                  {isCurrentCalendarMonth && remaining > 0
                                    ? `${formatCurrency(safePerDay)}/day safe`
                                    : hasCap
                                      ? `${capPct}% used`
                                      : ''}
                                </span>
                                {!isRowEditing && (
                                  <button
                                    type="button"
                                    data-testid={`edit-category-cap-${cat.id}`}
                                    onClick={() => handleStartSingleCategoryEdit(cat.id, savedLimit)}
                                    className="inline-flex items-center gap-1 text-theme-accent font-semibold hover:underline cursor-pointer"
                                  >
                                    <PencilSimple className="w-3 h-3" aria-hidden="true" />
                                    <span>Edit cap</span>
                                  </button>
                                )}
                              </div>
                            </>
                          ) : (
                            <>
                              <span className="text-theme-secondary">
                                {spent > 0
                                  ? `${Math.round(sharePct)}% of total spend`
                                  : 'No spending this month'}
                              </span>
                              {!isRowEditing && (
                                <button
                                  type="button"
                                  data-testid={`set-category-cap-${cat.id}`}
                                  onClick={() => handleStartSingleCategoryEdit(cat.id, savedLimit)}
                                  className="text-theme-accent font-semibold hover:underline cursor-pointer"
                                >
                                  Set cap
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    </article>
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
