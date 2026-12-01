import { format } from 'date-fns';
import { DEFAULT_CATEGORY_ID } from '@/config/categories';
import { MAX_EXPENSE_AMOUNT, MAX_NOTE_LENGTH } from '@/config/constants';
import { predictCategory } from '@/lib/ml/categorizer';
import { toPaise } from '@/lib/money';
import type { AccountDocument, CategoryDocument, ExpenseDocument } from '@/types/firestore';

export type ImportTransactionType = 'expense' | 'income';

export interface ColumnMapping {
  dateCol: number | null;
  timeCol: number | null;
  amountCol: number | null;
  debitCol: number | null;
  creditCol: number | null;
  typeCol: number | null;
  noteCol: number | null;
  payeeCol: number | null;
  categoryCol: number | null;
  accountCol: number | null;
}

export interface HeaderDetectionResult {
  headerRowIndex: number;
  hasHeader: boolean;
  headers: string[];
}

export type SignConvention = 'auto' | 'negative-is-expense' | 'positive-is-expense';

export interface ParsedImportRow {
  rowIndex: number;
  rawRow: string[];
  date: Date | null;
  dateKey: string | null;
  amount: number | null;
  type: ImportTransactionType;
  note: string;
  categoryId: string;
  categoryPredicted: boolean;
  accountId: string;
  isDuplicate: boolean;
  error: string | null;
}

export interface TransformMatrixOptions {
  matrix: string[][];
  headerRowIndex: number;
  hasHeader: boolean;
  mapping: ColumnMapping;
  signConvention: SignConvention;
  categories: CategoryDocument[];
  categoriesMap: Map<string, CategoryDocument>;
  accounts: AccountDocument[];
  existingExpenses: ExpenseDocument[];
}

const MONTH_NAMES: Record<string, number> = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
};

const HEADER_RULES: Array<{ field: keyof ColumnMapping; patterns: RegExp[]; weight: number }> = [
  {
    field: 'dateCol',
    weight: 4,
    patterns: [/^(txn\s*)?(transaction\s*)?(value\s*)?(posting\s*)?(posted\s*)?date$/i, /\bdate\b/i, /\bday\b/i, /timestamp/i],
  },
  {
    field: 'timeCol',
    weight: 3,
    patterns: [/^time$/i, /txn\s*time/i],
  },
  {
    field: 'debitCol',
    weight: 4,
    patterns: [/^debit(\s*amt|\s*amount)?$/i, /^withdrawal(\s*amt|\s*amount)?$/i, /^paid\s*out$/i, /\bdebit\b/i, /\bwithdrawal\b/i],
  },
  {
    field: 'creditCol',
    weight: 4,
    patterns: [/^credit(\s*amt|\s*amount)?$/i, /^deposit(\s*amt|\s*amount)?$/i, /^paid\s*in$/i, /\bcredit\b/i, /\bdeposit\b/i],
  },
  {
    field: 'amountCol',
    weight: 4,
    patterns: [/^(transaction\s*)?amount$/i, /^amt$/i, /^value$/i, /^total$/i, /^cost$/i, /^price$/i, /\bamount\b/i, /\brs\b|\binr\b/i],
  },
  {
    field: 'typeCol',
    weight: 3,
    patterns: [/^(txn\s*)?(transaction\s*)?type$/i, /^dr\s*\/\s*cr$/i, /^cr\s*\/\s*dr$/i, /^flow$/i, /^kind$/i],
  },
  {
    field: 'noteCol',
    weight: 3,
    patterns: [
      /^(note|notes|description|narration|particulars|details|memo|remarks|comment|comments)$/i,
      /\b(narration|particulars|description|remark|memo|note)\b/i,
    ],
  },
  {
    field: 'payeeCol',
    weight: 2,
    patterns: [/^(payee|merchant|title|item|name|vendor|recipient|to\s*\/\s*from|counterparty)$/i, /\b(payee|merchant|vendor)\b/i],
  },
  {
    field: 'categoryCol',
    weight: 3,
    patterns: [/^(category|cat|group|label|tag|tags|sub.?category)$/i, /\bcategory\b/i],
  },
  {
    field: 'accountCol',
    weight: 3,
    patterns: [/^(account|wallet|savings(\s*account)?|payment(\s*mode|\s*method)?|method|mode|source|card|bank)$/i, /\b(account|wallet|savings|payment)\b/i],
  },
];

