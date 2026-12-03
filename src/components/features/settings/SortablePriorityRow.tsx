'use client';

import React from 'react';
import { Reorder, useDragControls } from 'motion/react';
import {
  ArrowDown,
  ArrowUp,
  ArrowLineUp as ArrowUpToLine,
  DotsSixVertical,
} from '@phosphor-icons/react/dist/ssr';

interface SortablePriorityRowProps<T> {
  value: T;
  index: number;
  totalCount: number;
  itemLabel: string;
  disabled?: boolean;
  testId?: string;
  onMove: (index: number, direction: 'top' | 'up' | 'down') => void;
  onDragCommit: () => void;
  extraActions?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * Shared reorderable priority row pairing touch-safe drag handles with
 * explicit Pin-to-Top / Up / Down arrow controls and #1..#N priority indices.
 */
export function SortablePriorityRow<T>({
  value,
  index,
  totalCount,
  itemLabel,
  disabled = false,
  testId,
  onMove,
  onDragCommit,
  extraActions,
  children,
}: SortablePriorityRowProps<T>) {
  const dragControls = useDragControls();

  return (
    <Reorder.Item
      value={value}
      dragListener={false}
      dragControls={dragControls}
      onDragEnd={onDragCommit}
      whileDrag={{ scale: 1.015, zIndex: 20 }}
      data-testid={testId}
      className="flex items-center justify-between gap-2 sm:gap-3 px-2.5 sm:px-3.5 py-2.5 bg-theme-surface/90 rounded-2xl border border-theme-border/50 select-none shadow-sm data-[dragging=true]:border-theme-accent/60"
    >
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        <button
          type="button"
          onPointerDown={(e) => {
            if (!disabled) {
              dragControls.start(e);
            }
          }}
          disabled={disabled}
          aria-label={`Drag ${itemLabel} to reorder`}
          title="Drag to reorder"
          className="p-1 text-theme-tertiary hover:text-theme-primary rounded-md cursor-grab active:cursor-grabbing touch-none shrink-0 disabled:opacity-30 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent"
        >
          <DotsSixVertical weight="bold" className="w-4 h-4" aria-hidden="true" />
        </button>

        <span className="w-6 text-xs font-mono font-bold text-theme-tertiary tabular-nums shrink-0">
          #{index + 1}
        </span>

        {children}
      </div>

      <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
        {extraActions}

        <button
          type="button"
          aria-label={`Move ${itemLabel} to top`}
          title="Pin to #1"
          disabled={index === 0 || disabled}
          onClick={() => onMove(index, 'top')}
          className="p-1.5 text-theme-secondary hover:text-theme-accent hover:bg-theme-elevated rounded-lg transition-colors disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
        >
          <ArrowUpToLine className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label={`Move ${itemLabel} up`}
          title="Move up"
          disabled={index === 0 || disabled}
          onClick={() => onMove(index, 'up')}
          className="p-1.5 text-theme-secondary hover:text-theme-primary hover:bg-theme-elevated rounded-lg transition-colors disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
        >
          <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label={`Move ${itemLabel} down`}
          title="Move down"
          disabled={index === totalCount - 1 || disabled}
          onClick={() => onMove(index, 'down')}
          className="p-1.5 text-theme-secondary hover:text-theme-primary hover:bg-theme-elevated rounded-lg transition-colors disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
        >
          <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
    </Reorder.Item>
  );
}
