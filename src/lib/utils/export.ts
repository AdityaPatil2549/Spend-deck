import type { ExpenseDocument, CategoryDocument } from '@/types/firestore';
import { exportExpensesToCsv } from '@/lib/export/csvExport';

export { sanitizeCsvCell, buildCsvContent, downloadCsvFile, exportExpensesToCsv } from '@/lib/export/csvExport';

/**
 * Compatibility export helper (migrated from legacy XLSX binary writer to hardened RFC-4180 CSV).
 */
export function exportExpensesToExcel(
  expenses: ExpenseDocument[],
  categories: CategoryDocument[],
  customFilename?: string
): void {
  const csvName = customFilename
    ? customFilename.replace(/\.xlsx$/i, '.csv')
    : undefined;
  exportExpensesToCsv(expenses, categories, csvName);
}
