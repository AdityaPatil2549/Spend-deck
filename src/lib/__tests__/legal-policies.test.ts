import { describe, expect, it } from 'vitest';
import {
  LEGAL_EFFECTIVE_DATE,
  LEGAL_VERSION,
  PRIVACY_POLICY,
  TERMS_OF_SERVICE,
} from '@/lib/legal/policies';

describe('Legal Policies & Transparency Disclosures', () => {
  it('maintains synchronized current version and effective date across Terms and Privacy Policy', () => {
    expect(LEGAL_VERSION).toBe('v2.5');
    expect(LEGAL_EFFECTIVE_DATE).toBe('December 17, 2026');
    expect(TERMS_OF_SERVICE.version).toBe(LEGAL_VERSION);
    expect(PRIVACY_POLICY.version).toBe(LEGAL_VERSION);
    expect(TERMS_OF_SERVICE.effectiveDate).toBe(LEGAL_EFFECTIVE_DATE);
    expect(PRIVACY_POLICY.effectiveDate).toBe(LEGAL_EFFECTIVE_DATE);
  });

  it('discloses UPI & Cash Savings separation, PDF exports, and offline outbox sync in Terms', () => {
    const joined = TERMS_OF_SERVICE.clauses
      .map((c) => `${c.heading} ${c.paragraphs.join(' ')} ${(c.bullets ?? []).join(' ')}`)
      .join(' ');

    expect(joined).toContain('UPI Savings');
    expect(joined).toContain('Cash Savings');
    expect(joined).toContain('Spend from Savings');
    expect(joined).toContain('Monthly PDF Statements');
    expect(joined).toContain('IndexedDB');
    expect(joined).toContain('outbox');
  });

  it('discloses local caches, AI forecast data minimization, and Vercel telemetry in Privacy Policy', () => {
    const joined = PRIVACY_POLICY.clauses
      .map((c) => `${c.heading} ${c.paragraphs.join(' ')} ${(c.bullets ?? []).join(' ')}`)
      .join(' ');

    expect(joined).toContain('SpendWiseLocalDB');
    expect(joined).toContain('localStorage');
    expect(joined).toContain('Vercel Analytics');
    expect(joined).toContain('Vercel Speed Insights');
    expect(joined).toContain('/api/ai/predict');
    expect(joined).toContain('NEVER sent to Gemini');
    expect(joined).toContain('Upstash Redis');
  });
});
