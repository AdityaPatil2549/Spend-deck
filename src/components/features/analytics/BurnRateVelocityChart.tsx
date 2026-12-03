'use client';

import React from 'react';
import {
  AreaChart,
  Area,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  BarChart,
  Bar,
  CartesianGrid,
} from 'recharts';
import { formatCurrency } from '@/lib/utils';
import {
  Fire as Flame,
  TrendUp as TrendingUp,
  TrendDown as TrendingDown,
  CalendarDots as Calendar,
} from '@phosphor-icons/react/dist/ssr';

export interface AreaChartPoint {
  date: string;
  spent: number | null;
  projected?: number | null;
}

export interface PastBudgetPoint {
  name: string;
  monthId: string;
  Income: number;
  Expenses: number;
  NetSavings: number;
}

interface BurnRateVelocityChartProps {
  areaData: AreaChartPoint[];
  pastBudgets: PastBudgetPoint[];
  momChange: { percent: number; isIncrease: boolean; hasPrevious: boolean };
  velocityStats: {
    dailyBurn: number;
    safeDailyAllowance: number;
    projectedMonthEnd: number;
    daysRemaining: number;
  };
  dayOfWeekStats: {
    data: Array<{ day: string; spend: number; count: number; isPeak: boolean }>;
    peakDay: string;
    peakAmount: number;
  };
}