const CATEGORY_SYNONYMS: Array<{ pattern: RegExp; categoryId: string }> = [
  { pattern: /\b(food|dining|meal|restaurant|eat|lunch|dinner|breakfast|takeout)\b/i, categoryId: 'food' },
  { pattern: /\b(snack|chai|tea|coffee|cafe|bakery|beverage|drink)\b/i, categoryId: 'snacks' },
  { pattern: /\b(grocer|supermarket|mart|vegetable|milk|dairy|provisions)\b/i, categoryId: 'groceries' },
  { pattern: /\b(transport|travel|commute|cab|taxi|auto|bus|metro|train|fuel|petrol|uber|ola|flight)\b/i, categoryId: 'transport' },
  { pattern: /\b(rent|hostel|housing|pg|accommodation|lease|maintenance|utility|utilities|electric|water|gas)\b/i, categoryId: 'rent' },
  { pattern: /\b(recharge|mobile|internet|wifi|broadband|phone|telecom|bill)\b/i, categoryId: 'recharge' },
  { pattern: /\b(book|study|course|textbook|library)\b/i, categoryId: 'books' },
  { pattern: /\b(stationery|print|xerox|pen|notebook|supplies)\b/i, categoryId: 'stationery' },
  { pattern: /\b(tuition|fee|fees|college|exam|school|coaching|education)\b/i, categoryId: 'tuition' },
  { pattern: /\b(shop|cloth|apparel|fashion|electronics|amazon|flipkart|online\s*shop)\b/i, categoryId: 'shopping' },
  { pattern: /\b(entertain|movie|cinema|stream|netflix|spotify|game|gaming|music|fun|outing)\b/i, categoryId: 'entertainment' },
  { pattern: /\b(med|health|doctor|pharmacy|clinic|hospital|fitness|gym)\b/i, categoryId: 'medical' },
  { pattern: /\b(salary|wage|stipend|payroll)\b/i, categoryId: 'salary' },
  { pattern: /\b(allowance|pocket\s*money|home)\b/i, categoryId: 'allowance' },
  { pattern: /\b(freelance|consult|gig|side\s*hustle|project)\b/i, categoryId: 'freelance' },
  { pattern: /\b(gift|refund|cashback|bonus|reward|interest|dividend)\b/i, categoryId: 'other_income' },
];

/**
 * Detect most likely delimiter across ',', ';', '\t', and '|'.
 */
export function detectDelimiter(text: string): string {
  const sampleLines = text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 12);

  if (sampleLines.length === 0) return ',';

  const candidates = [',', '\t', ';', '|'];
  let bestDelimiter = ',';
  let bestScore = -1;

  for (const delim of candidates) {
    const counts = sampleLines.map((line) => parseSingleCsvLine(line, delim).length);
    const multiColCounts = counts.filter((c) => c > 1);
    if (multiColCounts.length === 0) continue;

    // Consistent multi-column split scores higher
    const modeCount = multiColCounts.reduce<Record<number, number>>((acc, c) => {
      acc[c] = (acc[c] || 0) + 1;
      return acc;
    }, {});
    const maxFreq = Math.max(...Object.values(modeCount));
    const avgCols = multiColCounts.reduce((a, b) => a + b, 0) / multiColCounts.length;
    const score = maxFreq * 10 + avgCols;
    if (score > bestScore) {
      bestScore = score;
      bestDelimiter = delim;
    }
  }

  return bestDelimiter;
}

function parseSingleCsvLine(line: string, delimiter: string): string[] {
  const row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field.trim());
      field = '';
    } else {
      field += ch;
    }
  }
  row.push(field.trim());
  return row;
}

/**
 * RFC-4180 compliant delimited text parser with automatic delimiter & BOM handling.
 */
export function parseDelimitedText(rawText: string): string[][] {
  const text = rawText.replace(/^\uFEFF/, '');
  if (!text.trim()) return [];

  const delimiter = detectDelimiter(text);
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentField += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentField += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      currentRow.push(currentField.trim());
      currentField = '';
    } else if (ch === '\r' && next === '\n') {
      currentRow.push(currentField.trim());
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      currentRow.push(currentField.trim());
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
    } else {
      currentField += ch;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    rows.push(currentRow);
  }

  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

