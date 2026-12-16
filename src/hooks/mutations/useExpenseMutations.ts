'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Timestamp } from 'firebase/firestore';
import {
  parseExpenseDate,
} from '@/lib/expenses';
import { expenseRepository } from '@/lib/repositories';
import { getLocalMonthString } from '@/lib/date-sharding';
import { useStore } from '@/store';
import { EXPENSES_QUERY_KEY, getExpensesQueryKey } from '@/hooks/queries/useExpensesQuery';
import type { ExpenseDocument } from '@/types/firestore';
import type { AddExpenseInput, EditExpenseInput } from '@/types/forms';

export interface AddExpenseMutationVariables {
  householdId: string;
  userId: string;
  input: AddExpenseInput;
}

export interface DeleteExpenseMutationVariables {
  householdId: string;
  expense: ExpenseDocument;
}

export interface UpdateExpenseMutationVariables {
  householdId: string;
  input: EditExpenseInput;
  previousExpense: ExpenseDocument;
}

export interface RestoreExpenseMutationVariables {
  householdId: string;
  expense: ExpenseDocument;
}

/**
 * Mutation hook to add an expense with zero-latency optimistic UI update
 * and deterministic rollback across both TanStack Query and Zustand.
 */
export function useAddExpenseMutation() {
  const queryClient = useQueryClient();
  const { loadedMonths, addExpenseOptimistic, removeExpenseOptimistic } = useStore();

  return useMutation({
    mutationFn: ({ householdId, userId, input }: AddExpenseMutationVariables) => {
      const id =
        input.clientId ||
        (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? `local_${crypto.randomUUID()}`
          : `local_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`);
      return expenseRepository.addExpense(householdId, userId, { ...input, clientId: id });
    },

    onMutate: async (variables) => {
      const { householdId, userId, input } = variables;
      const clientId =
        input.clientId ||
        (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? `local_${crypto.randomUUID()}`
          : `local_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`);
      variables.input = { ...input, clientId };

      const queryKey = getExpensesQueryKey(householdId, loadedMonths);

      // Cancel outgoing refetches so they don't overwrite optimistic update
      await queryClient.cancelQueries({ queryKey: [EXPENSES_QUERY_KEY, householdId] });

      const previousExpenses = queryClient.getQueryData<ExpenseDocument[]>(queryKey) ?? [];

      const parsedDate = parseExpenseDate(input.date);
      const month = getLocalMonthString(parsedDate);

      const isFromSavings = Boolean(input.fromSavings) && input.type !== 'income';
      const shouldAffectAccount = isFromSavings || Boolean(input.affectAccountBalance);
      const optimisticExpense: ExpenseDocument = {
        id: clientId,
        amount: input.amount,
        categoryId: input.categoryId,
        note: input.note?.trim() || null,
        date: Timestamp.fromDate(parsedDate),
        month,
        isDeleted: false,
        type: input.type || 'expense',
        createdAt: Timestamp.now(),
        createdBy: userId,
        accountId: input.accountId || (isFromSavings ? 'savings' : 'bank'),
        ...(shouldAffectAccount ? { affectAccountBalance: true } : {}),
        ...(isFromSavings ? { fromSavings: true } : {}),
      };

      // Optimistically update TanStack Query cache (deduped by clientId)
      queryClient.setQueryData<ExpenseDocument[]>(queryKey, (old = []) => [
        optimisticExpense,
        ...old.filter((e) => e.id !== clientId),
      ]);

      // Optimistically update Zustand store using the exact canonical clientId
      addExpenseOptimistic(optimisticExpense);

      return { previousExpenses, queryKey, tempId: clientId };
    },

    onError: (_err, _variables, context) => {
      if (context) {
        queryClient.setQueryData(context.queryKey, context.previousExpenses);
        removeExpenseOptimistic(context.tempId);
      }
    },

    onSettled: (_data, _error, { householdId }) => {
      queryClient.invalidateQueries({ queryKey: [EXPENSES_QUERY_KEY, householdId] });
      queryClient.invalidateQueries({ queryKey: ['budget', householdId] });
    },
  });
}

/**
 * Mutation hook to soft-delete an expense with immediate UI removal
 * and automatic undo rollback capabilities.
 */
export function useDeleteExpenseMutation() {
  const queryClient = useQueryClient();
  const { loadedMonths, removeExpenseOptimistic, restoreExpenseOptimistic } = useStore();

  return useMutation({
    mutationFn: ({ householdId, expense }: DeleteExpenseMutationVariables) =>
      expenseRepository.softDeleteExpense(
        householdId,
        expense.id,
        expense.amount,
        expense.month,
        expense.type,
        expense.accountId || (expense.fromSavings ? 'savings' : 'cash'),
        Boolean(expense.affectAccountBalance || expense.fromSavings),
        Boolean(expense.fromSavings)
      ),

    onMutate: async ({ householdId, expense }) => {
      const queryKey = getExpensesQueryKey(householdId, loadedMonths);

      await queryClient.cancelQueries({ queryKey: [EXPENSES_QUERY_KEY, householdId] });

      const previousExpenses = queryClient.getQueryData<ExpenseDocument[]>(queryKey) ?? [];

      // Optimistically remove from TanStack Query cache
      queryClient.setQueryData<ExpenseDocument[]>(queryKey, (old = []) =>
        old.filter((e) => e.id !== expense.id)
      );

      // Optimistically remove from Zustand store
      removeExpenseOptimistic(expense.id);

      return { previousExpenses, queryKey, expense };
    },

    onError: (_err, _variables, context) => {
      if (context) {
        queryClient.setQueryData(context.queryKey, context.previousExpenses);
        restoreExpenseOptimistic(context.expense);
      }
    },

    onSettled: (_data, _error, { householdId }) => {
      queryClient.invalidateQueries({ queryKey: [EXPENSES_QUERY_KEY, householdId] });
      queryClient.invalidateQueries({ queryKey: ['budget', householdId] });
    },
  });
}

