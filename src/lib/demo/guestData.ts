import { Timestamp } from 'firebase/firestore';
import type { User } from 'firebase/auth';
import type { AppStore } from '@/store';
import type {
  AccountDocument,
  BudgetDocument,
  CategoryDocument,
  GoalDocument,
  QuickAddPreset,
  ScheduledTransactionDocument,
} from '@/types/firestore';

export const GUEST_USER_ID = 'guest_demo_user';
export const GUEST_HOUSEHOLD_ID = 'guest_demo_household';
export const GUEST_MODE_FLAG_KEY = 'spendwise_guest_mode';
const GUEST_WORKSPACE_STORAGE_KEY = 'spenddeck_guest_workspace_v1';

interface SerializedAccount {
  id: string;
  name: string;
  type: 'cash' | 'bank' | 'credit';
  balance: number;
  balancePaise?: number;
  createdAtMs: number;
}

interface SerializedGoal {
  id: string;
  name: string;
  targetAmount: number;
  targetAmountPaise?: number;
  currentAmount: number;
  currentAmountPaise?: number;
  category?: string;
  isCompleted: boolean;
  targetDateMs?: number | null;
  color?: string;
  icon?: string;
  createdBy: string;
  createdAtMs: number;
  updatedAtMs: number;
}

interface SerializedScheduled {
  id: string;
  amount: number;
  amountPaise?: number;
  categoryId: string;
  accountId?: string;
  note: string | null;
  payee?: string | null;
  type?: 'bill' | 'subscription' | 'iou';
  frequency: 'one-time' | 'daily' | 'weekly' | 'monthly' | 'yearly';
  startDateMs: number;
  nextDueDateMs: number;
  isActive: boolean;
  createdBy: string;
  createdAtMs: number;
  updatedAtMs: number;
}

interface SerializedBudget {
  id: string;
  budgetAmount: number;
  budgetAmountPaise?: number;
  totalSpent: number;
  totalSpentPaise?: number;
  totalIncome?: number;
  totalIncomePaise?: number;
  categoryBudgets: Record<string, number>;
  createdAtMs: number;
  updatedAtMs: number;
}

interface SerializedCategory {
  id: string;
  name: string;
  emoji?: string;
  icon?: string;
  color: string;
  isDefault: boolean;
  type?: 'expense' | 'income';
  order?: number;
  createdAtMs: number;
}

interface GuestWorkspaceSnapshot {
  budget: SerializedBudget | null;
  accounts: SerializedAccount[];
  goals: SerializedGoal[];
  scheduledTransactions: SerializedScheduled[];
  categories?: SerializedCategory[];
  quickAddPresets?: QuickAddPreset[] | null;
}

function getCurrentMonthKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function createDefaultGuestBudget(month = getCurrentMonthKey()): BudgetDocument {
  const now = Timestamp.now();
  return {
    id: month,
    budgetAmount: 0,
    budgetAmountPaise: 0,
    totalSpent: 0,
    totalSpentPaise: 0,
    totalIncome: 0,
    totalIncomePaise: 0,
    categoryBudgets: {},
    createdAt: now,
    updatedAt: now,
  };
}

export function createDefaultGuestAccounts(): AccountDocument[] {
  const now = Timestamp.now();
  return [
    {
      id: 'bank',
      name: 'UPI',
      type: 'bank',
      balance: 0,
      balancePaise: 0,
      createdAt: now,
    },
    {
      id: 'cash',
      name: 'Cash',
      type: 'cash',
      balance: 0,
      balancePaise: 0,
      createdAt: now,
    },
  ];
}

function toMillisSafe(ts: Timestamp | undefined | null, fallback = Date.now()): number {
  if (ts && typeof ts.toMillis === 'function') return ts.toMillis();
  return fallback;
}

