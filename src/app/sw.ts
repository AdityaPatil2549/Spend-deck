import { defaultCache, PAGES_CACHE_NAME } from "@serwist/next/worker";
import {
  ExpirationPlugin,
  NetworkFirst,
  Serwist,
  type PrecacheEntry,
  type RuntimeCaching,
  type SerwistGlobalConfig,
} from "serwist";

interface SwExtendableEvent {
  waitUntil(promise: Promise<unknown>): void;
}

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
    addEventListener(type: "install", listener: (event: SwExtendableEvent) => void): void;
  }
}

declare const self: WorkerGlobalScope;

const OFFLINE_SHELL_CACHE = "spenddeck-app-shell-v1";
const CORE_OFFLINE_ROUTES = [
  "/~offline",
  "/dashboard",
  "/transactions",
  "/expenses",
  "/accounts",
  "/goals",
  "/scheduled",
  "/split",
  "/analytics",
  "/calendar",
  "/tags",
  "/more",
  "/settings",
  "/login",
] as const;

const offlineDocumentRules: RuntimeCaching[] = [
  {
    matcher: ({ request, url: { pathname }, sameOrigin }) =>
      sameOrigin &&
      !pathname.startsWith("/api/") &&
      !pathname.startsWith("/__/auth/") &&
      (request.mode === "navigate" || request.destination === "document"),
    handler: new NetworkFirst({
      cacheName: PAGES_CACHE_NAME.html,
      networkTimeoutSeconds: 4,
      matchOptions: {
        ignoreSearch: true,
      },
      plugins: [
        new ExpirationPlugin({
          maxEntries: 64,
          maxAgeSeconds: 30 * 24 * 60 * 60,
          maxAgeFrom: "last-used",
        }),
      ],
    }),
  },
  {
    matcher: ({ request, url: { pathname }, sameOrigin }) =>
      sameOrigin &&
      !pathname.startsWith("/api/") &&
      !pathname.startsWith("/__/auth/") &&
      request.headers.get("RSC") === "1",
    handler: new NetworkFirst({
      cacheName: PAGES_CACHE_NAME.rsc,
      networkTimeoutSeconds: 3,
      matchOptions: {
        ignoreSearch: true,
      },
      plugins: [
        new ExpirationPlugin({
          maxEntries: 64,
          maxAgeSeconds: 7 * 24 * 60 * 60,
          maxAgeFrom: "last-used",
        }),
      ],
    }),
  },
];

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  // Disabled to prevent Firefox/Zen offline navigation preload rejections
  navigationPreload: false,
  runtimeCaching: [...offlineDocumentRules, ...defaultCache],
});

// Explicitly warm-cache static app shell routes & /~offline on install because
// @serwist/next bundles sw.js before Next.js emits static .html pages.
self.addEventListener("install", (event: SwExtendableEvent) => {
  event.waitUntil(
    (async () => {
      const shellCache = await caches.open(OFFLINE_SHELL_CACHE);
      await Promise.allSettled(
        CORE_OFFLINE_ROUTES.map(async (route) => {
          try {
            const response = await fetch(route, { cache: "reload" });
            if (response.ok && !response.redirected) {
              await shellCache.put(route, response);
            }
          } catch {
            // Skip individual failures cleanly so offline install succeeds
          }
        })
      );
    })()
  );
});

// Serve cached app shell routes or /~offline on failed document navigations
serwist.setCatchHandler(async ({ request }) => {
  if (request.destination === "document" || request.mode === "navigate") {
    const reqUrl = new URL(request.url);
    const normalizedPath = reqUrl.pathname;

    const pagesCache = await caches.open(PAGES_CACHE_NAME.html);
    const fromPages =
      (await pagesCache.match(request, { ignoreSearch: true })) ||
      (await pagesCache.match(normalizedPath, { ignoreSearch: true }));
    if (fromPages) return fromPages;

    const shellCache = await caches.open(OFFLINE_SHELL_CACHE);
    const fromShell =
      (await shellCache.match(request, { ignoreSearch: true })) ||
      (await shellCache.match(normalizedPath, { ignoreSearch: true }));
    if (fromShell) return fromShell;

    const precacheOffline = await serwist.matchPrecache("/~offline");
    if (precacheOffline) return precacheOffline;

    const shellOffline =
      (await shellCache.match("/~offline", { ignoreSearch: true })) ||
      (await pagesCache.match("/~offline", { ignoreSearch: true }));
    if (shellOffline) return shellOffline;

    return new Response(
      '<!doctype html><html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>SpendDeck Offline</title><style>body{font-family:system-ui,-apple-system,sans-serif;background:#FAF6EE;color:#0D2847;display:flex;min-height:100vh;align-items:center;justify-content:center;margin:0;padding:24px}main{max-width:380px;background:#fff;border:1px solid #D6CCB8;border-radius:16px;padding:24px;text-align:center}a,button{display:inline-block;margin-top:12px;padding:10px 16px;border-radius:10px;background:#C93A22;color:#fff;text-decoration:none;border:0;font-weight:600;cursor:pointer}</style></head><body><main><h1>You are offline</h1><p>This route was not cached yet, but your local SpendDeck data is safe.</p><a href="/dashboard">Open Dashboard</a></main></body></html>',
      {
        status: 200,
        headers: { "Content-Type": "text/html; charset=utf-8" },
      }
    );
  }

  return Response.error();
});

serwist.addEventListeners();
