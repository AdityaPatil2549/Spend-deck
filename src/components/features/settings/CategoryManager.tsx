'use client';

import React, { useState } from 'react';
import { useStore } from '@/store';
import { Button } from '@/components/ui/Button';
import { CategoryIcon } from '@/components/shared/CategoryIcon';
import { CategoryForm } from './CategoryForm';
import { MAX_CUSTOM_CATEGORIES } from '@/config/constants';
import { PRESET_CATEGORIES } from '@/config/categories';
import {
  ArrowDown,
  ArrowUp,
  ArrowLineUp as ArrowUpToLine,
  PencilSimple as Edit2,
  ArrowsClockwise as RotateCcw,
  Trash as Trash2,
} from '@phosphor-icons/react/dist/ssr';
import type { CategoryDocument } from '@/types/firestore';
import { deleteCustomCategory, saveCategoryOrder } from '@/lib/categories/index';

export const CategoryManager = () => {
  const {
    householdId,
    categories,
    removeCategoryOptimistic,
    reorderCategoriesOptimistic,
    restoreCategoriesSnapshot,
    addToast,
  } = useStore();

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<CategoryDocument | null>(null);
  const [currentType, setCurrentType] = useState<'expense' | 'income'>('expense');
  const [isSavingOrder, setIsSavingOrder] = useState(false);

  const typeCategories = categories.filter((c) => (c.type || 'expense') === currentType);
  const customCategories = typeCategories.filter((c) => !c.isDefault);

  const canAddMore = customCategories.length < MAX_CUSTOM_CATEGORIES;

  const persistSequence = async (nextTypeList: CategoryDocument[], toastMessage?: string) => {
    if (!householdId) return;
    const previousSnapshot = categories;
    const updatedAll = reorderCategoriesOptimistic(nextTypeList, currentType);

    if (householdId !== 'guest_demo_household') {
      setIsSavingOrder(true);
      try {
        await saveCategoryOrder(
          householdId,
          updatedAll.map((cat, idx) => ({
            id: cat.id,
            order: typeof cat.order === 'number' ? cat.order : idx,
          }))
        );
      } catch {
        restoreCategoriesSnapshot(previousSnapshot);
        addToast({ type: 'error', message: 'Failed to save category sequence' });
        setIsSavingOrder(false);
        return;
      }
      setIsSavingOrder(false);
    }

    if (toastMessage) {
      addToast({ type: 'success', message: toastMessage });
    }
  };

  const handleMoveInFullList = async (index: number, direction: 'up' | 'down' | 'top') => {
    if (isSavingOrder) return;
    const targetIndex =
      direction === 'top' ? 0 : direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= typeCategories.length || targetIndex === index) {
      return;
    }

    const nextList = [...typeCategories];
    const [moved] = nextList.splice(index, 1);
    nextList.splice(targetIndex, 0, moved);
    await persistSequence(nextList);
  };

  const handleMoveWithinCustom = async (customIndex: number, direction: 'up' | 'down') => {
    if (isSavingOrder) return;
    const swapCustomIndex = direction === 'up' ? customIndex - 1 : customIndex + 1;
    if (swapCustomIndex < 0 || swapCustomIndex >= customCategories.length) return;

    const currentCat = customCategories[customIndex];
    const targetCat = customCategories[swapCustomIndex];

    const idxA = typeCategories.findIndex((c) => c.id === currentCat.id);
    const idxB = typeCategories.findIndex((c) => c.id === targetCat.id);
    if (idxA === -1 || idxB === -1) return;

    const nextList = [...typeCategories];
    [nextList[idxA], nextList[idxB]] = [nextList[idxB], nextList[idxA]];
    await persistSequence(nextList);
  };

  const handleResetSequence = async () => {
    if (isSavingOrder) return;
    const presetOrderMap = new Map(PRESET_CATEGORIES.map((p, idx) => [p.id, idx]));
    const presets = typeCategories
      .filter((c) => c.isDefault)
      .sort(
        (a, b) =>
          (presetOrderMap.get(a.id) ?? Number.MAX_SAFE_INTEGER) -
          (presetOrderMap.get(b.id) ?? Number.MAX_SAFE_INTEGER)
      );
    const customs = typeCategories.filter((c) => !c.isDefault);
    await persistSequence([...presets, ...customs], 'Category sequence reset to default');
  };

  const handleEdit = (category: CategoryDocument) => {
    setEditingCategory(category);
    setIsFormOpen(true);
  };

  const handleDelete = async (category: CategoryDocument) => {
    if (!householdId) return;
    if (confirm(`Are you sure you want to delete "${category.name}"? Existing ${currentType}s will show as "Misc".`)) {
      try {
        if (householdId !== 'guest_demo_household') {
          await deleteCustomCategory(householdId, category.id);
        }
        removeCategoryOptimistic(category.id);
        addToast({ type: 'success', message: 'Category deleted' });
      } catch {
        addToast({ type: 'error', message: 'Failed to delete category' });
      }
    }
  };

  return (
    <div className="space-y-8">
      {/* Type Toggle */}
      <div className="flex bg-theme-surface p-1 rounded-xl mb-6 border border-theme-border/50">
        <button
          type="button"
          onClick={() => setCurrentType('expense')}
          className={`flex-1 py-2 text-sm font-medium rounded-lg transition-all cursor-pointer ${
            currentType === 'expense'
              ? 'bg-theme-base text-theme-primary shadow-sm'
              : 'text-theme-secondary hover:text-theme-primary'
          }`}
        >
          Expense
        </button>
        <button
          type="button"
          onClick={() => setCurrentType('income')}
          className={`flex-1 py-2 text-sm font-medium rounded-lg transition-all cursor-pointer ${
            currentType === 'income'
              ? 'bg-theme-base text-[#10b981] shadow-sm'
              : 'text-theme-secondary hover:text-[#10b981]'
          }`}
        >
          Income
        </button>
      </div>

      {/* Custom Categories */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h4 className="font-medium text-theme-primary">Custom Categories</h4>
          <span className="text-xs font-semibold px-2 py-1 bg-theme-elevated text-theme-tertiary rounded-full">
            {customCategories.length} / {MAX_CUSTOM_CATEGORIES}
          </span>
        </div>

        {customCategories.length === 0 ? (
          <p className="text-sm text-theme-secondary p-4 bg-theme-surface rounded-xl border border-theme-border/50">
            No custom categories yet. Add one below!
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {customCategories.map((cat, idx) => (
              <div
                key={cat.id}
                className="flex items-center justify-between p-3 bg-theme-surface rounded-xl border border-theme-border/50"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-8 h-8 rounded-full flex items-center justify-center text-sm shrink-0"
                    style={{ backgroundColor: `${cat.color}22`, color: cat.color }}
                  >
                    {cat.icon ? <CategoryIcon iconName={cat.icon} size={16} /> : cat.emoji}
                  </div>
                  <span className="font-medium text-sm text-theme-primary truncate">{cat.name}</span>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    aria-label={`Move custom category ${cat.name} up`}
                    disabled={idx === 0 || isSavingOrder}
                    onClick={() => void handleMoveWithinCustom(idx, 'up')}
                    className="p-1.5 text-theme-secondary hover:text-theme-primary hover:bg-theme-elevated rounded-md transition-colors disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Move custom category ${cat.name} down`}
                    disabled={idx === customCategories.length - 1 || isSavingOrder}
                    onClick={() => void handleMoveWithinCustom(idx, 'down')}
                    className="p-1.5 text-theme-secondary hover:text-theme-primary hover:bg-theme-elevated rounded-md transition-colors disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Edit ${cat.name}`}
                    onClick={() => handleEdit(cat)}
                    className="p-1.5 text-theme-secondary hover:text-theme-primary hover:bg-theme-elevated rounded-md transition-colors cursor-pointer"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${cat.name}`}
                    onClick={() => void handleDelete(cat)}
                    className="p-1.5 text-rose-500 hover:text-rose-600 hover:bg-rose-500/10 rounded-md transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="mt-4">
          <Button
            variant="outline"
            onClick={() => {
              setEditingCategory(null);
              setIsFormOpen(true);
            }}
            disabled={!canAddMore}
          >
            + Add Custom Category
          </Button>
          {!canAddMore && (
            <p className="text-xs text-theme-tertiary mt-2">
              You have reached the maximum number of custom categories.
            </p>
          )}
        </div>
      </div>

      {/* Priority & Display Sequence (Controls order in Add Expense, Limits, etc.) */}
      <div className="pt-6 border-t border-theme-border/30 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h4 className="font-medium text-theme-primary">Category Priority &amp; Sequence</h4>
            <p className="text-xs text-theme-secondary mt-0.5">
              Reorder any category to customize how it appears in Add Expense and Category Limits.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleResetSequence()}
            disabled={isSavingOrder}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-theme-surface border border-theme-border/60 hover:bg-theme-elevated text-xs font-semibold text-theme-secondary hover:text-theme-primary transition-colors self-start sm:self-auto cursor-pointer disabled:opacity-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Order</span>
          </button>
        </div>

        <div className="space-y-2">
          {typeCategories.map((cat, idx) => (
            <div
              key={cat.id}
              data-testid={`sequence-item-${cat.id}`}
              className="flex items-center justify-between gap-3 px-3.5 py-2.5 bg-theme-surface/80 rounded-2xl border border-theme-border/50"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-6 text-xs font-mono font-bold text-theme-tertiary tabular-nums shrink-0">
                  #{idx + 1}
                </span>
                <div
                  className="w-8 h-8 rounded-full flex items-center justify-center text-sm shrink-0"
                  style={{ backgroundColor: `${cat.color}22`, color: cat.color }}
                >
                  {cat.icon ? <CategoryIcon iconName={cat.icon} size={16} /> : cat.emoji}
                </div>
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-sm font-medium text-theme-primary truncate">{cat.name}</span>
                  {!cat.isDefault && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-theme-accent/15 text-theme-accent shrink-0">
                      Custom
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  aria-label={`Move ${cat.name} to top`}
                  title="Pin to #1"
                  disabled={idx === 0 || isSavingOrder}
                  onClick={() => void handleMoveInFullList(idx, 'top')}
                  className="p-1.5 text-theme-secondary hover:text-theme-accent hover:bg-theme-elevated rounded-lg transition-colors disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                >
                  <ArrowUpToLine className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label={`Move ${cat.name} up`}
                  title="Move up"
                  disabled={idx === 0 || isSavingOrder}
                  onClick={() => void handleMoveInFullList(idx, 'up')}
                  className="p-1.5 text-theme-secondary hover:text-theme-primary hover:bg-theme-elevated rounded-lg transition-colors disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label={`Move ${cat.name} down`}
                  title="Move down"
                  disabled={idx === typeCategories.length - 1 || isSavingOrder}
                  onClick={() => void handleMoveInFullList(idx, 'down')}
                  className="p-1.5 text-theme-secondary hover:text-theme-primary hover:bg-theme-elevated rounded-lg transition-colors disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {isFormOpen && (
        <CategoryForm
          editingCategory={editingCategory}
          type={currentType}
          onClose={() => setIsFormOpen(false)}
        />
      )}
    </div>
  );
};
