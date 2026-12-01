'use client';

import { type HTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'elevated' | 'glass';
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

/**
 * Surface container card primitive aligned to SpendDeck theme tokens.
 */
export const Card = ({
  variant = 'default',
  padding = 'md',
  className,
  children,
  ...props
}: CardProps) => {
  return (
    <div
      className={cn(
        'rounded-2xl border border-theme-border/60 overflow-hidden transition-colors duration-150',
        variant === 'default' && 'bg-theme-surface shadow-sm',
        variant === 'elevated' && 'bg-theme-elevated shadow-sm',
        variant === 'glass' && 'bg-theme-surface/90',
        padding === 'none' && '',
        padding === 'sm' && 'p-3',
        padding === 'md' && 'p-4 sm:p-5',
        padding === 'lg' && 'p-5 sm:p-6',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
};
