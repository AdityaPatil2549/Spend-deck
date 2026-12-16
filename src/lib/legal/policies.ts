export interface LegalClause {
  id: string;
  heading: string;
  summary: string;
  paragraphs: string[];
  bullets?: string[];
}

export interface LegalDocumentData {
  kind: 'terms' | 'privacy';
  title: string;
  subtitle: string;
  version: string;
  effectiveDate: string;
  jurisdictionNote: string;
  clauses: LegalClause[];
}

export const LEGAL_EFFECTIVE_DATE = 'December 17, 2026';
export const LEGAL_VERSION = 'v2.5';
export const LEGAL_CONTACT_EMAIL = 'support@spenddeck.app';

export const TERMS_OF_SERVICE: LegalDocumentData = {
  kind: 'terms',
  title: 'Terms of Service',
  subtitle:
    'Binding software license, non-fiduciary financial disclaimer, local-first offline sync terms, AI insights disclosure, and user responsibilities for SpendDeck.',
  version: LEGAL_VERSION,
  effectiveDate: LEGAL_EFFECTIVE_DATE,
  jurisdictionNote: 'Governed by the laws of India, subject to mandatory consumer protections in your jurisdiction.',
  clauses: [
    {
      id: 'acceptance',
      heading: '1. Acceptance of Terms & Eligibility',
      summary: 'Using SpendDeck binds you to these Terms; users must be legally competent to contract.',
      paragraphs: [
        'These Terms of Service ("Terms") constitute a legally binding agreement between you ("User", "you") and the operators of SpendDeck ("SpendDeck", "we", "us") governing your access to and use of the SpendDeck web application, Progressive Web App (PWA), and associated synchronization features (collectively, the "Service").',
        'By creating an account, clicking to sign in, continuing in Guest Mode, or accessing the Service, you affirm that you are at least 18 years of age (or the age of majority in your jurisdiction) and possess the legal capacity to enter into these Terms. If you use the Service on behalf of a shared household or group, you represent that every invited member has consented to the collection and shared visibility of transactions recorded in that household.',
      ],
    },
    {
      id: 'non-financial-disclaimer',
      heading: '2. Software Utility Only — Not a Bank, PSP, or Financial Advisor',
      summary: 'SpendDeck is a personal tracking notebook, not a regulated bank, UPI provider, or fiduciary advisor.',
      paragraphs: [
        'SpendDeck is strictly a personal expense-logging, budgeting, savings-reserve tracking, and arithmetic bill-splitting software utility. SpendDeck IS NOT a bank, non-banking financial company (NBFC), payment aggregator, Unified Payments Interface (UPI) Payment Service Provider (PSP), escrow agent, money transmitter, tax preparer, or investment/financial advisor under Reserve Bank of India (RBI), SEBI, or any analogous regulatory regime.',
        'All figures labeled "Monthly Budget", "Category Envelopes", "UPI", "Cash", "UPI Savings", "Cash Savings", "Spend from Savings", "Safe Daily Spend", "Debt Splits", and exported Monthly PDF or CSV statements are self-reported entries stored solely for personal tracking. SpendDeck never initiates real-money fund transfers, holds custodied deposits, connects directly to live bank APIs, or adjudicates legally enforceable debt claims between roommates or household members.',
      ],
      bullets: [
        'Smart auto-categorization, runway pacing projections, optional AI spending forecasts, and analytics charts are mathematical or probabilistic estimates based solely on data you provide and must not be relied upon as tax, audit, credit, or investment advice.',
        'Exported Monthly PDF Statements and CSV spreadsheets are personal activity summaries rather than audited accounting records or bank statements; you remain solely responsible for verifying official bank records, tax filings, and real-world settlements.',
      ],
    },
    {
      id: 'accounts-guest-mode',
      heading: '3. Accounts, Authentication & Local-First Offline Sync',
      summary: 'Cloud accounts sync via Firebase & IndexedDB outbox; Guest Mode stays strictly on your device.',
      paragraphs: [
        'You may access the Service through Google OAuth sign-in (pop-up or automatic redirect fallback), email-and-password registration (powered by Google Firebase Authentication), or local-only "Guest Login". Session persistence follows your selected "Remember this device" preference.',
        'In authenticated mode, you are responsible for safeguarding your login credentials, restricting physical access to unlocked devices, and immediately notifying us if you suspect unauthorized access to your account or shared household.',
      ],
      bullets: [
        'Guest Mode runs completely offline/locally in your browser’s localStorage and IndexedDB (`SpendWiseLocalDB`). Clearing browser site data, uninstalling your browser, switching devices, or using private/incognito sessions will permanently erase Guest Mode data unless you export a backup first.',
        'Offline edits—including expenses, budget limits, and Savings bucket deposits, withdrawals, or transfers—queue locally in IndexedDB and synchronize sequentially via a background outbox worker when connectivity returns. Concurrent multi-device edits resolve on a last-write-wins or atomic increment basis.',
      ],
    },
    {
      id: 'acceptable-use',
      heading: '4. Acceptable Use & Restrictions',
      summary: 'Use the Service lawfully; do not probe, scrape, bypass rate limits, or overload infrastructure.',
      paragraphs: [
        'You agree to use SpendDeck solely for lawful personal or shared-household expense tracking. You must not:',
      ],
      bullets: [
        'Reverse engineer, decompile, circumvent AI endpoint rate limits, attempt unauthorized access to another user’s household documents, or probe Firestore/API security rules.',
        'Upload malicious scripts, malformed spreadsheets intended to trigger client crashes, or sensitive regulated secrets such as UPI PINs, banking passwords, CVV codes, or government ID numbers.',
        'Use automated bots or scrapers against SpendDeck hosting or AI endpoints in a manner that degrades availability for other users.',
      ],
    },
    {
      id: 'ownership-license',
      heading: '5. User Content Ownership & Limited Technical License',
      summary: 'You own 100% of your financial logs, budgets, and exports.',
      paragraphs: [
        'SpendDeck claims zero ownership rights over the transaction entries, custom categories, notes, tags, budgets, Savings Reserves, goals, split groups, or imported CSV/Excel data ("User Content") that you enter or upload.',
        'You grant SpendDeck a limited, non-exclusive, revocable, royalty-free technical license solely to store, cache locally on your device, process arithmetic aggregations, optionally generate user-requested AI spending summaries, synchronize across your authorized household devices, and export User Content at your request.',
      ],
    },
    {
      id: 'availability-warranty',
      heading: '6. Disclaimers of Warranties ("AS IS")',
      summary: 'Provided without express or implied uptime, accuracy, or fitness guarantees.',
      paragraphs: [
        'TO THE MAXIMUM EXTENT PERMITTED BY APPLICABLE LAW, THE SERVICE IS PROVIDED ON AN "AS IS" AND "AS AVAILABLE" BASIS WITHOUT WARRANTIES OF ANY KIND, WHETHER EXPRESS, IMPLIED, STATUTORY, OR OTHERWISE, INCLUDING IMPLIED WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, DATA DURABILITY, OR NON-INFRINGEMENT.',
        'We do not warrant that the Service will operate uninterrupted or error-free, that offline browser storage will never be evicted by your operating system, or that third-party cloud providers (Firebase, Vercel, Gemini, or Upstash) will never experience downtime.',
      ],
    },
    {
      id: 'liability-indemnity',
      heading: '7. Limitation of Liability & Indemnification',
      summary: 'No liability for indirect/consequential losses; direct cap limited to fees paid in prior 12 months.',
      paragraphs: [
        'TO THE FULLEST EXTENT PERMITTED BY LAW, IN NO EVENT SHALL SPENDDECK OR ITS MAINTAINERS BE LIABLE FOR ANY INDIRECT, INCIDENTAL, SPECIAL, CONSEQUENTIAL, EXEMPLARY, OR PUNITIVE DAMAGES, INCLUDING LOSS OF DATA, MISSED BILL PAYMENTS, LATE FEES, TAX PENALTIES, OR ROOMMATE DISPUTES, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGES.',
        'OUR AGGREGATE DIRECT LIABILITY ARISING OUT OF OR RELATING TO THESE TERMS OR THE SERVICE SHALL NOT EXCEED THE GREATER OF: (A) THE TOTAL SUBSCRIPTION FEES PAID BY YOU TO SPENDDECK IN THE TWELVE (12) MONTHS PRECEDING THE CLAIM, OR (B) ONE HUNDRED INDIAN RUPEES (INR 100). YOU AGREE TO INDEMNIFY SPENDDECK AGAINST CLAIMS ARISING FROM YOUR UNLAWFUL USE OR VIOLATION OF THIRD-PARTY HOUSEHOLD PRIVACY RIGHTS.',
      ],
    },
    {
      id: 'termination-law',
      heading: '8. Termination, Data Export & Governing Law',
      summary: 'Export or leave anytime; disputes governed under Indian law.',
      paragraphs: [
        'You may stop using SpendDeck at any time and export your ledger to CSV, Excel, or Monthly PDF Statement before signing out or deleting entries. We reserve the right to suspend or terminate access if an account violates these Terms or threatens system security.',
        'If any provision of these Terms is held invalid, remaining provisions remain in full force. These Terms are governed by the laws of India, without regard to conflict-of-law principles, while preserving mandatory statutory rights granted to consumers under local law.',
      ],
    },
  ],
};

