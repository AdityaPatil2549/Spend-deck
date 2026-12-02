import { doc, setDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase/index';
import { GUEST_USER_ID, saveGuestWorkspaceSnapshot } from '@/lib/demo/guestData';
import type { QuickAddPreset } from '@/types/firestore';

export const DEFAULT_QUICK_ADD_PRESETS: QuickAddPreset[] = [
  { id: 'chai', amount: 15, categoryId: 'snacks', note: 'Chai', icon: 'Coffee', color: '#d97706' },
  { id: 'canteen', amount: 40, categoryId: 'food', note: 'Canteen Meal', icon: 'Utensils', color: '#f97316' },
  { id: 'metro', amount: 30, categoryId: 'transport', note: 'Metro / Auto', icon: 'BusFront', color: '#3b82f6' },
  { id: 'xerox', amount: 20, categoryId: 'stationery', note: 'Xerox / Notes', icon: 'PenTool', color: '#eab308' },
  { id: 'snacks', amount: 100, categoryId: 'snacks', note: 'Evening Snacks', icon: 'ShoppingBag', color: '#ec4899' },
];

/**
 * Updates the user's custom Quick Log presets in localStorage (Guest) or Firestore.
 * Passing `null` restores the default built-in presets.
 */
export async function updateQuickAddPresets(
  uid: string,
  presets: QuickAddPreset[] | null
): Promise<void> {
  if (uid === GUEST_USER_ID) {
    saveGuestWorkspaceSnapshot({ quickAddPresets: presets });
    return;
  }

  const userRef = doc(db, 'users', uid);
  await setDoc(
    userRef,
    { quickAddPresets: presets },
    { merge: true }
  );
}
