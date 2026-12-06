'use client';

import {
  MoonStars,
  Sun,
  Waves,
  TreeEvergreen,
  Lightning,
  Snowflake,
  Star,
  SunHorizon,
  Hexagon,
  Leaf,
  FlowerLotus,
  Fire,
  Compass,
  Diamond,
  Scroll,
  Crown,
  TerminalWindow,
  Anchor,
  Flask,
  Cpu,
  Check,
} from '@phosphor-icons/react/dist/ssr';
import type { Icon as PhosphorIcon } from '@phosphor-icons/react';
import { useTheme } from 'next-themes';
import { useEffect, useState } from 'react';
import { useHaptic } from '@/hooks/useHaptic';
import {
  DARK_THEME_IDS,
  LIGHT_THEME_IDS,
  THEME_CATALOG,
  type ThemeDefinition,
  getThemeDefinition,
} from '@/lib/themes/catalog';

const ICONS: Record<ThemeDefinition['iconKey'], PhosphorIcon> = {
  star: Star,
  moon: MoonStars,
  scroll: Scroll,
  crown: Crown,
  terminal: TerminalWindow,
  zap: Lightning,
  anchor: Anchor,
  flask: Flask,
  sun: Sun,
  leaf: Leaf,
  flower: FlowerLotus,
  flame: Fire,
  compass: Compass,
  waves: Waves,
  tree: TreeEvergreen,
  cpu: Cpu,
  snowflake: Snowflake,
  gem: Diamond,
  sunset: SunHorizon,
  hexagon: Hexagon,
};

