'use client';

import { type ComponentType, type ReactNode } from 'react';
import { Receipt } from '@phosphor-icons/react/dist/ssr';
import { cn } from '@/lib/utils';

interface EmptyStateProps {
  icon?: ComponentType<{ className?: string }>;
  title: string;
  description?: string;
  action?: ReactNode;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}

/**
 * Clean, theme-aware EmptyState surface without decorative glow orbs or emojis.
 */
export const EmptyState = ({
  icon: Icon = Receipt,
  title,
  description,
  action,
  actionLabel,
  onAction,
  className,
}: EmptyStateProps) => {
  return (
    <div
      className={cn(
        'rounded-2xl bg-theme-surface border border-theme-border/60 p-6 sm:p-10 flex flex-col items-center justify-center text-center shadow-sm',
        className
      )}
    >
      <div className="flex flex-col items-center max-w-sm">
        <div className="w-12 h-12 rounded-xl bg-theme-elevated text-theme-accent flex items-center justify-center mb-4 border border-theme-border/50">
          <Icon className="w-6 h-6" aria-hidden="true" />
        </div>

        <h3 className="font-sans font-semibold text-lg text-theme-primary mb-1.5">{title}</h3>
        {description && (
          <p className="text-xs sm:text-sm text-theme-secondary leading-relaxed mb-5">
            {description}
          </p>
        )}

        {action ? (
          <div>{action}</div>
        ) : actionLabel && onAction ? (
          <button
            type="button"
            onClick={onAction}
            className="px-4 py-2.5 rounded-xl bg-theme-accent hover:bg-theme-accent-hover text-theme-on-accent font-semibold text-xs sm:text-sm active:scale-[0.98] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent"
          >
            {actionLabel}
          </button>
        ) : null}
      </div>
    </div>
  );
};