/**
 * Normalize raw 2D grid (e.g. from SheetJS) to trimmed string[][] without blank rows.
 */
export function normalizeSpreadsheetMatrix(rawMatrix: unknown[][]): string[][] {
  return rawMatrix
    .map((row) =>
      (Array.isArray(row) ? row : []).map((cell) => {
        if (cell === null || cell === undefined) return '';
        if (cell instanceof Date && !Number.isNaN(cell.getTime())) {
          return format(cell, 'yyyy-MM-dd HH:mm');
        }
        return String(cell).trim();
      })
    )
    .filter((row) => row.some((cell) => cell !== ''));
}

function scoreHeaderRow(row: string[]): number {
  const nonEmpty = row.filter((c) => c.trim() !== '');
  if (nonEmpty.length < 2) return -5;

  let score = 0;
  const matchedFields = new Set<string>();

  for (const cell of nonEmpty) {
    const trimmed = cell.trim();
    if (!trimmed) continue;

    // Penalize pure numbers or pure dates acting as headers
    if (/^[\d₹$€£,.\-+()\s]+$/.test(trimmed)) {
      score -= 2;
      continue;
    }
    if (/^\d{4}[-/]\d{1,2}[-/]\d{1,2}$/.test(trimmed) || /^\d{1,2}[-/]\d{1,2}[-/]\d{2,4}$/.test(trimmed)) {
      score -= 3;
      continue;
    }

    for (const rule of HEADER_RULES) {
      if (rule.patterns.some((re) => re.test(trimmed))) {
        if (!matchedFields.has(rule.field)) {
          score += rule.weight;
          matchedFields.add(rule.field);
        } else {
          score += 1;
        }
        break;
      }
    }
  }

  return score;
}

export function buildHeadersForRow(row: string[], width: number): string[] {
  const seen = new Map<string, number>();
  const headers: string[] = [];
  for (let i = 0; i < width; i += 1) {
    const raw = (row[i] || '').trim();
    const base = raw || `Column ${i + 1}`;
    const count = seen.get(base) || 0;
    seen.set(base, count + 1);
    headers.push(count > 0 ? `${base} (${count + 1})` : base);
  }
  return headers;
}

/**
 * Scan the first 25 non-empty rows to skip bank/export preamble banners and find the real header row.
 */
export function detectHeaderRow(matrix: string[][]): HeaderDetectionResult {
  if (matrix.length === 0) {
    return { headerRowIndex: 0, hasHeader: false, headers: [] };
  }

  const maxScan = Math.min(25, matrix.length);
  const maxWidth = Math.max(...matrix.slice(0, maxScan).map((r) => r.length), 1);

  let bestIdx = 0;
  let bestScore = -Infinity;

  for (let i = 0; i < maxScan; i += 1) {
    const s = scoreHeaderRow(matrix[i]);
    if (s > bestScore) {
      bestScore = s;
      bestIdx = i;
    }
  }

  if (bestScore >= 3) {
    return {
      headerRowIndex: bestIdx,
      hasHeader: true,
      headers: buildHeadersForRow(matrix[bestIdx], maxWidth),
    };
  }

  // Fallback: check if row 0 is purely non-numeric short labels
  const row0 = matrix[0];
  const nonEmpty0 = row0.filter((c) => c !== '');
  const looksLikeLabels =
    nonEmpty0.length >= 2 &&
    nonEmpty0.every((c) => c.length <= 32 && !parseFlexibleAmount(c) && !parseFlexibleDate(c));

  if (looksLikeLabels) {
    return {
      headerRowIndex: 0,
      hasHeader: true,
      headers: buildHeadersForRow(row0, maxWidth),
    };
  }

  const syntheticHeaders = Array.from({ length: maxWidth }, (_, idx) => `Column ${idx + 1}`);
  return {
    headerRowIndex: 0,
    hasHeader: false,
    headers: syntheticHeaders,
  };
}

/**
 * Parse currency strings like "₹1,25,000.50", "(250.00)", "420.00 Dr", "+5000 Cr", "-₹85".
 */
