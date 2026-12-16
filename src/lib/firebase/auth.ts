import {
 GoogleAuthProvider,
 signInWithPopup,
 signInWithCredential,
 getRedirectResult,
 signInWithEmailAndPassword,
 createUserWithEmailAndPassword,
 sendEmailVerification,
 sendPasswordResetEmail,
 signOut as firebaseSignOut,
 onAuthStateChanged,
 updateProfile,
 setPersistence,
 browserLocalPersistence,
 browserSessionPersistence,
 type User,
 type Unsubscribe,
} from 'firebase/auth';
import { doc, updateDoc, serverTimestamp, getDoc, writeBatch, arrayUnion, Timestamp } from 'firebase/firestore';
import { auth, db } from './index';
import { resolveGooglePhotoUrl, sanitizeHttpsUrl } from './photo';
import { logger } from '@/lib/telemetry/logger';

const googleProvider = new GoogleAuthProvider();
googleProvider.addScope('profile');
googleProvider.addScope('email');
googleProvider.setCustomParameters({ prompt: 'select_account' });

/**
 * Configure session persistence based on "Remember me" toggle.
 */
export const setAuthPersistence = async (rememberMe: boolean): Promise<void> => {
 await setPersistence(auth, rememberMe ? browserLocalPersistence : browserSessionPersistence);
};

export type GoogleSignInResult =
  | { status: 'signed_in'; user: User }
  | { status: 'redirecting' };

const DEFAULT_GOOGLE_OAUTH_CLIENT_ID =
  '973798570088-3v0t6frvs6b1qarjlejmcrofnjsqtgof.apps.googleusercontent.com';
const OAUTH_TX_STORAGE_KEY = 'spenddeck_google_oauth_tx';
const OAUTH_TX_MAX_AGE_MS = 10 * 60_000;

interface StoredOAuthTransaction {
  state: string;
  nonce: string;
  createdAt: number;
}

function getGoogleOAuthClientId(): string {
  return process.env.NEXT_PUBLIC_GOOGLE_OAUTH_CLIENT_ID?.trim() || DEFAULT_GOOGLE_OAUTH_CLIENT_ID;
}

function generateOAuthRandomToken(byteLength: number = 24): string {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(byteLength);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  throw new Error('Secure cryptographic generator unavailable.');
}

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const jsonStr =
      typeof atob === 'function'
        ? atob(padded)
        : Buffer.from(padded, 'base64').toString('utf8');
    return JSON.parse(jsonStr) as Record<string, unknown>;
  } catch {
    return null;
  }
}

async function finalizeGoogleUser(user: User): Promise<User> {
  const googlePhoto = resolveGooglePhotoUrl(user);
  if (googlePhoto && !user.photoURL) {
    try {
      await updateProfile(user, { photoURL: googlePhoto });
    } catch {
      // Non-fatal if Auth client denies immediate profile patch
    }
  }
  await upsertUserProfile(user, googlePhoto);
  return user;
}

function shouldFallbackToDirectOAuth(err: unknown): boolean {
  const code = (err as { code?: string } | null)?.code;
  return (
    code === 'auth/popup-blocked' ||
    code === 'auth/internal-error' ||
    code === 'auth/web-storage-unsupported' ||
    code === 'auth/operation-not-supported-in-this-environment'
  );
}

/**
 * Initiates a direct first-party OAuth 2.0 `id_token` redirect to Google without
 * loading `apis.google.com/js/api.js` or cross-origin `firebaseapp.com/__/auth/iframe`,
 * ensuring Google Sign-In works even under strict tracking protection (Zen/Firefox/Brave/uBlock).
 */
