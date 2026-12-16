import { StateCreator } from 'zustand';
import { Timestamp } from 'firebase/firestore';
import type { AppStore } from './index';
import type { AccountDocument } from '@/types/firestore';
import { getAccounts, normalizeAccounts } from '@/lib/accounts';
import { readCachedAccounts, writeCachedAccounts } from '@/lib/accounts/cache';
import { DEFAULT_SAVINGS_ACCOUNT_ID } from '@/lib/accounts/savings';
import { isNetworkOnline, hasPendingAccountMutation } from '@/lib/sync/outboxWorker';
import { withTimeout } from '@/lib/utils/async';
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
    const cached = householdId !== GUEST_HOUSEHOLD_ID ? readCachedAccounts(householdId) : null;
    if (cached && cached.length > 0 && get().accounts.length === 0) {
      set({ accounts: normalizeAccounts(cached) });
    }

    if (householdId !== GUEST_HOUSEHOLD_ID && !isNetworkOnline()) {
      set({ isAccountsLoading: false });
      return;
    }

    set({ isAccountsLoading: true });
    try {
      const pendingAccountOps =
        householdId !== GUEST_HOUSEHOLD_ID ? await hasPendingAccountMutation(householdId) : false;
      const accounts = await withTimeout(
        getAccounts(householdId, { throwOnError: true }),
        8_000,
        'Accounts load timed out'
      );
      if (pendingAccountOps && cached && cached.length > 0) {
        return;
      }
      const normalized = normalizeAccounts(accounts);
      set({ accounts: normalized });
      if (householdId !== GUEST_HOUSEHOLD_ID) {
        writeCachedAccounts(householdId, normalized);
      }
    } catch (error) {
      logger.error('Failed to load accounts', error);
      if (cached && cached.length > 0) {
        set({ accounts: normalizeAccounts(cached) });
      }
    } finally {
      set({ isAccountsLoading: false });
    }
  },

  setAccounts: (accounts: AccountDocument[]) => {
    const normalized = normalizeAccounts(accounts);
    set({ accounts: normalized });
    const hid = get().householdId;
    if (hid === GUEST_HOUSEHOLD_ID) {
      saveGuestWorkspaceSnapshot({ accounts: normalized });
    } else if (hid) {
      writeCachedAccounts(hid, normalized);
    }
  },

  updateAccountInStore: (accountId: string, amountChange: number) => {
    set((state) => {
      const exists = state.accounts.some((acc) => acc.id === accountId);
      const nextAccounts = exists
        ? state.accounts.map((acc) => {
            if (acc.id !== accountId) return acc;
            const nextBalance = addRupees(acc.balance, amountChange);
            return {
              ...acc,
              balance: nextBalance,
              balancePaise: toSignedPaise(nextBalance),
            };
          })
        : [
            ...state.accounts,
            {
              id: accountId,
              name:
                accountId === DEFAULT_SAVINGS_ACCOUNT_ID
                  ? 'Savings'
                  : accountId === 'bank'
                    ? 'UPI'
                    : accountId === 'cash'
                      ? 'Cash'
                      : accountId,
              type:
                accountId === DEFAULT_SAVINGS_ACCOUNT_ID
                  ? ('savings' as const)
                  : accountId === 'cash'
                    ? ('cash' as const)
                    : ('bank' as const),
              balance: amountChange,
              balancePaise: toSignedPaise(amountChange),
              createdAt: Timestamp.now(),
            },
          ];
      if (state.householdId === GUEST_HOUSEHOLD_ID) {
        saveGuestWorkspaceSnapshot({ accounts: nextAccounts });
      } else if (state.householdId) {
        writeCachedAccounts(state.householdId, normalizeAccounts(nextAccounts));
      }
      return { accounts: nextAccounts };
    });
  }
});
