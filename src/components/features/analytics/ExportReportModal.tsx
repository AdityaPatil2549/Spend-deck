'use client';

import React, { useState } from 'react';
import { generateMonthlyPDFReport } from '@/lib/export/pdfReport';
import { downloadCsvFile } from '@/lib/export/csvExport';
import { format } from 'date-fns';
import { triggerHaptic } from '@/lib/haptics';
import {
  DownloadSimple as FileDown,
  FilePdf as FileText,
  FileCsv as Table,
} from '@phosphor-icons/react/dist/ssr';
import { useStore } from '@/store';
import { normalizeAccounts } from '@/lib/accounts/normalize';
import { logger } from '@/lib/telemetry/logger';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/Dialog';
import type { ExpenseDocument, BudgetDocument, CategoryDocument } from '@/types/firestore';

interface ExportReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  expenses: ExpenseDocument[];
  budget: BudgetDocument | null;
  categoriesMap: Map<string, CategoryDocument>;
  householdId: string;
}

export const ExportReportModal: React.FC<ExportReportModalProps> = ({
  isOpen,
  onClose,
  expenses,
  budget,
  categoriesMap,
  householdId,
}) => {
  const [isExportingPDF, setIsExportingPDF] = useState(false);
  const [isExportingCSV, setIsExportingCSV] = useState(false);
  const user = useStore((s) => s.user);
  const accounts = useStore((s) => s.accounts);
  const addToast = useStore((s) => s.addToast);

  if (!isOpen) return null;

  const activeExpenses = expenses.filter((e) => !e.isDeleted);
  const pdfExpenses = activeExpenses.filter((e) => !e.fromSavings);
  const currentMonthName = format(new Date(), 'MMMM yyyy');
  const currentMonthId = budget?.id || format(new Date(), 'yyyy-MM');
  const monthlyIncome = budget?.totalIncome || 0;
  const totalSpent = budget?.totalSpent || 0;
  const budgetAmount = budget?.budgetAmount || 0;
  const balance = monthlyIncome > 0 ? monthlyIncome - totalSpent : budgetAmount - totalSpent;

  const handleExportPDF = () => {
    setIsExportingPDF(true);
    triggerHaptic('medium');
    try {
      const accountsMap = new Map(
        normalizeAccounts(accounts).map((a) => [a.id, { name: a.name }])
      );
      generateMonthlyPDFReport({
        monthName: currentMonthName,
        userDisplayName: user?.displayName || user?.email?.split('@')[0] || 'SpendDeck User',
        householdName: householdId === 'guest_demo_household' ? 'Local Guest' : 'SpendDeck Household',
        monthlyIncome,
        totalSpent,
        budgetAmount,
        balance,
        expenses: pdfExpenses,
        categoriesMap,
        accountsMap,
      });
      triggerHaptic('heavy');
      addToast({ type: 'success', message: 'PDF statement downloaded.' });
    } catch (err) {
      logger.error('Failed to export PDF', err);
      addToast({ type: 'error', message: 'Failed to export PDF statement.' });
    } finally {
      setIsExportingPDF(false);
      onClose();
    }
  };

  const handleExportCSV = () => {
    setIsExportingCSV(true);
    triggerHaptic('medium');
    try {
      const headers = ['Date', 'Category', 'Note', 'Amount', 'Type', 'Payment Mode'];
      const rows = activeExpenses.map((exp) => {
        const cat = categoriesMap.get(exp.categoryId)?.name || 'General';
        let dateStr = '';
        try {
          dateStr = format(exp.date.toDate(), 'yyyy-MM-dd HH:mm');
        } catch {
          dateStr = 'N/A';
        }
        return [
          dateStr,
          cat,
          exp.note || '',
          exp.amount.toFixed(2),
          exp.type || 'expense',
          exp.accountId || 'upi',
        ];
      });

      downloadCsvFile(`SpendDeck-Ledger-${currentMonthId}.csv`, headers, rows);
      triggerHaptic('heavy');
      addToast({ type: 'success', message: 'CSV spreadsheet downloaded.' });
    } catch (err) {
      logger.error('Failed to export CSV', err);
      addToast({ type: 'error', message: 'Failed to export CSV spreadsheet.' });
    } finally {
      setIsExportingCSV(false);
      onClose();
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md p-6 sm:p-7 space-y-5">
        <DialogHeader className="pb-3 border-b border-theme-border/30 text-left">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-theme-accent/10 text-theme-accent flex items-center justify-center">
              <FileDown className="w-4 h-4 stroke-[2.2]" />
            </div>
            <div>
              <DialogTitle className="font-bold text-base text-theme-primary">
                Export Statement
              </DialogTitle>
              <DialogDescription className="text-xs text-theme-secondary">
                For parents, hostel accounting & personal tax
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-3">
          {/* PDF Report Option */}
          <button
            type="button"
            onClick={handleExportPDF}
            disabled={isExportingPDF}
            className="w-full p-4 rounded-2xl bg-theme-base/70 hover:bg-theme-base border border-theme-border/40 flex items-center justify-between text-left transition-all active:scale-[0.99] cursor-pointer disabled:opacity-50"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-500/10 text-rose-500 flex items-center justify-center">
                <FileText className="w-5 h-5" />
              </div>
              <div>
                <strong className="text-xs font-bold text-theme-primary block">
                  Executive PDF Report
                </strong>
                <span className="text-[11px] text-theme-secondary block">
                  Includes category charts, health rating & transaction ledger
                </span>
              </div>
            </div>
            <span className="text-xs font-semibold text-theme-accent">
              {isExportingPDF ? 'Generating...' : 'Download'}
            </span>
          </button>

          {/* CSV Spreadsheet Option */}
          <button
            type="button"
            onClick={handleExportCSV}
            disabled={isExportingCSV}
            className="w-full p-4 rounded-2xl bg-theme-base/70 hover:bg-theme-base border border-theme-border/40 flex items-center justify-between text-left transition-all active:scale-[0.99] cursor-pointer disabled:opacity-50"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center">
                <Table className="w-5 h-5" />
              </div>
              <div>
                <strong className="text-xs font-bold text-theme-primary block">
                  Raw CSV Spreadsheet
                </strong>
                <span className="text-[11px] text-theme-secondary block">
                  Compatible with Microsoft Excel, Google Sheets & Apple Numbers
                </span>
              </div>
            </div>
            <span className="text-xs font-semibold text-theme-accent">
              {isExportingCSV ? 'Exporting...' : 'Download'}
            </span>
          </button>
        </div>

        <div className="pt-2 text-center">
          <p className="text-xs text-theme-secondary">
            Exports are generated locally on your device.
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
};
