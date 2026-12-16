'use client';

import { useEffect } from 'react';

/**
 * PwaServiceWorker registers the Serwist service worker (/sw.js)
 * and checks for updates when connectivity is restored.
 * Visual offline/sync status is rendered by OfflineIndicator.
 */
export const PwaServiceWorker = () => {
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
      return;
    }

    const registerWorker = async () => {
      try {
        const registration = await navigator.serviceWorker.register('/sw.js', {
          scope: '/',
          updateViaCache: 'none',
        });
        void registration.update().catch(() => {});
      } catch (err) {
        // Silently catch in dev or if sw.js is not yet generated
        console.debug('[PWA] Service Worker registration skipped:', err);
      }
    };

    if (document.readyState === 'complete') {
      registerWorker();
    } else {
      window.addEventListener('load', registerWorker);
      return () => window.removeEventListener('load', registerWorker);
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

    const handleOnline = () => {
      void navigator.serviceWorker
        .getRegistration('/')
        .then((reg) => reg?.update())
        .catch(() => {});
    };

    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  return null;
};