export function parseFlexibleAmount(
  raw: string | number | undefined | null
): { value: number; hintType?: ImportTransactionType; hadSign: boolean } | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw === 0) return null;
    if (Math.abs(raw) > MAX_EXPENSE_AMOUNT) return null;
    return {
      value: Math.round(Math.abs(raw) * 100) / 100,
      hintType: raw < 0 ? 'expense' : undefined,
      hadSign: raw < 0,
    };
  }

  let text = String(raw).trim();
  if (!text || text === '-' || text === '--' || /^n\/?a$/i.test(text)) return null;

  let hintType: ImportTransactionType | undefined;
  let hadSign = false;

  if (/\b(cr|credit)\.?$/i.test(text)) {
    hintType = 'income';
    text = text.replace(/\b(cr|credit)\.?$/i, '').trim();
  } else if (/\b(dr|debit)\.?$/i.test(text)) {
    hintType = 'expense';
    text = text.replace(/\b(dr|debit)\.?$/i, '').trim();
  }

  if (/^\(.*\)$/.test(text)) {
    hadSign = true;
    hintType = hintType || 'expense';
    text = text.slice(1, -1).trim();
  }

  // Strip currency codes & symbols
  text = text.replace(/^(INR|RS\.?|USD|EUR|GBP)\s*/i, '').replace(/[₹$€£,\s]/g, '');

  if (text.startsWith('-')) {
    hadSign = true;
    hintType = hintType || 'expense';
    text = text.slice(1);
  } else if (text.startsWith('+')) {
    hadSign = true;
    hintType = hintType || 'income';
    text = text.slice(1);
  }

  if (!/^\d+(\.\d+)?$/.test(text)) return null;
  const num = Number(text);
  if (!Number.isFinite(num) || num <= 0 || num > MAX_EXPENSE_AMOUNT) return null;

  return {
    value: Math.round(num * 100) / 100,
    hintType,
    hadSign,
  };
}

function buildValidDate(year: number, monthIndex: number, day: number, hours = 12, minutes = 0): Date | null {
  if (year < 1990 || year > 2100 || monthIndex < 0 || monthIndex > 11 || day < 1 || day > 31) {
    return null;
  }
  const d = new Date(year, monthIndex, day, hours, minutes, 0, 0);
  if (d.getFullYear() !== year || d.getMonth() !== monthIndex || d.getDate() !== day) {
    return null;
  }
  return d;
}

function detectPreferDayFirst(dateValues: string[]): boolean {
  let dmyEvidence = 0;
  let mdyEvidence = 0;

  for (const val of dateValues) {
    const m = val.trim().match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})/);
    if (!m) continue;
    const first = Number(m[1]);
    const second = Number(m[2]);
    if (first > 12 && second <= 12) dmyEvidence += 1;
    if (second > 12 && first <= 12) mdyEvidence += 1;
  }

  if (mdyEvidence > dmyEvidence) return false;
  return true;
}

/**
 * Parse ISO, DD/MM/YYYY, MM/DD/YYYY, DD-MMM-YYYY, MMM DD YYYY, and Excel serial dates.
 */
