<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="public/brand/spenddeck-dark-full.png" />
  <source media="(prefers-color-scheme: light)" srcset="public/brand/spenddeck-light-full.png" />
  <img alt="SpendDeck" src="public/brand/spenddeck-light-full.png" width="320" />
</picture>

<h3>Split flat bills. Keep friendships. Track every rupee in 3 seconds.</h3>

<p>
  <strong>SpendDeck</strong> is a fast, offline-ready personal finance and bill-splitting web app built for students, roommates, and everyday budgets — designed to tell you what you can safely spend <em>today</em> without spreadsheet friction.
</p>

<p>
  <a href="https://spend-deck.vercel.app" target="_blank">
    <img src="https://img.shields.io/badge/Launch_SpendDeck-10B981?style=for-the-badge&logo=vercel&logoColor=white" alt="Launch SpendDeck" />
  </a>
</p>

</div>

---

## <img src="docs/assets/icons/sparkles.svg" width="22" height="22" align="absmiddle" alt="" /> Why SpendDeck Exists

Most expense trackers fail for the same two reasons: logging a small purchase takes too many taps, and staring at a giant monthly total doesn't tell you whether buying coffee today will wreck your budget on the 25th.

**SpendDeck solves both:**
- **Logging takes 3 seconds** — type a quick amount (or even math like `120+45`), add a short note, and SpendDeck auto-suggests the category.
- **Pacing stays clear all month** — your Dashboard shows your **remaining daily safe-to-spend allowance** based on days left in the month, alongside your wallet balances and upcoming shared dues.
- **Roommate & friend splits live in the same app** — no more separate bill-splitting spreadsheets or awkward group-chat math.

---

## <img src="docs/assets/icons/wifi-off.svg" width="22" height="22" align="absmiddle" alt="" /> How SpendDeck Works

