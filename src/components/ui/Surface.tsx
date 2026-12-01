'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

export const SurfaceCard = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement> & { interactive?: boolean }
>(({ className, interactive = false, ...props }, ref) => (
  <div
    ref={ref}
    className={cn(
      'rounded-2xl border border-theme-border/60 bg-theme-surface text-theme-primary shadow-sm',
      interactive &&
        'transition-colors duration-150 hover:border-theme-accent/40 hover:bg-theme-surface-hover/50',
      className
    )}
    {...props}
  />
));
SurfaceCard.displayName = 'SurfaceCard';

export const SurfaceHeader = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn('flex flex-col space-y-1.5 p-5 sm:p-6', className)}
    {...props}
  />
));
SurfaceHeader.displayName = 'SurfaceHeader';

export const SurfaceTitle = React.forwardRef<
  HTMLHeadingElement,
  React.HTMLAttributes<HTMLHeadingElement>
>(({ className, ...props }, ref) => (
  <h3
    ref={ref}
    className={cn('font-sans text-base font-semibold leading-none tracking-tight text-theme-primary', className)}
    {...props}
  />
));
SurfaceTitle.displayName = 'SurfaceTitle';

export const SurfaceDescription = React.forwardRef<
  HTMLParagraphElement,
  React.HTMLAttributes<HTMLParagraphElement>
>(({ className, ...props }, ref) => (
  <p
    ref={ref}
    className={cn('text-xs text-theme-secondary leading-relaxed', className)}
    {...props}
  />
));
SurfaceDescription.displayName = 'SurfaceDescription';

export const SurfaceContent = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div ref={ref} className={cn('p-5 pt-0 sm:p-6 sm:pt-0', className)} {...props} />
));
SurfaceContent.displayName = 'SurfaceContent';

export const SurfaceFooter = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn('flex items-center p-5 pt-0 sm:p-6 sm:pt-0', className)}
    {...props}
  />
));
SurfaceFooter.displayName = 'SurfaceFooter';
