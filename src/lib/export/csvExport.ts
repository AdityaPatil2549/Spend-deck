import { format } from 'date-fns';
import type { CategoryDocument, ExpenseDocument } from '@/types/firestore';

const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

/**
 * Normalize dynamic cell values to prevent RFC-4180 quote breaks
 * and spreadsheet formula injection (CWE-1236).
 */
export function sanitizeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const trimmedLeading = raw.replace(/^\s+/, '');
  const neutralized =
    FORMULA_PREFIX_RE.test(raw) || FORMULA_PREFIX_RE.test(trimmedLeading)
      ? `'${raw}`
      : raw;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export function buildCsvContent(headers: string[], rows: unknown[][]): string {
  const headerLine = headers.map((h) => sanitizeCsvCell(h)).join(',');
  const dataLines = rows.map((row) => row.map((cell) => sanitizeCsvCell(cell)).join(','));
  // Prefix UTF-8 BOM so Microsoft Excel preserves INR symbols and Unicode cleanly
  return '\uFEFF' + [headerLine, ...dataLines].join('\r\n');
}

export function downloadCsvFile(filename: string, headers: string[], rows: unknown[][]): void {
  const csvContent = buildCsvContent(headers, rows);
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename.endsWith('.csv') ? filename : `${filename}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function safeExpenseDate(raw: ExpenseDocument['date'] | string): Date {
  if (raw && typeof (raw as { toDate?: () => Date }).toDate === 'function') {
    return (raw as { toDate: () => Date }).toDate();
  }
  const parsed = new Date(raw as string | number | Date);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

export function exportExpensesToCsv(
  expenses: ExpenseDocument[],
  categories: CategoryDocument[] | Map<string, CategoryDocument>,
  customFilename?: string
): void {
  const categoryMap =
    categories instanceof Map
      ? new Map(Array.from(categories.entries()).map(([k, v]) => [k, v.name]))
      : new Map(categories.map((cat) => [cat.id, cat.name]));

  const headers = ['Date', 'Time', 'Amount', 'Category', 'Note', 'Account', 'Type'];
  const activeExpenses = expenses.filter((e) => !e.isDeleted);

  const rows = activeExpenses.map((expense) => {
    const dt = safeExpenseDate(expense.date);
    return [
      format(dt, 'yyyy-MM-dd'),
      format(dt, 'HH:mm'),
      expense.amount.toFixed(2),
      categoryMap.get(expense.categoryId) || 'Uncategorized',
      expense.note || '',
      expense.accountId || 'cash',
      expense.type || 'expense',
    ];
  });

  const filename =
    customFilename || `SpendDeck_Ledger_${format(new Date(), 'yyyy-MM-dd')}.csv`;
  downloadCsvFile(filename, headers, rows);
}
