export const SITE_NAME = 'SpendDeck';
export const SITE_TAGLINE = 'Personal Expense Tracker & Monthly Runway Companion';
export const SITE_DESCRIPTION =
  'Track your daily UPI & cash expenses in 3 seconds, monitor remaining monthly budget headroom, split shared bills, and keep savings separate — even offline.';

export const PUBLIC_INDEXABLE_ROUTES = ['/login', '/', '/privacy', '/terms'] as const;

export function getSiteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (explicit) {
    return explicit.replace(/\/+$/, '');
  }

  const vercelProd = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercelProd) {
    return `https://${vercelProd.replace(/^https?:\/\//, '').replace(/\/+$/, '')}`;
  }

  const vercelUrl = process.env.VERCEL_URL?.trim();
  if (vercelUrl) {
    return `https://${vercelUrl.replace(/^https?:\/\//, '').replace(/\/+$/, '')}`;
  }

  return 'https://spend-deck.vercel.app';
}

export function getGoogleSiteVerification(): string | undefined {
  const token = process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION?.trim();
  return token || undefined;
}

export function buildSoftwareApplicationJsonLd(siteUrl: string = getSiteUrl()) {
  return {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: SITE_NAME,
    applicationCategory: 'FinanceApplication',
    operatingSystem: 'Web, Android, iOS',
    url: siteUrl,
    description: SITE_DESCRIPTION,
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'INR',
    },
    featureList: [
      '3-second UPI & Cash expense logging',
      'Monthly budget runway & category spending caps',
      'Offline-first PWA storage with background sync',
      'Shared bill splitting and PDF/CSV statements',
    ],
  };
}
