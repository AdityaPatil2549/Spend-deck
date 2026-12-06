'use client';

import { useQuery } from '@tanstack/react-query';
import { query, where, getDocs } from 'firebase/firestore';
import { expensesColRef } from '@/lib/firebase/firestore';
import { chunkMonths } from '@/lib/expenses/activityPagination';
import type { ExpenseDocument } from '@/types/firestore';
import { useStore } from '@/store';
import { getExpensesQueryKey } from './keys';
import { expenseRepository } from '@/lib/repositories';

export { EXPENSES_QUERY_KEY, getExpensesQueryKey } from './keys';

/**
 * Direct async fetcher for non-deleted expenses partitioned by month shard.
 */
export async function fetchExpenses(
  householdId: string,
  months: string[]
): Promise<ExpenseDocument[]> {
  if (householdId === 'guest_demo_household') {
    // In guest demo mode, return memory-seeded expenses
    return useStore.getState().expenses;
  }

  const monthChunks = chunkMonths(months);
  if (monthChunks.length === 0) return [];

  const snapshots = await Promise.all(
    monthChunks.map((chunk) =>
      getDocs(query(expensesColRef(householdId), where('month', 'in', chunk)))
    )
  );

  const mergedById = new Map<string, ExpenseDocument>();
  for (const snap of snapshots) {
    for (const d of snap.docs) {
      const expense = {
        ...d.data(),
        id: d.id,
      } as ExpenseDocument;
      if (!expense.isDeleted) {
        mergedById.set(expense.id, expense);
      }
    }
  }

  return Array.from(mergedById.values()).sort(
    (a, b) => b.date.toMillis() - a.date.toMillis()
  );
}

/**
 * Strongly typed TanStack Query hook for expense documents.
 * Seamlessly federates cache hits with zero-latency initial store hydration.
 */
export function useExpensesQuery(householdId: string | null, months: string[]) {
  const queryKey = getExpensesQueryKey(householdId, months);

  return useQuery({
    queryKey,
    queryFn: () => {
      if (!householdId) return Promise.resolve([]);
      return expenseRepository.getExpenses(householdId, months);
    },
    enabled: Boolean(householdId),
  });
}
