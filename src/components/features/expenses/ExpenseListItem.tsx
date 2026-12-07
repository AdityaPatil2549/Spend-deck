'use client';

import { useState } from 'react';
import { motion, useAnimation, PanInfo } from 'motion/react';
import {
  PencilSimple as Edit2,
  Trash as Trash2,
  ArrowDownRight,
  ArrowUpRight,
} from '@phosphor-icons/react/dist/ssr';
import { Badge } from '@/components/ui/Badge';
import { CategoryIcon } from '@/components/shared/CategoryIcon';
import { useStore } from '@/store';
import { useDeleteExpenseMutation, useRestoreExpenseMutation } from '@/hooks/mutations/useExpenseMutations';
import { formatCurrency } from '@/lib/utils/format';
import { formatTime } from '@/lib/utils/date';
import { UNDO_TOAST_DURATION_MS } from '@/config/constants';
import type { ExpenseDocument } from '@/types/firestore';
import { useHaptic } from '@/hooks/useHaptic';

interface ExpenseListItemProps {
  expense: ExpenseDocument;
  onEdit: (expense: ExpenseDocument) => void;
}

/**
 * Single row in the expense timeline.
 * Swipe left to delete.
 * Tapping expands to show the note and exact time.
 */
export const ExpenseListItem = ({ expense, onEdit }: ExpenseListItemProps) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [isSwipingLeft, setIsSwipingLeft] = useState(false);
  const controls = useAnimation();
  const haptic = useHaptic();
  
  const { user, householdId, addToast, adjustTotalSpentOptimistic, updateAccountInStore } = useStore();
  const deleteExpenseMutation = useDeleteExpenseMutation();
  const restoreExpenseMutation = useRestoreExpenseMutation();

  const storeCategories = useStore((s) => s.categories);
  const category =
    storeCategories.find((c) => c.id === expense.categoryId) ??
    useStore.getState().categoriesMap.get(expense.categoryId) ?? {
      name: 'Misc',
      icon: 'Package',
      color: '#6b7280',
    };

  const isIncome = expense.type === 'income';

  const handleDelete = async () => {
    if (!user) return;
    setIsSwipingLeft(true);

    // Animate out to the left
    await controls.start({ x: -100, opacity: 0, transition: { duration: 0.2 } });
    
    // Optimistic UI: remove from list immediately via mutation
    deleteExpenseMutation.mutate({
      householdId: householdId || user.uid,
      expense,
    });
    if (!isIncome && !expense.fromSavings) {
      adjustTotalSpentOptimistic(-expense.amount);
    }
    if (expense.fromSavings || expense.affectAccountBalance) {
      updateAccountInStore(
        expense.accountId || (expense.fromSavings ? 'savings' : 'bank'),
        isIncome ? -expense.amount : expense.amount
      );
    }

    addToast({
      type: 'warning',
      message: isIncome ? 'Income entry deleted.' : 'Expense deleted.',
      duration: UNDO_TOAST_DURATION_MS,
      actionLabel: 'Undo',
      onAction: async () => {
        // Restore optimistically via mutation
        restoreExpenseMutation.mutate({
          householdId: householdId || user.uid,
          expense,
        });
        if (!isIncome && !expense.fromSavings) {
          adjustTotalSpentOptimistic(expense.amount);
        }
        if (expense.fromSavings || expense.affectAccountBalance) {
          updateAccountInStore(
            expense.accountId || (expense.fromSavings ? 'savings' : 'bank'),
            isIncome ? expense.amount : -expense.amount
          );
        }
      },
    });
  };

  const handleDrag = (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    const swiping = info.offset.x < -8;
    if (swiping !== isSwipingLeft) {
      setIsSwipingLeft(swiping);
    }
  };

  const handleDragEnd = (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    const threshold = -80; // pixels swiped left
    if (info.offset.x < threshold) {
      haptic.heavy();
      void handleDelete();
    } else {
      setIsSwipingLeft(false);
      // snap back
      void controls.start({ x: 0, transition: { type: 'spring', stiffness: 300, damping: 25 } });
    }
  };

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, height: 0 }}
      transition={{ duration: 0.15, ease: 'easeOut' }}
      className="relative overflow-hidden"
    >
      {/* Background Actions (Swipe to Delete — rendered only while dragging left) */}
      {isSwipingLeft && (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-theme-danger flex items-center justify-end px-6"
        >
          <Trash2 className="w-5 h-5 text-white" />
        </div>
      )}

      {/* Draggable Foreground (100% opaque theme-matched surface & hover) */}
      <motion.div
        drag="x"
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={{ left: 0.8, right: 0 }}
        onDrag={handleDrag}
        onDragEnd={handleDragEnd}
        animate={controls}
        className="relative z-10 bg-theme-surface hover:bg-theme-surface-hover transition-colors"
      >
        <button
          className="w-full text-left focus:outline-none"
          onClick={() => setIsExpanded((p) => !p)}
          aria-expanded={isExpanded}
          aria-label={`${category.name} expense: ${formatCurrency(expense.amount)}`}
        >
          <div className="flex items-center gap-3.5 py-3 px-4">
            {/* Category icon bubble */}
            <div
              className="w-9 h-9 flex-shrink-0 rounded-xl flex items-center justify-center transition-transform group-hover:scale-105"
              style={{
                backgroundColor: `${category.color}18`,
                color: category.color,
                border: `1px solid ${category.color}25`,
              }}
              aria-hidden="true"
            >
              <CategoryIcon iconName={category.icon} size={18} />
            </div>

            {/* Text content */}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <p className="text-sm font-medium text-theme-primary truncate">
                  {category.name}
                </p>
                {expense.fromSavings && (
                  <span className="shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-theme-accent/15 text-theme-accent border border-theme-accent/30">
                    {expense.accountId === 'bank'
                      ? 'From Savings · UPI'
                      : expense.accountId === 'cash'
                        ? 'From Savings · Cash'
                        : 'From Savings'}
                  </span>
                )}
              </div>
              {expense.note && (
                <p className="text-xs text-theme-secondary truncate mt-0.5">
                  {expense.note}
                </p>
              )}
            </div>

            {/* Amount */}
            <div className="flex items-center gap-1.5 flex-shrink-0 text-right pl-3">
              {isIncome ? (
                <ArrowUpRight className="w-3.5 h-3.5 text-emerald-500" />
              ) : (
                <ArrowDownRight className="w-3.5 h-3.5 text-rose-500" />
              )}
              <span
                className={`text-sm font-semibold tabular-nums tracking-tight ${
                  isIncome ? 'text-emerald-500' : 'text-theme-primary'
                }`}
              >
                {isIncome ? '+' : ''}
                {formatCurrency(expense.amount)}
              </span>
            </div>
          </div>
        </button>

        {/* Expanded details */}
        {isExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="overflow-hidden bg-theme-elevated border-t border-theme-border/35"
          >
            <div className="flex items-center justify-between gap-2 px-4 py-2.5">
              <div className="flex items-center gap-2 min-w-0">
                <Badge
                  icon={category.icon}
                  name={category.name}
                  color={category.color}
                  size="sm"
                />
                <span className="text-xs text-theme-tertiary whitespace-nowrap">
                  {formatTime(expense.date)}
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onEdit(expense)}
                  className="inline-flex items-center gap-1.5 min-h-[36px] px-2.5 rounded-xl bg-theme-surface hover:bg-theme-surface-hover border border-theme-border/60 text-xs font-semibold text-theme-primary transition-colors cursor-pointer active:scale-95"
                  aria-label="Edit transaction"
                >
                  <Edit2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    haptic.medium();
                    void handleDelete();
                  }}
                  className="inline-flex items-center gap-1.5 min-h-[36px] px-2.5 rounded-xl bg-theme-danger/10 hover:bg-theme-danger/20 border border-theme-danger/35 text-xs font-semibold text-theme-danger transition-colors cursor-pointer active:scale-95"
                  aria-label="Delete transaction"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Delete</span>
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </motion.div>
    </motion.div>
  );
};
