'use client';

import React from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Timestamp } from 'firebase/firestore';
import { useStore } from '@/store';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/Dialog';
import { addCustomCategory, updateCustomCategory } from '@/lib/categories/index';
import type { CategoryDocument } from '@/types/firestore';
import { CATEGORY_ICON_MAP, CATEGORY_ICON_NAMES } from '@/components/shared/CategoryIcon';

const COLORS = [
 '#ef4444', '#f97316', '#f59e0b', '#eab308', '#84cc16', 
 '#22c55e', '#10b981', '#06b6d4', '#3b82f6', '#6366f1', 
 '#8b5cf6', '#d946ef', '#f43f5e',
];

const categorySchema = z.object({
  name: z.string().min(1, 'Name is required').max(20, 'Max 20 characters'),
  icon: z.string().min(1, 'Icon is required'),
  color: z.string().min(1, 'Color is required'),
  type: z.enum(['expense', 'income']),
});

type CategoryFormValues = z.infer<typeof categorySchema>;

interface CategoryFormProps {
  editingCategory: CategoryDocument | null;
  type: 'expense' | 'income';
  onClose: () => void;
}

export const CategoryForm = ({ editingCategory, type, onClose }: CategoryFormProps) => {
  const { user, householdId, categories, addToast, addCategoryOptimistic, updateCategoryOptimistic } = useStore();
  
  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<CategoryFormValues>({
    resolver: zodResolver(categorySchema),
    defaultValues: {
      name: editingCategory?.name || '',
      icon: editingCategory?.icon || 'Tag',
      color: editingCategory?.color || COLORS[0],
      type: editingCategory?.type || type,
    },
  });

  const selectedColor = watch('color');
  const selectedIcon = watch('icon');

  const onSubmit = async (data: CategoryFormValues) => {
    if (!householdId || !user) return;
    const isGuestDemo = householdId === 'guest_demo_household';

    try {
      if (editingCategory) {
        if (!isGuestDemo) {
          await updateCustomCategory(householdId, editingCategory.id, data);
        }
        updateCategoryOptimistic({ ...editingCategory, ...data, emoji: undefined });
        addToast({ type: 'success', message: 'Category updated' });
      } else {
        const nextOrder = categories.filter((c) => (c.type || 'expense') === data.type).length;
        const payload = { ...data, order: nextOrder };
        const newCat: CategoryDocument = isGuestDemo
          ? {
              id: `guest_cat_${Date.now()}`,
              ...payload,
              isDefault: false,
              createdAt: Timestamp.now(),
            }
          : await addCustomCategory(householdId, payload);
        addCategoryOptimistic(newCat);
        addToast({ type: 'success', message: 'Category added' });
      }
      onClose();
    } catch (err: unknown) {
      addToast({ type: 'error', message: err instanceof Error ? err.message : 'Failed to save category' });
    }
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="bg-theme-base max-w-md max-h-[90vh] overflow-y-auto p-0 gap-0">
        <DialogHeader className="p-6 border-b border-theme-border/50 bg-theme-surface/60 text-left">
          <DialogTitle className="font-headline text-xl text-theme-primary">
            {editingCategory ? 'Edit Category' : 'New Category'}
          </DialogTitle>
          <DialogDescription className="sr-only">
            Choose a name, icon, and color for this custom category.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="p-6 space-y-6">
          <Input
            label="Category Name"
            placeholder="e.g. Subscriptions"
            {...register('name')}
            error={errors.name?.message}
          />

          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="block text-sm font-medium text-theme-tertiary uppercase tracking-widest">
                Icon
              </span>
              <span className="text-[11px] font-mono text-theme-secondary">
                {CATEGORY_ICON_NAMES.length} icons
              </span>
            </div>
            <div className="grid grid-cols-6 gap-2.5 max-h-48 overflow-y-auto pr-1 py-0.5">
              {CATEGORY_ICON_NAMES.map((iconName) => {
                const Icon = CATEGORY_ICON_MAP[iconName];
                const isSelected = selectedIcon === iconName;
                return (
                  <button
                    key={iconName}
                    type="button"
                    onClick={() => setValue('icon', iconName)}
                    className={`h-10 rounded-xl flex items-center justify-center transition-all cursor-pointer ${
                      isSelected ? 'bg-theme-accent text-theme-on-accent scale-105 shadow-sm' : 'bg-theme-surface border border-theme-border/50 text-theme-secondary hover:bg-theme-elevated hover:text-theme-primary'
                    }`}
                    aria-label={`Select icon ${iconName}`}
                    title={iconName}
                  >
                    <Icon className="w-5 h-5" />
                  </button>
                );
              })}
            </div>
            {errors.icon && (
              <p className="mt-2 text-sm text-red-500">{errors.icon.message}</p>
            )}
          </div>

          <div>
            <span className="block text-sm font-medium text-theme-tertiary mb-3 uppercase tracking-widest">
              Color
            </span>
            <div className="flex flex-wrap gap-3">
              {COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => setValue('color', color)}
                  className={`w-10 h-10 rounded-full flex items-center justify-center transition-all ${
                    selectedColor === color ? 'ring-2 ring-offset-2 ring-theme-accent scale-110' : 'hover:scale-110 shadow-sm'
                  }`}
                  style={{ backgroundColor: color }}
                  aria-label={`Select color ${color}`}
                />
              ))}
            </div>
            {errors.color && (
              <p className="mt-2 text-sm text-red-500">{errors.color.message}</p>
            )}
          </div>

          <div className="pt-4 flex gap-3">
            <Button type="button" variant="outline" onClick={onClose} className="flex-1">
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={isSubmitting} className="flex-1">
              {editingCategory ? 'Save Changes' : 'Add Category'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};
