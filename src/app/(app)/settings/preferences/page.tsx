'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Smartphone } from 'lucide-react';
import { ThemeSelector } from '@/components/shared/ThemeSelector';
import { isHapticEnabled, setHapticEnabled } from '@/lib/haptics';
import { useStore } from '@/store';

export default function PreferencesPage() {
  const router = useRouter();
  const addToast = useStore((s) => s.addToast);
  const [hapticsOn, setHapticsOn] = useState(true);

  useEffect(() => {
    setHapticsOn(isHapticEnabled());
  }, []);

  const handleToggleHaptics = () => {
    const next = !hapticsOn;
    setHapticsOn(next);
    setHapticEnabled(next);
    if (next && typeof window !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(25);
      } catch {
        // ignore
      }
    }
    addToast({
      type: 'info',
      message: next ? 'Haptic feedback enabled.' : 'Haptic feedback muted.',
    });
  };

  return (
    <div className="min-h-screen pb-32 animate-fade-in">
      <div className="px-4 py-6 md:px-8 max-w-2xl mx-auto">
        <div className="flex items-center gap-4 mb-8">
          <button
            type="button"
            aria-label="Go back"
            onClick={() => router.back()}
            className="p-2 -ml-2 rounded-xl hover:bg-theme-surface transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent"
          >
            <ArrowLeft className="w-6 h-6 text-theme-primary" />
          </button>
          <h1 className="text-2xl font-bold text-theme-primary tracking-tight">Preferences</h1>
        </div>

        <div className="space-y-8">
          {/* Theme Section */}
          <section>
            <h2 className="text-sm font-semibold text-theme-secondary mb-4 uppercase tracking-wider">
              Appearance
            </h2>
            <ThemeSelector />
          </section>

          {/* Device Section */}
          <section>
            <h2 className="text-sm font-semibold text-theme-secondary mb-4 uppercase tracking-wider">
              Device Settings
            </h2>
            <div className="bg-theme-surface border border-theme-border rounded-3xl overflow-hidden">
              <button
                type="button"
                role="switch"
                aria-checked={hapticsOn}
                aria-label="Toggle haptic feedback"
                className="w-full flex items-center justify-between p-4 hover:bg-theme-elevated transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent"
                onClick={handleToggleHaptics}
              >
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 rounded-full bg-theme-positive/10 flex items-center justify-center">
                    <Smartphone className="w-5 h-5 text-theme-positive" />
                  </div>
                  <div className="text-left">
                    <div className="font-medium text-theme-primary">Haptic Feedback</div>
                    <div className="text-xs text-theme-secondary">Vibrate on interactions</div>
                  </div>
                </div>
                <div
                  className={`w-12 h-6 rounded-full relative transition-colors ${
                    hapticsOn ? 'bg-theme-accent' : 'bg-theme-elevated border border-theme-border'
                  }`}
                >
                  <div
                    className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${
                      hapticsOn ? 'right-1' : 'left-1'
                    }`}
                  />
                </div>
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
