import {
 GoogleAuthProvider,
 signInWithPopup,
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

/**
 * Sign in with Google OAuth popup.
 * Creates or updates the user profile document in Firestore.
 */
export const signInWithGoogle = async (): Promise<User> => {
 const result = await signInWithPopup(auth, googleProvider);
 const googlePhoto = resolveGooglePhotoUrl(result.user);
 if (googlePhoto && !result.user.photoURL) {
  try {
   await updateProfile(result.user, { photoURL: googlePhoto });
  } catch {
   // Non-fatal if Auth client denies immediate profile patch
  }
 }
 await upsertUserProfile(result.user, googlePhoto);
 return result.user;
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

