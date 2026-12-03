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

export const LEGAL_EFFECTIVE_DATE = 'December 3, 2026';
export const LEGAL_VERSION = 'v2.4';
export const LEGAL_CONTACT_EMAIL = 'support@spenddeck.app';

export const TERMS_OF_SERVICE: LegalDocumentData = {
  kind: 'terms',
  title: 'Terms of Service',
  subtitle:
    'Binding software license, non-fiduciary financial disclaimer, local-first storage terms, and user responsibilities for SpendDeck.',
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
      summary: 'SpendDeck is an accounting notebook, not a regulated bank, UPI provider, or fiduciary advisor.',
      paragraphs: [
        'SpendDeck is strictly a personal expense-logging, budgeting, and arithmetic bill-splitting software utility. SpendDeck IS NOT a bank, non-banking financial company (NBFC), payment aggregator, Unified Payments Interface (UPI) Payment Service Provider (PSP), escrow agent, money transmitter, tax preparer, or investment/financial advisor under Reserve Bank of India (RBI), SEBI, or any analogous regulatory regime.',
        'All figures labeled "Monthly Budget", "UPI", "Cash", "Savings & Accounts", "Safe Daily Spend", "Debt Splits", or currency amounts are self-reported manual entries stored solely for your personal tracking. SpendDeck never initiates real-money fund transfers, holds custodied deposits, connects directly to live bank APIs, or adjudicates legally enforceable debt claims between roommates or household members.',
      ],
      bullets: [
        'Smart auto-categorization, runway pacing projections, and analytics charts are deterministic or heuristic calculations based solely on data you provide and must not be relied upon as tax, audit, credit, or investment advice.',
        'You are solely responsible for verifying the accuracy of bank statements, tax filings, and real-world settlements with roommates or merchants.',
      ],
    },
    {
      id: 'accounts-guest-mode',
      heading: '3. Accounts, Authentication & Local Guest Mode',
      summary: 'Cloud accounts sync via Firebase; Guest Mode resides strictly on your local browser.',
      paragraphs: [
        'You may access the Service through Google OAuth sign-in, email-and-password registration (powered by Google Firebase Authentication), or local-only "Guest Login".',
        'In authenticated mode, you are responsible for safeguarding your login credentials, restricting physical access to unlocked devices, and immediately notifying us if you suspect unauthorized access to your account or shared household.',
      ],
      bullets: [
        'Guest Mode runs completely offline/locally in your browser’s localStorage and IndexedDB (Dexie). Clearing browser site data, uninstalling your browser, switching devices, or using private/incognito sessions will permanently erase Guest Mode data unless you export a backup first.',
        'Offline edits queued while disconnected from the internet synchronize asynchronously via an outbox queue; simultaneous edits across multiple household devices resolve on a last-write-wins basis for document fields.',
      ],
    },
    {
      id: 'acceptable-use',
      heading: '4. Acceptable Use & Restrictions',
      summary: 'Use the Service lawfully; do not probe, scrape, impersonate, or overload infrastructure.',
      paragraphs: [
        'You agree to use SpendDeck solely for lawful personal or shared-household expense tracking. You must not:',
      ],
      bullets: [
        'Reverse engineer, decompile, circumvent rate limits, attempt unauthorized access to another user’s household documents, or probe Firestore/API security rules.',
        'Upload malicious scripts, malformed spreadsheets intended to trigger client crashes, or sensitive regulated secrets such as UPI PINs, banking passwords, CVV codes, or government ID numbers.',
        'Use automated bots or scrapers against SpendDeck hosting endpoints in a manner that degrades availability for other users.',
      ],
    },
    {
      id: 'ownership-license',
      heading: '5. User Content Ownership & Limited Technical License',
      summary: 'You own 100% of your financial logs and exports.',
      paragraphs: [
        'SpendDeck claims zero ownership rights over the transaction entries, custom categories, notes, tags, budgets, goals, split groups, or imported CSV/Excel data ("User Content") that you enter or upload.',
        'You grant SpendDeck a limited, non-exclusive, revocable, royalty-free technical license solely to store, cache locally on your device, process arithmetic aggregations, synchronize across your authorized household devices, and export User Content at your request.',
      ],
    },
    {
      id: 'availability-warranty',
      heading: '6. Disclaimers of Warranties ("AS IS")',
      summary: 'Provided without express or implied uptime, accuracy, or fitness guarantees.',
      paragraphs: [
        'TO THE MAXIMUM EXTENT PERMITTED BY APPLICABLE LAW, THE SERVICE IS PROVIDED ON AN "AS IS" AND "AS AVAILABLE" BASIS WITHOUT WARRANTIES OF ANY KIND, WHETHER EXPRESS, IMPLIED, STATUTORY, OR OTHERWISE, INCLUDING IMPLIED WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, DATA DURABILITY, OR NON-INFRINGEMENT.',
        'We do not warrant that the Service will operate uninterrupted or error-free, that offline browser storage will never be evicted by your operating system, or that third-party cloud providers (Firebase/Vercel) will never experience downtime.',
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
        'You may stop using SpendDeck at any time and export your ledger to CSV, Excel, or PDF before signing out or deleting entries. We reserve the right to suspend or terminate access if an account violates these Terms or threatens system security.',
        'If any provision of these Terms is held invalid, remaining provisions remain in full force. These Terms are governed by the laws of India, without regard to conflict-of-law principles, while preserving mandatory statutory rights granted to consumers under local law.',
      ],
    },
  ],
};

