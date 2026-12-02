import React from 'react';
import { CalendarDots, Plus } from '@phosphor-icons/react/dist/ssr';

export const EmptyMonthState: React.FC<{ monthName: string; onAddClick: () => void }> = ({
  monthName,
  onAddClick,
}) => {
  return (
    <div className="w-full py-12 px-6 rounded-2xl bg-theme-surface border border-theme-border/60 flex flex-col items-center justify-center text-center shadow-sm">
      <div className="w-11 h-11 rounded-xl bg-theme-elevated flex items-center justify-center mb-3 border border-theme-border/50 text-theme-accent">
        <CalendarDots weight="duotone" className="w-5 h-5" aria-hidden="true" />
      </div>
      <h3 className="font-sans font-semibold text-base text-theme-primary mb-1">
        No transactions in {monthName}
      </h3>
      <p className="font-body text-xs text-theme-secondary max-w-sm mb-5 leading-relaxed">
        Record an expense or income entry to start tracking your monthly balance and daily limit.
      </p>
      <button
        type="button"
        onClick={onAddClick}
        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-theme-accent hover:bg-theme-accent-hover text-theme-on-accent font-semibold text-xs active:scale-[0.98] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent"
      >
        <Plus className="w-4 h-4 stroke-[2]" aria-hidden="true" />
        <span>Add First Expense</span>
      </button>
    </div>
  );
};
