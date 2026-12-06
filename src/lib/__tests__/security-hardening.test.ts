import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
import { sanitizeCsvCell, buildCsvContent } from '@/lib/export/csvExport';
import { sanitizeHttpsUrl } from '@/lib/firebase/photo';
import { inspectExcelBufferSafety, loadSpreadsheetFile, MAX_IMPORT_FILE_BYTES } from '@/lib/import/fileReader';
import { evaluateCalculatorExpression } from '@/lib/utils/calculator';

const PROJECT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');

describe('Security Hardening Suite', () => {
  it('neutralizes CSV spreadsheet formula injection (CWE-1236) even with leading whitespace', () => {
    expect(sanitizeCsvCell('=CMD("calc")')).toBe('"\'=CMD(""calc"")"');
    expect(sanitizeCsvCell(' +1+2')).toBe('"\' +1+2"');
    expect(sanitizeCsvCell('-2+3')).toBe('"\'-2+3"');
    expect(sanitizeCsvCell('@SUM(A1:A2)')).toBe('"\'@SUM(A1:A2)"');
    expect(sanitizeCsvCell('\t=HYPERLINK("https://evil.test")')).toBe(
      '"\'\t=HYPERLINK(""https://evil.test"")"'
    );

    const csv = buildCsvContent(['Note', 'Amount'], [['=1+1', '250.00']]);
    expect(csv).toContain('"\'=1+1"');
  });

  it('rejects unsafe URL schemes and allows only HTTPS URLs in sanitizeHttpsUrl', () => {
    expect(sanitizeHttpsUrl('javascript:alert(1)')).toBeNull();
    expect(sanitizeHttpsUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
    expect(sanitizeHttpsUrl('http://example.com/avatar.png')).toBeNull();
    expect(sanitizeHttpsUrl('vbscript:msgbox(1)')).toBeNull();
    expect(sanitizeHttpsUrl('https://user:pass@lh3.googleusercontent.com/a/valid')).toBeNull();
    expect(sanitizeHttpsUrl('https://evil.test/tracker.png')).toBeNull();
    expect(sanitizeHttpsUrl('https://lh3.googleusercontent.com/a/valid')).toBe(
      'https://lh3.googleusercontent.com/a/valid'
    );
  });

  it('rejects spoofed/corrupted binary headers before SheetJS parses Excel files', () => {
    const htmlDisguised = new TextEncoder().encode('<html>bad</html>').buffer;
    expect(() => inspectExcelBufferSafety(htmlDisguised)).toThrow(/Invalid Excel archive header/i);
  });

  it('blocks arbitrary math evaluation payloads and constructor/global access in calculator', () => {
    expect(evaluateCalculatorExpression('100+45')).toBe(145);
    expect(evaluateCalculatorExpression('process.exit(1)')).toBeNull();
    expect(evaluateCalculatorExpression('window.alert(1)')).toBeNull();
    expect(evaluateCalculatorExpression('constructor')).toBeNull();
  });

  it('rejects oversized spreadsheet uploads (> 5 MB) and disallowed extensions before parsing', async () => {
    const oversized = {
      name: 'huge.csv',
      size: MAX_IMPORT_FILE_BYTES + 1,
      text: async () => '',
      arrayBuffer: async () => new ArrayBuffer(0),
    } as unknown as File;

    await expect(loadSpreadsheetFile(oversized)).rejects.toThrow(/5 MB safety limit/i);

    const badExt = {
      name: 'payload.html',
      size: 128,
      text: async () => '<script>alert(1)</script>',
      arrayBuffer: async () => new ArrayBuffer(0),
    } as unknown as File;

    await expect(loadSpreadsheetFile(badExt)).rejects.toThrow(/Unsupported file format/i);
  });

  it('enforces invite verification on household joins and default deny in firestore.rules', () => {
    const rules = readFileSync(resolve(PROJECT_ROOT, 'firestore.rules'), 'utf8');
    expect(rules).toContain('lastRedeemedInvite');
    expect(rules).toContain('getAfter(/databases/$(database)/documents/households/$(householdId)/invites/');
    expect(rules).toContain('allow read, write: if false;');
    expect(rules).toContain("isOptionalBoundedString('note', 500)");
    expect(rules).toContain('householdId == request.auth.uid');
    expect(rules).toContain('request.resource.data.date is timestamp');
    expect(rules).toContain('request.resource.data.categoryBudgets.size() <= 100');
  });

  it('ships HTTP security headers, strict CSP, and strips X-Powered-By in next.config.mjs', () => {
    const nextConfig = readFileSync(resolve(PROJECT_ROOT, 'next.config.mjs'), 'utf8');
    expect(nextConfig).toContain('poweredByHeader: false');
    expect(nextConfig).toContain('Content-Security-Policy');
    expect(nextConfig).toContain("frame-ancestors 'none'");
    expect(nextConfig).toContain('X-Frame-Options');
    expect(nextConfig).toContain('X-Content-Type-Options');
    expect(nextConfig).toContain('Strict-Transport-Security');
    expect(nextConfig).toContain('Referrer-Policy');
    expect(nextConfig).toContain('Permissions-Policy');
  });
});
