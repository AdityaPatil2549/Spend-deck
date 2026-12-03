'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { House, Plus, ChartLineUp, Receipt, SquaresFour } from '@phosphor-icons/react/dist/ssr';
import { clsx } from 'clsx';
import { useStore } from '@/store';
import { useHaptic } from '@/hooks/useHaptic';

const LEFT_NAV_ITEMS = [
  { id: 'dashboard', label: 'Home', href: '/dashboard', Icon: House },
  { id: 'transactions', label: 'Activity', href: '/transactions', Icon: Receipt },
];

const RIGHT_NAV_ITEMS = [
  { id: 'analytics', label: 'Analytics', href: '/analytics', Icon: ChartLineUp },
  { id: 'more', label: 'More', href: '/more', Icon: SquaresFour },
];

/**
 * Fixed mobile bottom navigation bar with centered quick-add button.
 */
export const BottomNav = () => {
  const pathname = usePathname();
  const openBottomSheet = useStore((s) => s.openBottomSheet);
  const haptic = useHaptic();

  const renderNavItem = ({ id, label, href, Icon }: (typeof LEFT_NAV_ITEMS)[number]) => {
    const isActive =
      pathname === href || (href !== '/dashboard' && pathname.startsWith(href + '/'));

    return (
      <li key={id}>
        <Link
          href={href}
          onClick={() => haptic.light()}
          className={clsx(
            'flex flex-col items-center justify-center gap-1 py-1.5 px-1.5 rounded-xl',
            'transition-colors duration-150 ease-out active:scale-95',
            'min-h-[44px] w-full',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent',
            isActive
              ? 'text-theme-accent bg-theme-accent/15 font-semibold'
              : 'text-theme-secondary hover:text-theme-primary active:bg-theme-elevated/40 font-medium'
          )}
          aria-label={label}
          aria-current={isActive ? 'page' : undefined}
        >
          <Icon
            weight={isActive ? 'fill' : 'regular'}
            className="w-5 h-5"
            aria-hidden="true"
          />
          <span
            className={clsx(
              'text-[11px] tracking-tight leading-none',
              isActive ? 'text-theme-accent font-semibold' : 'text-theme-secondary font-medium'
            )}
          >
            {label}
          </span>
        </Link>
      </li>
    );
  };

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 w-full z-[var(--z-nav)] md:hidden pointer-events-none"
      aria-label="Main navigation"
    >
      <div
        className="mx-2.5 mb-1.5 rounded-2xl bg-theme-surface border border-theme-border shadow-lg px-1.5 py-1 pointer-events-auto overflow-visible"
        style={{ paddingBottom: 'max(env(safe-area-inset-bottom, 0px), 6px)' }}
      >
        <ul className="grid grid-cols-5 items-center gap-0.5">
          {LEFT_NAV_ITEMS.map(renderNavItem)}

          {/* Centered Raised Quick-Add Button */}
          <li className="flex items-center justify-center">
            <button
              type="button"
              onClick={() => {
                haptic.medium();
                openBottomSheet();
              }}
              className="-mt-6 w-12 h-12 rounded-full flex items-center justify-center bg-theme-accent hover:bg-theme-accent-hover text-theme-on-accent ring-4 ring-theme-surface border border-theme-border/30 shadow-md active:scale-95 transition-transform cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent focus-visible:ring-offset-2"
              aria-label="Add Expense"
            >
              <Plus weight="bold" className="w-5 h-5" aria-hidden="true" />
            </button>
          </li>

          {RIGHT_NAV_ITEMS.map(renderNavItem)}
        </ul>
      </div>
    </nav>
  );
};
