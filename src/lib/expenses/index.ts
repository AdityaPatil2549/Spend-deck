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
  const canonicalId = input.clientId?.trim();
  const expenseRef = canonicalId
    ? doc(expensesColRef(householdId), canonicalId)
    : doc(expensesColRef(householdId));
  const budgetRef = budgetDocRef(householdId, month);
  const isIncome = input.type === 'income';
  const isFromSavings = Boolean(input.fromSavings) && !isIncome;
  const shouldAffectAccount = isFromSavings || input.affectAccountBalance === true;
  const accountId = input.accountId || (isFromSavings ? 'savings' : 'bank');
  const accountRef = doc(db, 'households', householdId, 'accounts', accountId);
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
    ...(shouldAffectAccount ? { affectAccountBalance: true } : {}),
    ...(isFromSavings ? { fromSavings: true } : {}),
  };

  const batch = writeBatch(db);
  batch.set(expenseRef, expenseData);

  if (!isFromSavings) {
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
  }

  if (shouldAffectAccount) {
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
    } else if (accountId === 'savings') {
      accountPatch.id = 'savings';
      accountPatch.name = 'Savings';
      accountPatch.type = 'savings';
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
  previousAffectAccountBalance: boolean = false,
  previousFromSavings: boolean = false
): Promise<void> => {
  const parsedDate = parseExpenseDate(input.date);
  const newMonth = getLocalMonthString(parsedDate);
  const newType = input.type || 'expense';
  const isNewFromSavings = Boolean(input.fromSavings) && newType !== 'income';
  const newAccountId = input.accountId || (isNewFromSavings ? 'savings' : 'cash');
  const nextAffectAccountBalance = isNewFromSavings || Boolean(input.affectAccountBalance);
  const expenseRef = expenseDocRef(householdId, input.id);
  const batch = writeBatch(db);

  batch.update(expenseRef, {
    amount: input.amount,
    amountPaise: toPaise(input.amount),
    categoryId: input.categoryId,
    note: input.note?.trim() || null,
    date: Timestamp.fromDate(parsedDate),
    month: newMonth,
    type: newType,
    updatedAt: serverTimestamp(),
    accountId: newAccountId,
    affectAccountBalance: nextAffectAccountBalance,
    fromSavings: isNewFromSavings,
  });

  const isOldIncome = previousType === 'income';
  const isNewIncome = newType === 'income';
  const isOldBudgetTracked = !isOldIncome && !previousFromSavings;
  const isNewBudgetTracked = !isNewIncome && !isNewFromSavings;

  if (newMonth !== previousMonth) {
    const oldBudgetRef = budgetDocRef(householdId, previousMonth);
    const newBudgetRef = budgetDocRef(householdId, newMonth);
    const prevPaise = toPaise(previousAmount);
    const nextPaise = toPaise(input.amount);

    if (isOldIncome || isOldBudgetTracked) {
      batch.set(
        oldBudgetRef,
        isOldIncome
          ? { totalIncome: increment(-previousAmount), totalIncomePaise: increment(-prevPaise), updatedAt: serverTimestamp() }
          : { totalSpent: increment(-previousAmount), totalSpentPaise: increment(-prevPaise), updatedAt: serverTimestamp() },
        { merge: true }
      );
    }

    if (isNewIncome || isNewBudgetTracked) {
      batch.set(
        newBudgetRef,
        isNewIncome
          ? { totalIncome: increment(input.amount), totalIncomePaise: increment(nextPaise), updatedAt: serverTimestamp() }
          : { totalSpent: increment(input.amount), totalSpentPaise: increment(nextPaise), updatedAt: serverTimestamp() },
        { merge: true }
      );
    }
  } else {
    const incomeDelta = (isNewIncome ? input.amount : 0) - (isOldIncome ? previousAmount : 0);
    const incomeDeltaPaise = toSignedPaise(incomeDelta);
    const spentDelta = subtractRupees(
      isNewBudgetTracked ? input.amount : 0,
      isOldBudgetTracked ? previousAmount : 0
    );
    const spentDeltaPaise = toSignedPaise(spentDelta);

    if (incomeDeltaPaise !== 0 || spentDeltaPaise !== 0) {
      const budgetRef = budgetDocRef(householdId, newMonth);
      const patch: Record<string, unknown> = { updatedAt: serverTimestamp() };
      if (incomeDeltaPaise !== 0) {
        patch.totalIncome = increment(incomeDelta);
        patch.totalIncomePaise = increment(incomeDeltaPaise);
      }
      if (spentDeltaPaise !== 0) {
        patch.totalSpent = increment(spentDelta);
        patch.totalSpentPaise = increment(spentDeltaPaise);
      }
      batch.set(budgetRef, patch, { merge: true });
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
  affectAccountBalance: boolean = false,
  fromSavings: boolean = false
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

    const isFromSavings =
      snap.data()?.fromSavings !== undefined
        ? Boolean(snap.data()?.fromSavings)
        : Boolean(fromSavings);

    if (type === 'income' || !isFromSavings) {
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
    }

    const shouldAffectAccount =
      isFromSavings ||
      (snap.data()?.affectAccountBalance !== undefined
        ? Boolean(snap.data()?.affectAccountBalance)
        : Boolean(affectAccountBalance));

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
  affectAccountBalance: boolean = false,
  fromSavings: boolean = false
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

    const isFromSavings =
      snap.data()?.fromSavings !== undefined
        ? Boolean(snap.data()?.fromSavings)
        : Boolean(fromSavings);

    if (type === 'income' || !isFromSavings) {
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
    }

    const shouldAffectAccount =
      isFromSavings ||
      (snap.data()?.affectAccountBalance !== undefined
        ? Boolean(snap.data()?.affectAccountBalance)
        : Boolean(affectAccountBalance));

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
