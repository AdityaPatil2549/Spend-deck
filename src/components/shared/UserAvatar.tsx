'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { User as UserIcon } from '@phosphor-icons/react/dist/ssr';
import type { User } from 'firebase/auth';
import { resolveGooglePhotoUrl } from '@/lib/firebase/photo';

interface UserAvatarProps {
  user: Pick<User, 'photoURL' | 'providerData' | 'displayName' | 'email'> | null | undefined;
  size: number;
  className?: string;
  fallbackClassName?: string;
  fallbackMode?: 'icon' | 'initial';
  iconClassName?: string;
  initialClassName?: string;
}

/**
 * Shared profile avatar that resolves Google OAuth photoURLs across providerData,
 * renders with `referrerPolicy="no-referrer"`, and falls back cleanly on load error.
 */
export function UserAvatar({
  user,
  size,
  className = '',
  fallbackClassName = '',
  fallbackMode = 'initial',
  iconClassName = 'w-4 h-4 stroke-[2]',
  initialClassName = '',
}: UserAvatarProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const photoUrl = resolveGooglePhotoUrl(user);
  const showImage = Boolean(photoUrl && failedUrl !== photoUrl);

  const initial = user?.displayName?.trim()
    ? user.displayName.trim().charAt(0).toUpperCase()
    : user?.email?.trim()
      ? user.email.trim().charAt(0).toUpperCase()
      : 'U';

  const alt = user?.displayName ? `${user.displayName} profile photo` : 'Profile photo';

  if (showImage && photoUrl) {
    return (
      <Image
        src={photoUrl}
        alt={alt}
        width={size}
        height={size}
        unoptimized
        referrerPolicy="no-referrer"
        onError={() => setFailedUrl(photoUrl)}
        className={['object-cover shrink-0', className].filter(Boolean).join(' ')}
      />
    );
  }

  return (
    <div
      className={['flex items-center justify-center shrink-0', fallbackClassName || className]
        .filter(Boolean)
        .join(' ')}
    >
      {fallbackMode === 'icon' ? (
        <UserIcon className={iconClassName} />
      ) : (
        <span className={initialClassName}>{initial}</span>
      )}
    </div>
  );
}