export function parseFlexibleDate(
  raw: string | number | Date | undefined | null,
  preferDayFirst = true,
  rawTime?: string
): Date | null {
  if (raw === null || raw === undefined) return null;

  let hours = 12;
  let minutes = 0;
  if (rawTime) {
    const tm = rawTime.trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm)?$/i);
    if (tm) {
      hours = Number(tm[1]);
      minutes = Number(tm[2]);
      const meridiem = tm[3]?.toLowerCase();
      if (meridiem === 'pm' && hours < 12) hours += 12;
      if (meridiem === 'am' && hours === 12) hours = 0;
      if (hours > 23 || minutes > 59) {
        hours = 12;
        minutes = 0;
      }
    }
  }

  if (raw instanceof Date) {
    return Number.isNaN(raw.getTime()) ? null : raw;
  }

  if (typeof raw === 'number' || /^\d{5}(\.\d+)?$/.test(String(raw).trim())) {
    const serial = typeof raw === 'number' ? raw : Number(String(raw).trim());
    // Excel serial dates: 1900 epoch (~25569 = 1970-01-01) through ~2099
    if (serial >= 25569 && serial <= 73050) {
      const utcMs = Math.round((serial - 25569) * 86400 * 1000);
      const dt = new Date(utcMs);
      return buildValidDate(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate(), hours, minutes);
    }
  }

  const text = String(raw).trim();
  if (!text) return null;

  // 1) YYYY-MM-DD or YYYY/MM/DD (with optional time)
  const isoMatch = text.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s](\d{1,2}):(\d{2}))?/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]) - 1;
    const d = Number(isoMatch[3]);
    const h = isoMatch[4] ? Number(isoMatch[4]) : hours;
    const min = isoMatch[5] ? Number(isoMatch[5]) : minutes;
    return buildValidDate(y, m, d, h, min);
  }

  // 2) DD-MMM-YYYY or DD MMM YYYY (e.g. 14-Nov-2026 or 14 Nov 26)
  const dMonY = text.match(/^(\d{1,2})[\s./-]+([A-Za-z]{3,9})[\s,./-]+(\d{2,4})/);
  if (dMonY) {
    const monthIdx = MONTH_NAMES[dMonY[2].toLowerCase()];
    if (monthIdx !== undefined) {
      let y = Number(dMonY[3]);
      if (y < 100) y += 2000;
      return buildValidDate(y, monthIdx, Number(dMonY[1]), hours, minutes);
    }
  }

  // 3) MMM DD, YYYY (e.g. Nov 14, 2026)
  const monDY = text.match(/^([A-Za-z]{3,9})[\s./-]+(\d{1,2})[\s,./-]+(\d{2,4})/);
  if (monDY) {
    const monthIdx = MONTH_NAMES[monDY[1].toLowerCase()];
    if (monthIdx !== undefined) {
      let y = Number(monDY[3]);
      if (y < 100) y += 2000;
      return buildValidDate(y, monthIdx, Number(monDY[2]), hours, minutes);
    }
  }

  // 4) Numeric slash/dash/dot dates: DD/MM/YYYY or MM/DD/YYYY
  const numeric = text.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})(?:\s+(\d{1,2}):(\d{2}))?/);
  if (numeric) {
    const p1 = Number(numeric[1]);
    const p2 = Number(numeric[2]);
    let y = Number(numeric[3]);
    if (y < 100) y += 2000;
    const h = numeric[4] ? Number(numeric[4]) : hours;
    const min = numeric[5] ? Number(numeric[5]) : minutes;

    if (p1 > 12 && p2 <= 12) {
      return buildValidDate(y, p2 - 1, p1, h, min);
    }
    if (p2 > 12 && p1 <= 12) {
      return buildValidDate(y, p1 - 1, p2, h, min);
    }
    return preferDayFirst
      ? buildValidDate(y, p2 - 1, p1, h, min)
      : buildValidDate(y, p1 - 1, p2, h, min);
  }

  // 5) Fallback native ISO/RFC parser only if string contains letters or ISO markers
  if (/[A-Za-zT:]/.test(text)) {
    const parsed = new Date(text);
    if (!Number.isNaN(parsed.getTime()) && parsed.getFullYear() >= 1990 && parsed.getFullYear() <= 2100) {
      return parsed;
    }
  }

  return null;
}

/**
 * Suggest initial column mappings from headers plus statistical column analysis fallback.
 */
