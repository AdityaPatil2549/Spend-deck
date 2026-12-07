'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import { format, isToday, isYesterday } from 'date-fns';
import { useHydrated } from '@/hooks/useHydrated';
import { useStore } from '@/store';
import { DEFAULT_CATEGORY_ID } from '@/config/categories';
import { sumRupees } from '@/lib/money';
import { isMonthlyBudgetExpense } from '@/lib/expenses/filters';
import { EditExpenseMorph } from '@/components/features/expenses/EditExpenseMorph';
import { TransactionRow } from '@/components/features/ledger/TransactionRow';
import { TransactionSkeletonGroup } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { ArrowRight } from '@phosphor-icons/react/dist/ssr';

// Bento Components
import { DashboardSkeleton } from '@/components/features/dashboard/DashboardSkeleton';
import { BentoFastLogBar } from '@/components/features/dashboard/BentoFastLogBar';
import { BentoHeroBalance } from '@/components/features/dashboard/BentoHeroBalance';
import { BentoVelocitySparkline } from '@/components/features/dashboard/BentoVelocitySparkline';
import { BentoUpcomingSplits } from '@/components/features/dashboard/BentoUpcomingSplits';
import { AppTour } from '@/components/features/tour/AppTour';

export default function DashboardPage() {
  const isHydrated = useHydrated();
  const { openBottomSheet, expenses, budget, isExpensesLoading, categoriesMap } = useStore();

  const monthExpenseOnly = useMemo(
    () =>
      expenses.filter(
        (e) =>
          isMonthlyBudgetExpense(e) &&
          (!budget?.id || e.month === budget.id)
      ),
    [expenses, budget?.id]
  );

  const totalSpent = sumRupees(monthExpenseOnly.map((e) => e.amount));
  const budgetAmount = budget?.budgetAmount || 0;
  const totalIncome = budget?.totalIncome || 0;
  const balance = budgetAmount - totalSpent;
  const isOverBudget = balance < 0;

  const recentExpenses = useMemo(() => {
    return expenses
      .filter((exp) => !exp.isDeleted)
      .slice(0, 5)
      .map((exp) => {
        const cat = categoriesMap.get(exp.categoryId) || categoriesMap.get(DEFAULT_CATEGORY_ID);
        let timeLabel = 'Recent';
        try {
          const date = exp.date.toDate();
          timeLabel = isToday(date) ? 'Today' : isYesterday(date) ? 'Yesterday' : format(date, 'MMM d');
        } catch {
          // Fallback
        }

        return {
          id: exp.id,
          title: exp.note || cat?.name || 'Unknown',
          categoryName: cat?.name || 'Unknown',
          amount: exp.amount,
          timeLabel,
          icon: cat?.icon,
          iconColor: cat?.color || '#605850',
          type: exp.type || 'expense',
          originalExpense: exp,
        };
      });
  }, [expenses, categoriesMap]);

  // Zero-CLS Deterministic SSR Layout Shell
  if (!isHydrated) {
    return <DashboardSkeleton />;
  }

  return (
    <div className="flex flex-col gap-3 md:gap-0 w-full pb-4 md:pb-16 animate-in fade-in duration-300">
      {/* Top Section: Overview Header */}
      <section className="order-1 md:order-none md:mb-4 space-y-1 md:space-y-1.5">
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-theme-accent px-2 py-0.5 md:px-2.5 rounded-md bg-theme-accent/10 border border-theme-accent/20">
            {format(new Date(), 'MMMM yyyy')}
          </span>
          <span className="text-xs text-theme-secondary font-medium hidden md:inline">
            Monthly overview &amp; spending pace
          </span>
        </div>

        <div className="pt-0.5">
          {isOverBudget ? (
            <div>
              <h1 className="font-sans text-xl md:text-3xl font-semibold text-theme-primary tracking-tight text-balance leading-tight">
                You&apos;re{' '}
                <span className="text-theme-danger">over budget.</span>
              </h1>
              <p className="hidden md:block text-xs sm:text-sm text-theme-secondary max-w-xl mt-1 text-pretty">
                You&apos;ve passed your monthly spending target. Pause non-essential purchases or adjust your budget limit.
              </p>
            </div>
          ) : (
            <div>
              <h1 className="font-sans text-xl md:text-3xl font-semibold text-theme-primary tracking-tight text-balance leading-tight">
                You&apos;re on{' '}
                <span className="text-theme-positive">Track.</span>
              </h1>
              <p className="hidden md:block text-xs sm:text-sm text-theme-secondary max-w-xl mt-1 text-pretty">
                You have healthy breathing room this month. Stay close to your safe daily limit to finish in the green.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Primary Hero Command Row: 1-Tap Fast-Log Bar (Prime Focus on desktop, Quick Bar below hero on phone) */}
      <section data-tour="tour-quick-log" className="order-3 md:order-none md:mb-4">
        <BentoFastLogBar />
      </section>

      {/* Bento Grid: Financial Intelligence & Ledger Cockpit */}
      <div className="contents md:grid md:grid-cols-1 lg:grid-cols-12 md:gap-5 md:mb-6 md:items-stretch">
        {/* Tile A: Hero Balance & Safe Daily Spend (Col-Span 7) */}
        <div data-tour="tour-hero-balance" className="order-2 md:order-none lg:col-span-7 flex">
          <BentoHeroBalance
            balance={balance}
            totalSpent={totalSpent}
            budgetAmount={budgetAmount}
            totalIncome={totalIncome}
            isOverBudget={isOverBudget}
          />
        </div>

        {/* Tile B: 30-Day Velocity Pacing Sparkline (Col-Span 5) */}
        <div className="order-7 md:order-none lg:col-span-5 flex">
          <BentoVelocitySparkline
            expenses={expenses}
            budgetAmount={budgetAmount}
            totalSpent={totalSpent}
          />
        </div>

        {/* Tile D: Recent Activity Ledger (Col-Span 8) */}
        <div className="order-6 md:order-none lg:col-span-8 flex flex-col justify-between rounded-2xl p-3.5 md:p-7 bg-theme-surface border border-theme-border shadow-sm md:min-h-[350px]">
          <div>
            <div className="flex justify-between items-center mb-2.5 pb-2 md:mb-4 md:pb-3 border-b border-theme-border/30">
              <div>
                <h3 className="font-sans text-sm md:text-base font-bold text-theme-primary tracking-tight">
                  Recent Activity
                </h3>
                <p className="hidden md:block text-xs text-theme-secondary mt-0.5">
                  Latest debits and credits
                </p>
              </div>

              <Link
                href="/transactions"
                className="text-theme-accent text-xs font-semibold hover:underline flex items-center gap-1 active:scale-95 transition-transform"
              >
                <span>Full Ledger</span>
                <ArrowRight className="w-3.5 h-3.5 stroke-[2]" />
              </Link>
            </div>

            {isExpensesLoading && recentExpenses.length === 0 ? (
              <TransactionSkeletonGroup count={4} />
            ) : recentExpenses.length === 0 ? (
              <EmptyState
                title="No Recent Expenses"
                description="Keep track of chai, canteen, or campus supplies to monitor your runway."
                actionLabel="+ Add First Expense"
                onAction={() => openBottomSheet()}
              />
            ) : (
              <div className="rounded-2xl border border-theme-border bg-theme-base overflow-hidden divide-y divide-theme-border/40 shadow-sm">
                {recentExpenses.map((expense) => {
                  const { originalExpense, ...cardProps } = expense;
                  return (
                    <EditExpenseMorph
                      key={expense.id}
                      expense={originalExpense}
                      className="w-full text-left focus:outline-none"
                    >
                      <TransactionRow
                        title={cardProps.title}
                        categoryName={cardProps.categoryName}
                        amount={cardProps.amount}
                        formattedTime={cardProps.timeLabel}
                        categoryColor={cardProps.iconColor}
                        iconName={cardProps.icon}
                        type={cardProps.type === 'income' ? 'income' : 'expense'}
                        fromSavings={Boolean(originalExpense.fromSavings)}
                      />
                    </EditExpenseMorph>
                  );
                })}
              </div>
            )}
          </div>

          <div className="pt-2.5 mt-2 md:pt-4 md:mt-3 border-t border-theme-border/25 flex justify-between items-center text-xs text-theme-secondary">
            <span>Showing top 5 transactions</span>
            <Link href="/transactions" className="font-semibold text-theme-primary hover:underline">
              View all transactions →
            </Link>
          </div>
        </div>

        {/* Tile E: Upcoming Subscriptions & Splits Hub (Col-Span 4) */}
        <div className="order-8 md:order-none lg:col-span-4 flex">
          <BentoUpcomingSplits />
        </div>
      </div>
      <AppTour />
    </div>
  );
}