### 1. Start Instantly (No Bank Logins Required)
Open **[spend-deck.vercel.app](https://spend-deck.vercel.app)** and pick how you want to use it:
- **Explore Live Demo as Guest:** Test the full app right away with realistic sample data (balances, splits, charts, themes, and bills) — zero sign-up needed.
- **Sign In with Google or Email:** Create your private workspace so your budgets, splits, and transactions stay synced across your phone and laptop.

### 2. Log Online or Offline Without Missing a Beat
SpendDeck stores your ledger locally in your browser (IndexedDB) and queues offline edits in a local outbox. Whether you're in a hostel basement, campus canteen, or on spotty mobile data, entries save immediately and sync automatically once you're back online.

### 3. <img src="docs/assets/icons/smartphone.svg" width="20" height="20" align="absmiddle" alt="" /> Install Like a Native App (PWA)
Add SpendDeck directly to your **Android**, **iOS**, or **Desktop** home screen straight from your browser — full-screen layout, fast startup, and offline access with zero App Store download.

---

## Detailed Feature Breakdown

### <img src="docs/assets/icons/layout-dashboard.svg" width="22" height="22" align="absmiddle" alt="" /> Bento Dashboard (`/dashboard`)
- **Hero Balance & Daily Runway:** Live remaining budget, total spent vs. monthly budget, and your safe daily spending pace.
- **Fast Log Bar & Shortcut:** Log frequent spends in one tap, or press **`N`** anywhere on desktop to open Quick Add immediately.
- **Velocity Sparkline & Upcoming Splits:** At-a-glance spend trend and pending roommate/friend dues right on the home screen.
- **Wallet Snapshot & Recent Activity:** View Cash, UPI, and Bank account totals alongside your latest transactions (tap any entry to edit or remove).

### <img src="docs/assets/icons/zap.svg" width="22" height="22" align="absmiddle" alt="" /> Smart Expense & Income Entry
- **Inline Math Calculator:** Enter expressions like `180+40` or `450/3` directly in the amount box — SpendDeck evaluates them automatically.
- **Auto Category Prediction:** As you type a note (like *canteen*, *metro*, or *recharge*), SpendDeck predicts the matching category chip automatically.
- **Expense & Income Toggle:** Track both outflows and incoming pocket money, refunds, or stipends across wallets.
- **`#Hashtag` Support:** Add `#tags` like `#goa-trip` or `#mess` inside any note to group related spending automatically.

### <img src="docs/assets/icons/users.svg" width="22" height="22" align="absmiddle" alt="" /> Split Bills & Shared Ledgers (`/split`)
- **Roommate & Trip Groups:** Create shared groups (e.g., *Flat 302 Roommates*), enable automatic debt simplification (`Simplify Debts`), and save members' **UPI IDs** for quick settlements.
- **1-on-1 Friends Tab:** Keep a clean running net balance with individual friends (`you owe` vs. `owes you`).
- **Quick Calculator:** Built-in split calculator for splitting a bill on the spot before logging.

### <img src="docs/assets/icons/refresh-cw.svg" width="22" height="22" align="absmiddle" alt="" /> Commitments & Recurring Bills (`/scheduled`)
- **Track Fixed & One-Time Dues:** Manage hostel rent, Wi-Fi, streaming subscriptions, mess fees, or one-time IOUs across **One-Time**, **Daily**, **Weekly**, **Monthly**, and **Yearly** schedules.
- **Filter Tabs & Monthly Load:** Switch between *All Commitments*, *Bills / IOUs*, and *Subscriptions*, with an automatic monthly commitment estimate.
- **One-Tap Mark Paid:** Marking a bill paid automatically records the expense in your ledger and advances the due date to the next cycle (or closes one-time IOUs).

### <img src="docs/assets/icons/trending-up.svg" width="22" height="22" align="absmiddle" alt="" /> Analytics Cockpit (`/analytics`)
- **Financial Health Gauge:** Overall score reflecting your current budget discipline and savings headroom.
- **Category Spend Donut:** Visual breakdown of where your money actually went this month.
- **Burn Rate Velocity & Month-over-Month Trend:** Compare your daily spend curve against previous months.
- **Waterfall Money Flow & Recurring vs. Variable Split:** See how income flows through fixed commitments vs. flexible day-to-day spending.

### <img src="docs/assets/icons/target.svg" width="22" height="22" align="absmiddle" alt="" /> Savings Goals (`/goals`)
- Create custom savings goals with icons (e.g., laptop, trip, emergency fund).
- Track saved amount vs. target, contribution pace/velocity, and milestone progress.

### <img src="docs/assets/icons/calendar.svg" width="22" height="22" align="absmiddle" alt="" /> Calendar, Custom Ranges & Tags
- **Calendar (`/calendar`) & Day Drill-Down (`/day`):** Spot no-spend streaks, heavy spend days, and inspect everything bought on any single date.
- **Custom Date Explorer (`/custom`):** Pick any start and end date across months (perfect for trips, college fests, or exam weeks) to get exact totals.
- **Automatic Tags View (`/tags`):** Browse every `#hashtag` used in your notes with aggregated spend and transaction lists.
- **<img src="docs/assets/icons/wallet.svg" width="20" height="20" align="absmiddle" alt="" /> Wallets & Accounts (`/accounts`):** Manage separate Cash, UPI, and Bank balances.

### <img src="docs/assets/icons/palette.svg" width="22" height="22" align="absmiddle" alt="" /> Theme Studio (`/settings/preferences`) & Custom Controls
- **20 Handcrafted Themes:** Switch live between themes like **Porcelain** (Swiss Minimal), **Midnight** (Night Cockpit), **Warm Paper** (Editorial), **Navy Rose**, and **OLED Pitch Black** — complete with hover previews.
- **Custom Categories & Budget Limits (`/settings/categories`, `/settings/limits`):** Customize categories, icons, colors, and monthly/category spending limits.

### <img src="docs/assets/icons/download.svg" width="22" height="22" align="absmiddle" alt="" /> Export Anytime (`/settings/export`)
- Download clean **CSV** spreadsheets or formatted **PDF Monthly Reports**.
- Export for **Current Month**, **Last 1 / 3 / 6 Months**, or any **Custom Date Range**.

---

## <img src="docs/assets/icons/shield-check.svg" width="22" height="22" align="absmiddle" alt="" /> Privacy & Control

- **Your data stays yours:** Manual/smart logging means you never hand over bank passwords or SMS read permissions.
- **Works offline first:** Local caching prevents lost entries on weak connections.
- **Zero lock-in:** Export your full transaction history as CSV or PDF anytime.

---

## <img src="docs/assets/icons/bug.svg" width="22" height="22" align="absmiddle" alt="" /> Feedback & Bug Reports

Have an idea or ran into an issue while using SpendDeck?
- [Report a Bug](.github/ISSUE_TEMPLATE/bug_report.md)
- [Request a Feature](.github/ISSUE_TEMPLATE/feature_request.md)
