<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="public/brand/spenddeck-dark-full.png" />
  <source media="(prefers-color-scheme: light)" srcset="public/brand/spenddeck-light-full.png" />
  <img alt="SpendDeck" src="public/brand/spenddeck-light-full.png" width="320" />
</picture>

<h3>Track every rupee in 3 seconds. Protect your monthly runway.</h3>

<p>
  <strong>SpendDeck</strong> is a fast, offline-first personal finance, budget pacing, and roommate split-ledger web app &amp; PWA — built to show what you can safely spend <em>today</em> without bank-login risk or spreadsheet friction.
</p>

<p>
  <a href="https://spend-deck.vercel.app" target="_blank">
    <img src="https://img.shields.io/badge/Launch_SpendDeck-EA580C?style=for-the-badge&logo=vercel&logoColor=white" alt="Launch SpendDeck" />
  </a>
</p>

</div>

---

## <img src="docs/assets/icons/sparkles.svg" width="22" height="22" align="absmiddle" alt="" /> Why SpendDeck

- **3-Second Logging:** Enter expenses or inline math (like `180+45` or `450/3`), auto-predict categories as you type notes, attach `#tags`, or log frequent spends via 1-tap **Quick Log** presets.
- **Monthly Budget vs. Protected Savings Reserves:** Daily `UPI` and `Cash` spending tracks cleanly against your monthly budget runway without draining long-term **Savings Reserves** (`/accounts`) unless you explicitly toggle reserve deduction on a transaction.
- **Offline-First Speed + Cloud Sync:** Reads and writes hit local IndexedDB (`Dexie.js`) immediately and synchronize queued mutations via an outbox worker to Firebase Cloud Firestore when online.
- **No Bank Logins Required:** Try everything offline in local **Guest Mode**, or sign in with Google / Email for cross-device household sync.

---

## <img src="docs/assets/icons/layout-dashboard.svg" width="22" height="22" align="absmiddle" alt="" /> Core Features & Routes

- **Bento Dashboard (`/dashboard`) & Interactive App Tour:** Safe daily spend runway, pacing variance, 30-day velocity sparkline, customizable 1-tap **Quick Log** bar, recent activity, upcoming bills/splits, and a spotlight interactive walkthrough (replayable anytime from Settings).
- **Transactions Activity (`/transactions`):** Expanded filter panel (Transaction Type, Category, Dynamic Payment Modes, Date Presets & Custom Range, Min/Max Amount, `#Tag` filter, and Sort Order), 10-month infinite scroll, swipe-to-delete with Undo, and CSV export.
- **Budget Overview (`/expenses`) & Limits (`/settings/limits`):** Configure your overall monthly budget target, per-category limits, and pacing threshold alerts.
- **Savings & Accounts (`/accounts`) & Goals (`/goals`):** Persistent cash & digital reserves kept separate from routine monthly budget logs, inter-account transfers, and milestone savings goals.
- **Analytics Cockpit (`/analytics`):** Financial Health Gauge, Category Spend Donut, Burn-Rate Velocity curve, Month-over-Month comparison, Waterfall Money Flow, and Recurring vs. Variable split.
- **Split Bills (`/split`) & Commitments (`/scheduled`):** Shared flatmate/trip groups with debt simplification, 1-on-1 balances, recurring bill/subscription tracking, and 1-tap Mark Paid.
- **Calendar (`/calendar`), Day Drill-Down (`/day`), Custom Ranges (`/custom`), Tags (`/tags`):** Spend heatmaps, no-spend streak tracking, cross-month date explorers, and automatic `#hashtag` rollups.
- **Themes, Priority Ordering & Import/Export (`/settings`, `/settings/categories`, `/settings/import`, `/settings/export`):**
  - 20 curated light & dark themes (defaulting to **Warm Paper**, with a compact 2-column theme grid on mobile).
  - Drag-and-drop handles **plus** `Pin to #1` / `Up` / `Down` priority controls for both **Manage Categories** and **Quick Log** presets.
  - Flexible `.csv` / `.xlsx` / `.xls` import and clean CSV / PDF monthly report export.
- **PWA & Legal Readiness (`/terms`, `/privacy`):** Installable Android/iOS/Desktop PWA with smart install-status detection, plus standalone lawyer-reviewed Terms of Service and Privacy Policy pages.

---

## <img src="docs/assets/icons/zap.svg" width="22" height="22" align="absmiddle" alt="" /> Tech Stack

| Layer | Technology |
| --- | --- |
| Framework | Next.js 14 (App Router), React 18, TypeScript |
| Styling & UI | Tailwind CSS v3, Radix UI primitives, Phosphor Icons, Motion (`motion/react`) |
| State & Data | Zustand, TanStack Query, Dexie.js (IndexedDB + Outbox Sync), Firebase Auth & Firestore |
| Charts & Reports | Recharts, jsPDF + jspdf-autotable, SheetJS (`xlsx`) |
| PWA & Testing | Serwist (`@serwist/next`), Vitest, Playwright + `@axe-core/playwright` |

---

## Repository Layout

```text
.
├── .github/                  # Issue & PR templates
├── docs/assets/icons/        # SVG icons referenced in README
├── public/                   # Brand assets, favicons, PWA icons
├── src/
│   ├── app/                  # App Router routes ((app), (auth), /terms, /privacy, /api)
│   ├── components/           # Feature modules, shared UI primitives, layout shell & tour
│   ├── config/               # Constants, categories, env schema
│   ├── hooks/                # Auth, Dexie/Firestore listeners, mutations, install state
│   ├── lib/                  # Finance math, repositories, outbox sync, legal & utilities
│   ├── store/                # Modular Zustand slices
│   ├── styles/               # Design tokens
│   └── types/                # Firestore, form, and UI TypeScript contracts
├── tests/e2e/                # Playwright end-to-end & accessibility suite
├── firestore.rules           # Firebase Firestore security rules
├── next.config.mjs           # Next.js + Serwist PWA config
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
- **Full Data Portability:** Export transactions anytime as CSV or formatted PDF reports.
- **Legal Docs:** Accessible at `/terms` and `/privacy` in-app even before signing in.

---

## <img src="docs/assets/icons/bug.svg" width="22" height="22" align="absmiddle" alt="" /> Contributing & Feedback

Contributions, bug reports, and feature ideas are welcome! Please review [CONTRIBUTING.md](CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md):

- [Report a Bug](.github/ISSUE_TEMPLATE/bug_report.md)
- [Request a Feature](.github/ISSUE_TEMPLATE/feature_request.md)
