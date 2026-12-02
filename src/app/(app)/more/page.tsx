'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import {
  PiggyBank,
  CalendarDots as Calendar,
  ArrowsClockwise as Repeat,
  SlidersHorizontal,
  Hash,
  DownloadSimple as Download,
  CalendarBlank as CalendarRange,
  Palette,
  ArrowRight,
  Target,
  UsersThree as Users,
  DeviceMobile as Smartphone,
} from '@phosphor-icons/react/dist/ssr';
import { useStore } from '@/store';
import { formatCurrency } from '@/lib/utils';
import { useMobileInstall } from '@/hooks/useMobileInstall';

interface ToolCardProps {
  title: string;
  description: string;
  href: string;
  icon: React.ElementType;
  badge?: string;
  iconColor: string;
  iconBg: string;
  stat?: string;
}

const ToolCard = ({
  title,
  description,
  href,
  icon: Icon,
  badge,
  iconColor,
  iconBg,
  stat
}: ToolCardProps) => (
  <Link
    href={href}
    className="group p-5 sm:p-6 rounded-2xl border border-theme-border/60 hover:border-theme-accent/45 bg-theme-surface hover:bg-theme-surface-hover/40 shadow-sm transition-colors duration-150 flex flex-col justify-between active:scale-[0.99]"
  >
    <div className="flex items-start justify-between mb-4">
      <div className={`w-11 h-11 rounded-xl ${iconBg} ${iconColor} flex items-center justify-center`}>
        <Icon weight="duotone" className="w-5 h-5" />
      </div>
      {badge && (
        <span className="text-xs font-medium px-2.5 py-0.5 rounded-md bg-theme-elevated text-theme-secondary border border-theme-border/60">
          {badge}
        </span>
      )}
    </div>

    <div>
      <div className="flex items-center justify-between mb-1">
        <h3 className="font-sans font-semibold text-base text-theme-primary group-hover:text-theme-accent transition-colors">
          {title}
        </h3>
        <ArrowRight className="w-4 h-4 text-theme-tertiary group-hover:text-theme-accent transition-colors" />
      </div>
      <p className="text-xs sm:text-sm text-theme-secondary leading-relaxed mb-3">
        {description}
      </p>

      {stat && (
        <div className="pt-3 border-t border-theme-border/20 text-xs font-semibold text-theme-primary flex items-center justify-between">
          <span className="text-theme-tertiary font-normal">Current:</span>
          <span>{stat}</span>
        </div>
      )}
    </div>
  </Link>
);

