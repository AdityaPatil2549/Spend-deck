import { StateCreator } from 'zustand';
import { getCategories, sortCategoriesByOrder } from '@/lib/categories/index';
import { readCachedCategories, writeCachedCategories } from '@/lib/categories/cache';
import { isNetworkOnline } from '@/lib/sync/outboxWorker';
import { withTimeout } from '@/lib/utils/async';
import type { CategoryDocument } from '@/types/firestore';
import type { AppStore } from './index';
import { PRESET_CATEGORIES } from '@/config/categories';
import {
  GUEST_HOUSEHOLD_ID,
  loadGuestWorkspaceSnapshot,
  saveGuestWorkspaceSnapshot,
} from '@/lib/demo/guestData';

export interface CategoriesSlice {
  categories: CategoryDocument[];
  categoriesMap: Map<string, CategoryDocument>;
  isCategoriesLoading: boolean;
  categoriesError: string | null;

  loadCategories: (householdId: string) => Promise<void>;
  addCategoryOptimistic: (category: CategoryDocument) => void;
  updateCategoryOptimistic: (category: CategoryDocument) => void;
  removeCategoryOptimistic: (categoryId: string) => void;
  reorderCategoriesOptimistic: (
    orderedTypeCategories: CategoryDocument[],
    type: 'expense' | 'income'
  ) => CategoryDocument[];
  restoreCategoriesSnapshot: (previousCategories: CategoryDocument[]) => void;
}

const DEFAULT_CATEGORIES_WITH_ORDER: CategoryDocument[] = (
  PRESET_CATEGORIES as CategoryDocument[]
).map((cat, idx) => ({
  ...cat,
  order: idx,
}));

function buildMergedCategories(fetched: CategoryDocument[]): CategoryDocument[] {
  const map = new Map<string, CategoryDocument>();
  DEFAULT_CATEGORIES_WITH_ORDER.forEach((c) => map.set(c.id, c));
  fetched.forEach((c, idx) => {
    const fallbackPreset = map.get(c.id);
    map.set(c.id, {
      ...c,
      order: typeof c.order === 'number' ? c.order : fallbackPreset?.order ?? DEFAULT_CATEGORIES_WITH_ORDER.length + idx,
    });
  });
  return sortCategoriesByOrder(Array.from(map.values()));
}

export const createCategoriesSlice: StateCreator<
  AppStore,
  [['zustand/devtools', never]],
  [],
  CategoriesSlice
