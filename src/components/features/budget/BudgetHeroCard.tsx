'use client';

import { motion } from 'motion/react';
import { Wallet, TrendingDown } from 'lucide-react';
import { useStore } from '@/store';
import { formatCurrency } from '@/lib/utils/format';
import { BudgetHeroSkeleton } from '@/components/ui/Skeleton';
import { useCountUp } from '@/hooks/useCountUp';
import type { BudgetState } from '@/types/ui';

const HERO_GRADIENTS: Record<BudgetState, string> = {
 safe: 'var(--gradient-hero)',
 warning: 'var(--gradient-hero-warning)',
 critical: 'var(--gradient-hero-danger)',
};

const HERO_LABELS: Record<BudgetState, string> = {
 safe: 'Left to spend',
 warning: 'Running low',
 critical: 'Over budget',
};

/**
 * BudgetHeroCard — the primary dashboard card.
 * Shows remaining budget with dynamic color state and animated count-up.
 */
export const BudgetHeroCard = () => {
 const budget = useStore((s) => s.budget);
 const isLoading = useStore((s) => s.isBudgetLoading);
 const getBudgetState = useStore((s) => s.getBudgetState);
 const getBudgetRemaining = useStore((s) => s.getBudgetRemaining);
 const getBudgetRemainingPercent = useStore((s) => s.getBudgetRemainingPercent);

 const remaining = getBudgetRemaining();
 const spent = budget?.totalSpent || 0;
 
 // Use our new hook for both numbers
 const animatedRemaining = useCountUp(Math.abs(remaining));
 const animatedSpent = useCountUp(spent);

 if (isLoading) return <BudgetHeroSkeleton />;
 if (!budget) return null;

 const budgetState = getBudgetState();
 const remainingPercent = getBudgetRemainingPercent();
 const spentPercent = Math.min(100, (1 - remainingPercent) * 100);

 return (
 <motion.div
 layout
 className="rounded-2xl p-6 text-theme-on-accent overflow-hidden relative mx-4 shadow-sm border border-theme-border/30"
 style={{ 
 background: HERO_GRADIENTS[budgetState],
 }}
 animate={{ opacity: 1, scale: 1, y: 0 }}
 initial={{ opacity: 0, scale: 0.98, y: 6 }}
 transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
 >
 <div className="relative z-10">
 {/* Label */}
 <div className="flex items-center gap-2 mb-1">
 <Wallet className="w-5 h-5 opacity-90" aria-hidden="true" />
 <span className="text-sm font-medium opacity-90 text-theme-on-accent/90">
 {HERO_LABELS[budgetState]}
 </span>
 {budgetState === 'warning' && (
 <TrendingDown className="w-4 h-4 text-amber-200" aria-hidden="true" />
 )}
 </div>

 {/* Amount */}
 <div className="text-4xl sm:text-5xl font-semibold mb-6 tracking-tight tabular-nums">
 <span className="text-2xl sm:text-3xl opacity-80 font-medium mr-1">₹</span>
 {remaining < 0 ? '−' : ''}{animatedRemaining}
 </div>

 {/* Progress bar */}
 <div className="mb-2">
 <div className="flex justify-between text-sm font-medium opacity-90 mb-2">
 <span>₹{animatedSpent} spent</span>
 <span>of {formatCurrency(budget.budgetAmount)}</span>
 </div>
 <div className="h-2 bg-black/20 rounded-full overflow-hidden">
 <motion.div
 className="h-full rounded-full bg-theme-white"
 initial={{ width: 0 }}
 animate={{ width: `${spentPercent}%` }}
 transition={{ duration: 0.6, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
 />
 </div>
 </div>
 </div>
 </motion.div>
 );
};
