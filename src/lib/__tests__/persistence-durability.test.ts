import { describe, expect, it, beforeEach, vi } from 'vitest';
import { Timestamp } from 'firebase/firestore';

vi.mock('@/lib/firebase/index', () => ({
  db: {},
  auth: {},
}));

import {
  GUEST_USER_ID,
  loadGuestSplitData,
  loadGuestWorkspaceSnapshot,
  saveGuestSplitData,
  saveGuestWorkspaceSnapshot,
} from '@/lib/demo/guestData';
import {
  DEFAULT_QUICK_ADD_PRESETS,
  readCachedUserProfile,
  updateQuickAddPresets,
  writeCachedUserProfile,
} from '@/lib/user/index';

class MemoryLocalStorage {
  private store = new Map<string, string>();
  get length() {
    return this.store.size;
  }
  clear() {
    this.store.clear();
  }
  getItem(key: string) {
    return this.store.has(key) ? this.store.get(key)! : null;
  }
  setItem(key: string, value: string) {
    this.store.set(key, String(value));
  }
  removeItem(key: string) {
    this.store.delete(key);
  }
  key(index: number) {
    return Array.from(this.store.keys())[index] ?? null;
  }
}

describe('Cross-update Local & Cloud Persistence Durability', () => {
  beforeEach(() => {
    const storage = new MemoryLocalStorage();
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage: storage },
      configurable: true,
    });
    Object.defineProperty(globalThis, 'localStorage', {
      value: storage,
      configurable: true,
    });
  });

  it('preserves existing guest categories, quickAddPresets, and goals during partial budget/account updates', async () => {
    const now = Timestamp.now();
    await updateQuickAddPresets(GUEST_USER_ID, [
      ...DEFAULT_QUICK_ADD_PRESETS,
      { id: 'custom-1', amount: 45, categoryId: 'transport', note: 'Auto', icon: 'BusFront', color: '#3b82f6' },
    ]);

    saveGuestWorkspaceSnapshot({
      categories: [
        {
          id: 'cat-gym',
          name: 'Gym Club',
          icon: 'Dumbbell',
          color: '#10b981',
          isDefault: false,
          type: 'expense',
          order: 0,
          createdAt: now,
        },
      ],
      goals: [
        {
          id: 'goal-1',
          name: 'Emergency Fund',
          targetAmount: 10000,
          currentAmount: 2500,
          isCompleted: false,
          createdBy: GUEST_USER_ID,
          createdAt: now,
          updatedAt: now,
        },
      ],
    });

    const currentMonth = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;
    saveGuestWorkspaceSnapshot({
      budget: {
        id: currentMonth,
        budgetAmount: 15000,
        totalSpent: 450,
        categoryBudgets: { food: 4000 },
        createdAt: now,
        updatedAt: now,
      },
    });

    const loaded = loadGuestWorkspaceSnapshot();
    expect(loaded.budget.budgetAmount).toBe(15000);
    expect(loaded.budget.totalSpent).toBe(450);
    expect(loaded.categories?.map((c) => c.name)).toContain('Gym Club');
    expect(loaded.goals).toHaveLength(1);
    expect(loaded.quickAddPresets?.some((p) => p.note === 'Auto')).toBe(true);
  });

  it('carries forward monthly budget limits & category caps across month rollover without losing prior configuration', () => {
    const now = Timestamp.now();
    saveGuestWorkspaceSnapshot({
      budget: {
        id: '1999-01',
        budgetAmount: 18000,
        budgetAmountPaise: 1800000,
        totalSpent: 9500,
        totalSpentPaise: 950000,
        categoryBudgets: { food: 5000, transport: 2500 },
        createdAt: now,
        updatedAt: now,
      },
    });

    const rolled = loadGuestWorkspaceSnapshot();
    expect(rolled.budget.id).not.toBe('1999-01');
    expect(rolled.budget.budgetAmount).toBe(18000);
    expect(rolled.budget.categoryBudgets).toEqual({ food: 5000, transport: 2500 });
    expect(rolled.budget.totalSpent).toBe(0);
  });

  it('persists guest split groups and split expenses cleanly across reloads', () => {
    const now = Timestamp.now();
    saveGuestSplitData({
      splitGroups: [
        {
          id: 'grp-flat',
          name: 'Flat 302',
          emoji: 'Home',
          simplifyDebts: true,
          members: [
            { id: 'me', name: 'You', isSelf: true },
            { id: 'r1', name: 'Rohan' },
          ],
          createdBy: GUEST_USER_ID,
          createdAt: now,
          updatedAt: now,
        },
      ],
      splitExpenses: [
        {
          id: 'exp-wifi',
          groupId: 'grp-flat',
          description: 'Broadband',
          totalPaise: 100000,
          paidById: 'me',
          paidByName: 'You',
          mode: 'equal',
          allocations: [
            { memberId: 'me', amountPaise: 50000 },
            { memberId: 'r1', amountPaise: 50000 },
          ],
          isDeleted: false,
          createdBy: GUEST_USER_ID,
          createdAt: now,
          updatedAt: now,
        },
      ],
    });

    const loaded = loadGuestSplitData();
    expect(loaded.splitGroups).toHaveLength(1);
    expect(loaded.splitGroups[0].name).toBe('Flat 302');
    expect(loaded.splitExpenses).toHaveLength(1);
    expect(loaded.splitExpenses[0].description).toBe('Broadband');
  });

  it('preserves cloud user profile metadata and custom presets in offline local cache', () => {
    writeCachedUserProfile('uid-cloud-1', {
      onboardingComplete: true,
      householdId: 'hh-shared-99',
      quickAddPresets: [
        { id: 'p1', amount: 80, categoryId: 'coffee', note: 'Cold Brew' },
      ],
    });

    // Partial patch must keep previous householdId & presets
    writeCachedUserProfile('uid-cloud-1', { photoURL: 'https://example.com/avatar.png' });

    const cached = readCachedUserProfile('uid-cloud-1');
    expect(cached?.onboardingComplete).toBe(true);
    expect(cached?.householdId).toBe('hh-shared-99');
    expect(cached?.quickAddPresets).toHaveLength(1);
    expect(cached?.photoURL).toBe('https://example.com/avatar.png');
  });
});
