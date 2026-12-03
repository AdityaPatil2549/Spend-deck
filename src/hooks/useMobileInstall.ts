'use client';

import { useState, useEffect, useCallback } from 'react';
import { useStore } from '@/store';

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
  prompt(): Promise<void>;
}

// Global cached prompt so early window events are not lost across component lifecycles
let globalDeferredPrompt: BeforeInstallPromptEvent | null = null;
const promptListeners = new Set<(prompt: BeforeInstallPromptEvent | null) => void>();
const installListeners = new Set<(installed: boolean) => void>();

function notifyInstalled(installed: boolean) {
  installListeners.forEach((listener) => listener(installed));
}

function isStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    // @ts-expect-error - iOS Safari specific property
    navigator.standalone === true ||
    document.referrer.includes('android-app://')
  );
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    globalDeferredPrompt = e as BeforeInstallPromptEvent;
    promptListeners.forEach((listener) => listener(globalDeferredPrompt));
    if (!isStandaloneMode()) {
      try {
        localStorage.removeItem('spendwise_app_installed');
      } catch {}
      notifyInstalled(false);
    }
  });

  window.addEventListener('appinstalled', () => {
    globalDeferredPrompt = null;
    promptListeners.forEach((listener) => listener(null));
    try {
      localStorage.setItem('spendwise_app_installed', 'true');
    } catch {}
    notifyInstalled(true);
  });
}

export function useMobileInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(() => globalDeferredPrompt);
  const [isMobile, setIsMobile] = useState<boolean>(false);
  const [isIOS, setIsIOS] = useState<boolean>(false);
  const [isAndroid, setIsAndroid] = useState<boolean>(false);
  const [isStandalone, setIsStandalone] = useState<boolean>(false);
  const [isInstalled, setIsInstalled] = useState<boolean>(false);

  const isDownloadSheetOpen = useStore((s) => s.isDownloadSheetOpen);
  const openDownloadSheet = useStore((s) => s.openDownloadSheet);
  const closeDownloadSheet = useStore((s) => s.closeDownloadSheet);
  const addToast = useStore((s) => s.addToast);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const ua = navigator.userAgent || '';
    const iosCheck = /iPhone|iPad|iPod/i.test(ua);
    const androidCheck = /Android/i.test(ua);
    const mobileScreen = window.innerWidth < 768 || iosCheck || androidCheck || /Mobile|Silk|Kindle/i.test(ua);

    const standaloneCheck = isStandaloneMode();

    setIsIOS(iosCheck);
    setIsAndroid(androidCheck);
    setIsMobile(mobileScreen);
    setIsStandalone(standaloneCheck);

    let storedInstalled = false;
    try {
      storedInstalled = localStorage.getItem('spendwise_app_installed') === 'true';
    } catch {}
    setIsInstalled(standaloneCheck || storedInstalled);

    // Check installed related web apps where browser supports it
    const navWithApps = navigator as Navigator & {
      getInstalledRelatedApps?: () => Promise<Array<{ platform?: string; url?: string; id?: string }>>;
    };
    if (!standaloneCheck && typeof navWithApps.getInstalledRelatedApps === 'function') {
      navWithApps
        .getInstalledRelatedApps()
        .then((apps) => {
          if (Array.isArray(apps) && apps.length > 0) {
            setIsInstalled(true);
            try {
              localStorage.setItem('spendwise_app_installed', 'true');
            } catch {}
          }
        })
        .catch(() => {});
    }

    const handlePromptUpdate = (p: BeforeInstallPromptEvent | null) => {
      setDeferredPrompt(p);
    };
    const handleInstallUpdate = (installed: boolean) => {
      setIsInstalled(installed || isStandaloneMode());
    };

    promptListeners.add(handlePromptUpdate);
    installListeners.add(handleInstallUpdate);

    const handleResize = () => {
      const isMob = window.innerWidth < 768 || iosCheck || androidCheck;
      setIsMobile(isMob);
    };

    window.addEventListener('resize', handleResize);

    return () => {
      promptListeners.delete(handlePromptUpdate);
      installListeners.delete(handleInstallUpdate);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  const promptInstall = useCallback(async (): Promise<'accepted' | 'dismissed' | 'manual_guide'> => {
    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === 'accepted') {
          globalDeferredPrompt = null;
          setDeferredPrompt(null);
          setIsInstalled(true);
          try {
            localStorage.setItem('spendwise_app_installed', 'true');
          } catch {}
          addToast({
            type: 'success',
            message: 'SpendDeck installed successfully! Launch it anytime from your home screen.',
          });
          closeDownloadSheet();
          return 'accepted';
        } else {
          return 'dismissed';
        }
      } catch {
        return 'manual_guide';
      }
    }
    return 'manual_guide';
  }, [deferredPrompt, addToast, closeDownloadSheet]);

  return {
    isMobile,
    isIOS,
    isAndroid,
    isStandalone,
    isInstalled,
    canPromptDirectly: !!deferredPrompt,
    promptInstall,
    isDownloadSheetOpen,
    openDownloadSheet,
    closeDownloadSheet,
  };
}
