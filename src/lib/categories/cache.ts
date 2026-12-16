import { Timestamp } from 'firebase/firestore';
import type { CategoryDocument } from '@/types/firestore';

interface CachedCategoryRecord {
  id: string;
  name: string;
  icon?: string;
  color: string;
  isDefault: boolean;
  type?: CategoryDocument['type'];
  order?: number;
  createdAtMs: number;
}

function getCategoriesCacheKey(householdId: string): string {
  return `spenddeck_categories_cache_${householdId}`;
}

export function readCachedCategories(householdId: string): CategoryDocument[] | null {
  if (typeof window === 'undefined' || !householdId) return null;
  try {
    const raw = localStorage.getItem(getCategoriesCacheKey(householdId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedCategoryRecord[];
    if (!Array.isArray(parsed)) return null;
    return parsed.map((item) => ({
      id: item.id,
      name: item.name,
      icon: item.icon,
      color: item.color,
      isDefault: Boolean(item.isDefault),
      type: item.type,
      ...(typeof item.order === 'number' ? { order: item.order } : {}),
      createdAt: Timestamp.fromMillis(item.createdAtMs || Date.now()),
    }));
  } catch {
    return null;
  }
}

export function writeCachedCategories(
  householdId: string,
  categories: CategoryDocument[]
): void {
  if (typeof window === 'undefined' || !householdId) return;
  try {
    const payload: CachedCategoryRecord[] = categories.map((cat) => ({
      id: cat.id,
      name: cat.name,
      icon: cat.icon,
      color: cat.color,
      isDefault: Boolean(cat.isDefault),
      type: cat.type,
      ...(typeof cat.order === 'number' ? { order: cat.order } : {}),
      createdAtMs:
        typeof cat.createdAt?.toMillis === 'function' ? cat.createdAt.toMillis() : Date.now(),
    }));
    localStorage.setItem(getCategoriesCacheKey(householdId), JSON.stringify(payload));
  } catch {
    // ignore storage errors
  }
}
