'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthGuard } from '@/hooks/useAuth';
import { useStore } from '@/store';
import {
  ArrowLeft,
  DownloadSimple as Download,
  CalendarDots as CalendarIcon,
  FileXls as FileSpreadsheet,
  FilePdf as FileDown,
} from '@phosphor-icons/react/dist/ssr';
import { AnimatedGroup } from '@/components/ui/motion/animated-group';
import { AnimatedDatePicker } from '@/components/ui/AnimatedDatePicker';
import { expenseRepository } from '@/lib/repositories';
import { exportExpensesToCsv } from '@/lib/export/csvExport';
import { generateMonthlyPDFReport } from '@/lib/export/pdfReport';
import { normalizeAccounts } from '@/lib/accounts/normalize';
import { subMonths, startOfMonth, endOfMonth, format } from 'date-fns';
import { logger } from '@/lib/telemetry/logger';
import { sumRupees } from '@/lib/money';

type ExportRange = 'current_month' | 'last_1_month' | 'last_3_months' | 'last_6_months' | 'custom';

function getMonthKeysInRange(start: Date, end: Date): string[] {
  const months: string[] = [];
  const cursor = new Date(start.getFullYear(), start.getMonth(), 1);
  const limit = new Date(end.getFullYear(), end.getMonth(), 1);
  while (cursor <= limit && months.length < 120) {
    months.push(format(cursor, 'yyyy-MM'));
    cursor.setMonth(cursor.getMonth() + 1);
  }
  return months;
}

