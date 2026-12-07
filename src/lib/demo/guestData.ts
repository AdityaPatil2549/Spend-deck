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
  SplitExpenseDocument,
  SplitGroupDocument,
} from '@/types/firestore';

export const GUEST_USER_ID = 'guest_demo_user';
export const GUEST_HOUSEHOLD_ID = 'guest_demo_household';
export const GUEST_MODE_FLAG_KEY = 'spendwise_guest_mode';
const GUEST_WORKSPACE_STORAGE_KEY = 'spenddeck_guest_workspace_v1';

interface SerializedAccount {
  id: string;
  name: string;
  type: 'cash' | 'bank' | 'credit' | 'savings';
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

interface SerializedSplitGroup {
  id: string;
  name: string;
  emoji?: string;
  isDirect?: boolean;
  simplifyDebts: boolean;
  members: SplitGroupDocument['members'];
  createdBy: string;
  createdAtMs: number;
  updatedAtMs: number;
}

interface SerializedSplitExpense {
  id: string;
  groupId: string;
  description: string;
  totalPaise: number;
  paidById: string;
  paidByName: string;
  mode: SplitExpenseDocument['mode'];
  allocations: SplitExpenseDocument['allocations'];
  categoryId?: string;
  isSettlement?: boolean;
  isDeleted?: boolean;
  createdBy: string;
  createdAtMs: number;
  updatedAtMs: number;
}

interface GuestWorkspaceSnapshot {
  budget: SerializedBudget | null;
  budgetsByMonth?: Record<string, SerializedBudget>;
  accounts: SerializedAccount[];
  goals: SerializedGoal[];
  scheduledTransactions: SerializedScheduled[];
  categories?: SerializedCategory[];
  quickAddPresets?: QuickAddPreset[] | null;
  splitGroups?: SerializedSplitGroup[];
  splitExpenses?: SerializedSplitExpense[];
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
      if (partial.budget) {
        const serializedBudget: SerializedBudget = {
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
        };
        existing.budget = serializedBudget;
        existing.budgetsByMonth = {
          ...(existing.budgetsByMonth || {}),
          [partial.budget.id]: serializedBudget,
        };
      } else {
        existing.budget = null;
      }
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
    const savedMonthBudget =
      (parsed.budgetsByMonth && parsed.budgetsByMonth[currentMonth]) ||
      (parsed.budget && parsed.budget.id === currentMonth ? parsed.budget : null);

