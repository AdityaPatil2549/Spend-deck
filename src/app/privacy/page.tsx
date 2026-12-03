'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, Scales, ShieldCheck } from '@phosphor-icons/react/dist/ssr';
import { PRIVACY_POLICY } from '@/lib/legal/policies';
import { LegalDocumentView } from '@/components/legal/LegalDocumentView';
import { BrandLogo } from '@/components/ui/BrandLogo';

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-theme-base text-theme-primary">
      <header className="sticky top-0 z-20 border-b border-theme-border/60 bg-theme-surface/90 backdrop-blur-md">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-theme-border/60 bg-theme-base hover:bg-theme-elevated text-xs font-semibold text-theme-secondary hover:text-theme-primary transition-colors shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Back</span>
            </Link>
            <div className="flex items-center gap-2 min-w-0">
              <BrandLogo size="sm" showText={false} />
              <span className="font-display font-bold text-sm sm:text-base truncate">
                SpendDeck Legal
              </span>
            </div>
          </div>

          <Link
            href="/terms"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-theme-accent/10 text-theme-accent hover:bg-theme-accent/20 text-xs font-semibold transition-colors shrink-0"
          >
            <Scales className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Terms of Service</span>
          </Link>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-theme-accent/10 border border-theme-accent/25 text-theme-accent text-xs font-semibold">
            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Data Protection Notice</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-theme-primary">
            {PRIVACY_POLICY.title}
          </h1>
        </div>

        <LegalDocumentView document={PRIVACY_POLICY} />
      </main>
    </div>
  );
}
