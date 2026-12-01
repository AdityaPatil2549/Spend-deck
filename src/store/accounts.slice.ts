import { StateCreator } from 'zustand';
import type { AppStore } from './index';
import type { AccountDocument } from '@/types/firestore';
import { getAccounts, normalizeAccounts } from '@/lib/accounts';
import { addRupees, toSignedPaise } from '@/lib/money';
import { logger } from '@/lib/telemetry/logger';
import { GUEST_HOUSEHOLD_ID, saveGuestWorkspaceSnapshot } from '@/lib/demo/guestData';

export interface AccountsSlice {
  accounts: AccountDocument[];
  isAccountsLoading: boolean;
  
  // Actions
  loadAccounts: (householdId: string) => Promise<void>;
  setAccounts: (accounts: AccountDocument[]) => void;
  updateAccountInStore: (accountId: string, amountChange: number) => void;
}

export const createAccountsSlice: StateCreator<
  AppStore,
  [['zustand/devtools', never]],
  [],
  AccountsSlice
> = (set, get) => ({
  accounts: [],
  isAccountsLoading: false,

  loadAccounts: async (householdId: string) => {
    set({ isAccountsLoading: true });
    try {
      const accounts = await getAccounts(householdId);
      set({ accounts: normalizeAccounts(accounts) });
    } catch (error) {
      logger.error('Failed to load accounts', error);
    } finally {
      set({ isAccountsLoading: false });
    }
  },

  setAccounts: (accounts: AccountDocument[]) => {
    const normalized = normalizeAccounts(accounts);
    set({ accounts: normalized });
    if (get().householdId === GUEST_HOUSEHOLD_ID) {
      saveGuestWorkspaceSnapshot({ accounts: normalized });
    }
  },

  updateAccountInStore: (accountId: string, amountChange: number) => {
    set((state) => {
      const nextAccounts = state.accounts.map((acc) => {
        if (acc.id !== accountId) return acc;
        const nextBalance = addRupees(acc.balance, amountChange);
        return {
          ...acc,
          balance: nextBalance,
          balancePaise: toSignedPaise(nextBalance),
        };
      });
      if (state.householdId === GUEST_HOUSEHOLD_ID) {
        saveGuestWorkspaceSnapshot({ accounts: nextAccounts });
      }
      return { accounts: nextAccounts };
    });
  }
});