export const PRIVACY_POLICY: LegalDocumentData = {
  kind: 'privacy',
  title: 'Privacy Policy',
  subtitle:
    'Transparent disclosure of what data SpendDeck processes, local-first storage vs. cloud sync, optional AI forecast minimization, telemetry, and your statutory rights.',
  version: LEGAL_VERSION,
  effectiveDate: LEGAL_EFFECTIVE_DATE,
  jurisdictionNote: 'Aligned with India DPDP Act (2023) & GDPR transparency principles.',
  clauses: [
    {
      id: 'scope',
      heading: '1. Scope & Data Controller Notice',
      summary: 'Applies to authenticated SpendDeck accounts, local Guest Mode, and installed PWAs.',
      paragraphs: [
        'This Privacy Policy describes how SpendDeck ("we", "us") collects, uses, caches locally, synchronizes, and protects information when you use the SpendDeck web app or installed PWA.',
        'By signing in or enabling cloud synchronization, you consent to processing necessary to operate your personal and household expense workspace. For privacy questions, correction requests, or deletion inquiries, contact ' +
          LEGAL_CONTACT_EMAIL +
          '.',
      ],
    },
    {
      id: 'data-collected',
      heading: '2. Information We Process',
      summary: 'Account identity, self-entered ledger/budget/savings data, local offline caches, and privacy-friendly performance telemetry.',
      paragraphs: [
        'We follow strict data minimization and process only the categories of data required to deliver expense tracking, offline reliability, and multi-device sync:',
      ],
      bullets: [
        'Account Identity Data (Authenticated Users): Email address, display name, sanitized HTTPS profile photo URL (from Google OAuth or user settings), unique Firebase User ID (`uid`), and household membership ID.',
        'Self-Reported Ledger & Planning Data: Transaction amounts, payment mode labels (such as `UPI` or `Cash`), `UPI Savings` & `Cash Savings` reserve balances, `Spend from Savings` flags, category selections, custom categories, free-text notes and `#hashtags`, monthly budgets/caps, financial goals, scheduled bill reminders, Quick Log presets, and split-group calculations.',
        'Application State & Local Offline Caches: Selected theme preference, onboarding/tour flags, PWA install state, IndexedDB (`SpendWiseLocalDB`) offline expenses & sync outbox queue, and per-household `localStorage` caches (budgets, account balances, categories, and profile metadata) for instant offline startup.',
        'Aggregate Web Telemetry: Cookie-less page-view counts and Core Web Vitals performance measurements collected via Vercel Analytics and Vercel Speed Insights to diagnose slow routes without cross-site ad tracking.',
      ],
    },
    {
      id: 'not-collected',
      heading: '3. Financial Credentials We Never Collect',
      summary: 'Zero bank logins, UPI PINs, card numbers, SMS scraping, or ad-broker profiles.',
      paragraphs: [
        'SpendDeck does NOT integrate with live bank account aggregators or read/scrape your SMS inbox automatically.',
      ],
      bullets: [
        'We NEVER collect, request, or store UPI PINs, MPINs, net-banking passwords, debit/credit card numbers, CVVs, Aadhaar, PAN, or government identity documents.',
        'We NEVER sell or rent your transaction history, spending categories, notes, or personal profile to advertisers, data brokers, credit bureaus, or third-party marketing networks.',
      ],
    },
    {
      id: 'storage-architecture',
      heading: '4. Local-First Device Storage vs. Cloud Synchronization',
      summary: 'Guest Mode stays 100% on-device; Cloud Mode pairs local IndexedDB/localStorage speed with Firebase sync.',
      paragraphs: [
        'SpendDeck uses a local-first architecture designed for fast, resilient offline access:',
      ],
      bullets: [
        'Guest Mode (No Cloud Account): All ledger entries, budgets, categories, Quick Log presets, splits, and Savings Reserves stay exclusively inside your browser’s `localStorage` and IndexedDB (`SpendWiseLocalDB`). Nothing is transmitted to SpendDeck cloud databases.',
        'Authenticated Mode: Expenses, budget edits, and Savings reserve updates write immediately to IndexedDB (`SpendWiseLocalDB`) and local caches, queuing cleanly in a local outbox when offline and synchronizing over TLS/HTTPS with Google Firebase Authentication and Cloud Firestore (encrypted at rest by Google Cloud).',
        'Signing out clears active in-memory session state and local offline session markers where applicable.',
      ],
    },
    {
      id: 'purposes-sharing',
      heading: '5. Purposes of Processing, AI Minimization & Subprocessors',
      summary: 'Used strictly to sync/export your ledger, run minimal AI forecasts on request, and measure app health.',
      paragraphs: [
        'We process your information solely to: (a) authenticate your session and isolate household permissions; (b) compute monthly runway, velocity pacing, and category breakdowns; (c) maintain offline queuing and cross-device sync; (d) optionally generate user-triggered spending forecasts; and (e) generate CSV, Excel, or Monthly PDF Statements locally in your browser.',
        'Optional AI Spending Forecast (`/api/ai/predict`): When an authenticated user explicitly requests an AI insight on Analytics, SpendDeck transmits only sanitized numeric transaction amounts, sanitized category identifiers, transaction type (`expense`/`income`), monthly budget limit, and currency code to Google’s Gemini API. Personal names, emails, free-text notes, `#hashtags`, and account credentials are stripped and NEVER sent to Gemini.',
        'Infrastructure subprocessors bound by security and confidentiality commitments: Google Firebase (Authentication & Cloud Firestore), Google Gemini API (only when you invoke AI insights), Vercel (app hosting, edge CDN, and cookie-less Analytics/Speed Insights), and Upstash Redis (optional anonymized rate-limiting counters for `/api/ai/predict`). Household members you explicitly invite can view shared household documents.',
      ],
    },
    {
      id: 'retention-deletion',
      heading: '6. Data Retention & Deletion Controls',
      summary: 'Soft-delete supports Undo recovery; local caches clear on demand and cloud accounts can be erased.',
      paragraphs: [
        'Deleting an expense moves it via soft-delete (`isDeleted: true`) to enable immediate "Undo" recovery while excluding it from budgets, charts, PDF/CSV exports, and calculations. Remaining cloud records persist until you delete them or request full account erasure.',
        'Guest Mode data and local browser caches persist on-device until you sign out/reset Guest Mode, clear site storage in browser settings, or uninstall the app/browser profile.',
      ],
    },
    {
      id: 'user-rights',
      heading: '7. Your Privacy Rights & Grievance Redressal',
      summary: 'Right to export/portability, correction, consent withdrawal, and erasure.',
      paragraphs: [
        'Depending on your jurisdiction (including India’s Digital Personal Data Protection Act, 2023 and the EU/UK GDPR), you hold statutory rights regarding your personal data:',
      ],
      bullets: [
        'Right of Access & Portability: Export your transaction records anytime from Analytics / Settings (`Export Report` PDF or CSV, or Transactions CSV).',
        'Right to Correction & Erasure: Edit transaction entries, notes, and profile fields directly in-app, or email ' +
          LEGAL_CONTACT_EMAIL +
          ' to request complete deletion of your cloud account.',
        'Right to Withdraw Consent & Grievance Redressal: You may stop syncing or delete local site storage anytime. Privacy grievances are reviewed promptly at ' +
          LEGAL_CONTACT_EMAIL +
          '.',
      ],
    },
    {
      id: 'children-updates',
      heading: '8. Children’s Privacy & Policy Updates',
      summary: 'Not directed at children under 13; material policy updates update the version and effective date.',
      paragraphs: [
        'SpendDeck is not directed to children under 13 (or the minimum digital consent age in your country), and we do not knowingly collect personal data from children without verified parental/guardian consent.',
        'We may update this Privacy Policy and Terms as features evolve. Material changes will update the Version (`v2.5`) and Effective Date (`December 17, 2026`) shown at the top of each document.',
      ],
    },
  ],
};
