'use client';

import { useEffect, useRef } from 'react';
import { useStore } from '@/store';
import { processScheduledTransactions } from '@/lib/scheduled/processor';

export const useScheduledTransactionsLoader = (householdId: string | null) => {
  const fetchScheduledTransactions = useStore((s) => s.fetchScheduledTransactions);
  const scheduledTransactions = useStore((s) => s.scheduledTransactions);
  const addExpenseOptimistic = useStore((s) => s.addExpenseOptimistic);
  const updateScheduledOptimistic = useStore((s) => s.updateScheduledOptimistic);
  const user = useStore(s => s.user);
  
  const processedHouseholdRef = useRef<string | null>(null);

  useEffect(() => {
    if (householdId && householdId !== 'guest_demo_household') {
      fetchScheduledTransactions(householdId);
    }
  }, [householdId, fetchScheduledTransactions]);

  // Run the processor once per household when transactions are loaded
  useEffect(() => {
    if (
      householdId &&
      householdId !== 'guest_demo_household' &&
      user &&
      scheduledTransactions.length > 0 &&
      processedHouseholdRef.current !== householdId
    ) {
      processedHouseholdRef.current = householdId;
      processScheduledTransactions(
        householdId,
        user.uid,
        scheduledTransactions,
        addExpenseOptimistic,
        updateScheduledOptimistic
      );
    }
  }, [householdId, user, scheduledTransactions, addExpenseOptimistic, updateScheduledOptimistic]);
};
