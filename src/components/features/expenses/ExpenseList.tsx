'use client';

import { useMemo } from 'react';
import { AnimatePresence } from 'motion/react';
import { Receipt } from '@phosphor-icons/react/dist/ssr';
import { ExpenseListItem } from './ExpenseListItem';
import { ExpenseItemSkeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { useStore } from '@/store';
import { groupExpensesByDay } from '@/lib/utils/date';
import { formatCurrency } from '@/lib/utils/format';
import type { ExpenseDocument } from '@/types/firestore';

export type ExpenseSortOrder = 'newest' | 'oldest' | 'highest' | 'lowest';

interface ExpenseListProps {
  onEditExpense: (expense: ExpenseDocument) => void;
  /** If true, shows only the first 5 expenses (for dashboard preview) */
  preview?: boolean;
  /** Optional pre-filtered expenses to display instead of the full store list */
  expenses?: ExpenseDocument[];
  /** True if the user has applied search, category, or payment filters */
  isFiltered?: boolean;
  /** Callback to clear active filters */
  onClearFilters?: () => void;
  /** Optional sort order for ledger rendering */
  sortBy?: ExpenseSortOrder;
}

/**
 * Expense timeline grouped by day.
 * Formatted as an Inset Grouped list with hairlines and clean tracking.
 */
export const ExpenseList = ({ 
  onEditExpense, 
  preview = false, 
  expenses: propExpenses,
  isFiltered = false,
  onClearFilters,
  sortBy = 'newest',
}: ExpenseListProps) => {
  const storeExpenses = useStore((s) => s.expenses);
  const expenses = propExpenses ?? storeExpenses;
  const isLoading = useStore((s) => s.isExpensesLoading);

  const displayedExpenses = preview ? expenses.slice(0, 5) : expenses;
  const isAmountSorted = sortBy === 'highest' || sortBy === 'lowest';

  const dayGroups = useMemo(() => {
    if (isAmountSorted) return [];
    const groups = groupExpensesByDay(displayedExpenses);
    if (sortBy === 'oldest') {
      return groups
        .map((g) => ({
          ...g,
          expenses: [...g.expenses].sort((a, b) => a.date.toMillis() - b.date.toMillis()),
        }))
        .sort((a, b) => a.dateKey.localeCompare(b.dateKey));
    }
    return groups;
  }, [displayedExpenses, isAmountSorted, sortBy]);

  if (isLoading && displayedExpenses.length === 0) {
    if (isAmountSorted) {
    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between px-3 sm:px-4 py-1.5">
          <span className="text-xs font-semibold text-theme-secondary uppercase tracking-wider">
            {sortBy === 'highest' ? 'Highest Amount First' : 'Lowest Amount First'}
          </span>
          <span className="text-xs font-mono font-medium text-theme-tertiary tabular-nums">
            {displayedExpenses.length} items
          </span>
        </div>
        <div className="rounded-2xl border border-theme-border bg-theme-surface overflow-hidden mx-1 sm:mx-4 divide-y divide-theme-border/40 shadow-sm">
          <AnimatePresence initial={false}>
            {displayedExpenses.map((expense) => (
              <ExpenseListItem
                key={expense.id}
                expense={expense}
                onEdit={onEditExpense}
              />
            ))}
          </AnimatePresence>
        </div>
      </div>
    );
  }

  return (
      <div className="divide-y divide-theme-border/30">
        {[...Array(4)].map((_, i) => (
          <ExpenseItemSkeleton key={i} />
        ))}
      </div>
    );
  }

  if ((!isAmountSorted && dayGroups.length === 0) || (isAmountSorted && displayedExpenses.length === 0)) {
    if (isFiltered) {
      if (isAmountSorted) {
    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between px-3 sm:px-4 py-1.5">
          <span className="text-xs font-semibold text-theme-secondary uppercase tracking-wider">
            {sortBy === 'highest' ? 'Highest Amount First' : 'Lowest Amount First'}
          </span>
          <span className="text-xs font-mono font-medium text-theme-tertiary tabular-nums">
            {displayedExpenses.length} items
          </span>
        </div>
        <div className="rounded-2xl border border-theme-border bg-theme-surface overflow-hidden mx-1 sm:mx-4 divide-y divide-theme-border/40 shadow-sm">
          <AnimatePresence initial={false}>
            {displayedExpenses.map((expense) => (
              <ExpenseListItem
                key={expense.id}
                expense={expense}
                onEdit={onEditExpense}
              />
            ))}
          </AnimatePresence>
        </div>
      </div>
    );
  }

  return (
        <EmptyState
          icon={Receipt}
          title="No matching transactions"
          description="We couldn't find any expenses matching your active filter criteria."
          actionLabel="Clear All Filters"
          onAction={onClearFilters}
        />
      );
    }
    if (isAmountSorted) {
    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between px-3 sm:px-4 py-1.5">
          <span className="text-xs font-semibold text-theme-secondary uppercase tracking-wider">
            {sortBy === 'highest' ? 'Highest Amount First' : 'Lowest Amount First'}
          </span>
          <span className="text-xs font-mono font-medium text-theme-tertiary tabular-nums">
            {displayedExpenses.length} items
          </span>
        </div>
        <div className="rounded-2xl border border-theme-border bg-theme-surface overflow-hidden mx-1 sm:mx-4 divide-y divide-theme-border/40 shadow-sm">
          <AnimatePresence initial={false}>
            {displayedExpenses.map((expense) => (
              <ExpenseListItem
                key={expense.id}
                expense={expense}
                onEdit={onEditExpense}
              />
            ))}
          </AnimatePresence>
        </div>
      </div>
    );
  }

  return (
      <EmptyState
        icon={Receipt}
        title="No expenses yet"
        description="Click the Add Expense button to log your first expense"
      />
    );
  }

  if (isAmountSorted) {
    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between px-3 sm:px-4 py-1.5">
          <span className="text-xs font-semibold text-theme-secondary uppercase tracking-wider">
            {sortBy === 'highest' ? 'Highest Amount First' : 'Lowest Amount First'}
          </span>
          <span className="text-xs font-mono font-medium text-theme-tertiary tabular-nums">
            {displayedExpenses.length} items
          </span>
        </div>
        <div className="rounded-2xl border border-theme-border bg-theme-surface overflow-hidden mx-1 sm:mx-4 divide-y divide-theme-border/40 shadow-sm">
          <AnimatePresence initial={false}>
            {displayedExpenses.map((expense) => (
              <ExpenseListItem
                key={expense.id}
                expense={expense}
                onEdit={onEditExpense}
              />
            ))}
          </AnimatePresence>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {dayGroups.map((group) => (
        <div key={group.dateKey} className="space-y-2">
          {/* Sticky day header */}
          <div className="flex items-center justify-between px-3 sm:px-4 py-1.5 sticky top-0 z-10 bg-theme-base/95">
            <span className="text-xs font-semibold text-theme-secondary uppercase tracking-wider">
              {group.label}
            </span>
            <span className="text-xs font-mono font-medium text-theme-tertiary tabular-nums">
              {formatCurrency(group.totalAmount)}
            </span>
          </div>

          {/* Unified Inset Group */}
          <div className="rounded-2xl border border-theme-border bg-theme-surface overflow-hidden mx-1 sm:mx-4 divide-y divide-theme-border/40 shadow-sm">
            <AnimatePresence initial={false}>
              {group.expenses.map((expense) => (
                <ExpenseListItem
                  key={expense.id}
                  expense={expense}
                  onEdit={onEditExpense}
                />
              ))}
            </AnimatePresence>
          </div>
        </div>
      ))}
    </div>
  );
};
