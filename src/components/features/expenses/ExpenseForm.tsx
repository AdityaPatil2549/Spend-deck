'use client';
import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Tag,
  Trash as Trash2,
  Money as Banknote,
  DeviceMobile as Smartphone,
  CreditCard,
} from '@phosphor-icons/react/dist/ssr';
import { useHaptic } from '@/hooks/useHaptic';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { AnimatedDatePicker } from '@/components/ui/AnimatedDatePicker';
import { AnimatedTimePicker } from '@/components/ui/AnimatedTimePicker';
import { AnimatedSelect } from '@/components/ui/AnimatedSelect';
import { CategoryPicker } from '@/components/shared/CategoryPicker';
import { useStore } from '@/store';
import { parseExpenseDate } from '@/lib/expenses/index';
import {
  useAddExpenseMutation,
  useUpdateExpenseMutation,
  useDeleteExpenseMutation,
} from '@/hooks/mutations/useExpenseMutations';
import { dateToInputValue } from '@/lib/utils/date';
import { getLocalMonthString } from '@/lib/date-sharding';
import { predictCategory } from '@/lib/ml/categorizer';
import { formatCurrency } from '@/lib/utils';
import {
  evaluateCalculatorExpression,
  formatExpressionDisplay,
} from '@/lib/utils/calculator';
import {
 MAX_EXPENSE_AMOUNT,
 MIN_EXPENSE_AMOUNT,
 MAX_NOTE_LENGTH,
 CURRENCY_SYMBOL,
} from '@/config/constants';
import { normalizeAccounts } from '@/lib/accounts/normalize';
import { DEFAULT_CATEGORY_ID } from '@/config/categories';
import { GUEST_HOUSEHOLD_ID } from '@/lib/demo/guestData';
import type { ExpenseDocument } from '@/types/firestore';

const expenseSchema = z.object({
  type: z.enum(['expense', 'income']),
  amount: z
    .number()
    .min(MIN_EXPENSE_AMOUNT, 'Amount must be greater than 0')
    .max(MAX_EXPENSE_AMOUNT, `Amount cannot exceed ${CURRENCY_SYMBOL}10,00,000`),
  categoryId: z.string().min(1, 'Select a category'),
  note: z.string().max(MAX_NOTE_LENGTH, `Max ${MAX_NOTE_LENGTH} characters`).optional(),
  date: z.string().min(1, 'Date is required'),
  accountId: z.string().optional(),
  affectAccountBalance: z.boolean().optional(),
});

type ExpenseFormValues = z.infer<typeof expenseSchema>;

interface ExpenseFormProps {
  editingExpense?: ExpenseDocument | null;
  initialCategoryId?: string | null;
  initialDate?: string | null;
  onSuccess: () => void;
}

/**
 * Add / Edit Expense form.
 * Handles both create and update flows via a single form.
 * Validates with Zod, submits with optimistic UI.
 */
