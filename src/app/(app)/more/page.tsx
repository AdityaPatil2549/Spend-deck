'use client';

import React, { useEffect, useState } from 'react';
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
  Wallet,
  X,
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

const MobileToolRow = ({
  title,
  href,
  icon: Icon,
  badge,
  iconColor,
  iconBg,
  stat,
}: ToolCardProps) => (
  <Link
    href={href}
    className="flex items-center gap-3 px-3.5 py-3 hover:bg-theme-surface-hover/50 active:bg-theme-surface-hover transition-colors min-h-[54px]"
  >
    <div className={`w-9 h-9 rounded-xl ${iconBg} ${iconColor} flex items-center justify-center shrink-0`}>
      <Icon weight="duotone" className="w-[18px] h-[18px]" />
    </div>
    <div className="flex-1 min-w-0">
      <div className="flex items-center gap-2">
        <span className="font-sans font-semibold text-sm text-theme-primary truncate">
          {title}
        </span>
        {badge && (
          <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-theme-elevated text-theme-secondary border border-theme-border/50 shrink-0">
            {badge}
          </span>
        )}
      </div>
      {stat && (
        <span className="block text-xs text-theme-secondary tabular-nums truncate mt-0.5">
          {stat}
        </span>
      )}
    </div>
    <ArrowRight className="w-4 h-4 text-theme-tertiary shrink-0" />
  </Link>
);

export default function MoreToolsPage() {
  const user = useStore((s) => s.user);
  const accounts = useStore((s) => s.accounts);
  const budget = useStore((s) => s.budget);
  const goals = useStore((s) => s.goals);
  const householdId = useStore((s) => s.householdId);
  const loadGoals = useStore((s) => s.loadGoals);
  const { isInstalled, openDownloadSheet } = useMobileInstall();
  const [showInstallBanner, setShowInstallBanner] = useState(false);
  const totalBalance = accounts.reduce((acc, a) => acc + (a.balance || 0), 0);

  useEffect(() => {
    if (typeof window === 'undefined' || !user?.uid || isInstalled) {
      setShowInstallBanner(false);
      return;
    }
    const key = `spenddeck_install_banner_seen_${user.uid}`;
    try {
      if (sessionStorage.getItem(key) !== 'true') {
        setShowInstallBanner(true);
        const timer = window.setTimeout(() => {
          try {
            sessionStorage.setItem(key, 'true');
          } catch {}
        }, 1000);
        return () => window.clearTimeout(timer);
      }
    } catch {}
  }, [user?.uid, isInstalled]);

  const handleDismissInstallBanner = () => {
    setShowInstallBanner(false);
    if (typeof window !== 'undefined' && user?.uid) {
      try {
        sessionStorage.setItem(`spenddeck_install_banner_seen_${user.uid}`, 'true');
      } catch {}
    }
  };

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
      description: 'Set your overall monthly budget and per-category spend caps.',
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
      title: 'Budget Overview',
      description: 'Monthly summary KPIs, category pacing, and cycle breakdowns.',
      href: '/expenses',
      icon: Wallet,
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
      <div className="flex-1 w-full pb-4 md:px-6 md:pt-6 md:pb-12 max-w-6xl mx-auto">
        <div className="mb-4 md:mb-6">
          <h1 className="font-sans text-xl md:text-3xl font-semibold leading-tight tracking-tight text-theme-primary mb-0.5 md:mb-1">
            More Tools &amp; Accounts
          </h1>
          <p className="hidden md:block text-xs sm:text-sm text-theme-secondary max-w-2xl">
            Manage savings, roommate bill splits, savings goals, recurring subscriptions, and appearance settings.
          </p>
        </div>

        {/* Compact Dismissible App Install Strip (Once Per Login) */}
        {!isInstalled && showInstallBanner && (
          <div className="mb-4 md:mb-6 px-3.5 py-2.5 md:px-4 md:py-3 rounded-2xl bg-theme-surface border border-theme-accent/35 shadow-sm flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 md:w-9 md:h-9 rounded-xl bg-theme-accent text-theme-on-accent flex items-center justify-center shrink-0">
                <Download className="w-4 h-4 stroke-[2]" />
              </div>
              <div className="min-w-0">
                <h3 className="font-sans font-semibold text-xs sm:text-sm text-theme-primary truncate">
                  Install SpendDeck App
                </h3>
                <p className="text-[11px] text-theme-secondary truncate">
                  Offline ready · Quick home-screen launch
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={openDownloadSheet}
                className="px-3 py-1.5 rounded-xl bg-theme-accent hover:bg-theme-accent-hover text-theme-on-accent text-xs font-semibold active:scale-95 transition-colors inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Smartphone className="w-3.5 h-3.5 stroke-[2]" />
                <span>Install</span>
              </button>
              <button
                type="button"
                onClick={handleDismissInstallBanner}
                aria-label="Dismiss install banner"
                className="p-1.5 rounded-lg text-theme-secondary hover:text-theme-primary hover:bg-theme-elevated transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        <section className="mb-5 md:mb-8">
          <h2 className="text-[11px] md:text-xs font-bold text-theme-tertiary uppercase tracking-wider mb-2 md:mb-3 px-1">
            Core Financial Tools
          </h2>
          {/* Mobile Grouped List (< 768px) */}
          <div className="md:hidden rounded-2xl bg-theme-surface border border-theme-border/60 divide-y divide-theme-border/40 shadow-sm overflow-hidden">
            {PRIMARY_TOOLS.map((tool) => (
              <MobileToolRow key={tool.title} {...tool} />
            ))}
          </div>
          {/* Desktop Bento Grid (>= 768px, unchanged) */}
          <div className="hidden md:grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {PRIMARY_TOOLS.map((tool) => (
              <ToolCard key={tool.title} {...tool} />
            ))}
          </div>
        </section>

        <section>
          <h2 className="text-[11px] md:text-xs font-bold text-theme-tertiary uppercase tracking-wider mb-2 md:mb-3 px-1">
            Data, Views &amp; Customization
          </h2>
          {/* Mobile Grouped List (< 768px) */}
          <div className="md:hidden rounded-2xl bg-theme-surface border border-theme-border/60 divide-y divide-theme-border/40 shadow-sm overflow-hidden">
            {SECONDARY_TOOLS.map((tool) => (
              <MobileToolRow key={tool.title} {...tool} />
            ))}
          </div>
          {/* Desktop Bento Grid (>= 768px, unchanged) */}
          <div className="hidden md:grid sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {SECONDARY_TOOLS.map((tool) => (
              <ToolCard key={tool.title} {...tool} />
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