export function buildDirectGoogleOAuthUrl(origin: string, pathname: string = '/login'): string {
  const state = generateOAuthRandomToken(24);
  const nonce = generateOAuthRandomToken(24);
  const tx: StoredOAuthTransaction = {
    state,
    nonce,
    createdAt: Date.now(),
  };

  if (typeof window !== 'undefined' && typeof window.sessionStorage !== 'undefined') {
    window.sessionStorage.setItem(OAUTH_TX_STORAGE_KEY, JSON.stringify(tx));
  }

  const redirectUri = `${origin.replace(/\/+$/, '')}${pathname}`;
  const params = new URLSearchParams({
    client_id: getGoogleOAuthClientId(),
    redirect_uri: redirectUri,
    response_type: 'id_token',
    scope: 'openid email profile',
    nonce,
    state,
    prompt: 'select_account',
  });

  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

/**
 * Formats Firebase Auth Google sign-in errors into actionable user messages.
 * Returns null when the user intentionally dismissed the popup or a duplicate request was cancelled.
 */
export function formatGoogleAuthError(err: unknown, hostname?: string): string | null {
  const errorObj = err as { code?: string; message?: string } | null;
  const code = errorObj?.code;

  if (
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request' ||
    code === 'auth/oauth-cancelled'
  ) {
    return null;
  }
  if (code === 'auth/unauthorized-domain') {
    const hostLabel = hostname ? ` (${hostname})` : '';
    return `This domain${hostLabel} is not authorized in Firebase Authentication → Settings → Authorized domains.`;
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Google Sign-In is not enabled in Firebase Authentication → Sign-in method.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Pop-up was blocked by your browser. Please allow pop-ups for this site and try again.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error contacting Google Sign-In. Check your connection and try again.';
  }
  if (code === 'auth/account-exists-with-different-credential') {
    return 'An account already exists with this email using email/password sign-in.';
  }
  if (code === 'auth/user-disabled') {
    return 'This account has been disabled.';
  }
  if (code === 'auth/web-storage-unsupported') {
    return 'Browser storage/cookies are blocked. Please enable site data and try again.';
  }
  if (code === 'auth/internal-error') {
    return 'Google Sign-In helper script was blocked by your browser. Try disabling strict tracking protection or using Email/Password.';
  }

  return code
    ? `Google sign-in failed (${code}). Please try again.`
    : 'Google sign-in was interrupted. Please try again.';
}

/**
 * Sign in with Google OAuth popup (preserving click user activation),
 * automatically falling back to first-party OAuth `id_token` redirect + `signInWithCredential`
 * if popups or `apis.google.com` are blocked by the browser.
 */
export const signInWithGoogle = async (): Promise<GoogleSignInResult> => {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    const user = await finalizeGoogleUser(result.user);
    return { status: 'signed_in', user };
  } catch (err: unknown) {
    if (shouldFallbackToDirectOAuth(err) && typeof window !== 'undefined') {
      logger.warn('[Auth] Popup or gapi script blocked; falling back to first-party Google OAuth redirect', {
        code: (err as { code?: string })?.code,
      });
      const authUrl = buildDirectGoogleOAuthUrl(window.location.origin, '/login');
      window.location.assign(authUrl);
      return { status: 'redirecting' };
    }
    throw err;
  }
};

/**
 * Completes a returning Google OAuth redirect sign-in (either first-party `#id_token=...`
 * callback via `signInWithCredential` or legacy Firebase `getRedirectResult`).
 */
export const completeGoogleRedirectSignIn = async (): Promise<User | null> => {
  if (typeof window !== 'undefined') {
    const rawHash = window.location.hash.startsWith('#') ? window.location.hash.slice(1) : '';
    const hashParams = new URLSearchParams(rawHash);
    const searchParams = new URLSearchParams(window.location.search);

    const oauthError = hashParams.get('error') || searchParams.get('error');
    const idToken = hashParams.get('id_token');
    const returnedState = hashParams.get('state');

    if (oauthError || idToken) {
      // Strip OAuth tokens/errors from address bar immediately
      window.history.replaceState(null, '', window.location.pathname);

      let storedTx: StoredOAuthTransaction | null = null;
      try {
        const rawTx = window.sessionStorage.getItem(OAUTH_TX_STORAGE_KEY);
        window.sessionStorage.removeItem(OAUTH_TX_STORAGE_KEY);
        if (rawTx) {
          storedTx = JSON.parse(rawTx) as StoredOAuthTransaction;
        }
      } catch {
        storedTx = null;
      }

      if (oauthError) {
        if (oauthError === 'access_denied') {
          return null;
        }
        throw Object.assign(new Error(`Google OAuth error: ${oauthError}`), {
          code: `auth/${oauthError}`,
        });
      }

      if (
        !idToken ||
        !storedTx ||
        !returnedState ||
        returnedState !== storedTx.state ||
        Date.now() - storedTx.createdAt > OAUTH_TX_MAX_AGE_MS
      ) {
        throw Object.assign(new Error('Google sign-in state expired or failed verification.'), {
          code: 'auth/invalid-credential',
        });
      }

      const payload = decodeJwtPayload(idToken);
      if (!payload || payload.nonce !== storedTx.nonce) {
        throw Object.assign(new Error('Google sign-in nonce mismatch.'), {
          code: 'auth/invalid-credential',
        });
      }

      const credential = GoogleAuthProvider.credential(idToken);
      const result = await signInWithCredential(auth, credential);
      return finalizeGoogleUser(result.user);
    }
  }

  try {
    const result = await getRedirectResult(auth);
    if (!result?.user) {
      return null;
    }
    return finalizeGoogleUser(result.user);
  } catch (err: unknown) {
    // Do not surface a false error on clean /login page load if gapi is blocked
    // when no pending redirect callback exists.
    if ((err as { code?: string })?.code === 'auth/internal-error') {
      return null;
    }
    throw err;
  }
};