export function saveGuestWorkspaceSnapshot(partial: Partial<{
  budget: BudgetDocument | null;
  accounts: AccountDocument[];
  goals: GoalDocument[];
  scheduledTransactions: ScheduledTransactionDocument[];
  categories: CategoryDocument[];
  quickAddPresets: QuickAddPreset[] | null;
}>): void {
  if (typeof window === 'undefined') return;
  try {
    const existingRaw = localStorage.getItem(GUEST_WORKSPACE_STORAGE_KEY);
    const existing: GuestWorkspaceSnapshot = existingRaw
      ? (JSON.parse(existingRaw) as GuestWorkspaceSnapshot)
      : { budget: null, accounts: [], goals: [], scheduledTransactions: [], categories: [] };

    if (partial.budget !== undefined) {
      existing.budget = partial.budget
        ? {
            id: partial.budget.id,
            budgetAmount: partial.budget.budgetAmount,
            budgetAmountPaise: partial.budget.budgetAmountPaise,
            totalSpent: partial.budget.totalSpent,
            totalSpentPaise: partial.budget.totalSpentPaise,
            totalIncome: partial.budget.totalIncome,
            totalIncomePaise: partial.budget.totalIncomePaise,
            categoryBudgets: partial.budget.categoryBudgets || {},
            createdAtMs: toMillisSafe(partial.budget.createdAt),
            updatedAtMs: toMillisSafe(partial.budget.updatedAt),
          }
        : null;
    }

    if (partial.accounts !== undefined) {
      existing.accounts = partial.accounts.map((acc) => ({
        id: acc.id,
        name: acc.name,
        type: acc.type,
        balance: acc.balance,
        balancePaise: acc.balancePaise,
        createdAtMs: toMillisSafe(acc.createdAt),
      }));
    }

    if (partial.goals !== undefined) {
      existing.goals = partial.goals.map((g) => ({
        id: g.id,
        name: g.name,
        targetAmount: g.targetAmount,
        targetAmountPaise: g.targetAmountPaise,
        currentAmount: g.currentAmount,
        currentAmountPaise: g.currentAmountPaise,
        category: g.category,
        isCompleted: g.isCompleted,
        targetDateMs: g.targetDate ? toMillisSafe(g.targetDate) : null,
        color: g.color,
        icon: g.icon,
        createdBy: g.createdBy,
        createdAtMs: toMillisSafe(g.createdAt),
        updatedAtMs: toMillisSafe(g.updatedAt),
      }));
    }

    if (partial.scheduledTransactions !== undefined) {
      existing.scheduledTransactions = partial.scheduledTransactions.map((s) => ({
        id: s.id,
        amount: s.amount,
        amountPaise: s.amountPaise,
        categoryId: s.categoryId,
        accountId: s.accountId,
        note: s.note ?? null,
        payee: s.payee ?? null,
        type: s.type,
        frequency: s.frequency,
        startDateMs: toMillisSafe(s.startDate),
        nextDueDateMs: toMillisSafe(s.nextDueDate),
        isActive: s.isActive,
        createdBy: s.createdBy,
        createdAtMs: toMillisSafe(s.createdAt),
        updatedAtMs: toMillisSafe(s.updatedAt),
      }));
    }

    if (partial.categories !== undefined) {
      existing.categories = partial.categories.map((c, idx) => ({
        id: c.id,
        name: c.name,
        ...(c.emoji ? { emoji: c.emoji } : {}),
        ...(c.icon ? { icon: c.icon } : {}),
        color: c.color,
        isDefault: c.isDefault,
        ...(c.type ? { type: c.type } : {}),
        order: typeof c.order === 'number' ? c.order : idx,
        createdAtMs: toMillisSafe(c.createdAt),
      }));
    }

    if (partial.quickAddPresets !== undefined) {
      existing.quickAddPresets = partial.quickAddPresets;
    }

    localStorage.setItem(GUEST_WORKSPACE_STORAGE_KEY, JSON.stringify(existing));
  } catch {
    // LocalStorage may be unavailable in restricted contexts
  }
}

