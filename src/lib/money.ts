/**
 * Canonical integer-paise money engine for SpendWise.
 * All arithmetic across ledgers, budgets, accounts, and velocity metrics flows through
 * integer minor units (1 INR = 100 paise) to prevent IEEE-754 floating-point drift.
 */

export function toPaise(rupees: number): number {
  if (!Number.isFinite(rupees) || rupees <= 0) return 0;
  return Math.round(rupees * 100);
}

export function toSignedPaise(rupees: number): number {
  if (!Number.isFinite(rupees)) return 0;
  return Math.round(rupees * 100);
}

export function fromPaise(paise: number): number {
  if (!Number.isFinite(paise)) return 0;
  return Math.round(paise) / 100;
}

export function addRupees(a: number, b: number): number {
  return fromPaise(toSignedPaise(a) + toSignedPaise(b));
}

export function subtractRupees(a: number, b: number): number {
  return fromPaise(toSignedPaise(a) - toSignedPaise(b));
}

export function sumRupees(values: readonly number[]): number {
  let totalPaise = 0;
  for (const val of values) {
    totalPaise += toSignedPaise(val);
  }
  return fromPaise(totalPaise);
}

export function formatPaise(paise: number, symbol = '₹'): string {
  const safe = Number.isFinite(paise) ? Math.round(paise) : 0;
  const abs = Math.abs(safe);
  const rupees = abs / 100;
  const isWhole = abs % 100 === 0;
  const formatted = rupees.toLocaleString('en-IN', {
    minimumFractionDigits: isWhole ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return `${safe < 0 ? '-' : ''}${symbol}${formatted}`;
}
