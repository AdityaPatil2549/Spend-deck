'use client';

import { useEffect } from 'react';
import { useStore } from '@/store';
import type { CategoryDocument } from '@/types/firestore';

/**
 * useCategoriesLoader — Loads categories from local cache / Firestore into the Zustand store,
 * and refreshes automatically when network connectivity returns.
 */
export const useCategoriesLoader = (householdId: string | null): void => {
  const { loadCategories } = useStore();

  useEffect(() => {
    if (!householdId) return;
    loadCategories(householdId);

    if (typeof window === 'undefined' || householdId === 'guest_demo_household') {
      return;
    }
    const handleOnline = () => {
      loadCategories(householdId);
    };
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('online', handleOnline);
    };
  }, [householdId, loadCategories]);
};

/**
 * Get a category by ID from the store.
 * Falls back to a default placeholder if the category is not found.
 */
export const useCategoryById = (categoryId: string): CategoryDocument | undefined => {
  const categories = useStore((s) => s.categories);
  return categories.find((c) => c.id === categoryId);
};
