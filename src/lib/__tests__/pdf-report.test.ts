import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Timestamp } from 'firebase/firestore';
import type { ExpenseDocument } from '@/types/firestore';

const mockDocTextCalls: string[] = [];
const mockRectCalls: unknown[][] = [];
const mockAutoTableCalls: Array<{ head?: unknown[]; body?: unknown[][]; showHead?: string }> = [];
const mockSaveCalls: string[] = [];

vi.mock('jspdf', () => ({
  jsPDF: vi.fn(() => ({
    internal: {
      pageSize: {
        getWidth: () => 595,
        getHeight: () => 842,
      },
      getNumberOfPages: () => 2,
    },
    setFillColor: vi.fn(),
    setDrawColor: vi.fn(),
    setTextColor: vi.fn(),
    setFont: vi.fn(),
    setFontSize: vi.fn(),
    setLineWidth: vi.fn(),
    rect: (...args: unknown[]) => mockRectCalls.push(args),
    roundedRect: vi.fn(),
    line: vi.fn(),
    text: (val: unknown) => {
      if (Array.isArray(val)) {
        mockDocTextCalls.push(val.join(' '));
      } else {
        mockDocTextCalls.push(String(val));
      }
    },
    splitTextToSize: (text: string) => [text],
    addPage: vi.fn(),
    setPage: vi.fn(),
    save: (filename: string) => mockSaveCalls.push(filename),
  })),
}));

vi.mock('jspdf-autotable', () => ({
  default: (_doc: unknown, options: { head?: unknown[]; body?: unknown[][]; showHead?: string }) => {
    mockAutoTableCalls.push(options);
    (_doc as { lastAutoTable?: { finalY: number } }).lastAutoTable = { finalY: 420 };
  },
}));

import { generateMonthlyPDFReport } from '@/lib/export/pdfReport';

describe('generateMonthlyPDFReport', () => {
  beforeEach(() => {
    mockDocTextCalls.length = 0;
    mockRectCalls.length = 0;
    mockAutoTableCalls.length = 0;
    mockSaveCalls.length = 0;
  });

  it('uses Riviera editorial styling, computes Health Index fallback, renders all transactions + accounts + total row', () => {
    const expenses: ExpenseDocument[] = Array.from({ length: 34 }, (_, idx) => {
      const dt = new Date(2026, 11, 1 + (idx % 6), 12, idx, 0);
      return {
        id: `exp-${idx + 1}`,
        householdId: 'hh-1',
        amount: 50 + idx,
        categoryId: idx % 2 === 0 ? 'food' : 'recharge',
        note: `Expense Entry #${idx + 1}`,
        date: Timestamp.fromDate(dt),
        month: '2026-12',
        isDeleted: false,
        type: 'expense',
        accountId: idx % 2 === 0 ? 'bank' : 'cash',
        createdBy: 'u1',
        createdAt: Timestamp.fromDate(dt),
      };
    });

    const categoriesMap = new Map([
      ['food', { name: 'Food' }],
      ['recharge', { name: 'Recharge' }],
    ]);
    const accountsMap = new Map([
      ['bank', { name: 'SBI UPI' }],
      ['cash', { name: 'Cash Wallet' }],
    ]);

    generateMonthlyPDFReport({
      monthName: '15 Nov 2026 – 06 Dec 2026',
      userDisplayName: 'Aditya Patil',
      householdName: 'Personal Household',
      monthlyIncome: 0,
      totalSpent: 2160,
      budgetAmount: 5000,
      balance: 2840,
      expenses,
      categoriesMap,
      accountsMap,
    });

    // No top accent rectangle bar
    expect(mockRectCalls).toHaveLength(0);

    // Health Index computed cleanly
    expect(mockDocTextCalls.some((t) => /^\d+\/100 \([A-D+—]+\)$/.test(t))).toBe(true);
    expect(mockDocTextCalls).not.toContain('N/A');
    expect(
      mockDocTextCalls.some((t) => t.includes('1. Deterministic Financial Health Diagnosis'))
    ).toBe(true);

    // Complete Expense Ledger renders ALL 34 transactions + 1 TOTAL summary row (35 rows total)
    expect(
      mockDocTextCalls.some((t) => t.includes('3. Complete Expense Ledger (34 Transactions)'))
    ).toBe(true);
    expect(mockAutoTableCalls).toHaveLength(2);
    expect(mockAutoTableCalls[1].head).toEqual([
      ['Date', 'Category', 'Description / Note', 'Mode', 'Amount'],
    ]);
    expect(mockAutoTableCalls[1].body).toHaveLength(35);
    expect(mockAutoTableCalls[1].body?.[0]?.[3]).toMatch(/SBI UPI|Cash Wallet/);
    expect(mockAutoTableCalls[1].body?.[34]?.[0]).toBe('TOTAL');
    expect(mockAutoTableCalls[1].showHead).toBe('everyPage');
    expect(mockSaveCalls).toHaveLength(1);
  });
});