export function suggestColumnMapping(
  headers: string[],
  sampleRows: string[][],
  hasHeader: boolean
): ColumnMapping {
  const mapping: ColumnMapping = {
    dateCol: null,
    timeCol: null,
    amountCol: null,
    debitCol: null,
    creditCol: null,
    typeCol: null,
    noteCol: null,
    payeeCol: null,
    categoryCol: null,
    accountCol: null,
  };

  if (hasHeader) {
    const used = new Set<number>();
    for (const rule of HEADER_RULES) {
      let bestCol: number | null = null;
      let bestIdxScore = 0;

      headers.forEach((header, idx) => {
        if (used.has(idx)) return;
        const clean = header.trim();
        for (let p = 0; p < rule.patterns.length; p += 1) {
          if (rule.patterns[p].test(clean)) {
            const patternScore = rule.patterns.length - p;
            if (patternScore > bestIdxScore) {
              bestIdxScore = patternScore;
              bestCol = idx;
            }
            break;
          }
        }
      });

      if (bestCol !== null) {
        mapping[rule.field] = bestCol;
        used.add(bestCol);
      }
    }
  }

  // If both debit and credit columns exist, prefer split columns over a redundant single amount column
  if (mapping.debitCol !== null && mapping.creditCol !== null) {
    mapping.amountCol = null;
  }

  // Statistical inference fallback when date, amount, or note still unmapped
  const rows = sampleRows.slice(0, 20);
  const colCount = headers.length;
  if (rows.length > 0) {
    if (mapping.dateCol === null) {
      let bestDateCol: number | null = null;
      let bestHits = 0;
      for (let c = 0; c < colCount; c += 1) {
        let hits = 0;
        for (const r of rows) {
          if (parseFlexibleDate(r[c])) hits += 1;
        }
        if (hits > bestHits && hits >= Math.ceil(rows.length * 0.4)) {
          bestHits = hits;
          bestDateCol = c;
        }
      }
      mapping.dateCol = bestDateCol;
    }

    if (mapping.amountCol === null && mapping.debitCol === null && mapping.creditCol === null) {
      let bestAmtCol: number | null = null;
      let bestHits = 0;
      for (let c = 0; c < colCount; c += 1) {
        if (c === mapping.dateCol || c === mapping.timeCol) continue;
        let hits = 0;
        for (const r of rows) {
          if (parseFlexibleAmount(r[c])) hits += 1;
        }
        if (hits > bestHits && hits >= Math.ceil(rows.length * 0.4)) {
          bestHits = hits;
          bestAmtCol = c;
        }
      }
      mapping.amountCol = bestAmtCol;
    }

    if (mapping.noteCol === null) {
      let bestTextCol: number | null = null;
      let bestAvgLen = 0;
      for (let c = 0; c < colCount; c += 1) {
        if (
          c === mapping.dateCol ||
          c === mapping.timeCol ||
          c === mapping.amountCol ||
          c === mapping.debitCol ||
          c === mapping.creditCol ||
          c === mapping.typeCol ||
          c === mapping.categoryCol ||
          c === mapping.accountCol
        ) {
          continue;
        }
        const texts = rows
          .map((r) => (r[c] || '').trim())
          .filter((v) => v.length > 0 && !parseFlexibleAmount(v) && !parseFlexibleDate(v));
        if (texts.length === 0) continue;
        const avgLen = texts.reduce((sum, t) => sum + t.length, 0) / texts.length;
        if (avgLen > bestAvgLen && texts.length >= Math.ceil(rows.length * 0.3)) {
          bestAvgLen = avgLen;
          bestTextCol = c;
        }
      }
      mapping.noteCol = bestTextCol;
    }
  }

  return mapping;
}

function parseExplicitType(rawType: string | undefined): ImportTransactionType | null {
  if (!rawType) return null;
  const val = rawType.trim().toLowerCase();
  if (!val) return null;
  if (/^(income|credit|cr|deposit|in|inflow|received|earning|salary|refund)$/.test(val) || /\b(credit|income|deposit)\b/.test(val)) {
    return 'income';
  }
  if (/^(expense|debit|dr|withdrawal|out|outflow|paid|spend|spent|purchase)$/.test(val) || /\b(debit|expense|withdrawal)\b/.test(val)) {
    return 'expense';
  }
  return null;
}

function resolveRowCategory(
  rawCategory: string | undefined,
  note: string,
  amount: number,
  type: ImportTransactionType,
  categories: CategoryDocument[],
  categoriesMap: Map<string, CategoryDocument>
): { categoryId: string; predicted: boolean } {
  const cleanCat = (rawCategory || '').trim().toLowerCase();

  if (cleanCat && !['uncategorized', 'untagged', 'none', '-', 'n/a'].includes(cleanCat)) {
    const direct = categories.find(
      (c) =>
        c.id.toLowerCase() === cleanCat ||
        c.name.trim().toLowerCase() === cleanCat ||
        c.name.trim().toLowerCase().includes(cleanCat) ||
        cleanCat.includes(c.name.trim().toLowerCase())
    );
    if (direct) {
      return { categoryId: direct.id, predicted: false };
    }

    for (const syn of CATEGORY_SYNONYMS) {
      if (syn.pattern.test(cleanCat) && categoriesMap.has(syn.categoryId)) {
        return { categoryId: syn.categoryId, predicted: false };
      }
    }
  }

  if (note) {
    const prediction = predictCategory(note, amount);
    if (prediction && categoriesMap.has(prediction.categoryId)) {
      return { categoryId: prediction.categoryId, predicted: true };
    }
  }

  if (type === 'income') {
    const incomeCat =
      categories.find((c) => c.id === 'other_income') ||
      categories.find((c) => c.type === 'income');
    if (incomeCat) {
      return { categoryId: incomeCat.id, predicted: true };
    }
  }

  const fallback = categoriesMap.has(DEFAULT_CATEGORY_ID)
    ? DEFAULT_CATEGORY_ID
    : categories[0]?.id || DEFAULT_CATEGORY_ID;

  return { categoryId: fallback, predicted: true };
}

