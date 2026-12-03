'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useStore } from '@/store';
import { Card } from '@/components/ui/Card';
import {
  PiggyBank as Wallet,
  Bank as Landmark,
  ArrowCircleUp as ArrowUpCircle,
  ArrowCircleDown as ArrowDownCircle,
  ArrowRight,
  ArrowsLeftRight as ArrowLeftRight,
} from '@phosphor-icons/react/dist/ssr';
import { Button } from '@/components/ui/Button';
import { useHydrated } from '@/hooks/useHydrated';
import { CURRENCY_SYMBOL } from '@/config/constants';
import { formatCurrency } from '@/lib/utils';
import { sumRupees } from '@/lib/money';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { transferAccountBalances, updateAccountBalance } from '@/lib/accounts';
import { Skeleton } from '@/components/ui/Skeleton';
import { useHaptic } from '@/hooks/useHaptic';
import { logger } from '@/lib/telemetry/logger';

export default function AccountsPage() {
  const isHydrated = useHydrated();
  const accounts = useStore((s) => s.accounts);
  const householdId = useStore((s) => s.householdId);
  const updateAccountInStore = useStore((s) => s.updateAccountInStore);
  const addToast = useStore((s) => s.addToast);
  const haptic = useHaptic();
  
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);
  const [transactionType, setTransactionType] = useState<'deposit' | 'withdrawal'>('deposit');
  const [amount, setAmount] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Inter-account transfer state supporting any 2+ accounts
  const [isTransferOpen, setIsTransferOpen] = useState(false);
  const [sourceAccountId, setSourceAccountId] = useState<string>('');
  const [targetAccountId, setTargetAccountId] = useState<string>('');
  const [transferAmount, setTransferAmount] = useState('');

  useEffect(() => {
    if (accounts.length >= 2) {
      setSourceAccountId((prev) => prev || accounts[0].id);
      setTargetAccountId((prev) => prev || accounts[accounts.length - 1].id);
    }
  }, [accounts]);

  const { bankBalance, cashBalance, totalBalance, positiveSum, bankPercent, cashPercent } = useMemo(() => {
    const bankSum = sumRupees(
      accounts.filter((a) => a.type !== 'cash').map((a) => Number(a.balance) || 0)
    );
    const cashSum = sumRupees(
      accounts.filter((a) => a.type === 'cash').map((a) => Number(a.balance) || 0)
    );
    const total = sumRupees(accounts.map((a) => Number(a.balance) || 0));
    const posBank = Math.max(0, bankSum);
    const posCash = Math.max(0, cashSum);
    const posSum = posBank + posCash;
    const bPct = posSum > 0 ? Math.round((posBank / posSum) * 100) : 0;
    const cPct = posSum > 0 ? 100 - bPct : 0;
    return {
      bankBalance: bankSum,
      cashBalance: cashSum,
      totalBalance: total,
      positiveSum: posSum,
      bankPercent: bPct,
      cashPercent: cPct,
    };
  }, [accounts]);

  const handleTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!householdId || !selectedAccountId) return;

    const targetAcc = accounts.find((a) => a.id === selectedAccountId);
    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      addToast({ type: 'error', message: 'Please enter a valid amount' });
      return;
    }

    if (transactionType === 'withdrawal' && targetAcc && targetAcc.balance < numAmount) {
      addToast({ type: 'error', message: `Insufficient balance in ${targetAcc.name}` });
      return;
    }

    const amountChange = transactionType === 'deposit' ? numAmount : -numAmount;

    setIsSubmitting(true);
    try {
      updateAccountInStore(selectedAccountId, amountChange);
      if (householdId !== 'guest_demo_household') {
        await updateAccountBalance(householdId, selectedAccountId, amountChange);
      }

      haptic.success();
      addToast({ type: 'success', message: 'Account balance updated' });
      setSelectedAccountId(null);
      setAmount('');
    } catch (error: unknown) {
      logger.error('Account balance update failed', error);
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      addToast({ type: 'error', message: `Failed to update balance: ${errorMessage}` });
      updateAccountInStore(selectedAccountId, -amountChange);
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
      addToast({ type: 'error', message: 'Select both source and destination accounts.' });
      return;
    }
    if (source.id === target.id) {
      addToast({ type: 'error', message: 'Source and destination accounts must differ.' });
      return;
    }

    const numAmount = Number(transferAmount);
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      addToast({ type: 'error', message: 'Please enter a valid transfer amount' });
      return;
    }

    if (source.balance < numAmount) {
      addToast({ type: 'error', message: `Insufficient balance in ${source.name}` });
      return;
    }

    setIsSubmitting(true);
    try {
      updateAccountInStore(source.id, -numAmount);
      updateAccountInStore(target.id, numAmount);

      if (householdId !== 'guest_demo_household') {
        await transferAccountBalances(householdId, source.id, target.id, numAmount);
      }

      haptic.success();
      addToast({
        type: 'success',
        message: `Transferred ${formatCurrency(numAmount, numAmount % 1 !== 0)} from ${source.name} to ${target.name}`,
      });
      setIsTransferOpen(false);
      setTransferAmount('');
    } catch (error: unknown) {
      logger.error('Transfer failed', error);
      updateAccountInStore(source.id, numAmount);
      updateAccountInStore(target.id, -numAmount);
      addToast({ type: 'error', message: 'Transfer failed' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const openTransactionModal = (accountId: string, type: 'deposit' | 'withdrawal') => {
    haptic.light();
    setSelectedAccountId(accountId);
    setTransactionType(type);
    setAmount('');
  };

  if (!isHydrated) {
    return (
      <div className="p-4 md:p-8 space-y-6 max-w-5xl mx-auto pb-36">
        <Skeleton className="h-8 w-48 rounded-xl" />
        <Skeleton className="h-32 w-full rounded-2xl" />
        <div className="space-y-4">
          <Skeleton className="h-28 w-full rounded-2xl" />
          <Skeleton className="h-28 w-full rounded-2xl" />
        </div>
      </div>
    );
  }

  const selectedAccountName = accounts.find(a => a.id === selectedAccountId)?.name || 'Account';

  return (
    <div className="py-1 md:p-8 space-y-4 md:space-y-6 animate-fade-in pb-4 md:pb-36 max-w-5xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 md:gap-4">
        <div>
          <h1 className="text-xl md:text-3xl font-bold text-theme-primary tracking-tight font-display">
            Savings &amp; Accounts
          </h1>
          <p className="hidden md:block text-sm text-theme-secondary mt-1">
            Persistent Savings Reserves (separate from daily Monthly Budget spending unless linked in an expense)
          </p>
        </div>
        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => {
              haptic.light();
              setIsTransferOpen(true);
            }}
            className="text-xs font-semibold text-theme-primary bg-theme-surface border border-theme-border/60 hover:bg-theme-elevated active:scale-95 px-3.5 py-2.5 rounded-2xl transition-all inline-flex items-center gap-1.5 shadow-sm"
          >
            <ArrowLeftRight className="w-3.5 h-3.5 text-theme-accent" />
            <span>Transfer Funds</span>
          </button>
          <Link 
            href="/analytics" 
            className="text-xs font-semibold text-theme-accent bg-theme-accent/10 hover:bg-theme-accent/20 px-3.5 py-2.5 rounded-2xl transition-all inline-flex items-center gap-1.5"
          >
            <span>Analytics</span>
            <ArrowRight className="w-3.5 h-3.5 stroke-[2]" />
          </Link>
        </div>
      </div>

      {/* Net Reserve Card */}
      <Card className="p-3.5 md:p-6 bg-theme-surface border border-theme-border/60 rounded-2xl shadow-sm">
        <div className="flex justify-between items-start mb-1.5 md:mb-2">
          <h3 className="text-xs font-medium text-theme-secondary">Total Net Liquid Balance</h3>
          <span className="text-xs px-2 py-0.5 md:px-2.5 rounded-md bg-theme-positive/10 text-theme-positive font-medium border border-theme-positive/25">
            Lifetime Accumulated
          </span>
        </div>
        <p className="text-2xl md:text-4xl font-semibold tracking-tight text-theme-primary font-mono tabular-nums">
          {formatCurrency(totalBalance, totalBalance % 1 !== 0)}
        </p>
        <p className="hidden md:block text-xs text-theme-tertiary mt-2">Combined liquidity across your digital UPI and physical Cash accounts</p>

        {/* Liquidity Ratio Segmented Bar */}
        <div className="mt-3.5 pt-3.5 md:mt-6 md:pt-5 border-t border-theme-border/40">
          <div className="flex justify-between items-center text-xs font-medium mb-2.5">
            <span className="flex items-center gap-1.5 text-theme-accent">
              <Landmark className="w-3.5 h-3.5" />
              UPI / Bank: {bankPercent}% ({formatCurrency(bankBalance)})
            </span>
            <span className="flex items-center gap-1.5 text-theme-positive">
              <Wallet className="w-3.5 h-3.5" />
              Cash: {cashPercent}% ({formatCurrency(cashBalance)})
            </span>
          </div>
          {positiveSum === 0 ? (
            <div className="h-2.5 w-full bg-theme-border/30 rounded-full overflow-hidden flex items-center justify-center">
              <span className="sr-only">No positive funds allocated yet</span>
            </div>
          ) : (
            <div className="h-2.5 w-full bg-theme-border/30 rounded-full overflow-hidden flex">
              <div 
                style={{ width: `${bankPercent}%` }} 
                className="bg-theme-accent h-full transition-all duration-500" 
                title={`Bank ${bankPercent}%`}
              />
              <div 
                style={{ width: `${cashPercent}%` }} 
                className="bg-theme-positive h-full transition-all duration-500" 
                title={`Cash ${cashPercent}%`}
              />
            </div>
          )}
        </div>
      </Card>

      {/* Individual Accounts */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {accounts.map((acc) => {
          const isCash = acc.type === 'cash' || acc.id.includes('cash');
          const displayName = acc.name === 'Bank Account' ? 'UPI Account' : acc.name;
          return (
            <Card key={acc.id} className="p-3.5 md:p-6 bg-theme-surface border border-theme-border/60 rounded-2xl shadow-sm flex flex-col justify-between">
              <div>
                <div className="flex justify-between items-start gap-3 mb-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                        isCash ? 'bg-theme-positive/10 text-theme-positive' : 'bg-theme-accent/10 text-theme-accent'
                      }`}
                    >
                      {isCash ? <Wallet className="w-5 h-5 stroke-[2]" /> : <Landmark className="w-5 h-5 stroke-[2]" />}
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-semibold text-theme-primary text-base truncate">
                        {displayName}
                      </h3>
                      <p className="text-xs text-theme-secondary mt-0.5 truncate">
                        {isCash ? 'Physical pocket cash & change' : 'Digital Bank & UPI Transfers'}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 text-xs font-medium px-2.5 py-0.5 rounded-md border ${
                      isCash
                        ? 'bg-theme-positive/10 text-theme-positive border-theme-positive/25'
                        : 'bg-theme-accent/10 text-theme-accent border-theme-accent/25'
                    }`}
                  >
                    {isCash ? 'Liquid' : 'Digital'}
                  </span>
                </div>

                <div className="my-4">
                  <span className="text-xs text-theme-tertiary uppercase tracking-wider block">
                    {isCash ? 'Available Cash' : 'Available Balance'}
                  </span>
                  <p className="font-bold text-theme-primary text-2xl sm:text-3xl font-mono tabular-nums tracking-tight">
                    {formatCurrency(acc.balance, acc.balance % 1 !== 0)}
                  </p>
                </div>
              </div>

              <div className="flex gap-2 pt-4 border-t border-theme-border/40">
                <button
                  type="button"
                  onClick={() => openTransactionModal(acc.id, 'deposit')}
                  className="flex-1 min-h-[44px] py-2.5 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-semibold text-sm flex items-center justify-center gap-1.5 hover:bg-emerald-500/20 active:scale-[0.98] transition-all cursor-pointer"
                >
                  <ArrowUpCircle className="w-4 h-4" /> {isCash ? 'Add Cash' : 'Deposit'}
                </button>
                <button
                  type="button"
                  onClick={() => openTransactionModal(acc.id, 'withdrawal')}
                  className="flex-1 min-h-[44px] py-2.5 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 font-semibold text-sm flex items-center justify-center gap-1.5 hover:bg-rose-500/20 active:scale-[0.98] transition-all cursor-pointer"
                >
                  <ArrowDownCircle className="w-4 h-4" /> {isCash ? 'Remove' : 'Withdraw'}
                </button>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Deposit/Withdrawal Modal */}
      <BottomSheet
        isOpen={!!selectedAccountId}
        onClose={() => setSelectedAccountId(null)}
        title={`${transactionType === 'deposit' ? 'Add to' : 'Withdraw from'} ${selectedAccountName}`}
      >
        <form onSubmit={handleTransaction} className="flex flex-col gap-6 pb-8 px-4">
          <div>
            <label htmlFor="account-tx-amount" className="text-sm font-medium text-theme-secondary mb-1.5 block">
              Amount
            </label>
            <div className="relative flex items-center">
              <span className="absolute left-4 text-theme-secondary font-bold text-xl pointer-events-none select-none">
                {CURRENCY_SYMBOL}
              </span>
              <input
                id="account-tx-amount"
                type="number"
                inputMode="decimal"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                autoFocus
                className="w-full pl-10 pr-4 py-4 text-3xl font-mono tabular-nums font-semibold rounded-2xl border-2
                bg-theme-elevated text-theme-primary
                placeholder:text-theme-tertiary
                border-transparent focus:border-theme-accent focus:outline-none focus:ring-2 focus:ring-theme-accent
                transition-all duration-150"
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
            Confirm {transactionType === 'deposit' ? 'Deposit' : 'Withdrawal'}
          </Button>
        </form>
      </BottomSheet>

      {/* Transfer Between Accounts Modal */}
      <BottomSheet
        isOpen={isTransferOpen}
        onClose={() => setIsTransferOpen(false)}
        title="Transfer Funds Between Accounts"
      >
        <form onSubmit={handleTransfer} className="flex flex-col gap-5 pb-8 px-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="transfer-source" className="text-xs font-medium text-theme-secondary mb-1.5 block uppercase tracking-wider">
                From Account
              </label>
              <select
                id="transfer-source"
                value={sourceAccountId}
                onChange={(e) => setSourceAccountId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-theme-elevated border border-theme-border text-sm text-theme-primary focus:outline-none focus:border-theme-accent"
              >
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name} ({formatCurrency(acc.balance)})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="transfer-target" className="text-xs font-medium text-theme-secondary mb-1.5 block uppercase tracking-wider">
                To Account
              </label>
              <select
                id="transfer-target"
                value={targetAccountId}
                onChange={(e) => setTargetAccountId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-theme-elevated border border-theme-border text-sm text-theme-primary focus:outline-none focus:border-theme-accent"
              >
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name} ({formatCurrency(acc.balance)})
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
                className="w-full pl-10 pr-4 py-4 text-3xl font-mono tabular-nums font-semibold rounded-2xl border-2
                bg-theme-elevated text-theme-primary
                placeholder:text-theme-tertiary
                border-transparent focus:border-theme-accent focus:outline-none focus:ring-2 focus:ring-theme-accent
                transition-all duration-150"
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