export const ThemeSelector = () => {
  const { theme, setTheme, resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const [modeFilter, setModeFilter] = useState<'all' | 'light' | 'dark'>('all');
  const [previewThemeId, setPreviewThemeId] = useState<string | null>(null);
  const haptic = useHaptic();

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return (
      <div className="w-full bg-theme-surface rounded-2xl border border-theme-border/50 p-5 min-h-[200px] animate-pulse">
        <h4 className="font-semibold text-theme-primary mb-4 text-sm tracking-wide">
          Theme Studio
        </h4>
      </div>
    );
  }

  const currentThemeId = theme === 'system' ? resolvedTheme : theme;
  const activeDef = getThemeDefinition(currentThemeId);
  const spotlightDef = previewThemeId ? getThemeDefinition(previewThemeId) : activeDef;
  const isPreviewing = Boolean(previewThemeId && previewThemeId !== activeDef.id);
  const filteredThemes = THEME_CATALOG.filter((t) => {
    if (modeFilter === 'light') return !t.isDark;
    if (modeFilter === 'dark') return t.isDark;
    return true;
  });

  return (
    <div className="space-y-4">
      {/* Header + Filter Pills */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 px-1">
        <div>
          <h4 className="font-bold text-theme-primary text-sm tracking-wide">
            Visual Identity ({THEME_CATALOG.length} Signatures)
          </h4>
          <p className="text-xs text-theme-secondary">
            Each theme has its own color ratio, font pairing, history &amp; spending psychology
          </p>
        </div>

        <div className="inline-flex items-center p-1 rounded-xl bg-theme-elevated/70 border border-theme-border/60 self-start">
          {(
            [
              { id: 'all', label: `All (${THEME_CATALOG.length})` },
              { id: 'light', label: `Day (${LIGHT_THEME_IDS.size})` },
              { id: 'dark', label: `Night (${DARK_THEME_IDS.size})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setModeFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                modeFilter === tab.id
                  ? 'bg-theme-surface text-theme-primary shadow-sm'
                  : 'text-theme-secondary hover:text-theme-primary'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Active / Hovered Theme Manifesto Spotlight */}
      <div className="rounded-2xl bg-theme-surface border border-theme-accent/40 p-3 md:p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 md:gap-4 transition-colors duration-150">
        <div className="space-y-1 md:space-y-1.5 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className={`text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded-md ${
                isPreviewing
                  ? 'bg-theme-elevated text-theme-primary border border-theme-border'
                  : 'bg-theme-accent text-theme-on-accent'
              }`}
            >
              {isPreviewing ? 'Preview' : 'Active'}
            </span>
            <span className="font-display font-bold text-sm md:text-base text-theme-primary">
              {spotlightDef.name}
            </span>
            <span className="text-[11px] md:text-xs font-mono text-theme-secondary">
              {spotlightDef.displayFont} × {spotlightDef.bodyFont}
            </span>
          </div>
          <p className="hidden md:block text-xs text-theme-secondary leading-relaxed">
            <strong className="text-theme-primary">Ideology:</strong> {spotlightDef.ideology}
          </p>
          <p className="hidden md:block text-xs text-theme-secondary leading-relaxed">
            <strong className="text-theme-primary">Psychology:</strong> {spotlightDef.psychology}
          </p>
        </div>

        {/* 60 / 30 / 10 Swatch Bar */}
        <div className="flex items-center gap-1.5 shrink-0 self-start sm:self-center bg-theme-base px-2 py-1.5 md:px-2.5 md:py-2 rounded-xl border border-theme-border/60">
          <span
            className="w-5 h-5 rounded-md border border-theme-border/60"
            style={{ backgroundColor: spotlightDef.swatches.base }}
            title="60% Canvas"
          />
          <span
            className="w-5 h-5 rounded-md border border-theme-border/60"
            style={{ backgroundColor: spotlightDef.swatches.surface }}
            title="Surface"
          />
          <span
            className="w-5 h-5 rounded-md border border-theme-border/60"
            style={{ backgroundColor: spotlightDef.swatches.primary }}
            title="30% Ink"
          />
          <span
            className="w-5 h-5 rounded-md border border-theme-border/60"
            style={{ backgroundColor: spotlightDef.swatches.accent }}
            title="10% Accent"
          />
        </div>
      </div>

      {/* Mobile Compact 2-Column Theme Grid (< 768px only) */}
      <div className="grid grid-cols-2 gap-2 md:hidden">
        {filteredThemes.map((t) => {
          const Icon = ICONS[t.iconKey];
          const isActive = activeDef.id === t.id;
          return (
            <button
              key={t.id}
              type="button"
              data-theme-card-mobile={t.id}
              onClick={() => {
                haptic.light();
                setTheme(t.id);
              }}
              aria-pressed={isActive}
              style={{
                fontFamily: 'var(--theme-font-sans), system-ui, sans-serif',
                borderRadius: 'var(--theme-radius-card)',
                backgroundImage:
                  'radial-gradient(circle at 90% 18%, rgb(var(--theme-accent) / 0.16) 0%, transparent 60%)',
              }}
              className={`${t.id} flex flex-col justify-between gap-2 p-2.5 border text-left transition-all cursor-pointer active:scale-[0.98] bg-theme-base text-theme-primary min-h-[72px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent ${
                isActive
                  ? 'border-theme-accent shadow-sm ring-2 ring-theme-accent/50'
                  : 'border-theme-border'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5 w-full">
                <div className="w-7 h-7 rounded-lg bg-theme-accent/15 text-theme-accent border border-theme-accent/25 flex items-center justify-center shrink-0">
                  <Icon weight="duotone" className="w-3.5 h-3.5" />
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <span className="w-2 h-2 rounded-full border border-theme-border" style={{ backgroundColor: t.swatches.base }} />
                  <span className="w-2 h-2 rounded-full border border-theme-border" style={{ backgroundColor: t.swatches.primary }} />
                  <span className="w-2 h-2 rounded-full border border-theme-border" style={{ backgroundColor: t.swatches.accent }} />
                </div>
              </div>
              <div className="flex items-center justify-between gap-1 min-w-0">
                <span className="text-xs font-semibold text-theme-primary truncate">
                  {t.name}
                </span>
                {isActive && <Check className="w-3.5 h-3.5 text-theme-accent shrink-0" />}
              </div>
            </button>
          );
        })}
      </div>

      {/* Desktop 20-Theme Self-Themed Specimen Collage Grid (>= 768px, unchanged) */}
      <div
        className="hidden md:grid sm:grid-cols-2 lg:grid-cols-3 gap-3"
        onMouseLeave={() => setPreviewThemeId(null)}
      >
        {filteredThemes.map((t) => {
          const Icon = ICONS[t.iconKey];
          const isActive = activeDef.id === t.id;
          return (
            <button
              key={t.id}
              type="button"
              data-theme-card={t.id}
              onMouseEnter={() => setPreviewThemeId(t.id)}
              onFocus={() => setPreviewThemeId(t.id)}
              onBlur={() => setPreviewThemeId((prev) => (prev === t.id ? null : prev))}
              onClick={() => {
                haptic.light();
                setTheme(t.id);
              }}
              aria-pressed={isActive}
              style={{
                fontFamily: 'var(--theme-font-sans), system-ui, sans-serif',
                borderRadius: 'var(--theme-radius-card)',
                backgroundImage:
                  'radial-gradient(circle at 90% 14%, rgb(var(--theme-accent) / 0.14) 0%, transparent 55%)',
              }}
              className={`${t.id} group flex items-start gap-3 p-3.5 border text-left transition-all cursor-pointer active:scale-[0.985] bg-theme-base text-theme-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent focus-visible:ring-offset-2 ${
                isActive
                  ? 'border-theme-accent shadow-md ring-2 ring-theme-accent/50'
                  : 'border-theme-border hover:border-theme-accent/60 hover:shadow-md'
              }`}
            >
              <div className="p-2.5 rounded-xl bg-theme-accent/15 text-theme-accent border border-theme-accent/25 flex-shrink-0 mt-0.5">
                <Icon weight="duotone" className="w-4 h-4" />
              </div>

              <div className="flex-1 min-w-0 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="text-sm text-theme-primary truncate"
                      style={{
                        fontFamily: 'var(--theme-font-display), system-ui, sans-serif',
                        fontWeight: 'var(--theme-weight-display)',
                        letterSpacing: 'var(--theme-tracking-display)',
                        textTransform: 'var(--theme-casing-display)' as React.CSSProperties['textTransform'],
                        fontStyle: 'var(--theme-style-display)',
                      }}
                    >
                      {t.name}
                    </span>
                    {isActive && (
                      <Check className="w-3.5 h-3.5 text-theme-accent shrink-0" />
                    )}
                  </div>

                  {/* Mini 60-30-10 Swatch Trio */}
                  <div className="flex items-center gap-1 shrink-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full border border-theme-border"
                      style={{ backgroundColor: t.swatches.base }}
                    />
                    <span
                      className="w-2.5 h-2.5 rounded-full border border-theme-border"
                      style={{ backgroundColor: t.swatches.primary }}
                    />
                    <span
                      className="w-2.5 h-2.5 rounded-full border border-theme-border"
                      style={{ backgroundColor: t.swatches.accent }}
                    />
                  </div>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[10px] font-mono font-bold uppercase px-1.5 py-0.5 rounded bg-theme-surface border border-theme-border text-theme-secondary">
                    {t.badge}
                  </span>
                  <span className="text-[10px] font-mono text-theme-secondary truncate">
                    {t.displayFont} + {t.bodyFont}
                  </span>
                </div>

                <p className="text-[11px] text-theme-secondary leading-snug line-clamp-2">
                  {t.psychology}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
