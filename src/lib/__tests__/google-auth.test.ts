import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mockSignInWithPopup = vi.fn();
const mockSignInWithCredential = vi.fn();
const mockGetRedirectResult = vi.fn();
const mockUpdateProfile = vi.fn();
const mockGetDoc = vi.fn();
const mockBatchSet = vi.fn();
const mockBatchCommit = vi.fn();
const mockGoogleCredential = vi.fn((idToken: string) => ({ idToken, providerId: 'google.com' }));

vi.mock('firebase/auth', () => ({
  GoogleAuthProvider: Object.assign(
    vi.fn(() => ({
      addScope: vi.fn(),
      setCustomParameters: vi.fn(),
    })),
    { credential: (idToken: string) => mockGoogleCredential(idToken) }
  ),
  signInWithPopup: (...args: unknown[]) => mockSignInWithPopup(...args),
  signInWithCredential: (...args: unknown[]) => mockSignInWithCredential(...args),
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
  buildDirectGoogleOAuthUrl,
  signInWithGoogle,
  completeGoogleRedirectSignIn,
  formatGoogleAuthError,
} from '@/lib/firebase/auth';

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
    setItem: (key: string, val: string) => {
      store.set(key, String(val));
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => store.clear(),
  };
}

function makeFakeJwt(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${header}.${body}.sig`;
}

describe('Google Sign-In Flow, First-Party OAuth Fallback & Error Mapping', () => {
  const assignSpy = vi.fn();
  const replaceStateSpy = vi.fn();
  let sessionStorageMock: ReturnType<typeof createMemoryStorage>;

  beforeEach(() => {
    vi.clearAllMocks();
    mockGetDoc.mockResolvedValue({ exists: () => true, data: () => ({ householdId: 'u_1' }) });
    mockBatchCommit.mockResolvedValue(undefined);

    sessionStorageMock = createMemoryStorage();
    vi.stubGlobal('window', {
      location: {
        origin: 'https://spend-deck.vercel.app',
        pathname: '/login',
        search: '',
        hash: '',
        assign: assignSpy,
      },
      history: {
        replaceState: replaceStateSpy,
      },
      sessionStorage: sessionStorageMock,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('completes sign-in via popup when browser allows popups and gapi', async () => {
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
    expect(assignSpy).not.toHaveBeenCalled();
    expect(mockBatchCommit).toHaveBeenCalledTimes(1);
  });

  it('falls back to first-party Google OAuth redirect when popup or apis.google.com is blocked', async () => {
    mockSignInWithPopup.mockRejectedValueOnce({ code: 'auth/internal-error' });

    const res1 = await signInWithGoogle();
    expect(res1).toEqual({ status: 'redirecting' });
    expect(assignSpy).toHaveBeenCalledTimes(1);

    const redirectedUrl = new URL(assignSpy.mock.calls[0][0] as string);
    expect(redirectedUrl.origin).toBe('https://accounts.google.com');
    expect(redirectedUrl.pathname).toBe('/o/oauth2/v2/auth');
    expect(redirectedUrl.searchParams.get('response_type')).toBe('id_token');
    expect(redirectedUrl.searchParams.get('redirect_uri')).toBe('https://spend-deck.vercel.app/login');
    expect(redirectedUrl.searchParams.get('nonce')).toBeTruthy();
    expect(redirectedUrl.searchParams.get('state')).toBeTruthy();

    mockSignInWithPopup.mockRejectedValueOnce({ code: 'auth/popup-blocked' });
    const res2 = await signInWithGoogle();
    expect(res2).toEqual({ status: 'redirecting' });
    expect(assignSpy).toHaveBeenCalledTimes(2);
  });

  it('rethrows non-fallback errors such as unauthorized-domain', async () => {
    mockSignInWithPopup.mockRejectedValueOnce({ code: 'auth/unauthorized-domain' });

    await expect(signInWithGoogle()).rejects.toEqual({ code: 'auth/unauthorized-domain' });
    expect(assignSpy).not.toHaveBeenCalled();
  });

  it('completes returning first-party #id_token callback via signInWithCredential with strict state & nonce check', async () => {
    const authUrl = new URL(buildDirectGoogleOAuthUrl('https://spend-deck.vercel.app', '/login'));
    const state = authUrl.searchParams.get('state')!;
    const nonce = authUrl.searchParams.get('nonce')!;
    const idToken = makeFakeJwt({ nonce, email: 'zen@college.edu', sub: '123' });

    (window as unknown as { location: { hash: string } }).location.hash = `#id_token=${idToken}&state=${state}`;

    const credUser = {
      uid: 'u_zen',
      email: 'zen@college.edu',
      displayName: 'Zen User',
      photoURL: null,
      providerData: [],
    };
    mockSignInWithCredential.mockResolvedValueOnce({ user: credUser });

    const completed = await completeGoogleRedirectSignIn();
    expect(replaceStateSpy).toHaveBeenCalledWith(null, '', '/login');
    expect(mockGoogleCredential).toHaveBeenCalledWith(idToken);
    expect(mockSignInWithCredential).toHaveBeenCalledTimes(1);
    expect(completed?.uid).toBe('u_zen');
    expect(mockBatchCommit).toHaveBeenCalledTimes(1);
  });

  it('rejects tampered state or nonce on #id_token callback and ignores access_denied cleanly', async () => {
    const authUrl = new URL(buildDirectGoogleOAuthUrl('https://spend-deck.vercel.app', '/login'));
    const nonce = authUrl.searchParams.get('nonce')!;
    const idToken = makeFakeJwt({ nonce });

    (window as unknown as { location: { hash: string } }).location.hash = `#id_token=${idToken}&state=tampered_state`;

    await expect(completeGoogleRedirectSignIn()).rejects.toMatchObject({
      code: 'auth/invalid-credential',
    });
    expect(mockSignInWithCredential).not.toHaveBeenCalled();

    (window as unknown as { location: { hash: string } }).location.hash = '#error=access_denied';
    expect(await completeGoogleRedirectSignIn()).toBeNull();
  });

  it('ignores getRedirectResult auth/internal-error cleanly on bare /login mount', async () => {
    mockGetRedirectResult.mockRejectedValueOnce({ code: 'auth/internal-error' });
    expect(await completeGoogleRedirectSignIn()).toBeNull();
  });

  it('maps Firebase Google auth error codes to actionable messages cleanly', () => {
    expect(formatGoogleAuthError({ code: 'auth/popup-closed-by-user' })).toBeNull();
    expect(formatGoogleAuthError({ code: 'auth/cancelled-popup-request' })).toBeNull();
    expect(formatGoogleAuthError({ code: 'auth/oauth-cancelled' })).toBeNull();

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
      'blocked by your browser'
    );
  });
});
