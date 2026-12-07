import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';

const PROJECT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');

describe('PWA Offline Support & Service Worker Config', () => {
  it('enables cacheOnNavigation and disables forced reloadOnOnline in next.config.mjs', () => {
    const nextConfig = readFileSync(resolve(PROJECT_ROOT, 'next.config.mjs'), 'utf8');
    expect(nextConfig).toContain('cacheOnNavigation: true');
    expect(nextConfig).toContain('reloadOnOnline: false');
    expect(nextConfig).toContain("worker-src 'self'");
  });

  it('pre-caches core static routes including /~offline and /goals on SW install', () => {
    const sw = readFileSync(resolve(PROJECT_ROOT, 'src/app/sw.ts'), 'utf8');
    for (const route of [
      '/~offline',
      '/dashboard',
      '/transactions',
      '/expenses',
      '/accounts',
      '/goals',
      '/scheduled',
      '/split',
      '/analytics',
      '/calendar',
      '/more',
      '/settings',
      '/login',
    ]) {
      expect(sw).toContain(`"${route}"`);
    }
    expect(sw).toContain('self.addEventListener("install"');
  });

  it('handles offline document navigations with ignoreSearch cache fallback and /~offline catch handler', () => {
    const sw = readFileSync(resolve(PROJECT_ROOT, 'src/app/sw.ts'), 'utf8');
    expect(sw).toContain('navigationPreload: false');
    expect(sw).toContain('request.mode === "navigate" || request.destination === "document"');
    expect(sw).toContain('ignoreSearch: true');
    expect(sw).toContain('serwist.setCatchHandler');
    expect(sw).toContain('PAGES_CACHE_NAME.html');
    expect(sw).toContain('OFFLINE_SHELL_CACHE');
  });
});
