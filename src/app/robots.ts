import type { MetadataRoute } from 'next';
import { getSiteUrl } from '@/lib/seo/site';

export default function robots(): MetadataRoute.Robots {
  const siteUrl = getSiteUrl();

  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/login', '/privacy', '/terms'],
        disallow: [
          '/api/',
          '/dashboard',
          '/transactions',
          '/expenses',
          '/accounts',
          '/goals',
          '/scheduled',
          '/split',
          '/analytics',
          '/calendar',
          '/tags',
          '/more',
          '/settings',
          '/onboarding',
          '/day',
          '/custom',
          '/savings',
          '/~offline',
        ],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  };
}
