'use client';

import * as React from 'react';
import { Toaster as SonnerToaster } from 'sonner';

/**
 * Modern Linear-grade stacked notification manager powered by Sonner.
 * Replaces legacy custom toasts with spring-physics swipe gestures,
 * interactive 1-click Undo action buttons, and automatic theme adaptation.
 */
export const Toaster = () => {
  return (
    <SonnerToaster
      position="bottom-right"
      richColors
      closeButton
      toastOptions={{
        className:
          'rounded-2xl border border-theme-border bg-theme-surface text-theme-primary shadow-lg font-sans text-sm',
      }}
    />
  );
};
