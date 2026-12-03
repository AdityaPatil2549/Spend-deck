'use client';

import React from 'react';
import type { LegalDocumentData } from '@/lib/legal/policies';

interface LegalDocumentViewProps {
  document: LegalDocumentData;
  compact?: boolean;
}

/**
 * Shared legal clause renderer used across standalone /terms & /privacy pages
 * and the /login modal quick-view dialog.
 */
export function LegalDocumentView({ document, compact = false }: LegalDocumentViewProps) {
  return (
    <div className={compact ? 'space-y-4' : 'space-y-6'}>
      <div className="rounded-2xl border border-theme-border/60 bg-theme-base/60 p-4 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-theme-secondary">
          <span>
            Version <strong className="text-theme-primary font-mono">{document.version}</strong>
          </span>
          <span>
            Effective <strong className="text-theme-primary">{document.effectiveDate}</strong>
          </span>
        </div>
        <p className="text-xs text-theme-secondary leading-relaxed">{document.subtitle}</p>
        <p className="text-[11px] font-medium text-theme-tertiary">{document.jurisdictionNote}</p>
      </div>

      <div className={compact ? 'space-y-4' : 'space-y-5'}>
        {document.clauses.map((clause) => (
          <section
            key={clause.id}
            id={clause.id}
            className="rounded-2xl border border-theme-border/50 bg-theme-surface p-4 sm:p-5 space-y-2.5"
          >
            <h2 className="text-sm sm:text-base font-bold text-theme-primary tracking-tight">
              {clause.heading}
            </h2>
            <p className="text-xs font-medium text-theme-accent bg-theme-accent/10 border border-theme-accent/20 rounded-xl px-3 py-1.5">
              Plain-English Summary: {clause.summary}
            </p>
            <div className="space-y-2 text-xs sm:text-sm text-theme-secondary leading-relaxed">
              {clause.paragraphs.map((para, idx) => (
                <p key={idx}>{para}</p>
              ))}
            </div>
            {clause.bullets && clause.bullets.length > 0 && (
              <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm text-theme-secondary leading-relaxed">
                {clause.bullets.map((bullet, idx) => (
                  <li key={idx}>{bullet}</li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
