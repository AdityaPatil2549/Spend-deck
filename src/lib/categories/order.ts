import type { CategoryDocument } from '@/types/firestore';

/**
 * Sort categories deterministically by explicit `order` first,
 * falling back to original appearance order when `order` is unset.
 */
export function sortCategoriesByOrder(categories: CategoryDocument[]): CategoryDocument[] {
  return categories
    .map((cat, index) => ({ cat, index }))
    .sort((a, b) => {
      const aHasOrder = typeof a.cat.order === 'number' && Number.isFinite(a.cat.order);
      const bHasOrder = typeof b.cat.order === 'number' && Number.isFinite(b.cat.order);
      if (aHasOrder && bHasOrder) {
        if ((a.cat.order as number) !== (b.cat.order as number)) {
          return (a.cat.order as number) - (b.cat.order as number);
        }
        return a.index - b.index;
      }
      if (aHasOrder) return -1;
      if (bHasOrder) return 1;
      return a.index - b.index;
    })
    .map(({ cat }) => cat);
}
