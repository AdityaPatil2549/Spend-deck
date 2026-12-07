'use client';

import React, { useState, useEffect, useMemo, Suspense } from 'react';
import { useSearchParams, useRouter, usePathname } from 'next/navigation';
import { useStore } from '@/store';
import { ExpenseList, type ExpenseSortOrder } from '@/components/features/expenses/ExpenseList';
import { AnimatedSelect } from '@/components/ui/AnimatedSelect';
import { AnimatedDatePicker } from '@/components/ui/AnimatedDatePicker';
import {
  MagnifyingGlass as Search,
  Funnel as Filter,
  SpinnerGap as Loader2,
  DownloadSimple as Download,
  ArrowsClockwise as RotateCcw,
} from '@phosphor-icons/react/dist/ssr';
import { useHydrated } from '@/hooks/useHydrated';
import {
  format,
  subMonths,
  parse,
  startOfDay,
  endOfDay,
  startOfWeek,
  startOfMonth,
  endOfMonth,
} from 'date-fns';
import { TransactionSkeletonGroup } from '@/components/ui/Skeleton';
import { MonthTimelineSelector } from '@/components/shared/MonthTimelineSelector';
import { downloadCsvFile } from '@/lib/export/csvExport';
import { normalizeAccounts } from '@/lib/accounts/normalize';
import { DEFAULT_SAVINGS_ACCOUNT_ID } from '@/lib/accounts/savings';
import { CURRENCY_SYMBOL } from '@/config/constants';
import {
  ACTIVITY_VIEW_MORE_STEP,
  computeInitialActivityLimit,
  findNextOlderExpenseMonth,
  getLastTwoMonthKeys,
  paginateActivityEntries,
} from '@/lib/expenses/activityPagination';

type TransactionTypeFilter = 'all' | 'expense' | 'income' | 'savings';
type QuickFilter = 'all' | 'upi' | 'cash' | 'savings' | 'high';
type DateRangePreset = 'all' | 'today' | 'week' | 'month' | 'lastMonth' | 'custom';

