'use client';

import { useEffect } from 'react';
import { Timestamp, onSnapshot } from 'firebase/firestore';
import { budgetDocRef } from '@/lib/firebase/firestore';
import { useStore } from '@/store';
import type { BudgetDocument } from '@/types/firestore';

interface CachedBudgetRecord {
  id: string;
  budgetAmount: number;
  budgetAmountPaise?: number;
  totalSpent: number;
  totalSpentPaise?: number;
  totalIncome?: number;
  totalIncomePaise?: number;
  categoryBudgets?: Record<string, number>;
  createdAtMs: number;
  updatedAtMs: number;
}

function getBudgetCacheKey(householdId: string, month: string): string {
  return `spenddeck_budget_cache_${householdId}_${month}`;
}

function readCachedBudget(householdId: string, month: string): BudgetDocument | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(getBudgetCacheKey(householdId, month));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedBudgetRecord;
    if (!parsed || parsed.id !== month) return null;
    return {
      id: parsed.id,
      budgetAmount: parsed.budgetAmount ?? 0,
      budgetAmountPaise: parsed.budgetAmountPaise,
      totalSpent: parsed.totalSpent ?? 0,
      totalSpentPaise: parsed.totalSpentPaise,
      totalIncome: parsed.totalIncome,
      totalIncomePaise: parsed.totalIncomePaise,
      categoryBudgets: parsed.categoryBudgets ?? {},
      createdAt: Timestamp.fromMillis(parsed.createdAtMs || Date.now()),
      updatedAt: Timestamp.fromMillis(parsed.updatedAtMs || Date.now()),
    };
  } catch {
    return null;
  }
}

function writeCachedBudget(householdId: string, month: string, budget: BudgetDocument | null): void {
  if (typeof window === 'undefined') return;
  try {
    const key = getBudgetCacheKey(householdId, month);
    if (!budget) {
      localStorage.removeItem(key);
      return;
    }
    const payload: CachedBudgetRecord = {
      id: budget.id,
      budgetAmount: budget.budgetAmount,
      budgetAmountPaise: budget.budgetAmountPaise,
      totalSpent: budget.totalSpent,
      totalSpentPaise: budget.totalSpentPaise,
      totalIncome: budget.totalIncome,
      totalIncomePaise: budget.totalIncomePaise,
      categoryBudgets: budget.categoryBudgets,
      createdAtMs:
        typeof budget.createdAt?.toMillis === 'function' ? budget.createdAt.toMillis() : Date.now(),
      updatedAtMs:
        typeof budget.updatedAt?.toMillis === 'function' ? budget.updatedAt.toMillis() : Date.now(),
    };
    localStorage.setItem(key, JSON.stringify(payload));
  } catch {
    // ignore storage errors
  }
}

/**
 * useBudgetListener — Real-time Firestore listener for the budget document
 * backed by persistent local cache across reloads, offline startups, and app updates.
 */
export const useBudgetListener = (householdId: string | null, month: string): void => {
  const { setBudget, setBudgetLoading } = useStore();

  useEffect(() => {
    if (!householdId) {
      setBudget(null);
      setBudgetLoading(false);
      return;
    }

    if (householdId === 'guest_demo_household') {
      setBudgetLoading(false);
      return;
    }

    const cachedBudget = readCachedBudget(householdId, month);
    if (cachedBudget) {
      setBudget(cachedBudget);
      setBudgetLoading(false);
    } else {
      setBudgetLoading(true);
    }

    const ref = budgetDocRef(householdId, month);
    const unsubscribe = onSnapshot(
      ref,
      (snap) => {
        if (snap.exists()) {
          const remoteBudget = { ...snap.data(), id: snap.id } as BudgetDocument;
          setBudget(remoteBudget);
          writeCachedBudget(householdId, month, remoteBudget);
        } else if (!snap.metadata.fromCache) {
          setBudget(null);
          writeCachedBudget(householdId, month, null);
        }
        setBudgetLoading(false);
      },
      (error) => {
        console.error('[useBudgetListener]', error);
        setBudgetLoading(false);
      }
    );

    return () => unsubscribe();
  }, [householdId, month, setBudget, setBudgetLoading]);
};
