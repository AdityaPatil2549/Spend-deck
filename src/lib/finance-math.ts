import { getDaysInMonth, getDate } from 'date-fns';
import { fromPaise, sumRupees, toPaise, toSignedPaise } from '@/lib/money';

export interface FinancialSummary {
  totalSpent: number;
  remainingBudget: number;
  percentageUsed: number;
  safeDailySpend: number;
  projectedMonthlyTotal: number;
  isOverBudget: boolean;
}

export interface VelocityMetrics {
  totalSpent: number;
  budgetAmount: number;
  remainingBudget: number;
  percentageUsed: number;
  safeDailySpend: number;
  dailyAverage: number;
  projectedMonthlyTotal: number;
  expectedSpendToDate: number;
  paceVariance: number;
  daysInMonth: number;
  currentDay: number;
  daysRemaining: number;
  isOverBudget: boolean;
}

export function calculateSpendPercentage(spent: number, limit: number): number {
  if (!limit || limit <= 0) return 0; // Prevent Division-by-Zero / Infinity
  const rawPercentage = (toPaise(spent) / toPaise(limit)) * 100;
  return Number(Math.min(rawPercentage, 999.9).toFixed(1));
}

export function calculateVelocityMetrics(
  totalSpentRupees: number,
  monthlyBudgetRupees: number,
  referenceDate: Date = new Date()
): VelocityMetrics {
  const spentPaise = toPaise(totalSpentRupees);
  const budgetPaise = toPaise(Math.max(monthlyBudgetRupees, 0));
  const remainingPaise = budgetPaise - spentPaise;

  const totalSpent = fromPaise(spentPaise);
  const budgetAmount = fromPaise(budgetPaise);
  const remainingBudget = fromPaise(remainingPaise);
  const percentageUsed = calculateSpendPercentage(totalSpent, budgetAmount);

  const daysInMonth = Math.max(getDaysInMonth(referenceDate), 1);
  const currentDay = Math.max(getDate(referenceDate), 1);
  const daysRemaining = Math.max(daysInMonth - currentDay + 1, 1);

  // Integer-paise floor for safe daily allowance, converting back cleanly to whole rupees
  const safeDailyPaise = remainingPaise > 0 ? Math.floor(remainingPaise / daysRemaining) : 0;
  const safeDailySpend = Math.floor(fromPaise(safeDailyPaise));

  const averageDailyPaise = spentPaise / currentDay;
  const dailyAverage = Math.round(fromPaise(averageDailyPaise));

  const projectedPaise = spentPaise + (daysRemaining - 1) * averageDailyPaise;
  const projectedMonthlyTotal = Math.round(fromPaise(projectedPaise));

  const expectedPaise = budgetPaise > 0 ? Math.round((budgetPaise * currentDay) / daysInMonth) : 0;
  const paceVariance = fromPaise(toSignedPaise(fromPaise(expectedPaise - spentPaise)));

  return {
    totalSpent,
    budgetAmount,
    remainingBudget,
    percentageUsed,
    safeDailySpend,
    dailyAverage,
    projectedMonthlyTotal,
    expectedSpendToDate: Math.round(fromPaise(expectedPaise)),
    paceVariance: Math.round(paceVariance),
    daysInMonth,
    currentDay,
    daysRemaining,
    isOverBudget: spentPaise > budgetPaise,
  };
}

export function calculateFinancialSummary(
  expenses: { amount: number; date: Date }[],
  monthlyBudget: number,
  currentDate: Date = new Date()
): FinancialSummary {
  const totalSpent = sumRupees(expenses.map((item) => item.amount));
  const metrics = calculateVelocityMetrics(totalSpent, monthlyBudget, currentDate);

  return {
    totalSpent: metrics.totalSpent,
    remainingBudget: metrics.remainingBudget,
    percentageUsed: metrics.percentageUsed,
    safeDailySpend: metrics.safeDailySpend,
    projectedMonthlyTotal: metrics.projectedMonthlyTotal,
    isOverBudget: metrics.isOverBudget,
  };
}
