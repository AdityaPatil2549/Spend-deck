import { Timestamp } from 'firebase/firestore';

/**
 * Firestore document shapes for SpendWise.
 * These interfaces define the exact structure stored in Firestore.
 * All reads from Firestore must be cast to these types.
 */

/**
 * /users/{uid}
 * User profile document. Created on first Google OAuth login.
 */
export interface QuickAddPreset {
  id: string;
  amount: number;
  categoryId: string;
  note: string;
  icon?: string;
  color?: string;
}

export interface UserDocument {
 uid: string;
 email: string;
 displayName: string | null;
 photoURL: string | null;
 createdAt: Timestamp;
 lastActive: Timestamp;
 /** True after the user completes the onboarding budget setup flow */
 onboardingComplete: boolean;
 /** Household ID this user belongs to */
 householdId: string;
 /** Custom Quick Add presets configured by the user */
 quickAddPresets?: QuickAddPreset[];
}

/**
 * /households/{householdId}
 * Represents a shared budget/expense space.
 */
export interface HouseholdDocument {
 id: string;
 members: string[]; // array of uids
 createdBy: string;
 createdAt: Timestamp;
}

/**
 * /users/{uid}/budgets/{YYYY-MM}
 * Pre-aggregated budget summary for a given month.
 * Updated atomically (via writeBatch) whenever an expense is added/edited/deleted.
 * This allows the dashboard to load with a single document read.
 */
export interface BudgetDocument {
 /** Document ID, e.g. "2026-07" */
 id: string;
 /** User's defined monthly allowance */
 budgetAmount: number;
 /** Integer minor units (paise) expand-contract companion */
 budgetAmountPaise?: number;
 /** System-calculated running total of all non-deleted expenses for this month */
 totalSpent: number;
 /** Integer minor units (paise) expand-contract companion */
 totalSpentPaise?: number;
 /** System-calculated running total of all non-deleted income for this month */
 totalIncome?: number;
 /** Integer minor units (paise) expand-contract companion */
 totalIncomePaise?: number;
 /** Optional map of categoryId to specific budget allowance */
 categoryBudgets?: Record<string, number>;
 createdAt: Timestamp;
 updatedAt: Timestamp;
}

/**
 * /users/{uid}/expenses/{expense_id}
 * Individual expense transaction. Never hard-deleted — uses soft-delete pattern.
 */
export interface ExpenseDocument {
 /** Firestore auto-generated document ID */
 id: string;
 /** Amount in INR (always positive) */
 amount: number;
 /** Integer minor units (paise) expand-contract companion */
 amountPaise?: number;
 /** Foreign key referencing the category ID in /users/{uid}/categories/ */
 categoryId: string;
 /** Optional user note, max 200 characters */
 note: string | null;
 /** The datetime the expense occurred (may differ from createdAt if user edits) */
 date: Timestamp;
 /** Derived field "YYYY-MM" — used for Firestore queries without needing date math */
 month: string;
 /** Soft-delete flag. When true, this expense is excluded from budget calculations. */
 isDeleted: boolean;
 type?: 'expense' | 'income';
 createdAt: Timestamp;
 /** Set when expense is edited */
 updatedAt?: Timestamp;
 /** UID of the user who added this expense */
 createdBy?: string;
 /** ID of the account / payment mode this expense used (e.g., bank/UPI, cash) */
 accountId?: string;
 /** When true, also updates the linked /accounts Savings Reserve balance. Defaults to false (Monthly Budget only). */
 affectAccountBalance?: boolean;
 /** When true, this transaction was spent from the Savings Reserve and does NOT count against Monthly Budget. */
 fromSavings?: boolean;
 /** Household ID this expense belongs to */
 householdId?: string;
}

/**
 * /users/{uid}/categories/{category_id}
 * Category definitions. In MVP, these are seeded from PRESET_CATEGORIES.
 * In v1.1, users can create custom categories (max 10).
 */
export interface CategoryDocument {
 id: string;
 name: string;
 emoji?: string;
 icon?: string;
 /** Hex color string, e.g. "#f97316" */
 color: string;
  /** True if created by the system (preset); false if user-created */
  isDefault: boolean;
  type?: 'expense' | 'income';
  /** Custom display priority order (lower comes first) */
  order?: number;
  createdAt: Timestamp;
}

/**
 * /users/{uid}/accounts/{accountId}
 * Represents a funding source (e.g., Bank, Cash).
 */
export interface AccountDocument {
  id: string;
  name: string;
  type: 'bank' | 'cash' | 'credit' | 'savings';
  balance: number;
  balancePaise?: number;
  createdAt: Timestamp;
}

export interface ScheduledTransactionDocument {
  id: string;
  amount: number;
  amountPaise?: number;
  categoryId: string;
  accountId?: string;
  note: string | null;
  payee?: string | null;
  type?: 'bill' | 'subscription' | 'iou';
  frequency: 'one-time' | 'daily' | 'weekly' | 'monthly' | 'yearly';
  startDate: Timestamp;
  nextDueDate: Timestamp;
  isActive: boolean;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface GoalDocument {
  id: string;
  name: string;
  targetAmount: number;
  targetAmountPaise?: number;
  currentAmount: number;
  currentAmountPaise?: number;
  category?: string;
  targetDate?: Timestamp;
  color?: string;
  icon?: string;
  isCompleted: boolean;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export type SplitMode = 'equal' | 'exact' | 'percentage' | 'shares';

export interface SplitGroupMember {
  id: string;
  name: string;
  upiId?: string;
  isSelf?: boolean;
}

export interface SplitGroupDocument {
  id: string;
  name: string;
  emoji?: string;
  isDirect?: boolean;
  simplifyDebts: boolean;
  members: SplitGroupMember[];
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface SplitShareAllocation {
  memberId: string;
  amountPaise: number;
  inputVal?: number;
}

export interface SplitExpenseDocument {
  id: string;
  groupId: string;
  description: string;
  totalPaise: number;
  paidById: string;
  paidByName: string;
  mode: SplitMode;
  allocations: SplitShareAllocation[];
  categoryId?: string;
  isSettlement?: boolean;
  isDeleted: boolean;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt?: Timestamp;
}


