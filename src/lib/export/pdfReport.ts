/**
 * ==============================================================================
 * SpendWise — Branded Student Monthly Financial Statement PDF Generator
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

export interface MonthlyReportData {
  monthName: string; // e.g. "October 2026"
  userDisplayName?: string;
  householdName?: string;
  monthlyIncome: number;
  totalSpent: number;
  budgetAmount: number;
  balance: number;
  expenses: ExpenseDocument[];
  categoriesMap: Map<string, { name: string; color?: string }>;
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

function computeFallbackHealthResult(data: MonthlyReportData): FinancialHealthResult {
  const activeExpenses = data.expenses.filter((e) => !e.isDeleted);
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

export function generateMonthlyPDFReport(data: MonthlyReportData): void {
  const {
    monthName,
    userDisplayName = 'Student',
    householdName = 'Personal',
    monthlyIncome,
    totalSpent,
    balance,
    expenses,
    categoriesMap,
    healthResult,
  } = data;

  const resolvedHealth =
    healthResult ?? (expenses.length > 0 || totalSpent > 0 || monthlyIncome > 0
      ? computeFallbackHealthResult(data)
      : undefined);

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 40;
  const contentWidth = pageWidth - margin * 2;

  // ── Palette (Refined Executive Neo Kinpaku) ───────────────────
  const cDark = [30, 41, 59]; // Slate 800
  const cMuted = [100, 116, 139]; // Slate 500
  const cAccent = [99, 102, 241]; // Indigo 500
  const cSuccess = [16, 185, 129]; // Emerald 500
  const cDanger = [239, 68, 68]; // Rose 500
  const cBorder = [226, 232, 240]; // Slate 200
  const cCardBg = [248, 250, 252]; // Slate 50

  let y = margin + 4;

  // ── Header Bar ────────────────────────────────────────────────
  // Title & Wordmark
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.setTextColor(cDark[0], cDark[1], cDark[2]);
  doc.text('SPENDDECK', margin, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(cMuted[0], cMuted[1], cMuted[2]);
  doc.text('Personal Treasury & Ledger Statement', margin, y + 14);

  // Right Header: Date & Metadata
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(cDark[0], cDark[1], cDark[2]);
  doc.text(monthName, pageWidth - margin, y, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(cMuted[0], cMuted[1], cMuted[2]);
  doc.text(`Account: ${userDisplayName} (${householdName})`, pageWidth - margin, y + 14, { align: 'right' });
  doc.text(`Generated: ${format(new Date(), 'PPpp')}`, pageWidth - margin, y + 26, { align: 'right' });

  y += 42;

  // ── Divider ───────────────────────────────────────────────────
  doc.setDrawColor(cBorder[0], cBorder[1], cBorder[2]);
  doc.setLineWidth(1);
  doc.line(margin, y, pageWidth - margin, y);
  y += 20;

  // ── Executive KPI Summary Tiles ───────────────────────────────
  const tileCount = 4;
  const tileGap = 12;
  const tileWidth = (contentWidth - tileGap * (tileCount - 1)) / tileCount;
  const tileHeight = 56;

  const kpis = [
    {
      label: 'TOTAL INCOME',
      value: `INR ${monthlyIncome.toLocaleString('en-IN')}`,
      color: cSuccess,
    },
    {
      label: 'TOTAL EXPENSES',
      value: `INR ${totalSpent.toLocaleString('en-IN')}`,
      color: cDark,
    },
    {
      label: balance >= 0 ? 'NET SAVINGS' : 'NET OVERAGE',
      value: `${balance >= 0 ? '+' : '-'}INR ${Math.abs(balance).toLocaleString('en-IN')}`,
      color: balance >= 0 ? cSuccess : cDanger,
    },
    {
      label: 'HEALTH INDEX',
      value:
        resolvedHealth && resolvedHealth.hasData
          ? `${resolvedHealth.score}/100 (${resolvedHealth.grade})`
          : 'Unrated',
      color: cAccent,
    },
  ];

  kpis.forEach((kpi, idx) => {
    const x = margin + idx * (tileWidth + tileGap);

    // Card background
    doc.setFillColor(cCardBg[0], cCardBg[1], cCardBg[2]);
    doc.roundedRect(x, y, tileWidth, tileHeight, 6, 6, 'F');
    doc.setDrawColor(cBorder[0], cBorder[1], cBorder[2]);
    doc.roundedRect(x, y, tileWidth, tileHeight, 6, 6, 'S');

    // Label
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(cMuted[0], cMuted[1], cMuted[2]);
    doc.text(kpi.label, x + 8, y + 18);

    // Value
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(kpi.color[0], kpi.color[1], kpi.color[2]);
    doc.text(kpi.value, x + 8, y + 38);
  });

  y += tileHeight + 24;

  // ── Section 1: Financial Health Calculus Diagnosis (if available) ─
  if (resolvedHealth && resolvedHealth.hasData) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(cDark[0], cDark[1], cDark[2]);
    doc.text('1. Deterministic Financial Health Diagnosis', margin, y);
    y += 14;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(cMuted[0], cMuted[1], cMuted[2]);
    doc.text(
      `Health Tier: ${resolvedHealth.tier} | Pacing Velocity: ${resolvedHealth.mathematicalFactors.velocityFactor.toFixed(2)}x allowable burn | Discretionary Balance: ${((1 - resolvedHealth.mathematicalFactors.essentialRatio) * 100).toFixed(0)}%`,
      margin,
      y
    );
    y += 14;

    doc.setFont('helvetica', 'italic');
    doc.setFontSize(9);
    doc.setTextColor(cDark[0], cDark[1], cDark[2]);
    const splitRecommendation = doc.splitTextToSize(`Advisory: ${resolvedHealth.recommendation}`, contentWidth);
    doc.text(splitRecommendation, margin, y);
    y += splitRecommendation.length * 11 + 16;
  }

  const activeLedgerExpenses = [...expenses]
    .filter((e) => !e.isDeleted)
    .sort((a, b) => getExpenseTimeMs(b) - getExpenseTimeMs(a));

  const sectionNumber = resolvedHealth && resolvedHealth.hasData ? 3 : 2;
  const catSectionTitle =
    resolvedHealth && resolvedHealth.hasData
      ? '2. Category Spending Breakdown'
      : '1. Category Spending Breakdown';

  // ── Category Breakdown Table ──────────────────────────────────
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(cDark[0], cDark[1], cDark[2]);
  doc.text(catSectionTitle, margin, y);
  y += 10;

  // Aggregate Category Totals
  const catTotals: Record<string, { total: number; count: number }> = {};
  activeLedgerExpenses.forEach((e) => {
    if (e.type !== 'income') {
      if (!catTotals[e.categoryId]) catTotals[e.categoryId] = { total: 0, count: 0 };
      catTotals[e.categoryId].total += e.amount;
      catTotals[e.categoryId].count += 1;
    }
  });

  const sortedCatRows = Object.entries(catTotals)
    .sort((a, b) => b[1].total - a[1].total)
    .map(([catId, data]) => {
      const cat = categoriesMap.get(catId);
      const name = cat?.name || 'Miscellaneous';
      const pct = totalSpent > 0 ? ((data.total / totalSpent) * 100).toFixed(1) + '%' : '0%';
      return [
        name,
        data.count.toString(),
        pct,
        `INR ${data.total.toLocaleString('en-IN')}`,
      ];
    });

  if (sortedCatRows.length === 0) {
    sortedCatRows.push(['No expenses logged this period', '0', '0%', 'INR 0']);
  }

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [['Category', 'Transactions', 'Share of Total', 'Total Outflow']],
    body: sortedCatRows,
    theme: 'grid',
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 9,
    },
    bodyStyles: {
      fontSize: 8.5,
      textColor: [51, 65, 85],
    },
    columnStyles: {
      0: { cellWidth: 'auto' },
      1: { halign: 'center', cellWidth: 80 },
      2: { halign: 'center', cellWidth: 90 },
      3: { halign: 'right', cellWidth: 100, fontStyle: 'bold' },
    },
  });

  const docExt = doc as unknown as {
    lastAutoTable?: { finalY?: number };
    internal: { getNumberOfPages: () => number };
  };
  const finalCatY = docExt.lastAutoTable?.finalY || y + 100;
  y = finalCatY + 24;

  // Check page height for complete ledger section
  if (y + 120 > pageHeight) {
    doc.addPage();
    y = margin;
  }

  // ── Complete Transaction / Expense Ledger (ALL Records) ─────────
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(cDark[0], cDark[1], cDark[2]);
  doc.text(
    `${sectionNumber}. Complete Expense Ledger (${activeLedgerExpenses.length} ${
      activeLedgerExpenses.length === 1 ? 'Transaction' : 'Transactions'
    })`,
    margin,
    y
  );
  y += 10;

  const ledgerRows = activeLedgerExpenses.map((e) => {
    const cat = categoriesMap.get(e.categoryId);
    const ms = getExpenseTimeMs(e);
    const dateStr = ms ? format(new Date(ms), 'dd MMM yyyy') : 'N/A';
    const isIncome = e.type === 'income';
    return [
      dateStr,
      cat?.name || 'General',
      e.note || 'No description provided',
      `${isIncome ? '+' : ''}INR ${e.amount.toLocaleString('en-IN')}`,
    ];
  });

  if (ledgerRows.length === 0) {
    ledgerRows.push(['-', 'No Records', 'Zero expense records for this statement period', 'INR 0']);
  }

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin, bottom: 38 },
    showHead: 'everyPage',
    head: [['Date', 'Category', 'Description / Note', 'Amount']],
    body: ledgerRows,
    theme: 'striped',
    headStyles: {
      fillColor: [30, 41, 59], // Match executive slate table header cleanly
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 9,
    },
    bodyStyles: {
      fontSize: 8.5,
      textColor: [51, 65, 85],
    },
    columnStyles: {
      0: { cellWidth: 85 },
      1: { cellWidth: 100 },
      2: { cellWidth: 'auto' },
      3: { halign: 'right', cellWidth: 90, fontStyle: 'bold' },
    },
  });

  // ── Footer ────────────────────────────────────────────────────
  const pageCount = docExt.internal.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(cMuted[0], cMuted[1], cMuted[2]);
    doc.text(
      'SpendDeck Personal Treasury • 100% Deterministic Mathematical Ledger • Certified Authentic',
      margin,
      pageHeight - 20
    );
    doc.text(`Page ${i} of ${pageCount}`, pageWidth - margin, pageHeight - 20, { align: 'right' });
  }

  // Trigger browser download
  const safeMonthSlug = monthName.toLowerCase().replace(/[^a-z0-9]+/g, '_');
  doc.save(`SpendDeck_Statement_${safeMonthSlug}.pdf`);
}
