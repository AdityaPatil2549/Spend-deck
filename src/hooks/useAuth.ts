'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { onAuthChange } from '@/lib/firebase/auth';
import { resolveGooglePhotoUrl, withResolvedPhotoUrl } from '@/lib/firebase/photo';
import { userDocRef } from '@/lib/firebase/firestore';
import { getDoc, updateDoc } from 'firebase/firestore';
import { useStore } from '@/store';
import type { UserDocument } from '@/types/firestore';
import { updateProfile, type User } from 'firebase/auth';
import { activateGuestDemo } from '@/lib/demo/guestData';
import { readCachedUserProfile, writeCachedUserProfile } from '@/lib/user/index';

/**
 * useAuth — Global auth state listener.
 * Must be called ONCE at the top-level AppShell or layout.
 * Syncs Firebase auth state to Zustand and reads onboardingComplete from Firestore,
 * backed by per-UID localStorage cache so user data & presets survive offline launches and updates.
 */
export const useAuthListener = (): void => {
  const { setUser, setAuthLoading, setOnboardingComplete, setHouseholdId, setQuickAddPresets } = useStore();

  useEffect(() => {
    let activeSessionId = 0;

    const unsubscribe = onAuthChange((user) => {
      activeSessionId += 1;
      const sessionId = activeSessionId;

      if (user) {
        if (typeof window !== 'undefined') {
          try {
            localStorage.removeItem('spendwise_guest_mode');
          } catch {
            // ignore
          }
        }

        const cachedProfile = readCachedUserProfile(user.uid);
        const cachedOnboardingKey = `spendwise_onboarded_${user.uid}`;
        let cachedOnboarded = Boolean(cachedProfile?.onboardingComplete);
        if (!cachedOnboarded && typeof window !== 'undefined') {
          try {
            cachedOnboarded = localStorage.getItem(cachedOnboardingKey) === 'true';
          } catch {
            // ignore
          }
        }

        const cachedHouseholdId = cachedProfile?.householdId || user.uid;
        const immediatePhoto = resolveGooglePhotoUrl(user, cachedProfile?.photoURL);
        setUser(withResolvedPhotoUrl(user, immediatePhoto));
        setHouseholdId(cachedHouseholdId);
        if (cachedProfile?.quickAddPresets !== undefined) {
          setQuickAddPresets(cachedProfile.quickAddPresets);
        }
        if (cachedOnboarded) {
          setOnboardingComplete(true);
          setAuthLoading(false);
        }

        if (immediatePhoto && !user.photoURL) {
          void updateProfile(user, { photoURL: immediatePhoto }).catch(() => {});
        }

        void getDoc(userDocRef(user.uid))
          .then((snap) => {
            if (sessionId !== activeSessionId) return;
            if (snap.exists()) {
              const data = snap.data() as UserDocument;
              const onboarded = data.onboardingComplete ?? false;
              const resolvedHouseholdId = data.householdId ?? user.uid;
              const resolvedPresets = data.quickAddPresets ?? null;
              setOnboardingComplete(onboarded);
              setHouseholdId(resolvedHouseholdId);
              setQuickAddPresets(resolvedPresets);

              const syncedPhoto = resolveGooglePhotoUrl(user, data.photoURL);
              if (syncedPhoto && syncedPhoto !== immediatePhoto) {
                setUser(withResolvedPhotoUrl(user, syncedPhoto));
              }
              if (syncedPhoto && !user.photoURL) {
                void updateProfile(user, { photoURL: syncedPhoto }).catch(() => {});
              }
              if (syncedPhoto && data.photoURL !== syncedPhoto) {
                void updateDoc(userDocRef(user.uid), { photoURL: syncedPhoto }).catch(() => {});
              }

              writeCachedUserProfile(user.uid, {
                onboardingComplete: onboarded,
                householdId: resolvedHouseholdId,
                quickAddPresets: resolvedPresets,
                photoURL: syncedPhoto || data.photoURL || null,
              });

              if (typeof window !== 'undefined') {
                try {
                  localStorage.setItem(cachedOnboardingKey, onboarded ? 'true' : 'false');
                } catch {
                  // ignore
                }
              }
            } else {
              setOnboardingComplete(cachedOnboarded);
              setHouseholdId(cachedHouseholdId);
            }
          })
          .catch(() => {
            if (sessionId !== activeSessionId) return;
            setOnboardingComplete(cachedOnboarded);
            setHouseholdId(cachedHouseholdId);
          })
          .finally(() => {
            if (sessionId === activeSessionId) {
              setAuthLoading(false);
            }
          });
      } else {
        // Check if guest demo session is stored in localStorage
        if (typeof window !== 'undefined' && localStorage.getItem('spendwise_guest_mode') === 'true') {
          activateGuestDemo(useStore.getState());
          return;
        }

        // Preserve in-memory guest demo session if active
        const currentUser = useStore.getState().user;
        if (currentUser?.uid === 'guest_demo_user') {
          return;
        }

        setUser(null);
        setOnboardingComplete(false);
        setHouseholdId(null);
        setQuickAddPresets(null);
        setAuthLoading(false);
      }
    });

    return () => {
      activeSessionId += 1;
      unsubscribe();
    };
  }, [setUser, setAuthLoading, setOnboardingComplete, setHouseholdId, setQuickAddPresets]);
};

/**
 * useAuthGuard — Redirect unauthenticated users to /login.
 * Use in protected page components.
 */
export const useAuthGuard = (): { user: User | null; isLoading: boolean } => {
 const router = useRouter();
 const user = useStore((s) => s.user);
 const isAuthLoading = useStore((s) => s.isAuthLoading);

 useEffect(() => {
 if (!isAuthLoading && !user) {
 router.push('/login');
 }
 }, [user, isAuthLoading, router]);

 return { user, isLoading: isAuthLoading };
};
