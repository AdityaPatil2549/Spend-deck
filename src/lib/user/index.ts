import { doc, setDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase/index';
import { GUEST_USER_ID, saveGuestWorkspaceSnapshot } from '@/lib/demo/guestData';
import type { QuickAddPreset } from '@/types/firestore';

export const USER_PROFILE_CACHE_PREFIX = 'spenddeck_user_profile_';

export interface CachedUserProfile {
  onboardingComplete?: boolean;
  householdId?: string;
  quickAddPresets?: QuickAddPreset[] | null;
  photoURL?: string | null;
}

export function readCachedUserProfile(uid: string): CachedUserProfile | null {
  if (typeof window === 'undefined' || !uid) return null;
  try {
    const raw = localStorage.getItem(`${USER_PROFILE_CACHE_PREFIX}${uid}`);
    if (!raw) return null;
    return JSON.parse(raw) as CachedUserProfile;
  } catch {
    return null;
  }
}

export function writeCachedUserProfile(uid: string, patch: CachedUserProfile): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    const existing = readCachedUserProfile(uid) ?? {};
    const merged: CachedUserProfile = {
      ...existing,
      ...patch,
    };
    localStorage.setItem(`${USER_PROFILE_CACHE_PREFIX}${uid}`, JSON.stringify(merged));
  } catch {
    // ignore storage errors
  }
}

export const DEFAULT_QUICK_ADD_PRESETS: QuickAddPreset[] = [
  { id: 'chai', amount: 15, categoryId: 'snacks', note: 'Chai', icon: 'Coffee', color: '#d97706' },
  { id: 'canteen', amount: 40, categoryId: 'food', note: 'Canteen Meal', icon: 'Utensils', color: '#f97316' },
  { id: 'metro', amount: 30, categoryId: 'transport', note: 'Metro / Auto', icon: 'BusFront', color: '#3b82f6' },
  { id: 'xerox', amount: 20, categoryId: 'stationery', note: 'Xerox / Notes', icon: 'PenTool', color: '#eab308' },
  { id: 'snacks', amount: 100, categoryId: 'snacks', note: 'Evening Snacks', icon: 'ShoppingBag', color: '#ec4899' },
];

/**
 * Updates the user's custom Quick Log presets in localStorage (Guest & offline cache) and Firestore.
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

  writeCachedUserProfile(uid, { quickAddPresets: presets });

  const userRef = doc(db, 'users', uid);
  await setDoc(
    userRef,
    { quickAddPresets: presets },
    { merge: true }
  );
}
