import {
 writeBatch,
 doc,
 serverTimestamp,
 increment,
 Timestamp,
 query,
 where,
 orderBy,
 limit,
 getDocs,
 runTransaction,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/index';
import { expensesColRef, expenseDocRef, budgetDocRef } from '@/lib/firebase/firestore';
import type { ExpenseDocument } from '@/types/firestore';
import type { AddExpenseInput, EditExpenseInput } from '@/types/forms';
import { EXPENSES_PAGE_SIZE } from '@/config/constants';
import { getLocalMonthString } from '@/lib/date-sharding';
import { subtractRupees, toPaise, toSignedPaise } from '@/lib/money';

/**
 * Parses YYYY-MM-DD or YYYY-MM-DDTHH:mm strings as local calendar dates (noon for date-only)
 * to prevent UTC midnight timezone day-shifts, falling back cleanly for ISO timestamps.
 */
export function parseExpenseDate(dateInput: string): Date {
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateInput);
  if (dateOnlyMatch) {
    const [, y, m, d] = dateOnlyMatch;
    return new Date(Number(y), Number(m) - 1, Number(d), 12, 0, 0, 0);
  }

  const localDateTimeMatch = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(dateInput);
  if (localDateTimeMatch) {
    const [, y, m, d, hh, mm, ss] = localDateTimeMatch;
    return new Date(
      Number(y),
      Number(m) - 1,
      Number(d),
      Number(hh),
      Number(mm),
      ss ? Number(ss) : 0,
      0
    );
  }

  const parsed = new Date(dateInput);
  return isNaN(parsed.getTime()) ? new Date() : parsed;
}

/**
 * Add a new expense and atomically update the budget total and account balance.
 * Uses writeBatch to guarantee consistency — either both writes succeed, or neither does.
 */
export const addExpense = async (
  householdId: string,
  userId: string,
  input: AddExpenseInput
): Promise<ExpenseDocument> => {
  const parsedDate = parseExpenseDate(input.date);
  const month = getLocalMonthString(parsedDate);
  const expenseRef = doc(expensesColRef(householdId));
  const budgetRef = budgetDocRef(householdId, month);
  const accountId = input.accountId || 'bank';
  const accountRef = doc(db, 'households', householdId, 'accounts', accountId);

  const isIncome = input.type === 'income';
  const clientNow = Timestamp.now();
  const amountPaise = toPaise(input.amount);

  const expenseData: Omit<ExpenseDocument, 'id'> = {
    amount: input.amount,
    amountPaise,
    categoryId: input.categoryId,
    note: input.note?.trim() || null,
    date: Timestamp.fromDate(parsedDate),
    month,
    isDeleted: false,
    type: input.type || 'expense',
    createdAt: serverTimestamp() as Timestamp,
    createdBy: userId,
    accountId,
    ...(input.affectAccountBalance ? { affectAccountBalance: true } : {}),
  };

  const batch = writeBatch(db);
  batch.set(expenseRef, expenseData);
  
  const budgetUpdate = isIncome 
    ? {
        totalIncome: increment(input.amount),
        totalIncomePaise: increment(amountPaise),
        updatedAt: serverTimestamp(),
      }
    : {
        totalSpent: increment(input.amount),
        totalSpentPaise: increment(amountPaise),
        updatedAt: serverTimestamp(),
      };

  batch.set(
    budgetRef,
    {
      id: month,
      budgetAmount: increment(0),
      budgetAmountPaise: increment(0),
      ...budgetUpdate,
    },
    { merge: true }
  );

  if (input.affectAccountBalance === true) {
    const balanceChange = isIncome ? input.amount : -input.amount;
    const balanceChangePaise = isIncome ? amountPaise : -amountPaise;
    const accountPatch: Record<string, unknown> = {
      balance: increment(balanceChange),
      balancePaise: increment(balanceChangePaise),
    };
    if (accountId === 'cash') {
      accountPatch.id = 'cash';
      accountPatch.name = 'Cash';
      accountPatch.type = 'cash';
    } else if (accountId === 'bank') {
      accountPatch.id = 'bank';
      accountPatch.name = 'UPI';
      accountPatch.type = 'bank';
    }
    batch.set(accountRef, accountPatch, { merge: true });
  }

  await batch.commit();

  return {
    ...expenseData,
    id: expenseRef.id,
    createdAt: clientNow,
  } as ExpenseDocument;
};

/**
 * Edit an existing expense.
 * Calculates the delta between old and new amounts to correctly update totalSpent and account balance.
 */
