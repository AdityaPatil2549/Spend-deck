import { Timestamp } from 'firebase/firestore';
import type { StateCreator } from 'zustand';
import type { AppStore } from './index';
import type { BudgetDocument } from '@/types/firestore';
import type { BudgetState } from '@/types/ui';
import { BUDGET_WARNING_PERCENT } from '@/config/constants';
import { addRupees, toPaise } from '@/lib/money';
import { writeCachedBudget } from '@/lib/budget/cache';
import { GUEST_HOUSEHOLD_ID, saveGuestWorkspaceSnapshot } from '@/lib/demo/guestData';

export interface BudgetSlice {
 budget: BudgetDocument | null;
 isBudgetLoading: boolean;
 setBudget: (budget: BudgetDocument | null) => void;
 setBudgetLoading: (loading: boolean) => void;
 /** Optimistically adjust totalSpent (before Firestore batch confirms) */
 adjustTotalSpentOptimistic: (delta: number) => void;
 /** Optimistically set the overall monthly budget amount */
 setBudgetAmountOptimistic: (budgetAmount: number, month?: string) => void;
 /** Optimistically set a category budget */
 setCategoryBudgetOptimistic: (categoryId: string, amount: number, month?: string) => void;
 /** Derived: remaining budget in INR */
 getBudgetRemaining: () => number;
 /** Derived: budget health state for color coding */
 getBudgetState: () => BudgetState;
 /** Derived: percentage of budget remaining (0–1+) */
 getBudgetRemainingPercent: () => number;
}

export const createBudgetSlice: StateCreator<AppStore, [], [], BudgetSlice> = (set, get) => ({
 budget: null,
 isBudgetLoading: true,

 setBudget: (budget) => {
  set({ budget });
  const hid = get().householdId;
  if (hid === GUEST_HOUSEHOLD_ID && budget) {
   saveGuestWorkspaceSnapshot({ budget });
  } else if (hid && hid !== GUEST_HOUSEHOLD_ID && budget) {
   writeCachedBudget(hid, budget.id, budget);
  }
 },
 setBudgetLoading: (isBudgetLoading) => set({ isBudgetLoading }),

 adjustTotalSpentOptimistic: (delta) =>
 set((state) => {
 if (!state.budget) return {};
 const nextTotal = Math.max(0, addRupees(state.budget.totalSpent || 0, delta));
 const nextBudget = {
 ...state.budget,
 totalSpent: nextTotal,
 totalSpentPaise: toPaise(nextTotal),
 };
 if (state.householdId === GUEST_HOUSEHOLD_ID) {
  saveGuestWorkspaceSnapshot({ budget: nextBudget });
 } else if (state.householdId) {
  writeCachedBudget(state.householdId, nextBudget.id, nextBudget);
 }
 return { budget: nextBudget };
 }),
 
 setBudgetAmountOptimistic: (budgetAmount, month) =>
 set((state) => {
 const targetMonth = state.budget?.id || month || get().selectedMonth;
 const nowTs = Timestamp.now();
 const nextBudget: BudgetDocument = state.budget
 ? {
 ...state.budget,
 budgetAmount,
 budgetAmountPaise: toPaise(budgetAmount),
 updatedAt: nowTs,
 }
 : {
 id: targetMonth,
 budgetAmount,
 budgetAmountPaise: toPaise(budgetAmount),
 totalSpent: 0,
 totalSpentPaise: 0,
 categoryBudgets: {},
 createdAt: nowTs,
 updatedAt: nowTs,
 };
 if (state.householdId === GUEST_HOUSEHOLD_ID) {
 saveGuestWorkspaceSnapshot({ budget: nextBudget });
 } else if (state.householdId) {
 writeCachedBudget(state.householdId, targetMonth, nextBudget);
 }
 return { budget: nextBudget };
 }),

 setCategoryBudgetOptimistic: (categoryId, amount, month) =>
 set((state) => {
 const targetMonth = month || state.budget?.id || get().selectedMonth;
 const nowTs = Timestamp.now();
 const matchingCurrent = state.budget && (!month || state.budget.id === targetMonth) ? state.budget : null;
 const baseBudget: BudgetDocument = matchingCurrent ?? {
 id: targetMonth,
 budgetAmount: 0,
 budgetAmountPaise: 0,
 totalSpent: 0,
 totalSpentPaise: 0,
 categoryBudgets: {},
 createdAt: nowTs,
 updatedAt: nowTs,
 };
 const nextBudget: BudgetDocument = {
 ...baseBudget,
 categoryBudgets: {
 ...baseBudget.categoryBudgets,
 [categoryId]: amount,
 },
 updatedAt: nowTs,
 };
 if (state.householdId === GUEST_HOUSEHOLD_ID) {
 saveGuestWorkspaceSnapshot({ budget: nextBudget });
 } else if (state.householdId) {
 writeCachedBudget(state.householdId, targetMonth, nextBudget);
 }
 return { budget: nextBudget };
 }),

 getBudgetRemaining: () => {
 const { budget } = get();
 if (!budget) return 0;
 const limit = Number(budget.budgetAmount) || 0;
 const spent = Number(budget.totalSpent) || 0;
 return limit - spent;
 },

 getBudgetState: (): BudgetState => {
 const { budget } = get();
 const limit = Number(budget?.budgetAmount) || 0;
 if (!budget || limit <= 0) return 'safe';
 const totalSpent = Number(budget.totalSpent) || 0;
 const remainingPercent = ((limit - totalSpent) / limit) * 100;
 if (remainingPercent <= 0) return 'critical';
 if (remainingPercent <= BUDGET_WARNING_PERCENT) return 'warning';
 return 'safe';
 },

 getBudgetRemainingPercent: () => {
 const { budget } = get();
 const limit = Number(budget?.budgetAmount) || 0;
 if (!budget || limit <= 0) return 1;
 const totalSpent = Number(budget.totalSpent) || 0;
 return Math.max(0, (limit - totalSpent) / limit);
 },
});
