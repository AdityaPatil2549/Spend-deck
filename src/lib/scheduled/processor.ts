import { Timestamp } from 'firebase/firestore';
import type { ScheduledTransactionDocument, ExpenseDocument } from '@/types/firestore';
import { expenseRepository } from '../repositories';
import { computeNextDueDate, updateScheduledTransaction } from './index';
import { isBefore, isEqual } from 'date-fns';

/**
 * Checks all scheduled transactions and processes any that are due.
 * Creates the expenses via the local-first repository and advances nextDueDate.
 */
export async function processScheduledTransactions(
  householdId: string,
  userId: string,
  scheduledTransactions: ScheduledTransactionDocument[],
  addExpenseOptimistic: (e: ExpenseDocument) => void,
  updateScheduledOptimistic: (t: ScheduledTransactionDocument) => void
) {
  const now = new Date();
  const isGuestDemo = householdId === 'guest_demo_household';

  for (const st of scheduledTransactions) {
    if (!st.isActive) continue;

    let dueDate = st.nextDueDate.toDate();
    let updated = false;
    let shouldDeactivate = false;
    let iterations = 0;

    // Guard against runaway catch-up loops
    while ((isBefore(dueDate, now) || isEqual(dueDate, now)) && iterations < 24) {
      iterations += 1;
      const clientId = `local_sched_${st.id}_${dueDate.getTime()}`;

      const created = await expenseRepository.addExpense(householdId, userId, {
        clientId,
        amount: st.amount,
        categoryId: st.categoryId,
        note: st.note ? `${st.note} (Auto-Scheduled)` : '(Auto-Scheduled)',
        date: dueDate.toISOString(),
        type: 'expense',
        accountId: st.accountId || 'bank',
      });

      addExpenseOptimistic(created);

      updated = true;

      if (st.frequency === 'one-time') {
        shouldDeactivate = true;
        break;
      }

      const nextDate = computeNextDueDate(dueDate, st.frequency);
      if (nextDate.getTime() <= dueDate.getTime()) break;
      dueDate = nextDate;
    }

    if (updated) {
      const newDueDateTimestamp = Timestamp.fromDate(dueDate);
      const updatedSt: ScheduledTransactionDocument = {
        ...st,
        nextDueDate: newDueDateTimestamp,
        isActive: shouldDeactivate ? false : st.isActive,
      };

      updateScheduledOptimistic(updatedSt);
      if (!isGuestDemo) {
        await updateScheduledTransaction(householdId, st.id, {
          nextDueDate: newDueDateTimestamp,
          ...(shouldDeactivate ? { isActive: false } : {}),
        });
      }
    }
  }
}