/**
 * Sign in with email and password.
 */
export const signInWithEmail = async (
 email: string,
 password: string
): Promise<User> => {
 const result = await signInWithEmailAndPassword(auth, email, password);
 return result.user;
};

/**
 * Create a new account with email and password.
 * Sends an email verification link.
 */
export const signUpWithEmail = async (
 email: string,
 password: string,
 displayName?: string
): Promise<User> => {
 const result = await createUserWithEmailAndPassword(auth, email, password);
 if (displayName && result.user) {
  try {
   await updateProfile(result.user, { displayName });
  } catch (e) {
   logger.warn('Failed to set displayName during signup', { error: e });
  }
 }
 await sendEmailVerification(result.user);
 await upsertUserProfile(result.user);
 return result.user;
};

/**
 * Send password reset email.
 */
export const sendPasswordReset = async (email: string): Promise<void> => {
 await sendPasswordResetEmail(auth, email);
};

/**
 * Sign out the current user.
 */
export const signOut = async (): Promise<void> => {
 await firebaseSignOut(auth);
};

/**
 * Subscribe to auth state changes.
 * Returns an unsubscribe function — must be called on component unmount.
 */
export const onAuthChange = (callback: (user: User | null) => void): Unsubscribe => {
 return onAuthStateChanged(auth, callback);
};


/**
 * Create or update the user profile document in Firestore.
 * Ensures the user has a householdId assigned and the Household document exists.
 */
const upsertUserProfile = async (user: User, preferredPhotoUrl?: string | null): Promise<void> => {
 const userRef = doc(db, 'users', user.uid);
 
 try {
 const userSnap = await getDoc(userRef);
 let householdId = user.uid; // default to their own UID
 let existingPhotoUrl: string | null = null;
 
 if (userSnap.exists()) {
 const data = userSnap.data();
 if (data.householdId) {
 householdId = data.householdId;
 }
 if (typeof data.photoURL === 'string' && data.photoURL.trim()) {
 existingPhotoUrl = data.photoURL.trim();
 }
 }

 const resolvedPhotoUrl = preferredPhotoUrl ?? resolveGooglePhotoUrl(user, existingPhotoUrl);
 const batch = writeBatch(db);

 const boundedDisplayName = user.displayName ? user.displayName.trim().slice(0, 120) : null;

 // Update or create User profile
 batch.set(
 userRef,
 {
 uid: user.uid,
 email: user.email,
 displayName: boundedDisplayName,
 photoURL: resolvedPhotoUrl,
 lastActive: serverTimestamp(),
 householdId,
 },
 { merge: true }
 );

 // If we are defaulting to their own UID, create the household doc ONLY if it doesn't already exist
 if (householdId === user.uid) {
 const householdRef = doc(db, 'households', householdId);
 const householdSnap = await getDoc(householdRef);
 if (!householdSnap.exists()) {
 batch.set(householdRef, {
 id: householdId,
 members: [user.uid],
 createdBy: user.uid,
 createdAt: serverTimestamp(),
 });
 }
 }

 const writePromise = batch.commit();
 const timeoutPromise = new Promise((_, reject) => {
 setTimeout(() => reject(new Error('firestore-timeout')), 10000);
 });

 await Promise.race([writePromise, timeoutPromise]);
 } catch (err: unknown) {
 const isTimeout = err instanceof Error && err.message === 'firestore-timeout';
 if (isTimeout) {
 logger.warn('[Firestore] Profile write timed out. Please ensure Firestore Database is created in your Firebase Console.');
 } else {
 logger.error('[Firestore] Failed to write user profile', err);
 }
 }
};

