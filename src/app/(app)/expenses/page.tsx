'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '@/store';
import { AnimatedNumber } from '@/components/ui/motion/animated-number';
import { AnimatedGroup } from '@/components/ui/motion/animated-group';
import { TransactionCard } from '@/components/features/expenses/TransactionCard';
import { DEFAULT_CATEGORY_ID } from '@/config/categories';
import { format, isToday, isYesterday, isThisWeek, parse, startOfMonth, subMonths } from 'date-fns';
import { ScrollProgress } from '@/components/ui/motion/scroll-progress';
import { AnimatedBackground } from '@/components/ui/motion/animated-background';
import { EditExpenseMorph } from '@/components/features/expenses/EditExpenseMorph';
import { EmptyMonthState } from '@/components/ui/EmptyMonthState';
import { TransactionSkeletonGroup } from '@/components/ui/Skeleton';
import { calculateFinancialSummary, calculateVelocityMetrics } from '@/lib/finance-math';
import { getRecentMonthTabs, listOlderSavedMonths } from '@/lib/expenses/activityPagination';
import { formatCurrency } from '@/lib/utils';
import { sumRupees } from '@/lib/money';
import { useHydrated } from '@/hooks/useHydrated';
import type { ExpenseDocument } from '@/types/firestore';
import { CURRENCY_SYMBOL } from '@/config/constants';
import {
  CalendarDots as CalendarIcon,
  CaretDown,
  CaretLeft,
  CaretRight,
  MagnifyingGlass as Search,
  TrendUp as TrendingUp,
} from '@phosphor-icons/react/dist/ssr';

const safeToDate = (rawDate: unknown): Date => {
  if (!rawDate) return new Date();
  if (typeof (rawDate as { toDate?: () => Date }).toDate === 'function') {
    return (rawDate as { toDate: () => Date }).toDate();
  }
  if (rawDate instanceof Date) return rawDate;
  const parsed = new Date(rawDate as string | number);
  return isNaN(parsed.getTime()) ? new Date() : parsed;
};

// Group expenses by date with bulletproof fallback
const groupExpensesByDate = (expenses: ExpenseDocument[]) => {
  const groups: Record<string, typeof expenses> = {};
  
  expenses.forEach((exp) => {
    const date = safeToDate(exp.date);
    let label = '';
    
    if (isToday(date)) {
      label = `Today, ${format(date, 'MMMM d')}`;
    } else if (isYesterday(date)) {
      label = `Yesterday, ${format(date, 'MMMM d')}`;
    } else {
      label = format(date, 'MMMM d, yyyy');
    }
    
    if (!groups[label]) groups[label] = [];
    groups[label].push(exp);
  });
  
  return groups;
};