export default function MoreToolsPage() {
  const accounts = useStore((s) => s.accounts);
  const budget = useStore((s) => s.budget);
  const goals = useStore((s) => s.goals);
  const householdId = useStore((s) => s.householdId);
  const loadGoals = useStore((s) => s.loadGoals);
  const { isStandalone, openDownloadSheet } = useMobileInstall();
  const totalBalance = accounts.reduce((acc, a) => acc + (a.balance || 0), 0);

  useEffect(() => {
    if (householdId) {
      loadGoals(householdId);
    }
  }, [householdId, loadGoals]);

  const activeGoalsCount = goals.filter((g) => !g.isCompleted).length;

  const PRIMARY_TOOLS: ToolCardProps[] = [
    {
      title: 'Savings & Accounts',
      description: 'Manage persistent cash reserves and UPI balances across your lifetime funds.',
      href: '/accounts',
      icon: PiggyBank,
      badge: 'Cumulative',
      iconColor: 'text-theme-positive',
      iconBg: 'bg-theme-positive/10',
      stat: `${formatCurrency(totalBalance)} Total Reserve`
    },
    {
      title: 'Savings Goals',
      description: 'Track student savings targets, textbook funds, and semester milestones.',
      href: '/goals',
      icon: Target,
      badge: 'Milestones',
      iconColor: 'text-theme-accent',
      iconBg: 'bg-theme-accent/10',
      stat: `${activeGoalsCount} Active Goals`
    },
    {
      title: 'Split Expense',
      description: 'Divide shared hostel food, flat rent, or utilities. Generate WhatsApp summary & log your share.',
      href: '/split',
      icon: Users,
      badge: 'Roommates',
      iconColor: 'text-theme-accent',
      iconBg: 'bg-theme-accent/10'
    },
    {
      title: 'Expense Calendar',
      description: 'Track daily transactions, pay dates, and month spending patterns on a calendar.',
      href: '/calendar',
      icon: Calendar,
      badge: 'Calendar',
      iconColor: 'text-theme-accent',
      iconBg: 'bg-theme-accent/10'
    },
    {
      title: 'Recurring Bills',
      description: 'Automate upcoming subscriptions, rent, college fees, and recurring dues.',
      href: '/scheduled',
      icon: Repeat,
      badge: 'Scheduled',
      iconColor: 'text-theme-warning',
      iconBg: 'bg-theme-warning/10'
    },
    {
      title: 'Budget Limits',
      description: 'Set and adjust monthly spend caps for specific categories like Food and Shopping.',
      href: '/settings/limits',
      icon: SlidersHorizontal,
      badge: 'Limits',
      iconColor: 'text-theme-danger',
      iconBg: 'bg-theme-danger/10',
      stat: `${formatCurrency(budget?.budgetAmount || 0)} Total Budget`
    }
  ];

  const SECONDARY_TOOLS: ToolCardProps[] = [
    {
      title: 'Tags & Labels',
      description: 'Create custom labels to track special events, hostel trips, and projects.',
      href: '/tags',
      icon: Hash,
      iconColor: 'text-theme-accent',
      iconBg: 'bg-theme-accent/10'
    },
    {
      title: 'Export & Reports',
      description: 'Export all your spending history to Excel spreadsheets, CSVs, or print-ready PDF.',
      href: '/settings/export',
      icon: Download,
      iconColor: 'text-theme-accent',
      iconBg: 'bg-theme-accent/10'
    },
    {
      title: 'Custom Date Range',
      description: 'Filter and inspect financial transactions across any custom date interval.',
      href: '/custom',
      icon: CalendarRange,
      iconColor: 'text-theme-accent',
      iconBg: 'bg-theme-accent/10'
    },
    {
      title: 'Themes & Settings',
      description: 'Explore themes, CSV/Excel import, categories, and account preferences.',
      href: '/settings',
      icon: Palette,
      iconColor: 'text-theme-accent',
      iconBg: 'bg-theme-accent/10'
    }
  ];

  return (
    <div className="w-full">
      <div className="flex-1 w-full px-4 sm:px-6 pt-4 sm:pt-6 pb-32 md:pb-12 max-w-6xl mx-auto">
        <div className="mb-6">
          <h1 className="font-sans text-2xl sm:text-3xl font-semibold leading-tight tracking-tight text-theme-primary mb-1">
            More Tools &amp; Accounts
          </h1>
          <p className="text-xs sm:text-sm text-theme-secondary max-w-2xl">
            Manage savings, roommate bill splits, savings goals, recurring subscriptions, and appearance settings.
          </p>
        </div>

        {/* Smartphone App Download Banner */}
        {!isStandalone && (
          <div className="mb-6 p-4 sm:p-5 rounded-2xl bg-theme-surface border border-theme-accent/35 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-xl bg-theme-accent text-theme-on-accent flex items-center justify-center shrink-0">
                <Download className="w-5 h-5 stroke-[2]" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-sans font-semibold text-base text-theme-primary">
                    Install SpendDeck on Phone
                  </h3>
                  <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-theme-positive/10 text-theme-positive border border-theme-positive/25">
                    Offline Ready
                  </span>
                </div>
                <p className="text-xs text-theme-secondary mt-0.5 max-w-xl">
                  Add SpendDeck to your phone home screen for offline transaction logging and cloud sync.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={openDownloadSheet}
              className="px-4 py-2.5 rounded-xl bg-theme-accent hover:bg-theme-accent-hover text-theme-on-accent text-xs font-semibold active:scale-95 transition-colors flex items-center gap-2 cursor-pointer shrink-0 self-stretch sm:self-auto justify-center"
            >
              <Smartphone className="w-4 h-4 stroke-[2]" />
              <span>Download App</span>
            </button>
          </div>
        )}

        <section className="mb-8">
          <h2 className="text-xs font-bold text-theme-tertiary uppercase tracking-wider mb-3 px-1">
            Core Financial Tools
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {PRIMARY_TOOLS.map((tool) => (
              <ToolCard key={tool.title} {...tool} />
            ))}
          </div>
        </section>

        <section>
          <h2 className="text-xs font-bold text-theme-tertiary uppercase tracking-wider mb-3 px-1">
            Data, Views &amp; Customization
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {SECONDARY_TOOLS.map((tool) => (
              <ToolCard key={tool.title} {...tool} />
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
