'use client';

import React from 'react';
import Image from 'next/image';
import { clsx } from 'clsx';
import { useTheme } from 'next-themes';
import { useHydrated } from '@/hooks/useHydrated';
import { isLightTheme } from '@/lib/themes/catalog';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showText?: boolean;
  subtitle?: string;
  className?: string;
  forceMode?: 'light' | 'dark';
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 'md',
  showText = false,
  subtitle,
  className,
  forceMode,
}) => {
  const { theme } = useTheme();
  const hydrated = useHydrated();

  const useLightAsset = forceMode
    ? forceMode === 'light'
    : hydrated
      ? isLightTheme(theme)
      : false;

  const iconPx = {
    sm: 26,
    md: 34,
    lg: 42,
  }[size];

  const markSrc = useLightAsset
    ? '/brand/spenddeck-mark-light.png'
    : '/brand/spenddeck-mark-dark.png';

  return (
    <div className={clsx('flex items-center gap-2.5 select-none', className)}>
      <div
        className="relative flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:scale-105"
        style={{ width: iconPx, height: iconPx }}
      >
        <Image
          src={markSrc}
          alt="SpendDeck mark"
          width={iconPx}
          height={iconPx}
          unoptimized
          priority
          className="w-full h-full object-contain"
        />
      </div>

      {showText && (
        <div className="min-w-0 flex-1 leading-none">
          <div className="flex items-center gap-1.5">
            <span className="font-display text-base tracking-tight text-theme-primary">
              <span className="font-normal">Spend</span>
              <span className="font-bold">Deck</span>
            </span>
          </div>
          {subtitle && (
            <p className="text-[11px] font-sans font-medium text-theme-secondary tracking-normal mt-1">
              {subtitle}
            </p>
          )}
        </div>
      )}
    </div>
  );
};
