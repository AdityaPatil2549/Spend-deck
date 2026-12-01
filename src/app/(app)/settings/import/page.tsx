'use client';

import React, { useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { format } from 'date-fns';
import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  CheckCircle2,
  FileSpreadsheet,
  Sparkles,
  Upload,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';
import { useAuthGuard } from '@/hooks/useAuth';
import { useStore } from '@/store';
import { Button } from '@/components/ui/Button';
import { TextEffect } from '@/components/ui/motion/text-effect';
import { dexieExpenseRepository } from '@/lib/repositories';
import { EXPENSES_QUERY_KEY } from '@/hooks/queries/useExpensesQuery';
import { getLocalMonthString } from '@/lib/date-sharding';
import { formatCurrency } from '@/lib/utils';
import { addRupees } from '@/lib/money';
import { loadSpreadsheetFile, type LoadedWorkbookData } from '@/lib/import/fileReader';
import {
  buildHeadersForRow,
  detectHeaderRow,
  suggestColumnMapping,
  transformMatrixToImportRows,
  type ColumnMapping,
  type ParsedImportRow,
  type SignConvention,
} from '@/lib/import/tabularImport';
import { logger } from '@/lib/telemetry/logger';

const MAPPING_FIELDS: Array<{ key: keyof ColumnMapping; label: string; hint: string }> = [
  { key: 'dateCol', label: 'Date', hint: 'Transaction date' },
  { key: 'amountCol', label: 'Amount (Single)', hint: 'Used if no Debit/Credit split' },
  { key: 'debitCol', label: 'Debit / Outflow', hint: 'Bank statement debit column' },
  { key: 'creditCol', label: 'Credit / Inflow', hint: 'Bank statement credit column' },
  { key: 'typeCol', label: 'Type', hint: 'Expense / Income / Dr / Cr' },
  { key: 'noteCol', label: 'Note / Description', hint: 'Narration or remarks' },
  { key: 'payeeCol', label: 'Payee / Merchant', hint: 'Combined with Note if present' },
  { key: 'categoryCol', label: 'Category', hint: 'Auto-predicted if missing' },
  { key: 'accountCol', label: 'Account / Savings', hint: 'UPI / Bank / Cash' },
  { key: 'timeCol', label: 'Time (Optional)', hint: 'If separate from Date' },
];

export default function ImportDataPage() {
  const { user, isLoading } = useAuthGuard();
  const router = useRouter();
  const queryClient = useQueryClient();
  const {
    householdId,
    categories,
    categoriesMap,
    accounts,
    expenses,
    selectedMonth,
    addExpenseOptimistic,
    adjustTotalSpentOptimistic,
    addToast,
  } = useStore();

  const fileInputRef = useRef<HTMLInputElement>(null);

  const [workbook, setWorkbook] = useState<LoadedWorkbookData | null>(null);
  const [selectedSheet, setSelectedSheet] = useState<string>('');
  const [headerRowIndex, setHeaderRowIndex] = useState<number>(0);
  const [hasHeader, setHasHeader] = useState<boolean>(true);
  const [mapping, setMapping] = useState<ColumnMapping>({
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
  });
  const [signConvention, setSignConvention] = useState<SignConvention>('auto');
  const [skipDuplicates, setSkipDuplicates] = useState<boolean>(true);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isParsing, setIsParsing] = useState<boolean>(false);
  const [isImporting, setIsImporting] = useState<boolean>(false);
  const [importSummary, setImportSummary] = useState<{
    importedCount: number;
    skippedDuplicates: number;
    skippedInvalid: number;
  } | null>(null);

  const activeMatrix = useMemo(() => {
    if (!workbook || !selectedSheet) return [];
    return workbook.sheets[selectedSheet] || [];
  }, [workbook, selectedSheet]);

  const maxColumns = useMemo(() => {
    if (activeMatrix.length === 0) return 0;
    return Math.max(...activeMatrix.slice(0, 30).map((r) => r.length), 1);
  }, [activeMatrix]);

  const headers = useMemo(() => {
    if (activeMatrix.length === 0) return [];
    if (!hasHeader) {
      return Array.from({ length: maxColumns }, (_, i) => `Column ${i + 1}`);
    }
    const safeIdx = Math.min(Math.max(0, headerRowIndex), activeMatrix.length - 1);
    return buildHeadersForRow(activeMatrix[safeIdx] || [], maxColumns);
  }, [activeMatrix, hasHeader, headerRowIndex, maxColumns]);

  const initializeSheetState = (matrix: string[][]) => {
    const detected = detectHeaderRow(matrix);
    setHeaderRowIndex(detected.headerRowIndex);
    setHasHeader(detected.hasHeader);
    const dataSlice = detected.hasHeader
      ? matrix.slice(detected.headerRowIndex + 1)
      : matrix;
    setMapping(suggestColumnMapping(detected.headers, dataSlice, detected.hasHeader));
    setImportSummary(null);
  };

  const handleFile = async (file: File) => {
    setIsParsing(true);
    setImportSummary(null);
    try {
      const loaded = await loadSpreadsheetFile(file);
      const firstNonEmptySheet =
        loaded.sheetNames.find((name) => (loaded.sheets[name]?.length || 0) > 0) ||
        loaded.sheetNames[0] ||
        '';
      setWorkbook(loaded);
      setSelectedSheet(firstNonEmptySheet);
      const matrix = loaded.sheets[firstNonEmptySheet] || [];
      if (matrix.length === 0) {
        addToast({ type: 'warning', message: 'The selected file has no readable rows.' });
      } else {
        initializeSheetState(matrix);
      }
    } catch (err) {
      logger.error('Failed to read spreadsheet file', err);
      addToast({
        type: 'error',
        message: 'Could not read that file. Please upload a valid .csv, .tsv, .xlsx, or .xls file.',
      });
    } finally {
      setIsParsing(false);
    }
  };

  const handleSheetChange = (sheetName: string) => {
    setSelectedSheet(sheetName);
    if (workbook) {
      initializeSheetState(workbook.sheets[sheetName] || []);
    }
  };

  const handleHeaderRowChange = (nextIdx: number, nextHasHeader: boolean) => {
    if (activeMatrix.length === 0) return;
    const clamped = Math.min(Math.max(0, nextIdx), activeMatrix.length - 1);
    setHeaderRowIndex(clamped);
    setHasHeader(nextHasHeader);
    const width = Math.max(...activeMatrix.slice(0, 30).map((r) => r.length), 1);
    const nextHeaders = nextHasHeader
      ? buildHeadersForRow(activeMatrix[clamped] || [], width)
      : Array.from({ length: width }, (_, i) => `Column ${i + 1}`);
    const dataSlice = nextHasHeader ? activeMatrix.slice(clamped + 1) : activeMatrix;
    setMapping(suggestColumnMapping(nextHeaders, dataSlice, nextHasHeader));
  };

  const parsedRows: ParsedImportRow[] = useMemo(() => {
    if (activeMatrix.length === 0) return [];
    return transformMatrixToImportRows({
      matrix: activeMatrix,
      headerRowIndex,
      hasHeader,
      mapping,
      signConvention,
      categories,
      categoriesMap,
      accounts,
      existingExpenses: expenses,
    });
  }, [
    activeMatrix,
    headerRowIndex,
    hasHeader,
    mapping,
    signConvention,
    categories,
    categoriesMap,
    accounts,
    expenses,
  ]);

  const stats = useMemo(() => {
    let readyCount = 0;
    let duplicateCount = 0;
    let errorCount = 0;
    let totalExpense = 0;
    let totalIncome = 0;

    for (const row of parsedRows) {
      if (row.error) {
        errorCount += 1;
        continue;
      }
      if (row.isDuplicate && skipDuplicates) {
        duplicateCount += 1;
        continue;
      }
      readyCount += 1;
      if (row.type === 'income') {
        totalIncome = addRupees(totalIncome, row.amount || 0);
      } else {
        totalExpense = addRupees(totalExpense, row.amount || 0);
      }
    }

    return { readyCount, duplicateCount, errorCount, totalExpense, totalIncome };
  }, [parsedRows, skipDuplicates]);

  const rowsToImport = useMemo(
    () => parsedRows.filter((r) => !r.error && (!skipDuplicates || !r.isDuplicate)),
    [parsedRows, skipDuplicates]
  );

  const handleImport = async () => {
    if (!user || rowsToImport.length === 0) return;
    const targetHousehold = householdId || user.uid;
    setIsImporting(true);
    let currentMonthExpenseDelta = 0;
    let importedCount = 0;

    try {
      for (const row of rowsToImport) {
        if (!row.date || !row.amount) continue;
        const created = await dexieExpenseRepository.addExpense(targetHousehold, user.uid, {
          amount: row.amount,
          categoryId: row.categoryId,
          note: row.note || undefined,
          date: row.date.toISOString(),
          type: row.type,
          accountId: row.accountId,
        });
        addExpenseOptimistic(created);
        if (row.type === 'expense' && getLocalMonthString(row.date) === selectedMonth) {
          currentMonthExpenseDelta = addRupees(currentMonthExpenseDelta, row.amount);
        }
        importedCount += 1;
      }

      if (currentMonthExpenseDelta > 0) {
        adjustTotalSpentOptimistic(currentMonthExpenseDelta);
      }

      await queryClient.invalidateQueries({ queryKey: [EXPENSES_QUERY_KEY, targetHousehold] });

      setImportSummary({
        importedCount,
        skippedDuplicates: stats.duplicateCount,
        skippedInvalid: stats.errorCount,
      });
      addToast({
        type: 'success',
        message: `Imported ${importedCount} transaction${importedCount === 1 ? '' : 's'} into SpendDeck.`,
      });
    } catch (err) {
      logger.error('Failed to import transactions', err);
      addToast({ type: 'error', message: 'Import interrupted. Some transactions may need retrying.' });
    } finally {
      setIsImporting(false);
    }
  };

  if (isLoading || !user) return null;

  return (
    <div className="bg-theme-base text-theme-primary flex flex-col min-h-screen font-body w-full pb-32">
      <div className="px-5 md:px-8 pt-10 md:max-w-5xl md:mx-auto w-full flex-1 flex flex-col gap-6">
        {/* Header */}
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => router.back()}
            aria-label="Go back"
            className="p-3 -ml-3 rounded-full hover:bg-theme-surface transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent"
          >
            <ArrowLeft className="w-6 h-6 text-theme-primary" />
          </button>
          <div>
            <TextEffect
              as="h1"
              preset="fade"
              className="text-2xl sm:text-3xl font-display font-bold tracking-tight text-theme-primary"
            >
              Import Data (CSV &amp; Excel)
            </TextEffect>
            <p className="text-xs sm:text-sm text-theme-secondary mt-0.5">
              Bring transactions from bank statements, Splitwise, Walnut, Notion, or custom spreadsheets — any column layout auto-maps.
            </p>
          </div>
        </div>

        {/* Upload Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            const dropped = e.dataTransfer.files?.[0];
            if (dropped) void handleFile(dropped);
          }}
          className={`rounded-3xl border-2 border-dashed p-6 sm:p-8 text-center transition-all ${
            isDragging
              ? 'border-theme-accent bg-theme-accent/10'
              : 'border-theme-border/70 bg-theme-surface/70 hover:border-theme-accent/50'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.tsv,.txt,.xlsx,.xls,.ods"
            aria-label="Upload CSV or Excel file"
            className="hidden"
            onChange={(e) => {
              const picked = e.target.files?.[0];
              if (picked) void handleFile(picked);
              e.target.value = '';
            }}
          />

          <div className="w-12 h-12 rounded-2xl bg-theme-accent/15 text-theme-accent flex items-center justify-center mx-auto mb-3">
            {isParsing ? (
              <RefreshCw className="w-6 h-6 animate-spin" />
            ) : (
              <Upload className="w-6 h-6" />
            )}
          </div>

          <h2 className="text-base font-bold text-theme-primary">
            {workbook ? workbook.fileName : 'Drop your CSV or Excel file here'}
          </h2>
          <p className="text-xs text-theme-secondary max-w-md mx-auto mt-1 mb-4">
            Supports <span className="font-mono">.csv</span>, <span className="font-mono">.tsv</span>,{' '}
            <span className="font-mono">.xlsx</span>, <span className="font-mono">.xls</span>, split Debit/Credit columns, preamble bank rows, and headerless sheets.
          </p>

          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => fileInputRef.current?.click()}
            disabled={isParsing}
          >
            <FileSpreadsheet className="w-4 h-4 mr-2 text-theme-accent" />
            {workbook ? 'Choose Another File' : 'Select CSV or Excel File'}
          </Button>
        </div>

        {/* Completion Banner */}
        {importSummary && (
          <div className="rounded-3xl border border-theme-positive/40 bg-theme-positive-light p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-theme-positive shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-sm text-theme-primary">
                  Imported {importSummary.importedCount} transaction{importSummary.importedCount === 1 ? '' : 's'}!
                </p>
                <p className="text-xs text-theme-secondary mt-0.5">
                  Skipped {importSummary.skippedDuplicates} duplicate(s) and {importSummary.skippedInvalid} invalid row(s).
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" onClick={() => router.push('/transactions')}>
                View Ledger
              </Button>
              <Button size="sm" onClick={() => router.push('/dashboard')}>
                Go to Dashboard
              </Button>
            </div>
          </div>
        )}

        {/* Structure & Mapping Controls */}
        {workbook && activeMatrix.length > 0 && (
          <>
            <section className="rounded-3xl bg-theme-surface/80 border border-theme-border/60 p-5 sm:p-6 space-y-5 shadow-sm">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-theme-border/40">
                <div className="flex items-center gap-2.5">
                  <Sparkles className="w-5 h-5 text-theme-accent shrink-0" />
                  <div>
                    <h3 className="text-base font-bold text-theme-primary">
                      Smart Structure &amp; Column Mapping
                    </h3>
                    <p className="text-xs text-theme-secondary">
                      Auto-detected from your file — adjust any dropdown if your export uses custom names.
                    </p>
                  </div>
                </div>

                {workbook.sheetNames.length > 1 && (
                  <div className="flex items-center gap-2">
                    <label htmlFor="import-sheet-select" className="text-xs font-semibold text-theme-secondary">
                      Sheet:
                    </label>
                    <select
                      id="import-sheet-select"
                      value={selectedSheet}
                      onChange={(e) => handleSheetChange(e.target.value)}
                      className="bg-theme-base border border-theme-border rounded-xl px-3 py-1.5 text-xs font-semibold text-theme-primary focus:outline-none focus:ring-2 focus:ring-theme-accent"
                    >
                      {workbook.sheetNames.map((name) => (
                        <option key={name} value={name}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {/* Header Row + Sign Rule + Dedup Controls */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="p-3.5 rounded-2xl bg-theme-base/60 border border-theme-border/40 space-y-2">
                  <label htmlFor="import-header-row" className="block text-xs font-semibold text-theme-secondary">
                    Header Row Position
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="import-header-row"
                      type="number"
                      min={1}
                      max={Math.max(1, activeMatrix.length)}
                      value={headerRowIndex + 1}
                      disabled={!hasHeader}
                      onChange={(e) => handleHeaderRowChange(Number(e.target.value) - 1, hasHeader)}
                      className="w-20 bg-theme-surface border border-theme-border rounded-xl px-2.5 py-1.5 text-xs font-mono text-theme-primary disabled:opacity-50"
                    />
                    <label className="flex items-center gap-1.5 text-xs text-theme-secondary cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={hasHeader}
                        onChange={(e) => handleHeaderRowChange(headerRowIndex, e.target.checked)}
                        className="accent-emerald-500"
                      />
                      File has headers
                    </label>
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-theme-base/60 border border-theme-border/40 space-y-2">
                  <label htmlFor="import-sign-convention" className="block text-xs font-semibold text-theme-secondary">
                    Positive / Negative Rule
                  </label>
                  <select
                    id="import-sign-convention"
                    value={signConvention}
                    onChange={(e) => setSignConvention(e.target.value as SignConvention)}
                    className="w-full bg-theme-surface border border-theme-border rounded-xl px-2.5 py-1.5 text-xs text-theme-primary focus:outline-none focus:ring-2 focus:ring-theme-accent"
                  >
                    <option value="auto">Auto-detect (Recommended)</option>
                    <option value="negative-is-expense">Negative = Expense, Positive = Income</option>
                    <option value="positive-is-expense">Positive = Expense</option>
                  </select>
                </div>

                <div className="p-3.5 rounded-2xl bg-theme-base/60 border border-theme-border/40 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-theme-primary">Skip Duplicates</p>
                    <p className="text-[11px] text-theme-secondary">
                      Ignore rows matching existing entries
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    aria-label="Skip duplicate transactions"
                    checked={skipDuplicates}
                    onChange={(e) => setSkipDuplicates(e.target.checked)}
                    className="w-4 h-4 accent-emerald-500 cursor-pointer"
                  />
                </div>
              </div>

              {/* Column Mapping Dropdowns */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {MAPPING_FIELDS.map(({ key, label, hint }) => (
                  <div key={key} className="space-y-1">
                    <label htmlFor={`map-${key}`} className="flex items-center justify-between text-xs font-semibold text-theme-primary">
                      <span>{label}</span>
                      <span className="text-[10px] font-normal text-theme-secondary">{hint}</span>
                    </label>
                    <select
                      id={`map-${key}`}
                      value={mapping[key] === null ? '' : String(mapping[key])}
                      onChange={(e) => {
                        const val = e.target.value === '' ? null : Number(e.target.value);
                        setMapping((prev) => ({ ...prev, [key]: val }));
                      }}
                      className="w-full bg-theme-base border border-theme-border rounded-xl px-3 py-2 text-xs text-theme-primary focus:outline-none focus:ring-2 focus:ring-theme-accent"
                    >
                      <option value="">— Not mapped / Auto —</option>
                      {headers.map((h, idx) => (
                        <option key={`${h}-${idx}`} value={String(idx)}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </section>

            {/* Summary Stats & Import Action */}
            <section className="rounded-3xl bg-theme-surface/80 border border-theme-border/60 p-5 sm:p-6 space-y-4 shadow-sm">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-2.5 text-xs">
                  <span className="px-3 py-1.5 rounded-xl bg-theme-positive-light text-theme-positive font-bold">
                    {stats.readyCount} Ready
                  </span>
                  {stats.duplicateCount > 0 && (
                    <span className="px-3 py-1.5 rounded-xl bg-amber-500/15 text-theme-warning font-semibold">
                      {stats.duplicateCount} Duplicate(s) Skipped
                    </span>
                  )}
                  {stats.errorCount > 0 && (
                    <span className="px-3 py-1.5 rounded-xl bg-rose-500/15 text-theme-danger font-semibold inline-flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      {stats.errorCount} Skipped (Invalid)
                    </span>
                  )}
                  <span className="px-3 py-1.5 rounded-xl bg-theme-base border border-theme-border/50 text-theme-secondary font-mono">
                    Out: {formatCurrency(stats.totalExpense)} · In: {formatCurrency(stats.totalIncome)}
                  </span>
                </div>

                <Button
                  type="button"
                  onClick={handleImport}
                  isLoading={isImporting}
                  disabled={rowsToImport.length === 0 || isImporting}
                >
                  Import {rowsToImport.length} Transaction{rowsToImport.length === 1 ? '' : 's'}
                </Button>
              </div>

              {/* Preview Table */}
              <div className="overflow-x-auto rounded-2xl border border-theme-border/50">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-theme-base/80 text-theme-secondary border-b border-theme-border/50">
                      <th className="py-2.5 px-3 font-semibold">Row</th>
                      <th className="py-2.5 px-3 font-semibold">Date</th>
                      <th className="py-2.5 px-3 font-semibold">Type</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Amount</th>
                      <th className="py-2.5 px-3 font-semibold">Category</th>
                      <th className="py-2.5 px-3 font-semibold">Account</th>
                      <th className="py-2.5 px-3 font-semibold">Note</th>
                      <th className="py-2.5 px-3 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-theme-border/30">
                    {parsedRows.slice(0, 60).map((row) => {
                      const cat = categoriesMap.get(row.categoryId);
                      const acc = accounts.find((a) => a.id === row.accountId);
                      return (
                        <tr
                          key={row.rowIndex}
                          className={row.error || (row.isDuplicate && skipDuplicates) ? 'opacity-55' : ''}
                        >
                          <td className="py-2 px-3 font-mono text-theme-tertiary">{row.rowIndex}</td>
                          <td className="py-2 px-3 whitespace-nowrap font-mono">
                            {row.date ? format(row.date, 'dd MMM yyyy') : '—'}
                          </td>
                          <td className="py-2 px-3 capitalize">
                            <span
                              className={`px-2 py-0.5 rounded-md font-semibold ${
                                row.type === 'income'
                                  ? 'bg-theme-positive-light text-theme-positive'
                                  : 'bg-theme-base text-theme-primary'
                              }`}
                            >
                              {row.type}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-semibold whitespace-nowrap">
                            {row.amount !== null ? formatCurrency(row.amount, row.amount % 1 !== 0) : '—'}
                          </td>
                          <td className="py-2 px-3 whitespace-nowrap">
                            <span>{cat?.name || row.categoryId}</span>
                            {row.categoryPredicted && !row.error && (
                              <span className="ml-1 text-[10px] text-theme-accent font-semibold">
                                (auto)
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3 whitespace-nowrap text-theme-secondary">
                            {acc?.name || row.accountId}
                          </td>
                          <td className="py-2 px-3 max-w-[240px] truncate text-theme-secondary">
                            {row.note || '—'}
                          </td>
                          <td className="py-2 px-3 whitespace-nowrap">
                            {row.error ? (
                              <span className="text-theme-danger font-semibold">{row.error}</span>
                            ) : row.isDuplicate && skipDuplicates ? (
                              <span className="text-theme-warning font-semibold">Duplicate</span>
                            ) : (
                              <span className="text-theme-positive font-semibold">Ready</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {parsedRows.length > 60 && (
                <p className="text-[11px] text-theme-secondary text-right">
                  Showing first 60 of {parsedRows.length} rows in preview. All valid rows will be imported.
                </p>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}
