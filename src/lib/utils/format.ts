import { CURRENCY_SYMBOL, LOCALE } from '@/config/constants';

/**
 * Format a number as an Indian Rupee currency string.
 * Examples: 15000 → "₹15,000", 1500.50 → "₹1,500.50", -500 → "-₹500"
 */
export const formatCurrency = (amount: number, showDecimals: boolean = false): string => {
  if (!Number.isFinite(amount)) return `${CURRENCY_SYMBOL}0`;
  const isNegative = amount < 0;
  const absAmount = Math.abs(amount);
  const formatted = new Intl.NumberFormat(LOCALE, {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : absAmount % 1 === 0 ? 0 : 2,
  }).format(absAmount);
  return `${isNegative ? '-' : ''}${CURRENCY_SYMBOL}${formatted}`;
};

/**
 * Format a number as a compact Indian Rupee string for tight spaces.
 * Examples: 15000 → "₹15.0K", 150000 → "₹1.5L", 15000000 → "₹1.5Cr"
 */
export const formatCurrencyCompact = (amount: number): string => {
  if (!Number.isFinite(amount)) return `${CURRENCY_SYMBOL}0`;
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(amount);
  if (abs >= 1_00_00_000) {
    return `${sign}${CURRENCY_SYMBOL}${(abs / 1_00_00_000).toFixed(1)}Cr`;
  }
  if (abs >= 1_00_000) {
    return `${sign}${CURRENCY_SYMBOL}${(abs / 1_00_000).toFixed(1)}L`;
  }
  if (abs >= 1000) {
    return `${sign}${CURRENCY_SYMBOL}${(abs / 1000).toFixed(1)}K`;
  }
  return formatCurrency(amount);
};

/**
 * Format a percentage value.
 * Examples: 0.75 → "75%", 1.2 → "120%"
 */
export const formatPercent = (value: number, decimals = 0): string => {
 return `${(value * 100).toFixed(decimals)}%`;
};

/**
 * Format a number with Indian locale grouping.
 * Examples: 15000 → "15,000"
 */
export const formatNumber = (value: number): string => {
 return new Intl.NumberFormat(LOCALE).format(value);
};
