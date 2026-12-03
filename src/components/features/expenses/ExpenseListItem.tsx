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
import { GUEST_HOUSEHOLD_ID } from '@/lib/demo/guestData';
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
    
    // Animate out to the left
    await controls.start({ x: -100, opacity: 0, transition: { duration: 0.2 } });
    
    // Optimistic UI: remove from list immediately via mutation
    deleteExpenseMutation.mutate({
      householdId: householdId || user.uid,
      expense,
    });
    if (!isIncome) {
      adjustTotalSpentOptimistic(-expense.amount);
    }
    if (householdId === GUEST_HOUSEHOLD_ID && expense.affectAccountBalance) {
      updateAccountInStore(expense.accountId || 'bank', isIncome ? -expense.amount : expense.amount);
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
        if (!isIncome) {
          adjustTotalSpentOptimistic(expense.amount);
        }
        if (householdId === GUEST_HOUSEHOLD_ID && expense.affectAccountBalance) {
          updateAccountInStore(expense.accountId || 'bank', isIncome ? expense.amount : -expense.amount);
        }
      },
    });
  };

  const handleDragEnd = (event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    const threshold = -80; // pixels swiped left
    if (info.offset.x < threshold) {
      haptic.heavy();
      handleDelete();
    } else {
      // snap back
      controls.start({ x: 0, transition: { type: 'spring', stiffness: 300, damping: 25 } });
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
      {/* Background Actions (Swipe to Delete) */}
      <div className="absolute inset-0 bg-rose-500 flex items-center justify-end px-6">
        <Trash2 className="w-5 h-5 text-white" />
      </div>

      {/* Draggable Foreground */}
      <motion.div
        drag="x"
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={{ left: 0.8, right: 0 }}
        onDragEnd={handleDragEnd}
        animate={controls}
        className="relative z-10 bg-theme-surface hover:bg-theme-surface-hover/70 transition-colors"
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
              <p className="text-sm font-medium text-theme-primary truncate">
                {category.name}
              </p>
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
            className="overflow-hidden bg-theme-surface-hover/50 border-t border-theme-border/25"
          >
            <div className="flex items-center justify-between px-4 py-2.5">
              <div className="flex items-center gap-2">
                <Badge
                  icon={category.icon}
                  name={category.name}
                  color={category.color}
                  size="sm"
                />
                <span className="text-xs text-theme-tertiary">
                  {formatTime(expense.date)}
                </span>
              </div>

              <div className="flex items-center gap-1">
                <button
                  onClick={() => onEdit(expense)}
                  className="p-1.5 rounded-lg hover:bg-theme-surface text-theme-secondary hover:text-theme-primary transition-colors touch-target shadow-sm"
                  aria-label="Edit expense inline"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </motion.div>
    </motion.div>
  );
};
