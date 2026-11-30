'use client';

import React, { useState, useMemo, useCallback } from 'react';
import { useStore } from '@/store';
import { Plus, ChevronDown, RefreshCw, ShieldCheck, Zap } from 'lucide-react';
import { useHydrated } from '@/hooks/useHydrated';
import { CURRENCY_SYMBOL, MAX_BUDGET_AMOUNT } from '@/config/constants';
import { Skeleton } from '@/components/ui/Skeleton';

import { BottomSheet } from '@/components/ui/BottomSheet';
import { CategoryPicker } from '@/components/shared/CategoryPicker';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { DropdownMenu } from '@/components/ui/DropdownMenu';
import { AnimatedDatePicker } from '@/components/ui/AnimatedDatePicker';
import { SubscriptionListItem } from '@/components/features/scheduled/SubscriptionListItem';
import { dateToInputValue } from '@/lib/utils/date';
import {
  addScheduledTransaction,
  computeNextDueDate,
  deleteScheduledTransaction,
  updateScheduledTransaction,
} from '@/lib/scheduled';
import { parseExpenseDate } from '@/lib/expenses';
import { useAddExpenseMutation } from '@/hooks/mutations/useExpenseMutations';
import { formatCurrency } from '@/lib/utils';
import { logger } from '@/lib/telemetry/logger';
import { Timestamp } from 'firebase/firestore';
import type { ScheduledTransactionDocument } from '@/types/firestore';

