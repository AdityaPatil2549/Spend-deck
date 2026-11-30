import { StateCreator } from 'zustand';
import type { AppStore } from './index';
import type { GoalDocument } from '@/types/firestore';
import { goalsColRef, goalDocRef } from '@/lib/firebase/firestore';
import { getDocs, addDoc, updateDoc, deleteDoc, Timestamp, query, orderBy } from 'firebase/firestore';
import { toPaise, addRupees } from '@/lib/money';
import { logger } from '@/lib/telemetry/logger';

export interface GoalsSlice {
  goals: GoalDocument[];
  isGoalsLoading: boolean;

  // Actions
  loadGoals: (householdId: string) => Promise<void>;
  addGoal: (goal: Omit<GoalDocument, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  updateGoal: (goalId: string, updates: Partial<GoalDocument>) => Promise<void>;
  deleteGoal: (goalId: string) => Promise<void>;
  contributeToGoal: (goalId: string, amount: number) => Promise<void>;
}

export const createGoalsSlice: StateCreator<
  AppStore,
  [['zustand/devtools', never]],
  [],
  GoalsSlice
> = (set, get) => ({
  goals: [],
  isGoalsLoading: false,

  loadGoals: async (householdId: string) => {
    if (!householdId) return;

    if (householdId === 'guest_demo_household') {
      const now = Timestamp.now();
      const mockGoals: GoalDocument[] = [
        {
          id: 'goal_laptop',
          name: 'New Coding Laptop (M3 Air)',
          targetAmount: 85000,
          currentAmount: 34000,
          category: 'education',
          isCompleted: false,
          createdBy: 'guest_demo_user',
          createdAt: now,
          updatedAt: now,
        },
        {
          id: 'goal_goa',
          name: 'Semester Break Goa Trip',
          targetAmount: 12000,
          currentAmount: 8500,
          category: 'travel',
          isCompleted: false,
          createdBy: 'guest_demo_user',
          createdAt: now,
          updatedAt: now,
        },
        {
          id: 'goal_emergency',
          name: 'Hostel Emergency Cash Buffer',
          targetAmount: 10000,
          currentAmount: 6000,
          category: 'emergency',
          isCompleted: false,
          createdBy: 'guest_demo_user',
          createdAt: now,
          updatedAt: now,
        },
      ];
      set({ goals: mockGoals, isGoalsLoading: false });
      return;
    }

    set({ isGoalsLoading: true });
    try {
      const q = query(goalsColRef(householdId), orderBy('createdAt', 'desc'));
      const snap = await getDocs(q);
      const goals: GoalDocument[] = snap.docs.map(doc => ({
        ...doc.data(),
        id: doc.id,
      }));
      set({ goals });
    } catch (error) {
      logger.error('Failed to load financial goals', error);
    } finally {
      set({ isGoalsLoading: false });
    }
  },

  addGoal: async (newGoalData) => {
    const householdId = get().householdId;
    if (!householdId) return;

    const now = Timestamp.now();
    const targetAmountPaise = toPaise(newGoalData.targetAmount);
    const currentAmountPaise = toPaise(newGoalData.currentAmount);

    if (householdId === 'guest_demo_household') {
      const createdGoal: GoalDocument = {
        id: `demo_goal_${Date.now()}`,
        ...newGoalData,
        targetAmountPaise,
        currentAmountPaise,
        createdAt: now,
        updatedAt: now,
      };
      set((state) => ({ goals: [createdGoal, ...state.goals] }));
      get().addToast({ type: 'success', message: `Goal "${newGoalData.name}" created!` });
      return;
    }

    try {
      const payload: Omit<GoalDocument, 'id'> = {
        ...newGoalData,
        targetAmountPaise,
        currentAmountPaise,
        createdAt: now,
        updatedAt: now,
      };

      const docRef = await addDoc(goalsColRef(householdId), payload as unknown as GoalDocument);
      const createdGoal: GoalDocument = {
        id: docRef.id,
        ...payload,
      };

      set((state) => ({
        goals: [createdGoal, ...state.goals],
      }));
      get().addToast({ type: 'success', message: `Goal "${newGoalData.name}" created!` });
    } catch (error) {
      logger.error('Failed to add goal', error);
      get().addToast({ type: 'error', message: 'Failed to create goal.' });
      throw error;
    }
  },

  updateGoal: async (goalId, updates) => {
    const householdId = get().householdId;
    if (!householdId) return;

    const previousGoals = get().goals;
    const enrichedUpdates: Partial<GoalDocument> = {
      ...updates,
      ...(typeof updates.currentAmount === 'number'
        ? { currentAmountPaise: toPaise(updates.currentAmount) }
        : {}),
      ...(typeof updates.targetAmount === 'number'
        ? { targetAmountPaise: toPaise(updates.targetAmount) }
        : {}),
    };

    // Optimistic update
    set((state) => ({
      goals: state.goals.map((g) =>
        g.id === goalId ? { ...g, ...enrichedUpdates, updatedAt: Timestamp.now() } : g
      ),
    }));

    if (householdId === 'guest_demo_household') return;

    try {
      await updateDoc(goalDocRef(householdId, goalId), {
        ...enrichedUpdates,
        updatedAt: Timestamp.now(),
      });
    } catch (error) {
      logger.error('Failed to update goal', error);
      set({ goals: previousGoals });
      get().addToast({ type: 'error', message: 'Failed to update goal.' });
      throw error;
    }
  },

  deleteGoal: async (goalId) => {
    const householdId = get().householdId;
    if (!householdId) return;

    const previousGoals = get().goals;

    // Optimistic removal
    set((state) => ({
      goals: state.goals.filter((g) => g.id !== goalId),
    }));

    if (householdId === 'guest_demo_household') {
      get().addToast({ type: 'info', message: 'Goal removed.' });
      return;
    }

    try {
      await deleteDoc(goalDocRef(householdId, goalId));
      get().addToast({ type: 'info', message: 'Goal removed.' });
    } catch (error) {
      logger.error('Failed to delete goal', error);
      set({ goals: previousGoals });
      get().addToast({ type: 'error', message: 'Failed to delete goal.' });
      throw error;
    }
  },

  contributeToGoal: async (goalId, amount) => {
    const householdId = get().householdId;
    if (!householdId || amount <= 0) return;

    const goal = get().goals.find((g) => g.id === goalId);
    if (!goal) return;

    const previousGoals = get().goals;
    const newAmount = addRupees(goal.currentAmount, amount);
    const newAmountPaise = toPaise(newAmount);
    const isCompleted = newAmount >= goal.targetAmount;

    // Optimistic update
    set((state) => ({
      goals: state.goals.map((g) =>
        g.id === goalId
          ? {
              ...g,
              currentAmount: newAmount,
              currentAmountPaise: newAmountPaise,
              isCompleted,
              updatedAt: Timestamp.now(),
            }
          : g
      ),
    }));

    if (householdId === 'guest_demo_household') {
      get().addToast({
        type: 'success',
        message: isCompleted ? `Goal "${goal.name}" completed!` : `Added ₹${amount} towards "${goal.name}"!`,
      });
      return;
    }

    try {
      await updateDoc(goalDocRef(householdId, goalId), {
        currentAmount: newAmount,
        currentAmountPaise: newAmountPaise,
        isCompleted,
        updatedAt: Timestamp.now(),
      });
      get().addToast({
        type: 'success',
        message: isCompleted ? `Goal "${goal.name}" completed!` : `Added ₹${amount} towards "${goal.name}"!`,
      });
    } catch (error) {
      logger.error('Failed to contribute to goal', error);
      set({ goals: previousGoals });
      get().addToast({ type: 'error', message: 'Failed to update contribution.' });
      throw error;
    }
  },
});