    let budget: BudgetDocument;
    if (savedMonthBudget) {
      budget = {
        id: savedMonthBudget.id,
        budgetAmount: savedMonthBudget.budgetAmount ?? 0,
        budgetAmountPaise: savedMonthBudget.budgetAmountPaise ?? 0,
        totalSpent: savedMonthBudget.totalSpent ?? 0,
        totalSpentPaise: savedMonthBudget.totalSpentPaise ?? 0,
        totalIncome: savedMonthBudget.totalIncome ?? 0,
        totalIncomePaise: savedMonthBudget.totalIncomePaise ?? 0,
        categoryBudgets: savedMonthBudget.categoryBudgets ?? {},
        createdAt: Timestamp.fromMillis(savedMonthBudget.createdAtMs || Date.now()),
        updatedAt: Timestamp.fromMillis(savedMonthBudget.updatedAtMs || Date.now()),
      };
    } else {
      // Carry forward monthly budget target & category caps cleanly on month rollover
      const carrySource = parsed.budget || null;
      const now = Timestamp.now();
      budget = {
        ...createDefaultGuestBudget(currentMonth),
        ...(carrySource
          ? {
              budgetAmount: carrySource.budgetAmount ?? 0,
              budgetAmountPaise: carrySource.budgetAmountPaise ?? 0,
              categoryBudgets: carrySource.categoryBudgets ?? {},
              createdAt: now,
              updatedAt: now,
            }
          : {}),
      };
    }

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

export function loadGuestSplitData(): {
  splitGroups: SplitGroupDocument[];
  splitExpenses: SplitExpenseDocument[];
} {
  if (typeof window === 'undefined') {
    return { splitGroups: [], splitExpenses: [] };
  }
  try {
    const raw = localStorage.getItem(GUEST_WORKSPACE_STORAGE_KEY);
    if (!raw) return { splitGroups: [], splitExpenses: [] };
    const parsed = JSON.parse(raw) as Partial<GuestWorkspaceSnapshot>;

    const splitGroups: SplitGroupDocument[] = Array.isArray(parsed.splitGroups)
      ? parsed.splitGroups.map((g) => ({
          id: g.id,
          name: g.name,
          ...(g.emoji ? { emoji: g.emoji } : {}),
          ...(g.isDirect !== undefined ? { isDirect: g.isDirect } : {}),
          simplifyDebts: g.simplifyDebts ?? true,
          members: g.members || [],
          createdBy: g.createdBy || GUEST_USER_ID,
          createdAt: Timestamp.fromMillis(g.createdAtMs || Date.now()),
          updatedAt: Timestamp.fromMillis(g.updatedAtMs || Date.now()),
        }))
      : [];

    const splitExpenses: SplitExpenseDocument[] = Array.isArray(parsed.splitExpenses)
      ? parsed.splitExpenses.map((e) => ({
          id: e.id,
          groupId: e.groupId,
          description: e.description,
          totalPaise: e.totalPaise,
          paidById: e.paidById,
          paidByName: e.paidByName,
          mode: e.mode,
          allocations: e.allocations || [],
          ...(e.categoryId ? { categoryId: e.categoryId } : {}),
          isSettlement: !!e.isSettlement,
          isDeleted: !!e.isDeleted,
          createdBy: e.createdBy || GUEST_USER_ID,
          createdAt: Timestamp.fromMillis(e.createdAtMs || Date.now()),
          updatedAt: Timestamp.fromMillis(e.updatedAtMs || Date.now()),
        }))
      : [];

    return { splitGroups, splitExpenses };
  } catch {
    return { splitGroups: [], splitExpenses: [] };
  }
}

export function saveGuestSplitData(partial: {
  splitGroups?: SplitGroupDocument[];
  splitExpenses?: SplitExpenseDocument[];
}): void {
  if (typeof window === 'undefined') return;
  try {
    const existingRaw = localStorage.getItem(GUEST_WORKSPACE_STORAGE_KEY);
    const existing: GuestWorkspaceSnapshot = existingRaw
      ? (JSON.parse(existingRaw) as GuestWorkspaceSnapshot)
      : { budget: null, accounts: [], goals: [], scheduledTransactions: [] };

    if (partial.splitGroups !== undefined) {
      existing.splitGroups = partial.splitGroups.map((g) => ({
        id: g.id,
        name: g.name,
        ...(g.emoji ? { emoji: g.emoji } : {}),
        ...(g.isDirect !== undefined ? { isDirect: g.isDirect } : {}),
        simplifyDebts: g.simplifyDebts,
        members: g.members,
        createdBy: g.createdBy,
        createdAtMs: toMillisSafe(g.createdAt),
        updatedAtMs: toMillisSafe(g.updatedAt),
      }));
    }

    if (partial.splitExpenses !== undefined) {
      existing.splitExpenses = partial.splitExpenses.map((e) => ({
        id: e.id,
        groupId: e.groupId,
        description: e.description,
        totalPaise: e.totalPaise,
        paidById: e.paidById,
        paidByName: e.paidByName,
        mode: e.mode,
        allocations: e.allocations,
        ...(e.categoryId ? { categoryId: e.categoryId } : {}),
        ...(e.isSettlement !== undefined ? { isSettlement: e.isSettlement } : {}),
        ...(e.isDeleted !== undefined ? { isDeleted: e.isDeleted } : {}),
        createdBy: e.createdBy,
        createdAtMs: toMillisSafe(e.createdAt),
        updatedAtMs: toMillisSafe(e.updatedAt),
      }));
    }

    localStorage.setItem(GUEST_WORKSPACE_STORAGE_KEY, JSON.stringify(existing));
  } catch {
    // ignore storage errors
  }
}
