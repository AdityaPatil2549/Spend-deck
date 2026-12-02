'use client';

import React from 'react';
import {
  MorphingDialog,
  MorphingDialogTrigger,
  MorphingDialogContainer,
  MorphingDialogContent,
  MorphingDialogTitle,
  MorphingDialogClose,
  useMorphingDialog,
} from '@/components/ui/motion/morphing-dialog';
import { ExpenseForm } from '@/components/features/expenses/ExpenseForm';
import type { ExpenseDocument } from '@/types/firestore';

interface EditExpenseMorphProps {
  children: React.ReactNode;
  expense: ExpenseDocument;
  className?: string;
  ariaLabel?: string;
}

function EditExpenseFormWithClose({ expense }: { expense: ExpenseDocument }) {
  const { setIsOpen } = useMorphingDialog();
  return <ExpenseForm editingExpense={expense} onSuccess={() => setIsOpen(false)} />;
}

export function EditExpenseMorph({ children, expense, className, ariaLabel }: EditExpenseMorphProps) {
  return (
    <MorphingDialog transition={{ type: 'spring', bounce: 0, duration: 0.4 }}>
      <MorphingDialogTrigger className={className} ariaLabel={ariaLabel}>
        {children}
      </MorphingDialogTrigger>

      <MorphingDialogContainer>
        <MorphingDialogContent className="bg-theme-surface rounded-2xl p-6 shadow-xl w-full max-w-md border border-theme-border">
          <div className="flex justify-between items-center mb-6">
            <MorphingDialogTitle className="text-2xl font-display font-medium text-theme-primary">
              Edit Transaction
            </MorphingDialogTitle>
            <MorphingDialogClose />
          </div>

          <EditExpenseFormWithClose expense={expense} />
        </MorphingDialogContent>
      </MorphingDialogContainer>
    </MorphingDialog>
  );
}
