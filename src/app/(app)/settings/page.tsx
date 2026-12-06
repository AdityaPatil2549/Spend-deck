'use client';

import React, { useState } from 'react';
import { useAuthGuard } from '@/hooks/useAuth';
import { useStore } from '@/store';
import { signOut } from '@/lib/firebase/auth';
import { exitGuestDemo } from '@/lib/demo/guestData';
import { useRouter } from 'next/navigation';
import {
  SignOut as LogOut,
  DownloadSimple as Download,
  UploadSimple as Upload,
  Palette,
  SquaresFour as FolderKanban,
  SlidersHorizontal,
  CaretRight as ChevronRight,
  Tag as Tags,
  Compass,
  Lightning as Zap,
  Scales,
  ShieldCheck,
} from '@phosphor-icons/react/dist/ssr';
import { ThemeSelector } from '@/components/shared/ThemeSelector';
import { THEME_CATALOG } from '@/lib/themes/catalog';
import { QuickAddManager } from '@/components/features/settings/QuickAddManager';
import { UserAvatar } from '@/components/shared/UserAvatar';
import { resetAppTour } from '@/components/features/tour/AppTour';

export default function SettingsPage() {
  const { user, isLoading } = useAuthGuard();
  const router = useRouter();
  const addToast = useStore((s) => s.addToast);
  const [isThemesExpanded, setIsThemesExpanded] = useState(false);
  const [isQuickLogExpanded, setIsQuickLogExpanded] = useState(false);

  const handleSignOut = async () => {
    try {
      const isGuest =
        user?.uid === 'guest_demo_user' ||
        (typeof window !== 'undefined' && localStorage.getItem('spendwise_guest_mode') === 'true');
      if (!isGuest) {
        await signOut();
      }
      exitGuestDemo(useStore.getState());
      router.push('/login');
    } catch {
      addToast({ type: 'error', message: 'Sign out failed.' });
    }
  };

  if (isLoading) return null;

  return (
    <div className="text-theme-primary flex flex-col w-full pb-4 md:pb-12">
      <div className="md:px-8 py-1 md:py-4 max-w-5xl mx-auto w-full flex-1 space-y-3.5 md:space-y-6">
        {/* Profile Identity Card */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 md:gap-4 p-3.5 md:p-5 rounded-2xl bg-theme-surface border border-theme-border/60 shadow-sm">
          <div className="flex items-center gap-4 min-w-0">
            <UserAvatar
              user={user}
              size={56}
              fallbackMode="initial"
              className="w-14 h-14 rounded-2xl border border-theme-accent/30 shadow-sm"
              fallbackClassName="w-14 h-14 rounded-2xl bg-theme-accent/15 border border-theme-accent/30 text-theme-accent text-xl font-bold shadow-sm"
            />
            <div className="min-w-0">
              <span className="text-xs font-medium text-theme-accent block mb-0.5">
                Account Profile
              </span>
              <h1 className="text-xl sm:text-2xl font-sans font-semibold tracking-tight text-theme-primary truncate">
                {user?.displayName || 'SpendDeck User'}
              </h1>
              <p className="text-theme-secondary text-xs sm:text-sm truncate font-sans">
                {user?.email}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => router.push('/settings/export')}
            className="inline-flex items-center justify-center gap-2 text-xs font-bold px-4 py-2.5 rounded-xl bg-theme-base hover:bg-theme-elevated border border-theme-border/60 text-theme-primary transition-all active:scale-95 cursor-pointer shrink-0 self-start sm:self-center"
          >
            <Download className="w-4 h-4 text-theme-accent" />
            <span>Export CSV / PDF</span>
          </button>
        </div>

        {/* Dedicated Theme Studio (Collapsed by Default) */}
        <section className="rounded-2xl bg-theme-surface border border-theme-border/60 p-3.5 md:p-5 shadow-sm">
          <button
            type="button"
            aria-expanded={isThemesExpanded}
            onClick={() => setIsThemesExpanded((prev) => !prev)}
            className="w-full flex items-center justify-between gap-3 text-left cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent rounded-2xl"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-theme-accent/15 text-theme-accent flex items-center justify-center">
                <Palette className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display font-bold text-base sm:text-lg text-theme-primary">
                  Theme Studio
                </h2>
                <p className="text-xs text-theme-secondary">
                  {THEME_CATALOG.length} distinct personal styles with calibrated contrast, typography &amp; mood
                </p>
              </div>
            </div>
            <ChevronRight
              className={`w-5 h-5 text-theme-secondary transition-transform duration-200 ${
                isThemesExpanded ? 'rotate-90' : ''
              }`}
            />
          </button>

          {isThemesExpanded && (
            <div className="mt-5 pt-4 border-t border-theme-border/40 animate-in fade-in duration-150">
              <ThemeSelector />
            </div>
          )}
        </section>

        {/* Quick Log Presets Configuration (Collapsed by Default) */}
        <section className="rounded-2xl bg-theme-surface border border-theme-border/60 p-3.5 md:p-5 shadow-sm">
          <button
            type="button"
            aria-expanded={isQuickLogExpanded}
            onClick={() => setIsQuickLogExpanded((prev) => !prev)}
            className="w-full flex items-center justify-between gap-3 text-left cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent rounded-2xl"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-theme-accent/15 text-theme-accent flex items-center justify-center">
                <Zap className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display font-bold text-base sm:text-lg text-theme-primary">
                  Quick Log Presets
                </h2>
                <p className="text-xs text-theme-secondary">
                  Add, edit, or remove 1-tap expense options shown on your Dashboard
                </p>
              </div>
            </div>
            <ChevronRight
              className={`w-5 h-5 text-theme-secondary transition-transform duration-200 ${
                isQuickLogExpanded ? 'rotate-90' : ''
              }`}
            />
          </button>

          {isQuickLogExpanded && (
            <div className="mt-5 pt-4 border-t border-theme-border/40 animate-in fade-in duration-150">
              <QuickAddManager />
            </div>
          )}
        </section>

        {/* Budget, Categories & Account Controls */}
        <section className="space-y-2">
          <h2 className="text-xs font-bold text-theme-tertiary uppercase tracking-wider px-1">
            Preferences &amp; Controls
          </h2>
          <div className="space-y-1.5 rounded-2xl bg-theme-surface border border-theme-border/60 p-2 shadow-sm">
            <button
              type="button"
              onClick={() => router.push('/settings/categories')}
              className="w-full flex items-center justify-between p-3.5 hover:bg-theme-surface-hover rounded-2xl transition-all cursor-pointer group"
            >
              <div className="flex items-center gap-3.5 text-theme-primary">
                <FolderKanban className="w-4 h-4 text-theme-secondary group-hover:text-theme-accent transition-colors" />
                <div className="text-left">
                  <span className="font-semibold text-sm block">Manage Categories</span>
                  <span className="text-xs text-theme-secondary">
                    Customize icons, colors, and income categories
                  </span>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-theme-secondary opacity-70" />
            </button>

            <button
              type="button"
              onClick={() => router.push('/expenses?edit=limits')}
              className="w-full flex items-center justify-between p-3.5 hover:bg-theme-surface-hover rounded-2xl transition-all cursor-pointer group"
            >
              <div className="flex items-center gap-3.5 text-theme-primary">
                <SlidersHorizontal className="w-4 h-4 text-theme-secondary group-hover:text-theme-accent transition-colors" />
                <div className="text-left">
                  <span className="font-semibold text-sm block">Budget & Category Limits</span>
                  <span className="text-xs text-theme-secondary">
                    Tune monthly allowance and per-category caps
                  </span>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-theme-secondary opacity-70" />
            </button>

            <button
              type="button"
              onClick={() => router.push('/settings/import')}
              className="w-full flex items-center justify-between p-3.5 hover:bg-theme-surface-hover rounded-2xl transition-all cursor-pointer group"
            >
              <div className="flex items-center gap-3.5 text-theme-primary">
                <Upload className="w-4 h-4 text-theme-secondary group-hover:text-theme-accent transition-colors" />
                <div className="text-left">
                  <span className="font-semibold text-sm block">Import Data (CSV / Excel)</span>
                  <span className="text-xs text-theme-secondary">
                    Bring expenses from bank statements or other apps (.csv, .xlsx, .xls)
                  </span>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-theme-secondary opacity-70" />
            </button>

            <button
              type="button"
              data-testid="replay-app-tour-btn"
              onClick={() => {
                resetAppTour(user?.uid);
                router.push('/dashboard');
              }}
              className="w-full flex items-center justify-between p-3.5 hover:bg-theme-surface-hover rounded-2xl transition-all cursor-pointer group"
            >
              <div className="flex items-center gap-3.5 text-theme-primary">
                <Compass className="w-4 h-4 text-theme-secondary group-hover:text-theme-accent transition-colors" />
                <div className="text-left">
                  <span className="font-semibold text-sm block">Replay Interactive Tour</span>
                  <span className="text-xs text-theme-secondary">
                    Launch the spotlight walkthrough across your Dashboard controls
                  </span>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-theme-secondary opacity-70" />
            </button>

            <button
              type="button"
              onClick={() => router.push('/tags')}
              className="w-full flex items-center justify-between p-3.5 hover:bg-theme-surface-hover rounded-2xl transition-all cursor-pointer group"
            >
              <div className="flex items-center gap-3.5 text-theme-primary">
                <Tags className="w-4 h-4 text-theme-secondary group-hover:text-theme-accent transition-colors" />
                <div className="text-left">
                  <span className="font-semibold text-sm block">Hashtag &amp; Event Labels</span>
                  <span className="text-xs text-theme-secondary">
                    Review auto-grouped #hashtags from transaction notes
                  </span>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-theme-secondary opacity-70" />
            </button>

            <button
              type="button"
              onClick={() => router.push('/terms')}
              className="w-full flex items-center justify-between p-3.5 hover:bg-theme-surface-hover rounded-2xl transition-all cursor-pointer group"
            >
              <div className="flex items-center gap-3.5 text-theme-primary">
                <Scales className="w-4 h-4 text-theme-secondary group-hover:text-theme-accent transition-colors" />
                <div className="text-left">
                  <span className="font-semibold text-sm block">Terms of Service</span>
                  <span className="text-xs text-theme-secondary">
                    Software license, non-fiduciary disclaimer &amp; user terms
                  </span>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-theme-secondary opacity-70" />
            </button>

            <button
              type="button"
              onClick={() => router.push('/privacy')}
              className="w-full flex items-center justify-between p-3.5 hover:bg-theme-surface-hover rounded-2xl transition-all cursor-pointer group"
            >
              <div className="flex items-center gap-3.5 text-theme-primary">
                <ShieldCheck className="w-4 h-4 text-theme-secondary group-hover:text-theme-accent transition-colors" />
                <div className="text-left">
                  <span className="font-semibold text-sm block">Privacy Policy</span>
                  <span className="text-xs text-theme-secondary">
                    Local-first storage, Firebase sync &amp; your data rights
                  </span>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-theme-secondary opacity-70" />
            </button>

            <div className="h-px bg-theme-border/40 my-1 mx-2" />

            <button
              type="button"
              onClick={handleSignOut}
              className="w-full flex items-center justify-between p-3.5 hover:bg-rose-500/10 rounded-2xl transition-all cursor-pointer group text-rose-500"
            >
              <div className="flex items-center gap-3.5">
                <LogOut className="w-4 h-4" />
                <span className="font-semibold text-sm">Sign Out</span>
              </div>
              <ChevronRight className="w-4 h-4 opacity-50" />
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
