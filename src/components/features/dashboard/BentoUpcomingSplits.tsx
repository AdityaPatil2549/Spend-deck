'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useStore } from '@/store';
import { formatCurrency } from '@/lib/utils';
import { triggerHaptic } from '@/lib/haptics';
import { useAddExpenseMutation } from '@/hooks/mutations/useExpenseMutations';
import { differenceInCalendarDays } from 'date-fns';
import {
  CalendarCheck as CalendarClock,
  Check,
  UsersThree as Users,
  ShareNetwork as Share2,
  ArrowRight,
} from '@phosphor-icons/react/dist/ssr';
import type { ScheduledTransactionDocument } from '@/types/firestore';
import { computeNextDueDate, updateScheduledTransaction } from '@/lib/scheduled';
import { Timestamp } from 'firebase/firestore';
import { logger } from '@/lib/telemetry/logger';
import { useHydrated } from '@/hooks/useHydrated';

export const BentoUpcomingSplits: React.FC = () => {
  const isHydrated = useHydrated();
  const { user, householdId, accounts, scheduledTransactions, addToast, categoriesMap, removeScheduledOptimistic, updateScheduledOptimistic, adjustTotalSpentOptimistic } = useStore();
  const addExpenseMutation = useAddExpenseMutation();
  const [payingId, setPayingId] = useState<string | null>(null);

  // Filter scheduled items due within the next 7 days (SSR hydration-safe)
  const now = isHydrated ? new Date() : null;
  const upcomingBills = now
    ? scheduledTransactions.filter((bill) => {
        if (!bill.isActive) return false;
        try {
          const dueDate = bill.nextDueDate.toDate();
          const diff = differenceInCalendarDays(dueDate, now);
          return diff >= 0 && diff <= 7;
        } catch {
          return false;
        }
      })
    : [];

  const handleMarkPaid = async (bill: ScheduledTransactionDocument) => {
    if (!user || payingId !== null) return;
    const targetHousehold = householdId || user.uid;
    const accountId =
      bill.accountId ||
      accounts.find((a) => a.id === 'bank' || a.type === 'bank')?.id ||
      'bank';

    triggerHaptic('medium');
    setPayingId(bill.id);

    try {
      await addExpenseMutation.mutateAsync({
        householdId: targetHousehold,
        userId: user.uid,
        input: {
          amount: bill.amount,
          categoryId: bill.categoryId,
          note: bill.note || (bill.frequency === 'one-time' ? 'One-Time Bill' : 'Recurring Bill'),
          date: new Date().toISOString(),
          accountId,
        },
      });
      adjustTotalSpentOptimistic(bill.amount);

      if (bill.frequency === 'one-time') {
        removeScheduledOptimistic(bill.id);
        if (targetHousehold !== 'guest_demo_household') {
          await updateScheduledTransaction(targetHousehold, bill.id, { isActive: false });
        }
      } else {
        const nextDue = Timestamp.fromDate(
          computeNextDueDate(bill.nextDueDate.toDate(), bill.frequency)
        );
        updateScheduledOptimistic({ ...bill, nextDueDate: nextDue });
        if (targetHousehold !== 'guest_demo_household') {
          await updateScheduledTransaction(targetHousehold, bill.id, { nextDueDate: nextDue });
        }
      }

      triggerHaptic('heavy');
      addToast({
        type: 'success',
        message: `Marked "${bill.note || 'Bill'}" as paid (${formatCurrency(bill.amount)})`,
      });
    } catch (err) {
      logger.error('Failed to log recurring bill', err);
      addToast({ type: 'error', message: 'Failed to record bill payment.' });
    } finally {
      setPayingId(null);
    }
  };

  const handleWhatsAppReminder = () => {
    triggerHaptic('light');
    const text = encodeURIComponent(
      'Hey! Friendly reminder to check and settle our shared expenses on SpendDeck.'
    );
    window.open(`https://wa.me/?text=${text}`, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="w-full rounded-2xl p-3.5 md:p-6 bg-theme-surface border border-theme-border/60 shadow-sm flex flex-col justify-between md:min-h-[340px]">
      {/* Top Header */}
      <div className="flex justify-between items-center pb-2 md:pb-3 border-b border-theme-border/40">
        <div className="flex items-center gap-2">
          <CalendarClock className="w-4 h-4 text-theme-accent" />
          <h3 className="font-sans text-sm md:text-base font-semibold text-theme-primary tracking-tight">
            Upcoming Bills &amp; IOUs
          </h3>
        </div>
        <Link
          href="/scheduled"
          className="text-theme-accent text-xs font-medium hover:underline flex items-center gap-1 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent"
        >
          <span>All</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {/* Section 1: Upcoming Subscriptions (Next 7 Days) */}
      <div className="space-y-2 my-2 md:space-y-2.5 md:my-3 flex-1">
        {upcomingBills.length === 0 ? (
          <div className="p-3 md:p-4 rounded-xl bg-theme-base border border-theme-border/50 text-center space-y-1 md:space-y-1.5 my-auto">
            <CalendarClock className="w-4 h-4 text-theme-secondary mx-auto" />
            <p className="text-xs font-semibold text-theme-primary">No bills due this week</p>
            <p className="hidden md:block text-xs text-theme-secondary">
              Upcoming rent, utilities, and recurring bills are clear.
            </p>
            <Link
              href="/scheduled"
              className="inline-flex items-center gap-1 text-xs font-semibold text-theme-accent hover:underline pt-0.5 md:pt-1 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent"
            >
              <span>+ Add Bill / IOU</span>
            </Link>
          </div>
        ) : (
          upcomingBills.slice(0, 2).map((bill) => {
            const cat = categoriesMap.get(bill.categoryId);
            const dueDate = bill.nextDueDate.toDate();
            const daysLeft = now ? differenceInCalendarDays(dueDate, now) : 0;
            const isBusy = payingId === bill.id;

            return (
              <div
                key={bill.id}
                className="p-3 rounded-2xl bg-theme-base/70 border border-theme-border/40 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h4 className="text-xs font-bold text-theme-primary truncate">
                      {bill.note || cat?.name || 'Upcoming Bill'}
                    </h4>
                    {bill.frequency === 'one-time' && (
                      <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-md bg-amber-500/10 text-amber-500 whitespace-nowrap">
                        IOU
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-[10px] text-theme-secondary">
                      {daysLeft === 0
                        ? 'Due Today'
                        : daysLeft === 1
                        ? 'Due Tomorrow'
                        : daysLeft < 0
                        ? 'Overdue'
                        : `Due in ${daysLeft}d`}
                    </span>
                    <span className="text-xs font-semibold text-theme-primary tabular-nums">
                      {formatCurrency(bill.amount)}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleMarkPaid(bill)}
                  disabled={payingId !== null}
                  className="px-2.5 py-1.5 rounded-xl bg-theme-surface hover:bg-theme-surface-hover border border-theme-border/50 text-[11px] font-semibold text-theme-primary flex items-center gap-1 active:scale-95 transition-all cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent"
                >
                  <Check className="w-3 h-3 text-emerald-500 stroke-[2.5]" />
                  <span>{isBusy ? 'Saving...' : 'Paid'}</span>
                </button>
              </div>
            );
          })
        )}
      </div>

      {/* Section 2: Roommate Split Settlements Hub */}
      <div className="pt-2.5 md:pt-3 border-t border-theme-border/40">
        <div className="p-3 md:p-3.5 rounded-xl bg-theme-base border border-theme-border/50 space-y-2 md:space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-theme-accent/10 text-theme-accent flex items-center justify-center">
                <Users className="w-3.5 h-3.5" />
              </div>
              <span className="text-xs font-semibold text-theme-primary">Shared Splits</span>
            </div>
            <Link
              href="/split"
              className="text-xs text-theme-accent font-medium hover:underline rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent"
            >
              Open Hub
            </Link>
          </div>

          <p className="hidden md:block text-xs text-theme-secondary leading-snug">
            Track shared meals, rent, and roommate settlements accurately.
          </p>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={handleWhatsAppReminder}
              className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-theme-surface border border-theme-border/50 hover:border-emerald-500/40 hover:bg-emerald-500/5 text-theme-primary text-xs font-semibold transition-all active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent"
            >
              <Share2 className="w-3 h-3 text-emerald-500" />
              <span>Remind</span>
            </button>

            <Link
              href="/split"
              className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-theme-primary text-theme-on-primary text-xs font-semibold transition-all hover:opacity-90 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent"
            >
              <span>+ Split Bill</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