function resolveRowAccount(
  rawAccount: string | undefined,
  note: string,
  accounts: AccountDocument[]
): string {
  const cleanAcc = (rawAccount || '').trim().toLowerCase();
  if (cleanAcc) {
    const exact = accounts.find(
      (a) =>
        a.id.toLowerCase() === cleanAcc ||
        a.name.trim().toLowerCase() === cleanAcc ||
        cleanAcc.includes(a.name.trim().toLowerCase())
    );
    if (exact) return exact.id;

    if (/\b(cash|pocket|hand)\b/.test(cleanAcc)) {
      return accounts.find((a) => a.type === 'cash')?.id || 'cash';
    }
    if (/\b(upi|gpay|phonepe|paytm|bank|card|credit|debit|neft|imps|netbanking|online)\b/.test(cleanAcc)) {
      return accounts.find((a) => a.type === 'bank' || a.id === 'bank')?.id || 'bank';
    }
  }

  if (/\b(upi|gpay|phonepe|paytm|neft|imps|card|pos)\b/i.test(note)) {
    return accounts.find((a) => a.type === 'bank' || a.id === 'bank')?.id || 'bank';
  }
  if (/\b(cash)\b/i.test(note)) {
    return accounts.find((a) => a.type === 'cash')?.id || 'cash';
  }

  return accounts.find((a) => a.id === 'bank' || a.type === 'bank')?.id || accounts[0]?.id || 'bank';
}

export function buildDedupKey(
  dateKey: string,
  type: ImportTransactionType,
  amount: number,
  note: string
): string {
  const normalizedNote = note.trim().toLowerCase().replace(/\s+/g, ' ');
  return `${dateKey}|${type}|${toPaise(amount)}|${normalizedNote}`;
}

/**
 * Transform raw 2D rows using user/auto column mapping into validated SpendDeck rows.
 */