export const editExpense = async (
  householdId: string,
  input: EditExpenseInput,
  previousAmount: number,
  previousMonth: string,
  previousType: 'expense' | 'income' = 'expense',
  previousAccountId: string = 'cash',
  previousAffectAccountBalance: boolean = false
): Promise<void> => {
  const parsedDate = parseExpenseDate(input.date);
  const newMonth = getLocalMonthString(parsedDate);
  const newType = input.type || 'expense';
  const newAccountId = input.accountId || 'cash';
  const nextAffectAccountBalance = Boolean(input.affectAccountBalance);
  const expenseRef = expenseDocRef(householdId, input.id);
  const batch = writeBatch(db);

  batch.update(expenseRef, {
    amount: input.amount,
    categoryId: input.categoryId,
    note: input.note?.trim() || null,
    date: Timestamp.fromDate(parsedDate),
    month: newMonth,
    type: newType,
    updatedAt: serverTimestamp(),
    accountId: newAccountId,
    affectAccountBalance: nextAffectAccountBalance,
  });

  const isOldIncome = previousType === 'income';
  const isNewIncome = newType === 'income';

  if (newMonth !== previousMonth) {
    // If the month changed, remove the old amount from the old month, and add the new amount to the new month
    const oldBudgetRef = budgetDocRef(householdId, previousMonth);
    const newBudgetRef = budgetDocRef(householdId, newMonth);
    
    batch.set(
      oldBudgetRef,
      isOldIncome ? { totalIncome: increment(-previousAmount), updatedAt: serverTimestamp() } : { totalSpent: increment(-previousAmount), updatedAt: serverTimestamp() },
      { merge: true }
    );
    
    batch.set(
      newBudgetRef,
      isNewIncome ? { totalIncome: increment(input.amount), updatedAt: serverTimestamp() } : { totalSpent: increment(input.amount), updatedAt: serverTimestamp() },
      { merge: true }
    );
  } else {
    // If the month is the same, check if the type changed
    if (previousType !== newType) {
      // Type switched! Remove from old type, add to new type
      const budgetRef = budgetDocRef(householdId, newMonth);
      batch.set(
        budgetRef,
        isOldIncome 
          ? { totalIncome: increment(-previousAmount), totalSpent: increment(input.amount), updatedAt: serverTimestamp() }
          : { totalSpent: increment(-previousAmount), totalIncome: increment(input.amount), updatedAt: serverTimestamp() },
        { merge: true }
      );
    } else {
      // Same month, same type. Just apply the delta cleanly via integer paise
      const amountDelta = subtractRupees(input.amount, previousAmount);
      const paiseDelta = toSignedPaise(amountDelta);
      if (paiseDelta !== 0) {
        const budgetRef = budgetDocRef(householdId, newMonth);
        batch.set(
          budgetRef,
          isNewIncome
            ? { totalIncome: increment(amountDelta), totalIncomePaise: increment(paiseDelta), updatedAt: serverTimestamp() }
            : { totalSpent: increment(amountDelta), totalSpentPaise: increment(paiseDelta), updatedAt: serverTimestamp() },
          { merge: true }
        );
      }
    }
  }

  const oldAccountRef = doc(db, 'households', householdId, 'accounts', previousAccountId);
  const newAccountRef = doc(db, 'households', householdId, 'accounts', newAccountId);

  const oldBalanceChange = isOldIncome ? -previousAmount : previousAmount;
  const newBalanceChange = isNewIncome ? input.amount : -input.amount;

  if (previousAffectAccountBalance && nextAffectAccountBalance) {
    if (previousAccountId !== newAccountId) {
      batch.set(oldAccountRef, { balance: increment(oldBalanceChange), balancePaise: increment(toSignedPaise(oldBalanceChange)) }, { merge: true });
      batch.set(newAccountRef, { balance: increment(newBalanceChange), balancePaise: increment(toSignedPaise(newBalanceChange)) }, { merge: true });
    } else {
      const netChange = subtractRupees(newBalanceChange, -oldBalanceChange);
      const netChangePaise = toSignedPaise(netChange);
      if (netChangePaise !== 0) {
        batch.set(oldAccountRef, { balance: increment(netChange), balancePaise: increment(netChangePaise) }, { merge: true });
      }
    }
  } else if (previousAffectAccountBalance && !nextAffectAccountBalance) {
    batch.set(oldAccountRef, { balance: increment(oldBalanceChange), balancePaise: increment(toSignedPaise(oldBalanceChange)) }, { merge: true });
  } else if (!previousAffectAccountBalance && nextAffectAccountBalance) {
    batch.set(newAccountRef, { balance: increment(newBalanceChange), balancePaise: increment(toSignedPaise(newBalanceChange)) }, { merge: true });
  }

  await batch.commit();
};

/**
 * Soft-delete an expense (sets isDeleted: true) and reverses budget and account totals.
 * Never hard-deletes documents per the codebase soft-delete policy.
 */