export default function ScheduledPage() {
  const isHydrated = useHydrated();
  const scheduledTransactions = useStore((s) => s.scheduledTransactions);
  const categories = useStore((s) => s.categories);
  const user = useStore(s => s.user);
  const householdId = useStore(s => s.householdId);
  const accounts = useStore(s => s.accounts);
  const addScheduledOptimistic = useStore(s => s.addScheduledOptimistic);
  const removeScheduledOptimistic = useStore(s => s.removeScheduledOptimistic);
  const updateScheduledOptimistic = useStore(s => s.updateScheduledOptimistic);
  const adjustTotalSpentOptimistic = useStore(s => s.adjustTotalSpentOptimistic);
  const addToast = useStore(s => s.addToast);
  const addExpenseMutation = useAddExpenseMutation();
  
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'all' | 'bills' | 'subscriptions'>('all');
  
  // Form State
  const [note, setNote] = useState('');
  const [amount, setAmount] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [frequency, setFrequency] = useState<'one-time' | 'daily' | 'weekly' | 'monthly' | 'yearly'>('monthly');
  const [startDate, setStartDate] = useState(dateToInputValue());
  const [amountError, setAmountError] = useState<string | undefined>(undefined);

  const handleCloseAdd = useCallback(() => {
    setIsAddOpen(false);
    setAmountError(undefined);
  }, []);

  const handleAmountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    if (raw === '' || /^\d*\.?\d{0,2}$/.test(raw)) {
      setAmount(raw);
      if (amountError) setAmountError(undefined);
    }
  };

  const activeScheduled = scheduledTransactions.filter(t => t.isActive);

  const filteredScheduled = useMemo(() => {
    if (activeTab === 'bills') {
      return activeScheduled.filter(s => s.frequency === 'one-time');
    }
    if (activeTab === 'subscriptions') {
      return activeScheduled.filter(s => s.frequency !== 'one-time');
    }
    return activeScheduled;
  }, [activeScheduled, activeTab]);

  const totalMonthlyCommitment = useMemo(() => {
    return activeScheduled.reduce((sum, s) => {
      let multiplier = 1;
      if (s.frequency === 'daily') multiplier = 30;
      else if (s.frequency === 'weekly') multiplier = 4.33;
      else if (s.frequency === 'yearly') multiplier = 1 / 12;
      return sum + s.amount * multiplier;
    }, 0);
  }, [activeScheduled]);

  const liquidReserve = useMemo(() => {
    return accounts.reduce((acc, a) => acc + (a.balance || 0), 0);
  }, [accounts]);

  const dueInNext7Days = useMemo(() => {
    const now = Date.now();
    const sevenDaysLater = now + 7 * 24 * 60 * 60 * 1000;
    return activeScheduled
      .filter(s => {
        const due = s.nextDueDate.toDate().getTime();
        return due >= now - 24 * 60 * 60 * 1000 && due <= sevenDaysLater;
      })
      .reduce((sum, s) => sum + s.amount, 0);
  }, [activeScheduled]);

  const coverageRatio = dueInNext7Days > 0 ? (liquidReserve / dueInNext7Days).toFixed(1) : 'Fully Covered';

  if (!isHydrated) {
    return (
      <div className="min-h-screen pb-36 pt-24 max-w-4xl mx-auto px-4 md:px-8 space-y-4">
        <Skeleton className="h-8 w-48 rounded-xl" />
        <Skeleton className="h-28 w-full rounded-2xl" />
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-20 w-full rounded-2xl" />
          ))}
        </div>
      </div>
    );
  }

  const handleAdd = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const parsedAmount = parseFloat(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setAmountError('Enter an amount greater than 0');
      return;
    }
    if (parsedAmount > MAX_BUDGET_AMOUNT) {
      setAmountError(`Amount cannot exceed ${CURRENCY_SYMBOL}1,00,00,000`);
      return;
    }
    if (!categoryId || !user) return;
    const targetHousehold = householdId || user.uid;
    const parsedDue = parseExpenseDate(startDate);
    const nextDueDate = Timestamp.fromDate(parsedDue);
    const defaultAccount =
      accounts.find((a) => a.id === 'bank' || a.type === 'bank')?.id || 'bank';
    const tempId = `temp-${Date.now()}`;
    const payload = {
      amount: parsedAmount,
      categoryId,
      frequency,
      note: note.trim() || null,
      payee: note.trim() || null,
      type: frequency === 'one-time' ? ('bill' as const) : ('subscription' as const),
      startDate: nextDueDate,
      nextDueDate,
      isActive: true,
      createdBy: user.uid,
      accountId: defaultAccount,
    };

    addScheduledOptimistic({
      ...payload,
      id: tempId,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now()
    });

    setIsAddOpen(false);
    setAmount('');
    setNote('');
    setCategoryId('');
    setStartDate(dateToInputValue());

    if (targetHousehold === 'guest_demo_household') {
      return;
    }

    try {
      const created = await addScheduledTransaction(targetHousehold, payload);
      removeScheduledOptimistic(tempId);
      addScheduledOptimistic(created);
    } catch (err) {
      logger.error('Failed to create scheduled transaction', err);
      removeScheduledOptimistic(tempId);
      addToast({ type: 'error', message: 'Failed to save scheduled item.' });
    }
  };

  const handleLogPaid = async (subscription: ScheduledTransactionDocument) => {
    if (!user) return;
    const targetHousehold = householdId || user.uid;
    const cat = categories.find(c => c.id === subscription.categoryId);
    const catName = cat?.name || 'Subscription';
    const billTitle = subscription.note || catName;
    const now = new Date();
    const defaultAccount =
      subscription.accountId ||
      accounts.find((a) => a.id === 'bank' || a.type === 'bank')?.id ||
      'bank';

    const noteText = `${billTitle} (${subscription.frequency === 'one-time' ? 'Bill Paid' : 'Scheduled'})`;

    try {
      await addExpenseMutation.mutateAsync({
        householdId: targetHousehold,
        userId: user.uid,
        input: {
          amount: subscription.amount,
          categoryId: subscription.categoryId,
          date: now.toISOString(),
          note: noteText,
          accountId: defaultAccount,
        },
      });

      adjustTotalSpentOptimistic(subscription.amount);

      if (subscription.frequency === 'one-time') {
        removeScheduledOptimistic(subscription.id);
        if (targetHousehold !== 'guest_demo_household') {
          await updateScheduledTransaction(targetHousehold, subscription.id, { isActive: false });
        }
      } else {
        const advancedDue = Timestamp.fromDate(
          computeNextDueDate(subscription.nextDueDate.toDate(), subscription.frequency)
        );
        updateScheduledOptimistic({ ...subscription, nextDueDate: advancedDue });
        if (targetHousehold !== 'guest_demo_household') {
          await updateScheduledTransaction(targetHousehold, subscription.id, { nextDueDate: advancedDue });
        }
      }

      addToast({
        type: 'success',
        message: `Marked "${billTitle}" as paid (${formatCurrency(subscription.amount)})`,
      });
    } catch (err) {
      logger.error('Failed to record bill payment', err);
      addToast({ type: 'error', message: 'Failed to record bill payment.' });
    }
  };

  const handleDelete = async (subscription: ScheduledTransactionDocument) => {
    if (!user) return;
    const targetHousehold = householdId || user.uid;
    try {
      removeScheduledOptimistic(subscription.id);
      if (targetHousehold !== 'guest_demo_household') {
        await deleteScheduledTransaction(targetHousehold, subscription.id);
      }
      addToast({ type: 'success', message: 'Subscription removed' });
    } catch (error) {
      logger.error('Failed to remove subscription', error);
      addScheduledOptimistic(subscription);
      addToast({ type: 'error', message: 'Failed to remove subscription' });
    }
  };

  return (
    <div className="pb-32 py-2 animate-fade-in">
      <div className="px-4 md:px-8 max-w-4xl mx-auto">
        
        <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-theme-primary flex items-center gap-2.5 tracking-tight font-sans">
              <div className="w-8 h-8 rounded-xl bg-theme-accent/10 flex items-center justify-center text-theme-accent">
                <RefreshCw className="w-4 h-4 stroke-[2.2]" />
              </div>
              Commitments & Bills
            </h1>
            <p className="text-xs text-theme-secondary mt-1">
              Track upcoming friend dues, hostel rent, utilities, and recurring subscriptions.
            </p>
          </div>
          <button 
            type="button"
            onClick={() => setIsAddOpen(true)} 
            className="px-4 py-2.5 bg-theme-accent hover:bg-theme-accent-hover text-theme-on-accent rounded-2xl shadow-sm active:scale-95 transition-all flex items-center justify-center gap-2 font-bold text-xs cursor-pointer self-start sm:self-auto"
            aria-label="Add Commitment or Bill"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>Add Bill / Due</span>
          </button>
        </div>

        {/* Filter Tabs */}
        <div className="flex items-center gap-2 mb-6 p-1 rounded-2xl bg-theme-surface border border-theme-border/50 w-fit">
          <button
            type="button"
            onClick={() => setActiveTab('all')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              activeTab === 'all'
                ? 'bg-theme-primary text-theme-on-primary shadow-sm'
                : 'text-theme-secondary hover:text-theme-primary'
            }`}
          >
            All Commitments ({activeScheduled.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('bills')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              activeTab === 'bills'
                ? 'bg-theme-primary text-theme-on-primary shadow-sm'
                : 'text-theme-secondary hover:text-theme-primary'
            }`}
          >
            Bills & IOUs ({activeScheduled.filter(s => s.frequency === 'one-time').length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('subscriptions')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              activeTab === 'subscriptions'
                ? 'bg-theme-primary text-theme-on-primary shadow-sm'
                : 'text-theme-secondary hover:text-theme-primary'
            }`}
          >
            Subscriptions ({activeScheduled.filter(s => s.frequency !== 'one-time').length})
          </button>
        </div>

        {/* Executive Cash-Flow Commitment Forecast */}
        {activeScheduled.length > 0 && (
          <div className="mb-6 p-5 sm:p-6 rounded-3xl bg-theme-surface/70 border border-theme-border/50 shadow-sm backdrop-blur-md">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pb-4 border-b border-theme-border/30">
              <div>
                <span className="text-xs font-semibold text-theme-secondary uppercase tracking-wider block">
                  Monthly Commitment
                </span>
                <span className="text-2xl sm:text-3xl font-bold font-mono text-indigo-400 tabular-nums">
                  {CURRENCY_SYMBOL}{totalMonthlyCommitment.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                </span>
                <span className="text-xs text-theme-tertiary block mt-0.5">
                  Across {activeScheduled.length} active commitment{activeScheduled.length > 1 ? 's' : ''}
                </span>
              </div>

              <div>
                <span className="text-xs font-semibold text-theme-secondary uppercase tracking-wider block">
                  Due in Next 7 Days
                </span>
                <span className={`text-2xl sm:text-3xl font-bold font-mono tabular-nums ${dueInNext7Days > 0 ? 'text-amber-400' : 'text-emerald-400'}`}>
                  {CURRENCY_SYMBOL}{dueInNext7Days.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                </span>
                <span className="text-xs text-theme-tertiary block mt-0.5">
                  {dueInNext7Days > 0 ? 'Upcoming liquidity draw' : 'Zero near-term dues'}
                </span>
              </div>

              <div>
                <span className="text-xs font-semibold text-theme-secondary uppercase tracking-wider block">
                  Reserve Coverage
                </span>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <ShieldCheck className="w-5 h-5 text-emerald-400" />
                  <span className="text-2xl sm:text-3xl font-bold text-emerald-400 tabular-nums font-mono">
                    {coverageRatio === 'Fully Covered' ? '100%' : `${coverageRatio}x`}
                  </span>
                </div>
                <span className="text-xs text-theme-tertiary block mt-0.5">
                  {CURRENCY_SYMBOL}{liquidReserve.toLocaleString('en-IN', { maximumFractionDigits: 0 })} in liquid reserves
                </span>
              </div>
            </div>

            <div className="pt-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-theme-secondary">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <Zap className="w-3.5 h-3.5 text-theme-accent" />
                Tap the checkmark icon on any bill to instantly log payment to this month&apos;s expenses.
              </span>
              <span className="px-2.5 py-1 rounded-full bg-theme-surface border border-theme-border/50 text-theme-tertiary">
                Swipe left to delete
              </span>
            </div>
          </div>
        )}

        {filteredScheduled.length === 0 ? (
          <div className="text-center py-16 bg-theme-surface border border-theme-border/50 rounded-3xl p-6">
            <RefreshCw className="w-12 h-12 text-theme-tertiary mx-auto mb-4 opacity-40" />
            <h3 className="text-lg font-semibold text-theme-primary mb-1">
              {activeTab === 'bills' ? 'No pending bills or friend dues' : activeTab === 'subscriptions' ? 'No active subscriptions' : 'No active commitments'}
            </h3>
            <p className="text-theme-secondary text-sm max-w-md mx-auto">
              Add friend dues (e.g. Pay Rohan ₹200), hostel mess bills, flat rent, or recurring subscriptions.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredScheduled.map((st) => {
              const category = categories.find(c => c.id === st.categoryId);
              return (
                <SubscriptionListItem
                  key={st.id}
                  subscription={st}
                  category={category}
                  onDelete={handleDelete}
                  onLogPaid={handleLogPaid}
                />
              );
            })}
          </div>
        )}

      </div>

      <BottomSheet isOpen={isAddOpen} onClose={handleCloseAdd} title="Add Bill or Commitment">
        <form onSubmit={handleAdd} className="flex flex-col gap-4 pb-8 px-4">
          <Input
            label="Title / Payee"
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g. Pay Rohan for Canteen, Hostel Mess, Wi-Fi"
          />

          <Input
            label="Amount"
            type="text"
            inputMode="decimal"
            prefix={CURRENCY_SYMBOL}
            value={amount}
            onChange={handleAmountChange}
            error={amountError}
            placeholder="0.00"
          />
          
          <div>
            <label className="block text-sm font-medium text-theme-secondary mb-2">Category</label>
            <CategoryPicker 
              selectedId={categoryId} 
              onSelect={setCategoryId} 
            />
          </div>

          <div className="relative z-50">
            <label htmlFor="scheduled-frequency-trigger" className="block text-sm font-medium text-theme-secondary mb-2">
              Frequency / Type
            </label>
            <DropdownMenu 
              align="left"
              trigger={
                <button
                  id="scheduled-frequency-trigger"
                  type="button"
                  className="w-full bg-theme-surface border border-theme-border rounded-xl px-4 py-3 text-theme-primary focus:border-theme-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent flex items-center justify-between cursor-pointer"
                >
                  <span className="capitalize">
                    {frequency === 'one-time' ? 'One-Time Bill / IOU' : frequency}
                  </span>
                  <ChevronDown className="w-4 h-4 text-theme-tertiary" />
                </button>
              }
              items={[
                { label: 'One-Time (Due / Bill / IOU)', onClick: () => setFrequency('one-time') },
                { label: 'Monthly (Rent, Subscriptions)', onClick: () => setFrequency('monthly') },
                { label: 'Weekly (Mess, Grocery)', onClick: () => setFrequency('weekly') },
                { label: 'Daily (Milk, Daily passes)', onClick: () => setFrequency('daily') },
                { label: 'Yearly (Annual gym, Domain)', onClick: () => setFrequency('yearly') },
              ]}
              className="w-full"
              menuClassName="w-full"
            />
          </div>

          <div className="z-40">
            <label className="block text-sm font-medium text-theme-secondary mb-2">Due Date</label>
            <AnimatedDatePicker 
              value={startDate} 
              onChange={setStartDate} 
            />
          </div>

          <Button
            type="submit"
            className="w-full mt-4"
            disabled={!amount || Number(amount) <= 0 || !categoryId}
          >
            Create Scheduled Expense
          </Button>
        </form>
      </BottomSheet>
    </div>
  );
}