export default function ExportPage() {
  const { user, isLoading } = useAuthGuard();
  const router = useRouter();
  const { householdId, categories, accounts, budget, addToast } = useStore();
  
  const [selectedRange, setSelectedRange] = useState<ExportRange>('current_month');
  const [customStartDate, setCustomStartDate] = useState(format(startOfMonth(new Date()), 'yyyy-MM-dd'));
  const [customEndDate, setCustomEndDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [isExporting, setIsExporting] = useState(false);

  const resolveRange = (): { startDate: Date; endDate: Date; label: string; csvFilename: string } | null => {
    const now = new Date();
    const anchorMonth = startOfMonth(now);
    let startDate = startOfMonth(now);
    let endDate = endOfMonth(now);
    let label = format(now, 'MMMM yyyy');
    let csvFilename = `SpendDeck_Export_${format(startDate, 'MMM_yyyy')}.csv`;

    switch (selectedRange) {
      case 'current_month':
        break;
      case 'last_1_month':
        startDate = startOfMonth(subMonths(anchorMonth, 1));
        endDate = endOfMonth(subMonths(anchorMonth, 1));
        label = format(startDate, 'MMMM yyyy');
        csvFilename = `SpendDeck_Export_${format(startDate, 'MMM_yyyy')}.csv`;
        break;
      case 'last_3_months':
        startDate = startOfMonth(subMonths(anchorMonth, 3));
        endDate = endOfMonth(now);
        label = `${format(startDate, 'MMM yyyy')} – ${format(endDate, 'MMM yyyy')}`;
        csvFilename = 'SpendDeck_Export_Last_3_Months.csv';
        break;
      case 'last_6_months':
        startDate = startOfMonth(subMonths(anchorMonth, 6));
        endDate = endOfMonth(now);
        label = `${format(startDate, 'MMM yyyy')} – ${format(endDate, 'MMM yyyy')}`;
        csvFilename = 'SpendDeck_Export_Last_6_Months.csv';
        break;
      case 'custom': {
        startDate = new Date(`${customStartDate}T00:00:00`);
        endDate = new Date(`${customEndDate}T23:59:59.999`);
        if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
          addToast({ type: 'error', message: 'Please select valid start and end dates.' });
          return null;
        }
        if (startDate > endDate) {
          addToast({ type: 'error', message: 'Start date cannot be after end date.' });
          return null;
        }
        label = `${format(startDate, 'dd MMM yyyy')} – ${format(endDate, 'dd MMM yyyy')}`;
        csvFilename = `SpendDeck_Export_${format(startDate, 'yyyyMMdd')}_to_${format(endDate, 'yyyyMMdd')}.csv`;
        break;
      }
    }

    return { startDate, endDate, label, csvFilename };
  };

  const loadExpensesInRange = async (startDate: Date, endDate: Date) => {
    if (!householdId) return [];
    const months = getMonthKeysInRange(startDate, endDate);
    const source = await expenseRepository.getExpenses(householdId, months);

    const startMs = startDate.getTime();
    const endMs = endDate.getTime();
    return source.filter((e) => {
      if (e.isDeleted) return false;
      const ms = e.date?.toDate ? e.date.toDate().getTime() : new Date(String(e.date)).getTime();
      return ms >= startMs && ms <= endMs;
    });
  };

  const handleExport = async () => {
    if (!householdId) return;
    const resolved = resolveRange();
    if (!resolved) return;

    setIsExporting(true);
    try {
      const fetchedExpenses = await loadExpensesInRange(resolved.startDate, resolved.endDate);

      if (fetchedExpenses.length === 0) {
        addToast({ type: 'warning', message: 'No transactions found in this date range.' });
      } else {
        exportExpensesToCsv(fetchedExpenses, categories, resolved.csvFilename);
        addToast({ type: 'success', message: 'CSV spreadsheet exported successfully!' });
      }
    } catch (error) {
      logger.error('Export failed', error);
      addToast({ type: 'error', message: 'Failed to export report. Please try again.' });
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportPDF = async () => {
    const resolved = resolveRange();
    if (!resolved) return;
    setIsExporting(true);
    try {
      const catMap = new Map(categories.map((c) => [c.id, c]));
      const accountsMap = new Map(
        normalizeAccounts(accounts).map((a) => [a.id, { name: a.name }])
      );
      const rangedExpenses = (await loadExpensesInRange(resolved.startDate, resolved.endDate)).filter(
        (e) => !e.fromSavings
      );
      if (rangedExpenses.length === 0) {
        addToast({ type: 'warning', message: 'No transactions found in this date range.' });
        return;
      }
      const totalSpent = sumRupees(
        rangedExpenses.filter((e) => e.type !== 'income').map((e) => e.amount)
      );
      const income =
        sumRupees(rangedExpenses.filter((e) => e.type === 'income').map((e) => e.amount)) ||
        budget?.totalIncome ||
        0;
      const budgetAmount = budget?.budgetAmount || 0;
      const balance = income > 0 ? income - totalSpent : budgetAmount - totalSpent;

      generateMonthlyPDFReport({
        monthName: resolved.label,
        userDisplayName: user?.displayName || user?.email?.split('@')[0] || 'SpendDeck User',
        householdName: householdId === 'guest_demo_household' ? 'Local Guest' : 'Personal Household',
        monthlyIncome: income,
        totalSpent,
        budgetAmount,
        balance,
        expenses: rangedExpenses,
        categoriesMap: catMap,
        accountsMap,
      });
      addToast({ type: 'success', message: 'PDF statement exported successfully!' });
    } catch (err) {
      logger.error('PDF export failed', err);
      addToast({ type: 'error', message: 'Failed to generate PDF statement.' });
    } finally {
      setIsExporting(false);
    }
  };

  if (isLoading) return null;

  const rangeOptions: { value: ExportRange; label: string; desc: string }[] = [
    { value: 'current_month', label: 'Current Month', desc: 'Export all transactions for the current month.' },
    { value: 'last_1_month', label: 'Last Month', desc: 'Export all transactions from the previous month.' },
    { value: 'last_3_months', label: 'Last 3 Months', desc: 'Export transactions from the last 3 months.' },
    { value: 'last_6_months', label: 'Last 6 Months', desc: 'Export transactions from the last 6 months.' },
    { value: 'custom', label: 'Custom Range', desc: 'Select a specific start and end date.' },
  ];

  return (
    <div className="bg-theme-base min-h-screen text-theme-primary font-body pb-32">
      {/* Header */}
      <header className="sticky top-0 z-20 bg-theme-base border-b border-theme-border/50">
        <div className="px-4 h-16 flex items-center justify-between max-w-2xl mx-auto w-full">
          <button 
            type="button"
            aria-label="Go back"
            onClick={() => router.back()}
            className="w-10 h-10 flex items-center justify-center rounded-xl hover:bg-theme-surface-hover active:scale-95 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5 text-theme-primary" />
          </button>
          <h1 className="text-lg font-semibold tracking-tight">Export Reports</h1>
          <div className="w-10" />
        </div>
      </header>

      <main className="px-6 pt-8 max-w-2xl mx-auto w-full">
        <div className="mb-8 text-center flex flex-col items-center">
          <div className="w-14 h-14 rounded-2xl bg-theme-accent/10 flex items-center justify-center mb-4 border border-theme-accent/25">
            <FileSpreadsheet className="w-7 h-7 text-theme-accent" />
          </div>
          <h2 className="font-sans text-2xl sm:text-3xl font-semibold text-theme-primary mb-2">
            Download your data
          </h2>
          <p className="text-sm text-theme-secondary max-w-md">
            Export your transaction history as a CSV spreadsheet or PDF statement for Excel, Google Sheets, or Numbers.
          </p>
        </div>

        <div className="space-y-6">
          <div className="bg-theme-surface border border-theme-border/60 rounded-2xl p-6 shadow-sm">
            <h3 className="font-medium text-theme-primary mb-4 flex items-center gap-2">
              <CalendarIcon className="w-5 h-5 text-theme-secondary" />
              Select Date Range
            </h3>
            
            <AnimatedGroup preset="fade" className="flex flex-col gap-3">
              {rangeOptions.map((option) => (
                <label 
                  key={option.value}
                  className={`flex items-start gap-4 p-4 rounded-2xl border cursor-pointer transition-all ${
                    selectedRange === option.value 
                      ? 'border-theme-accent bg-theme-accent/5 ring-1 ring-theme-accent/20' 
                      : 'border-theme-border/40 bg-theme-elevated hover:bg-theme-surface-hover'
                  }`}
                >
                  <div className="mt-0.5 flex items-center justify-center">
                    <div className={`w-5 h-5 rounded-full border flex items-center justify-center ${
                      selectedRange === option.value ? 'border-theme-accent bg-theme-accent' : 'border-theme-secondary/50'
                    }`}>
                      {selectedRange === option.value && <div className="w-2 h-2 rounded-full bg-white" />}
                    </div>
                  </div>
                  <div>
                    <div className="font-medium text-theme-primary">{option.label}</div>
                    <div className="text-sm text-theme-secondary mt-1">{option.desc}</div>
                  </div>
                  <input 
                    type="radio" 
                    name="exportRange" 
                    value={option.value} 
                    checked={selectedRange === option.value}
                    onChange={() => setSelectedRange(option.value)}
                    className="sr-only" 
                  />
                </label>
              ))}
            </AnimatedGroup>

            {/* Custom Range Inputs */}
            {selectedRange === 'custom' && (
              <div className="mt-6 p-4 rounded-2xl bg-theme-base border border-theme-border/40 flex flex-col sm:flex-row gap-4 animate-fade-in">
                <div className="flex-1">
                  <label htmlFor="export-start-date" className="block text-xs font-medium text-theme-secondary mb-1.5 uppercase tracking-wider">Start Date</label>
                  <AnimatedDatePicker
                    id="export-start-date"
                    value={customStartDate}
                    onChange={setCustomStartDate}
                    placeholder="Select start date"
                    disableFuture
                    variant="compact"
                    triggerClassName="px-4 py-3 bg-theme-surface border-theme-border/50"
                  />
                </div>
                <div className="flex-1">
                  <label htmlFor="export-end-date" className="block text-xs font-medium text-theme-secondary mb-1.5 uppercase tracking-wider">End Date</label>
                  <AnimatedDatePicker
                    id="export-end-date"
                    value={customEndDate}
                    onChange={setCustomEndDate}
                    placeholder="Select end date"
                    disableFuture
                    variant="compact"
                    triggerClassName="px-4 py-3 bg-theme-surface border-theme-border/50"
                  />
                </div>
              </div>
            )}
          </div>
          
          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <button
              type="button"
              onClick={handleExport}
              disabled={isExporting}
              className={`flex-1 py-4 rounded-2xl font-semibold text-theme-on-accent flex items-center justify-center gap-2 transition-all ${
                isExporting 
                  ? 'bg-theme-accent/70 cursor-not-allowed' 
                  : 'bg-theme-accent hover:bg-theme-accent-hover active:scale-[0.98] shadow-lg'
              }`}
            >
              {isExporting ? (
                <>
                  <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  Generating Report...
                </>
              ) : (
                <>
                  <Download className="w-5 h-5" />
                  Export CSV (.csv)
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleExportPDF}
              className="flex-1 py-4 rounded-2xl font-semibold text-theme-primary bg-theme-surface border border-theme-border/60 hover:bg-theme-elevated active:scale-[0.98] flex items-center justify-center gap-2 transition-all shadow-sm"
            >
              <FileDown className="w-5 h-5 text-theme-accent stroke-[2]" />
              Export PDF Statement
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
