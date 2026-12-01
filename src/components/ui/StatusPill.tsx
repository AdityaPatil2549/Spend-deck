'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

export type StatusPillVariant = 'neutral' | 'accent' | 'positive' | 'warning' | 'danger';

const VARIANT_CLASSES: Record<StatusPillVariant, string> = {
  neutral: 'bg-theme-elevated/80 text-theme-secondary border-theme-border/60',
  accent: 'bg-theme-accent/10 text-theme-accent border-theme-accent/25',
  positive: 'bg-theme-positive/10 text-theme-positive border-theme-positive/25',
  warning: 'bg-theme-warning/10 text-theme-warning border-theme-warning/25',
  danger: 'bg-theme-danger/10 text-theme-danger border-theme-danger/25',
};

export interface StatusPillProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: StatusPillVariant;
}

export function StatusPill({
  variant = 'neutral',
  className,
  ...props
}: StatusPillProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium leading-none whitespace-nowrap',
        VARIANT_CLASSES[variant],
        className
      )}
      {...props}
    />
  );
}
