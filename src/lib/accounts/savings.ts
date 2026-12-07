import { doc, serverTimestamp, Timestamp, writeBatch } from 'firebase/firestore';
import { db } from '@/lib/firebase/index';
import { sumRupees, toSignedPaise } from '@/lib/money';
import type { AccountDocument } from '@/types/firestore';

export const DEFAULT_SAVINGS_ACCOUNT_ID = 'savings';

/**
 * Computes the total liquid Savings Reserve balance across reserve documents.
 */
export function getTotalSavingsBalance(
  accounts: ReadonlyArray<Pick<AccountDocument, 'balance'>>
): number {
  return sumRupees(accounts.map((acc) => Number(acc.balance) || 0));
}

/**
 * Selects a single reserve document capable of covering `amount` directly,
 * preferring the canonical `'savings'` reserve doc first.
 * Returns null if the balance is spread across multiple reserve docs (needs consolidation)
 * or if total savings is insufficient.
 */
export function resolveSingleSavingsTargetId(
  accounts: ReadonlyArray<Pick<AccountDocument, 'id' | 'balance'>>,
  amount: number
): string | null {
  const normalizedTarget = Math.max(0, Number(amount) || 0);
  const savingsDoc = accounts.find((a) => a.id === DEFAULT_SAVINGS_ACCOUNT_ID);
  if (savingsDoc && (Number(savingsDoc.balance) || 0) >= normalizedTarget) {
    return savingsDoc.id;
  }

  const sufficientDocs = accounts
    .filter((a) => (Number(a.balance) || 0) >= normalizedTarget)
    .sort((a, b) => (Number(b.balance) || 0) - (Number(a.balance) || 0));

  if (sufficientDocs.length > 0) {
    return sufficientDocs[0].id;
  }

  return null;
}

/**
 * Merges legacy split reserve buckets into the canonical `'savings'` account document
 * inside a single atomic batch so full balance is spendable without negative doc balances.
 */
export async function consolidateAccountsToSavings(
  householdId: string,
  accounts: ReadonlyArray<AccountDocument>
): Promise<AccountDocument[]> {
  const totalBalance = getTotalSavingsBalance(accounts);
  const batch = writeBatch(db);
  const savingsRef = doc(db, 'households', householdId, 'accounts', DEFAULT_SAVINGS_ACCOUNT_ID);

  batch.set(
    savingsRef,
    {
      id: DEFAULT_SAVINGS_ACCOUNT_ID,
      name: 'Savings',
      type: 'savings',
      balance: totalBalance,
      balancePaise: toSignedPaise(totalBalance),
      createdAt: serverTimestamp(),
    },
    { merge: true }
  );

  for (const acc of accounts) {
    if (acc.id === DEFAULT_SAVINGS_ACCOUNT_ID) continue;
    if ((Number(acc.balance) || 0) !== 0) {
      const legacyRef = doc(db, 'households', householdId, 'accounts', acc.id);
      batch.set(
        legacyRef,
        {
          balance: 0,
          balancePaise: 0,
        },
        { merge: true }
      );
    }
  }

  await batch.commit();

  const existingSavings = accounts.find((a) => a.id === DEFAULT_SAVINGS_ACCOUNT_ID);
  const updatedSavings: AccountDocument = existingSavings
    ? {
        ...existingSavings,
        name: 'Savings',
        type: 'savings',
        balance: totalBalance,
        balancePaise: toSignedPaise(totalBalance),
      }
    : {
        id: DEFAULT_SAVINGS_ACCOUNT_ID,
        name: 'Savings',
        type: 'savings',
        balance: totalBalance,
        balancePaise: toSignedPaise(totalBalance),
        createdAt: Timestamp.now(),
      };

  const zeroedLegacy = accounts
    .filter((a) => a.id !== DEFAULT_SAVINGS_ACCOUNT_ID)
    .map((a) => ({ ...a, balance: 0, balancePaise: 0 }));

  return [updatedSavings, ...zeroedLegacy];
}

/**
 * Pure store-only consolidation equivalent for offline / optimistic / guest mode.
 */
export function buildConsolidatedSavingsState(
  accounts: ReadonlyArray<AccountDocument>
): AccountDocument[] {
  const totalBalance = getTotalSavingsBalance(accounts);
  const existingSavings = accounts.find((a) => a.id === DEFAULT_SAVINGS_ACCOUNT_ID);
  const unified: AccountDocument = existingSavings
    ? {
        ...existingSavings,
        name: 'Savings',
        type: 'savings',
        balance: totalBalance,
        balancePaise: toSignedPaise(totalBalance),
      }
    : {
        id: DEFAULT_SAVINGS_ACCOUNT_ID,
        name: 'Savings',
        type: 'savings',
        balance: totalBalance,
        balancePaise: toSignedPaise(totalBalance),
        createdAt: Timestamp.now(),
      };

  const zeroedLegacy = accounts
    .filter((a) => a.id !== DEFAULT_SAVINGS_ACCOUNT_ID)
    .map((a) => ({ ...a, balance: 0, balancePaise: 0 }));

  return [unified, ...zeroedLegacy];
}
