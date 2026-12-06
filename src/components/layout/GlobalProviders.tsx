'use client';

import React, { useEffect, useState } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { useTheme } from 'next-themes';
import { getQueryClient } from '@/lib/react-query';
import { TooltipProvider } from '@/components/ui/Tooltip';
import { useAuthListener } from '@/hooks/useAuth';
import { useOutboxSync } from '@/hooks/useOutboxSync';
import { Toaster } from '@/components/ui/Toaster';
import { PwaServiceWorker } from '@/components/shared/PwaServiceWorker';

function OutboxSyncManager() {
  useOutboxSync();
  return null;
}

function LegacyThemeMigrator() {
  const { theme, setTheme } = useTheme();
  useEffect(() => {
    if (theme === 'atelier-paper' || theme === 'earthy') {
      setTheme('riviera-maritime');
    }
  }, [theme, setTheme]);
  return null;
}

export const GlobalProviders = ({ children }: { children: React.ReactNode }) => {
  const [queryClient] = useState(() => getQueryClient());
  useAuthListener();
  
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider delayDuration={200}>
        {children}
        <LegacyThemeMigrator />
        <OutboxSyncManager />
        <PwaServiceWorker />
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
};

