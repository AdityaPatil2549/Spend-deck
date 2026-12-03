'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Calculator, Handshake, UsersThree as Users } from '@phosphor-icons/react/dist/ssr';
import { useStore } from '@/store';
import { CURRENCY_SYMBOL } from '@/config/constants';
import { QuickCalcPanel } from '@/components/features/splits/QuickCalcPanel';
import { SplitLedgerPanel } from '@/components/features/splits/SplitLedgerPanel';
import { computeNetBalances, formatPaise } from '@/lib/splits/engine';
import { subscribeSplitExpenses, subscribeSplitGroups } from '@/lib/splits/firestore';
import type { SplitExpenseDocument, SplitGroupDocument } from '@/types/firestore';

type SplitTab = 'groups' | 'friends' | 'quick';

export default function SplitBillsPage() {
  const householdId = useStore((s) => s.householdId);
  const addToast = useStore((s) => s.addToast);

  const [activeTab, setActiveTab] = useState<SplitTab>('groups');
  const [groups, setGroups] = useState<SplitGroupDocument[]>([]);
  const [splitExpenses, setSplitExpenses] = useState<SplitExpenseDocument[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!householdId) {
      setIsLoading(false);
      return;
    }

    if (householdId === 'guest_demo_household') {
      setGroups([]);
      setSplitExpenses([]);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    let loadedGroups = false;
    let loadedExpenses = false;
    const finishIfReady = () => {
      if (loadedGroups && loadedExpenses) setIsLoading(false);
    };

    const unsubGroups = subscribeSplitGroups(
      householdId,
      (data) => {
        setGroups(data);
        loadedGroups = true;
        finishIfReady();
      },
      (err) => {
        loadedGroups = true;
        finishIfReady();
        if (typeof navigator !== 'undefined' && navigator.onLine) {
          console.warn('[Split] Failed to sync split groups:', err);
          addToast({ type: 'error', message: 'Failed to sync split groups.' });
        }
      }
    );

    const unsubExpenses = subscribeSplitExpenses(
      householdId,
      (data) => {
        setSplitExpenses(data);
        loadedExpenses = true;
        finishIfReady();
      },
      (err) => {
        loadedExpenses = true;
        finishIfReady();
        if (typeof navigator !== 'undefined' && navigator.onLine) {
          console.warn('[Split] Failed to sync shared bills:', err);
          addToast({ type: 'error', message: 'Failed to sync shared bills.' });
        }
      }
    );

    return () => {
      unsubGroups();
      unsubExpenses();
    };
  }, [householdId, addToast]);

  // Global net position across all groups & 1:1 friends for active user
  const overallSelfNetPaise = useMemo(() => {
    let total = 0;
    for (const g of groups) {
      const gExps = splitExpenses.filter((e) => e.groupId === g.id);
      const balances = computeNetBalances(g.members, gExps);
      const selfMember = g.members.find((m) => m.isSelf || m.id === 'self' || m.id === 'guest_demo_user');
      if (selfMember) {
        total += balances[selfMember.id] ?? 0;
      }
    }
    return total;
  }, [groups, splitExpenses]);

  return (
    <div className="w-full">
      <div className="flex-1 w-full pt-1 pb-4 md:px-6 md:pt-6 md:pb-12 max-w-6xl mx-auto space-y-4 md:space-y-6">
        {/* Header + Overall Position Pill */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 md:gap-4">
          <div>
            <h1 className="font-sans text-xl md:text-3xl font-semibold leading-tight tracking-tight text-theme-primary">
              Split Bills
            </h1>
            <p className="hidden md:block text-xs sm:text-sm text-theme-secondary max-w-xl mt-1">
              Split shared rent, meals, and trip expenses with simplified settlement tracking and UPI links.
            </p>
          </div>

          <div className="bg-theme-surface px-3.5 py-2.5 md:px-4 md:py-3 rounded-2xl border border-theme-border/60 shadow-sm shrink-0 flex items-center justify-between md:block">
            <span className="block text-xs font-medium text-theme-secondary">
              Your Overall Position
            </span>
            <span
              className={`text-lg font-mono font-bold tabular-nums ${
                overallSelfNetPaise > 0
                  ? 'text-theme-positive'
                  : overallSelfNetPaise < 0
                  ? 'text-theme-danger'
                  : 'text-theme-primary'
              }`}
            >
              {overallSelfNetPaise > 0
                ? `Owed ${formatPaise(overallSelfNetPaise, CURRENCY_SYMBOL)}`
                : overallSelfNetPaise < 0
                ? `You owe ${formatPaise(Math.abs(overallSelfNetPaise), CURRENCY_SYMBOL)}`
                : 'All Settled'}
            </span>
          </div>
        </div>

        {/* 3 Clean Split Tabs */}
        <div
          role="tablist"
          aria-label="Split workspace modes"
          className="inline-flex p-1.5 rounded-2xl bg-theme-surface border border-theme-border gap-1 flex-wrap"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'groups'}
            onClick={() => setActiveTab('groups')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all ${
              activeTab === 'groups'
                ? 'bg-theme-accent text-theme-on-accent shadow-sm'
                : 'text-theme-secondary hover:text-theme-primary'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Groups</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'friends'}
            onClick={() => setActiveTab('friends')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all ${
              activeTab === 'friends'
                ? 'bg-theme-accent text-theme-on-accent shadow-sm'
                : 'text-theme-secondary hover:text-theme-primary'
            }`}
          >
            <Handshake className="w-4 h-4" />
            <span>1:1 Friends</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'quick'}
            onClick={() => setActiveTab('quick')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all ${
              activeTab === 'quick'
                ? 'bg-theme-accent text-theme-on-accent shadow-sm'
                : 'text-theme-secondary hover:text-theme-primary'
            }`}
          >
            <Calculator className="w-4 h-4" />
            <span>Quick Calc</span>
          </button>
        </div>

        {/* Active Panel */}
        {activeTab === 'quick' ? (
          <QuickCalcPanel />
        ) : (
          <SplitLedgerPanel
            mode={activeTab}
            groups={groups}
            expenses={splitExpenses}
            isLoading={isLoading}
          />
        )}
      </div>
    </div>
  );
}
