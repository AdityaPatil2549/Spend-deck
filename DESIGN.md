# SpendDeck Design System (`DESIGN.md`)

> *"Track every rupee in 3 seconds. Protect your monthly runway."*

This document defines the canonical visual identity, token architecture, typography, component grammar, and editorial report standards for **SpendDeck**. All values below mirror the live implementation across [`tailwind.config.ts`](tailwind.config.ts), [`src/app/globals.css`](src/app/globals.css), [`src/app/layout.tsx`](src/app/layout.tsx), [`src/lib/themes/catalog.ts`](src/lib/themes/catalog.ts), and [`src/lib/export/pdfReport.ts`](src/lib/export/pdfReport.ts).

---

## 1. Design Philosophy & Brand Pillars

1. **Tactile Print-Meets-Treasury Aesthetic:** Unlike sterile enterprise tables or neon-heavy crypto trackers, SpendDeck pairs sunlit limestone surfaces with crisp maritime typography and hairline borders so daily budgeting feels calm, legible, and deliberate.
2. **60 / 30 / 10 Visual Balance:** Every theme maintains a strict tonal hierarchy:
   - **60% Base Canvas (`--theme-base`):** Low-strain background behind cards and navigation rails.
   - **30% Surface & Typography (`--theme-surface`, `--theme-primary`):** Crisp elevated cards and high-contrast ink.
   - **10% Accent (`--theme-accent`):** Reserved strictly for primary actions (FAB, Submit, Active Nav, Selected Dates, Key Indicators).
3. **Budget Runway vs. Protected Reserves:** Daily spending accounts (`UPI` / `Cash`) are visually separated from protected **Savings Reserves** (`/accounts`) and **Goals** (`/goals`). Semantic color badges distinguish expenses, incomes (`--theme-positive`), warnings (`--theme-warning`), and overages (`--theme-danger`).
4. **3-Second Mobile-First Ergonomics:** Frequent actions sit within natural thumb reach (`BottomNav` centered `+` FAB, inline calculator expressions like `180+45`, 1-tap Quick Log presets, and `BottomSheet` pickers).

---

## 2. Primary Identity: **Riviera** (`riviera-maritime`, Default)

**Riviera** is SpendDeck's flagship default theme (`defaultTheme="riviera-maritime"` in [`src/app/layout.tsx`](src/app/layout.tsx)), inspired by 1960s Côte d'Azur regatta posters on sunlit limestone canvas.

| Token | RGB Value | Hex Equivalent | Usage |
| :--- | :--- | :--- | :--- |
| `--theme-base` | `250 246 238` | `#FAF6EE` | App viewport & page background canvas |
| `--theme-surface` | `255 255 255` | `#FFFFFF` | Cards, panels, modals, table surfaces |
| `--theme-surface-hover` | `243 236 223` | `#F3ECDF` | Interactive card/row hover state |
| `--theme-elevated` | `239 232 216` | `#EFE8D8` | Secondary chips, segmented rails, inputs |
| `--theme-border` | `214 204 184` | `#D6CCB8` | Hairline 1px borders and table rules |
| `--theme-primary` | `13 40 71` | `#0D2847` | Deep maritime navy headings & primary text |
| `--theme-secondary` | `51 78 111` | `#334E6F` | Supporting labels, metadata, captions |
| `--theme-tertiary` | `85 112 145` | `#557091` | Muted placeholders & subtle hints |
| `--theme-accent` | `201 58 34` | `#C93A22` | Regatta coral CTAs, active tabs, selected states |
| `--theme-accent-hover` | `173 46 25` | `#AD2E19` | Primary CTA hover press state |
| `--theme-accent-light` | `252 232 228` | `#FCE8E4` | Soft accent badge & pill backgrounds |
| `--theme-positive` | `15 118 110` | `#0F766E` | Income inflows, surplus, healthy metrics |
| `--theme-warning` | `180 83 9` | `#B45309` | Moderate burn pace & threshold warnings |
| `--theme-danger` | `190 18 60` | `#BE123C` | Budget overages, destructive actions, high outflow |

---

## 3. Semantic Token System & 18-Theme Studio

All Tailwind colors bind via CSS RGB channels with full opacity modifier support in [`tailwind.config.ts`](tailwind.config.ts):

```ts
bg-theme-base       // rgb(var(--theme-base) / <alpha-value>)
bg-theme-surface    // rgb(var(--theme-surface) / <alpha-value>)
bg-theme-elevated   // rgb(var(--theme-elevated) / <alpha-value>)
border-theme-border // rgb(var(--theme-border) / <alpha-value>)
text-theme-primary  // rgb(var(--theme-primary) / <alpha-value>)
text-theme-accent   // rgb(var(--theme-accent) / <alpha-value>)
bg-theme-accent     // rgb(var(--theme-accent) / <alpha-value>)
```