/**
 * Mutation hook to edit an expense with immediate cache update and rollback.
 */
export function useUpdateExpenseMutation() {
  const queryClient = useQueryClient();
  const { loadedMonths, updateExpenseOptimistic } = useStore();

  return useMutation({
    mutationFn: ({ householdId, input, previousExpense }: UpdateExpenseMutationVariables) =>
      expenseRepository.editExpense(
        householdId,
        input,
        previousExpense.amount,
        previousExpense.month,
        previousExpense.type,
        previousExpense.accountId || (previousExpense.fromSavings ? 'savings' : 'cash'),
        Boolean(previousExpense.affectAccountBalance || previousExpense.fromSavings),
        Boolean(previousExpense.fromSavings)
      ),

    onMutate: async ({ householdId, input }) => {
      const queryKey = getExpensesQueryKey(householdId, loadedMonths);

      await queryClient.cancelQueries({ queryKey: [EXPENSES_QUERY_KEY, householdId] });

      const previousExpenses = queryClient.getQueryData<ExpenseDocument[]>(queryKey) ?? [];

      const parsedDate = parseExpenseDate(input.date);
      const newMonth = getLocalMonthString(parsedDate);

      // Optimistically patch cache
      queryClient.setQueryData<ExpenseDocument[]>(queryKey, (old = []) =>
        old.map((e) =>
          e.id === input.id
            ? {
                ...e,
                amount: input.amount,
                categoryId: input.categoryId,
                note: input.note?.trim() || null,
                date: Timestamp.fromDate(parsedDate),
                month: newMonth,
                type: input.type || 'expense',
                accountId: input.accountId || (input.fromSavings ? 'savings' : 'cash'),
                affectAccountBalance: Boolean(input.affectAccountBalance || input.fromSavings),
                fromSavings: Boolean(input.fromSavings) && input.type !== 'income',
              }
            : e
        )
      );

      // Optimistically patch Zustand store
      updateExpenseOptimistic({
        id: input.id,
        amount: input.amount,
        categoryId: input.categoryId,
        note: input.note?.trim() || null,
        date: Timestamp.fromDate(parsedDate),
        month: newMonth,
        type: input.type || 'expense',
        accountId: input.accountId || (input.fromSavings ? 'savings' : 'cash'),
        affectAccountBalance: Boolean(input.affectAccountBalance || input.fromSavings),
        fromSavings: Boolean(input.fromSavings) && input.type !== 'income',
      });

      return { previousExpenses, queryKey };
    },

    onError: (_err, variables, context) => {
      if (context) {
        queryClient.setQueryData(context.queryKey, context.previousExpenses);
      }
      if (variables?.previousExpense) {
        updateExpenseOptimistic(variables.previousExpense);
      }
    },

    onSettled: (_data, _error, { householdId }) => {
      queryClient.invalidateQueries({ queryKey: [EXPENSES_QUERY_KEY, householdId] });
      queryClient.invalidateQueries({ queryKey: ['budget', householdId] });
    },
  });
}

/**
 * Mutation hook to restore a previously deleted expense (Undo action).
 */
export function useRestoreExpenseMutation() {
  const queryClient = useQueryClient();
  const { loadedMonths, restoreExpenseOptimistic, removeExpenseOptimistic } = useStore();

  return useMutation({
    mutationFn: ({ householdId, expense }: RestoreExpenseMutationVariables) =>
      expenseRepository.restoreExpense(
        householdId,
        expense.id,
        expense.amount,
        expense.month,
        expense.type,
        expense.accountId || (expense.fromSavings ? 'savings' : 'cash'),
        Boolean(expense.affectAccountBalance || expense.fromSavings),
        Boolean(expense.fromSavings)
      ),

    onMutate: async ({ householdId, expense }) => {
      const queryKey = getExpensesQueryKey(householdId, loadedMonths);

      await queryClient.cancelQueries({ queryKey: [EXPENSES_QUERY_KEY, householdId] });

      const previousExpenses = queryClient.getQueryData<ExpenseDocument[]>(queryKey) ?? [];

      // Optimistically restore in query cache
      queryClient.setQueryData<ExpenseDocument[]>(queryKey, (old = []) => [expense, ...old]);

      // Optimistically restore in Zustand store
      restoreExpenseOptimistic(expense);

      return { previousExpenses, queryKey, expense };
    },

    onError: (_err, _variables, context) => {
      if (context) {
        queryClient.setQueryData(context.queryKey, context.previousExpenses);
        removeExpenseOptimistic(context.expense.id);
      }
    },

    onSettled: (_data, _error, { householdId }) => {
      queryClient.invalidateQueries({ queryKey: [EXPENSES_QUERY_KEY, householdId] });
      queryClient.invalidateQueries({ queryKey: ['budget', householdId] });
    },
  });
}
