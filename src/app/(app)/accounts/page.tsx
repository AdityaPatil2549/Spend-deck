'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useStore } from '@/store';
import { Card } from '@/components/ui/Card';
import {
  PiggyBank,
  ArrowCircleUp as ArrowUpCircle,
  ArrowCircleDown as ArrowDownCircle,
  ArrowRight,
  ShoppingBag,
  Sparkle,
} from '@phosphor-icons/react/dist/ssr';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useHydrated } from '@/hooks/useHydrated';
import { CURRENCY_SYMBOL, MAX_EXPENSE_AMOUNT, MAX_NOTE_LENGTH, MIN_EXPENSE_AMOUNT } from '@/config/constants';
import { DEFAULT_CATEGORY_ID } from '@/config/categories';
import { formatCurrency } from '@/lib/utils';
import { formatExpenseDate, dateToInputValue } from '@/lib/utils/date';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { CategoryPicker } from '@/components/shared/CategoryPicker';
import { CategoryIcon } from '@/components/shared/CategoryIcon';
import { AnimatedDatePicker } from '@/components/ui/AnimatedDatePicker';
import { AnimatedTimePicker } from '@/components/ui/AnimatedTimePicker';
import { updateAccountBalance } from '@/lib/accounts';
import {
  DEFAULT_SAVINGS_ACCOUNT_ID,
  buildConsolidatedSavingsState,
  consolidateAccountsToSavings,
  getTotalSavingsBalance,
  resolveSingleSavingsTargetId,
} from '@/lib/accounts/savings';
import { isFromSavingsExpense } from '@/lib/expenses/filters';
import { useAddExpenseMutation } from '@/hooks/mutations/useExpenseMutations';
import { Skeleton } from '@/components/ui/Skeleton';
import { useHaptic } from '@/hooks/useHaptic';
import { logger } from '@/lib/telemetry/logger';
import { GUEST_HOUSEHOLD_ID } from '@/lib/demo/guestData';

type ReserveModalMode = 'deposit' | 'withdrawal' | 'spend' | null;

