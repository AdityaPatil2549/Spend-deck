<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="public/brand/spenddeck-dark-full.png" />
  <source media="(prefers-color-scheme: light)" srcset="public/brand/spenddeck-light-full.png" />
  <img alt="SpendDeck" src="public/brand/spenddeck-light-full.png" width="320" />
</picture>

<h3>Track every rupee in 3 seconds. Protect your monthly runway.</h3>

<p>
  <strong>SpendDeck</strong> is a fast, offline-first personal finance, daily pace budgeting, UPI &amp; cash savings reserve, and roommate split-ledger web app &amp; PWA — built to show what you can safely spend <em>today</em> without bank-login risk or spreadsheet friction.
</p>

<p>
  <a href="https://spend-deck.vercel.app" target="_blank">
    <img src="https://img.shields.io/badge/Launch_SpendDeck-EA580C?style=for-the-badge&logo=vercel&logoColor=white" alt="Launch SpendDeck" />
  </a>
  <a href="https://spend-deck.vercel.app/login" target="_blank">
    <img src="https://img.shields.io/badge/Try_Guest_Demo-0D2847?style=for-the-badge" alt="Try Guest Demo" />
  </a>
</p>

<p>
  <strong>Live App:</strong> <a href="https://spend-deck.vercel.app">spend-deck.vercel.app</a> ·
  <a href="https://spend-deck.vercel.app/privacy">Privacy Policy</a> ·
  <a href="https://spend-deck.vercel.app/terms">Terms of Service</a>
</p>

</div>

---

## <img src="docs/assets/icons/sparkles.svg" width="22" height="22" align="absmiddle" alt="" /> Why SpendDeck

- **3-Second Logging:** Enter amounts or inline math (like `180+45` or `450/3`), get instant note-based category predictions, attach `#tags`, or log frequent spends via 1-tap **Quick Log** presets.
- **Monthly Budget vs. Protected Savings Reserves:** Daily `UPI` and `Cash` spending tracks cleanly against your monthly budget runway without draining your **UPI Savings** or **Cash Savings** reserves (`/accounts`). When you intentionally spend from savings, toggle **Spend from Savings** to record it in Activity without distorting your monthly budget.
- **True Offline-First Sync:** Reads and writes hit local IndexedDB (`Dexie.js`) and local storage caches immediately, then drain through a causal outbox queue (`outboxWorker.ts`) with timeouts, backoff, auto-recovery on reconnect, and a live status indicator (`OfflineIndicator`).
- **No Bank Logins Required:** Try everything locally in **Guest Mode** with zero credentials, or sign in with **Google** (popup + redirect fallback) or **Email/Password** for multi-device household sync.

---

## <img src="docs/assets/icons/layout-dashboard.svg" width="22" height="22" align="absmiddle" alt="" /> Core Features & Routes

- **Bento Dashboard (`/dashboard`) & App Tour:** Safe daily spend runway, pacing variance, 30-day cumulative burn projection, customizable 1-tap **Quick Log** bar, recent activity, upcoming bills/splits, and an interactive guided tour.
- **Transactions Activity (`/transactions`):** Multi-facet filtering (Transaction Type, Category, Payment Mode, Date Presets & Custom Range, Min/Max Amount, `#Tag`, and Sort Order), multi-month infinite loading, mobile-friendly edit/delete controls, undo support, and CSV export.
- **Budgets & Envelopes (`/expenses`, `/settings/limits`):** Month-by-month timeline switcher, overall monthly budget cap, inline per-category cap editing with instant Save, and 50% / 90% / 100% threshold alerts.
- **Savings Reserves (`/accounts`, `/savings`) & Goals (`/goals`):** Separate **UPI Savings** and **Cash Savings** buckets with Add, Withdraw, Transfer, and Spend-from-Savings flows, plus milestone savings goals.
- **Analytics Cockpit (`/analytics`) & PDF Statements:** Category Spend Donut, Cumulative Burn Trajectory, Month-over-Month comparison, Waterfall flow, AI Spending Forecast (`/api/ai/predict`), and **Monthly PDF Statements** featuring embedded Inter TTF (`₹` glyph support), the SpendDeck logo, KPI summary, Top Spend Category, Peak Day, Active Spend Days, and complete transaction ledger.
- **Split Bills (`/split`) & Recurring (`/scheduled`):** Shared flatmate/trip groups with debt simplification, 1-on-1 balances, recurring bills/subscriptions, and 1-tap Mark Paid.
- **Calendar (`/calendar`), Day Drill-Down (`/day`), Custom Ranges (`/custom`), Tags (`/tags`):** Daily spend heatmaps, no-spend streaks, cross-month explorers, and `#hashtag` rollups.
- **Themes, Priority Ordering & Import/Export (`/settings`, `/settings/categories`, `/settings/import`, `/settings/export`):**
  - **18 curated themes** across light and dark palettes (`Riviera`, `Porcelain`, `Matcha`, `Sakura`, `Glacier`, `Pine`, `Aurora`, `Gold Dark`, `Midnight`, `Navy Rose`, `Sand Blue`, `Volt Black`, `Moss Gold`, `Deep Ocean`, `Neon Plum`, `Pitch Black`, `Sunset`, `Graphite`).
  - Drag-and-drop handles plus `Pin to #1` / `Up` / `Down` priority controls for **Categories** and **Quick Log** presets.
  - Spreadsheet `.csv` / `.xlsx` / `.xls` import and CSV / PDF export.
