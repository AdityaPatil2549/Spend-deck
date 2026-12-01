import { describe, expect, it } from 'vitest';
import { Timestamp } from 'firebase/firestore';
import { PRESET_CATEGORIES } from '@/config/categories';
import {
  detectHeaderRow,
  parseDelimitedText,
  parseFlexibleAmount,
  parseFlexibleDate,
  suggestColumnMapping,
  transformMatrixToImportRows,
} from '@/lib/import/tabularImport';
import type { AccountDocument, CategoryDocument, ExpenseDocument } from '@/types/firestore';

const CATEGORIES: CategoryDocument[] = PRESET_CATEGORIES.map((c) => ({
  ...c,
  createdAt: Timestamp.now(),
}));
const CATEGORIES_MAP = new Map(CATEGORIES.map((c) => [c.id, c]));
const ACCOUNTS: AccountDocument[] = [
  { id: 'bank', name: 'UPI', type: 'bank', balance: 0, createdAt: Timestamp.now() },
  { id: 'cash', name: 'Cash', type: 'cash', balance: 0, createdAt: Timestamp.now() },
];

describe('tabularImport resilient CSV & Excel parser', () => {
  it('parses bank statement preambles, Indian commas, DD-MMM-YYYY dates, and split Debit/Credit columns', () => {
    const rawCsv = [
      'HDFC Bank Account Statement',
      'Account Number: XXXX1234',
      '',
      'Txn Date,Narration,Withdrawal Amt,Deposit Amt,Mode',
      '14-Nov-2026,"Swiggy Biryani, Koramangala","₹1,250.50",,UPI',
      '15-Nov-2026,Monthly Allowance,,"+12,500.00",NEFT',
      '16/11/2026,Auto rickshaw to hostel,180,,Cash',
    ].join('\n');

    const matrix = parseDelimitedText(rawCsv);
    const detected = detectHeaderRow(matrix);
    expect(detected.hasHeader).toBe(true);
    expect(detected.headerRowIndex).toBe(2);

    const dataSlice = matrix.slice(detected.headerRowIndex + 1);
    const mapping = suggestColumnMapping(detected.headers, dataSlice, true);
    expect(mapping.dateCol).toBe(0);
    expect(mapping.debitCol).toBe(2);
    expect(mapping.creditCol).toBe(3);

    const rows = transformMatrixToImportRows({
      matrix,
      headerRowIndex: detected.headerRowIndex,
      hasHeader: detected.hasHeader,
      mapping,
      signConvention: 'auto',
      categories: CATEGORIES,
      categoriesMap: CATEGORIES_MAP,
      accounts: ACCOUNTS,
      existingExpenses: [],
    });

    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({
      dateKey: '2026-11-14',
      amount: 1250.5,
      type: 'expense',
      categoryId: 'food',
      categoryPredicted: true,
      accountId: 'bank',
      error: null,
    });
    expect(rows[1]).toMatchObject({
      dateKey: '2026-11-15',
      amount: 12500,
      type: 'income',
      accountId: 'bank',
      error: null,
    });
    expect(rows[2]).toMatchObject({
      dateKey: '2026-11-16',
      amount: 180,
      type: 'expense',
      accountId: 'cash',
      error: null,
    });
  });

  it('infers columns statistically on headerless semicolon-delimited CSVs', () => {
    const rawCsv = [
      '2026-11-20;-120.00;Chai and samosa at canteen',
      '2026-11-21;2500.00;Freelance web bugfix',
      '2026-11-22;-450.00;Metro card recharge',
    ].join('\n');

    const matrix = parseDelimitedText(rawCsv);
    const detected = detectHeaderRow(matrix);
    expect(detected.hasHeader).toBe(false);

    const mapping = suggestColumnMapping(detected.headers, matrix, false);
    expect(mapping.dateCol).toBe(0);
    expect(mapping.amountCol).toBe(1);
    expect(mapping.noteCol).toBe(2);

    const rows = transformMatrixToImportRows({
      matrix,
      headerRowIndex: 0,
      hasHeader: false,
      mapping,
      signConvention: 'auto',
      categories: CATEGORIES,
      categoriesMap: CATEGORIES_MAP,
      accounts: ACCOUNTS,
      existingExpenses: [],
    });

    expect(rows[0]).toMatchObject({ amount: 120, type: 'expense', categoryId: 'snacks', error: null });
    expect(rows[1]).toMatchObject({ amount: 2500, type: 'income', error: null });
    expect(rows[2]).toMatchObject({ amount: 450, type: 'expense', error: null });
  });

  it('parses accounting parentheses, Dr/Cr suffixes, and Excel serial dates', () => {
    expect(parseFlexibleAmount('(320.75)')).toEqual({ value: 320.75, hintType: 'expense', hadSign: true });
    expect(parseFlexibleAmount('950.00 Cr')).toEqual({ value: 950, hintType: 'income', hadSign: false });
    expect(parseFlexibleAmount('Rs. 1,450 Dr')).toEqual({ value: 1450, hintType: 'expense', hadSign: false });

    const excelDate = parseFlexibleDate(45988);
    expect(excelDate).not.toBeNull();
    expect(excelDate?.getFullYear()).toBeGreaterThan(2020);
  });

  it('flags duplicate rows matching existing non-deleted expenses', () => {
    const existing: ExpenseDocument[] = [
      {
        id: 'exp_existing',
        amount: 65,
        categoryId: 'snacks',
        note: 'Cold coffee',
        date: Timestamp.fromDate(new Date(2026, 10, 28, 12, 0, 0)),
        month: '2026-11',
        isDeleted: false,
        type: 'expense',
        createdAt: Timestamp.now(),
      },
    ];

    const rawCsv = 'Date,Amount,Item\n28/11/2026,65,Cold coffee\n29/11/2026,90,Sandwich';
    const matrix = parseDelimitedText(rawCsv);
    const detected = detectHeaderRow(matrix);
    const mapping = suggestColumnMapping(detected.headers, matrix.slice(1), true);

    const rows = transformMatrixToImportRows({
      matrix,
      headerRowIndex: detected.headerRowIndex,
      hasHeader: true,
      mapping,
      signConvention: 'auto',
      categories: CATEGORIES,
      categoriesMap: CATEGORIES_MAP,
      accounts: ACCOUNTS,
      existingExpenses: existing,
    });

    expect(rows[0]?.isDuplicate).toBe(true);
    expect(rows[1]?.isDuplicate).toBe(false);
    expect(rows[1]?.type).toBe('expense');
  });
});