> = (set, get) => ({
  categories: DEFAULT_CATEGORIES_WITH_ORDER,
  categoriesMap: new Map(DEFAULT_CATEGORIES_WITH_ORDER.map((c) => [c.id, c])),
  isCategoriesLoading: false,
  categoriesError: null,

  loadCategories: async (householdId: string) => {
    if (householdId === GUEST_HOUSEHOLD_ID) {
      const savedGuest = loadGuestWorkspaceSnapshot().categories;
      const merged = buildMergedCategories(savedGuest || []);
      set(
        {
          categories: merged,
          categoriesMap: new Map(merged.map((c) => [c.id, c])),
          isCategoriesLoading: false,
          categoriesError: null,
        },
        false,
        'categories/loadGuest'
      );
      return;
    }

    const cached = readCachedCategories(householdId);
    if (cached && cached.length > 0) {
      const mergedCached = buildMergedCategories(cached);
      set(
        {
          categories: mergedCached,
          categoriesMap: new Map(mergedCached.map((c) => [c.id, c])),
          isCategoriesLoading: false,
          categoriesError: null,
        },
        false,
        'categories/loadFromCache'
      );
    }

    if (!isNetworkOnline()) {
      set({ isCategoriesLoading: false });
      return;
    }

    set({ isCategoriesLoading: true, categoriesError: null }, false, 'categories/loadCategories/start');
    try {
      const fetched = await withTimeout(
        getCategories(householdId),
        8_000,
        'Categories load timed out'
      );
      const mergedCategories = buildMergedCategories(fetched);
      writeCachedCategories(householdId, mergedCategories);
      set(
        {
          categories: mergedCategories,
          categoriesMap: new Map(mergedCategories.map((c) => [c.id, c])),
          isCategoriesLoading: false,
        },
        false,
        'categories/loadCategories/success'
      );
    } catch (err: unknown) {
      set(
        {
          categoriesError: err instanceof Error ? err.message : 'Failed to load categories',
          isCategoriesLoading: false,
        },
        false,
        'categories/loadCategories/error'
      );
    }
  },

  addCategoryOptimistic: (category: CategoryDocument) => {
    const { categories, householdId } = get();
    const withOrder: CategoryDocument = {
      ...category,
      order:
        typeof category.order === 'number'
          ? category.order
          : categories.length,
    };
    const nextCategories = sortCategoriesByOrder([...categories, withOrder]);
    set(
      {
        categories: nextCategories,
        categoriesMap: new Map(nextCategories.map((c) => [c.id, c])),
      },
      false,
      'categories/addOptimistic'
    );
    if (householdId === GUEST_HOUSEHOLD_ID) {
      saveGuestWorkspaceSnapshot({ categories: nextCategories });
    } else if (householdId) {
      writeCachedCategories(householdId, nextCategories);
    }
  },

  updateCategoryOptimistic: (category: CategoryDocument) => {
    const { categories, householdId } = get();
    const nextCategories = sortCategoriesByOrder(
      categories.map((c) => (c.id === category.id ? category : c))
    );
    set(
      {
        categories: nextCategories,
        categoriesMap: new Map(nextCategories.map((c) => [c.id, c])),
      },
      false,
      'categories/updateOptimistic'
    );
    if (householdId === GUEST_HOUSEHOLD_ID) {
      saveGuestWorkspaceSnapshot({ categories: nextCategories });
    } else if (householdId) {
      writeCachedCategories(householdId, nextCategories);
    }
  },

  removeCategoryOptimistic: (categoryId: string) => {
    const { categories, householdId } = get();
    const nextCategories = categories.filter((c) => c.id !== categoryId);
    set(
      {
        categories: nextCategories,
        categoriesMap: new Map(nextCategories.map((c) => [c.id, c])),
      },
      false,
      'categories/removeOptimistic'
    );
    if (householdId === GUEST_HOUSEHOLD_ID) {
      saveGuestWorkspaceSnapshot({ categories: nextCategories });
    } else if (householdId) {
      writeCachedCategories(householdId, nextCategories);
    }
  },

  reorderCategoriesOptimistic: (orderedTypeCategories, type) => {
    const { categories, householdId } = get();
    const reorderedMap = new Map<string, CategoryDocument>();
    orderedTypeCategories.forEach((cat, idx) => {
      reorderedMap.set(cat.id, { ...cat, order: idx });
    });

    const otherTypeCategories = categories
      .filter((c) => (c.type || 'expense') !== type)
      .map((c, idx) => ({
        ...c,
        order: orderedTypeCategories.length + idx,
      }));

    const combined = sortCategoriesByOrder([
      ...Array.from(reorderedMap.values()),
      ...otherTypeCategories,
    ]);

    set(
      {
        categories: combined,
        categoriesMap: new Map(combined.map((c) => [c.id, c])),
      },
      false,
      'categories/reorderOptimistic'
    );

    if (householdId === GUEST_HOUSEHOLD_ID) {
      saveGuestWorkspaceSnapshot({ categories: combined });
    } else if (householdId) {
      writeCachedCategories(householdId, combined);
    }
    return combined;
  },

  restoreCategoriesSnapshot: (previousCategories) => {
    set(
      {
        categories: previousCategories,
        categoriesMap: new Map(previousCategories.map((c) => [c.id, c])),
      },
      false,
      'categories/restoreSnapshot'
    );
  },
});
