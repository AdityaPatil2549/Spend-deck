import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Timestamp } from 'firebase/firestore';
import type { ExpenseDocument } from '@/types/firestore';

const mockDocTextCalls: string[] = [];
const mockRectCalls: unknown[][] = [];
const mockAddFontCalls: unknown[][] = [];
const mockAddImageCalls: unknown[][] = [];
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
    addFileToVFS: vi.fn(),
    addFont: (...args: unknown[]) => mockAddFontCalls.push(args),
    addImage: (...args: unknown[]) => mockAddImageCalls.push(args),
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
import { PDF_FONT_FAMILY, registerPdfFonts } from '@/lib/export/pdfFonts';
import { SPENDDECK_MARK_PNG_DATA_URL } from '@/lib/export/pdfLogo';

describe('generateMonthlyPDFReport', () => {
  beforeEach(() => {
    mockDocTextCalls.length = 0;
    mockRectCalls.length = 0;
    mockAddFontCalls.length = 0;
    mockAddImageCalls.length = 0;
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

    const dt = new Date(2026, 11, 6, 14, 0, 0);
    expenses.push({
      id: 'exp-savings-hidden',
      householdId: 'hh-1',
      amount: 999,
      categoryId: 'food',
      note: 'Secret Savings Spend',
      date: Timestamp.fromDate(dt),
      month: '2026-12',
      isDeleted: false,
      type: 'expense',
      accountId: 'savings',
      fromSavings: true,
      createdBy: 'u1',
      createdAt: Timestamp.fromDate(dt),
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

    // Zero synthetic Health Score / Advisory; replaced by 100% factual Top Spend Category + statement stats
    expect(mockDocTextCalls.some((t) => /Health Index|Financial Health Diagnosis|Advisory:/i.test(t))).toBe(false);
    expect(mockDocTextCalls.some((t) => t === 'TOP SPEND CATEGORY')).toBe(true);
    expect(mockDocTextCalls.some((t) => t === 'Recharge')).toBe(true);
    expect(mockDocTextCalls.some((t) => t.includes('1. Category Spending Breakdown'))).toBe(true);

    // Complete Expense Ledger renders ALL 34 transactions + 1 TOTAL summary row (35 rows total)
    expect(
      mockDocTextCalls.some((t) => t.includes('2. Complete Expense Ledger (34 Transactions)'))
    ).toBe(true);
    expect(mockAutoTableCalls).toHaveLength(2);
    expect(mockAutoTableCalls[1].head).toEqual([
      ['Date', 'Category', 'Description / Note', 'Mode', 'Amount'],
    ]);
    expect(mockAutoTableCalls[1].body).toHaveLength(35);
    expect(mockAutoTableCalls[1].body?.[0]?.[3]).toMatch(/SBI UPI|Cash Wallet/);
    expect(mockAutoTableCalls[1].body?.[34]?.[0]).toBe('TOTAL');
    expect(mockAutoTableCalls[1].showHead).toBe('everyPage');

    // Embedded subsetted Unicode Inter fonts + real ₹ glyph (never ASCII INR fallback)
    expect(mockAddFontCalls).toEqual([
      ['Inter-Regular.ttf', PDF_FONT_FAMILY, 'normal'],
      ['Inter-Bold.ttf', PDF_FONT_FAMILY, 'bold'],
      ['Inter-Italic.ttf', PDF_FONT_FAMILY, 'italic'],
    ]);
    expect(mockAddImageCalls).toHaveLength(1);
    expect(mockAddImageCalls[0]?.[0]).toBe(SPENDDECK_MARK_PNG_DATA_URL);
    expect(mockAddImageCalls[0]?.[1]).toBe('PNG');
    expect(mockDocTextCalls.some((t) => t.includes('₹'))).toBe(true);
    expect(mockDocTextCalls.some((t) => /\bINR\b/.test(t))).toBe(false);
    expect(mockDocTextCalls.some((t) => /saving/i.test(t))).toBe(false);
    expect(mockDocTextCalls.some((t) => t === 'REMAINING BUDGET')).toBe(true);
    expect(String(mockAutoTableCalls[0].body?.[0]?.[3])).toContain('₹');
    expect(String(mockAutoTableCalls[1].body?.[0]?.[4])).toContain('₹');
    expect(mockSaveCalls).toHaveLength(1);
  });

  it('embeds subsetted Inter TTF with ₹ glyph into a real jsPDF document', async () => {
    const { jsPDF: RealJsPDF } = await vi.importActual<typeof import('jspdf')>('jspdf');
    const doc = new RealJsPDF({ unit: 'pt', format: 'a4' });
    registerPdfFonts(doc);
    doc.setFont(PDF_FONT_FAMILY, 'bold');
    doc.text('₹ 6,200.5', 40, 60);
    const pdfBytes = doc.output('arraybuffer');
    expect(pdfBytes.byteLength).toBeGreaterThan(10_000);
  });
});