### Curated Theme Catalog (`src/lib/themes/catalog.ts` — 18 Themes)

- **Day Themes (5):**
  1. **Riviera** (`riviera-maritime`, *Default*) — `Fraunces` + `DM Sans` — `#FAF6EE` / `#0D2847` / `#C93A22`
  2. **Porcelain** (`light`) — `Outfit` + `Inter` — `#F8FAFC` / `#09090B` / `#4338CA`
  3. **Matcha** (`matcha`) — `Comfortaa` + `Nunito` — `#F0F5EC` / `#192A1E` / `#246A42`
  4. **Sakura** (`sakura`) — `Comfortaa` + `DM Sans` — Cherry blossom pastel + deep plum ink
  5. **Glacier** (`arctic`) — `Space Grotesk` + `Inter` — `#EFF6FC` / `#0F172A` / `#0369A1`

- **Night Themes (13):**
  1. **Midnight** (`dark` / `midnight`) — `Space Grotesk` + `DM Sans` — `#091124` / `#F1F5F9` / `#38BDF8`
  2. **Navy Rose** (`savile-rebel`) — `Cinzel` + `Manrope` — `#070E1E` / `#FFFFFF` / `#FF3B8D`
  3. **Sand Blue** (`dune-terminal`) — `JetBrains Mono` + `Work Sans` — `#181613` / `#F3EBDC` / `#4D94FF`
  4. **Volt Black** (`cyber-velocity`) — `Anton` + `Space Grotesk` — `#050505` / `#FFFFFF` / `#16E865`
  5. **Moss Gold** (`bio-alchemical`) — `Syne` + `Manrope` — `#061812` / `#E6F7EE` / `#C084FC`
  6. **Gold Dark** (`solaris`) — `Cinzel` + `Inter` — `#120C06` / `#FEF3C7` / `#F59E0B`
  7. **Aurora** (`aurora`) — `Outfit` + `Manrope` — `#08121B` / `#ECFEFF` / `#2DD4BF`
  8. **Deep Ocean** (`ocean`) — `Rubik` + `DM Sans` — `#04111F` / `#E0F2FE` / `#22D3EE`
  9. **Pine** (`forest`) — `Merriweather` + `Work Sans` — `#121D18` / `#EDF2E7` / `#B6E054`
  10. **Neon Plum** (`cyberpunk`) — `Orbitron` + `Space Grotesk` — `#0A0314` / `#F5E8FF` / `#FF3D9A`
  11. **Pitch Black** (`oled-pro`) — `JetBrains Mono` + `Inter` — `#000000` / `#FFFFFF` / `#00EA90`
  12. **Sunset** (`neon-sunset`) — `Bungee` + `Rubik` — `#180924` / `#FFEAE0` / `#FF6B4A`
  13. **Graphite** (`graphite`) — `Syne` + `Inter` — `#121212` / `#EAEAEA` / `#FFFFFF`

> **Legacy Compatibility:** [`GlobalProviders`](src/components/layout/GlobalProviders.tsx) includes `LegacyThemeMigrator`, which automatically upgrades previously stored `atelier-paper` or `earthy` preferences to `riviera-maritime`.

---

## 4. Typography & Numerical Hierarchy

Each theme binds display and body font families dynamically in CSS via Next.js Google Font variables (`--theme-font-display`, `--theme-font-sans`, loaded in [`src/app/layout.tsx`](src/app/layout.tsx)).

| Role | Utility / Font | Default (Riviera) | Rules |
| :--- | :--- | :--- | :--- |
| **Display / Hero** | `font-display` / `font-headline` | **Fraunces** (`600`, `-0.02em`) | Page titles, hero runway balance, section headings |
| **Body & Controls** | `font-sans` / `font-body` | **DM Sans** (`400`, `-0.005em`) | Forms, navigation, transaction notes, descriptions |
| **Financial Figures** | `font-mono tabular-nums` | **JetBrains Mono** / monospace | Every currency figure (`₹`), percentages, and dates uses `tabular-nums` to prevent column jitter |

### Currency Precision Rule
All INR monetary computations use integer **paise** arithmetic (`sumRupees` in `src/lib/money.ts`) before UI or PDF formatting (`₹` via `formatCurrency`, `INR` in jsPDF Helvetica exports).

---

## 5. Layout Architecture & Navigation Shell

[`AppShell`](src/components/layout/AppShell.tsx) provides a responsive dual-mode shell over an `100dvh` viewport (`max-w-6xl` main content well):