export const ExpenseForm = ({
  editingExpense,
  initialCategoryId,
  initialDate,
  onSuccess,
}: ExpenseFormProps) => {
  const user = useStore((s) => s.user);
  const householdId = useStore((s) => s.householdId);
  const categoriesMap = useStore((s) => s.categoriesMap);
  const addToast = useStore((s) => s.addToast);
  const adjustTotalSpentOptimistic = useStore((s) => s.adjustTotalSpentOptimistic);
  const updateAccountInStore = useStore((s) => s.updateAccountInStore);

  const addExpenseMutation = useAddExpenseMutation();
  const updateExpenseMutation = useUpdateExpenseMutation();
  const deleteExpenseMutation = useDeleteExpenseMutation();

  const isEdit = !!editingExpense;
  const haptic = useHaptic();

  // Amount expression state
  const [expr, setExpr] = useState<string>(() =>
    editingExpense?.amount ? String(editingExpense.amount) : ''
  );

  // ML Auto-Categorization State
  const [isAutoCategorized, setIsAutoCategorized] = useState(false);
  const [autoCategoryName, setAutoCategoryName] = useState<string | null>(null);
  const [userSelectedCategoryManually, setUserSelectedCategoryManually] = useState(false);

  const rawAccounts = useStore((s) => s.accounts);
  const accounts = useMemo(() => normalizeAccounts(rawAccounts), [rawAccounts]);
  const resolvedDefaultAccountId =
    accounts.find((a) => a.id === 'bank' || a.type === 'bank')?.id ||
    accounts[0]?.id ||
    'bank';

  const accountOptions = useMemo(() => {
    if (!accounts.length) {
      return [
        { label: 'UPI', value: 'bank' },
        { label: 'Cash', value: 'cash' },
      ];
    }
    const labelCounts = new Map<string, number>();
    accounts.forEach((a) => {
      const lbl = a.name || (a.type === 'bank' ? 'UPI' : 'Cash');
      labelCounts.set(lbl, (labelCounts.get(lbl) || 0) + 1);
    });

    const seenLabels = new Map<string, number>();
    return accounts.map((a) => {
      const baseLabel = a.name || (a.type === 'bank' ? 'UPI' : 'Cash');
      const count = labelCounts.get(baseLabel) || 0;
      if (count > 1) {
        const index = (seenLabels.get(baseLabel) || 0) + 1;
        seenLabels.set(baseLabel, index);
        return {
          label: `${baseLabel} (${a.type === 'bank' ? 'Account ' + index : a.id === 'cash' ? 'Primary' : 'Savings ' + index})`,
          value: a.id,
        };
      }
      return {
        label: baseLabel,
        value: a.id,
      };
    });
  }, [accounts]);

  const {
    register,
    handleSubmit,
    control,
    reset,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<ExpenseFormValues>({
    resolver: zodResolver(expenseSchema),
    defaultValues: {
      type: editingExpense?.type || 'expense',
      amount: editingExpense?.amount ?? undefined,
      categoryId: editingExpense?.categoryId ?? initialCategoryId ?? DEFAULT_CATEGORY_ID,
      note: editingExpense?.note ?? '',
      date: editingExpense
        ? dateToInputValue(editingExpense.date.toDate())
        : initialDate
          ? `${initialDate}T${dateToInputValue().split('T')[1] || '12:00'}`
          : dateToInputValue(),
      accountId: editingExpense?.accountId ?? resolvedDefaultAccountId,
      affectAccountBalance: Boolean(editingExpense?.affectAccountBalance),
    },
  });

  const currentDateTime = watch('date') || '';
  const currentType = watch('type');
  const currentAccountId = watch('accountId') || resolvedDefaultAccountId;
  const currentAffectAccountBalance = watch('affectAccountBalance') ?? false;
  const watchedNote = watch('note');
  const watchedAmount = watch('amount');
  const datePart = currentDateTime.includes('T') ? currentDateTime.split('T')[0] : '';
  const timePart = currentDateTime.includes('T') ? currentDateTime.split('T')[1] : '';

  const hasMathOperator = /[+\-*/×÷]/.test(expr.replace(/^-/, ''));
  const evaluatedExpr = evaluateCalculatorExpression(expr);

  const syncExpression = useCallback(
    (rawNext: string) => {
      const normalized = rawNext.replace(/×/g, '*').replace(/÷/g, '/');
      setExpr(normalized);
      const val = evaluateCalculatorExpression(normalized);
      if (val !== null && val > 0) {
        setValue('amount', val, { shouldValidate: true });
      } else {
        setValue('amount', 0, { shouldValidate: normalized.trim().length > 0 });
      }
    },
    [setValue]
  );

  // Intelligent real-time categorizer effect
  useEffect(() => {
    if (isEdit) return; // Never override existing transactions automatically
    if (userSelectedCategoryManually) return; // Respect manual selection by user
    if (!watchedNote || watchedNote.trim().length < 2) {
      setIsAutoCategorized(false);
      setAutoCategoryName(null);
      return;
    }

    const prediction = predictCategory(watchedNote, watchedAmount, currentType);
    if (prediction && prediction.confidence >= 0.65) {
      setValue('categoryId', prediction.categoryId, { shouldValidate: true });
      setIsAutoCategorized(true);
      const catName = categoriesMap.get(prediction.categoryId)?.name || prediction.categoryId;
      setAutoCategoryName(catName);
    }
  }, [watchedNote, watchedAmount, userSelectedCategoryManually, isEdit, currentType, categoriesMap, setValue]);

  const onSubmit = async (data: ExpenseFormValues) => {
    if (!user) return;
    const previousState = isEdit ? editingExpense : null;
    const currentMonth = useStore.getState().selectedMonth;
    const expenseMonth = getLocalMonthString(parseExpenseDate(data.date));

    try {
      if (isEdit && editingExpense) {
        await updateExpenseMutation.mutateAsync({
          householdId: householdId || user.uid,
          input: { ...data, id: editingExpense.id },
          previousExpense: editingExpense,
        });

        if (editingExpense.month === currentMonth && expenseMonth === currentMonth) {
          if (editingExpense.type === 'income' && data.type === 'expense') {
            adjustTotalSpentOptimistic(data.amount);
          } else if (editingExpense.type !== 'income' && data.type === 'income') {
            adjustTotalSpentOptimistic(-editingExpense.amount);
          } else if (data.type === 'expense') {
            adjustTotalSpentOptimistic(data.amount - editingExpense.amount);
          }
        } else if (editingExpense.month === currentMonth && editingExpense.type !== 'income') {
          adjustTotalSpentOptimistic(-editingExpense.amount);
        } else if (expenseMonth === currentMonth && data.type === 'expense') {
          adjustTotalSpentOptimistic(data.amount);
        }

        if (householdId === GUEST_HOUSEHOLD_ID) {
          const prevAccId = editingExpense.accountId || resolvedDefaultAccountId;
          const nextAccId = data.accountId || resolvedDefaultAccountId;
          const prevSigned = editingExpense.type === 'income' ? editingExpense.amount : -editingExpense.amount;
          const nextSigned = data.type === 'income' ? data.amount : -data.amount;
          const wasAffecting = Boolean(editingExpense.affectAccountBalance);
          const isNowAffecting = Boolean(data.affectAccountBalance);

          if (wasAffecting && isNowAffecting) {
            if (prevAccId === nextAccId) {
              updateAccountInStore(nextAccId, nextSigned - prevSigned);
            } else {
              updateAccountInStore(prevAccId, -prevSigned);
              updateAccountInStore(nextAccId, nextSigned);
            }
          } else if (wasAffecting && !isNowAffecting) {
            updateAccountInStore(prevAccId, -prevSigned);
          } else if (!wasAffecting && isNowAffecting) {
            updateAccountInStore(nextAccId, nextSigned);
          }
        }

        haptic.medium();
        addToast({ type: 'success', message: 'Transaction updated!' });
      } else {
        const chosenAccountId = data.accountId || resolvedDefaultAccountId;
        await addExpenseMutation.mutateAsync({
          householdId: householdId || user.uid,
          userId: user.uid,
          input: {
            ...data,
            accountId: chosenAccountId,
          },
        });

        if (data.type === 'expense' && expenseMonth === currentMonth) {
          adjustTotalSpentOptimistic(data.amount);
        }

        if (householdId === GUEST_HOUSEHOLD_ID && data.affectAccountBalance) {
          updateAccountInStore(chosenAccountId, data.type === 'income' ? data.amount : -data.amount);
        }

        haptic.success();
        addToast({ type: 'success', message: data.type === 'income' ? 'Income added' : 'Expense added' });
      }

      // Check category budget thresholds
      if (data.type === 'expense' && currentMonth === expenseMonth) {
        const { budget, expenses, categoriesMap } = useStore.getState();
        const limit = budget?.categoryBudgets?.[data.categoryId];
        if (limit) {
           const newTotal = expenses
             .filter((e) => !e.isDeleted && e.categoryId === data.categoryId && e.type !== 'income' && e.month === expenseMonth)
             .reduce((sum, e) => sum + e.amount, 0);
             
           const delta = isEdit ? (data.amount - (previousState?.amount || 0)) : data.amount;
           const oldTotal = newTotal - delta;
           
           const oldPercentage = oldTotal / limit;
           const newPercentage = newTotal / limit;
           const catName = categoriesMap.get(data.categoryId)?.name || 'Category';

           if (oldPercentage < 1 && newPercentage >= 1) {
             addToast({ type: 'error', message: `You exceeded your ${catName} limit!` });
           } else if (oldPercentage < 0.9 && newPercentage >= 0.9) {
             addToast({ type: 'warning', message: `You reached 90% of your ${catName} limit.` });
           } else if (oldPercentage < 0.5 && newPercentage >= 0.5) {
             addToast({ type: 'warning', message: `You reached 50% of your ${catName} limit.` });
           }
        }
      }

      setExpr('');
      reset();
      onSuccess();
    } catch (error: unknown) {
      console.error('Failed to save transaction:', error);
      addToast({ type: 'error', message: error instanceof Error ? error.message : 'Failed to save transaction' });
    }
  };

  const handleDelete = async () => {
    if (!editingExpense || !householdId || !user) return;
    try {
      if (editingExpense.type !== 'income') {
        adjustTotalSpentOptimistic(-editingExpense.amount);
      }

      await deleteExpenseMutation.mutateAsync({
        householdId,
        expense: editingExpense,
      });

      if (householdId === GUEST_HOUSEHOLD_ID && editingExpense.affectAccountBalance) {
        const accId = editingExpense.accountId || resolvedDefaultAccountId;
        updateAccountInStore(
          accId,
          editingExpense.type === 'income' ? -editingExpense.amount : editingExpense.amount
        );
      }

      addToast({ type: 'success', message: 'Transaction deleted' });
      onSuccess();
    } catch (error: unknown) {
      console.error('Failed to delete transaction:', error);
      if (editingExpense.type !== 'income') {
        adjustTotalSpentOptimistic(editingExpense.amount);
      }
      addToast({ type: 'error', message: error instanceof Error ? error.message : 'Failed to delete transaction' });
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
      {/* Top Row: Compact Type + Account Quick Pills */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex bg-theme-surface p-1 rounded-xl border border-theme-border/60">
          <button
            type="button"
            onClick={() => setValue('type', 'expense')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all ${
              currentType === 'expense'
                ? 'bg-theme-base text-theme-primary shadow-sm'
                : 'text-theme-secondary hover:text-theme-primary'
            }`}
          >
            Expense
          </button>
          <button
            type="button"
            onClick={() => setValue('type', 'income')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all ${
              currentType === 'income'
                ? 'bg-theme-base text-theme-positive shadow-sm'
                : 'text-theme-secondary hover:text-theme-positive'
            }`}
          >
            Income
          </button>
        </div>

        <div className="flex items-center gap-1 bg-theme-surface p-1 rounded-xl border border-theme-border/60">
          {accountOptions.slice(0, 2).map((acc) => {
            const isSelected = currentAccountId === acc.value;
            const isCash = acc.value === 'cash' || acc.label.toLowerCase().includes('cash');
            const isBank = acc.value === 'bank' || acc.label.toLowerCase().includes('upi') || acc.label.toLowerCase().includes('bank');
            return (
              <button
                key={acc.value}
                type="button"
                onClick={() => {
                  setValue('accountId', acc.value, { shouldValidate: true });
                  haptic.light();
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  isSelected
                    ? 'bg-theme-accent text-theme-on-accent shadow-sm'
                    : 'text-theme-secondary hover:text-theme-primary'
                }`}
              >
                {isCash ? (
                  <Banknote className="w-3.5 h-3.5" />
                ) : isBank ? (
                  <Smartphone className="w-3.5 h-3.5" />
                ) : (
                  <CreditCard className="w-3.5 h-3.5" />
                )}
                <span>{acc.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Calculator Expression Hero Amount + Live Readout */}
      <div>
        <div className="mb-1.5">
          <label
            htmlFor="expense-amount-input"
            className="text-xs font-semibold uppercase tracking-wider text-theme-secondary font-body block"
          >
            Amount
          </label>
        </div>

        {/* Hidden registered input for React Hook Form */}
        <input type="hidden" {...register('amount', { valueAsNumber: true })} />

        <div className="relative flex items-center">
          <span className="absolute left-4 text-theme-secondary font-bold text-xl pointer-events-none select-none">
            {CURRENCY_SYMBOL}
          </span>
          <input
            id="expense-amount-input"
            name="expressionAmount"
            type="text"
            inputMode="decimal"
            value={formatExpressionDisplay(expr)}
            onChange={(e) => syncExpression(e.target.value)}
            placeholder="0 or 180+45"
            autoFocus
            className="w-full pl-10 pr-24 py-3.5 text-3xl sm:text-4xl font-mono tabular-nums font-bold rounded-2xl border-2 bg-theme-elevated text-theme-primary placeholder:text-theme-tertiary placeholder:text-2xl border-theme-border/60 focus:border-theme-accent focus:outline-none focus:ring-2 focus:ring-theme-accent/30 transition-all duration-150"
            aria-label="Expense amount or math expression in rupees"
            aria-invalid={!!errors.amount}
          />
          {hasMathOperator && evaluatedExpr !== null && evaluatedExpr > 0 && (
            <span className="absolute right-3 px-2.5 py-1 rounded-lg bg-theme-accent/15 border border-theme-accent/30 text-theme-accent text-xs font-mono font-bold tabular-nums pointer-events-none">
              = {formatCurrency(evaluatedExpr)}
            </span>
          )}
        </div>

        {errors.amount && (
          <p className="mt-1.5 text-xs text-theme-danger font-medium" role="alert">
            {errors.amount.message}
          </p>
        )}
      </div>

      {/* Category Picker */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <label className="text-xs font-semibold uppercase tracking-wider text-theme-secondary block font-body">
            Category
          </label>
          {isAutoCategorized && autoCategoryName && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-theme-accent bg-theme-accent/10 px-2 py-0.5 rounded-md border border-theme-accent/25">
              <Tag className="w-3 h-3 stroke-[2]" />
              Auto: {autoCategoryName}
            </span>
          )}
        </div>
        <Controller
          name="categoryId"
          control={control}
          render={({ field }) => (
            <CategoryPicker
              selectedId={field.value}
              onSelect={(catId) => {
                field.onChange(catId);
                setUserSelectedCategoryManually(true);
                setIsAutoCategorized(false);
                setAutoCategoryName(null);
              }}
              type={currentType}
            />
          )}
        />
        {errors.categoryId && (
          <p className="mt-1 text-xs text-theme-danger font-medium" role="alert">
            {errors.categoryId.message}
          </p>
        )}
      </div>

      {/* Note Input */}
      <Input
        label="Note (optional)"
        placeholder="Merchant or description (triggers auto-category)"
        {...register('note')}
        error={errors.note?.message}
        maxLength={MAX_NOTE_LENGTH}
      />

      {/* Date & Time Pickers */}
      <div className="grid grid-cols-2 gap-3">
        <AnimatedDatePicker
          label="Date"
          value={datePart}
          onChange={(newDate) => {
            if (newDate) {
              setValue('date', `${newDate}T${timePart || '12:00'}`, { shouldValidate: true });
            }
          }}
        />
        <AnimatedTimePicker
          label="Time"
          value={timePart}
          onChange={(newTime) => {
            if (newTime) {
              setValue('date', `${datePart || dateToInputValue().split('T')[0]}T${newTime}`, { shouldValidate: true });
            }
          }}
        />
      </div>

      {accountOptions.length > 2 && (
        <div>
          <label className="text-xs font-medium text-theme-secondary mb-1.5 block font-body">
            All Accounts
          </label>
          <AnimatedSelect
            value={currentAccountId}
            onChange={(val) => setValue('accountId', val, { shouldValidate: true })}
            options={accountOptions}
          />
        </div>
      )}

      {/* Savings Reserve Opt-In Toggle */}
      <button
        type="button"
        role="switch"
        aria-checked={currentAffectAccountBalance}
        data-testid="toggle-affect-account-balance"
        onClick={() => {
          setValue('affectAccountBalance', !currentAffectAccountBalance, { shouldValidate: true });
          haptic.light();
        }}
        className={`flex items-center justify-between gap-3 w-full px-3.5 py-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
          currentAffectAccountBalance
            ? 'bg-theme-accent/10 border-theme-accent/40'
            : 'bg-theme-surface/70 border-theme-border/60 hover:border-theme-border'
        }`}
      >
        <div className="min-w-0">
          <p className="text-xs font-semibold text-theme-primary">
            Also update Savings Reserve
          </p>
          <p className="text-[11px] text-theme-secondary mt-0.5 leading-snug">
            {currentAffectAccountBalance
              ? `Will ${currentType === 'income' ? 'add to' : 'deduct from'} your Savings & Accounts balance.`
              : 'Monthly Budget only — Savings & Accounts stays untouched.'}
          </p>
        </div>
        <span
          aria-hidden="true"
          className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
            currentAffectAccountBalance ? 'bg-theme-accent' : 'bg-theme-border'
          }`}
        >
          <span
            className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
              currentAffectAccountBalance ? 'translate-x-4' : 'translate-x-1'
            }`}
          />
        </span>
      </button>

      {/* Sticky Submit / Actions */}
      <div className="sticky bottom-0 z-20 flex gap-3 pt-3 pb-1 mt-2 bg-theme-surface/95 backdrop-blur-md border-t border-theme-border/30 -mx-1 px-1 sm:static sm:bg-transparent sm:backdrop-blur-none sm:border-0 sm:p-0 sm:m-0">
        <Button
          type="submit"
          variant="primary"
          size="lg"
          className="flex-1 font-bold"
          isLoading={isSubmitting}
        >
          {isEdit ? 'Update Transaction' : currentType === 'income' ? 'Save Income' : 'Save Expense'}
        </Button>
        {isEdit && (
          <Button
            type="button"
            variant="outline"
            size="lg"
            onClick={handleDelete}
            className="text-theme-danger border-theme-danger/30 hover:bg-theme-danger/10 hover:border-theme-danger/60 transition-colors px-4 flex-shrink-0"
            disabled={isSubmitting}
            title="Delete Expense"
          >
            <Trash2 className="w-5 h-5" />
          </Button>
        )}
      </div>
    </form>
  );
};
