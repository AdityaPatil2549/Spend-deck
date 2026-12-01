import type { StateCreator } from 'zustand';
import type { AppStore } from './index';
import type { BudgetDocument } from '@/types/firestore';
import type { BudgetState } from '@/types/ui';
import { BUDGET_WARNING_PERCENT } from '@/config/constants';
import { addRupees, toPaise } from '@/lib/money';
import { GUEST_HOUSEHOLD_ID, saveGuestWorkspaceSnapshot } from '@/lib/demo/guestData';

export interface BudgetSlice {
 budget: BudgetDocument | null;
 isBudgetLoading: boolean;
 setBudget: (budget: BudgetDocument | null) => void;
 setBudgetLoading: (loading: boolean) => void;
 /** Optimistically adjust totalSpent (before Firestore batch confirms) */
 adjustTotalSpentOptimistic: (delta: number) => void;
 /** Optimistically set a category budget */
 setCategoryBudgetOptimistic: (categoryId: string, amount: number) => void;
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
  if (get().householdId === GUEST_HOUSEHOLD_ID && budget) {
   saveGuestWorkspaceSnapshot({ budget });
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
 }
 return { budget: nextBudget };
 }),
 
 setCategoryBudgetOptimistic: (categoryId, amount) =>
 set((state) => {
 if (!state.budget) return {};
 const nextBudget = {
 ...state.budget,
 categoryBudgets: {
 ...state.budget.categoryBudgets,
 [categoryId]: amount,
 },
 };
 if (state.householdId === GUEST_HOUSEHOLD_ID) {
  saveGuestWorkspaceSnapshot({ budget: nextBudget });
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