### Desktop (`md+` / `≥ 768px`)
- **Persistent Left Sidebar (`w-64`, [`Sidebar.tsx`](src/components/layout/Sidebar.tsx)):**
  - Brand masthead + SpendDeck logo (`BrandLogo`)
  - **Core:** `Home` (`/dashboard`), `Activity` (`/transactions`), `Budgets` (`/expenses`), `Savings` (`/accounts`), `Goals` (`/goals`), `Split Bills` (`/split`)
  - **Insights & Plan:** `Analytics` (`/analytics`), `Calendar` (`/calendar`), `Recurring` (`/scheduled`)
  - Primary `+ New Expense` CTA (`N` keyboard shortcut) + footer utilities (`Tools` `/more`, `Settings` `/settings`)

### Mobile (`< 768px`)
- **Fixed Floating Bottom Bar ([`BottomNav.tsx`](src/components/layout/BottomNav.tsx)):**
  - `Home`, `Activity`, centered raised Coral `+` FAB (`shadow-fab`), `Analytics`, `More`
  - Every tab target enforces `min-h-[44px]` touch ergonomics and triggers subtle haptic feedback (`useHaptic`).

---

## 6. Core UI Patterns & Interactive Components

1. **Modals & Drawers (`BottomSheet`):**
   - Renders as a swipe/drag-friendly bottom sheet on mobile viewports and a centered modal dialog on desktop. Used across Add/Edit Expense, `AnimatedDatePicker`, `AnimatedTimePicker`, and Calendar day drill-downs.
2. **Unified Date Picking ([`AnimatedDatePicker.tsx`](src/components/ui/AnimatedDatePicker.tsx)):**
   - Used consistently across the entire website (`ExpenseForm`, `/custom`, `/scheduled`, `/day`, `/transactions` filters, `/goals`, and `/settings/export`) with zero native `<input type="date">` browser fallbacks.
   - Features interactive **Month & Year switcher**, **Today** shortcut, optional **Clear**, `disableFuture` guard, and `compact` variant styling.
3. **Activity Feed & Pagination ([`transactions/page.tsx`](src/app/(app)/transactions/page.tsx)):**
   - Initially displays `max(30, last 2 calendar months)` entries per user, expanding cleanly via an explicit **View More** control (`+30` entries per step across unlimited history) and eager-loading multi-month ranges when `Custom Range` filters or CSV exports span older months.
4. **Budget Timeline & Older History ([`expenses/page.tsx`](src/app/(app)/expenses/page.tsx)):**
   - Features 6 quick recent-month tabs paired with a **Select Month** popover surfacing **Saved Older Months** pills and a **Year + 12-Month Grid** with saved-data dot indicators.
5. **Iconography & Loading States:**
   - Exclusively uses **`@phosphor-icons/react/dist/ssr`** icons (`CalendarDots`, `Wallet`, `Receipt`, `PiggyBank`, `Target`, etc.).
   - Asynchronous sections render structured domain skeletons (`BudgetHeroSkeleton`, `TransactionSkeletonGroup`, `AnalyticsSkeleton`, `GoalCardSkeleton`) instead of blank screens.

---

## 7. Accessibility & Motion Standards

- **Tap Targets:** Minimum `44px × 44px` (`min-h-[44px] min-w-[44px]`) on icon buttons, nav items, and calendar header controls.
- **Focus States:** All interactive buttons, inputs, and triggers include crisp `focus-visible:ring-2 focus-visible:ring-theme-accent` outlines.
- **ARIA Clarity:** Icon-only buttons carry descriptive `aria-label` attributes; expanded drawers/popovers manage `aria-expanded`, `aria-haspopup`, and `Escape` / outside-click dismissal cleanly.
- **Motion:** Powered by `motion/react` (`AnimatePresence`, spring physics `stiffness: 300, damping: 30`) for month slides, interactive `AnimatedNumber` counters, and tactile `active:scale-[0.98]` feedback.

---

## 8. Executive PDF Statement Design (`src/lib/export/pdfReport.ts`)

PDF exports mirror the **Riviera Editorial** system using pure vector `jsPDF` + `jspdf-autotable`:
- **Masthead:** Geometric Riviera vector crest + `SpendDeck` Navy wordmark, Terracotta uppercase subtitle, right-aligned statement period & account metadata, hairline divider.
- **4 KPI Cards:** Ivory tiles (`#FAF6EE`) with vertical semantic accent bars (`Total Income`, `Total Expenses`, `Net Savings / Overage`, `Health Index` with automatic deterministic `calculateFinancialHealth` fallback).
- **Financial Health Callout:** Visual horizontal progress bar (`0–100`), burn velocity multiplier, discretionary share, peak outflow day, and italicized advisory text.
- **Category Breakdown & Complete Ledger:** Maritime Navy table headers (`#0D2847`), inline terracotta share bars in Category Breakdown, and a **Complete Expense Ledger** listing *all* transactions in range (with Account `Mode`, `+INR` emerald income rows, repeating page headers, continuation running headers on Pages `2+`, and a bold `TOTAL` summary footer row).
