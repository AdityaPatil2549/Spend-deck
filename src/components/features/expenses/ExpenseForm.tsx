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
import {
  DEFAULT_SAVINGS_ACCOUNT_ID,
  getTotalSavingsBalance,
} from '@/lib/accounts/savings';
import { DEFAULT_CATEGORY_ID } from '@/config/categories';
import type { ExpenseDocument } from '@/types/firestore';

const expenseSchema = z.object({
  type: z.enum(['expense', 'income']),
  fromSavings: z.boolean().optional(),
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
  const totalSavingsBalance = useMemo(() => getTotalSavingsBalance(accounts), [accounts]);
  const resolvedDefaultAccountId =
    accounts.find((a) => a.id === 'bank' || a.type === 'bank')?.id ||
    'bank';

  const savingsBuckets = useMemo(() => {
    const bankAcc = accounts.find((a) => a.id === 'bank' || a.type === 'bank');
    const cashAcc = accounts.find((a) => a.id === 'cash' || a.type === 'cash');
    const vaultAcc = accounts.find((a) => a.id === DEFAULT_SAVINGS_ACCOUNT_ID);
    const list = [
      { id: bankAcc?.id || 'bank', label: 'UPI', balance: Number(bankAcc?.balance) || 0 },
      { id: cashAcc?.id || 'cash', label: 'Cash', balance: Number(cashAcc?.balance) || 0 },
    ];
    if (vaultAcc && (Number(vaultAcc.balance) || 0) !== 0) {
      list.push({
        id: vaultAcc.id,
        label: 'Savings Vault',
        balance: Number(vaultAcc.balance) || 0,
      });
    }
    return list;
  }, [accounts]);

  const accountOptions = useMemo(() => {
    const paymentAccounts = accounts.filter(
      (a) => a.id !== DEFAULT_SAVINGS_ACCOUNT_ID && a.type !== 'savings'
    );
    if (!paymentAccounts.length) {
      return [
        { label: 'UPI', value: 'bank' },
        { label: 'Cash', value: 'cash' },
      ];
    }
    const labelCounts = new Map<string, number>();
    paymentAccounts.forEach((a) => {
      const lbl = a.name || (a.type === 'bank' ? 'UPI' : 'Cash');
      labelCounts.set(lbl, (labelCounts.get(lbl) || 0) + 1);
    });

    const seenLabels = new Map<string, number>();
    return paymentAccounts.map((a) => {
      const baseLabel = a.name || (a.type === 'bank' ? 'UPI' : 'Cash');
      const count = labelCounts.get(baseLabel) || 0;
      if (count > 1) {
        const index = (seenLabels.get(baseLabel) || 0) + 1;
        seenLabels.set(baseLabel, index);
        return {
          label: `${baseLabel} (${a.type === 'bank' ? 'Account ' + index : 'Wallet ' + index})`,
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
      fromSavings: Boolean(editingExpense?.fromSavings),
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
  const currentFromSavings = Boolean(watch('fromSavings')) && currentType !== 'income';
  const currentAccountId = watch('accountId') || resolvedDefaultAccountId;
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
    const activeHouseholdId = householdId || user.uid;
    const isNextFromSavings = Boolean(data.fromSavings) && data.type !== 'income';

    try {
      if (isEdit && editingExpense) {
        const wasFromSavings = Boolean(editingExpense.fromSavings) && editingExpense.type !== 'income';
        const prevAccId = editingExpense.accountId || (wasFromSavings ? DEFAULT_SAVINGS_ACCOUNT_ID : resolvedDefaultAccountId);
        const nextAccId = data.accountId || resolvedDefaultAccountId;
        const nextAffect = isNextFromSavings;

        if (isNextFromSavings) {
          const targetBucket = savingsBuckets.find((b) => b.id === nextAccId);
          const available = targetBucket ? targetBucket.balance : totalSavingsBalance;
          const requiredAdditional =
            wasFromSavings && prevAccId === nextAccId
              ? Math.max(0, data.amount - editingExpense.amount)
              : data.amount;
          if (requiredAdditional > available) {
            const label = targetBucket?.label || 'Savings';
            addToast({
              type: 'error',
              message: `Insufficient ${label} Savings (${formatCurrency(available)} available)`,
            });
            return;
          }
        }

        await updateExpenseMutation.mutateAsync({
          householdId: activeHouseholdId,
          input: {
            ...data,
            id: editingExpense.id,
            accountId: nextAccId,
            fromSavings: isNextFromSavings,
            affectAccountBalance: nextAffect,
          },
          previousExpense: editingExpense,
        });

        const wasBudgetTracked = editingExpense.type !== 'income' && !wasFromSavings;
        const isNextBudgetTracked = data.type !== 'income' && !isNextFromSavings;

        const oldBudgetContrib = editingExpense.month === currentMonth && wasBudgetTracked ? editingExpense.amount : 0;
        const newBudgetContrib = expenseMonth === currentMonth && isNextBudgetTracked ? data.amount : 0;
        if (newBudgetContrib - oldBudgetContrib !== 0) {
          adjustTotalSpentOptimistic(newBudgetContrib - oldBudgetContrib);
        }

        const prevSigned = editingExpense.type === 'income' ? editingExpense.amount : -editingExpense.amount;
        const nextSigned = data.type === 'income' ? data.amount : -data.amount;
        const wasAffecting = wasFromSavings || Boolean(editingExpense.affectAccountBalance);

        if (wasAffecting && nextAffect) {
          if (prevAccId === nextAccId) {
            updateAccountInStore(nextAccId, nextSigned - prevSigned);
          } else {
            updateAccountInStore(prevAccId, -prevSigned);
            updateAccountInStore(nextAccId, nextSigned);
          }
        } else if (wasAffecting && !nextAffect) {
          updateAccountInStore(prevAccId, -prevSigned);
        } else if (!wasAffecting && nextAffect) {
          updateAccountInStore(nextAccId, nextSigned);
        }

        haptic.medium();
        addToast({ type: 'success', message: 'Transaction updated!' });
      } else {
        const chosenAccountId = data.accountId || resolvedDefaultAccountId;
        if (isNextFromSavings) {
          const targetBucket = savingsBuckets.find((b) => b.id === chosenAccountId);
          const available = targetBucket ? targetBucket.balance : totalSavingsBalance;
          if (data.amount > available) {
            const label = targetBucket?.label || 'Savings';
            addToast({
              type: 'error',
              message: `Insufficient ${label} Savings (${formatCurrency(available)} available)`,
            });
            return;
          }
        }

        await addExpenseMutation.mutateAsync({
          householdId: activeHouseholdId,
          userId: user.uid,
          input: {
            ...data,
            accountId: chosenAccountId,
            fromSavings: isNextFromSavings,
            affectAccountBalance: isNextFromSavings,
          },
        });

        if (data.type === 'expense' && !isNextFromSavings && expenseMonth === currentMonth) {
          adjustTotalSpentOptimistic(data.amount);
        }

        if (isNextFromSavings) {
          updateAccountInStore(chosenAccountId, -data.amount);
        }

        haptic.success();
        addToast({
          type: 'success',
          message: isNextFromSavings
            ? 'Spent from Savings (logged in Activity)'
            : data.type === 'income'
              ? 'Income added'
              : 'Expense added',
        });
      }

      // Check category budget thresholds (Monthly Budget expenses only)
      if (data.type === 'expense' && !isNextFromSavings && currentMonth === expenseMonth) {
        const { budget, expenses, categoriesMap } = useStore.getState();
        const limit = budget?.categoryBudgets?.[data.categoryId];
        if (limit) {
          const newTotal = expenses
            .filter((e) => !e.isDeleted && e.categoryId === data.categoryId && e.type !== 'income' && !e.fromSavings && e.month === expenseMonth)
            .reduce((sum, e) => sum + e.amount, 0);

          const wasBudgetExpense = Boolean(previousState && previousState.type !== 'income' && !previousState.fromSavings && previousState.month === expenseMonth);
          const delta = isEdit ? data.amount - (wasBudgetExpense ? previousState?.amount || 0 : 0) : data.amount;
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
      const wasFromSavings = Boolean(editingExpense.fromSavings);
      if (editingExpense.type !== 'income' && !wasFromSavings) {
        adjustTotalSpentOptimistic(-editingExpense.amount);
      }

      await deleteExpenseMutation.mutateAsync({
        householdId,
        expense: editingExpense,
      });

      if (wasFromSavings || editingExpense.affectAccountBalance) {
        const accId = editingExpense.accountId || (wasFromSavings ? DEFAULT_SAVINGS_ACCOUNT_ID : resolvedDefaultAccountId);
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
      {/* Top Row: Compact Type + Payment Mode Quick Pills */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex bg-theme-surface p-1 rounded-xl border border-theme-border/60">
          <button
            type="button"
            onClick={() => {
              setValue('type', 'expense');
              setValue('fromSavings', false);
            }}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
              currentType === 'expense' && !currentFromSavings
                ? 'bg-theme-base text-theme-primary shadow-sm'
                : 'text-theme-secondary hover:text-theme-primary'
            }`}
          >
            Expense
          </button>
          <button
            type="button"
            onClick={() => {
              setValue('type', 'income');
              setValue('fromSavings', false);
            }}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
              currentType === 'income'
                ? 'bg-theme-base text-theme-positive shadow-sm'
                : 'text-theme-secondary hover:text-theme-positive'
            }`}
          >
            Income
          </button>
          <button
            type="button"
            data-testid="expense-type-from-savings"
            onClick={() => {
              setValue('type', 'expense');
              setValue('fromSavings', true);
              const preferred =
                savingsBuckets.find((b) => b.id === currentAccountId && b.balance > 0) ||
                savingsBuckets.find((b) => b.balance > 0) ||
                savingsBuckets[0];
              if (preferred) {
                setValue('accountId', preferred.id, { shouldValidate: true });
              }
              haptic.light();
            }}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
              currentFromSavings
                ? 'bg-theme-accent text-theme-on-accent shadow-sm'
                : 'text-theme-secondary hover:text-theme-accent'
            }`}
          >
            From Savings
          </button>
        </div>

        {!currentFromSavings && (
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
        )}
      </div>

      {currentFromSavings && (
        <div className="px-3.5 py-2.5 rounded-xl bg-theme-accent/10 border border-theme-accent/30 text-xs text-theme-secondary space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span>Logs in Activity without affecting Monthly Budget.</span>
            <span className="font-mono font-semibold text-theme-primary shrink-0">
              Total: {formatCurrency(totalSavingsBalance)}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-theme-secondary mr-1">
              Deduct from:
            </span>
            {savingsBuckets.map((bucket) => {
              const selected = currentAccountId === bucket.id;
              return (
                <button
                  key={bucket.id}
                  type="button"
                  onClick={() => {
                    setValue('accountId', bucket.id, { shouldValidate: true });
                    haptic.light();
                  }}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                    selected
                      ? 'bg-theme-accent text-theme-on-accent border-theme-accent shadow-sm'
                      : 'bg-theme-base text-theme-secondary border-theme-border/60 hover:text-theme-primary'
                  }`}
                >
                  <span>{bucket.label}</span>
                  <span className="font-mono tabular-nums opacity-90">
                    ({formatCurrency(bucket.balance)})
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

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

      {!currentFromSavings && accountOptions.length > 2 && (
        <div>
          <label className="text-xs font-medium text-theme-secondary mb-1.5 block font-body">
            Payment Method
          </label>
          <AnimatedSelect
            value={currentAccountId}
            onChange={(val) => setValue('accountId', val, { shouldValidate: true })}
            options={accountOptions}
          />
        </div>
      )}

      {/* Sticky Submit / Actions */}
      <div className="sticky bottom-0 z-20 flex items-center gap-2.5 pt-3 pb-2 mt-2 bg-theme-surface border-t border-theme-border/40 -mx-1 px-1 sm:static sm:bg-transparent sm:border-0 sm:p-0 sm:m-0">
        <Button
          type="submit"
          variant="primary"
          size="lg"
          className="flex-1 min-w-0 font-bold"
          isLoading={isSubmitting}
        >
          {isEdit
            ? 'Update'
            : currentFromSavings
              ? 'Spend from Savings'
              : currentType === 'income'
                ? 'Save Income'
                : 'Save Expense'}
        </Button>
        {isEdit && (
          <Button
            type="button"
            variant="danger"
            size="lg"
            onClick={handleDelete}
            className="bg-theme-danger/10 border-theme-danger/50 text-theme-danger hover:bg-theme-danger/20 px-4 shrink-0"
            disabled={isSubmitting}
            aria-label="Delete Transaction"
          >
            <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Delete</span>
          </Button>
        )}
      </div>
    </form>
  );
};
