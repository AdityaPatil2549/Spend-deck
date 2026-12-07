'use client';

import React, { useEffect, useState, useMemo, useRef } from 'react';
import { useStore } from '@/store';
import {
  startOfDay,
  startOfMonth,
  endOfMonth,
  eachDayOfInterval,
  format,
  isSameMonth,
  isToday,
  startOfWeek,
  endOfWeek,
  getDaysInMonth,
  isAfter,
  parseISO,
} from 'date-fns';
import {
  CaretDown,
  CaretLeft as ChevronLeft,
  CaretRight as ChevronRight,
  CalendarDots as CalendarIcon,
  Fire as Flame,
  Plus,
} from '@phosphor-icons/react/dist/ssr';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { ExpenseList } from '@/components/features/expenses/ExpenseList';
import { useHydrated } from '@/hooks/useHydrated';
import { listOlderSavedMonths } from '@/lib/expenses/activityPagination';
import { CURRENCY_SYMBOL } from '@/config/constants';
import { Skeleton } from '@/components/ui/Skeleton';
import type { ExpenseDocument } from '@/types/firestore';

export default function CalendarPage() {
  const isHydrated = useHydrated();
  const householdId = useStore((s) => s.householdId);
  const expenses = useStore((s) => s.expenses);
  const budget = useStore((s) => s.budget);
  const addLoadedMonth = useStore((s) => s.addLoadedMonth);
  const openBottomSheetGlobal = useStore((s) => s.openBottomSheet);

  const [currentDate, setCurrentDate] = useState(() => startOfMonth(new Date()));
  const [selectedDateStr, setSelectedDateStr] = useState<string | null>(null);
  const [isMonthPickerOpen, setIsMonthPickerOpen] = useState(false);
  const [pickerYear, setPickerYear] = useState(() => new Date().getFullYear());
  const [savedMonths, setSavedMonths] = useState<string[]>([]);
  const monthPickerRef = useRef<HTMLDivElement>(null);

  const viewingMonthKey = format(currentDate, 'yyyy-MM');
  const currentMonthKey = format(new Date(), 'yyyy-MM');
  const currentYear = new Date().getFullYear();

  // Ensure the active calendar month is always loaded from Firestore/Dexie
  useEffect(() => {
    addLoadedMonth(viewingMonthKey);
  }, [viewingMonthKey, addLoadedMonth]);

  // Discover all saved months across history so dots indicate months with transactions
  useEffect(() => {
    if (!householdId) {
      setSavedMonths([]);
      return;
    }
    let cancelled = false;
    listOlderSavedMonths(householdId, '9999-99', 60)
      .then((months) => {
        if (!cancelled) setSavedMonths(months);
      })
      .catch(() => {
        if (!cancelled) setSavedMonths([]);
      });
    return () => {
      cancelled = true;
    };
  }, [householdId, expenses.length]);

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

  const savedMonthSet = useMemo(() => {
    const set = new Set(savedMonths);
    for (const e of expenses) {
      if (!e.isDeleted && e.month) set.add(e.month);
    }
    return set;
  }, [savedMonths, expenses]);

  // Month boundary intervals
  const monthStart = startOfMonth(currentDate);
  const monthEnd = endOfMonth(monthStart);
  const startDate = startOfWeek(monthStart);
  const endDate = endOfWeek(monthEnd);
  
  const dateFormat = 'yyyy-MM-dd';
  const days = eachDayOfInterval({ start: startDate, end: endDate });
  const totalDaysInMonth = getDaysInMonth(currentDate);

  // Map expenses to days
  const expensesByDay = useMemo(() => {
    return expenses.reduce((acc, expense) => {
      if (!expense.isDeleted && expense.type !== 'income' && !expense.fromSavings && expense.date) {
        const dayStr = format(expense.date.toDate(), dateFormat);
        if (!acc[dayStr]) acc[dayStr] = { total: 0, count: 0, items: [] };
        acc[dayStr].total = Math.round((acc[dayStr].total + expense.amount) * 100) / 100;
        acc[dayStr].count += 1;
        acc[dayStr].items.push(expense);
      }
      return acc;
    }, {} as Record<string, { total: number; count: number; items: ExpenseDocument[] }>);
  }, [expenses]);

  // Aggregate monthly stats & intensity thresholds
  const { monthTotal, avgDaily, zeroSpendDays, peakDay, dailyTarget } = useMemo(() => {
    let total = 0;
    let zeroDays = 0;
    let maxSpend = 0;
    let maxDateStr = '';

    const today = new Date();
    const isViewingCurrentMonth = isSameMonth(currentDate, today);
    const elapsedDays = isViewingCurrentMonth ? Math.max(1, today.getDate()) : totalDaysInMonth;

    for (let d = 1; d <= totalDaysInMonth; d++) {
      const date = new Date(currentDate.getFullYear(), currentDate.getMonth(), d);
      const dStr = format(date, dateFormat);
      const dayData = expensesByDay[dStr];

      if (dayData && dayData.total > 0) {
        total = Math.round((total + dayData.total) * 100) / 100;
        if (dayData.total > maxSpend) {
          maxSpend = dayData.total;
          maxDateStr = dStr;
        }
      } else if (!isAfter(date, today)) {
        // Only count elapsed past days or today as valid zero-spend days
        zeroDays += 1;
      }
    }

    const budgetCap = budget?.id === viewingMonthKey ? budget.budgetAmount || 0 : 0;
    const target = budgetCap > 0 ? budgetCap / totalDaysInMonth : total > 0 ? total / elapsedDays : 500;
    const average = Math.round(total / Math.max(1, elapsedDays));

    return {
      monthTotal: total,
      avgDaily: average,
      zeroSpendDays: zeroDays,
      peakDay: { date: maxDateStr, amount: maxSpend },
      dailyTarget: target,
    };
  }, [currentDate, viewingMonthKey, totalDaysInMonth, expensesByDay, budget]);

  const jumpToMonth = (nextDate: Date) => {
    const normalized = startOfMonth(nextDate);
    setCurrentDate(normalized);
    setPickerYear(normalized.getFullYear());
    addLoadedMonth(format(normalized, 'yyyy-MM'));
  };

  const prevMonth = () => {
    jumpToMonth(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1));
  };
  const nextMonth = () => {
    const nextDate = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1);
    if (isAfter(nextDate, startOfMonth(new Date()))) return;
    jumpToMonth(nextDate);
  };
  const isAtCurrentMonth = viewingMonthKey >= currentMonthKey;

  const selectedDateExpenses = selectedDateStr ? expensesByDay[selectedDateStr]?.items || [] : [];

  if (!isHydrated) {
    return (
      <div className="w-full max-w-5xl mx-auto px-4 py-8 space-y-6">
        <div className="flex justify-between items-center mb-6">
          <Skeleton className="h-8 w-48 rounded-xl" />
          <Skeleton className="h-10 w-36 rounded-xl" />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-[480px] w-full rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="min-h-screen pb-36 flex flex-col items-center w-full">
      <div className="w-full max-w-5xl px-4 md:px-8 py-6">
        
        {/* Top Header & Month Switcher */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="p-1.5 rounded-lg bg-theme-surface border border-theme-border/40 text-theme-accent shadow-sm">
                <CalendarIcon className="w-4 h-4 stroke-[2]" />
              </span>
              <span className="text-xs font-bold text-theme-secondary uppercase tracking-widest">
                Daily Spend Cadence
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-display font-bold text-theme-primary tracking-tight">
              Spending Intensity Heatmap
            </h1>
            <p className="text-xs sm:text-sm text-theme-secondary mt-0.5">
              Interactive density calendar tracking high-outflow days against zero-spend streaks.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            {!isAtCurrentMonth && (
              <button
                type="button"
                onClick={() => jumpToMonth(new Date())}
                className="min-h-[44px] px-3.5 rounded-2xl bg-theme-surface border border-theme-border/50 text-xs font-semibold text-theme-accent hover:bg-theme-elevated shadow-sm transition-colors cursor-pointer"
              >
                Today
              </button>
            )}
            <div ref={monthPickerRef} className="relative flex items-center gap-1 bg-theme-surface border border-theme-border/50 rounded-2xl p-1 shadow-sm">
              <button
                type="button"
                onClick={prevMonth}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center hover:bg-theme-elevated rounded-xl transition-all text-theme-secondary hover:text-theme-primary active:scale-95 cursor-pointer"
                aria-label="Previous month"
              >
                <ChevronLeft className="w-5 h-5 stroke-[2]" />
              </button>
              <button
                type="button"
                data-testid="calendar-month-picker-trigger"
                aria-expanded={isMonthPickerOpen}
                aria-haspopup="dialog"
                onClick={() => {
                  setPickerYear(currentDate.getFullYear());
                  setIsMonthPickerOpen((prev) => !prev);
                }}
                className="min-h-[44px] px-3 inline-flex items-center justify-center gap-1.5 rounded-xl hover:bg-theme-elevated font-semibold text-sm text-theme-primary min-w-[152px] text-center font-display transition-colors cursor-pointer"
              >
                <span>{format(currentDate, 'MMMM yyyy')}</span>
                <CaretDown
                  className={`w-3.5 h-3.5 text-theme-accent transition-transform duration-150 ${
                    isMonthPickerOpen ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>
              <button
                type="button"
                onClick={nextMonth}
                disabled={isAtCurrentMonth}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center hover:bg-theme-elevated rounded-xl transition-all text-theme-secondary hover:text-theme-primary active:scale-95 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                aria-label="Next month"
              >
                <ChevronRight className="w-5 h-5 stroke-[2]" />
              </button>

              {isMonthPickerOpen && (
                <div
                  role="dialog"
                  aria-label="Select calendar month"
                  data-testid="calendar-month-picker-popover"
                  className="absolute right-0 top-full mt-2 w-72 max-w-[calc(100vw-2rem)] z-40 rounded-2xl bg-theme-surface border border-theme-border shadow-xl p-3.5 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setPickerYear((y) => y - 1)}
                      aria-label="Previous year"
                      className="p-1.5 rounded-lg hover:bg-theme-elevated text-theme-secondary hover:text-theme-primary transition-colors cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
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
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-4 gap-1.5">
                    {Array.from({ length: 12 }, (_, idx) => {
                      const candidate = new Date(pickerYear, idx, 1);
                      const monthKey = format(candidate, 'yyyy-MM');
                      const isFutureMonth = isAfter(candidate, startOfMonth(new Date()));
                      const isSelected = viewingMonthKey === monthKey;
                      const hasSaved = savedMonthSet.has(monthKey);

                      return (
                        <button
                          key={monthKey}
                          type="button"
                          disabled={isFutureMonth}
                          data-testid={`calendar-grid-${monthKey}`}
                          onClick={() => {
                            jumpToMonth(candidate);
                            setIsMonthPickerOpen(false);
                          }}
                          className={`relative py-1.5 px-2 rounded-lg text-xs font-medium transition-colors ${
                            isSelected
                              ? 'bg-theme-accent text-theme-on-accent font-semibold cursor-pointer'
                              : isFutureMonth
                                ? 'text-theme-tertiary/40 cursor-not-allowed'
                                : 'text-theme-primary hover:bg-theme-elevated bg-theme-base/60 cursor-pointer'
                          }`}
                        >
                          <span>{format(candidate, 'MMM')}</span>
                          {hasSaved && !isSelected && (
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
              )}
            </div>
          </div>
        </div>

        {/* 4 Summary Metric Banners */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 mb-6">
          <div className="p-4 rounded-2xl bg-theme-surface/60 border border-theme-border/30">
            <span className="text-xs font-semibold text-theme-secondary uppercase tracking-wider block mb-1">
              Total Spent
            </span>
            <span className="text-xl sm:text-2xl font-bold font-mono text-theme-primary tabular-nums">
              {CURRENCY_SYMBOL}{monthTotal.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
            </span>
            <p className="text-xs text-theme-tertiary mt-1">This calendar month</p>
          </div>

          <div className="p-4 rounded-2xl bg-theme-surface border border-theme-border/60 shadow-sm">
            <span className="text-xs font-medium text-theme-secondary block mb-1">
              Daily Average
            </span>
            <span className="text-xl sm:text-2xl font-semibold font-mono text-theme-accent tabular-nums">
              {CURRENCY_SYMBOL}{avgDaily.toFixed(0)}
            </span>
            <p className="text-xs text-theme-tertiary mt-1">Target: ~{CURRENCY_SYMBOL}{dailyTarget.toFixed(0)}/d</p>
          </div>

          <div className="p-4 rounded-2xl bg-theme-surface border border-theme-border/60 shadow-sm">
            <span className="text-xs font-medium text-theme-secondary block mb-1">
              No-Spend Days
            </span>
            <span className="text-xl sm:text-2xl font-semibold font-mono text-theme-positive tabular-nums flex items-center gap-1.5">
              <Flame className="w-5 h-5 text-theme-positive" />
              {zeroSpendDays}
            </span>
            <p className="text-xs text-theme-tertiary mt-1">Days without outflow</p>
          </div>

          <div className="p-4 rounded-2xl bg-theme-surface/60 border border-theme-border/30">
            <span className="text-xs font-semibold text-theme-secondary uppercase tracking-wider block mb-1">
              Peak Outflow
            </span>
            <span className="text-xl sm:text-2xl font-bold font-mono text-rose-500 tabular-nums">
              {peakDay.amount > 0 ? `${CURRENCY_SYMBOL}${peakDay.amount.toFixed(0)}` : 'None'}
            </span>
            <p className="text-xs text-theme-tertiary mt-1 truncate">
              {peakDay.date ? format(parseISO(peakDay.date), 'dd MMM') : 'No expenses logged'}
            </p>
          </div>
        </div>

        {/* Intensity Legend Bar */}
        <div className="bg-theme-surface p-3 sm:p-4 rounded-2xl border border-theme-border mb-4 flex flex-wrap items-center justify-between gap-3 text-xs shadow-sm">
          <span className="font-semibold text-theme-secondary">Spending Intensity Index:</span>
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5 text-theme-secondary">
              <span className="w-3.5 h-3.5 rounded-md bg-emerald-500/20 border border-emerald-500/40 inline-block" />
              Zero Spend (₹0)
            </span>
            <span className="inline-flex items-center gap-1.5 text-theme-secondary">
              <span className="w-3.5 h-3.5 rounded-md bg-theme-surface border border-theme-border/60 inline-block" />
              Light (&lt;50% Cap)
            </span>
            <span className="inline-flex items-center gap-1.5 text-theme-secondary">
              <span className="w-3.5 h-3.5 rounded-md bg-amber-500/20 border border-amber-500/50 inline-block" />
              Moderate (50-100%)
            </span>
            <span className="inline-flex items-center gap-1.5 text-theme-secondary">
              <span className="w-3.5 h-3.5 rounded-md bg-rose-500/20 border border-rose-500/50 inline-block" />
              High Outflow (&gt;100%)
            </span>
          </div>
        </div>

        {/* Days of Week Header */}
        <div className="grid grid-cols-7 gap-1.5 sm:gap-3 mb-2">
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
            <div key={day} className="text-center text-xs font-bold text-theme-secondary uppercase tracking-wider py-1.5">
              {day}
            </div>
          ))}
        </div>

        {/* Calendar Grid with 4 Intensity Levels */}
        <div className="grid grid-cols-7 gap-1.5 sm:gap-3">
          {days.map((day) => {
            const dayStr = format(day, dateFormat);
            const isCurrentMonth = isSameMonth(day, monthStart);
            const isTodayDate = isToday(day);
            const dayData = expensesByDay[dayStr];
            const amount = dayData?.total || 0;
            const count = dayData?.count || 0;
            const hasExpenses = amount > 0;
            const isFuture = isAfter(startOfDay(day), startOfDay(new Date()));

            // Intensity Level: 0 = Zero, 1 = Light, 2 = Moderate, 3 = High
            let intensityClass = 'bg-theme-surface/40 border-theme-border/30';
            let badgeColor = 'text-theme-secondary';

            if (isCurrentMonth && !isFuture) {
              if (!hasExpenses) {
                // Level 0: Zero Spend
                intensityClass = 'bg-emerald-500/10 border-emerald-500/35 hover:bg-emerald-500/15';
                badgeColor = 'text-emerald-500';
              } else if (amount <= dailyTarget * 0.5) {
                // Level 1: Light
                intensityClass = 'bg-theme-surface border-theme-border/60 hover:border-theme-accent';
                badgeColor = 'text-theme-primary';
              } else if (amount <= dailyTarget) {
                // Level 2: Moderate
                intensityClass = 'bg-amber-500/10 border-amber-500/40 hover:bg-amber-500/15';
                badgeColor = 'text-amber-500';
              } else {
                // Level 3: High Outflow
                intensityClass = 'bg-rose-500/15 border-rose-500/45 hover:bg-rose-500/20';
                badgeColor = 'text-rose-500';
              }
            }

            const isInteractive = isCurrentMonth && !isFuture;
            return (
              <button 
                type="button"
                key={dayStr}
                disabled={!isInteractive}
                onClick={() => isInteractive && setSelectedDateStr(dayStr)}
                aria-label={`${format(day, 'MMMM d, yyyy')}: ${hasExpenses ? `${CURRENCY_SYMBOL}${amount.toFixed(0)} across ${count} transactions` : 'Zero spend'}`}
                className={`
                  relative flex flex-col items-center justify-between p-2 sm:p-2.5 rounded-2xl border min-h-[68px] sm:min-h-[92px] transition-all text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent
                  ${isCurrentMonth ? intensityClass : 'bg-transparent border-transparent opacity-25 pointer-events-none'}
                  ${isTodayDate ? 'ring-2 ring-theme-accent border-transparent shadow-sm' : ''}
                  ${isInteractive ? 'cursor-pointer hover:shadow-md active:scale-95' : 'cursor-default'}
                `}
              >
                <div className="w-full flex items-center justify-between">
                  <span className={`text-xs sm:text-sm font-semibold tabular-nums ${isTodayDate ? 'text-theme-accent font-bold' : 'text-theme-primary'}`}>
                    {format(day, 'd')}
                  </span>
                  {isTodayDate && (
                    <span className="text-xs font-semibold px-1.5 py-0.5 rounded-md bg-theme-accent text-theme-on-accent">
                      Today
                    </span>
                  )}
                </div>
                
                {hasExpenses ? (
                  <div className="w-full flex flex-col items-center mt-auto">
                    <span className={`text-xs sm:text-sm font-bold font-mono tabular-nums text-center break-all ${badgeColor}`}>
                      {CURRENCY_SYMBOL}{amount >= 1000 ? `${(amount / 1000).toFixed(1)}k` : amount.toFixed(0)}
                    </span>
                    <span className="text-xs text-theme-secondary mt-0.5 font-medium">
                      {count} txn{count > 1 ? 's' : ''}
                    </span>
                  </div>
                ) : isCurrentMonth && !isFuture ? (
                  <span className="text-xs text-emerald-500/80 font-medium mt-auto">
                    ₹0 spend
                  </span>
                ) : (
                  <div className="h-4" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Daily Expenses Bottom Sheet */}
      <BottomSheet
        isOpen={!!selectedDateStr}
        onClose={() => setSelectedDateStr(null)}
        title={selectedDateStr ? format(parseISO(selectedDateStr), 'MMMM do, yyyy') : 'Expenses'}
      >
        <div className="pb-8 px-4">
          {selectedDateExpenses.length === 0 ? (
            <div className="text-center py-8">
              <div className="w-16 h-16 rounded-full bg-emerald-500/10 text-emerald-500 flex items-center justify-center mx-auto mb-3">
                <Flame className="w-8 h-8 fill-emerald-500/20" />
              </div>
              <h4 className="font-semibold text-lg text-theme-primary mb-1">No Expenses Recorded</h4>
              <p className="text-xs text-theme-secondary max-w-xs mx-auto mb-6">
                No spending was recorded on this date.
              </p>
              <button
                type="button"
                onClick={() => {
                  const dateForAdd = selectedDateStr;
                  setSelectedDateStr(null);
                  openBottomSheetGlobal(dateForAdd ? { initialDate: dateForAdd } : undefined);
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-theme-accent text-theme-on-accent font-semibold text-xs active:scale-95 transition-all shadow-sm cursor-pointer"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" />
                <span>Log Transaction for this Day</span>
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <ExpenseList
                onEditExpense={(expense) => {
                  setSelectedDateStr(null);
                  openBottomSheetGlobal({
                    editingExpenseId: expense.id,
                    initialCategoryId: expense.categoryId,
                  });
                }}
                expenses={selectedDateExpenses}
              />
              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  onClick={() => {
                    const dateForAdd = selectedDateStr;
                    setSelectedDateStr(null);
                    openBottomSheetGlobal(dateForAdd ? { initialDate: dateForAdd } : undefined);
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-theme-surface hover:bg-theme-elevated border border-theme-border text-theme-primary font-semibold text-xs active:scale-95 transition-all shadow-sm cursor-pointer"
                >
                  <Plus className="w-4 h-4 stroke-[2.5] text-theme-accent" />
                  <span>Add Entry for this Day</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </BottomSheet>
    </div>
  );
}
