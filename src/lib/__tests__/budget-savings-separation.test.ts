import { describe, expect, it, beforeEach, vi } from 'vitest';

const batchSetCalls: Array<{ ref: { path: string }; data: Record<string, unknown> }> = [];
const batchUpdateCalls: Array<{ ref: { path: string }; data: Record<string, unknown> }> = [];
const txSetCalls: Array<{ ref: { path: string }; data: Record<string, unknown> }> = [];
let mockTransactionDocData: Record<string, unknown> = { isDeleted: false, affectAccountBalance: false };

vi.mock('@/lib/firebase/index', () => ({
  db: { __isMockDb: true },
}));

vi.mock('@/lib/firebase/firestore', () => ({
  expensesColRef: (householdId: string) => ({ path: `households/${householdId}/expenses` }),
  expenseDocRef: (householdId: string, expenseId: string) => ({
    id: expenseId,
    path: `households/${householdId}/expenses/${expenseId}`,
  }),
  budgetDocRef: (householdId: string, month: string) => ({
    id: month,
    path: `households/${householdId}/budgets/${month}`,
  }),
}));

vi.mock('firebase/firestore', () => ({
  writeBatch: () => ({
    set: (ref: { path: string }, data: Record<string, unknown>) => {
      batchSetCalls.push({ ref, data });
    },
    update: (ref: { path: string }, data: Record<string, unknown>) => {
      batchUpdateCalls.push({ ref, data });
    },
    commit: async () => undefined,
  }),
  doc: (_target: unknown, ...segments: string[]) => ({
    id: segments.length > 0 ? segments[segments.length - 1] : 'auto_exp_1',
    path: segments.join('/'),
  }),
  serverTimestamp: () => 'SERVER_TS',
  increment: (n: number) => ({ __increment: n }),
  Timestamp: {
    now: () => ({ toMillis: () => 1700000000000, toDate: () => new Date(1700000000000) }),
    fromDate: (d: Date) => ({ toMillis: () => d.getTime(), toDate: () => d }),
  },
  query: vi.fn(),
  where: vi.fn(),
  orderBy: vi.fn(),
  limit: vi.fn(),
  getDocs: vi.fn(),
  runTransaction: async (
    _db: unknown,
    updater: (tx: {
      get: (ref: { path: string }) => Promise<{ exists: () => boolean; data: () => Record<string, unknown> }>;
      set: (ref: { path: string }, data: Record<string, unknown>) => void;
      update: (ref: { path: string }, data: Record<string, unknown>) => void;
    }) => Promise<void>
  ) => {
    const tx = {
      get: async () => ({
        exists: () => true,
        data: () => mockTransactionDocData,
      }),
      set: (ref: { path: string }, data: Record<string, unknown>) => {
        txSetCalls.push({ ref, data });
      },
      update: vi.fn(),
    };
    await updater(tx);
  },
}));

import {
  addExpense,
  editExpense,
  softDeleteExpense,
  restoreExpense,
} from '@/lib/expenses/index';
import { isMonthlyBudgetExpense, isFromSavingsExpense } from '@/lib/expenses/filters';
import { getTotalSavingsBalance, resolveSingleSavingsTargetId } from '@/lib/accounts/savings';

