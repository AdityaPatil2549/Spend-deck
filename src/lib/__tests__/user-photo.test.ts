import { describe, it, expect } from 'vitest';
import type { User, UserInfo } from 'firebase/auth';
import { resolveGooglePhotoUrl, withResolvedPhotoUrl } from '@/lib/firebase/photo';

function makeProviderEntry(providerId: string, photoURL: string | null): UserInfo {
  return {
    displayName: 'Test User',
    email: 'test@example.com',
    phoneNumber: null,
    photoURL,
    providerId,
    uid: '123',
  };
}

describe('resolveGooglePhotoUrl', () => {
  it('returns null when user is null or undefined', () => {
    expect(resolveGooglePhotoUrl(null)).toBeNull();
    expect(resolveGooglePhotoUrl(undefined, 'https://example.com/saved.jpg')).toBeNull();
  });

  it('prefers top-level user.photoURL when present and trims whitespace', () => {
    const photo = resolveGooglePhotoUrl(
      {
        photoURL: '  https://lh3.googleusercontent.com/a/top-level  ',
        providerData: [makeProviderEntry('google.com', 'https://lh3.googleusercontent.com/a/provider')],
      },
      'https://lh3.googleusercontent.com/a/firestore'
    );
    expect(photo).toBe('https://lh3.googleusercontent.com/a/top-level');
  });

  it('falls back to Google providerData photoURL when top-level photoURL is null or blank', () => {
    const photo = resolveGooglePhotoUrl(
      {
        photoURL: '   ',
        providerData: [
          makeProviderEntry('password', null),
          makeProviderEntry('google.com', 'https://lh3.googleusercontent.com/a/google-provider'),
        ],
      },
      'https://lh3.googleusercontent.com/a/firestore'
    );
    expect(photo).toBe('https://lh3.googleusercontent.com/a/google-provider');
  });

  it('ignores non-google provider photos and falls back to Firestore photoURL', () => {
    const photo = resolveGooglePhotoUrl(
      {
        photoURL: null,
        providerData: [makeProviderEntry('facebook.com', 'https://example.com/fb.jpg')],
      },
      '  https://lh3.googleusercontent.com/a/firestore-saved  '
    );
    expect(photo).toBe('https://lh3.googleusercontent.com/a/firestore-saved');
  });

  it('returns null when no photoURL exists anywhere (e.g., guest or email-only user)', () => {
    const photo = resolveGooglePhotoUrl(
      {
        photoURL: null,
        providerData: [],
      },
      null
    );
    expect(photo).toBeNull();
  });
});

describe('withResolvedPhotoUrl', () => {
  it('returns original reference when photoURL is null or already matches', () => {
    const baseUser = {
      uid: 'u1',
      photoURL: 'https://lh3.googleusercontent.com/a/existing',
      getIdToken: () => Promise.resolve('tok'),
    } as unknown as User;

    expect(withResolvedPhotoUrl(baseUser, null)).toBe(baseUser);
    expect(withResolvedPhotoUrl(baseUser, 'https://lh3.googleusercontent.com/a/existing')).toBe(
      baseUser
    );
  });

  it('preserves prototype methods while updating photoURL', async () => {
    class MockUser {
      uid = 'u1';
      photoURL: string | null = null;
      async getIdToken() {
        return 'tok-123';
      }
    }
    const baseUser = new MockUser() as unknown as User;
    const updated = withResolvedPhotoUrl(baseUser, 'https://lh3.googleusercontent.com/a/new');

    expect(updated).not.toBe(baseUser);
    expect(updated.photoURL).toBe('https://lh3.googleusercontent.com/a/new');
    expect(await updated.getIdToken()).toBe('tok-123');
  });
});
