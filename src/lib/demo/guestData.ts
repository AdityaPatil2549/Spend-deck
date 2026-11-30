import { Timestamp } from 'firebase/firestore';
import type { User } from 'firebase/auth';
import type { AppStore } from '@/store';
import type { ExpenseDocument, BudgetDocument, AccountDocument } from '@/types/firestore';

export const GUEST_USER_ID = 'guest_demo_user';
export const GUEST_HOUSEHOLD_ID = 'guest_demo_household';

export const createGuestUser = (): User => {
  return {
    uid: GUEST_USER_ID,
    email: 'alex.campus@spenddeck.demo',
    displayName: 'Alex Sharma',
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
    getIdToken: async () => 'demo-token',
    getIdTokenResult: async () => ({
      token: 'demo-token',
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
    providerId: 'demo',
  } as unknown as User;
};

export const activateGuestDemo = (store: AppStore): void => {
  const now = new Date();
  const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  
  const guestUser = createGuestUser();

  const mockBudget: BudgetDocument = {
    id: currentMonth,
    budgetAmount: 8000,
    budgetAmountPaise: 800000,
    totalSpent: 1445,
    totalSpentPaise: 144500,
    totalIncome: 10000,
    totalIncomePaise: 1000000,
    categoryBudgets: {
      food: 3500,
      groceries: 2000,
      transport: 1000,
      recharge: 1500,
    },
    createdAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
  };

  const mockAccounts: AccountDocument[] = [
    {
      id: 'bank',
      name: 'UPI',
      type: 'bank',
      balance: 6230,
      balancePaise: 623000,
      createdAt: Timestamp.now(),
    },
    {
      id: 'cash',
      name: 'Cash',
      type: 'cash',
      balance: 350,
      balancePaise: 35000,
      createdAt: Timestamp.now(),
    },
  ];

  const mockExpenses: ExpenseDocument[] = [
    {
      id: 'demo_exp_1',
      amount: 45,
      amountPaise: 4500,
      categoryId: 'snacks',
      note: 'Chai & bun maska at Canteen',
      date: Timestamp.fromDate(new Date(now.getTime() - 2 * 3600 * 1000)),
      month: currentMonth,
      isDeleted: false,
      type: 'expense',
      createdAt: Timestamp.now(),
      createdBy: GUEST_USER_ID,
      accountId: 'bank',
    },
    {
      id: 'demo_exp_2',
      amount: 420,
      amountPaise: 42000,
      categoryId: 'groceries',
      note: 'Hostel snacks & milk via Blinkit',
      date: Timestamp.fromDate(new Date(now.getTime() - 24 * 3600 * 1000)),
      month: currentMonth,
      isDeleted: false,
      type: 'expense',
      createdAt: Timestamp.now(),
      createdBy: GUEST_USER_ID,
      accountId: 'bank',
    },
    {
      id: 'demo_exp_3',
      amount: 350,
      amountPaise: 35000,
      categoryId: 'recharge',
      note: 'Flat Wi-Fi split (with Rohan & Aarav)',
      date: Timestamp.fromDate(new Date(now.getTime() - 2 * 24 * 3600 * 1000)),
      month: currentMonth,
      isDeleted: false,
      type: 'expense',
      createdAt: Timestamp.now(),
      createdBy: GUEST_USER_ID,
      accountId: 'bank',
    },
    {
      id: 'demo_exp_4',
      amount: 290,
      amountPaise: 29000,
      categoryId: 'food',
      note: 'Swiggy biryani dinner with roommates',
      date: Timestamp.fromDate(new Date(now.getTime() - 3 * 24 * 3600 * 1000)),
      month: currentMonth,
      isDeleted: false,
      type: 'expense',
      createdAt: Timestamp.now(),
      createdBy: GUEST_USER_ID,
      accountId: 'bank',
    },
    {
      id: 'demo_exp_5',
      amount: 200,
      amountPaise: 20000,
      categoryId: 'transport',
      note: 'Metro card top-up for college commute',
      date: Timestamp.fromDate(new Date(now.getTime() - 4 * 24 * 3600 * 1000)),
      month: currentMonth,
      isDeleted: false,
      type: 'expense',
      createdAt: Timestamp.now(),
      createdBy: GUEST_USER_ID,
      accountId: 'bank',
    },
    {
      id: 'demo_exp_6',
      amount: 140,
      amountPaise: 14000,
      categoryId: 'books',
      note: 'Lab manual printouts & practical file',
      date: Timestamp.fromDate(new Date(now.getTime() - 5 * 24 * 3600 * 1000)),
      month: currentMonth,
      isDeleted: false,
      type: 'expense',
      createdAt: Timestamp.now(),
      createdBy: GUEST_USER_ID,
      accountId: 'cash',
    },
  ];

  // Set all states in the store
  store.setUser(guestUser);
  store.setHouseholdId(GUEST_HOUSEHOLD_ID);
  store.setOnboardingComplete(true);
  store.setAuthLoading(false);

  store.setBudget(mockBudget);
  store.setBudgetLoading(false);

  store.setAccounts(mockAccounts);
  
  store.setExpenses(mockExpenses);
  store.setExpensesLoading(false);
  store.setSelectedMonth(currentMonth);

  // Persist guest mode so browser reloads and hard navigation retain sandbox state
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem('spendwise_guest_mode', 'true');
    } catch {
      // LocalStorage might be disabled in private browsing
    }
  }
};

export const exitGuestDemo = (store: AppStore): void => {
  if (typeof window !== 'undefined') {
    try {
      localStorage.removeItem('spendwise_guest_mode');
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
};
