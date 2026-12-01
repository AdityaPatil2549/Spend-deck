'use client';

import React, { useState } from 'react';
import { ShieldCheck, Info, ChevronRight } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/Dialog';
import type { FinancialHealthResult } from '@/lib/algorithms/financialHealth';

interface FinancialHealthGaugeProps {
  healthResult: FinancialHealthResult;
  monthlyIncome: number;
  totalSpent: number;
  budgetAmount: number;
}

export const FinancialHealthGauge: React.FC<FinancialHealthGaugeProps> = ({
  healthResult,
}) => {
  const [showModal, setShowModal] = useState(false);

  const { hasData, score, tier, color, recommendation, metrics } = healthResult;

  return (
    <>
      <div className="w-full rounded-[28px] p-6 sm:p-7 bg-theme-surface/70 border border-theme-border/60 shadow-sm flex flex-col justify-between">
        {/* Top Header */}
        <div className="flex justify-between items-start gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-10 h-10 rounded-2xl flex items-center justify-center flex-shrink-0"
              style={{ backgroundColor: `${color}15`, color: color }}
            >
              <ShieldCheck className="w-5 h-5 stroke-[2.2]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h3 className="font-sans text-base font-bold text-theme-primary tracking-tight">
                  Financial Health Score
                </h3>
                <button
                  type="button"
                  onClick={() => setShowModal(true)}
                  aria-label="How health score is calculated"
                  className="text-theme-secondary hover:text-theme-primary transition-colors cursor-pointer shrink-0"
                >
                  <Info className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-xs text-theme-secondary">
                5-Variable deterministic algorithmic audit
              </p>
            </div>
          </div>

          {/* Tier Badge */}
          <span
            className={`px-3 py-1 rounded-full text-xs font-bold border capitalize whitespace-nowrap shrink-0 ${
              !hasData ? 'bg-theme-accent/15 text-theme-accent border-theme-accent/30' : ''
            }`}
            style={
              hasData
                ? {
                    backgroundColor: `${color}15`,
                    color: color,
                    borderColor: `${color}30`,
                  }
                : undefined
            }
          >
            {hasData ? `${tier} Tier` : 'Awaiting Data'}
          </span>
        </div>

        {/* Big Score Display & Progress Ring */}
        {!hasData ? (
          <div className="my-6 p-5 rounded-2xl bg-theme-base/60 border border-theme-border/40 text-center space-y-2">
            <p className="text-base font-bold text-theme-primary">No Activity Logged Yet</p>
            <p className="text-xs text-theme-secondary leading-relaxed max-w-sm mx-auto">
              {recommendation}
            </p>
          </div>
        ) : (
          <div className="my-5 flex flex-col gap-4">
            <div className="space-y-1">
              <div className="flex items-baseline gap-2">
                <span className="font-sans text-5xl font-extrabold text-theme-primary tracking-tight tabular-nums">
                  {score}
                </span>
                <span className="text-sm font-semibold text-theme-secondary">/ 100</span>
              </div>
              <p className="text-xs text-theme-secondary leading-snug">
                {recommendation || 'Your financial pacing is stable and balanced.'}
              </p>
            </div>

            {/* 5-Variable Metric Score Pill Matrix (sum = score) */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-left">
              <div className="px-3 py-2 rounded-xl bg-theme-base/60 border border-theme-border/30 text-xs min-w-0">
                <span className="text-[10px] text-theme-secondary block uppercase tracking-wider truncate">
                  Savings
                </span>
                <strong className="text-theme-primary font-bold tabular-nums">
                  {metrics?.savings?.score ?? 0}/{metrics?.savings?.maxScore ?? 25}
                </strong>
              </div>
              <div className="px-3 py-2 rounded-xl bg-theme-base/60 border border-theme-border/30 text-xs min-w-0">
                <span className="text-[10px] text-theme-secondary block uppercase tracking-wider truncate">
                  Velocity
                </span>
                <strong className="text-theme-primary font-bold tabular-nums">
                  {metrics?.burnRate?.score ?? 0}/{metrics?.burnRate?.maxScore ?? 25}
                </strong>
              </div>
              <div className="px-3 py-2 rounded-xl bg-theme-base/60 border border-theme-border/30 text-xs min-w-0">
                <span className="text-[10px] text-theme-secondary block uppercase tracking-wider truncate">
                  Stability
                </span>
                <strong className="text-theme-primary font-bold tabular-nums">
                  {metrics?.volatility?.score ?? 0}/{metrics?.volatility?.maxScore ?? 20}
                </strong>
              </div>
              <div className="px-3 py-2 rounded-xl bg-theme-base/60 border border-theme-border/30 text-xs min-w-0">
                <span className="text-[10px] text-theme-secondary block uppercase tracking-wider truncate">
                  Essential
                </span>
                <strong className="text-theme-primary font-bold tabular-nums">
                  {metrics?.allocation?.score ?? 0}/{metrics?.allocation?.maxScore ?? 15}
                </strong>
              </div>
              <div className="px-3 py-2 rounded-xl bg-theme-base/60 border border-theme-border/30 text-xs col-span-2 sm:col-span-2 min-w-0">
                <span className="text-[10px] text-theme-secondary block uppercase tracking-wider truncate">
                  MoM Momentum
                </span>
                <strong className="text-theme-primary font-bold tabular-nums">
                  {metrics?.momentum?.score ?? 0}/{metrics?.momentum?.maxScore ?? 15}
                </strong>
              </div>
            </div>
          </div>
        )}

        {/* Footer Deep-Dive Link */}
        <button
          type="button"
          onClick={() => setShowModal(true)}
          className="w-full py-2.5 px-4 rounded-xl bg-theme-base hover:bg-theme-surface border border-theme-border/40 text-xs font-semibold text-theme-primary flex items-center justify-between transition-all active:scale-[0.99] cursor-pointer"
        >
          <span>Inspect algorithmic score breakdown</span>
          <ChevronRight className="w-4 h-4 text-theme-secondary" />
        </button>
      </div>

      {/* Algorithmic Breakdown Modal */}
      <Dialog open={showModal} onOpenChange={setShowModal}>
        <DialogContent className="max-w-lg p-6 sm:p-7 space-y-4">
          <DialogHeader className="pb-3 border-b border-theme-border/30 text-left">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-5 h-5 text-theme-accent" />
              <DialogTitle className="font-sans text-base font-bold text-theme-primary">
                Financial Health Algorithm (0–100)
              </DialogTitle>
            </div>
            <DialogDescription className="sr-only">
              Weighted breakdown of your savings rate, burn rate, volatility, allocation, and momentum metrics.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 text-xs max-h-[60vh] overflow-y-auto pr-1">
            {metrics && (
              <>
                <div className="p-3.5 rounded-2xl bg-theme-base/60 border border-theme-border/30 space-y-1">
                  <div className="flex justify-between font-bold text-theme-primary">
                    <span>1. {metrics.savings.name}</span>
                    <span className="tabular-nums font-mono">
                      {metrics.savings.score} / {metrics.savings.maxScore}
                    </span>
                  </div>
                  <p className="text-theme-secondary leading-normal">
                    {metrics.savings.explanation}
                  </p>
                </div>

                <div className="p-3.5 rounded-2xl bg-theme-base/60 border border-theme-border/30 space-y-1">
                  <div className="flex justify-between font-bold text-theme-primary">
                    <span>2. {metrics.burnRate.name}</span>
                    <span className="tabular-nums font-mono">
                      {metrics.burnRate.score} / {metrics.burnRate.maxScore}
                    </span>
                  </div>
                  <p className="text-theme-secondary leading-normal">
                    {metrics.burnRate.explanation}
                  </p>
                </div>

                <div className="p-3.5 rounded-2xl bg-theme-base/60 border border-theme-border/30 space-y-1">
                  <div className="flex justify-between font-bold text-theme-primary">
                    <span>3. {metrics.volatility.name}</span>
                    <span className="tabular-nums font-mono">
                      {metrics.volatility.score} / {metrics.volatility.maxScore}
                    </span>
                  </div>
                  <p className="text-theme-secondary leading-normal">
                    {metrics.volatility.explanation}
                  </p>
                </div>

                <div className="p-3.5 rounded-2xl bg-theme-base/60 border border-theme-border/30 space-y-1">
                  <div className="flex justify-between font-bold text-theme-primary">
                    <span>4. {metrics.allocation.name}</span>
                    <span className="tabular-nums font-mono">
                      {metrics.allocation.score} / {metrics.allocation.maxScore}
                    </span>
                  </div>
                  <p className="text-theme-secondary leading-normal">
                    {metrics.allocation.explanation}
                  </p>
                </div>

                <div className="p-3.5 rounded-2xl bg-theme-base/60 border border-theme-border/30 space-y-1">
                  <div className="flex justify-between font-bold text-theme-primary">
                    <span>5. {metrics.momentum.name}</span>
                    <span className="tabular-nums font-mono">
                      {metrics.momentum.score} / {metrics.momentum.maxScore}
                    </span>
                  </div>
                  <p className="text-theme-secondary leading-normal">
                    {metrics.momentum.explanation}
                  </p>
                </div>
              </>
            )}
          </div>

          <div className="pt-2">
            <button
              type="button"
              onClick={() => setShowModal(false)}
              className="w-full py-2.5 px-4 rounded-xl bg-theme-primary text-theme-on-primary font-semibold text-xs hover:opacity-95 transition-opacity cursor-pointer"
            >
              Close Breakdown
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
};
