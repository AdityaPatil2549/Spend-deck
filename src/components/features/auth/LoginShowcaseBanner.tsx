'use client';

import React from 'react';
import {
  CheckCircle,
  Coffee,
  Lightning,
  Lock,
  ShieldCheck,
  Sparkle,
  Train,
  WifiSlash,
} from '@phosphor-icons/react/dist/ssr';

interface LoginShowcaseBannerProps {
  isDark: boolean;
}

const PREVIEW_CATEGORIES = [
  { label: 'Food & Dining', pct: 38, amount: '₹3,420', barColor: '#ea580c' },
  { label: 'Commute & Travel', pct: 24, amount: '₹2,160', barColor: '#0d9488' },
  { label: 'Hostel & Bills', pct: 38, amount: '₹3,420', barColor: '#6366f1' },
];

/**
 * Option A Layered Editorial App Poster for the desktop login hero column.
 * Intentionally static and calm: showcases SpendDeck's runway, quick-log, and
 * separated budget vs. savings architecture without interactive form distractions.
 */
export function LoginShowcaseBanner({ isDark }: LoginShowcaseBannerProps) {
  return (
    <div
      data-testid="login-showcase-banner"
      aria-label="SpendDeck product overview banner"
      className="hidden lg:flex lg:col-span-7 flex-col justify-between gap-7 select-none"
    >
      {/* Editorial Headline */}
      <div className="space-y-3.5 max-w-xl">
        <div
          className={`inline-flex items-center gap-2 px-3 py-1 rounded-full border text-xs font-semibold tracking-wide ${
            isDark
              ? 'bg-[#ea580c]/15 border-[#ea580c]/30 text-[#fb923c]'
              : 'bg-[#ea580c]/10 border-[#ea580c]/25 text-[#c2410c]'
          }`}
        >
          <Sparkle weight="fill" className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Calm Daily Expense &amp; Runway Companion</span>
        </div>

        <h1
          className={`font-display text-4xl xl:text-[2.85rem] font-extrabold leading-[1.08] tracking-tight ${
            isDark ? 'text-stone-50' : 'text-stone-900'
          }`}
        >
          Track every rupee.{' '}
          <span className={isDark ? 'text-[#fb923c]' : 'text-[#ea580c]'}>
            Protect your monthly runway.
          </span>
        </h1>

        <p
          className={`text-sm xl:text-base leading-relaxed max-w-lg ${
            isDark ? 'text-stone-400' : 'text-stone-600'
          }`}
        >
          One calm workspace for daily UPI &amp; Cash logging, instant 1-tap presets, category
          caps, and protected savings reserves — built offline-first for clarity without bank-login
          risk.
        </p>
      </div>

      {/* Layered Editorial Bento Preview Poster */}
      <div
        className={`relative rounded-[26px] border p-5 xl:p-6 overflow-hidden shadow-xl pointer-events-none ${
          isDark
            ? 'bg-zinc-950/90 border-white/10 shadow-black/50'
            : 'bg-[#fffcf7] border-stone-200/90 shadow-stone-900/5'
        }`}
      >
        <div className="grid grid-cols-12 gap-4 items-stretch">
          {/* Primary Runway Poster Card */}
          <div
            className={`col-span-7 rounded-2xl border p-4 flex flex-col justify-between gap-4 ${
              isDark
                ? 'bg-zinc-900/90 border-white/10'
                : 'bg-[#faf7f2] border-stone-200/80'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className={`text-[11px] font-semibold uppercase tracking-wider ${
                  isDark ? 'text-stone-400' : 'text-stone-500'
                }`}
              >
                Monthly Budget Runway
              </span>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                  isDark
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25'
                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                }`}
              >
                <CheckCircle weight="fill" className="w-3 h-3" aria-hidden="true" />
                On Pace
              </span>
            </div>

            <div>
              <p
                className={`text-3xl font-mono font-bold tabular-nums tracking-tight ${
                  isDark ? 'text-stone-50' : 'text-stone-900'
                }`}
              >
                ₹485{' '}
                <span
                  className={`text-xs font-sans font-medium ${
                    isDark ? 'text-stone-400' : 'text-stone-500'
                  }`}
                >
                  / safe today
                </span>
              </p>
              <p
                className={`text-xs mt-1 font-mono tabular-nums ${
                  isDark ? 'text-stone-400' : 'text-stone-600'
                }`}
              >
                ₹9,000 spent of ₹15,000 cap · 12 days left
              </p>
            </div>

            <div className="space-y-1.5">
              <div
                className={`h-2 w-full rounded-full overflow-hidden ${
                  isDark ? 'bg-zinc-800' : 'bg-stone-200'
                }`}
              >
                <div
                  className="h-full rounded-full"
                  style={{
                    width: '60%',
                    background: 'linear-gradient(90deg, #ea580c 0%, #fb923c 100%)',
                  }}
                />
              </div>
              <div
                className={`flex justify-between text-[11px] font-medium ${
                  isDark ? 'text-stone-400' : 'text-stone-500'
                }`}
              >
                <span>Savings Reserves</span>
                <span className={isDark ? 'text-emerald-400 font-semibold' : 'text-emerald-700 font-semibold'}>
                  Protected &amp; Separate
                </span>
              </div>
            </div>
          </div>

          {/* Right Column: Category Split + Quick Log */}
          <div className="col-span-5 flex flex-col gap-3">
            <div
              className={`rounded-2xl border p-3.5 space-y-2.5 flex-1 ${
                isDark
                  ? 'bg-zinc-900/90 border-white/10'
                  : 'bg-[#faf7f2] border-stone-200/80'
              }`}
            >
              <span
                className={`text-[11px] font-semibold uppercase tracking-wider block ${
                  isDark ? 'text-stone-400' : 'text-stone-500'
                }`}
              >
                Top Categories
              </span>
              <div className="space-y-2">
                {PREVIEW_CATEGORIES.map((cat) => (
                  <div key={cat.label} className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className={isDark ? 'text-stone-200 font-medium' : 'text-stone-700 font-medium'}>
                        {cat.label}
                      </span>
                      <span className={`font-mono tabular-nums ${isDark ? 'text-stone-400' : 'text-stone-500'}`}>
                        {cat.amount}
                      </span>
                    </div>
                    <div className={`h-1.5 rounded-full overflow-hidden ${isDark ? 'bg-zinc-800' : 'bg-stone-200'}`}>
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${cat.pct}%`, backgroundColor: cat.barColor }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div
              className={`rounded-2xl border p-3 flex items-center justify-between gap-2 ${
                isDark
                  ? 'bg-zinc-900/90 border-white/10'
                  : 'bg-[#faf7f2] border-stone-200/80'
              }`}
            >
              <span
                className={`inline-flex items-center gap-1.5 text-[11px] font-semibold ${
                  isDark ? 'text-stone-300' : 'text-stone-700'
                }`}
              >
                <Coffee className="w-3.5 h-3.5 text-[#ea580c]" aria-hidden="true" />
                Chai · ₹15
              </span>
              <span
                className={`inline-flex items-center gap-1.5 text-[11px] font-semibold ${
                  isDark ? 'text-stone-300' : 'text-stone-700'
                }`}
              >
                <Train className="w-3.5 h-3.5 text-teal-500" aria-hidden="true" />
                Metro · ₹30
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Trust Strip */}
      <div className="grid grid-cols-3 gap-3 max-w-xl">
        {[
          { icon: WifiSlash, label: 'Offline IndexedDB' },
          { icon: Lightning, label: '1-Tap Quick Log' },
          { icon: Lock, label: 'No Bank Passwords' },
        ].map(({ icon: Icon, label }) => (
          <div
            key={label}
            className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border text-xs font-medium ${
              isDark
                ? 'bg-zinc-900/70 border-white/10 text-stone-300'
                : 'bg-[#fffcf7] border-stone-200 text-stone-700 shadow-sm'
            }`}
          >
            <Icon className="w-4 h-4 text-[#ea580c] shrink-0" aria-hidden="true" />
            <span className="truncate">{label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export { ShieldCheck };