export default function AccountsPage() {
  const isHydrated = useHydrated();
  const user = useStore((s) => s.user);
  const accounts = useStore((s) => s.accounts);
  const expenses = useStore((s) => s.expenses);
  const categoriesMap = useStore((s) => s.categoriesMap);
  const householdId = useStore((s) => s.householdId);
  const setAccounts = useStore((s) => s.setAccounts);
  const updateAccountInStore = useStore((s) => s.updateAccountInStore);
  const addToast = useStore((s) => s.addToast);
  const haptic = useHaptic();
  const addExpenseMutation = useAddExpenseMutation();

  const [modalMode, setModalMode] = useState<ReserveModalMode>(null);
  const [amount, setAmount] = useState('');
  const [spendCategoryId, setSpendCategoryId] = useState<string>(DEFAULT_CATEGORY_ID);
  const [spendNote, setSpendNote] = useState('');
  const [spendDateTime, setSpendDateTime] = useState(() => dateToInputValue());
  const [isSubmitting, setIsSubmitting] = useState(false);

  const totalSavingsBalance = useMemo(() => getTotalSavingsBalance(accounts), [accounts]);

  const legacyBuckets = useMemo(
    () =>
      accounts.filter(
        (acc) => acc.id !== DEFAULT_SAVINGS_ACCOUNT_ID && (Number(acc.balance) || 0) !== 0
      ),
    [accounts]
  );

  const recentSavingsSpends = useMemo(
    () =>
      expenses
        .filter((e) => isFromSavingsExpense(e))
        .sort((a, b) => b.date.toMillis() - a.date.toMillis())
        .slice(0, 6),
    [expenses]
  );

  const datePart = spendDateTime.includes('T') ? spendDateTime.split('T')[0] : '';
  const timePart = spendDateTime.includes('T') ? spendDateTime.split('T')[1] : '';

  const openModal = (mode: Exclude<ReserveModalMode, null>) => {
    haptic.light();
    setAmount('');
    setSpendCategoryId(DEFAULT_CATEGORY_ID);
    setSpendNote('');
    setSpendDateTime(dateToInputValue());
    setModalMode(mode);
  };

  const ensureSingleTargetForDeduction = async (deductAmount: number): Promise<string | null> => {
    const directTarget = resolveSingleSavingsTargetId(accounts, deductAmount);
    if (directTarget) {
      return directTarget;
    }

    if (!householdId) return null;

    if (householdId === GUEST_HOUSEHOLD_ID) {
      const consolidated = buildConsolidatedSavingsState(accounts);
      setAccounts(consolidated);
      return DEFAULT_SAVINGS_ACCOUNT_ID;
    }

    const consolidated = await consolidateAccountsToSavings(householdId, accounts);
    setAccounts(consolidated);
    return DEFAULT_SAVINGS_ACCOUNT_ID;
  };

  const handleConsolidateLegacy = async () => {
    if (!householdId || legacyBuckets.length === 0) return;
    setIsSubmitting(true);
    try {
      if (householdId === GUEST_HOUSEHOLD_ID) {
        setAccounts(buildConsolidatedSavingsState(accounts));
      } else {
        const consolidated = await consolidateAccountsToSavings(householdId, accounts);
        setAccounts(consolidated);
      }
      haptic.success();
      addToast({ type: 'success', message: 'Unified existing balances into Savings Reserve.' });
    } catch (error: unknown) {
      logger.error('Consolidate savings failed', error);
      addToast({ type: 'error', message: 'Failed to unify savings reserve.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmitModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!householdId || !modalMode) return;

    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount < MIN_EXPENSE_AMOUNT || numAmount > MAX_EXPENSE_AMOUNT) {
      addToast({
        type: 'error',
        message: `Enter a valid amount between ${CURRENCY_SYMBOL}${MIN_EXPENSE_AMOUNT} and ${CURRENCY_SYMBOL}10,00,000`,
      });
      return;
    }

    if (modalMode === 'deposit') {
      setIsSubmitting(true);
      try {
        updateAccountInStore(DEFAULT_SAVINGS_ACCOUNT_ID, numAmount);
        if (householdId !== GUEST_HOUSEHOLD_ID) {
          await updateAccountBalance(householdId, DEFAULT_SAVINGS_ACCOUNT_ID, numAmount);
        }
        haptic.success();
        addToast({ type: 'success', message: `Added ${formatCurrency(numAmount)} to Savings` });
        setModalMode(null);
      } catch (error: unknown) {
        logger.error('Savings deposit failed', error);
        updateAccountInStore(DEFAULT_SAVINGS_ACCOUNT_ID, -numAmount);
        addToast({ type: 'error', message: 'Failed to add to Savings' });
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (totalSavingsBalance < numAmount) {
      addToast({
        type: 'error',
        message: `Insufficient Savings balance (${formatCurrency(totalSavingsBalance)} available)`,
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const targetAccountId = await ensureSingleTargetForDeduction(numAmount);
      if (!targetAccountId) {
        addToast({ type: 'error', message: 'Unable to resolve Savings Reserve account' });
        return;
      }

      if (modalMode === 'withdrawal') {
        updateAccountInStore(targetAccountId, -numAmount);
        if (householdId !== GUEST_HOUSEHOLD_ID) {
          await updateAccountBalance(householdId, targetAccountId, -numAmount);
        }
        haptic.success();
        addToast({ type: 'success', message: `Withdrew ${formatCurrency(numAmount)} from Savings` });
        setModalMode(null);
        return;
      }

      // Spend from Savings -> Log in Activity ('From Savings') without affecting Monthly Budget
      if (!user) {
        addToast({ type: 'error', message: 'Please sign in to log a spend from Savings.' });
        return;
      }

      await addExpenseMutation.mutateAsync({
        householdId: householdId || user.uid,
        userId: user.uid,
        input: {
          amount: numAmount,
          categoryId: spendCategoryId || DEFAULT_CATEGORY_ID,
          note: spendNote.trim(),
          date: spendDateTime || dateToInputValue(),
          accountId: targetAccountId,
          type: 'expense',
          affectAccountBalance: true,
          fromSavings: true,
        },
      });

      updateAccountInStore(targetAccountId, -numAmount);
      haptic.success();
      addToast({
        type: 'success',
        message: `Spent ${formatCurrency(numAmount)} from Savings (logged in Activity)`,
      });
      setModalMode(null);
    } catch (error: unknown) {
      logger.error('Savings action failed', error);
      addToast({
        type: 'error',
        message: error instanceof Error ? error.message : 'Failed to update Savings Reserve',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isHydrated) {
    return (
      <div className="p-4 md:p-8 space-y-6 max-w-4xl mx-auto pb-36">
        <Skeleton className="h-8 w-48 rounded-xl" />
        <Skeleton className="h-44 w-full rounded-2xl" />
        <Skeleton className="h-36 w-full rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="py-1 md:p-8 space-y-4 md:space-y-6 animate-fade-in pb-4 md:pb-36 max-w-4xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 md:gap-4">
        <div>
          <h1 className="text-xl md:text-3xl font-bold text-theme-primary tracking-tight font-display">
            Savings
          </h1>
          <p className="hidden md:block text-sm text-theme-secondary mt-1">
            Dedicated savings reserve — completely separate from Cash/UPI Monthly Budget spending.
          </p>
        </div>
        <Link
          href="/transactions?quick=savings"
          className="text-xs font-semibold text-theme-accent bg-theme-accent/10 hover:bg-theme-accent/20 px-3.5 py-2.5 rounded-2xl transition-all inline-flex items-center gap-1.5 self-start sm:self-auto"
        >
          <span>Savings Activity</span>
          <ArrowRight className="w-3.5 h-3.5 stroke-[2]" />
        </Link>
      </div>

      {/* Primary Savings Reserve Card */}
      <Card className="p-4 md:p-6 bg-theme-surface border border-theme-border/60 rounded-2xl shadow-sm space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-theme-positive/10 text-theme-positive flex items-center justify-center shrink-0">
              <PiggyBank className="w-6 h-6 stroke-[2]" />
            </div>
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-theme-secondary">
                Total Savings Balance
              </h2>
              <p className="text-3xl md:text-4xl font-semibold tracking-tight text-theme-primary font-mono tabular-nums mt-0.5">
                {formatCurrency(totalSavingsBalance, totalSavingsBalance % 1 !== 0)}
              </p>
            </div>
          </div>

          <span className="text-xs px-2.5 py-1 rounded-lg bg-theme-positive/10 text-theme-positive font-medium border border-theme-positive/25 shrink-0">
            Protected Reserve
          </span>
        </div>

        <p className="text-xs text-theme-secondary leading-relaxed">
          Paying by <strong>Cash</strong> or <strong>UPI</strong> on daily expenses does not touch this balance. Use <strong>Spend</strong> below whenever you intentionally pay out of your savings.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-theme-border/40">
          <button
            type="button"
            data-testid="savings-spend-btn"
            onClick={() => openModal('spend')}
            className="min-h-[44px] py-2.5 px-4 rounded-xl bg-theme-accent hover:bg-theme-accent-hover text-theme-on-accent font-semibold text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition-all cursor-pointer shadow-sm"
          >
            <ShoppingBag className="w-4 h-4" />
            <span>Spend from Savings</span>
          </button>

          <button
            type="button"
            data-testid="savings-deposit-btn"
            onClick={() => openModal('deposit')}
            className="min-h-[44px] py-2.5 px-4 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-semibold text-sm flex items-center justify-center gap-2 hover:bg-emerald-500/20 active:scale-[0.98] transition-all cursor-pointer"
          >
            <ArrowUpCircle className="w-4 h-4" />
            <span>Add Savings</span>
          </button>

          <button
            type="button"
            data-testid="savings-withdraw-btn"
            onClick={() => openModal('withdrawal')}
            className="min-h-[44px] py-2.5 px-4 rounded-xl bg-theme-base border border-theme-border/70 text-theme-secondary hover:text-theme-primary hover:bg-theme-elevated font-semibold text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition-all cursor-pointer"
          >
            <ArrowDownCircle className="w-4 h-4" />
            <span>Withdraw</span>
          </button>
        </div>
      </Card>

      {/* Legacy Reserve Consolidation Banner (only if older buckets still hold balances) */}
      {legacyBuckets.length > 0 && (
        <Card className="p-3.5 md:p-4 bg-theme-surface/70 border border-theme-border/50 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-theme-primary flex items-center gap-1.5">
              <Sparkle className="w-3.5 h-3.5 text-theme-accent" />
              <span>Legacy Reserve Breakdown ({formatCurrency(totalSavingsBalance)} combined)</span>
            </p>
            <p className="text-[11px] text-theme-secondary">
              {legacyBuckets
                .map((b) => `${b.name}: ${formatCurrency(b.balance, b.balance % 1 !== 0)}`)
                .join('  •  ')}
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleConsolidateLegacy}
            isLoading={isSubmitting}
            className="shrink-0 text-xs"
          >
            Unify into Savings
          </Button>
        </Card>
      )}

      {/* Recent Spends Paid from Savings */}
      <Card className="p-4 md:p-6 bg-theme-surface border border-theme-border/60 rounded-2xl shadow-sm">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-theme-border/40">
          <div>
            <h3 className="text-sm md:text-base font-semibold text-theme-primary">
              Recent Spends from Savings
            </h3>
            <p className="text-xs text-theme-secondary mt-0.5">
              Logged in Activity as From Savings without counting against your Monthly Budget
            </p>
          </div>
          <Link
            href="/transactions?quick=savings"
            className="text-xs font-semibold text-theme-accent hover:underline shrink-0"
          >
            View all →
          </Link>
        </div>

        {recentSavingsSpends.length === 0 ? (
          <div className="py-6 text-center text-xs text-theme-secondary">
            No spends from Savings logged yet. Tap <strong>Spend from Savings</strong> whenever you spend directly from your savings reserve.
          </div>
        ) : (
          <div className="divide-y divide-theme-border/35 mt-1">
            {recentSavingsSpends.map((item) => {
              const cat = categoriesMap.get(item.categoryId) || {
                name: 'Savings Spend',
                icon: 'PiggyBank',
                color: '#10b981',
              };
              return (
                <div key={item.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: `${cat.color}18`,
                        color: cat.color,
                        border: `1px solid ${cat.color}25`,
                      }}
                    >
                      <CategoryIcon iconName={cat.icon} size={16} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-theme-primary truncate">
                        {item.note || cat.name}
                      </p>
                      <p className="text-xs text-theme-secondary truncate">
                        {cat.name} • {formatExpenseDate(item.date)}
                      </p>
                    </div>
                  </div>
                  <span className="font-mono font-semibold text-sm text-theme-primary tabular-nums shrink-0">
                    -{formatCurrency(item.amount, item.amount % 1 !== 0)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Savings Action Modal: Spend / Deposit / Withdraw */}
      <BottomSheet
        isOpen={modalMode !== null}
        onClose={() => setModalMode(null)}
        title={
          modalMode === 'spend'
            ? 'Spend from Savings'
            : modalMode === 'deposit'
              ? 'Add to Savings'
              : 'Withdraw from Savings'
        }
      >
        <form onSubmit={handleSubmitModal} className="flex flex-col gap-5 pb-8 px-4">
          {modalMode === 'spend' && (
            <div className="px-3.5 py-2.5 rounded-xl bg-theme-accent/10 border border-theme-accent/30 text-xs text-theme-secondary">
              Logs in <strong className="text-theme-primary">Activity</strong> as <strong className="text-theme-primary">From Savings</strong> and deducts from your {formatCurrency(totalSavingsBalance)} Savings Reserve. Your Monthly Budget remains untouched.
            </div>
          )}

          <div>
            <label
              htmlFor="savings-action-amount"
              className="text-sm font-medium text-theme-secondary mb-1.5 block"
            >
              Amount
            </label>
            <div className="relative flex items-center">
              <span className="absolute left-4 text-theme-secondary font-bold text-xl pointer-events-none select-none">
                {CURRENCY_SYMBOL}
              </span>
              <input
                id="savings-action-amount"
                type="number"
                inputMode="decimal"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                autoFocus
                className="w-full pl-10 pr-4 py-4 text-3xl font-mono tabular-nums font-semibold rounded-2xl border-2 bg-theme-elevated text-theme-primary placeholder:text-theme-tertiary border-transparent focus:border-theme-accent focus:outline-none focus:ring-2 focus:ring-theme-accent transition-all duration-150"
              />
            </div>
          </div>

          {modalMode === 'spend' && (
            <>
              <div>
                <label className="text-xs font-semibold uppercase tracking-wider text-theme-secondary block mb-2">
                  Category
                </label>
                <CategoryPicker
                  selectedId={spendCategoryId}
                  onSelect={setSpendCategoryId}
                  type="expense"
                />
              </div>

              <Input
                label="Note (optional)"
                placeholder="What did you spend from savings on?"
                value={spendNote}
                onChange={(e) => setSpendNote(e.target.value)}
                maxLength={MAX_NOTE_LENGTH}
              />

              <div className="grid grid-cols-2 gap-3">
                <AnimatedDatePicker
                  label="Date"
                  value={datePart}
                  onChange={(newDate) => {
                    if (newDate) {
                      setSpendDateTime(`${newDate}T${timePart || '12:00'}`);
                    }
                  }}
                />
                <AnimatedTimePicker
                  label="Time"
                  value={timePart}
                  onChange={(newTime) => {
                    if (newTime) {
                      setSpendDateTime(
                        `${datePart || dateToInputValue().split('T')[0]}T${newTime}`
                      );
                    }
                  }}
                />
              </div>
            </>
          )}

          <Button
            type="submit"
            variant="primary"
            size="lg"
            className="w-full min-h-[48px]"
            isLoading={isSubmitting}
          >
            {modalMode === 'spend'
              ? 'Confirm Spend from Savings'
              : modalMode === 'deposit'
                ? 'Confirm Deposit'
                : 'Confirm Withdrawal'}
          </Button>
        </form>
      </BottomSheet>
    </div>
  );
}