export const softDeleteExpense = async (
  householdId: string,
  expenseId: string,
  amount: number,
  month: string,
  type: 'expense' | 'income' = 'expense',
  accountId: string = 'cash',
  affectAccountBalance: boolean = false
): Promise<void> => {
  const expenseRef = expenseDocRef(householdId, expenseId);
  const budgetRef = budgetDocRef(householdId, month);
  const accountRef = doc(db, 'households', householdId, 'accounts', accountId);
  const amountPaise = toPaise(amount);

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(expenseRef);
    if (!snap.exists() || snap.data()?.isDeleted === true) {
      return;
    }

    tx.update(expenseRef, {
      isDeleted: true,
      updatedAt: serverTimestamp(),
    });

    const budgetUpdate =
      type === 'income'
        ? {
            totalIncome: increment(-amount),
            totalIncomePaise: increment(-amountPaise),
            updatedAt: serverTimestamp(),
          }
        : {
            totalSpent: increment(-amount),
            totalSpentPaise: increment(-amountPaise),
            updatedAt: serverTimestamp(),
          };
    tx.set(budgetRef, budgetUpdate, { merge: true });

    const shouldAffectAccount =
      snap.data()?.affectAccountBalance !== undefined
        ? Boolean(snap.data()?.affectAccountBalance)
        : Boolean(affectAccountBalance);

    if (shouldAffectAccount) {
      const balanceChange = type === 'income' ? -amount : amount;
      const balanceChangePaise = type === 'income' ? -amountPaise : amountPaise;
      tx.set(
        accountRef,
        { balance: increment(balanceChange), balancePaise: increment(balanceChangePaise) },
        { merge: true }
      );
    }
  });
};

/**
 * Restore a soft-deleted expense (undo delete) inside an idempotent transaction.
 */
export const restoreExpense = async (
  householdId: string,
  expenseId: string,
  amount: number,
  month: string,
  type: 'expense' | 'income' = 'expense',
  accountId: string = 'cash',
  affectAccountBalance: boolean = false
): Promise<void> => {
  const expenseRef = expenseDocRef(householdId, expenseId);
  const budgetRef = budgetDocRef(householdId, month);
  const accountRef = doc(db, 'households', householdId, 'accounts', accountId);
  const amountPaise = toPaise(amount);

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(expenseRef);
    if (!snap.exists() || snap.data()?.isDeleted === false) {
      return;
    }

    tx.update(expenseRef, {
      isDeleted: false,
      updatedAt: serverTimestamp(),
    });

    const budgetUpdate =
      type === 'income'
        ? {
            totalIncome: increment(amount),
            totalIncomePaise: increment(amountPaise),
            updatedAt: serverTimestamp(),
          }
        : {
            totalSpent: increment(amount),
            totalSpentPaise: increment(amountPaise),
            updatedAt: serverTimestamp(),
          };
    tx.set(budgetRef, budgetUpdate, { merge: true });

    const shouldAffectAccount =
      snap.data()?.affectAccountBalance !== undefined
        ? Boolean(snap.data()?.affectAccountBalance)
        : Boolean(affectAccountBalance);

    if (shouldAffectAccount) {
      const balanceChange = type === 'income' ? amount : -amount;
      const balanceChangePaise = type === 'income' ? amountPaise : -amountPaise;
      tx.set(
        accountRef,
        { balance: increment(balanceChange), balancePaise: increment(balanceChangePaise) },
        { merge: true }
      );
    }
  });
};

/**
 * Fetch all non-deleted expenses for a given month.
 * Ordered by date descending (most recent first).
 */
export const getMonthlyExpenses = async (
  householdId: string,
  month: string,
  signal?: AbortSignal
): Promise<ExpenseDocument[]> => {
  const q = query(
    expensesColRef(householdId),
    where('month', '==', month),
    where('isDeleted', '==', false),
    orderBy('date', 'desc'),
    limit(EXPENSES_PAGE_SIZE)
  );
  
  const snap = await getDocs(q);
  
  // Throw abort error if the request was cancelled during fetch
  if (signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }
  
  return snap.docs.map((d) => ({ ...d.data(), id: d.id } as ExpenseDocument));
};

/**
 * Fetch all non-deleted expenses for a specific date range.
 * Does not limit by EXPENSES_PAGE_SIZE as it's used for exporting reports.
 */
export const getExpensesByDateRange = async (
  householdId: string,
  startDate: Date,
  endDate: Date
): Promise<ExpenseDocument[]> => {
  // Generate an array of "YYYY-MM" strings for the date range
  const months: string[] = [];
  const currentDate = new Date(startDate);
  // Reset to first of month to avoid skipping months
  currentDate.setDate(1);
  
  while (currentDate <= endDate || 
        (currentDate.getFullYear() === endDate.getFullYear() && currentDate.getMonth() === endDate.getMonth())) {
    const year = currentDate.getFullYear();
    const month = String(currentDate.getMonth() + 1).padStart(2, '0');
    months.push(`${year}-${month}`);
    currentDate.setMonth(currentDate.getMonth() + 1);
  }

  // Fetch each month using the simplest possible query to avoid composite index requirements
  const promises = months.map(async (monthStr) => {
    const q = query(
      expensesColRef(householdId),
      where('month', '==', monthStr)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...d.data(), id: d.id } as ExpenseDocument));
  });

  const results = await Promise.all(promises);
  let allExpenses = results.flat();
  
  // Filter out deleted items and strictly match the start/end dates
  allExpenses = allExpenses.filter(e => {
    if (e.isDeleted) return false;
    const expDate = e.date.toDate();
    return expDate >= startDate && expDate <= endDate;
  });

  // Sort by date descending
  return allExpenses.sort((a, b) => b.date.toMillis() - a.date.toMillis());
};
