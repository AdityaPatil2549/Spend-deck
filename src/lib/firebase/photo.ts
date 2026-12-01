import type { User } from 'firebase/auth';

/**
 * Resolve the user's best available profile photo URL across:
 * 1) Top-level Firebase Auth `user.photoURL`
 * 2) Linked Google provider profile (`providerData` where `providerId === 'google.com'`)
 * 3) Saved Firestore `users/{uid}.photoURL` fallback
 */
export function resolveGooglePhotoUrl(
  user: Pick<User, 'photoURL' | 'providerData'> | null | undefined,
  firestorePhotoUrl?: string | null
): string | null {
  if (!user) return null;

  const direct = user.photoURL?.trim();
  if (direct) return direct;

  const googleProviderProfile = user.providerData?.find(
    (entry) => entry?.providerId === 'google.com' && Boolean(entry.photoURL?.trim())
  );
  if (googleProviderProfile?.photoURL?.trim()) {
    return googleProviderProfile.photoURL.trim();
  }

  const saved = firestorePhotoUrl?.trim();
  return saved || null;
}

/**
 * Derive an updated User view when resolved photoURL differs from top-level `user.photoURL`
 * while preserving the Firebase User instance methods (`getIdToken`, etc.).
 */
export function withResolvedPhotoUrl(user: User, photoURL: string | null): User {
  if (!photoURL || user.photoURL === photoURL) return user;
  try {
    return Object.assign(Object.create(Object.getPrototypeOf(user)), user, { photoURL }) as User;
  } catch {
    return user;
  }
}
