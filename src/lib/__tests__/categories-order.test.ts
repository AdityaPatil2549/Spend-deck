import { Timestamp } from 'firebase/firestore';
import { describe, expect, it } from 'vitest';
import { sortCategoriesByOrder } from '@/lib/categories/order';
import type { CategoryDocument } from '@/types/firestore';

function makeCategory(id: string, name: string, order?: number, isDefault = true): CategoryDocument {
  return {
    id,
    name,
    color: '#10b981',
    isDefault,
    type: 'expense',
    ...(typeof order === 'number' ? { order } : {}),
    createdAt: Timestamp.now(),
  };
}

describe('sortCategoriesByOrder', () => {
  it('orders categories by numeric order first and preserves relative fallback order when unset', () => {
    const food = makeCategory('food', 'Food', 2);
    const transport = makeCategory('transport', 'Transport', 1);
    const gym = makeCategory('custom_gym', 'Gym', 0, false);
    const legacy = makeCategory('legacy', 'Legacy', undefined, false);

    const sorted = sortCategoriesByOrder([food, transport, legacy, gym]);
    expect(sorted.map((c) => c.id)).toEqual(['custom_gym', 'transport', 'food', 'legacy']);
  });
});