export const PRIVACY_POLICY: LegalDocumentData = {
  kind: 'privacy',
  title: 'Privacy Policy',
  subtitle:
    'Transparent disclosure of what personal and financial data SpendDeck collects, where it is stored (on-device vs. cloud), and your statutory rights.',
  version: LEGAL_VERSION,
  effectiveDate: LEGAL_EFFECTIVE_DATE,
  jurisdictionNote: 'Aligned with India DPDP Act (2023) & GDPR transparency principles.',
  clauses: [
    {
      id: 'scope',
      heading: '1. Scope & Data Controller Notice',
      summary: 'Applies to authenticated SpendDeck accounts, local Guest Mode, and installed PWAs.',
      paragraphs: [
        'This Privacy Policy describes how SpendDeck ("we", "us") collects, uses, stores locally, synchronizes, and protects information when you use the SpendDeck web app or installed PWA.',
        'By signing in or enabling cloud synchronization, you consent to processing necessary to operate your personal and household expense workspace. For privacy questions, correction requests, or deletion inquiries, contact ' + LEGAL_CONTACT_EMAIL + '.',
      ],
    },
    {
      id: 'data-collected',
      heading: '2. Information We Process',
      summary: 'Account identity, self-entered transactions/budgets, and essential app preferences.',
      paragraphs: [
        'We follow strict data minimization and process only the categories of data required to deliver expense tracking and multi-device sync:',
      ],
      bullets: [
        'Account Identity Data (Authenticated Users): Email address, display name, profile photo URL (if provided by Google OAuth or uploaded), and unique Firebase User ID (`uid`) plus household membership ID.',
        'Self-Reported Ledger & Planning Data: Transaction amounts, payment mode labels (such as UPI or Cash), category selections, custom categories, free-text notes and `#hashtags`, monthly budgets, Savings Reserves balances, financial goals, scheduled bill reminders, Quick Log presets, and split-group calculations.',
        'Application State & Preferences: Selected theme palette, onboarding/tour completion flags, PWA install prompt preferences, and lightweight operational error diagnostics.',
      ],
    },
    {
      id: 'not-collected',
      heading: '3. Financial Credentials We Never Collect',
      summary: 'Zero bank logins, UPI PINs, card numbers, biometric templates, or ad-tracker profiles.',
      paragraphs: [
        'SpendDeck does NOT integrate with live bank account aggregators or screen-scrape SMS inboxes automatically.',
      ],
      bullets: [
        'We NEVER collect, request, or store UPI PINs, MPINs, net-banking passwords, debit/credit card numbers, CVVs, Aadhaar, PAN, or government identity documents.',
        'We NEVER sell your transaction history, spending categories, or personal profile to advertisers, data brokers, credit bureaus, or third-party marketing networks.',
      ],
    },
    {
      id: 'storage-architecture',
      heading: '4. Local-First Device Storage vs. Cloud Synchronization',
      summary: 'Guest Mode stays 100% on-device; Cloud Mode pairs local IndexedDB speed with Firebase sync.',
      paragraphs: [
        'SpendDeck uses a local-first architecture designed for fast offline access:',
      ],
      bullets: [
        'Guest Mode (No Cloud Account): All ledger entries, categories, Quick Log presets, splits, and Savings Reserves stay exclusively inside your browser’s `localStorage` and IndexedDB (`SpendWiseLocalDB`). Nothing is transmitted to SpendDeck cloud databases.',
        'Authenticated Mode: Transactions are cached locally in IndexedDB and synchronized over TLS/HTTPS with Google Firebase Authentication and Cloud Firestore, encrypted at rest using Google Cloud encryption standards.',
        'Signing out clears sensitive in-memory session state and local offline session markers where applicable.',
      ],
    },
    {
      id: 'purposes-sharing',
      heading: '5. Purposes of Processing & Infrastructure Subprocessors',
      summary: 'Strictly used to render, sync, and export your ledger via vetted cloud providers.',
      paragraphs: [
        'We process your information solely to: (a) authenticate your session and isolate household permissions; (b) compute monthly runway, velocity pacing, and category breakdowns; (c) maintain offline queuing and cross-device sync; and (d) generate CSV, Excel, or PDF exports initiated by you.',
        'We share data only with essential infrastructure processors bound by security and confidentiality obligations: Google Firebase (Authentication and Cloud Firestore database hosting) and our application web host (for serving static assets). Household members you explicitly invite can view shared household documents.',
      ],
    },
    {
      id: 'retention-deletion',
      heading: '6. Data Retention & Deletion Controls',
      summary: 'Soft-delete supports Undo recovery; local caches clear on demand and accounts can be erased.',
      paragraphs: [
        'Deleting an expense moves it via soft-delete (`isDeleted: true`) to enable immediate "Undo" recovery while excluding it from budgets, charts, and calculations. Remaining cloud records persist until you delete them or request full account erasure.',
        'Guest Mode data persists locally until you reset Guest Mode, clear site storage in browser settings, or uninstall the app/browser profile.',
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
        'Right of Access & Portability: Export your transaction records anytime from Settings -> Export Data (CSV / PDF) or Transactions CSV.',
        'Right to Correction & Erasure: Edit transaction entries, notes, and profile fields directly in-app, or email ' + LEGAL_CONTACT_EMAIL + ' to request complete deletion of your cloud account.',
        'Right to Withdraw Consent & Grievance Redressal: You may stop syncing or delete local site storage anytime. Privacy grievances are reviewed promptly at ' + LEGAL_CONTACT_EMAIL + '.',
      ],
    },
    {
      id: 'children-updates',
      heading: '8. Children’s Privacy & Policy Updates',
      summary: 'Not directed at children under 13; material policy updates update the effective date.',
      paragraphs: [
        'SpendDeck is not directed to children under 13 (or the minimum digital consent age in your country), and we do not knowingly collect personal data from children without verified parental/guardian consent.',
        'We may update this Privacy Policy as features evolve. Material changes will update the Effective Date shown at the top of this document.',
      ],
    },
  ],
};