export default function ExpensesPage() {
  const isHydrated = useHydrated();
  const [timeFilter, setTimeFilter] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isMonthPickerOpen, setIsMonthPickerOpen] = useState(false);
  const [olderSavedMonths, setOlderSavedMonths] = useState<string[]>([]);
  const [isLoadingOlderMonths, setIsLoadingOlderMonths] = useState(false);
  const monthPickerRef = useRef<HTMLDivElement>(null);
  const {
    householdId,
    openBottomSheet,
    expenses,
    budget,
    isExpensesLoading,
    categoriesMap,
    setSelectedMonth,
    selectedMonth,
  } = useStore();
 
  // Filter out deleted + income entries for expenditure analytics
  const monthExpenseOnly = useMemo(
    () =>
      expenses.filter(
        (e) =>
          !e.isDeleted &&
          e.type !== 'income' &&
          (!selectedMonth || e.month === selectedMonth)
      ),
    [expenses, selectedMonth]
  );

  const monthSpentSum = useMemo(
    () => sumRupees(monthExpenseOnly.map((e) => e.amount)),
    [monthExpenseOnly]
  );
  const totalSpent =
    budget && (!selectedMonth || budget.id === selectedMonth)
      ? budget.totalSpent ?? monthSpentSum
      : monthSpentSum;
  const budgetAmount =
    budget && (!selectedMonth || budget.id === selectedMonth) ? budget.budgetAmount || 0 : 0;

  const summaryReferenceDate = useMemo(() => {
    const now = new Date();
    const currentKey = format(now, 'yyyy-MM');
    if (!selectedMonth || selectedMonth === currentKey) return now;
    const [y, m] = selectedMonth.split('-').map(Number);
    if (!y || !m) return now;
    return new Date(y, m, 0);
  }, [selectedMonth]);

  const financialSummary = useMemo(() => {
    const metrics = calculateVelocityMetrics(totalSpent, budgetAmount, summaryReferenceDate);
    if (monthExpenseOnly.length === 0 && totalSpent === 0) {
      return calculateFinancialSummary([], budgetAmount, summaryReferenceDate);
    }
    return {
      totalSpent: metrics.totalSpent,
      remainingBudget: metrics.remainingBudget,
      percentageUsed: metrics.percentageUsed,
      safeDailySpend: metrics.safeDailySpend,
      projectedMonthlyTotal: metrics.projectedMonthlyTotal,
      isOverBudget: metrics.isOverBudget,
    };
  }, [totalSpent, budgetAmount, summaryReferenceDate, monthExpenseOnly.length]);
 
  // Filter expenses locally if needed
  const displayExpenses = useMemo(() => {
    let filtered = expenses.filter(
      (e) => !e.isDeleted && (!selectedMonth || e.month === selectedMonth)
    );
    if (timeFilter === 'This Week') {
      filtered = filtered.filter(e => isThisWeek(safeToDate(e.date), { weekStartsOn: 1 }));
    }
    if (searchQuery.trim() !== '') {
      const q = searchQuery.toLowerCase();
      filtered = filtered.filter(e => {
        const catName = (categoriesMap.get(e.categoryId)?.name || '').toLowerCase();
        const desc = (e.note || '').toLowerCase();
        return desc.includes(q) || catName.includes(q) || e.amount.toString().includes(q);
      });
    }
    return filtered;
  }, [expenses, selectedMonth, timeFilter, searchQuery, categoriesMap]);

 // Group the filtered expenses
 const groupedExpenses = useMemo(() => groupExpensesByDate(displayExpenses), [displayExpenses]);

 // Calculate top category from displayExpenses (expenditure only)
 const topCategory = useMemo(() => {
 const spendItems = displayExpenses.filter((e) => e.type !== 'income');
 if (!spendItems.length) return { name: 'None', amount: 0, percent: 0 };
 
 const catTotals: Record<string, number> = {};
 spendItems.forEach(e => {
 catTotals[e.categoryId] = (catTotals[e.categoryId] || 0) + e.amount;
 });
 
 let topCatId = spendItems[0].categoryId;
 let maxAmt = 0;
 
 for (const [id, amt] of Object.entries(catTotals)) {
 if (amt > maxAmt) {
 maxAmt = amt;
 topCatId = id;
 }
 }
 
 const catInfo = categoriesMap.get(topCatId) || categoriesMap.get(DEFAULT_CATEGORY_ID);
 const denominator = spendItems.reduce((s, e) => s + e.amount, 0) || totalSpent;
 const percent = denominator > 0 ? (maxAmt / denominator) * 100 : 0;
 
 return {
 name: catInfo?.name || 'Unknown',
 amount: maxAmt,
 percent,
 };
 }, [displayExpenses, categoriesMap, totalSpent]);

  // Generate last 6 months for quick timeline tabs; older months remain accessible via Select Month
  const recentMonths = useMemo(() => getRecentMonthTabs(6), []);
  const currentMonthKey = recentMonths[0]?.value ?? format(new Date(), 'yyyy-MM');
  const oldestQuickMonth = recentMonths[recentMonths.length - 1]?.value ?? currentMonthKey;

  const selectedMonthDate = useMemo(() => {
    const key = selectedMonth || currentMonthKey;
    return parse(key, 'yyyy-MM', new Date(2000, 0, 1));
  }, [selectedMonth, currentMonthKey]);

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

  const selectedMonthEmptyLabel = useMemo(() => {
    if (selectedMonthDate.getFullYear() !== currentYear) {
      return format(selectedMonthDate, 'MMMM yyyy');
    }
    return format(selectedMonthDate, 'MMMM');
  }, [selectedMonthDate, currentYear]);

  const handleSelectMonth = (monthKey: string) => {
    setSelectedMonth(monthKey);
    setTimeFilter('All');
    setIsMonthPickerOpen(false);
  };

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

      {/* Main Content Canvas */}
      <div className="flex-1 w-full pb-4 md:py-2 md:px-8 md:pb-32 overflow-y-auto">
        {/* Page Header & Filters */}
        <div className="max-w-6xl mx-auto mb-4 md:mb-8">
          <div className="mb-3 md:mb-6">
            <span className="text-xs font-sans font-semibold text-theme-accent px-2 py-0.5 md:px-2.5 rounded-md bg-theme-accent/10 border border-theme-accent/20">
              Monthly Ledger
            </span>
            <h1 className="font-sans text-xl md:text-3xl font-bold text-theme-primary tracking-tight mt-1">
              Budget &amp; Overview
            </h1>
            <p className="hidden md:block text-xs text-theme-secondary mt-0.5">
              Category breakdowns and daily spending pace
            </p>
          </div>
          <div className="flex flex-col md:flex-row justify-between items-center gap-2.5 md:gap-4 pb-3 md:pb-4 border-b border-theme-border/30">
            {/* Timeline Filter */}
            <div className="relative w-full md:w-auto flex items-center gap-4">
              <nav className="flex gap-4 overflow-x-auto min-w-0 hide-scrollbar snap-x">
                {recentMonths.map((m) => {
                  const isActive = selectedMonth === m.value;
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

              {/* Older Months Selector (beyond last 6 months) */}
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
                            const active = selectedMonth === monthKey;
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
                          const isSelected = selectedMonth === monthKey;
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
  {/* Search/Category Filter */}
  <div className="relative w-full md:w-72 group">
  <label htmlFor="expenses-search-input" className="sr-only">
    Search expenses
  </label>
  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-theme-tertiary group-focus-within:text-theme-accent transition-colors" />
  <input 
    id="expenses-search-input"
    name="searchQuery"
    value={searchQuery}
    onChange={(e) => setSearchQuery(e.target.value)}
    className="w-full bg-theme-surface/70 border border-theme-border/60 rounded-xl py-2 pl-10 pr-4 font-sans text-xs text-theme-primary focus:outline-none focus:border-theme-accent/60 transition-all shadow-sm placeholder:text-theme-tertiary" 
    placeholder="Search expenses..." 
    aria-label="Search expenses by note or description"
    type="text" 
  />
  </div>
 </div>
 </div>

 {/* Compact Phone Summary Strip (< 768px only) */}
 <div className="md:hidden mb-4 rounded-2xl bg-theme-surface border border-theme-border/60 shadow-sm grid grid-cols-3 divide-x divide-theme-border/50">
   <div className="p-3 min-w-0">
     <span className="block text-[11px] font-medium text-theme-secondary truncate">Spent</span>
     <span className="block text-sm font-semibold text-theme-primary tabular-nums truncate mt-0.5">
       {formatCurrency(totalSpent)}
     </span>
   </div>
   <div className="p-3 min-w-0">
     <span className="block text-[11px] font-medium text-theme-secondary truncate">Top: {topCategory.name}</span>
     <span className="block text-sm font-semibold text-theme-accent tabular-nums font-mono truncate mt-0.5">
       {formatCurrency(topCategory.amount)}
     </span>
   </div>
   <div className="p-3 min-w-0">
     <span className="block text-[11px] font-medium text-theme-secondary truncate">Safe / Day</span>
     <span className="block text-sm font-semibold text-theme-primary tabular-nums truncate mt-0.5">
       {formatCurrency(financialSummary.safeDailySpend)}
     </span>
   </div>
 </div>

 {/* Desktop Summary Grid (unchanged >= 768px) */}
 <div className="hidden md:block">
 <AnimatedGroup preset="scale" className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-5 mb-10">
 <div className="rounded-2xl p-5 sm:p-6 bg-theme-surface border border-theme-border/60 shadow-sm flex flex-col justify-between">
 <span className="font-sans text-xs font-medium text-theme-secondary mb-2">Total Spent</span>
 <span className="font-sans text-3xl sm:text-4xl font-semibold text-theme-primary flex items-baseline tracking-tight tabular-nums">
 {CURRENCY_SYMBOL}<AnimatedNumber value={Math.floor(totalSpent)} />{totalFrac && <span className="text-xl text-theme-tertiary">{totalFrac}</span>}
 </span>
 <div className="mt-4 flex items-center gap-1.5 text-xs text-theme-secondary">
 <TrendingUp className="w-3.5 h-3.5 stroke-[2] text-theme-accent" />
 <span>Current billing cycle</span>
 </div>
 </div>
 
 <div className="rounded-2xl p-5 sm:p-6 bg-theme-surface border border-theme-border/60 shadow-sm flex flex-col justify-between">
 <span className="font-sans text-xs font-medium text-theme-secondary mb-2">Top Category</span>
 <span className="font-sans text-2xl font-semibold text-theme-primary mb-1 truncate">{topCategory.name}</span>
 <span className="font-sans text-base font-semibold text-theme-accent flex items-baseline gap-0 tabular-nums font-mono">
 {CURRENCY_SYMBOL}<AnimatedNumber value={Math.floor(topCategory.amount)} />{topFrac}
 </span>
 <div className="mt-auto pt-4 flex items-center justify-between">
 <div className="w-full bg-theme-elevated rounded-full h-1.5 overflow-hidden">
 <div className="bg-theme-accent h-full rounded-full transition-all duration-1000" style={{ width: `${Math.min(100, topCategory.percent)}%` }}></div>
 </div>
 </div>
 </div>
 
 {/* Safe-Spend Limit */}
 <div className="rounded-2xl p-5 sm:p-6 bg-theme-surface border border-theme-border/60 shadow-sm flex flex-col justify-between">
 <span className="font-sans text-xs font-medium text-theme-secondary mb-2">Safe Daily Spend</span>
 <span className="font-sans text-3xl sm:text-4xl font-semibold text-theme-primary flex items-baseline tracking-tight tabular-nums">
 {formatCurrency(financialSummary.safeDailySpend)}
 </span>
 <div className="mt-auto pt-4 flex items-center justify-between">
 <p className="font-sans text-xs text-theme-secondary">
 Safe daily pacing to remain within limits.
 </p>
 </div>
 </div>
 </AnimatedGroup>
 </div>

 {/* Transactions List */}
 <div className="max-w-6xl mx-auto">
 <div className="flex items-center justify-between gap-2 mb-4 md:mb-8">
 <h3 className="font-headline text-lg md:text-2xl text-theme-primary">Activity</h3>
 <div className="flex space-x-1 p-1 bg-theme-elevated/50 rounded-lg">
    <AnimatedBackground
      defaultValue={timeFilter}
      className="rounded-md bg-theme-white shadow-sm"
      transition={{ type: 'spring', bounce: 0.2, duration: 0.5 }}
      onValueChange={(val) => {
        if (!val) return;
        setTimeFilter(val);
        if (val === 'Last Month') {
          const lastMonthDate = subMonths(startOfMonth(new Date()), 1);
          setSelectedMonth(format(lastMonthDate, 'yyyy-MM'));
        } else if (val === 'This Week') {
          setSelectedMonth(format(new Date(), 'yyyy-MM'));
        }
      }}
    >
      {['All', 'This Week', 'Last Month'].map((label) => (
        <button
          key={label}
          data-id={label}
          className={`px-2.5 py-1 text-xs md:px-4 md:py-1.5 md:text-sm font-medium transition-colors focus-visible:outline-none whitespace-nowrap ${timeFilter === label ? 'text-theme-primary' : 'text-theme-secondary hover:text-theme-primary'}`}
        >
          {label}
        </button>
      ))}
    </AnimatedBackground>
 </div>
 </div>
 
 {isExpensesLoading ? (
            <div className="pt-4">
              <TransactionSkeletonGroup count={6} />
            </div>
          ) : Object.keys(groupedExpenses).length === 0 ? (
            <div className="mt-8">
              <EmptyMonthState 
                monthName={selectedMonthEmptyLabel} 
                onAddClick={() => openBottomSheet()} 
              />
            </div>
          ) : (
            <div className="space-y-6">
              {Object.entries(groupedExpenses).map(([dateLabel, dayExpenses]) => {
                const dayTotal = dayExpenses.reduce(
                  (sum, e) => (e.type === 'income' ? sum : sum + e.amount),
                  0
                );
                return (
                  <div key={dateLabel} className="space-y-2">
                    <div className="flex items-center justify-between px-1.5">
                      <p className="text-xs font-semibold text-theme-secondary uppercase tracking-wider">{dateLabel}</p>
                      <span className="text-xs font-mono font-medium text-theme-tertiary tabular-nums">
                        {CURRENCY_SYMBOL}{dayTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </span>
                    </div>

                    <div className="rounded-2xl border border-theme-border/60 bg-theme-surface overflow-hidden divide-y divide-theme-border/30 shadow-sm">
                      {dayExpenses.map((expense) => {
                        const cat = categoriesMap.get(expense.categoryId) || categoriesMap.get(DEFAULT_CATEGORY_ID);
                        return (
                          <EditExpenseMorph key={expense.id} expense={expense} className="w-full text-left focus:outline-none">
                            <TransactionCard
                              id={expense.id}
                              title={expense.note || cat?.name || 'Unknown'}
                              category={cat?.name || 'Unknown'}
                              amount={expense.amount}
                              time={format(expense.date.toDate(), 'h:mm a')}
                              icon={cat?.icon || 'Package'}
                              iconColor={cat?.color || '#605850'}
                              type={expense.type || 'expense'}
                            />
                          </EditExpenseMorph>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
