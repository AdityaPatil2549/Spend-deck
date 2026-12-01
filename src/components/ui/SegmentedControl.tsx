'use client';

import * as React from 'react';
import { AnimatedBackground } from '@/components/ui/motion/animated-background';
import { cn } from '@/lib/utils';

export interface SegmentedOption<T extends string = string> {
  id: T;
  label: React.ReactNode;
  ariaLabel?: string;
}

export interface SegmentedControlProps<T extends string = string> {
  options: Array<SegmentedOption<T>>;
  value: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
  className?: string;
  itemClassName?: string;
  size?: 'sm' | 'md';
}

export function SegmentedControl<T extends string = string>({
  options,
  value,
  onChange,
  ariaLabel,
  className,
  itemClassName,
  size = 'sm',
}: SegmentedControlProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        'inline-flex items-center rounded-xl border border-theme-border/60 bg-theme-base p-1',
        className
      )}
    >
      <AnimatedBackground
        defaultValue={value}
        onValueChange={(nextId) => {
          if (nextId) onChange(nextId as T);
        }}
        className="rounded-lg bg-theme-surface border border-theme-border/50 shadow-sm"
        transition={{ type: 'spring', bounce: 0.15, duration: 0.28 }}
      >
        {options.map((opt) => {
          const isSelected = opt.id === value;
          return (
            <button
              key={opt.id}
              type="button"
              role="tab"
              data-id={opt.id}
              aria-selected={isSelected}
              aria-label={opt.ariaLabel}
              className={cn(
                'relative z-10 inline-flex items-center justify-center gap-1.5 rounded-lg font-medium whitespace-nowrap transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent',
                size === 'sm' ? 'px-3 py-1.5 text-xs' : 'px-3.5 py-2 text-xs sm:text-sm',
                isSelected ? 'text-theme-primary font-semibold' : 'text-theme-secondary hover:text-theme-primary',
                itemClassName
              )}
            >
              {opt.label}
            </button>
          );
        })}
      </AnimatedBackground>
    </div>
  );
}
