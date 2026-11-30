import { describe, expect, it } from 'vitest';
import { addRupees, formatPaise, subtractRupees, sumRupees, toPaise, toSignedPaise } from '@/lib/money';
import { calculateFinancialSummary, calculateVelocityMetrics } from '@/lib/finance-math';

describe('Canonical Integer-Paise Money Engine', () => {
  it('eliminates IEEE-754 float drift in rupee additions and sums', () => {
    expect(addRupees(0.1, 0.2)).toBe(0.3);
    expect(subtractRupees(100.3, 0.2)).toBe(100.1);
    expect(sumRupees([19.99, 20.01, 0.3, 0.7])).toBe(41);
    expect(toPaise(1445)).toBe(144500);
    expect(toSignedPaise(-45.5)).toBe(-4550);
  });

  it('formats paise cleanly without stray spaces', () => {
    expect(formatPaise(144500)).toBe('₹1,445');
    expect(formatPaise(-10067)).toBe('-₹100.67');
  });

  it('guarantees consistent velocity metrics across summary and velocity views', () => {
    const refDate = new Date(2026, 10, 29); // Nov 29 (2 days remaining: Nov 29 & 30)
    const velocity = calculateVelocityMetrics(1445, 8000, refDate);
    const summary = calculateFinancialSummary(
      [
        { amount: 1000, date: refDate },
        { amount: 445, date: refDate },
      ],
      8000,
      refDate
    );

    expect(velocity.safeDailySpend).toBe(summary.safeDailySpend);
    expect(velocity.projectedMonthlyTotal).toBe(summary.projectedMonthlyTotal);
    expect(velocity.remainingBudget).toBe(6555);
    expect(velocity.safeDailySpend).toBe(3277);
    expect(velocity.dailyAverage).toBe(50);
    expect(velocity.projectedMonthlyTotal).toBe(1495);
  });
});
