'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowRight, ArrowsClockwise, SpinnerGap, ChartLineUp } from '@phosphor-icons/react/dist/ssr';
import { Button } from '@/components/ui/Button';
import { useStore } from '@/store';
import { Card } from '@/components/ui/Card';
import { auth } from '@/lib/firebase';
import { logger } from '@/lib/telemetry/logger';

export const AIPredictionCard = () => {
 const [insight, setInsight] = useState<string | null>(null);
 const [isLoading, setIsLoading] = useState(false);
 
 const expenses = useStore((s) => s.expenses);
 const budget = useStore((s) => s.budget);
 const user = useStore((s) => s.user);
 const householdId = useStore((s) => s.householdId);
 const addToast = useStore((s) => s.addToast);

 const isGuestDemo = householdId === 'guest_demo_household' || user?.uid === 'guest_demo_user';

 const generateInsight = async () => {
 if (isGuestDemo) {
 addToast({ type: 'info', message: 'Sign in with Google or email to generate live AI insights.' });
 return;
 }
 if (!expenses.length || !budget) {
 addToast({ type: 'error', message: 'Not enough data for AI insights yet.' });
 return;
 }

 setIsLoading(true);
 setInsight(null);

 try {
 const idToken = await auth.currentUser?.getIdToken();
 if (!idToken) {
 throw new Error('Please sign in again to request AI insights.');
 }

 const payloadExpenses = expenses
 .filter((e) => !e.isDeleted)
 .slice(0, 500)
 .map((e) => ({
 amount: e.amount,
 categoryId: e.categoryId,
 type: e.type || 'expense',
 }));

 const response = await fetch('/api/ai/predict', {
 method: 'POST',
 headers: {
 'Content-Type': 'application/json',
 Authorization: `Bearer ${idToken}`,
 },
 body: JSON.stringify({
 expenses: payloadExpenses,
 budget: { budgetAmount: budget.budgetAmount || 0 },
 }),
 });

 const data = await response.json();

 if (!response.ok) {
 throw new Error(data.error || 'Failed to generate insight');
 }

 setInsight(data.insight);
 } catch (error: unknown) {
 logger.error('AI Insight Error', error);
 const msg = error instanceof Error ? error.message : 'Something went wrong.';
 addToast({ type: 'error', message: msg });
 } finally {
 setIsLoading(false);
 }
 };

 return (
 <Card padding="md" className="mb-4">
 <div className="flex items-center gap-3 mb-4">
 <div className="w-10 h-10 rounded-xl bg-theme-accent flex items-center justify-center shrink-0">
 <ChartLineUp weight="duotone" className="w-5 h-5 text-theme-on-accent" />
 </div>
 <div>
 <h3 className="font-semibold text-theme-primary">Spending Summary</h3>
 <p className="text-xs text-theme-secondary">Generated from your monthly ledger</p>
 </div>
 </div>

 <div>
 <AnimatePresence mode="wait">
 {!insight && !isLoading && (
 <motion.div
 key="button"
 initial={{ opacity: 0, y: 10 }}
 animate={{ opacity: 1, y: 0 }}
 exit={{ opacity: 0, y: -10 }}
 className="flex justify-center py-2"
 >
 {expenses.length === 0 ? (
 <div className="text-center py-3 text-xs sm:text-sm text-theme-secondary bg-theme-base rounded-xl px-4 w-full border border-theme-border/60">
 <p>Log a few expenses to generate a monthly spending summary.</p>
 </div>
 ) : (
 <Button 
 onClick={generateInsight} 
 variant="primary" 
 className="w-full flex items-center gap-2"
 >
 <span>Analyze Spending</span>
 <ArrowRight className="w-4 h-4" />
 </Button>
 )}
 </motion.div>
 )}

 {isLoading && (
 <motion.div
 key="loading"
 initial={{ opacity: 0, scale: 0.95 }}
 animate={{ opacity: 1, scale: 1 }}
 exit={{ opacity: 0, scale: 0.95 }}
 className="flex flex-col items-center justify-center py-6 text-theme-secondary"
 >
 <SpinnerGap className="w-7 h-7 animate-spin mb-3 text-theme-accent" />
 <p className="text-sm font-medium">Reviewing your transactions...</p>
 </motion.div>
 )}

 {insight && !isLoading && (
 <motion.div
 key="result"
 initial={{ opacity: 0, y: 10 }}
 animate={{ opacity: 1, y: 0 }}
 className="bg-theme-base rounded-xl p-4 text-sm text-theme-primary leading-relaxed border border-theme-border/60"
 >
 <p>{insight}</p>
 
 <div className="mt-4 flex justify-end">
 <Button 
 onClick={generateInsight} 
 variant="outline" 
 size="sm"
 className="text-xs py-1 h-auto"
 >
 <ArrowsClockwise className="w-3 h-3 mr-1.5" />
 Refresh
 </Button>
 </div>
 </motion.div>
 )}
 </AnimatePresence>
 </div>
 </Card>
 );
};
