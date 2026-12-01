import type { StateCreator } from 'zustand';
import type { AppStore } from './index';
import type { ScheduledTransactionDocument } from '@/types/firestore';
import { getScheduledTransactions } from '@/lib/scheduled';
import {
  GUEST_HOUSEHOLD_ID,
  loadGuestWorkspaceSnapshot,
  saveGuestWorkspaceSnapshot,
} from '@/lib/demo/guestData';

export interface ScheduledSlice {
  scheduledTransactions: ScheduledTransactionDocument[];
  isScheduledLoading: boolean;
  fetchScheduledTransactions: (householdId: string) => Promise<void>;
  addScheduledOptimistic: (transaction: ScheduledTransactionDocument) => void;
  updateScheduledOptimistic: (transaction: ScheduledTransactionDocument) => void;
  removeScheduledOptimistic: (id: string) => void;
}

export const createScheduledSlice: StateCreator<AppStore, [], [], ScheduledSlice> = (set, get) => ({
  scheduledTransactions: [],
  isScheduledLoading: false,

  fetchScheduledTransactions: async (householdId) => {
    if (!householdId) {
      set({ scheduledTransactions: [], isScheduledLoading: false });
      return;
    }
    if (householdId === GUEST_HOUSEHOLD_ID) {
      const { scheduledTransactions } = loadGuestWorkspaceSnapshot();
      set({ scheduledTransactions, isScheduledLoading: false });
      return;
    }
    set({ isScheduledLoading: true });
    try {
      const data = await getScheduledTransactions(householdId);
      set({ scheduledTransactions: data });
    } catch (error) {
      console.error('Error fetching scheduled transactions:', error);
    } finally {
      set({ isScheduledLoading: false });
    }
  },

  addScheduledOptimistic: (transaction) =>
    set((state) => {
      const next = [...state.scheduledTransactions, transaction];
      if (get().householdId === GUEST_HOUSEHOLD_ID) {
        saveGuestWorkspaceSnapshot({ scheduledTransactions: next });
      }
      return { scheduledTransactions: next };
    }),

  updateScheduledOptimistic: (transaction) =>
    set((state) => {
      const next = state.scheduledTransactions.map((t) =>
        t.id === transaction.id ? transaction : t
      );
      if (get().householdId === GUEST_HOUSEHOLD_ID) {
        saveGuestWorkspaceSnapshot({ scheduledTransactions: next });
      }
      return { scheduledTransactions: next };
    }),

  removeScheduledOptimistic: (id) =>
    set((state) => {
      const next = state.scheduledTransactions.filter((t) => t.id !== id);
      if (get().householdId === GUEST_HOUSEHOLD_ID) {
        saveGuestWorkspaceSnapshot({ scheduledTransactions: next });
      }
      return { scheduledTransactions: next };
    }),
});