export function loadGuestWorkspaceSnapshot(): {
  budget: BudgetDocument;
  accounts: AccountDocument[];
  goals: GoalDocument[];
  scheduledTransactions: ScheduledTransactionDocument[];
  categories: CategoryDocument[] | null;
  quickAddPresets: QuickAddPreset[] | null;
} {
  const currentMonth = getCurrentMonthKey();
  if (typeof window === 'undefined') {
    return {
      budget: createDefaultGuestBudget(currentMonth),
      accounts: createDefaultGuestAccounts(),
      goals: [],
      scheduledTransactions: [],
      categories: null,
      quickAddPresets: null,
    };
  }

  try {
    const raw = localStorage.getItem(GUEST_WORKSPACE_STORAGE_KEY);
    if (!raw) {
      return {
        budget: createDefaultGuestBudget(currentMonth),
        accounts: createDefaultGuestAccounts(),
        goals: [],
        scheduledTransactions: [],
        categories: null,
        quickAddPresets: null,
      };
    }

    const parsed = JSON.parse(raw) as Partial<GuestWorkspaceSnapshot>;
    const budget: BudgetDocument =
      parsed.budget && parsed.budget.id === currentMonth
        ? {
            id: parsed.budget.id,
            budgetAmount: parsed.budget.budgetAmount ?? 0,
            budgetAmountPaise: parsed.budget.budgetAmountPaise ?? 0,
            totalSpent: parsed.budget.totalSpent ?? 0,
            totalSpentPaise: parsed.budget.totalSpentPaise ?? 0,
            totalIncome: parsed.budget.totalIncome ?? 0,
            totalIncomePaise: parsed.budget.totalIncomePaise ?? 0,
            categoryBudgets: parsed.budget.categoryBudgets ?? {},
            createdAt: Timestamp.fromMillis(parsed.budget.createdAtMs || Date.now()),
            updatedAt: Timestamp.fromMillis(parsed.budget.updatedAtMs || Date.now()),
          }
        : createDefaultGuestBudget(currentMonth);

    const accounts: AccountDocument[] =
      Array.isArray(parsed.accounts) && parsed.accounts.length > 0
        ? parsed.accounts.map((acc) => ({
            id: acc.id,
            name: acc.name,
            type: acc.type,
            balance: acc.balance ?? 0,
            balancePaise: acc.balancePaise ?? 0,
            createdAt: Timestamp.fromMillis(acc.createdAtMs || Date.now()),
          }))
        : createDefaultGuestAccounts();

    const goals: GoalDocument[] = Array.isArray(parsed.goals)
      ? parsed.goals.map((g) => ({
          id: g.id,
          name: g.name,
          targetAmount: g.targetAmount,
          targetAmountPaise: g.targetAmountPaise,
          currentAmount: g.currentAmount,
          currentAmountPaise: g.currentAmountPaise,
          category: g.category,
          isCompleted: g.isCompleted,
          ...(g.targetDateMs ? { targetDate: Timestamp.fromMillis(g.targetDateMs) } : {}),
          ...(g.color ? { color: g.color } : {}),
          ...(g.icon ? { icon: g.icon } : {}),
          createdBy: g.createdBy || GUEST_USER_ID,
          createdAt: Timestamp.fromMillis(g.createdAtMs || Date.now()),
          updatedAt: Timestamp.fromMillis(g.updatedAtMs || Date.now()),
        }))
      : [];

    const scheduledTransactions: ScheduledTransactionDocument[] = Array.isArray(parsed.scheduledTransactions)
      ? parsed.scheduledTransactions.map((s) => ({
          id: s.id,
          amount: s.amount,
          amountPaise: s.amountPaise,
          categoryId: s.categoryId,
          accountId: s.accountId,
          note: s.note ?? null,
          ...(s.payee !== undefined ? { payee: s.payee } : {}),
          ...(s.type ? { type: s.type } : {}),
          frequency: s.frequency,
          startDate: Timestamp.fromMillis(s.startDateMs || s.nextDueDateMs || Date.now()),
          nextDueDate: Timestamp.fromMillis(s.nextDueDateMs || Date.now()),
          isActive: s.isActive,
          createdBy: s.createdBy || GUEST_USER_ID,
          createdAt: Timestamp.fromMillis(s.createdAtMs || Date.now()),
          updatedAt: Timestamp.fromMillis(s.updatedAtMs || Date.now()),
        }))
      : [];

    const categories: CategoryDocument[] | null = Array.isArray(parsed.categories) && parsed.categories.length > 0
      ? parsed.categories.map((c, idx) => ({
          id: c.id,
          name: c.name,
          ...(c.emoji ? { emoji: c.emoji } : {}),
          ...(c.icon ? { icon: c.icon } : {}),
          color: c.color,
          isDefault: c.isDefault,
          ...(c.type ? { type: c.type } : {}),
          order: typeof c.order === 'number' ? c.order : idx,
          createdAt: Timestamp.fromMillis(c.createdAtMs || Date.now()),
        }))
      : null;

    const quickAddPresets: QuickAddPreset[] | null = Array.isArray(parsed.quickAddPresets)
      ? parsed.quickAddPresets
      : null;

    return { budget, accounts, goals, scheduledTransactions, categories, quickAddPresets };
  } catch {
    return {
      budget: createDefaultGuestBudget(currentMonth),
      accounts: createDefaultGuestAccounts(),
      goals: [],
      scheduledTransactions: [],
      categories: null,
      quickAddPresets: null,
    };
  }
}