/**
 * Mark onboarding as complete for the current user.
 * Called after the user sets their first monthly budget.
 */
export const markOnboardingComplete = async (uid: string): Promise<void> => {
 const userRef = doc(db, 'users', uid);
 await updateDoc(userRef, {
 onboardingComplete: true,
 lastActive: serverTimestamp(),
 });
};

/**
 * Update the current user's profile (display name and photo URL).
 * Updates both Firebase Auth and the Firestore `users` document.
 */
export const updateUserProfileInfo = async (
  user: User,
  data: { displayName?: string; photoURL?: string }
): Promise<void> => {
  const sanitizedPayload: { displayName?: string; photoURL?: string } = {};
  if (typeof data.displayName === 'string') {
    sanitizedPayload.displayName = data.displayName.trim().slice(0, 64);
  }
  if (typeof data.photoURL === 'string') {
    const trimmed = data.photoURL.trim();
    if (trimmed) {
      const safeUrl = sanitizeHttpsUrl(trimmed);
      if (!safeUrl) {
        throw new Error('Profile photo URL must be a valid HTTPS Google or Firebase URL (<= 512 chars).');
      }
      sanitizedPayload.photoURL = safeUrl;
    }
  }

  // 1. Update Firebase Auth Profile
  await updateProfile(user, sanitizedPayload);

  // 2. Update Firestore User Document
  const userRef = doc(db, 'users', user.uid);
  await updateDoc(userRef, {
    ...sanitizedPayload,
    lastActive: serverTimestamp(),
  });
};

function generateSecureInviteCode(length: number = 10): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(length);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
  }
  throw new Error('Secure cryptographic generator unavailable.');
}

/**
 * Create a single-use cryptographic household invite with 7-day expiry.
 */
export const createHouseholdInvite = async (
  householdId: string,
  creatorUid: string
): Promise<string> => {
  const code = generateSecureInviteCode(10);
  const inviteRef = doc(db, 'households', householdId, 'invites', code);
  const expiresAt = Timestamp.fromMillis(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const batch = writeBatch(db);
  batch.set(inviteRef, {
    code,
    householdId,
    createdBy: creatorUid,
    active: true,
    expiresAt,
    createdAt: serverTimestamp(),
  });
  await batch.commit();
  return code;
};

/**
 * Join an existing household using an invite code (`HOUSEHOLD_ID:CODE` or explicit code).
 * Redeems the single-use invite atomically in the same batch as membership addition.
 */
export const joinHousehold = async (
  uid: string,
  targetHouseholdId: string,
  inviteCode?: string
): Promise<void> => {
  const cleanTarget = targetHouseholdId.trim();
  const [resolvedHouseholdId, embeddedCode] = cleanTarget.includes(':')
    ? cleanTarget.split(':', 2)
    : [cleanTarget, inviteCode];

  const normalizedCode = (embeddedCode || '').trim().toUpperCase();
  if (!resolvedHouseholdId || !normalizedCode) {
    throw new Error('A valid household ID and single-use invite code are required.');
  }

  const householdRef = doc(db, 'households', resolvedHouseholdId);
  const userRef = doc(db, 'users', uid);
  const inviteRef = doc(db, 'households', resolvedHouseholdId, 'invites', normalizedCode);

  const batch = writeBatch(db);
  batch.set(
    userRef,
    {
      householdId: resolvedHouseholdId,
      lastActive: serverTimestamp(),
    },
    { merge: true }
  );
  batch.update(householdRef, {
    members: arrayUnion(uid),
    lastRedeemedInvite: normalizedCode,
  });
  batch.update(inviteRef, {
    active: false,
    redeemedBy: uid,
    redeemedAt: serverTimestamp(),
  });

  await batch.commit();
};

