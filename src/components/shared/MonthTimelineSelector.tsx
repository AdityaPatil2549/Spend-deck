'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { format, parse } from 'date-fns';
import {
  CalendarDots as CalendarIcon,
  CaretDown,
  CaretLeft,
  CaretRight,
} from '@phosphor-icons/react/dist/ssr';
import { getRecentMonthTabs, listOlderSavedMonths } from '@/lib/expenses/activityPagination';

export interface MonthTimelineSelectorProps {
  value: string;
  onChange: (monthKey: string) => void;
  householdId: string | null;
  showAllTab?: boolean;
  allTabLabel?: string;
  recentCount?: number;
  testIdPrefix?: string;
  className?: string;
}

/**
 * Unified horizontal 6-month tab strip paired with an older-months calendar popover.
 * Shared across Budgets and Activity so month selection behaves identically.
 */
export function MonthTimelineSelector({
  value,
  onChange,
  householdId,
  showAllTab = false,
  allTabLabel = 'All',
  recentCount = 6,
  testIdPrefix = 'budget',
  className = '',
}: MonthTimelineSelectorProps) {
  const [isMonthPickerOpen, setIsMonthPickerOpen] = useState(false);
  const [olderSavedMonths, setOlderSavedMonths] = useState<string[]>([]);
  const [isLoadingOlderMonths, setIsLoadingOlderMonths] = useState(false);
  const monthPickerRef = useRef<HTMLDivElement>(null);

  const recentMonths = useMemo(() => getRecentMonthTabs(recentCount), [recentCount]);
  const currentMonthKey = recentMonths[0]?.value ?? format(new Date(), 'yyyy-MM');
  const oldestQuickMonth = recentMonths[recentMonths.length - 1]?.value ?? currentMonthKey;

  const isAllSelected = showAllTab && value === 'all';
  const activeMonthKey = !isAllSelected && value ? value : currentMonthKey;

  const selectedMonthDate = useMemo(
    () => parse(activeMonthKey, 'yyyy-MM', new Date(2000, 0, 1)),
    [activeMonthKey]
  );

  const currentYear = Number(currentMonthKey.slice(0, 4)) || new Date().getFullYear();
  const [pickerYear, setPickerYear] = useState<number>(() => selectedMonthDate.getFullYear());

  useEffect(() => {
    setPickerYear(selectedMonthDate.getFullYear());
  }, [selectedMonthDate]);

  useEffect(() => {
    if (!isMonthPickerOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (monthPickerRef.current && !monthPickerRef.current.contains(event.target as Node)) {
        setIsMonthPickerOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsMonthPickerOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMonthPickerOpen]);

  useEffect(() => {
    if (!householdId || !oldestQuickMonth) {
      setOlderSavedMonths([]);
      setIsLoadingOlderMonths(false);
      return;
    }

    let cancelled = false;
    setIsLoadingOlderMonths(true);
    listOlderSavedMonths(householdId, oldestQuickMonth)
      .then((months) => {
        if (!cancelled) {
          setOlderSavedMonths(months);
          setIsLoadingOlderMonths(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setOlderSavedMonths([]);
          setIsLoadingOlderMonths(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [householdId, oldestQuickMonth]);

  const savedOlderMonthSet = useMemo(() => new Set(olderSavedMonths), [olderSavedMonths]);
  const isOlderMonthSelected = useMemo(
    () => !isAllSelected && Boolean(value) && !recentMonths.some((m) => m.value === value),
    [isAllSelected, value, recentMonths]
  );

  const handleSelect = (monthKey: string) => {
    onChange(monthKey);
    setIsMonthPickerOpen(false);
  };

  return (
    <div className={`relative w-full flex items-center gap-4 border-b border-theme-border/40 ${className}`}>
      <nav
        className="flex gap-4 sm:gap-5 overflow-x-auto min-w-0 hide-scrollbar snap-x"
        aria-label="Month timeline selector"
      >
        {showAllTab && (
          <button
            type="button"
            data-testid={`${testIdPrefix}-month-tab-all`}
            onClick={() => handleSelect('all')}
            className={`snap-start whitespace-nowrap pb-2 font-sans text-xs uppercase tracking-wider font-semibold transition-colors cursor-pointer ${
              isAllSelected
                ? 'text-theme-accent border-b-2 border-theme-accent'
                : 'text-theme-secondary hover:text-theme-primary'
            }`}
          >
            {allTabLabel}
          </button>
        )}

        {recentMonths.map((m) => {
          const isActive = !isAllSelected && activeMonthKey === m.value;
          return (
            <button
              key={m.value}
              type="button"
              data-testid={`${testIdPrefix}-month-tab-${m.value}`}
              onClick={() => handleSelect(m.value)}
              className={`snap-start whitespace-nowrap pb-2 font-sans text-xs uppercase tracking-wider font-semibold transition-colors cursor-pointer ${
                isActive
                  ? 'text-theme-accent border-b-2 border-theme-accent'
                  : 'text-theme-secondary hover:text-theme-primary'
              }`}
            >
              {m.label}
            </button>
          );
        })}
      </nav>

      {/* Older Months Selector */}
      <div ref={monthPickerRef} className="relative flex-shrink-0">
        <button
          type="button"
          data-testid={`${testIdPrefix}-select-month-trigger`}
          aria-expanded={isMonthPickerOpen}
          aria-haspopup="dialog"
          onClick={() => setIsMonthPickerOpen((prev) => !prev)}
          className={`whitespace-nowrap pb-2 inline-flex items-center gap-1.5 font-sans text-xs uppercase tracking-wider font-semibold transition-colors cursor-pointer ${
            isOlderMonthSelected || isMonthPickerOpen
              ? 'text-theme-accent border-b-2 border-theme-accent'
              : 'text-theme-secondary hover:text-theme-primary'
          }`}
        >
          <CalendarIcon className="w-3.5 h-3.5" aria-hidden="true" />
          <span>
            {isOlderMonthSelected ? format(selectedMonthDate, 'MMM yyyy') : 'Select Month'}
          </span>
          <CaretDown
            className={`w-3 h-3 transition-transform duration-150 ${
              isMonthPickerOpen ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </button>

        {isMonthPickerOpen && (
          <div
            role="dialog"
            aria-label="Select month"
            data-testid={`${testIdPrefix}-month-picker-popover`}
            className="absolute right-0 md:left-0 top-full mt-2 w-72 max-w-[calc(100vw-2rem)] z-40 rounded-2xl bg-theme-surface border border-theme-border shadow-xl p-3.5 space-y-3"
          >
            {olderSavedMonths.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-theme-tertiary">
                  Saved Older Months
                </p>
                <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                  {olderSavedMonths.map((monthKey) => {
                    const active = !isAllSelected && activeMonthKey === monthKey;
                    const parsed = parse(monthKey, 'yyyy-MM', new Date(2000, 0, 1));
                    return (
                      <button
                        key={monthKey}
                        type="button"
                        data-testid={`saved-older-month-${monthKey}`}
                        onClick={() => handleSelect(monthKey)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                          active
                            ? 'bg-theme-accent text-theme-on-accent font-semibold'
                            : 'bg-theme-base hover:bg-theme-elevated border border-theme-border/60 text-theme-primary'
                        }`}
                      >
                        {format(parsed, 'MMM yyyy')}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {isLoadingOlderMonths && olderSavedMonths.length === 0 && (
              <p className="text-[11px] text-theme-tertiary">Checking saved months...</p>
            )}

            <div className="space-y-2 pt-1 border-t border-theme-border/40">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setPickerYear((y) => y - 1)}
                  aria-label="Previous year"
                  className="p-1.5 rounded-lg hover:bg-theme-elevated text-theme-secondary hover:text-theme-primary transition-colors cursor-pointer"
                >
                  <CaretLeft className="w-3.5 h-3.5" />
                </button>
                <span className="text-xs font-mono font-semibold text-theme-primary">
                  {pickerYear}
                </span>
                <button
                  type="button"
                  onClick={() => setPickerYear((y) => Math.min(currentYear, y + 1))}
                  disabled={pickerYear >= currentYear}
                  aria-label="Next year"
                  className="p-1.5 rounded-lg hover:bg-theme-elevated text-theme-secondary hover:text-theme-primary disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <CaretRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                {Array.from({ length: 12 }, (_, idx) => {
                  const monthKey = `${pickerYear}-${String(idx + 1).padStart(2, '0')}`;
                  const isFuture = monthKey > currentMonthKey;
                  const isSelected = !isAllSelected && activeMonthKey === monthKey;
                  const hasSavedEntries = savedOlderMonthSet.has(monthKey);
                  const shortLabel = format(new Date(pickerYear, idx, 1), 'MMM');

                  return (
                    <button
                      key={monthKey}
                      type="button"
                      disabled={isFuture}
                      data-testid={`month-grid-${monthKey}`}
                      onClick={() => handleSelect(monthKey)}
                      className={`relative py-1.5 px-2 rounded-lg text-xs font-medium transition-colors ${
                        isSelected
                          ? 'bg-theme-accent text-theme-on-accent font-semibold cursor-pointer'
                          : isFuture
                            ? 'text-theme-tertiary/40 cursor-not-allowed'
                            : 'text-theme-primary hover:bg-theme-elevated bg-theme-base/60 cursor-pointer'
                      }`}
                    >
                      <span>{shortLabel}</span>
                      {hasSavedEntries && !isSelected && (
                        <span
                          className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-theme-accent"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
