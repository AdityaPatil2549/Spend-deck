import type { ExpenseDocument } from '@/types/firestore';

/**
 * Returns true when an expense counts toward Monthly Budget spending
 * (excludes soft-deleted rows, income entries, and spends paid from Savings).
 */
export function isMonthlyBudgetExpense(
  expense: Pick<ExpenseDocument, 'isDeleted' | 'type' | 'fromSavings'>
): boolean {
  return !expense.isDeleted && expense.type !== 'income' && !expense.fromSavings;
}

/**
 * Returns true when a transaction was paid from the user's Savings Reserve.
 */
export function isFromSavingsExpense(
  expense: Pick<ExpenseDocument, 'isDeleted' | 'fromSavings'>
): boolean {
  return !expense.isDeleted && Boolean(expense.fromSavings);
}