export function transformMatrixToImportRows(options: TransformMatrixOptions): ParsedImportRow[] {
  const {
    matrix,
    headerRowIndex,
    hasHeader,
    mapping,
    signConvention,
    categories,
    categoriesMap,
    accounts,
    existingExpenses,
  } = options;

  const startIndex = hasHeader ? headerRowIndex + 1 : 0;
  const dataRows = matrix.slice(startIndex);
  if (dataRows.length === 0) return [];

  const dateColumnValues =
    mapping.dateCol !== null ? dataRows.map((r) => r[mapping.dateCol!] || '') : [];
  const preferDayFirst = detectPreferDayFirst(dateColumnValues);

  // Detect whether single amount column uses signed negatives (-250 expense / +5000 income)
  let columnHasMixedSigns = false;
  if (mapping.amountCol !== null && mapping.debitCol === null && mapping.creditCol === null) {
    columnHasMixedSigns = dataRows.some((r) => {
      const parsed = parseFlexibleAmount(r[mapping.amountCol!]);
      return parsed?.hintType === 'expense' && parsed.hadSign;
    });
  }

  // Build deduplication set from existing non-deleted expenses
  const seenKeys = new Set<string>();
  for (const exp of existingExpenses) {
    if (exp.isDeleted) continue;
    let dateKey = '';
    try {
      dateKey = format(exp.date.toDate(), 'yyyy-MM-dd');
    } catch {
      continue;
    }
    const expType: ImportTransactionType = exp.type === 'income' ? 'income' : 'expense';
    seenKeys.add(buildDedupKey(dateKey, expType, exp.amount, exp.note || ''));
  }

  const results: ParsedImportRow[] = [];

  for (let i = 0; i < dataRows.length; i += 1) {
    const rawRow = dataRows[i];
    const rowNumber = startIndex + i + 1;

    const rawDate = mapping.dateCol !== null ? rawRow[mapping.dateCol] : undefined;
    const rawTime = mapping.timeCol !== null ? rawRow[mapping.timeCol] : undefined;
    const parsedDate = parseFlexibleDate(rawDate, preferDayFirst, rawTime);

    let amount: number | null = null;
    let resolvedType: ImportTransactionType = 'expense';

    const explicitType =
      mapping.typeCol !== null ? parseExplicitType(rawRow[mapping.typeCol]) : null;

    if (mapping.debitCol !== null || mapping.creditCol !== null) {
      const debitParsed =
        mapping.debitCol !== null ? parseFlexibleAmount(rawRow[mapping.debitCol]) : null;
      const creditParsed =
        mapping.creditCol !== null ? parseFlexibleAmount(rawRow[mapping.creditCol]) : null;

      if (debitParsed && (!creditParsed || debitParsed.value >= creditParsed.value)) {
        amount = debitParsed.value;
        resolvedType = explicitType || 'expense';
      } else if (creditParsed) {
        amount = creditParsed.value;
        resolvedType = explicitType || 'income';
      }
    }

    if (amount === null && mapping.amountCol !== null) {
      const amtParsed = parseFlexibleAmount(rawRow[mapping.amountCol]);
      if (amtParsed) {
        amount = amtParsed.value;
        if (explicitType) {
          resolvedType = explicitType;
        } else if (signConvention === 'negative-is-expense') {
          resolvedType = amtParsed.hintType === 'expense' ? 'expense' : 'income';
        } else if (signConvention === 'positive-is-expense') {
          resolvedType = amtParsed.hadSign && amtParsed.hintType === 'expense' ? 'income' : 'expense';
        } else if (amtParsed.hintType) {
          resolvedType = amtParsed.hintType;
        } else if (columnHasMixedSigns) {
          resolvedType = 'income';
        } else {
          resolvedType = 'expense';
        }
      }
    }

    const mainNote = mapping.noteCol !== null ? (rawRow[mapping.noteCol] || '').trim() : '';
    const payeeNote = mapping.payeeCol !== null ? (rawRow[mapping.payeeCol] || '').trim() : '';

    let combinedNote = mainNote;
    if (payeeNote && mainNote) {
      combinedNote =
        mainNote.toLowerCase().includes(payeeNote.toLowerCase())
          ? mainNote
          : `${payeeNote} — ${mainNote}`;
    } else if (!combinedNote && payeeNote) {
      combinedNote = payeeNote;
    }
    combinedNote = combinedNote.slice(0, MAX_NOTE_LENGTH).trim();

    let error: string | null = null;
    if (!parsedDate) {
      error = 'Unrecognized date';
    } else if (amount === null || amount <= 0) {
      error = 'Missing or invalid amount';
    }

    const dateKey = parsedDate ? format(parsedDate, 'yyyy-MM-dd') : null;
    const rawCat = mapping.categoryCol !== null ? rawRow[mapping.categoryCol] : undefined;
    const { categoryId, predicted } = resolveRowCategory(
      rawCat,
      combinedNote,
      amount || 0,
      resolvedType,
      categories,
      categoriesMap
    );

    const rawAcc = mapping.accountCol !== null ? rawRow[mapping.accountCol] : undefined;
    const accountId = resolveRowAccount(rawAcc, combinedNote, accounts);

    let isDuplicate = false;
    if (dateKey && amount !== null) {
      const key = buildDedupKey(dateKey, resolvedType, amount, combinedNote);
      if (seenKeys.has(key)) {
        isDuplicate = true;
      } else {
        seenKeys.add(key);
      }
    }

    results.push({
      rowIndex: rowNumber,
      rawRow,
      date: parsedDate,
      dateKey,
      amount,
      type: resolvedType,
      note: combinedNote,
      categoryId,
      categoryPredicted: predicted,
      accountId,
      isDuplicate,
      error,
    });
  }

  return results;
}
