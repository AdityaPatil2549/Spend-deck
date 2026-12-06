import type { User } from 'firebase/auth';

const SAFE_EXTERNAL_PHOTO_HOSTS = new Set([
  'lh3.googleusercontent.com',
  'lh4.googleusercontent.com',
  'lh5.googleusercontent.com',
  'lh6.googleusercontent.com',
  'firebasestorage.googleapis.com',
]);

/**
 * Validate an external profile image URL (`https://` only, zero embedded credentials,
 * restricted to trusted Google/Firebase image hosts matching Next.js CSP `img-src`).
 */
export function sanitizeHttpsUrl(rawUrl: string | null | undefined): string | null {
  const trimmed = rawUrl?.trim();
  if (!trimmed || trimmed.length > 512) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) {
      return null;
    }
    if (
      parsed.hostname.endsWith('.googleusercontent.com') ||
      SAFE_EXTERNAL_PHOTO_HOSTS.has(parsed.hostname)
    ) {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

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

  const direct = sanitizeHttpsUrl(user.photoURL);
  if (direct) return direct;

  const googleProviderProfile = user.providerData?.find(
    (entry) => entry?.providerId === 'google.com' && Boolean(entry.photoURL?.trim())
  );
  const googleUrl = sanitizeHttpsUrl(googleProviderProfile?.photoURL);
  if (googleUrl) {
    return googleUrl;
  }

  return sanitizeHttpsUrl(firestorePhotoUrl);
}

/**
 * Derive an updated User view when resolved photoURL differs from top-level `user.photoURL`
 * while preserving the Firebase User instance methods (`getIdToken`, etc.).
 */
export function withResolvedPhotoUrl(user: User, photoURL: string | null): User {
  const safePhotoUrl = sanitizeHttpsUrl(photoURL);
  if (!safePhotoUrl || user.photoURL === safePhotoUrl) return user;
  try {
    return Object.assign(Object.create(Object.getPrototypeOf(user)), user, {
      photoURL: safePhotoUrl,
    }) as User;
  } catch {
    return user;
  }
}