describe('Monthly Budget vs Savings Reserves separation', () => {
  beforeEach(() => {
    batchSetCalls.length = 0;
    batchUpdateCalls.length = 0;
    txSetCalls.length = 0;
    mockTransactionDocData = { isDeleted: false, affectAccountBalance: false };
  });

  it('keeps /accounts Savings Reserves untouched when logging a default Monthly Budget UPI/Cash expense', async () => {
    const created = await addExpense('hh_1', 'u_1', {
      amount: 250,
      categoryId: 'food',
      note: 'Lunch',
      date: '2026-12-03',
      accountId: 'bank',
      type: 'expense',
    });

    expect(created.accountId).toBe('bank');
    expect(created.affectAccountBalance).toBeUndefined();
    const accountWrites = batchSetCalls.filter((c) => c.ref.path.includes('/accounts/'));
    const budgetWrites = batchSetCalls.filter((c) => c.ref.path.includes('/budgets/'));
    expect(accountWrites).toHaveLength(0);
    expect(budgetWrites).toHaveLength(1);
  });

  it('updates /accounts Savings Reserve only when affectAccountBalance is explicitly true', async () => {
    const created = await addExpense('hh_1', 'u_1', {
      amount: 1200,
      categoryId: 'rent',
      note: 'Hostel',
      date: '2026-12-03',
      accountId: 'cash',
      type: 'expense',
      affectAccountBalance: true,
    });

    expect(created.affectAccountBalance).toBe(true);
    const accountWrites = batchSetCalls.filter((c) => c.ref.path.includes('/accounts/'));
    expect(accountWrites).toHaveLength(1);
    expect(accountWrites[0].ref.path).toBe('households/hh_1/accounts/cash');
    expect(accountWrites[0].data.balance).toEqual({ __increment: -1200 });
  });

  it('reverses old reserve deduction when editExpense switches affectAccountBalance from true to false', async () => {
    await editExpense(
      'hh_1',
      {
        id: 'exp_1',
        amount: 500,
        categoryId: 'food',
        note: 'Dinner',
        date: '2026-12-03',
        accountId: 'bank',
        type: 'expense',
        affectAccountBalance: false,
      },
      500,
      '2026-12',
      'expense',
      'bank',
      true
    );

    const accountWrites = batchSetCalls.filter((c) => c.ref.path.includes('/accounts/'));
    expect(accountWrites).toHaveLength(1);
    expect(accountWrites[0].ref.path).toBe('households/hh_1/accounts/bank');
    expect(accountWrites[0].data.balance).toEqual({ __increment: 500 });
  });

  it('leaves Savings Reserve untouched on softDelete and restore when affectAccountBalance is false', async () => {
    mockTransactionDocData = { isDeleted: false, affectAccountBalance: false };
    await softDeleteExpense('hh_1', 'exp_2', 300, '2026-12', 'expense', 'cash', false);
    expect(txSetCalls.filter((c) => c.ref.path.includes('/accounts/'))).toHaveLength(0);

    txSetCalls.length = 0;
    mockTransactionDocData = { isDeleted: true, affectAccountBalance: false };
    await restoreExpense('hh_1', 'exp_2', 300, '2026-12', 'expense', 'cash', false);
    expect(txSetCalls.filter((c) => c.ref.path.includes('/accounts/'))).toHaveLength(0);
  });

  it('reverses and reapplies Savings Reserve on softDelete and restore when affectAccountBalance is true', async () => {
    mockTransactionDocData = { isDeleted: false, affectAccountBalance: true };
    await softDeleteExpense('hh_1', 'exp_3', 300, '2026-12', 'expense', 'bank', true);
    const deleteAccWrites = txSetCalls.filter((c) => c.ref.path.includes('/accounts/'));
    expect(deleteAccWrites).toHaveLength(1);
    expect(deleteAccWrites[0].data.balance).toEqual({ __increment: 300 });

    txSetCalls.length = 0;
    mockTransactionDocData = { isDeleted: true, affectAccountBalance: true };
    await restoreExpense('hh_1', 'exp_3', 300, '2026-12', 'expense', 'bank', true);
    const restoreAccWrites = txSetCalls.filter((c) => c.ref.path.includes('/accounts/'));
    expect(restoreAccWrites).toHaveLength(1);
    expect(restoreAccWrites[0].data.balance).toEqual({ __increment: -300 });
  });

  it('logs fromSavings spends to Activity and deducts Savings Reserve without touching Monthly Budget', async () => {
    const created = await addExpense('hh_1', 'u_1', {
      amount: 500,
      categoryId: 'food',
      note: 'Bought jacket from savings',
      date: '2026-12-07',
      accountId: 'savings',
      type: 'expense',
      affectAccountBalance: true,
      fromSavings: true,
    });

    expect(created.fromSavings).toBe(true);
    expect(created.affectAccountBalance).toBe(true);

    // Must NOT modify /budgets/ (Monthly Budget stays untouched)
    const budgetWrites = batchSetCalls.filter((c) => c.ref.path.includes('/budgets/'));
    expect(budgetWrites).toHaveLength(0);

    // Must deduct from /accounts/savings
    const accountWrites = batchSetCalls.filter((c) => c.ref.path.includes('/accounts/'));
    expect(accountWrites).toHaveLength(1);
    expect(accountWrites[0].ref.path).toBe('households/hh_1/accounts/savings');
    expect(accountWrites[0].data.balance).toEqual({ __increment: -500 });
  });

  it('skips Monthly Budget adjustments when soft-deleting or restoring a fromSavings expense', async () => {
    mockTransactionDocData = { isDeleted: false, affectAccountBalance: true, fromSavings: true };
    await softDeleteExpense('hh_1', 'exp_sav_1', 500, '2026-12', 'expense', 'savings', true, true);
    expect(txSetCalls.filter((c) => c.ref.path.includes('/budgets/'))).toHaveLength(0);
    const deleteAccWrites = txSetCalls.filter((c) => c.ref.path.includes('/accounts/'));
    expect(deleteAccWrites).toHaveLength(1);
    expect(deleteAccWrites[0].data.balance).toEqual({ __increment: 500 });

    txSetCalls.length = 0;
    mockTransactionDocData = { isDeleted: true, affectAccountBalance: true, fromSavings: true };
    await restoreExpense('hh_1', 'exp_sav_1', 500, '2026-12', 'expense', 'savings', true, true);
    expect(txSetCalls.filter((c) => c.ref.path.includes('/budgets/'))).toHaveLength(0);
    const restoreAccWrites = txSetCalls.filter((c) => c.ref.path.includes('/accounts/'));
    expect(restoreAccWrites).toHaveLength(1);
    expect(restoreAccWrites[0].data.balance).toEqual({ __increment: -500 });
  });

  it('filters fromSavings expenses out of Monthly Budget totals and resolves savings targets accurately', () => {
    expect(isMonthlyBudgetExpense({ isDeleted: false, type: 'expense' })).toBe(true);
    expect(isMonthlyBudgetExpense({ isDeleted: false, type: 'expense', fromSavings: true })).toBe(false);
    expect(isMonthlyBudgetExpense({ isDeleted: false, type: 'income' })).toBe(false);
    expect(isFromSavingsExpense({ isDeleted: false, fromSavings: true })).toBe(true);
    expect(isFromSavingsExpense({ isDeleted: true, fromSavings: true })).toBe(false);

    const accounts = [
      { id: 'bank', balance: 2000 },
      { id: 'cash', balance: 2270 },
    ];
    expect(getTotalSavingsBalance(accounts)).toBe(4270);
    expect(resolveSingleSavingsTargetId(accounts, 1500)).toBe('cash');
    expect(resolveSingleSavingsTargetId(accounts, 3000)).toBeNull();
  });

  it('reuses input.clientId as canonical Firestore document ID to avoid duplicate expenses', async () => {
    const created = await addExpense('hh_1', 'u_1', {
      amount: 95,
      categoryId: 'food',
      note: 'Tea',
      date: '2026-12-16',
      accountId: 'cash',
      type: 'expense',
      clientId: 'local_client_123',
    });
    expect(created.id).toBe('local_client_123');
  });
});
