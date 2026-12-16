'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useStore } from '@/store';
import { Card } from '@/components/ui/Card';
import {
  PiggyBank,
  Bank as Landmark,
  Money as Banknote,
  ArrowCircleUp as ArrowUpCircle,
  ArrowCircleDown as ArrowDownCircle,
  ArrowRight,
  ArrowsLeftRight as ArrowLeftRight,
  ShoppingBag,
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
import {
  DEFAULT_BANK_ACCOUNT_ID,
  DEFAULT_CASH_ACCOUNT_ID,
  normalizeAccounts,
  transferAccountBalances,
  updateAccountBalance,
} from '@/lib/accounts';
import { DEFAULT_SAVINGS_ACCOUNT_ID, getTotalSavingsBalance } from '@/lib/accounts/savings';
import { sumRupees } from '@/lib/money';
import { isFromSavingsExpense } from '@/lib/expenses/filters';
import { useAddExpenseMutation } from '@/hooks/mutations/useExpenseMutations';
import { Skeleton } from '@/components/ui/Skeleton';
import { useHaptic } from '@/hooks/useHaptic';
import { logger } from '@/lib/telemetry/logger';
import { enqueueOutboxMutation, isNetworkOnline } from '@/lib/sync/outboxWorker';
import { isTransientNetworkError, withTimeout } from '@/lib/utils/async';
import { GUEST_HOUSEHOLD_ID } from '@/lib/demo/guestData';

type ReserveModalMode = 'deposit' | 'withdrawal' | 'spend' | null;

function formatBucketLabel(accountId: string | undefined, name?: string): string {
  if (accountId === DEFAULT_BANK_ACCOUNT_ID || accountId === 'fallback-bank') return 'UPI';
  if (accountId === DEFAULT_CASH_ACCOUNT_ID || accountId === 'fallback-cash') return 'Cash';
  if (accountId === DEFAULT_SAVINGS_ACCOUNT_ID) return 'Savings Vault';
  if (name === 'Bank Account') return 'UPI';
  return name || 'Savings';
}

export default function AccountsPage() {
  const isHydrated = useHydrated();
  const user = useStore((s) => s.user);
  const rawAccounts = useStore((s) => s.accounts);
  const expenses = useStore((s) => s.expenses);
  const categoriesMap = useStore((s) => s.categoriesMap);
  const householdId = useStore((s) => s.householdId);
  const updateAccountInStore = useStore((s) => s.updateAccountInStore);
  const addToast = useStore((s) => s.addToast);
  const haptic = useHaptic();
  const addExpenseMutation = useAddExpenseMutation();

  const accounts = useMemo(() => {
    const normalized = normalizeAccounts(rawAccounts);
    const hasBank = normalized.some((a) => a.id === DEFAULT_BANK_ACCOUNT_ID || a.type === 'bank');
    const hasCash = normalized.some((a) => a.id === DEFAULT_CASH_ACCOUNT_ID || a.type === 'cash');
    const list = [...normalized];
    if (!hasBank) {
      list.unshift({
        id: DEFAULT_BANK_ACCOUNT_ID,
        name: 'UPI',
        type: 'bank',
        balance: 0,
        createdAt: new Date() as never,
      });
    }
    if (!hasCash) {
      list.push({
        id: DEFAULT_CASH_ACCOUNT_ID,
        name: 'Cash',
        type: 'cash',
        balance: 0,
        createdAt: new Date() as never,
      });
    }
    // Keep UPI, Cash, plus any non-zero General Savings / custom buckets
    return list.filter(
      (a) =>
        a.id === DEFAULT_BANK_ACCOUNT_ID ||
        a.id === DEFAULT_CASH_ACCOUNT_ID ||
        a.type === 'bank' ||
        a.type === 'cash' ||
        (Number(a.balance) || 0) !== 0
    );
  }, [rawAccounts]);

  const [modalMode, setModalMode] = useState<ReserveModalMode>(null);
  const [selectedBucketId, setSelectedBucketId] = useState<string>(DEFAULT_BANK_ACCOUNT_ID);
  const [amount, setAmount] = useState('');
  const [spendCategoryId, setSpendCategoryId] = useState<string>(DEFAULT_CATEGORY_ID);
  const [spendNote, setSpendNote] = useState('');
  const [spendDateTime, setSpendDateTime] = useState(() => dateToInputValue());
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Inter-bucket transfer state (UPI <-> Cash)
  const [isTransferOpen, setIsTransferOpen] = useState(false);
  const [sourceAccountId, setSourceAccountId] = useState<string>(DEFAULT_BANK_ACCOUNT_ID);
  const [targetAccountId, setTargetAccountId] = useState<string>(DEFAULT_CASH_ACCOUNT_ID);
  const [transferAmount, setTransferAmount] = useState('');

  useEffect(() => {
    if (accounts.length >= 2) {
      setSourceAccountId((prev) =>
        accounts.some((a) => a.id === prev) ? prev : accounts[0].id
      );
      setTargetAccountId((prev) =>
        accounts.some((a) => a.id === prev) ? prev : accounts[accounts.length - 1].id
      );
    }
  }, [accounts]);

  const { totalSavingsBalance, bankBalance, cashBalance, bankPercent, cashPercent, positiveMix } =
    useMemo(() => {
      const total = getTotalSavingsBalance(accounts);
      const bankSum = sumRupees(
        accounts.filter((a) => a.type === 'bank').map((a) => Number(a.balance) || 0)
      );
      const cashSum = sumRupees(
        accounts.filter((a) => a.type === 'cash').map((a) => Number(a.balance) || 0)
      );
      const posBank = Math.max(0, bankSum);
      const posCash = Math.max(0, cashSum);
      const mixTotal = posBank + posCash;
      const bPct = mixTotal > 0 ? Math.round((posBank / mixTotal) * 100) : 0;
      const cPct = mixTotal > 0 ? 100 - bPct : 0;
      return {
        totalSavingsBalance: total,
        bankBalance: bankSum,
        cashBalance: cashSum,
        bankPercent: bPct,
        cashPercent: cPct,
        positiveMix: mixTotal,
      };
    }, [accounts]);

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

  const openModal = (mode: Exclude<ReserveModalMode, null>, bucketId?: string) => {
    haptic.light();
    const defaultBucket =
      bucketId ||
      (mode === 'deposit'
        ? DEFAULT_BANK_ACCOUNT_ID
        : accounts.find((a) => (Number(a.balance) || 0) > 0)?.id || DEFAULT_BANK_ACCOUNT_ID);
    setSelectedBucketId(defaultBucket);
    setAmount('');
    setSpendCategoryId(DEFAULT_CATEGORY_ID);
    setSpendNote('');
    setSpendDateTime(dateToInputValue());
    setModalMode(mode);
  };

  const selectedBucket = accounts.find((a) => a.id === selectedBucketId) || accounts[0];
  const selectedBucketLabel = formatBucketLabel(selectedBucket?.id, selectedBucket?.name);

  const handleSubmitModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!householdId || !modalMode || !selectedBucket) return;

    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount < MIN_EXPENSE_AMOUNT || numAmount > MAX_EXPENSE_AMOUNT) {
      addToast({
        type: 'error',
        message: `Enter a valid amount between ${CURRENCY_SYMBOL}${MIN_EXPENSE_AMOUNT} and ${CURRENCY_SYMBOL}10,00,000`,
      });
      return;
    }

    const persistAccountChange = async (
      hid: string,
      accountId: string,
      amountChange: number
    ): Promise<boolean> => {
      if (!isNetworkOnline()) {
        await enqueueOutboxMutation(hid, 'account_balance', { accountId, amountChange }, false);
        return true;
      }
      try {
        await withTimeout(updateAccountBalance(hid, accountId, amountChange), 6_000, 'Account update timed out');
        return false;
      } catch (err) {
        if (!isNetworkOnline() || isTransientNetworkError(err)) {
          await enqueueOutboxMutation(hid, 'account_balance', { accountId, amountChange }, false);
          return true;
        }
        throw err;
      }
    };

    if (modalMode === 'deposit') {
      setIsSubmitting(true);
      try {
        updateAccountInStore(selectedBucket.id, numAmount);
        let queuedOffline = false;
        if (householdId !== GUEST_HOUSEHOLD_ID) {
          queuedOffline = await persistAccountChange(householdId, selectedBucket.id, numAmount);
        }
        haptic.success();
        addToast({
          type: 'success',
          message: queuedOffline
            ? `Added ${formatCurrency(numAmount)} locally (will sync when online)`
            : `Added ${formatCurrency(numAmount)} to ${selectedBucketLabel} Savings`,
        });
        setModalMode(null);
      } catch (error: unknown) {
        logger.error('Savings deposit failed', error);
        updateAccountInStore(selectedBucket.id, -numAmount);
        addToast({ type: 'error', message: 'Failed to add to Savings' });
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if ((Number(selectedBucket.balance) || 0) < numAmount) {
      addToast({
        type: 'error',
        message: `Insufficient ${selectedBucketLabel} Savings (${formatCurrency(selectedBucket.balance)} available)`,
      });
      return;
    }

    setIsSubmitting(true);
    try {
      if (modalMode === 'withdrawal') {
        updateAccountInStore(selectedBucket.id, -numAmount);
        let queuedOffline = false;
        if (householdId !== GUEST_HOUSEHOLD_ID) {
          queuedOffline = await persistAccountChange(householdId, selectedBucket.id, -numAmount);
        }
        haptic.success();
        addToast({
          type: 'success',
          message: queuedOffline
            ? `Withdrew ${formatCurrency(numAmount)} locally (will sync when online)`
            : `Withdrew ${formatCurrency(numAmount)} from ${selectedBucketLabel} Savings`,
        });
        setModalMode(null);
        return;
      }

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
          accountId: selectedBucket.id,
          type: 'expense',
          affectAccountBalance: true,
          fromSavings: true,
        },
      });

      updateAccountInStore(selectedBucket.id, -numAmount);
      haptic.success();
      addToast({
        type: 'success',
        message: `Spent ${formatCurrency(numAmount)} from ${selectedBucketLabel} Savings (logged in Activity)`,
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

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!householdId) return;

    const source = accounts.find((a) => a.id === sourceAccountId);
    const target = accounts.find((a) => a.id === targetAccountId);
    if (!source || !target) {
      addToast({ type: 'error', message: 'Select both source and destination buckets.' });
      return;
    }
    if (source.id === target.id) {
      addToast({ type: 'error', message: 'Source and destination buckets must differ.' });
      return;
    }

    const numAmount = Number(transferAmount);
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      addToast({ type: 'error', message: 'Please enter a valid transfer amount' });
      return;
    }

    if (source.balance < numAmount) {
      addToast({
        type: 'error',
        message: `Insufficient balance in ${formatBucketLabel(source.id, source.name)}`,
      });
      return;
    }

    setIsSubmitting(true);
    try {
      updateAccountInStore(source.id, -numAmount);
      updateAccountInStore(target.id, numAmount);

      let queuedOffline = false;
      if (householdId !== GUEST_HOUSEHOLD_ID) {
        if (!isNetworkOnline()) {
          await enqueueOutboxMutation(
            householdId,
            'account_transfer',
            { sourceAccountId: source.id, targetAccountId: target.id, amount: numAmount },
            false
          );
          queuedOffline = true;
        } else {
          try {
            await withTimeout(
              transferAccountBalances(householdId, source.id, target.id, numAmount),
              6_000,
              'Transfer timed out'
            );
          } catch (err) {
            if (!isNetworkOnline() || isTransientNetworkError(err)) {
              await enqueueOutboxMutation(
                householdId,
                'account_transfer',
                { sourceAccountId: source.id, targetAccountId: target.id, amount: numAmount },
                false
              );
              queuedOffline = true;
            } else {
              throw err;
            }
          }
        }
      }

      haptic.success();
      addToast({
        type: 'success',
        message: queuedOffline
          ? `Moved ${formatCurrency(numAmount, numAmount % 1 !== 0)} locally (will sync when online)`
          : `Moved ${formatCurrency(numAmount, numAmount % 1 !== 0)} from ${formatBucketLabel(source.id, source.name)} to ${formatBucketLabel(target.id, target.name)}`,
      });
      setIsTransferOpen(false);
      setTransferAmount('');
    } catch (error: unknown) {
      logger.error('Savings transfer failed', error);
      updateAccountInStore(source.id, numAmount);
      updateAccountInStore(target.id, -numAmount);
      addToast({ type: 'error', message: 'Transfer failed' });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isHydrated) {
    return (
      <div className="p-4 md:p-8 space-y-6 max-w-5xl mx-auto pb-36">
        <Skeleton className="h-8 w-48 rounded-xl" />
        <Skeleton className="h-44 w-full rounded-2xl" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Skeleton className="h-40 w-full rounded-2xl" />
          <Skeleton className="h-40 w-full rounded-2xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="py-1 md:p-8 space-y-4 md:space-y-6 animate-fade-in pb-4 md:pb-36 max-w-5xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 md:gap-4">
        <div>
          <h1 className="text-xl md:text-3xl font-bold text-theme-primary tracking-tight font-display">
            Savings
          </h1>
          <p className="hidden md:block text-sm text-theme-secondary mt-1">
            Track your saved UPI and Cash reserves separately from daily Monthly Budget expenses.
          </p>
        </div>
        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          {accounts.length >= 2 && (
            <button
              type="button"
              onClick={() => {
                haptic.light();
                setIsTransferOpen(true);
              }}
              className="text-xs font-semibold text-theme-primary bg-theme-surface border border-theme-border/60 hover:bg-theme-elevated active:scale-95 px-3.5 py-2.5 rounded-2xl transition-all inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <ArrowLeftRight className="w-3.5 h-3.5 text-theme-accent" />
              <span>Transfer</span>
            </button>
          )}
          <Link
            href="/transactions?quick=savings"
            className="text-xs font-semibold text-theme-accent bg-theme-accent/10 hover:bg-theme-accent/20 px-3.5 py-2.5 rounded-2xl transition-all inline-flex items-center gap-1.5"
          >
            <span>Savings Activity</span>
            <ArrowRight className="w-3.5 h-3.5 stroke-[2]" />
          </Link>
        </div>
      </div>

      {/* Primary Total Savings Card */}
      <Card className="p-4 md:p-6 bg-theme-surface border border-theme-border/60 rounded-2xl shadow-sm space-y-4">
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

        {/* UPI vs Cash Savings Mix */}
        <div className="pt-2 border-t border-theme-border/40 space-y-2">
          <div className="flex justify-between items-center text-xs font-medium">
            <span className="flex items-center gap-1.5 text-theme-accent">
              <Landmark className="w-3.5 h-3.5" />
              UPI Savings: {bankPercent}% ({formatCurrency(bankBalance, bankBalance % 1 !== 0)})
            </span>
            <span className="flex items-center gap-1.5 text-theme-positive">
              <Banknote className="w-3.5 h-3.5" />
              Cash Savings: {cashPercent}% ({formatCurrency(cashBalance, cashBalance % 1 !== 0)})
            </span>
          </div>
          {positiveMix > 0 && (
            <div className="h-2 w-full bg-theme-border/30 rounded-full overflow-hidden flex">
              <div
                style={{ width: `${bankPercent}%` }}
                className="bg-theme-accent h-full transition-all duration-500"
              />
              <div
                style={{ width: `${cashPercent}%` }}
                className="bg-theme-positive h-full transition-all duration-500"
              />
            </div>
          )}
        </div>

        <p className="text-xs text-theme-secondary leading-relaxed">
          Paying by <strong>Cash</strong> or <strong>UPI</strong> on daily Monthly Budget expenses never touches these balances. Pick <strong>UPI</strong> or <strong>Cash</strong> below to add, withdraw, or spend from your savings.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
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

      {/* Individual Savings Buckets (UPI Savings / Cash Savings / General Vault) */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {accounts.map((acc) => {
          const isCash = acc.type === 'cash' || acc.id.includes('cash');
          const isBank = acc.type === 'bank' || acc.id === DEFAULT_BANK_ACCOUNT_ID;
          const displayName = isBank
            ? 'UPI Savings'
            : isCash
              ? 'Cash Savings'
              : formatBucketLabel(acc.id, acc.name);

          return (
            <Card
              key={acc.id}
              data-testid={`savings-bucket-${acc.id}`}
              className="p-4 md:p-5 bg-theme-surface border border-theme-border/60 rounded-2xl shadow-sm flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex justify-between items-start gap-3 mb-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        isCash
                          ? 'bg-theme-positive/10 text-theme-positive'
                          : 'bg-theme-accent/10 text-theme-accent'
                      }`}
                    >
                      {isCash ? (
                        <Banknote className="w-5 h-5 stroke-[2]" />
                      ) : isBank ? (
                        <Landmark className="w-5 h-5 stroke-[2]" />
                      ) : (
                        <PiggyBank className="w-5 h-5 stroke-[2]" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-semibold text-theme-primary text-base truncate">
                        {displayName}
                      </h3>
                      <p className="text-xs text-theme-secondary mt-0.5 truncate">
                        {isCash
                          ? 'Saved cash reserve'
                          : isBank
                            ? 'Saved UPI / Bank reserve'
                            : 'Protected savings vault'}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 text-[11px] font-medium px-2 py-0.5 rounded-md border ${
                      isCash
                        ? 'bg-theme-positive/10 text-theme-positive border-theme-positive/25'
                        : 'bg-theme-accent/10 text-theme-accent border-theme-accent/25'
                    }`}
                  >
                    {isCash ? 'Cash' : isBank ? 'UPI' : 'Reserve'}
                  </span>
                </div>

                <div>
                  <span className="text-[11px] text-theme-tertiary uppercase tracking-wider block">
                    Saved Balance
                  </span>
                  <p className="font-bold text-theme-primary text-2xl sm:text-3xl font-mono tabular-nums tracking-tight mt-0.5">
                    {formatCurrency(acc.balance, acc.balance % 1 !== 0)}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-1.5 pt-3 border-t border-theme-border/40">
                <button
                  type="button"
                  data-testid={`bucket-add-${acc.id}`}
                  onClick={() => openModal('deposit', acc.id)}
                  className="min-h-[40px] py-2 px-2 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-semibold text-xs flex items-center justify-center gap-1 hover:bg-emerald-500/20 active:scale-[0.98] transition-all cursor-pointer"
                >
                  <ArrowUpCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>Add</span>
                </button>
                <button
                  type="button"
                  data-testid={`bucket-spend-${acc.id}`}
                  onClick={() => openModal('spend', acc.id)}
                  className="min-h-[40px] py-2 px-2 rounded-xl bg-theme-accent/15 text-theme-accent font-semibold text-xs flex items-center justify-center gap-1 hover:bg-theme-accent/25 active:scale-[0.98] transition-all cursor-pointer"
                >
                  <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                  <span>Spend</span>
                </button>
                <button
                  type="button"
                  data-testid={`bucket-withdraw-${acc.id}`}
                  onClick={() => openModal('withdrawal', acc.id)}
                  className="min-h-[40px] py-2 px-2 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 font-semibold text-xs flex items-center justify-center gap-1 hover:bg-rose-500/20 active:scale-[0.98] transition-all cursor-pointer"
                >
                  <ArrowDownCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>Withdraw</span>
                </button>
              </div>
            </Card>
          );
        })}
      </div>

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
            No spends from Savings logged yet. Tap <strong>Spend</strong> on UPI or Cash above whenever you spend from your savings.
          </div>
        ) : (
          <div className="divide-y divide-theme-border/35 mt-1">
            {recentSavingsSpends.map((item) => {
              const cat = categoriesMap.get(item.categoryId) || {
                name: 'Savings Spend',
                icon: 'PiggyBank',
                color: '#10b981',
              };
              const bucketTag = formatBucketLabel(item.accountId);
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
                        {cat.name} • {bucketTag} • {formatExpenseDate(item.date)}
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

      {/* Savings Action Modal: Add / Spend / Withdraw with UPI or Cash Selector */}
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
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-theme-secondary block mb-2">
              {modalMode === 'deposit' ? 'Add To' : 'Use Savings From'}
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {accounts.map((acc) => {
                const isSelected = acc.id === selectedBucket?.id;
                const label = formatBucketLabel(acc.id, acc.name);
                return (
                  <button
                    key={acc.id}
                    type="button"
                    data-testid={`savings-modal-bucket-${acc.id}`}
                    onClick={() => {
                      haptic.light();
                      setSelectedBucketId(acc.id);
                    }}
                    className={`px-3 py-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-theme-accent/15 border-theme-accent text-theme-primary shadow-sm'
                        : 'bg-theme-base border-theme-border/60 text-theme-secondary hover:text-theme-primary'
                    }`}
                  >
                    <span className="text-xs font-semibold block">{label}</span>
                    <span className="text-[11px] font-mono tabular-nums opacity-85 block mt-0.5">
                      {formatCurrency(acc.balance, acc.balance % 1 !== 0)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {modalMode === 'spend' && (
            <div className="px-3.5 py-2.5 rounded-xl bg-theme-accent/10 border border-theme-accent/30 text-xs text-theme-secondary">
              Logs in <strong className="text-theme-primary">Activity</strong> as{' '}
              <strong className="text-theme-primary">From Savings</strong> and deducts from{' '}
              <strong className="text-theme-primary">{selectedBucketLabel}</strong>. Monthly Budget stays untouched.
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
              ? `Confirm Spend (${selectedBucketLabel})`
              : modalMode === 'deposit'
                ? `Add to ${selectedBucketLabel} Savings`
                : `Withdraw from ${selectedBucketLabel} Savings`}
          </Button>
        </form>
      </BottomSheet>

      {/* Transfer Between Savings Buckets Modal */}
      <BottomSheet
        isOpen={isTransferOpen}
        onClose={() => setIsTransferOpen(false)}
        title="Transfer Between Savings Buckets"
      >
        <form onSubmit={handleTransfer} className="flex flex-col gap-5 pb-8 px-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="transfer-source" className="text-xs font-medium text-theme-secondary mb-1.5 block uppercase tracking-wider">
                From
              </label>
              <select
                id="transfer-source"
                value={sourceAccountId}
                onChange={(e) => setSourceAccountId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-theme-elevated border border-theme-border text-sm text-theme-primary focus:outline-none focus:border-theme-accent"
              >
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {formatBucketLabel(acc.id, acc.name)} ({formatCurrency(acc.balance)})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="transfer-target" className="text-xs font-medium text-theme-secondary mb-1.5 block uppercase tracking-wider">
                To
              </label>
              <select
                id="transfer-target"
                value={targetAccountId}
                onChange={(e) => setTargetAccountId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-theme-elevated border border-theme-border text-sm text-theme-primary focus:outline-none focus:border-theme-accent"
              >
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {formatBucketLabel(acc.id, acc.name)} ({formatCurrency(acc.balance)})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="transfer-amount" className="text-sm font-medium text-theme-secondary mb-1.5 block">
              Transfer Amount
            </label>
            <div className="relative flex items-center">
              <span className="absolute left-4 text-theme-secondary font-bold text-xl pointer-events-none select-none">
                {CURRENCY_SYMBOL}
              </span>
              <input
                id="transfer-amount"
                type="number"
                inputMode="decimal"
                step="0.01"
                value={transferAmount}
                onChange={(e) => setTransferAmount(e.target.value)}
                placeholder="0.00"
                autoFocus
                className="w-full pl-10 pr-4 py-4 text-3xl font-mono tabular-nums font-semibold rounded-2xl border-2 bg-theme-elevated text-theme-primary placeholder:text-theme-tertiary border-transparent focus:border-theme-accent focus:outline-none focus:ring-2 focus:ring-theme-accent transition-all duration-150"
              />
            </div>
          </div>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            className="w-full min-h-[48px]"
            isLoading={isSubmitting}
          >
            Execute Transfer
          </Button>
        </form>
      </BottomSheet>
    </div>
  );
}
