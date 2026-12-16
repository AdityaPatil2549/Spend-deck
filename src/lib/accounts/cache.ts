import { Timestamp } from 'firebase/firestore';
import type { AccountDocument } from '@/types/firestore';

interface CachedAccountRecord {
  id: string;
  name: string;
  type: AccountDocument['type'];
  balance: number;
  balancePaise?: number;
  createdAtMs: number;
}

function getAccountsCacheKey(householdId: string): string {
  return `spenddeck_accounts_cache_${householdId}`;
}

export function readCachedAccounts(householdId: string): AccountDocument[] | null {
  if (typeof window === 'undefined' || !householdId) return null;
  try {
    const raw = localStorage.getItem(getAccountsCacheKey(householdId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedAccountRecord[];
    if (!Array.isArray(parsed)) return null;
    return parsed.map((item) => ({
      id: item.id,
      name: item.name,
      type: item.type,
      balance: Number(item.balance) || 0,
      ...(typeof item.balancePaise === 'number' ? { balancePaise: item.balancePaise } : {}),
      createdAt: Timestamp.fromMillis(item.createdAtMs || Date.now()),
    }));
  } catch {
    return null;
  }
}

export function writeCachedAccounts(householdId: string, accounts: AccountDocument[]): void {
  if (typeof window === 'undefined' || !householdId) return;
  try {
    const payload: CachedAccountRecord[] = accounts.map((acc) => ({
      id: acc.id,
      name: acc.name,
      type: acc.type,
      balance: Number(acc.balance) || 0,
      ...(typeof acc.balancePaise === 'number' ? { balancePaise: acc.balancePaise } : {}),
      createdAtMs:
        typeof acc.createdAt?.toMillis === 'function' ? acc.createdAt.toMillis() : Date.now(),
    }));
    localStorage.setItem(getAccountsCacheKey(householdId), JSON.stringify(payload));
  } catch {
    // ignore storage errors
  }
}