function extractHashtags(note: string | null | undefined): string[] {
  if (!note) return [];
  const matches = note.match(/#[a-zA-Z0-9_-]+/g);
  return matches ? matches.map((tag) => tag.toLowerCase()) : [];
}

function TransactionsContent() {
  const isHydrated = useHydrated();
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const user = useStore((s) => s.user);
  const householdId = useStore((s) => s.householdId);
  const expenses = useStore((s) => s.expenses);
  const categories = useStore((s) => s.categories);
  const openBottomSheet = useStore((s) => s.openBottomSheet);
  const loadedMonths = useStore((s) => s.loadedMonths);
  const addLoadedMonth = useStore((s) => s.addLoadedMonth);
  const accounts = useStore((s) => s.accounts);
  const isExpensesLoading = useStore((s) => s.isExpensesLoading);

  // Read initial states from URL search params with strict validation
  const initialSearch = searchParams.get('q') || '';
  const initialCategory = searchParams.get('cat') || 'all';
  const initialMode = searchParams.get('mode') || 'all';
  const rawType = searchParams.get('type');
  const initialType: TransactionTypeFilter =
    rawType === 'expense' || rawType === 'income' || rawType === 'savings' ? rawType : 'all';
  const rawDatePreset = searchParams.get('date');
  const initialDatePreset: DateRangePreset =
    rawDatePreset === 'today' ||
    rawDatePreset === 'week' ||
    rawDatePreset === 'month' ||
    rawDatePreset === 'lastMonth' ||
    rawDatePreset === 'custom'
      ? rawDatePreset
      : 'all';
  const initialFromDate = searchParams.get('from') || '';
  const initialToDate = searchParams.get('to') || '';
  const initialMinAmount = searchParams.get('min') || '';
  const initialMaxAmount = searchParams.get('max') || '';
  const initialTag = searchParams.get('tag') || 'all';
  const rawSort = searchParams.get('sort');
  const initialSort: ExpenseSortOrder =
    rawSort === 'oldest' || rawSort === 'highest' || rawSort === 'lowest' ? rawSort : 'newest';
  const rawQuick = searchParams.get('quick');
  const initialQuick: QuickFilter =
    rawQuick === 'upi' || rawQuick === 'cash' || rawQuick === 'savings' || rawQuick === 'high'
      ? rawQuick
      : 'all';
  const rawMonth = searchParams.get('month') || '';
  const initialMonthFilter = /^\d{4}-\d{2}$/.test(rawMonth) ? rawMonth : 'all';

  const [search, setSearch] = useState(initialSearch);
  const [selectedCategory, setSelectedCategory] = useState(initialCategory);
  const [selectedMode, setSelectedMode] = useState(initialMode);
  const [txType, setTxType] = useState<TransactionTypeFilter>(initialType);
  const [datePreset, setDatePreset] = useState<DateRangePreset>(initialDatePreset);
  const [fromDate, setFromDate] = useState(initialFromDate);
  const [toDate, setToDate] = useState(initialToDate);
  const [minAmount, setMinAmount] = useState(initialMinAmount);
  const [maxAmount, setMaxAmount] = useState(initialMaxAmount);
  const [selectedTag, setSelectedTag] = useState(initialTag);
  const [sortBy, setSortBy] = useState<ExpenseSortOrder>(initialSort);
  const [quickFilter, setQuickFilter] = useState<QuickFilter>(initialQuick);
  const [monthFilter, setMonthFilter] = useState<string>(initialMonthFilter);

  const activeAdvancedCount =
    (selectedCategory !== 'all' ? 1 : 0) +
    (selectedMode !== 'all' ? 1 : 0) +
    (txType !== 'all' ? 1 : 0) +
    (datePreset !== 'all' ? 1 : 0) +
    (minAmount.trim() || maxAmount.trim() ? 1 : 0) +
    (selectedTag !== 'all' ? 1 : 0) +
    (sortBy !== 'newest' ? 1 : 0);

  const [showFilters, setShowFilters] = useState(activeAdvancedCount > 0);

  const isFiltered = Boolean(
    search.trim() || quickFilter !== 'all' || monthFilter !== 'all' || activeAdvancedCount > 0
  );

  const handleClearFilters = () => {
    setSearch('');
    setSelectedCategory('all');
    setSelectedMode('all');
    setTxType('all');
    setDatePreset('all');
    setFromDate('');
    setToDate('');
    setMinAmount('');
    setMaxAmount('');
    setSelectedTag('all');
    setSortBy('newest');
    setQuickFilter('all');
    setMonthFilter('all');
  };

  const handleMonthTabChange = (nextMonth: string) => {
    setMonthFilter(nextMonth);
    if (nextMonth !== 'all') {
      if (!loadedMonths.includes(nextMonth)) {
        addLoadedMonth(nextMonth);
      }
      if (datePreset !== 'all') {
        setDatePreset('all');
        setFromDate('');
        setToDate('');
      }
    }
  };

  const [extraLoadedCount, setExtraLoadedCount] = useState(0);
  const [nextOlderMonth, setNextOlderMonth] = useState<string | null | undefined>(undefined);
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  const userKey = user?.uid ?? householdId ?? 'anonymous';

  useEffect(() => {
    setExtraLoadedCount(0);
    setNextOlderMonth(undefined);
    setIsLoadingMore(false);
  }, [userKey]);

  const lastTwoMonths = useMemo(() => getLastTwoMonthKeys(), []);
  const hasLastTwoMonthsLoaded = useMemo(
    () => lastTwoMonths.every((monthKey) => loadedMonths.includes(monthKey)),
    [lastTwoMonths, loadedMonths]
  );

  // Ensure the last 2 calendar months are always loaded first on Activity open
  useEffect(() => {
    if (!householdId) return;
    for (const monthKey of lastTwoMonths) {
      if (!loadedMonths.includes(monthKey)) {
        addLoadedMonth(monthKey);
      }
    }
  }, [householdId, lastTwoMonths, loadedMonths, addLoadedMonth]);

  // Debounce URL query parameters synchronization to avoid history thrashing on keystrokes
  useEffect(() => {
    const timer = setTimeout(() => {
      const params = new URLSearchParams();
      if (search.trim()) params.set('q', search.trim());
      if (selectedCategory !== 'all') params.set('cat', selectedCategory);
      if (selectedMode !== 'all') params.set('mode', selectedMode);
      if (txType !== 'all') params.set('type', txType);
      if (datePreset !== 'all') params.set('date', datePreset);
      if (datePreset === 'custom' && fromDate) params.set('from', fromDate);
      if (datePreset === 'custom' && toDate) params.set('to', toDate);
      if (minAmount.trim()) params.set('min', minAmount.trim());
      if (maxAmount.trim()) params.set('max', maxAmount.trim());
      if (selectedTag !== 'all') params.set('tag', selectedTag);
      if (sortBy !== 'newest') params.set('sort', sortBy);
      if (quickFilter !== 'all') params.set('quick', quickFilter);
      if (monthFilter !== 'all') params.set('month', monthFilter);

      const queryString = params.toString();
      const targetUrl = queryString ? `${pathname}?${queryString}` : pathname;
      router.replace(targetUrl, { scroll: false });
    }, 220);

    return () => clearTimeout(timer);
  }, [
    search,
    selectedCategory,
    selectedMode,
    txType,
    datePreset,
    fromDate,
    toDate,
    minAmount,
    maxAmount,
    selectedTag,
    sortBy,
    quickFilter,
    monthFilter,
    pathname,
    router,
  ]);

  // Find the oldest loaded month to know where older history queries should start
  const oldestLoadedMonth = useMemo(() => {
    if (loadedMonths.length === 0) return format(new Date(), 'yyyy-MM');
    return loadedMonths.reduce(
      (oldest, current) => (current < oldest ? current : oldest),
      loadedMonths[0]
    );
  }, [loadedMonths]);

  // Automatically load all months spanned by Custom Range or Last Month filters so table + CSV export include full range
  const customRangeMonths = useMemo(() => {
    if (datePreset === 'lastMonth') {
      return [format(subMonths(startOfMonth(new Date()), 1), 'yyyy-MM')];
    }
    if (datePreset !== 'custom' || (!fromDate && !toDate)) return [];
    const anchorCurrent = startOfMonth(new Date());
    const start = fromDate
      ? startOfMonth(parse(fromDate, 'yyyy-MM-dd', new Date()))
      : subMonths(anchorCurrent, 11);
    const end = toDate
      ? startOfMonth(parse(toDate, 'yyyy-MM-dd', new Date()))
      : anchorCurrent;
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) {
      return [];
    }
    const months: string[] = [];
    const cursor = new Date(start.getFullYear(), start.getMonth(), 1);
    while (cursor <= end && months.length < 120) {
      months.push(format(cursor, 'yyyy-MM'));
      cursor.setMonth(cursor.getMonth() + 1);
    }
    return months;
  }, [datePreset, fromDate, toDate]);

  useEffect(() => {
    if (!householdId) return;
    if (monthFilter !== 'all' && !loadedMonths.includes(monthFilter)) {
      addLoadedMonth(monthFilter);
    }
  }, [householdId, monthFilter, loadedMonths, addLoadedMonth]);

  useEffect(() => {
    if (!householdId || customRangeMonths.length === 0) return;
    for (const monthKey of customRangeMonths) {
      if (!loadedMonths.includes(monthKey)) {
        addLoadedMonth(monthKey);
      }
    }
  }, [householdId, customRangeMonths, loadedMonths, addLoadedMonth]);

  const normalizedAccounts = useMemo(() => normalizeAccounts(accounts), [accounts]);

  const availableTags = useMemo(() => {
    const tagSet = new Set<string>();
    for (const e of expenses) {
      if (e.isDeleted) continue;
      for (const t of extractHashtags(e.note)) {
        tagSet.add(t);
      }
    }
    return Array.from(tagSet).sort();
  }, [expenses]);

  const accountTypeMap = useMemo(() => {
    const map = new Map<string, string>();
    normalizedAccounts.forEach((a) => map.set(a.id, a.type));
    return map;
  }, [normalizedAccounts]);

  const filteredExpenses = useMemo(() => {
    const now = new Date();
    const minVal = minAmount.trim() !== '' ? Number(minAmount) : null;
    const maxVal = maxAmount.trim() !== '' ? Number(maxAmount) : null;

    let rangeStart: Date | null = null;
    let rangeEnd: Date | null = null;

    if (datePreset === 'today') {
      rangeStart = startOfDay(now);
      rangeEnd = endOfDay(now);
    } else if (datePreset === 'week') {
      rangeStart = startOfWeek(now, { weekStartsOn: 1 });
      rangeEnd = endOfDay(now);
    } else if (datePreset === 'month') {
      rangeStart = startOfMonth(now);
      rangeEnd = endOfDay(now);
    } else if (datePreset === 'lastMonth') {
      const last = subMonths(startOfMonth(now), 1);
      rangeStart = startOfMonth(last);
      rangeEnd = endOfMonth(last);
    } else if (datePreset === 'custom') {
      if (fromDate) rangeStart = startOfDay(parse(fromDate, 'yyyy-MM-dd', new Date()));
      if (toDate) rangeEnd = endOfDay(parse(toDate, 'yyyy-MM-dd', new Date()));
    }

    const filtered = expenses.filter((e) => {
      if (e.isDeleted) return false;

      if (monthFilter !== 'all' && e.month !== monthFilter) {
        return false;
      }

      // 1. Text Search (note or amount)
      if (
        search &&
        !e.note?.toLowerCase().includes(search.toLowerCase()) &&
        !e.amount.toString().includes(search)
      ) {
        return false;
      }
      // 2. Transaction Type Filter
      if (txType === 'savings') {
        if (!e.fromSavings) return false;
      } else if (txType === 'expense') {
        const entryType = e.type || 'expense';
        if (entryType !== 'expense' || e.fromSavings) return false;
      } else if (txType === 'income') {
        if (e.type !== 'income') return false;
      }
      // 3. Category Filter
      if (selectedCategory !== 'all' && e.categoryId !== selectedCategory) {
        return false;
      }
      // 4. Payment Mode / Account Filter
      if (selectedMode !== 'all' && e.accountId !== selectedMode) {
        return false;
      }
      // 5. Date Range Filter
      if (rangeStart || rangeEnd) {
        const txDate = e.date.toDate();
        if (rangeStart && txDate < rangeStart) return false;
        if (rangeEnd && txDate > rangeEnd) return false;
      }
      // 6. Amount Range Filter
      if (minVal !== null && Number.isFinite(minVal) && e.amount < minVal) {
        return false;
      }
      if (maxVal !== null && Number.isFinite(maxVal) && e.amount > maxVal) {
        return false;
      }
      // 7. Hashtag Filter
      if (selectedTag !== 'all') {
        const tags = extractHashtags(e.note);
        if (!tags.includes(selectedTag.toLowerCase())) return false;
      }
      // 8. Quick Filter Rail
      const resolvedType = e.accountId ? accountTypeMap.get(e.accountId) : undefined;
      if (quickFilter === 'upi') {
        const isDigital =
          resolvedType === 'bank' ||
          e.accountId === 'bank' ||
          Boolean(e.accountId && (e.accountId.includes('upi') || e.accountId.includes('sbi') || e.accountId.includes('bank')));
        if (e.fromSavings || !isDigital) return false;
      }
      if (quickFilter === 'cash') {
        const isCash =
          resolvedType === 'cash' ||
          e.accountId === 'cash' ||
          Boolean(e.accountId && e.accountId.includes('cash'));
        if (e.fromSavings || !isCash) return false;
      }
      if (quickFilter === 'savings' && !e.fromSavings) return false;
      if (quickFilter === 'high' && e.amount < 500) return false;

      return true;
    });

    if (sortBy === 'oldest') {
      return [...filtered].sort((a, b) => a.date.toMillis() - b.date.toMillis());
    }
    if (sortBy === 'highest') {
      return [...filtered].sort((a, b) => b.amount - a.amount);
    }
    if (sortBy === 'lowest') {
      return [...filtered].sort((a, b) => a.amount - b.amount);
    }
    return [...filtered].sort((a, b) => b.date.toMillis() - a.date.toMillis());
  }, [
    expenses,
    search,
    txType,
    selectedCategory,
    selectedMode,
    datePreset,
    fromDate,
    toDate,
    minAmount,
    maxAmount,
    selectedTag,
    quickFilter,
    monthFilter,
    sortBy,
    accountTypeMap,
  ]);

  const activeExpenses = useMemo(() => expenses.filter((e) => !e.isDeleted), [expenses]);

  const initialActivityLimit = useMemo(
    () => computeInitialActivityLimit(activeExpenses),
    [activeExpenses]
  );

  const {
    visibleEntries: visibleExpenses,
    displayLimit,
    hasMoreLoaded,
    remainingLoadedCount,
  } = useMemo(
    () => paginateActivityEntries(filteredExpenses, initialActivityLimit, extraLoadedCount),
    [filteredExpenses, initialActivityLimit, extraLoadedCount]
  );

  const isDateWindowFixed =
    datePreset === 'today' ||
    datePreset === 'week' ||
    datePreset === 'month' ||
    datePreset === 'lastMonth';

  const canLoadOlderMonths =
    monthFilter === 'all' &&
    !isDateWindowFixed &&
    !(datePreset === 'custom' && fromDate && oldestLoadedMonth <= fromDate.slice(0, 7));

  // Auto-load older months on open if last 2 months have < 30 entries,
  // or continue filling when View More requests additional entries until the end of all history.
  useEffect(() => {
    if (!householdId || !hasLastTwoMonthsLoaded || isExpensesLoading) return;

    let cancelled = false;
    const needsInitialMin = activeExpenses.length < initialActivityLimit;
    const needsMoreForRequestedPage =
      isLoadingMore && canLoadOlderMonths && filteredExpenses.length < displayLimit;

    const syncHistory = async () => {
      const nextMonth = await findNextOlderExpenseMonth(householdId, oldestLoadedMonth);
      if (cancelled) return;

      setNextOlderMonth(nextMonth);

      if (
        nextMonth &&
        !loadedMonths.includes(nextMonth) &&
        (needsInitialMin || needsMoreForRequestedPage)
      ) {
        addLoadedMonth(nextMonth);
        return;
      }

      if (isLoadingMore) {
        setIsLoadingMore(false);
      }
    };

    void syncHistory();

    return () => {
      cancelled = true;
    };
  }, [
    householdId,
    userKey,
    hasLastTwoMonthsLoaded,
    isExpensesLoading,
    oldestLoadedMonth,
    loadedMonths,
    activeExpenses.length,
    initialActivityLimit,
    isLoadingMore,
    canLoadOlderMonths,
    filteredExpenses.length,
    displayLimit,
    addLoadedMonth,
  ]);

  const handleViewMore = () => {
    const nextDisplayLimit = displayLimit + ACTIVITY_VIEW_MORE_STEP;
    setExtraLoadedCount((prev) => prev + ACTIVITY_VIEW_MORE_STEP);
    if (
      canLoadOlderMonths &&
      filteredExpenses.length < nextDisplayLimit &&
      nextOlderMonth !== null
    ) {
      setIsLoadingMore(true);
    }
  };

  const handleExportFilteredCSV = () => {
    if (filteredExpenses.length === 0) return;
    const catMap = new Map(categories.map((c) => [c.id, c.name]));
    const headers = ['Date', 'Category', 'Amount', 'Type', 'Payment Mode', 'Note'];
    const rows = filteredExpenses.map((e) => [
      format(e.date.toDate(), 'yyyy-MM-dd HH:mm'),
      catMap.get(e.categoryId) || 'Uncategorized',
      e.amount.toFixed(2),
      e.fromSavings ? 'from_savings' : e.type || 'expense',
      e.fromSavings ? 'savings' : e.accountId || 'bank',
      e.note || '',
    ]);

    downloadCsvFile(
      `spenddeck_transactions_${format(new Date(), 'yyyy-MM-dd')}.csv`,
      headers,
      rows
    );
  };

  if (!isHydrated) {
    return (
      <div className="w-full space-y-6">
        <div>
          <h1 className="text-xl md:text-3xl font-semibold text-theme-primary tracking-tight font-sans mb-4">
            Activity
          </h1>
          <div className="h-12 w-full rounded-xl bg-theme-surface/50 border border-theme-border/30 animate-pulse" />
        </div>
        <TransactionSkeletonGroup count={6} />
      </div>
    );
  }

  return (
    <div className="w-full pb-4 md:pb-36 animate-in fade-in duration-300">
      {/* Controls & Search */}
      <div className="mb-4 md:mb-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 md:gap-4 mb-3 md:mb-4">
          <div>
            <h1 className="text-xl md:text-3xl font-semibold text-theme-primary tracking-tight font-sans">
              Activity
            </h1>
            <p className="hidden md:block text-sm text-theme-secondary mt-0.5">
              Search, filter by custom dates, and review all recorded transactions.
            </p>
          </div>

          {filteredExpenses.length > 0 && (
            <button
              type="button"
              onClick={handleExportFilteredCSV}
              className="text-xs font-semibold text-theme-secondary hover:text-theme-primary bg-theme-surface border border-theme-border/60 hover:bg-theme-elevated px-3 py-2 rounded-xl transition-all inline-flex items-center gap-1.5 self-start sm:self-auto active:scale-95 shadow-sm"
              title="Download CSV for current filtered view"
            >
              <Download className="w-3.5 h-3.5 text-theme-accent" />
              <span>Export CSV</span>
            </button>
          )}
        </div>

        {/* Search Bar & Filter Toggle */}
        <div className="flex gap-2.5 mb-3">
          <div className="relative flex-1">
            <label htmlFor="transactions-search-input" className="sr-only">
              Search transactions
            </label>
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-theme-secondary" />
            <input
              id="transactions-search-input"
              name="transactionSearch"
              type="text"
              placeholder="Search by amount, note, or merchant..."
              aria-label="Search transactions by amount, note, or merchant"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-theme-surface border border-theme-border/60 rounded-2xl pl-10 pr-9 py-2.5 md:py-3 text-sm text-theme-primary placeholder:text-theme-secondary focus:outline-none focus:border-theme-accent transition-colors shadow-sm"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-theme-border/40 hover:bg-theme-border text-theme-secondary flex items-center justify-center text-xs"
                aria-label="Clear search"
              >
                ✕
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setShowFilters(!showFilters)}
            data-testid="transactions-filters-toggle"
            className={`min-h-[44px] min-w-[44px] px-3.5 border rounded-2xl flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] ${
              showFilters || activeAdvancedCount > 0
                ? 'bg-theme-accent text-theme-on-accent border-theme-accent shadow-sm'
                : 'bg-theme-surface border-theme-border/60 text-theme-secondary hover:text-theme-primary shadow-sm'
            }`}
            aria-label="Toggle transaction filters"
          >
            <Filter className="w-4 h-4 stroke-[2]" />
            <span className="text-xs font-semibold hidden sm:inline">Filters</span>
            {activeAdvancedCount > 0 && (
              <span
                data-testid="active-filter-badge"
                className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-theme-on-accent/20 text-[10px] font-mono font-bold tabular-nums"
              >
                {activeAdvancedCount}
              </span>
            )}
          </button>
        </div>

        {/* Quick Filter Rail */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar text-xs font-medium">
          <button
            type="button"
            onClick={() => setQuickFilter('all')}
            className={`px-3 py-1.5 rounded-full transition-all flex items-center gap-1.5 flex-shrink-0 active:scale-[0.98] ${
              quickFilter === 'all'
                ? 'bg-theme-primary text-theme-on-primary shadow-sm'
                : 'bg-theme-surface/80 border border-theme-border/50 text-theme-secondary hover:text-theme-primary'
            }`}
          >
            <span>All Activity</span>
          </button>
          <button
            type="button"
            onClick={() => setQuickFilter('upi')}
            className={`px-3 py-1.5 rounded-full transition-all flex items-center gap-1.5 flex-shrink-0 active:scale-[0.98] ${
              quickFilter === 'upi'
                ? 'bg-theme-primary text-theme-on-primary shadow-sm'
                : 'bg-theme-surface/80 border border-theme-border/50 text-theme-secondary hover:text-theme-primary'
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-theme-accent" aria-hidden="true" />
            <span>UPI Only</span>
          </button>
          <button
            type="button"
            onClick={() => setQuickFilter('cash')}
            className={`px-3 py-1.5 rounded-full transition-all flex items-center gap-1.5 flex-shrink-0 active:scale-[0.98] ${
              quickFilter === 'cash'
                ? 'bg-theme-primary text-theme-on-primary shadow-sm'
                : 'bg-theme-surface/80 border border-theme-border/50 text-theme-secondary hover:text-theme-primary'
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
            <span>Cash Only</span>
          </button>
          <button
            type="button"
            data-testid="activity-quick-from-savings"
            onClick={() => setQuickFilter('savings')}
            className={`px-3 py-1.5 rounded-full transition-all flex items-center gap-1.5 flex-shrink-0 active:scale-[0.98] ${
              quickFilter === 'savings'
                ? 'bg-theme-primary text-theme-on-primary shadow-sm'
                : 'bg-theme-surface/80 border border-theme-border/50 text-theme-secondary hover:text-theme-primary'
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400" aria-hidden="true" />
            <span>From Savings</span>
          </button>
          <button
            type="button"
            onClick={() => setQuickFilter('high')}
            className={`px-3 py-1.5 rounded-full transition-all flex items-center gap-1.5 flex-shrink-0 active:scale-[0.98] ${
              quickFilter === 'high'
                ? 'bg-theme-primary text-theme-on-primary shadow-sm'
                : 'bg-theme-surface/80 border border-theme-border/50 text-theme-secondary hover:text-theme-primary'
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-rose-500" aria-hidden="true" />
            <span>Large (&gt; ₹500)</span>
          </button>
        </div>

        {/* Month-wise Sorting Strip (matches Budgets selector) */}
        <MonthTimelineSelector
          value={monthFilter}
          onChange={handleMonthTabChange}
          householdId={householdId}
          showAllTab
          allTabLabel="All"
          testIdPrefix="activity"
          className="mt-3.5"
        />

        {/* Filters Panel */}
        {showFilters && (
          <div
            data-testid="transactions-filters-panel"
            className="mt-3 p-3.5 sm:p-4 rounded-2xl bg-theme-surface/90 border border-theme-border/60 space-y-3 animate-fade-in shadow-sm"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-theme-secondary block mb-1">
                  Transaction Type
                </span>
                <AnimatedSelect
                  value={txType}
                  onChange={(val) => setTxType(val as TransactionTypeFilter)}
                  options={[
                    { label: 'All Types', value: 'all' },
                    { label: 'Expenses Only', value: 'expense' },
                    { label: 'Income Only', value: 'income' },
                    { label: 'From Savings', value: 'savings' },
                  ]}
                />
              </div>

              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-theme-secondary block mb-1">
                  Category
                </span>
                <AnimatedSelect
                  value={selectedCategory}
                  onChange={setSelectedCategory}
                  options={[
                    { label: 'All Categories', value: 'all' },
                    ...categories.map((c) => ({ label: c.name, value: c.id })),
                  ]}
                />
              </div>

              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-theme-secondary block mb-1">
                  Payment Mode
                </span>
                <AnimatedSelect
                  value={selectedMode}
                  onChange={setSelectedMode}
                  options={[
                    { label: 'All Payment Modes', value: 'all' },
                    ...normalizedAccounts
                      .filter((acc) => acc.id !== DEFAULT_SAVINGS_ACCOUNT_ID && acc.type !== 'savings')
                      .map((acc) => ({
                        label: acc.id === 'bank' || acc.name === 'Bank Account' ? 'UPI' : acc.name,
                        value: acc.id,
                      })),
                  ]}
                />
              </div>

              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-theme-secondary block mb-1">
                  Date Period
                </span>
                <AnimatedSelect
                  value={datePreset}
                  onChange={(val) => {
                    const next = val as DateRangePreset;
                    setDatePreset(next);
                    if (next !== 'all') {
                      setMonthFilter('all');
                    }
                  }}
                  options={[
                    { label: 'All Loaded Dates', value: 'all' },
                    { label: 'Today', value: 'today' },
                    { label: 'This Week', value: 'week' },
                    { label: 'This Month', value: 'month' },
                    { label: 'Last Month', value: 'lastMonth' },
                    { label: 'Custom Range', value: 'custom' },
                  ]}
                />
              </div>
            </div>

            {datePreset === 'custom' && (
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label
                    htmlFor="filter-date-from"
                    className="text-[11px] font-semibold uppercase tracking-wider text-theme-secondary block mb-1"
                  >
                    From Date
                  </label>
                  <AnimatedDatePicker
                    id="filter-date-from"
                    value={fromDate}
                    onChange={setFromDate}
                    placeholder="Start date"
                    allowClear
                    disableFuture
                    variant="compact"
                  />
                </div>
                <div>
                  <label
                    htmlFor="filter-date-to"
                    className="text-[11px] font-semibold uppercase tracking-wider text-theme-secondary block mb-1"
                  >
                    To Date
                  </label>
                  <AnimatedDatePicker
                    id="filter-date-to"
                    value={toDate}
                    onChange={setToDate}
                    placeholder="End date"
                    allowClear
                    disableFuture
                    variant="compact"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
              <div>
                <label
                  htmlFor="filter-min-amount"
                  className="text-[11px] font-semibold uppercase tracking-wider text-theme-secondary block mb-1"
                >
                  Min Amount ({CURRENCY_SYMBOL})
                </label>
                <input
                  id="filter-min-amount"
                  type="number"
                  min="0"
                  step="any"
                  placeholder="0"
                  value={minAmount}
                  onChange={(e) => setMinAmount(e.target.value)}
                  className="w-full bg-theme-base border border-theme-border rounded-xl px-3 py-2 text-xs font-mono tabular-nums text-theme-primary placeholder:text-theme-tertiary focus:outline-none focus:border-theme-accent"
                />
              </div>

              <div>
                <label
                  htmlFor="filter-max-amount"
                  className="text-[11px] font-semibold uppercase tracking-wider text-theme-secondary block mb-1"
                >
                  Max Amount ({CURRENCY_SYMBOL})
                </label>
                <input
                  id="filter-max-amount"
                  type="number"
                  min="0"
                  step="any"
                  placeholder="Any"
                  value={maxAmount}
                  onChange={(e) => setMaxAmount(e.target.value)}
                  className="w-full bg-theme-base border border-theme-border rounded-xl px-3 py-2 text-xs font-mono tabular-nums text-theme-primary placeholder:text-theme-tertiary focus:outline-none focus:border-theme-accent"
                />
              </div>

              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-theme-secondary block mb-1">
                  #Tag
                </span>
                <AnimatedSelect
                  value={selectedTag}
                  onChange={setSelectedTag}
                  options={[
                    { label: availableTags.length > 0 ? 'All #Tags' : 'No #Tags in Notes', value: 'all' },
                    ...availableTags.map((tag) => ({ label: tag, value: tag })),
                  ]}
                />
              </div>

              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-theme-secondary block mb-1">
                  Sort Order
                </span>
                <AnimatedSelect
                  value={sortBy}
                  onChange={(val) => setSortBy(val as ExpenseSortOrder)}
                  options={[
                    { label: 'Newest First', value: 'newest' },
                    { label: 'Oldest First', value: 'oldest' },
                    { label: 'Highest Amount', value: 'highest' },
                    { label: 'Lowest Amount', value: 'lowest' },
                  ]}
                />
              </div>
            </div>

            {isFiltered && (
              <div className="flex justify-end pt-1 border-t border-theme-border/40">
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-theme-base hover:bg-theme-elevated border border-theme-border/60 text-xs font-semibold text-theme-secondary hover:text-theme-primary transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Reset All Filters</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="pt-4 md:px-4">
        <ExpenseList
          onEditExpense={(expense) =>
            openBottomSheet({
              editingExpenseId: expense.id,
              initialCategoryId: expense.categoryId,
            })
          }
          expenses={visibleExpenses}
          isFiltered={isFiltered}
          onClearFilters={handleClearFilters}
          sortBy={sortBy}
        />

        {/* View More Pagination Footer */}
        {(hasMoreLoaded || (nextOlderMonth !== null && canLoadOlderMonths && nextOlderMonth !== undefined)) && (
          <div className="w-full py-6 flex justify-center items-center">
            <button
              type="button"
              data-testid="activity-view-more"
              onClick={handleViewMore}
              disabled={isExpensesLoading || isLoadingMore}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-2xl bg-theme-surface hover:bg-theme-elevated border border-theme-border text-sm font-semibold text-theme-primary shadow-sm transition-all active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
            >
              {isExpensesLoading || isLoadingMore ? (
                <>
                  <Loader2 className="w-4 h-4 text-theme-accent animate-spin" />
                  <span>Loading more entries...</span>
                </>
              ) : (
                <span>
                  View More
                  {remainingLoadedCount > 0
                    ? ` (Next ${Math.min(ACTIVITY_VIEW_MORE_STEP, remainingLoadedCount)}${nextOlderMonth && canLoadOlderMonths ? '+' : ''})`
                    : ''}
                </span>
              )}
            </button>
          </div>
        )}

        {!hasMoreLoaded &&
          (nextOlderMonth === null || !canLoadOlderMonths) &&
          visibleExpenses.length > 0 &&
          !isExpensesLoading &&
          !isLoadingMore && (
            <div
              data-testid="activity-end-of-history"
              className="w-full py-6 text-center text-xs font-medium text-theme-tertiary"
            >
              Showing all {filteredExpenses.length}{' '}
              {filteredExpenses.length === 1 ? 'entry' : 'entries'}
            </div>
          )}
      </div>
    </div>
  );
}

export default function TransactionsPage() {
  return (
    <Suspense
      fallback={
        <div className="w-full space-y-6">
          <div>
            <h1 className="text-xl md:text-3xl font-semibold text-theme-primary tracking-tight font-sans mb-4">
              Activity
            </h1>
            <div className="h-12 w-full rounded-xl bg-theme-surface/50 border border-theme-border/30 animate-pulse" />
          </div>
          <TransactionSkeletonGroup count={6} />
        </div>
      }
    >
      <TransactionsContent />
    </Suspense>
  );
}