export const BurnRateVelocityChart: React.FC<BurnRateVelocityChartProps> = ({
  areaData,
  pastBudgets,
  momChange,
  velocityStats,
  dayOfWeekStats,
}) => {
  return (
    <div className="space-y-3.5 md:space-y-6">
      {/* Chart 1: 30-Day Cumulative Trajectory */}
      <div className="w-full rounded-2xl p-3.5 md:p-6 bg-theme-surface border border-theme-border/60 shadow-sm space-y-3 md:space-y-4">
        <div className="flex justify-between items-start">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-theme-accent/10 text-theme-accent flex items-center justify-center">
              <Flame className="w-4 h-4 stroke-[2]" />
            </div>
            <div>
              <h3 className="font-sans text-base font-semibold text-theme-primary tracking-tight">
                Cumulative Burn Trajectory
              </h3>
              <p className="text-xs text-theme-secondary">
                Daily expenditure progression this month
              </p>
            </div>
          </div>

          <div className="text-right">
            <span className="text-xs text-theme-secondary block">Projected Total</span>
            <strong className="text-xs font-semibold text-theme-primary tabular-nums">
              {formatCurrency(velocityStats.projectedMonthEnd)}
            </strong>
          </div>
        </div>

        {/* Recharts Area Canvas */}
        <div className="h-36 md:h-48 w-full pt-1 md:pt-2">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={areaData}>
              <defs>
                <linearGradient id="areaGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#10b981" stopOpacity={0.3} />
                  <stop offset="100%" stopColor="#10b981" stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <XAxis
                dataKey="date"
                stroke="rgb(var(--theme-secondary))"
                tick={{ fill: 'rgb(var(--theme-secondary))', fontSize: 10 }}
                tickLine={false}
                axisLine={false}
              />
              <YAxis hide />
              <Tooltip
                formatter={(val: unknown, name: unknown) => [
                  formatCurrency(Number(val) || 0),
                  name === 'projected' ? 'Projected Pacing' : 'Cumulative Spent',
                ]}
                contentStyle={{
                  backgroundColor: 'rgb(var(--theme-surface))',
                  borderColor: 'rgb(var(--theme-border))',
                  color: 'rgb(var(--theme-primary))',
                  borderRadius: '12px',
                  fontSize: '12px',
                  fontWeight: 600,
                }}
                labelStyle={{ color: 'rgb(var(--theme-secondary))' }}
                itemStyle={{ color: 'rgb(var(--theme-primary))' }}
              />
              <Area
                type="monotone"
                dataKey="spent"
                stroke="#10b981"
                strokeWidth={2.5}
                fill="url(#areaGradient)"
              />
              <Line
                type="monotone"
                dataKey="projected"
                stroke="rgb(var(--theme-accent))"
                strokeWidth={2}
                strokeDasharray="4 4"
                dot={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Trajectory Sub-Metrics */}
        <div className="grid grid-cols-3 gap-2 md:gap-3 pt-2.5 md:pt-3 border-t border-theme-border/30 text-[11px] md:text-xs">
          <div className="p-2 md:p-2.5 rounded-xl bg-theme-base border border-theme-border/50 min-w-0">
            <span className="text-[11px] md:text-xs text-theme-secondary block truncate">Daily Avg</span>
            <strong className="text-theme-primary font-semibold tabular-nums truncate block">
              {formatCurrency(velocityStats.dailyBurn)}/d
            </strong>
          </div>
          <div className="p-2 md:p-2.5 rounded-xl bg-theme-base border border-theme-border/50 min-w-0">
            <span className="text-[11px] md:text-xs text-theme-secondary block truncate">Safe Limit</span>
            <strong className="text-theme-primary font-semibold tabular-nums truncate block">
              {formatCurrency(velocityStats.safeDailyAllowance)}/d
            </strong>
          </div>
          <div className="p-2 md:p-2.5 rounded-xl bg-theme-base border border-theme-border/50 min-w-0">
            <span className="text-[11px] md:text-xs text-theme-secondary block truncate">Peak Day</span>
            <strong className="text-theme-primary font-semibold truncate block">
              {dayOfWeekStats.peakDay} ({formatCurrency(dayOfWeekStats.peakAmount)})
            </strong>
          </div>
        </div>
      </div>

      {/* Chart 2: 6-Month Multi-Month Historical Bar Chart */}
      <div className="w-full rounded-2xl p-3.5 md:p-6 bg-theme-surface border border-theme-border/60 shadow-sm space-y-3 md:space-y-4">
        <div className="flex justify-between items-start">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-theme-accent/10 text-theme-accent flex items-center justify-center">
              <Calendar className="w-4 h-4 stroke-[2.2]" />
            </div>
            <div>
              <h3 className="font-sans text-base font-bold text-theme-primary tracking-tight">
                6-Month Historical Comparison
              </h3>
              <p className="text-xs text-theme-secondary">
                Income vs. Expenditures over time
              </p>
            </div>
          </div>

          {momChange.hasPrevious && (
            <div
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold border ${
                momChange.isIncrease
                  ? 'bg-rose-500/10 text-rose-500 border-rose-500/20'
                  : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
              }`}
            >
              {momChange.isIncrease ? (
                <TrendingUp className="w-3.5 h-3.5" />
              ) : (
                <TrendingDown className="w-3.5 h-3.5" />
              )}
              <span>
                {momChange.percent}% MoM {momChange.isIncrease ? 'Increase' : 'Saved'}
              </span>
            </div>
          )}
        </div>

        {/* Recharts Bar Canvas */}
        <div className="h-48 w-full pt-2">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={pastBudgets}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgb(var(--theme-border))" opacity={0.3} />
              <XAxis
                dataKey="name"
                stroke="rgb(var(--theme-secondary))"
                tick={{ fill: 'rgb(var(--theme-secondary))', fontSize: 10 }}
                tickLine={false}
                axisLine={false}
              />
              <YAxis hide />
              <Tooltip
                formatter={(val: unknown) => [formatCurrency(Number(val) || 0), 'Amount']}
                contentStyle={{
                  backgroundColor: 'rgb(var(--theme-surface))',
                  borderColor: 'rgb(var(--theme-border))',
                  color: 'rgb(var(--theme-primary))',
                  borderRadius: '12px',
                  fontSize: '12px',
                  fontWeight: 600,
                }}
                labelStyle={{ color: 'rgb(var(--theme-secondary))' }}
                itemStyle={{ color: 'rgb(var(--theme-primary))' }}
              />
              <Bar dataKey="Expenses" fill="#f43f5e" radius={[6, 6, 0, 0]} />
              <Bar dataKey="Income" fill="#10b981" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};
