'use client';

import * as React from 'react';
import { motion } from 'motion/react';
import { cn } from '@/lib/utils';

export type ProgressVariant = 'accent' | 'positive' | 'warning' | 'danger';

const FILL_CLASSES: Record<ProgressVariant, string> = {
  accent: 'bg-theme-accent',
  positive: 'bg-theme-positive',
  warning: 'bg-theme-warning',
  danger: 'bg-theme-danger',
};

export interface ProgressBarProps {
  value: number;
  max?: number;
  variant?: ProgressVariant;
  className?: string;
  indicatorClassName?: string;
  label?: string;
}

export function ProgressBar({
  value,
  max = 100,
  variant = 'accent',
  className,
  indicatorClassName,
  label,
}: ProgressBarProps) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={Math.round(value)}
      className={cn(
        'h-2 w-full overflow-hidden rounded-full bg-theme-elevated border border-theme-border/40',
        className
      )}
    >
      <motion.div
        initial={{ width: 0 }}
        animate={{ width: `${pct}%` }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        className={cn('h-full rounded-full', FILL_CLASSES[variant], indicatorClassName)}
      />
    </div>
  );
}
