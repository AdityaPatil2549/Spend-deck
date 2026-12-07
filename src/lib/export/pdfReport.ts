/**
 * ==============================================================================
 * SpendDeck — Editorial Executive Financial Statement PDF Generator
 * Pure Client-Side Generator using jsPDF & jspdf-autotable (Zero External API)
 * ==============================================================================
 */

import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { format } from 'date-fns';
import type { ExpenseDocument } from '@/types/firestore';
import {
  calculateFinancialHealth,
  type FinancialHealthResult,
} from '@/lib/algorithms/financialHealth';
import { PDF_FONT_FAMILY, registerPdfFonts } from '@/lib/export/pdfFonts';
import { drawPdfBrandMark } from '@/lib/export/pdfLogo';

export interface MonthlyReportData {
  monthName: string; // e.g. "October 2026" or custom date range label
  userDisplayName?: string;
  householdName?: string;
  monthlyIncome: number;
  totalSpent: number;
  budgetAmount: number;
  balance: number;
  expenses: ExpenseDocument[];
  categoriesMap: Map<string, { name: string; color?: string }>;
  accountsMap?: Map<string, { name: string }>;
  healthResult?: FinancialHealthResult;
}

function getExpenseTimeMs(expense: ExpenseDocument): number {
  const raw = expense.date as unknown;
  if (raw && typeof (raw as { toMillis?: () => number }).toMillis === 'function') {
    return (raw as { toMillis: () => number }).toMillis();
  }
  if (raw && typeof (raw as { toDate?: () => Date }).toDate === 'function') {
    return (raw as { toDate: () => Date }).toDate().getTime();
  }
  if (raw instanceof Date) return raw.getTime();
  const parsed = new Date(String(raw)).getTime();
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatAccountMode(
  accountId: string | undefined,
  accountsMap?: Map<string, { name: string }>
): string {
  if (!accountId) return 'UPI';
  const mapped = accountsMap?.get(accountId)?.name;
  if (mapped) return mapped;
  if (accountId === 'bank') return 'UPI';
  if (accountId === 'cash') return 'Cash';
  return accountId.charAt(0).toUpperCase() + accountId.slice(1);
}

function computeFallbackHealthResult(data: MonthlyReportData): FinancialHealthResult {
  const activeExpenses = data.expenses.filter((e) => !e.isDeleted && !e.fromSavings);
  const dailyMap = new Map<string, number>();
  let minMs = Infinity;
  let maxMs = -Infinity;

  for (const exp of activeExpenses) {
    if (exp.type === 'income') continue;
    const ms = getExpenseTimeMs(exp);
    if (!ms) continue;
    if (ms < minMs) minMs = ms;
    if (ms > maxMs) maxMs = ms;
    const dayKey = format(new Date(ms), 'yyyy-MM-dd');
    dailyMap.set(dayKey, (dailyMap.get(dayKey) || 0) + exp.amount);
  }

  const dailySpending = Array.from(dailyMap.values());
  const spanDays =
    Number.isFinite(minMs) && Number.isFinite(maxMs)
      ? Math.max(1, Math.round((maxMs - minMs) / 86_400_000) + 1)
      : 1;
  const daysElapsed = Math.max(1, spanDays);
  const totalDaysInMonth = Math.max(daysElapsed, 30);

  return calculateFinancialHealth({
    monthlyIncome: data.monthlyIncome,
    totalSpent: data.totalSpent,
    budgetAmount: data.budgetAmount,
    dailySpending,
    daysElapsed,
    totalDaysInMonth,
    expenses: activeExpenses,
    categoriesMap: data.categoriesMap,
  });
}

function formatInr(amount: number, showDecimals = false): string {
  const formatted = Math.abs(amount).toLocaleString('en-IN', {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 2,
  });
  return `₹ ${formatted}`;
}

export function generateMonthlyPDFReport(data: MonthlyReportData): void {
  const {
    monthName,
    userDisplayName = 'Student',
    householdName = 'Personal',
    monthlyIncome,
    totalSpent,
    budgetAmount,
    balance,
    expenses,
    categoriesMap,
    accountsMap,
    healthResult,
  } = data;

  const resolvedHealth =
    healthResult ??
    (expenses.length > 0 || totalSpent > 0 || monthlyIncome > 0
      ? computeFallbackHealthResult(data)
      : undefined);

  const activeLedgerExpenses = [...expenses]
    .filter((e) => !e.isDeleted && !e.fromSavings)
    .sort((a, b) => getExpenseTimeMs(b) - getExpenseTimeMs(a));

  const expenseOnlyCount = activeLedgerExpenses.filter((e) => e.type !== 'income').length;

  // Compute peak spend day for insights card
  const dailyOutflowMap = new Map<string, number>();
  for (const e of activeLedgerExpenses) {
    if (e.type === 'income') continue;
    const ms = getExpenseTimeMs(e);
    if (!ms) continue;
    const k = format(new Date(ms), 'dd MMM yyyy');
    dailyOutflowMap.set(k, (dailyOutflowMap.get(k) || 0) + e.amount);
  }
  let peakDayLabel = 'No outflows';
  let peakDayAmount = 0;
  dailyOutflowMap.forEach((amt, label) => {
    if (amt > peakDayAmount) {
      peakDayAmount = amt;
      peakDayLabel = label;
    }
  });

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'a4',
  });
  registerPdfFonts(doc);

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 40;
  const contentWidth = pageWidth - margin * 2;

  // ── Palette (SpendDeck Riviera Editorial) ──────────────────────
  const cNavy: [number, number, number] = [13, 40, 71]; // #0D2847 Deep Maritime Navy
  const cTerra: [number, number, number] = [201, 58, 34]; // #C93A22 Riviera Terracotta
  const cIvory: [number, number, number] = [250, 246, 238]; // #FAF6EE Warm Limestone
  const cSurface: [number, number, number] = [255, 255, 255];
  const cMuted: [number, number, number] = [92, 102, 114];
  const cLightText: [number, number, number] = [132, 142, 154];
  const cBorder: [number, number, number] = [223, 216, 203];
  const cSuccess: [number, number, number] = [18, 108, 52]; // #126C34 Deep Sage
  const cDanger: [number, number, number] = [185, 28, 28];
  const cTrack: [number, number, number] = [235, 229, 218];

  let y = 38;

  // ── Editorial Masthead & App Brand Emblem ─────────────────────
  drawPdfBrandMark(doc, margin, y - 3, 30);

  // Wordmark + subtitle
  doc.setFont(PDF_FONT_FAMILY, 'bold');
  doc.setFontSize(21);
  doc.setTextColor(cNavy[0], cNavy[1], cNavy[2]);
  doc.text('SpendDeck', margin + 38, y + 13);

  doc.setFont(PDF_FONT_FAMILY, 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(cTerra[0], cTerra[1], cTerra[2]);
  doc.text('PERSONAL TREASURY & LEDGER STATEMENT', margin + 38, y + 25);

  // Right Statement Period & Account Metadata
  doc.setFont(PDF_FONT_FAMILY, 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(cLightText[0], cLightText[1], cLightText[2]);
  doc.text('STATEMENT PERIOD', pageWidth - margin, y + 1, { align: 'right' });

  doc.setFont(PDF_FONT_FAMILY, 'bold');
  doc.setFontSize(12.5);
  doc.setTextColor(cNavy[0], cNavy[1], cNavy[2]);
  doc.text(monthName, pageWidth - margin, y + 15, { align: 'right' });

  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(cMuted[0], cMuted[1], cMuted[2]);
  doc.text(
    `${userDisplayName} • ${householdName}  |  Generated ${format(new Date(), 'dd MMM yyyy, h:mm a')}`,
    pageWidth - margin,
    y + 28,
    { align: 'right' }
  );

  y += 42;

  // Clean structural hairline rule
  doc.setDrawColor(cBorder[0], cBorder[1], cBorder[2]);
  doc.setLineWidth(1);
  doc.line(margin, y, pageWidth - margin, y);
  y += 18;

  // ── Executive KPI Summary Tiles (4 Riviera Cards) ─────────────
  const tileCount = 4;
  const tileGap = 10;
  const tileWidth = (contentWidth - tileGap * (tileCount - 1)) / tileCount;
  const tileHeight = 64;

  const avgOutflow = expenseOnlyCount > 0 ? totalSpent / expenseOnlyCount : 0;
  const kpis: Array<{
    label: string;
    value: string;
    subtext: string;
    color: [number, number, number];
    accent: [number, number, number];
  }> = [
    {
      label: 'TOTAL INCOME',
      value: formatInr(monthlyIncome),
      subtext: budgetAmount > 0 ? `Budget Cap: ${formatInr(budgetAmount)}` : 'Recorded inflow',
      color: monthlyIncome > 0 ? cSuccess : cNavy,
      accent: cSuccess,
    },
    {
      label: 'TOTAL EXPENSES',
      value: formatInr(totalSpent),
      subtext: `${expenseOnlyCount} txns • Avg ${formatInr(Math.round(avgOutflow))}`,
      color: cNavy,
      accent: cTerra,
    },
    {
      label:
        monthlyIncome > 0
          ? balance >= 0
            ? 'NET BALANCE'
            : 'NET DEFICIT'
          : balance >= 0
            ? 'REMAINING BUDGET'
            : 'BUDGET OVERAGE',
      value: `${balance >= 0 ? '+' : '-'}${formatInr(balance)}`,
      subtext:
        budgetAmount > 0
          ? `${Math.min(999, Math.round((totalSpent / budgetAmount) * 100))}% of budget used`
          : balance >= 0
            ? 'Surplus position'
            : 'Exceeded budget',
      color: balance >= 0 ? cSuccess : cDanger,
      accent: balance >= 0 ? cSuccess : cDanger,
    },
    {
      label: 'HEALTH INDEX',
      value:
        resolvedHealth && resolvedHealth.hasData
          ? `${resolvedHealth.score}/100 (${resolvedHealth.grade})`
          : 'Unrated',
      subtext:
        resolvedHealth && resolvedHealth.hasData
          ? `${resolvedHealth.tier} Tier`
          : 'Awaiting entries',
      color: cTerra,
      accent: cNavy,
    },
  ];

  kpis.forEach((kpi, idx) => {
    const x = margin + idx * (tileWidth + tileGap);

    // Card background + crisp hairline border
    doc.setFillColor(cIvory[0], cIvory[1], cIvory[2]);
    doc.roundedRect(x, y, tileWidth, tileHeight, 6, 6, 'F');
    doc.setDrawColor(cBorder[0], cBorder[1], cBorder[2]);
    doc.setLineWidth(0.75);
    doc.roundedRect(x, y, tileWidth, tileHeight, 6, 6, 'S');

    // Left vertical accent pill
    doc.setFillColor(kpi.accent[0], kpi.accent[1], kpi.accent[2]);
    doc.roundedRect(x, y + 10, 3, tileHeight - 20, 1.5, 1.5, 'F');

    // Label
    doc.setFont(PDF_FONT_FAMILY, 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(cMuted[0], cMuted[1], cMuted[2]);
    doc.text(kpi.label, x + 10, y + 17);

    // Value
    doc.setFont(PDF_FONT_FAMILY, 'bold');
    doc.setFontSize(12);
    doc.setTextColor(kpi.color[0], kpi.color[1], kpi.color[2]);
    doc.text(kpi.value, x + 10, y + 36);

    // Subtext context
    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(cLightText[0], cLightText[1], cLightText[2]);
    doc.text(kpi.subtext, x + 10, y + 52);
  });

  y += tileHeight + 20;

  // ── Section 1: Executive Financial Health Diagnosis Card ─────
  const hasHealth = Boolean(resolvedHealth && resolvedHealth.hasData);
  if (resolvedHealth && resolvedHealth.hasData) {
    doc.setFont(PDF_FONT_FAMILY, 'bold');
    doc.setFontSize(12);
    doc.setTextColor(cNavy[0], cNavy[1], cNavy[2]);
    doc.text('1. Deterministic Financial Health Diagnosis', margin, y);
    y += 10;

    const sanitizedAdvisory = resolvedHealth.recommendation
      .replace(/current savings rate/gi, 'current surplus ratio')
      .replace(/\bsavings\b/gi, 'reserve');

    const splitRecommendation = doc.splitTextToSize(
      `Advisory: ${sanitizedAdvisory}`,
      contentWidth - 26
    );
    const boxHeight = 52 + splitRecommendation.length * 11;

    // Warm container card
    doc.setFillColor(cSurface[0], cSurface[1], cSurface[2]);
    doc.roundedRect(margin, y, contentWidth, boxHeight, 6, 6, 'F');
    doc.setDrawColor(cBorder[0], cBorder[1], cBorder[2]);
    doc.setLineWidth(0.75);
    doc.roundedRect(margin, y, contentWidth, boxHeight, 6, 6, 'S');

    // Accent indicator bar inside box
    doc.setFillColor(cNavy[0], cNavy[1], cNavy[2]);
    doc.roundedRect(margin, y + 8, 3, boxHeight - 16, 1.5, 1.5, 'F');

    // Score bar track + fill
    const barX = margin + 14;
    const barY = y + 14;
    const barW = 140;
    const barH = 6;
    doc.setFillColor(cTrack[0], cTrack[1], cTrack[2]);
    doc.roundedRect(barX, barY, barW, barH, 3, 3, 'F');

    const scoreRatio = Math.max(0.04, Math.min(1, resolvedHealth.score / 100));
    const barFillColor =
      resolvedHealth.score >= 75 ? cSuccess : resolvedHealth.score >= 50 ? cTerra : cDanger;
    doc.setFillColor(barFillColor[0], barFillColor[1], barFillColor[2]);
    doc.roundedRect(barX, barY, barW * scoreRatio, barH, 3, 3, 'F');

    // Telemetry line next to gauge
    doc.setFont(PDF_FONT_FAMILY, 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(cNavy[0], cNavy[1], cNavy[2]);
    doc.text(
      `Score ${resolvedHealth.score}/100 (${resolvedHealth.grade}) • ${resolvedHealth.tier}`,
      barX + barW + 10,
      barY + 5.5
    );

    // Secondary metrics strip
    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(cMuted[0], cMuted[1], cMuted[2]);
    const discretionaryPct = ((1 - resolvedHealth.mathematicalFactors.essentialRatio) * 100).toFixed(0);
    doc.text(
      `Burn Velocity: ${resolvedHealth.mathematicalFactors.velocityFactor.toFixed(2)}x allowable   •   Discretionary Share: ${discretionaryPct}%   •   Peak Day: ${peakDayLabel}${peakDayAmount > 0 ? ` (${formatInr(peakDayAmount)})` : ''}`,
      barX,
      y + 34
    );

    // Recommendation copy
    doc.setFont(PDF_FONT_FAMILY, 'italic');
    doc.setFontSize(8.5);
    doc.setTextColor(cNavy[0], cNavy[1], cNavy[2]);
    doc.text(splitRecommendation, barX, y + 48);

    y += boxHeight + 20;
  }

  const sectionNumber = hasHealth ? 3 : 2;
  const catSectionTitle = hasHealth
    ? '2. Category Spending Breakdown'
    : '1. Category Spending Breakdown';

  // ── Category Breakdown Table with Inline Share Bars ───────────
  doc.setFont(PDF_FONT_FAMILY, 'bold');
  doc.setFontSize(12);
  doc.setTextColor(cNavy[0], cNavy[1], cNavy[2]);
  doc.text(catSectionTitle, margin, y);
  y += 10;

  const catTotals: Record<string, { total: number; count: number }> = {};
  activeLedgerExpenses.forEach((e) => {
    if (e.type !== 'income') {
      if (!catTotals[e.categoryId]) catTotals[e.categoryId] = { total: 0, count: 0 };
      catTotals[e.categoryId].total += e.amount;
      catTotals[e.categoryId].count += 1;
    }
  });

  const sortedCatEntries = Object.entries(catTotals).sort((a, b) => b[1].total - a[1].total);
  const catSharePcts = sortedCatEntries.map(([, item]) =>
    totalSpent > 0 ? (item.total / totalSpent) * 100 : 0
  );

  const sortedCatRows = sortedCatEntries.map(([catId, item], idx) => {
    const cat = categoriesMap.get(catId);
    const name = cat?.name || 'Miscellaneous';
    const pctStr = `${catSharePcts[idx].toFixed(1)}%`;
    return [name, item.count.toString(), pctStr, formatInr(item.total)];
  });

  if (sortedCatRows.length === 0) {
    sortedCatRows.push(['No expenses logged this period', '0', '0%', formatInr(0)]);
  }

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin, top: 44, bottom: 44 },
    head: [['Category', 'Transactions', 'Share of Total', 'Total Outflow']],
    body: sortedCatRows,
    theme: 'grid',
    styles: {
      font: PDF_FONT_FAMILY,
    },
    headStyles: {
      fillColor: cNavy,
      textColor: [255, 255, 255],
      font: PDF_FONT_FAMILY,
      fontStyle: 'bold',
      fontSize: 8.5,
      cellPadding: 6,
    },
    bodyStyles: {
      font: PDF_FONT_FAMILY,
      fontSize: 8.5,
      textColor: [40, 50, 62],
      cellPadding: 6,
      lineColor: cBorder,
    },
    alternateRowStyles: {
      fillColor: cIvory,
    },
    columnStyles: {
      0: { cellWidth: 'auto', fontStyle: 'bold' },
      1: { halign: 'center', cellWidth: 72 },
      2: { halign: 'right', cellWidth: 112 },
      3: { halign: 'right', cellWidth: 96, fontStyle: 'bold', textColor: cNavy },
    },
    didDrawCell: (hookData) => {
      if (
        hookData.section === 'body' &&
        hookData.column.index === 2 &&
        sortedCatEntries.length > 0
      ) {
        const pct = catSharePcts[hookData.row.index] ?? 0;
        const barW = 46;
        const barH = 4.5;
        const bx = hookData.cell.x + 8;
        const by = hookData.cell.y + hookData.cell.height / 2 - barH / 2;

        doc.setFillColor(cTrack[0], cTrack[1], cTrack[2]);
        doc.roundedRect(bx, by, barW, barH, 2, 2, 'F');

        if (pct > 0) {
          doc.setFillColor(cTerra[0], cTerra[1], cTerra[2]);
          doc.roundedRect(bx, by, Math.max(3, (barW * Math.min(100, pct)) / 100), barH, 2, 2, 'F');
        }
      }
    },
  });

  const docExt = doc as unknown as {
    lastAutoTable?: { finalY?: number };
    internal: { getNumberOfPages: () => number };
  };
  const finalCatY = docExt.lastAutoTable?.finalY || y + 100;
  y = finalCatY + 22;

  // Check page height for complete ledger section
  if (y + 110 > pageHeight - 44) {
    doc.addPage();
    y = 48;
  }

  // ── Complete Transaction / Expense Ledger (ALL Records) ─────────
  doc.setFont(PDF_FONT_FAMILY, 'bold');
  doc.setFontSize(12);
  doc.setTextColor(cNavy[0], cNavy[1], cNavy[2]);
  doc.text(
    `${sectionNumber}. Complete Expense Ledger (${activeLedgerExpenses.length} ${
      activeLedgerExpenses.length === 1 ? 'Transaction' : 'Transactions'
    })`,
    margin,
    y
  );
  y += 10;

  const rowIsIncome: boolean[] = [];
  const ledgerRows: string[][] = activeLedgerExpenses.map((e) => {
    const cat = categoriesMap.get(e.categoryId);
    const ms = getExpenseTimeMs(e);
    const dateStr = ms ? format(new Date(ms), 'dd MMM yyyy') : 'N/A';
    const isIncome = e.type === 'income';
    rowIsIncome.push(isIncome);
    return [
      dateStr,
      cat?.name || 'General',
      e.note || 'No description provided',
      formatAccountMode(e.accountId, accountsMap),
      `${isIncome ? '+' : ''}${formatInr(e.amount)}`,
    ];
  });

  const hasLedgerRows = ledgerRows.length > 0;
  if (hasLedgerRows) {
    ledgerRows.push([
      'TOTAL',
      `${activeLedgerExpenses.length} items`,
      monthlyIncome > 0
        ? `Income: ${formatInr(monthlyIncome)}  •  Expenses: ${formatInr(totalSpent)}`
        : 'All expenses shown for statement period',
      '',
      formatInr(totalSpent),
    ]);
  } else {
    ledgerRows.push(['-', 'No Records', 'Zero expense records for this statement period', '-', formatInr(0)]);
  }

  const totalRowIdx = hasLedgerRows ? ledgerRows.length - 1 : -1;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin, top: 44, bottom: 44 },
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    head: [['Date', 'Category', 'Description / Note', 'Mode', 'Amount']],
    body: ledgerRows,
    theme: 'striped',
    styles: {
      font: PDF_FONT_FAMILY,
    },
    headStyles: {
      fillColor: cNavy,
      textColor: [255, 255, 255],
      font: PDF_FONT_FAMILY,
      fontStyle: 'bold',
      fontSize: 8.5,
      cellPadding: 6,
    },
    bodyStyles: {
      font: PDF_FONT_FAMILY,
      fontSize: 8.2,
      textColor: [40, 50, 62],
      cellPadding: 5.5,
    },
    alternateRowStyles: {
      fillColor: cIvory,
    },
    columnStyles: {
      0: { cellWidth: 72 },
      1: { cellWidth: 86 },
      2: { cellWidth: 'auto' },
      3: { cellWidth: 54, halign: 'center' },
      4: { halign: 'right', cellWidth: 84, fontStyle: 'bold' },
    },
    didParseCell: (hookData) => {
      if (hookData.section !== 'body') return;

      if (hookData.row.index === totalRowIdx) {
        hookData.cell.styles.fillColor = cTrack;
        hookData.cell.styles.textColor = cNavy;
        hookData.cell.styles.fontStyle = 'bold';
        return;
      }

      if (hookData.column.index === 4) {
        hookData.cell.styles.textColor = rowIsIncome[hookData.row.index] ? cSuccess : cNavy;
      }
    },
  });

  // ── Running Header (Pages 2+) & Editorial Footer (All Pages) ───
  const pageCount = docExt.internal.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);

    if (i > 1) {
      doc.setFont(PDF_FONT_FAMILY, 'bold');
      doc.setFontSize(8);
      doc.setTextColor(cNavy[0], cNavy[1], cNavy[2]);
      doc.text('SpendDeck  •  Ledger Statement Continuation', margin, 24);
      doc.setFont(PDF_FONT_FAMILY, 'normal');
      doc.setTextColor(cMuted[0], cMuted[1], cMuted[2]);
      doc.text(monthName, pageWidth - margin, 24, { align: 'right' });
      doc.setDrawColor(cBorder[0], cBorder[1], cBorder[2]);
      doc.setLineWidth(0.6);
      doc.line(margin, 32, pageWidth - margin, 32);
    }

    doc.setDrawColor(cBorder[0], cBorder[1], cBorder[2]);
    doc.setLineWidth(0.6);
    doc.line(margin, pageHeight - 32, pageWidth - margin, pageHeight - 32);

    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(cMuted[0], cMuted[1], cMuted[2]);
    doc.text(
      `SpendDeck Personal Treasury  •  ${userDisplayName} (${householdName})`,
      margin,
      pageHeight - 18
    );

    doc.setFont(PDF_FONT_FAMILY, 'bold');
    doc.setTextColor(cNavy[0], cNavy[1], cNavy[2]);
    doc.text(`Page ${i} of ${pageCount}`, pageWidth - margin, pageHeight - 18, { align: 'right' });
  }

  // Trigger browser download
  const safeMonthSlug = monthName.toLowerCase().replace(/[^a-z0-9]+/g, '_');
  doc.save(`SpendDeck_Statement_${safeMonthSlug}.pdf`);
}
