import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { motion } from 'framer-motion';
import { analyticsApi } from '@/api/endpoints';
import { useAuth } from '@/context/AuthContext';
import { formatCurrency } from '@/lib/utils';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/Skeleton';

export function ReportsPage() {
  const { user } = useAuth();
  const [months, setMonths] = useState(6);
  const [trendMode, setTrendMode] = useState<'daily' | 'weekly'>('daily');
  const currency = user?.currency || 'INR';

  const { data: reports, isLoading } = useQuery({
    queryKey: ['reports', months],
    queryFn: () => analyticsApi.reports(months),
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-9 w-56" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Skeleton className="h-80" />
          <Skeleton className="h-80" />
        </div>
        <Skeleton className="h-80" />
      </div>
    );
  }

  const trendData = trendMode === 'daily' ? reports?.dailyTrend || [] : reports?.weeklyTrend || [];

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Analytics & Reports</h1>
          <p className="text-sm text-muted-foreground">
            Compare income vs expenses, spot trends, and review payment habits.
          </p>
        </div>

        <select
          aria-label="Select report range"
          value={months}
          onChange={(e) => setMonths(Number(e.target.value))}
          className="h-10 rounded-lg border border-input bg-card px-3 text-sm font-medium"
        >
          <option value={3}>Last 3 Months</option>
          <option value={6}>Last 6 Months</option>
          <option value={12}>Last 12 Months</option>
        </select>
      </div>

      {/* Income vs Expense Monthly Comparison */}
      <Card>
        <CardHeader>
          <CardTitle>Month-over-Month Income vs Expense</CardTitle>
          <CardDescription>Compare monthly cash inflow, spending, and net savings</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={reports?.monthlyComparison || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis dataKey="monthLabel" tick={{ fontSize: 12 }} stroke="hsl(var(--muted-foreground))" />
                <YAxis tick={{ fontSize: 12 }} stroke="hsl(var(--muted-foreground))" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'hsl(var(--card))',
                    borderColor: 'hsl(var(--border))',
                    borderRadius: '0.75rem',
                  }}
                  formatter={(value: number) => formatCurrency(value, currency)}
                />
                <Legend />
                <Bar dataKey="income" name="Income" fill="#10B981" radius={[6, 6, 0, 0]} />
                <Bar dataKey="expense" name="Expense" fill="#6366F1" radius={[6, 6, 0, 0]} />
                <Bar dataKey="savings" name="Savings" fill="#06B6D4" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Daily / Weekly Trend */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>{trendMode === 'daily' ? 'Daily Cashflow (30d)' : 'Weekly Cashflow (8w)'}</CardTitle>
              <CardDescription>Short-term spending velocity</CardDescription>
            </div>
            <div className="inline-flex rounded-lg border bg-muted p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setTrendMode('daily')}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                  trendMode === 'daily' ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground'
                }`}
              >
                Daily
              </button>
              <button
                type="button"
                onClick={() => setTrendMode('weekly')}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                  trendMode === 'weekly' ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground'
                }`}
              >
                Weekly
              </button>
            </div>
          </CardHeader>
          <CardContent>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trendData}>
                  <defs>
                    <linearGradient id="reportExp" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#EF4444" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#EF4444" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" />
                  <YAxis tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'hsl(var(--card))',
                      borderColor: 'hsl(var(--border))',
                      borderRadius: '0.75rem',
                    }}
                    formatter={(value: number) => formatCurrency(value, currency)}
                  />
                  <Area
                    type="monotone"
                    dataKey="expense"
                    name="Expense"
                    stroke="#EF4444"
                    strokeWidth={2}
                    fill="url(#reportExp)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Category & Payment Method Breakdown */}
        <Card>
          <CardHeader>
            <CardTitle>Category & Payment Breakdown</CardTitle>
            <CardDescription>Distribution over the last {months} months</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={reports?.categoryBreakdown || []}
                    dataKey="amount"
                    nameKey="categoryName"
                    innerRadius={50}
                    outerRadius={80}
                    paddingAngle={3}
                  >
                    {(reports?.categoryBreakdown || []).map((entry) => (
                      <Cell key={entry.categoryId} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'hsl(var(--card))',
                      borderColor: 'hsl(var(--border))',
                      borderRadius: '0.75rem',
                    }}
                    formatter={(value: number) => formatCurrency(value, currency)}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="space-y-2 border-t pt-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                By Payment Method
              </p>
              {(reports?.paymentMethodBreakdown || []).map((pm) => (
                <div key={pm.paymentMethod} className="flex items-center justify-between text-sm">
                  <span className="font-medium">
                    {pm.paymentMethod} <span className="text-xs text-muted-foreground">({pm.count} txns)</span>
                  </span>
                  <span className="tabular-nums font-semibold">
                    {formatCurrency(pm.amount, currency)} ({pm.percentage.toFixed(1)}%)
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </motion.div>
  );
}