export const createGuestUser = (): User => {
  return {
    uid: GUEST_USER_ID,
    email: 'Saved locally on this device',
    displayName: 'Guest',
    photoURL: null,
    emailVerified: true,
    isAnonymous: true,
    metadata: {
      creationTime: new Date().toISOString(),
      lastSignInTime: new Date().toISOString(),
    },
    providerData: [],
    refreshToken: '',
    tenantId: null,
    delete: async () => {},
    getIdToken: async () => 'local-guest-token',
    getIdTokenResult: async () => ({
      token: 'local-guest-token',
      claims: {},
      authTime: '',
      issuedAtTime: '',
      expirationTime: '',
      signInProvider: null,
      signInSecondFactor: null,
    }),
    reload: async () => {},
    toJSON: () => ({}),
    phoneNumber: null,
    providerId: 'local-guest',
  } as unknown as User;
};

export const activateGuestDemo = (store: AppStore): void => {
  const currentMonth = getCurrentMonthKey();
  const guestUser = createGuestUser();
  const snapshot = loadGuestWorkspaceSnapshot();

  store.setUser(guestUser);
  store.setHouseholdId(GUEST_HOUSEHOLD_ID);
  store.setOnboardingComplete(true);
  store.setAuthLoading(false);

  store.setBudget(snapshot.budget);
  store.setBudgetLoading(false);
  store.setAccounts(snapshot.accounts);
  store.setQuickAddPresets(snapshot.quickAddPresets ?? null);
  store.setSelectedMonth(currentMonth);

  if (typeof window !== 'undefined') {
    saveGuestWorkspaceSnapshot({
      budget: snapshot.budget,
      accounts: snapshot.accounts,
      goals: snapshot.goals,
      scheduledTransactions: snapshot.scheduledTransactions,
    });
    try {
      localStorage.setItem(GUEST_MODE_FLAG_KEY, 'true');
    } catch {
      // LocalStorage might be disabled in private browsing
    }
  }
};

export const exitGuestDemo = (store: AppStore): void => {
  if (typeof window !== 'undefined') {
    try {
      localStorage.removeItem(GUEST_MODE_FLAG_KEY);
    } catch {
      // ignore
    }
  }
  store.setUser(null);
  store.setHouseholdId(null);
  store.setOnboardingComplete(false);
  store.setBudget(null);
  store.setExpenses([]);
  store.setAccounts([]);
  store.setQuickAddPresets(null);
};