- **Installable PWA, SEO & Telemetry:** Serwist service worker (`/sw.js`) offline shell caching, `robots.txt` + `sitemap.xml` + OpenGraph/JSON-LD SEO metadata, standalone `/terms` & `/privacy` pages, and Vercel Analytics + Speed Insights.

---

## <img src="docs/assets/icons/zap.svg" width="22" height="22" align="absmiddle" alt="" /> Tech Stack

| Layer | Technology |
| --- | --- |
| Framework | Next.js 14 (App Router), React 18, TypeScript |
| Styling & UI | Tailwind CSS v3, Radix UI primitives, Phosphor Icons, Motion (`motion/react`) |
| State & Offline Sync | Zustand, TanStack Query, Dexie.js (IndexedDB + Causal Outbox Queue), localStorage hydration caches |
| Cloud & Auth | Firebase Auth (Google popup + redirect fallback, Email/Password), Cloud Firestore |
| Charts & Reports | Recharts, jsPDF + jspdf-autotable (Inter TTF `₹` font), SheetJS (`xlsx`) |
| PWA, Telemetry & Testing | Serwist (`@serwist/next`), Vercel Analytics & Speed Insights, Vitest, Playwright + `@axe-core/playwright` |

---

## Repository Layout

```text
.
├── .github/                  # Issue & PR templates
├── docs/assets/icons/        # SVG icons referenced in README
├── public/                   # Brand assets, favicons, PWA icons, verification files
├── src/
│   ├── app/                  # App Router routes ((app), (auth), /terms, /privacy, /api, robots, sitemap)
│   ├── components/           # Feature modules, shared UI primitives, layout shell & tour
│   ├── config/               # Constants, categories, env schema
│   ├── hooks/                # Auth, Dexie/Firestore listeners, outbox sync, mutations, install state
│   ├── lib/                  # Finance math, repositories, outbox sync, SEO, PDF export, legal & utilities
│   ├── store/                # Modular Zustand slices (with local cache durability)
│   ├── styles/               # Design tokens & 18 theme definitions
│   └── types/                # Firestore, form, and UI TypeScript contracts
├── tests/e2e/                # Playwright end-to-end & accessibility suite
├── firestore.rules           # Firebase Firestore security rules
├── next.config.mjs           # Next.js, CSP security headers & Serwist PWA config
├── playwright.config.ts
└── vitest.config.ts
```

---

## Local Development & Verification

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Configure environment variables**

   Copy `.env.example` to `.env.local` and fill in your Firebase project keys (Guest Mode also works locally with zero cloud credentials):

   ```bash
   cp .env.example .env.local
   ```

3. **Run the development server**

   ```bash
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000) (or `npx next dev -p 3002`).

4. **Run checks**

   ```bash
   npx tsc --noEmit --incremental false
   npm run lint
   npm test
   npm run test:e2e
   ```

---

## <img src="docs/assets/icons/shield-check.svg" width="22" height="22" align="absmiddle" alt="" /> Privacy & Control

- **No Bank Passwords or Ad Tracking:** Zero scraping of SMS or banking credentials; zero third-party ad networks.
- **Full Data Portability:** Export transactions anytime as CSV or formatted PDF monthly statements.
- **Legal Docs:** Accessible at `/terms` and `/privacy` in-app even before signing in.

---

## <img src="docs/assets/icons/bug.svg" width="22" height="22" align="absmiddle" alt="" /> Contributing & Feedback

Contributions, bug reports, and feature ideas are welcome! Please review [CONTRIBUTING.md](CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md):

- [Report a Bug](.github/ISSUE_TEMPLATE/bug_report.md)
- [Request a Feature](.github/ISSUE_TEMPLATE/feature_request.md)
