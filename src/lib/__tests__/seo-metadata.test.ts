import { afterEach, describe, expect, it } from 'vitest';
import robots from '@/app/robots';
import sitemap from '@/app/sitemap';
import {
  buildSoftwareApplicationJsonLd,
  getGoogleSiteVerification,
  getSiteUrl,
} from '@/lib/seo/site';

describe('SEO Metadata, Robots & Sitemap Config', () => {
  const originalSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  const originalVercelProd = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const originalVercelUrl = process.env.VERCEL_URL;
  const originalVerification = process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION;

  afterEach(() => {
    process.env.NEXT_PUBLIC_SITE_URL = originalSiteUrl;
    process.env.VERCEL_PROJECT_PRODUCTION_URL = originalVercelProd;
    process.env.VERCEL_URL = originalVercelUrl;
    process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION = originalVerification;
  });

  it('resolves canonical site URL from NEXT_PUBLIC_SITE_URL or Vercel env cleanly', () => {
    delete process.env.NEXT_PUBLIC_SITE_URL;
    delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
    delete process.env.VERCEL_URL;
    expect(getSiteUrl()).toBe('https://spend-deck.vercel.app');

    process.env.VERCEL_PROJECT_PRODUCTION_URL = 'spenddeck.in/';
    expect(getSiteUrl()).toBe('https://spenddeck.in');

    process.env.NEXT_PUBLIC_SITE_URL = 'https://app.spenddeck.in///';
    expect(getSiteUrl()).toBe('https://app.spenddeck.in');
  });

  it('exposes public routes and blocks private app/api routes in robots.txt', () => {
    process.env.NEXT_PUBLIC_SITE_URL = 'https://spend-deck.vercel.app';
    const config = robots();
    const firstRule = Array.isArray(config.rules) ? config.rules[0] : config.rules;

    expect(config.sitemap).toBe('https://spend-deck.vercel.app/sitemap.xml');
    expect(firstRule.allow).toEqual(expect.arrayContaining(['/', '/login', '/privacy', '/terms']));
    expect(firstRule.disallow).toEqual(
      expect.arrayContaining(['/api/', '/dashboard', '/settings', '/expenses'])
    );
  });

  it('lists all public indexable URLs in sitemap.xml', () => {
    process.env.NEXT_PUBLIC_SITE_URL = 'https://spend-deck.vercel.app';
    const entries = sitemap();
    const urls = entries.map((e) => e.url);

    expect(urls).toEqual([
      'https://spend-deck.vercel.app/login',
      'https://spend-deck.vercel.app/',
      'https://spend-deck.vercel.app/privacy',
      'https://spend-deck.vercel.app/terms',
    ]);
  });

  it('generates valid SoftwareApplication JSON-LD and reads optional Google verification token', () => {
    const ld = buildSoftwareApplicationJsonLd('https://spend-deck.vercel.app');
    expect(ld['@type']).toBe('SoftwareApplication');
    expect(ld.applicationCategory).toBe('FinanceApplication');
    expect(ld.offers.price).toBe('0');
    expect(ld.url).toBe('https://spend-deck.vercel.app');

    delete process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION;
    expect(getGoogleSiteVerification()).toBeUndefined();

    process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION = 'verify-token-123';
    expect(getGoogleSiteVerification()).toBe('verify-token-123');
  });
});
