# SpendDeck `unslop` Audit & Remediation Report

This document records the complete AI-slop detection and elimination pass performed across the SpendDeck codebase (`Via antigravity`) following the [`heydamir/unslop`](https://github.com/heydamir/unslop.git) workflow alongside [`shadcn/ui`](https://github.com/shadcn-ui/ui.git), [`motion-primitives`](https://github.com/ibelick/motion-primitives.git), and [`impeccable`](https://github.com/pbakaus/impeccable.git) interface standards.

---

## 1. Executive Summary

- **Dead / Bloated Files Removed:** **33** unused component and motion-primitive files deleted cleanly via `git rm`.
- **Source Files Refined in Final Sweep:** **48** modified files across `src/app/`, `src/components/`, and `src/lib/` (plus prior Phase 1 `shadcn/ui` & contrast work in `30b4cce`, `dd8b55d`, and `ed8220a`).
- **Remaining Pattern Scan (`rg`):** **0** matches across `src/app`, `src/components`, and `src/lib` for `rounded-3xl`, `rounded-[2*]`, `Sparkles`, `confetti`, `blur-2xl`, `blur-3xl`, `shadow-2xl`, `bg-clip-text`, `Cashew`, `$10M`, sub-12px `text-[8-11px]`, `font-extrabold`, `font-black`, `glass-panel`, and off-theme `indigo-`/`violet-`/`purple-`/`cyan-` utilities.
- **Verification Gates:** Strict TypeScript (`0` errors), ESLint `--max-warnings=0` (`0` warnings), Vitest (`14/14` suites, `58/58` tests), `next build` (`32/32` routes), and Playwright + Axe WCAG AA (`10/10` tests passing).

---

## 2. Detailed AI-Slop Findings & Eliminations by Category

### A. Ambient Gradient Blobs, Heavy Blur & Synthetic Glassmorphism
- **Problem Detected:**
  - Global spinning `blur-[120px]` gradient blobs (`<DynamicBackground />`) mounted across app routes via `AppShell.tsx`.
  - Widespread `.glass` / `.glass-panel` CSS utilities, `bg-theme-surface/70`, and `backdrop-blur-md`/`xl`/`sm` layered onto static cards, navigation bars, toolbars, skeletons, and chart tooltips, reducing surface clarity and legibility.
- **Remediation:**
  - Removed `DynamicBackground` import and both `<DynamicBackground />` instances from `src/components/layout/AppShell.tsx`.
  - Removed `.glass` and `.glass-panel` definitions from `src/app/globals.css`.
  - Replaced all `.glass-panel` and blurred container classes across `dashboard/page.tsx`, `calendar/page.tsx`, `SplitLedgerPanel.tsx`, `QuickCalcPanel.tsx`, `ExpenseList.tsx`, `DonutChart.tsx`, `Skeleton.tsx`, `Dialog.tsx`, `TopAppBar.tsx`, `Sidebar.tsx`, `BottomNav.tsx`, `Toaster.tsx`, `Tooltip.tsx`, and `DropdownMenu.tsx` with solid semantic surfaces (`bg-theme-surface`, `bg-theme-elevated`, `bg-theme-base`) and crisp borders (`border-theme-border`).
  - Retained subtle backdrop dimming only on true modal/sheet scrims (`bg-black/60 backdrop-blur-sm`) in `BottomSheet.tsx`, `Dialog.tsx`, `AppDownloadSheet.tsx`, and `morphing-dialog.tsx`.

### B. Dead AI-Generated Motion Primitives & Unused Legacy Files (33 Deleted)
- **Problem Detected:** 26 unused template motion wrappers copied into `src/components/ui/motion/` and 7 orphaned legacy components sitting unimported in the tree.
- **Deleted Files (`src/components/ui/motion/` — 26 files):**
  - `DynamicBackground.tsx`, `accordion.tsx`, `border-trail.tsx`, `carousel.tsx`, `disclosure.tsx`, `dock.tsx`, `glow-effect.tsx`, `image-comparison.tsx`, `in-view.tsx`, `infinite-slider.tsx`, `magnetic.tsx`, `morphing-popover.tsx`, `progressive-blur.tsx`, `sliding-number.tsx`, `spinning-text.tsx`, `text-effect.tsx`, `text-loop.tsx`, `text-morph.tsx`, `text-roll.tsx`, `text-scramble.tsx`, `text-shimmer-wave.tsx`, `text-shimmer.tsx`, `tilt.tsx`, `toolbar-dynamic.tsx`, `toolbar-expandable.tsx`, `transition-panel.tsx`.
- **Deleted Legacy Components (7 files):**
  - `src/components/features/budget/BudgetHeroCard.tsx`
  - `src/components/features/budget/BudgetSetupCard.tsx`
  - `src/components/features/budget/CategoryBudgetsSheet.tsx`
  - `src/components/features/budget/SharedBudgetCard.tsx`
  - `src/components/features/expenses/DashboardExpenseGrid.tsx`
  - `src/components/layout/DashboardHeader.tsx`
  - `src/components/layout/ExpensesSidebar.tsx`
- **Active Component Cleanups:** Stripped unnecessary `TextEffect` usage in `src/app/(app)/settings/export/page.tsx`.

### C. UI Emoji & `Sparkles` Icon Slop -> Semantic Lucide Icons
- **Problem Detected:**
  - `Sparkles` icon and `'sparkles'` key used as generic AI decoration in `ThemeSelector.tsx` and `src/lib/themes/catalog.ts`.
  - Raw Unicode emojis (`🎯`, `🏠`, `✈️`, `🍽️`, `🤝`, `💸`, `📦`, etc.) used as primary UI icons in Goals, Split Ledger presets, and fallback transaction badges/charts.
- **Remediation:**
  - Extended `CATEGORY_ICON_MAP` in `src/components/shared/CategoryIcon.tsx` with `Handshake`, `Lightbulb`, `ShieldCheck`, and `Target`.
  - Replaced `'sparkles'` / `Sparkles` with `'star'` / `Star` in `src/components/shared/ThemeSelector.tsx` and `src/lib/themes/catalog.ts` (zero `Sparkles` imports remain in `src/`).
  - Replaced emoji `PRESET_ICONS` and default `'🎯'` in `src/app/(app)/goals/page.tsx` with structured Lucide icon keys (`Target`, `Laptop`, `Plane`, `ShoppingBag`, `Smartphone`, `Bike`, `BookOpen`, `Utensils`, `Gamepad2`, `ShieldCheck`) rendered via `<CategoryIcon />`.
  - Replaced `EMOJI_OPTIONS` and `'🤝'`/`'🏠'`/`'💸'` defaults in `src/components/features/splits/SplitLedgerPanel.tsx` and `src/lib/splits/firestore.ts` with `ICON_OPTIONS` (`Home`, `Plane`, `Utensils`, `Users`, `Car`, `GraduationCap`) and `'Handshake'`/`'Home'` rendered via `<CategoryIcon />`.
  - Removed `'📦'` emoji fallbacks in `src/components/features/expenses/ExpenseListItem.tsx` (updated `<Badge />` call to use Lucide `icon`) and `src/components/features/analytics/DonutChart.tsx`.

### D. Over-Rounded Containers & Heavy Elevation Shadows
- **Problem Detected:** Inconsistent bubble corners (`rounded-[28px]`, `rounded-[24px]`, `rounded-3xl`) and heavy `shadow-2xl` drops across cards, modals, error boundaries, and skeleton loaders.
- **Remediation:**
  - Standardized card, panel, dialog, sheet, error boundary, and skeleton radii to `rounded-2xl` across `DashboardSkeleton.tsx`, `AnalyticsSkeleton.tsx`, `Skeleton.tsx`, `SectionErrorBoundary.tsx`, `dashboard/page.tsx`, `calendar/page.tsx`, `SplitLedgerPanel.tsx`, `QuickCalcPanel.tsx`, `AddExpenseMorph.tsx`, `EditExpenseMorph.tsx`, `Dialog.tsx`, `BottomSheet.tsx`, `AnimatedTimePicker.tsx`, `AppDownloadSheet.tsx`, `SavingsGoalCards.tsx`, `BurnRateVelocityChart.tsx`, `ExportReportModal.tsx`, `WaterfallMoneyFlow.tsx`, `login/page.tsx`, `onboarding/page.tsx`, and settings/feature pages.
  - Normalized oversized `shadow-2xl` to `shadow-lg` / `shadow-xl`.

### E. Micro-Text (<12px), Weight Contrast & Decorative Specular Effects
- **Problem Detected:**
  - Sub-12px micro labels (`text-[9px]`, `text-[10px]`, `text-[11px]`) paired with `uppercase tracking-wider` / `tracking-widest` in KPI badges, pace needles, donut overlays, dashboard account pills, login split preview, and ledger tags.
  - Heavy `font-extrabold` / `font-black` display weights creating harsh visual noise alongside tabular numbers.
  - Glowing dot (`shadow-[0_0_8px...]`), gradient submit button, and 1px top specular line in `src/app/(auth)/login/page.tsx`.
- **Remediation:**
  - Upgraded all `text-[9px]` / `text-[10px]` / `text-[11px]` labels to readable `text-xs` in `BentoHeroBalance.tsx`, `FinancialHealthGauge.tsx`, `CategorySpendDonut.tsx`, `DonutChart.tsx`, `SplitLedgerPanel.tsx`, `dashboard/page.tsx`, `expenses/page.tsx`, `login/page.tsx`, `onboarding/page.tsx`, `Dialog.tsx`, `BottomSheet.tsx`, `AnimatedTimePicker.tsx`, and `AppDownloadSheet.tsx`.
  - Normalized `font-extrabold` / `font-black` to `font-semibold` / `font-bold` in `FinancialHealthGauge.tsx`, `QuickCalcPanel.tsx`, `DonutChart.tsx`, `expenses/page.tsx`, `login/page.tsx`, `onboarding/page.tsx`, and analytics components.
  - Cleaned `/login` Reset Password & Legal modals (removed glow dot, 1px specular line, and gradient CTA; enforced solid `bg-emerald-700 hover:bg-emerald-800 text-white` `#email-auth-btn` meeting `5.47:1` WCAG AA contrast).

### F. Hardcoded Off-Theme Colors & AI Buzzword Copy / Comments
- **Problem Detected:**
  - Hardcoded hex/Tailwind colors (`#06b6d4` in `BurnRateVelocityChart.tsx`, `emerald-500`/`rose-500` in `day/page.tsx`, `bg-rose-500`, `text-blue-500`).
  - AI/template marketing copy and internal template comments (`100% offline`, `100% on device...`, `Gamified discipline...`, `Live Math`, `Curated Editorial Style`, `Thumb-First Cashew Style`, `Odometer`).
- **Remediation:**
  - Bound stroke and semantic status styling to CSS theme tokens (`rgb(var(--theme-accent))`, `text-theme-accent`, `text-theme-positive`, `bg-theme-danger`).
  - Rewrote buzzword copy and cleaned template comments across `BentoHeroBalance.tsx`, `ExpenseForm.tsx`, `SavingsGoalCards.tsx`, `BurnRateVelocityChart.tsx`, `ExportReportModal.tsx`, `WaterfallMoneyFlow.tsx`, `AppDownloadSheet.tsx`, `login/page.tsx`, and `settings/*` pages.
  - Previously completed UX/navigation cleanups: renamed `Wallet` -> `Savings` (`ed8220a`), removed redundant `App Preferences & Haptics` -> `/settings` loop (`dd8b55d`), and upgraded core components to `shadcn/ui` + `motion-primitives` patterns (`30b4cce`).

---

## 3. Complete File Inventory (Current Sweep)

### Deleted Files (33)
- `src/components/ui/motion/DynamicBackground.tsx`
- `src/components/ui/motion/accordion.tsx`
- `src/components/ui/motion/border-trail.tsx`
- `src/components/ui/motion/carousel.tsx`
- `src/components/ui/motion/disclosure.tsx`
- `src/components/ui/motion/dock.tsx`
- `src/components/ui/motion/glow-effect.tsx`
- `src/components/ui/motion/image-comparison.tsx`
- `src/components/ui/motion/in-view.tsx`
- `src/components/ui/motion/infinite-slider.tsx`
- `src/components/ui/motion/magnetic.tsx`
- `src/components/ui/motion/morphing-popover.tsx`
- `src/components/ui/motion/progressive-blur.tsx`
- `src/components/ui/motion/sliding-number.tsx`
- `src/components/ui/motion/spinning-text.tsx`
- `src/components/ui/motion/text-effect.tsx`
- `src/components/ui/motion/text-loop.tsx`
- `src/components/ui/motion/text-morph.tsx`
- `src/components/ui/motion/text-roll.tsx`
- `src/components/ui/motion/text-scramble.tsx`
- `src/components/ui/motion/text-shimmer-wave.tsx`
- `src/components/ui/motion/text-shimmer.tsx`
- `src/components/ui/motion/tilt.tsx`
- `src/components/ui/motion/toolbar-dynamic.tsx`
- `src/components/ui/motion/toolbar-expandable.tsx`
- `src/components/ui/motion/transition-panel.tsx`
- `src/components/features/budget/BudgetHeroCard.tsx`
- `src/components/features/budget/BudgetSetupCard.tsx`
- `src/components/features/budget/CategoryBudgetsSheet.tsx`
- `src/components/features/budget/SharedBudgetCard.tsx`
- `src/components/features/expenses/DashboardExpenseGrid.tsx`
- `src/components/layout/DashboardHeader.tsx`
- `src/components/layout/ExpensesSidebar.tsx`

### Modified Files (48)
- `src/app/globals.css`
- `src/app/(auth)/login/page.tsx`
- `src/app/(auth)/onboarding/page.tsx`
- `src/app/(app)/calendar/page.tsx`
- `src/app/(app)/dashboard/page.tsx`
- `src/app/(app)/day/page.tsx`
- `src/app/(app)/expenses/page.tsx`
- `src/app/(app)/goals/page.tsx`
- `src/app/(app)/scheduled/page.tsx`
- `src/app/(app)/tags/page.tsx`
- `src/app/(app)/settings/page.tsx`
- `src/app/(app)/settings/categories/page.tsx`
- `src/app/(app)/settings/export/page.tsx`
- `src/app/(app)/settings/import/page.tsx`
- `src/components/features/analytics/AnalyticsSkeleton.tsx`
- `src/components/features/analytics/BurnRateVelocityChart.tsx`
- `src/components/features/analytics/CategorySpendDonut.tsx`
- `src/components/features/analytics/DonutChart.tsx`
- `src/components/features/analytics/ExportReportModal.tsx`
- `src/components/features/analytics/FinancialHealthGauge.tsx`
- `src/components/features/analytics/SavingsGoalCards.tsx`
- `src/components/features/analytics/WaterfallMoneyFlow.tsx`
- `src/components/features/dashboard/BentoHeroBalance.tsx`
- `src/components/features/dashboard/DashboardSkeleton.tsx`
- `src/components/features/expenses/AddExpenseMorph.tsx`
- `src/components/features/expenses/EditExpenseMorph.tsx`
- `src/components/features/expenses/ExpenseForm.tsx`
- `src/components/features/expenses/ExpenseList.tsx`
- `src/components/features/expenses/ExpenseListItem.tsx`
- `src/components/features/splits/QuickCalcPanel.tsx`
- `src/components/features/splits/SplitLedgerPanel.tsx`
- `src/components/layout/AppShell.tsx`
- `src/components/layout/BottomNav.tsx`
- `src/components/layout/Sidebar.tsx`
- `src/components/layout/TopAppBar.tsx`
- `src/components/shared/AppDownloadSheet.tsx`
- `src/components/shared/CategoryIcon.tsx`
- `src/components/shared/SectionErrorBoundary.tsx`
- `src/components/shared/ThemeSelector.tsx`
- `src/components/ui/AnimatedTimePicker.tsx`
- `src/components/ui/BottomSheet.tsx`
- `src/components/ui/Dialog.tsx`
- `src/components/ui/DropdownMenu.tsx`
- `src/components/ui/Skeleton.tsx`
- `src/components/ui/Toaster.tsx`
- `src/components/ui/Tooltip.tsx`
- `src/lib/splits/firestore.ts`
- `src/lib/themes/catalog.ts`

---

## 4. Verification Summary

All automated checks were executed sequentially after final code edits:

| Gate | Command / Scope | Observed Result |
| --- | --- | --- |
| Slop Pattern Audit | `rg -n` across `src/app src/components src/lib` | Exit `1` (**0** matches found) |
| TypeScript | `tsc --noEmit --incremental false` | Exit `0` (**0** errors) |
| Linter | `eslint src --max-warnings=0` | Exit `0` (**0** warnings, **0** errors) |
| Unit Tests | `vitest run --no-cache --pool=forks --poolOptions.forks.singleFork` | Exit `0` (**14** files, **58/58** tests passed) |
| Production Build | `next build` (`Next.js 14.2.35`) | Exit `0` (**32/32** static routes compiled) |
| E2E & Accessibility | `playwright test --reporter=list` (Chromium + `@axe-core/playwright` on `http://localhost:3002`) | Exit `0` (**10/10** specs passed in `48.0s`) |
