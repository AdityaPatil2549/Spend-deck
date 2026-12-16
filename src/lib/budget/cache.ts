import { Timestamp } from 'firebase/firestore';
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

export function readCachedBudget(householdId: string, month: string): BudgetDocument | null {
  if (typeof window === 'undefined' || !householdId || !month) return null;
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

export function writeCachedBudget(
  householdId: string,
  month: string,
  budget: BudgetDocument | null
): void {
  if (typeof window === 'undefined' || !householdId || !month) return;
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
