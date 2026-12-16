import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockSignInWithPopup = vi.fn();
const mockSignInWithRedirect = vi.fn();
const mockGetRedirectResult = vi.fn();
const mockUpdateProfile = vi.fn();
const mockGetDoc = vi.fn();
const mockBatchSet = vi.fn();
const mockBatchCommit = vi.fn();

vi.mock('firebase/auth', () => ({
  GoogleAuthProvider: vi.fn(() => ({
    addScope: vi.fn(),
    setCustomParameters: vi.fn(),
  })),
  signInWithPopup: (...args: unknown[]) => mockSignInWithPopup(...args),
  signInWithRedirect: (...args: unknown[]) => mockSignInWithRedirect(...args),
  getRedirectResult: (...args: unknown[]) => mockGetRedirectResult(...args),
  signInWithEmailAndPassword: vi.fn(),
  createUserWithEmailAndPassword: vi.fn(),
  sendEmailVerification: vi.fn(),
  sendPasswordResetEmail: vi.fn(),
  signOut: vi.fn(),
  onAuthStateChanged: vi.fn(),
  updateProfile: (...args: unknown[]) => mockUpdateProfile(...args),
  setPersistence: vi.fn().mockResolvedValue(undefined),
  browserLocalPersistence: {},
  browserSessionPersistence: {},
}));

vi.mock('firebase/firestore', () => ({
  doc: vi.fn((_db, ...segments: string[]) => ({ path: segments.join('/') })),
  updateDoc: vi.fn(),
  serverTimestamp: vi.fn(() => 'SERVER_TS'),
  getDoc: (...args: unknown[]) => mockGetDoc(...args),
  writeBatch: vi.fn(() => ({
    set: mockBatchSet,
    update: vi.fn(),
    commit: mockBatchCommit,
  })),
  arrayUnion: vi.fn(),
  Timestamp: { fromMillis: vi.fn((ms: number) => ({ toMillis: () => ms })) },
}));

vi.mock('@/lib/firebase/index', () => ({
  auth: { name: 'mock-auth' },
  db: { name: 'mock-db' },
}));

import {
  signInWithGoogle,
  completeGoogleRedirectSignIn,
  formatGoogleAuthError,
} from '@/lib/firebase/auth';

describe('Google Sign-In Flow & Error Mapping', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetDoc.mockResolvedValue({ exists: () => true, data: () => ({ householdId: 'u_1' }) });
    mockBatchCommit.mockResolvedValue(undefined);
  });

  it('completes sign-in via popup when browser allows popups', async () => {
    const fakeUser = {
      uid: 'u_1',
      email: 'alex@college.edu',
      displayName: 'Alex',
      photoURL: 'https://lh3.googleusercontent.com/a/avatar',
      providerData: [],
    };
    mockSignInWithPopup.mockResolvedValueOnce({ user: fakeUser });

    const res = await signInWithGoogle();
    expect(res.status).toBe('signed_in');
    if (res.status === 'signed_in') {
      expect(res.user.uid).toBe('u_1');
    }
    expect(mockSignInWithRedirect).not.toHaveBeenCalled();
    expect(mockBatchCommit).toHaveBeenCalledTimes(1);
  });

  it('falls back to Google redirect flow when popup is blocked or unsupported', async () => {
    mockSignInWithPopup.mockRejectedValueOnce({ code: 'auth/popup-blocked' });
    mockSignInWithRedirect.mockResolvedValueOnce(undefined);

    const res = await signInWithGoogle();
    expect(res).toEqual({ status: 'redirecting' });
    expect(mockSignInWithRedirect).toHaveBeenCalledTimes(1);

    mockSignInWithPopup.mockRejectedValueOnce({
      code: 'auth/operation-not-supported-in-this-environment',
    });
    mockSignInWithRedirect.mockResolvedValueOnce(undefined);

    const res2 = await signInWithGoogle();
    expect(res2).toEqual({ status: 'redirecting' });
    expect(mockSignInWithRedirect).toHaveBeenCalledTimes(2);
  });

  it('rethrows non-popup errors such as unauthorized-domain instead of redirecting', async () => {
    mockSignInWithPopup.mockRejectedValueOnce({ code: 'auth/unauthorized-domain' });

    await expect(signInWithGoogle()).rejects.toEqual({ code: 'auth/unauthorized-domain' });
    expect(mockSignInWithRedirect).not.toHaveBeenCalled();
  });

  it('completes returning Google OAuth redirect sign-in cleanly', async () => {
    mockGetRedirectResult.mockResolvedValueOnce(null);
    expect(await completeGoogleRedirectSignIn()).toBeNull();

    const redirectUser = {
      uid: 'u_redir',
      email: 'redir@college.edu',
      displayName: 'Redir User',
      photoURL: null,
      providerData: [],
    };
    mockGetRedirectResult.mockResolvedValueOnce({ user: redirectUser });

    const completed = await completeGoogleRedirectSignIn();
    expect(completed?.uid).toBe('u_redir');
    expect(mockBatchCommit).toHaveBeenCalledTimes(1);
  });

  it('maps Firebase Google auth error codes to actionable messages cleanly', () => {
    expect(formatGoogleAuthError({ code: 'auth/popup-closed-by-user' })).toBeNull();
    expect(formatGoogleAuthError({ code: 'auth/cancelled-popup-request' })).toBeNull();

    expect(formatGoogleAuthError({ code: 'auth/unauthorized-domain' }, 'spend-deck.vercel.app')).toContain(
      'spend-deck.vercel.app'
    );
    expect(formatGoogleAuthError({ code: 'auth/operation-not-allowed' })).toContain(
      'Google Sign-In is not enabled'
    );
    expect(formatGoogleAuthError({ code: 'auth/network-request-failed' })).toContain(
      'Network error'
    );
    expect(formatGoogleAuthError({ code: 'auth/internal-error' })).toContain(
      'auth/internal-error'
    );
  });
});
