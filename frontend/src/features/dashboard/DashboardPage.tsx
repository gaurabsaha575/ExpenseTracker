import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  PiggyBank,
  Plus,
  Receipt,
  Sparkles,
  TrendingDown,
  Wallet,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { motion } from 'framer-motion';
import { analyticsApi, budgetApi } from '@/api/endpoints';
import { useAuth } from '@/context/AuthContext';
import { IdPill } from '@/components/common/IdPill';
import { InstallBanner } from '@/components/common/InstallApp';
import { cn, formatCurrency, formatDate } from '@/lib/utils';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Skeleton } from '@/components/ui/Skeleton';
import { CategoryIcon } from '@/components/common/CategoryIcon';
import { EmptyState } from '@/components/common/EmptyState';
import { ExpenseModal } from '@/features/expenses/ExpenseModal';
import { SmartEntryBar } from '@/features/expenses/SmartEntryBar';
import { HealthScoreCard } from '@/features/dashboard/HealthScoreCard';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export function DashboardPage() {
  const { user } = useAuth();
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [modalOpen, setModalOpen] = useState(false);

  const currency = user?.currency || 'INR';

  const { data: dashboard, isLoading } = useQuery({
    queryKey: ['dashboard', month, year],
    queryFn: () => analyticsApi.dashboard(month, year),
  });

  const { data: budgets = [] } = useQuery({
    queryKey: ['budgets', month, year],
    queryFn: () => budgetApi.list(month, year),
  });

  const { data: safeToSpend } = useQuery({
    queryKey: ['safe-to-spend'],
    queryFn: () => analyticsApi.safeToSpend(),
  });

  const { data: runway } = useQuery({
    queryKey: ['runway'],
    queryFn: () => analyticsApi.runway(),
  });

  const { data: healthScore } = useQuery({
    queryKey: ['health-score'],
    queryFn: () => analyticsApi.healthScore(),
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <Skeleton className="h-9 w-56" />
          <Skeleton className="h-10 w-36" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => (
            <Skeleton key={i} className="h-32" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Skeleton className="h-80 lg:col-span-2" />
          <Skeleton className="h-80" />
        </div>
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="space-y-6"
    >
      {/* Header */}
      <InstallBanner />

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Welcome back, {user?.fullName.split(' ')[0]}
          </h1>
          <p className="text-sm text-muted-foreground">
            Financial overview for {MONTHS[month - 1]} {year}
          </p>
          <IdPill />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Select month"
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            className="h-10 rounded-lg border border-input bg-card px-3 text-sm font-medium"
          >
            {MONTHS.map((m, idx) => (
              <option key={m} value={idx + 1}>
                {m}
              </option>
            ))}
          </select>
          <select
            aria-label="Select year"
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="h-10 rounded-lg border border-input bg-card px-3 text-sm font-medium"
          >
            {[2025, 2026, 2027].map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
          <Button onClick={() => setModalOpen(true)}>
            <Plus className="h-4 w-4" /> Add Expense
          </Button>
        </div>
      </div>

      {/* Smart Entry Command Bar */}
      <SmartEntryBar currency={currency} />

      {/* Safe-to-Spend Hero Card */}
      {safeToSpend && (
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-600 via-violet-600 to-indigo-800 p-6 text-white shadow-elevated sm:p-8">
          <div className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-white/10 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 left-1/3 h-56 w-56 rounded-full bg-fuchsia-400/20 blur-3xl" />
          <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-md">
              <div className="flex items-center gap-2 text-sm font-medium text-indigo-100">
                Safe to spend today
                <span
                  className={cn(
                    'rounded-full px-2.5 py-0.5 text-xs font-semibold',
                    safeToSpend.status === 'RED'
                      ? 'bg-rose-400/25 text-rose-100'
                      : safeToSpend.status === 'AMBER'
                        ? 'bg-amber-300/25 text-amber-100'
                        : 'bg-emerald-400/20 text-emerald-100'
                  )}
                >
                  {safeToSpend.status === 'RED' ? 'Over limit' : safeToSpend.status === 'AMBER' ? 'Watch spending' : 'On track'}
                </span>
              </div>
              <p className="mt-2 text-5xl font-extrabold tracking-tight tabular-nums sm:text-6xl">
                {formatCurrency(safeToSpend.dailyLimit, currency)}
                <span className="ml-2 text-base font-medium text-indigo-200">per day</span>
              </p>
              <p className="mt-3 text-sm text-indigo-100">
                You have spent {formatCurrency(safeToSpend.spentToday, currency)} today and have{' '}
                {formatCurrency(safeToSpend.remainingToday, currency)} left.
              </p>
              <div
                className="mt-4 h-2 w-full overflow-hidden rounded-full bg-white/20"
                role="progressbar"
                aria-label="Share of today's limit spent"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(safeToSpend.dailyLimit > 0 ? Math.min(100, (safeToSpend.spentToday / safeToSpend.dailyLimit) * 100) : 0)}
              >
                <div
                  className="h-full rounded-full bg-white transition-all"
                  style={{ width: `${safeToSpend.dailyLimit > 0 ? Math.min(100, (safeToSpend.spentToday / safeToSpend.dailyLimit) * 100) : 0}%` }}
                />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              {[
                { label: 'Balance', value: formatCurrency(safeToSpend.remainingBalance, currency) },
                { label: 'Upcoming bills', value: formatCurrency(safeToSpend.upcomingRecurringBills, currency) },
                { label: 'Days left', value: `${safeToSpend.daysUntilNextAllowance}d` },
              ].map((tile) => (
                <div key={tile.label} className="rounded-2xl bg-white/12 px-4 py-3 backdrop-blur-sm ring-1 ring-white/15">
                  <p className="text-xs text-indigo-100">{tile.label}</p>
                  <p className="mt-0.5 text-base font-bold tabular-nums">{tile.value}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Runway Forecast Alert Banner */}
      {runway && runway.alertTriggered && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-5 w-5 text-destructive shrink-0" />
            <span>
              <strong>Runway Warning:</strong> At your current burn rate ({formatCurrency(runway.avgDailySpend, currency)}/day), your balance is predicted to hit zero on{' '}
              <strong>{runway.predictedZeroDate}</strong> ({runway.daysOfRunway} days left vs {runway.daysLeftInMonth} days in month).
            </span>
          </div>
          <Link to="/simulator" className="text-xs font-semibold text-primary hover:underline shrink-0">
            Simulate Cuts →
          </Link>
        </div>
      )}

      {/* Budget Alert Banner */}
      {dashboard && dashboard.budgetAlerts.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-warning/40 bg-warning/10 px-4 py-3 text-sm">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-5 w-5 text-warning shrink-0" />
            <span>
              <strong>{dashboard.budgetAlerts.length} budget alert(s):</strong>{' '}
              {dashboard.budgetAlerts
                .map((b) =>
                  `${b.overall ? 'Overall Budget' : b.category?.name} (${b.percentageUsed.toFixed(0)}%)`
                )
                .join(', ')}
            </span>
          </div>
          <Link to="/budgets" className="text-xs font-semibold text-primary hover:underline shrink-0">
            Review Budgets →
          </Link>
        </div>
      )}

      {/* Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-muted-foreground">
                Total Spent
              </span>
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-destructive/10 text-destructive">
                <TrendingDown className="h-4 w-4" />
              </div>
            </div>
            <p className="mt-3 text-2xl font-bold tabular-nums">
              {formatCurrency(dashboard?.totalSpent || 0, currency)}
            </p>
            <div className="mt-2 flex items-center gap-1.5 text-xs">
              {(dashboard?.spentChangePercent || 0) <= 0 ? (
                <Badge variant="success">
                  <ArrowDownRight className="h-3 w-3" />
                  {Math.abs(dashboard?.spentChangePercent || 0).toFixed(1)}% vs last mo
                </Badge>
              ) : (
                <Badge variant="destructive">
                  <ArrowUpRight className="h-3 w-3" />
                  +{dashboard?.spentChangePercent.toFixed(1)}% vs last mo
                </Badge>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-muted-foreground">
                Remaining Balance
              </span>
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Wallet className="h-4 w-4" />
              </div>
            </div>
            <p className="mt-3 text-2xl font-bold tabular-nums">
              {formatCurrency(dashboard?.remainingBalance || 0, currency)}
            </p>
            <p className="mt-2 text-xs text-muted-foreground">
              From {formatCurrency(dashboard?.totalIncome || 0, currency)} monthly income
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-muted-foreground">
                Monthly Savings
              </span>
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-success/10 text-success">
                <PiggyBank className="h-4 w-4" />
              </div>
            </div>
            <p className="mt-3 text-2xl font-bold tabular-nums">
              {formatCurrency(dashboard?.savings || 0, currency)}
            </p>
            <p className="mt-2 text-xs text-muted-foreground">
              <span className="font-semibold text-success">
                {(dashboard?.savingsRate || 0).toFixed(1)}%
              </span>{' '}
              savings rate this month
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-muted-foreground">
                Top Category
              </span>
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-warning/10 text-warning">
                <Sparkles className="h-4 w-4" />
              </div>
            </div>
            {dashboard?.topCategory ? (
              <>
                <p className="mt-3 text-xl font-bold truncate">{dashboard.topCategory.categoryName}</p>
                <p className="mt-2 text-xs text-muted-foreground tabular-nums">
                  {formatCurrency(dashboard.topCategory.amount, currency)} (
                  {dashboard.topCategory.percentage.toFixed(1)}% of spend)
                </p>
              </>
            ) : (
              <p className="mt-3 text-sm text-muted-foreground">No expenses yet</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Daily Spending Trend</CardTitle>
            <CardDescription>Daily expenditure flow across {MONTHS[month - 1]}</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={dashboard?.spendingTrend || []}>
                  <defs>
                    <linearGradient id="spendGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#6366F1" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#6366F1" stopOpacity={0} />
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
                    formatter={(value: number) => [formatCurrency(value, currency), 'Spent']}
                  />
                  <Area
                    type="monotone"
                    dataKey="amount"
                    stroke="#6366F1"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#spendGradient)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Spend by Category</CardTitle>
            <CardDescription>Distribution for {MONTHS[month - 1]}</CardDescription>
          </CardHeader>
          <CardContent>
            {dashboard?.categoryBreakdown && dashboard.categoryBreakdown.length > 0 ? (
              <div className="space-y-4">
                <div className="h-48 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={dashboard.categoryBreakdown}
                        dataKey="amount"
                        nameKey="categoryName"
                        innerRadius={52}
                        outerRadius={78}
                        paddingAngle={3}
                      >
                        {dashboard.categoryBreakdown.map((entry) => (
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
                <div className="space-y-2 max-h-36 overflow-y-auto pr-1">
                  {dashboard.categoryBreakdown.map((item) => (
                    <div key={item.categoryId} className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="font-medium truncate">{item.categoryName}</span>
                      </div>
                      <span className="tabular-nums text-muted-foreground">
                        {formatCurrency(item.amount, currency)} ({item.percentage.toFixed(0)}%)
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <p className="py-16 text-center text-sm text-muted-foreground">
                No expenses recorded for this month.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Budgets & Recent Transactions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Budget Progress</CardTitle>
              <CardDescription>Monthly limits & thresholds</CardDescription>
            </div>
            <Link to="/budgets" className="text-xs font-medium text-primary hover:underline">
              View all
            </Link>
          </CardHeader>
          <CardContent className="space-y-4">
            {budgets.length === 0 ? (
              <p className="text-sm text-muted-foreground py-6 text-center">
                No budgets configured for this month.
              </p>
            ) : (
              budgets.slice(0, 5).map((b) => {
                const pct = Math.min(b.percentageUsed, 100);
                const barColor =
                  b.alertLevel === 'EXCEEDED_100'
                    ? 'bg-destructive'
                    : b.alertLevel === 'WARNING_80'
                    ? 'bg-warning'
                    : 'bg-primary';
                return (
                  <div key={b.id} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium">
                        {b.overall ? 'Overall Budget' : b.category?.name}
                      </span>
                      <span className="tabular-nums text-muted-foreground">
                        {formatCurrency(b.spentAmount, currency)} /{' '}
                        {formatCurrency(b.amountLimit, currency)}
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${barColor}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Recent Transactions</CardTitle>
              <CardDescription>Latest 5 expenses this month</CardDescription>
            </div>
            <Link to="/expenses" className="text-xs font-medium text-primary hover:underline">
              See all expenses
            </Link>
          </CardHeader>
          <CardContent>
            {dashboard?.recentTransactions && dashboard.recentTransactions.length > 0 ? (
              <div className="divide-y">
                {dashboard.recentTransactions.map((tx) => (
                  <div key={tx.id} className="flex items-center justify-between py-3 gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white"
                        style={{ backgroundColor: tx.category.color }}
                      >
                        <CategoryIcon name={tx.category.icon} className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">{tx.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {tx.category.name} • {formatDate(tx.expenseDate)} • {tx.paymentMethod}
                        </p>
                      </div>
                    </div>
                    <span className="text-sm font-semibold tabular-nums shrink-0 text-destructive">
                      -{formatCurrency(tx.amount, currency)}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={Receipt}
                title="No transactions yet"
                description="Add your first expense to see your spending breakdown."
                actionLabel="Add Expense"
                onAction={() => setModalOpen(true)}
              />
            )}
          </CardContent>
        </Card>
      </div>

      {/* Runway Forecast & Financial Health Score */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {runway && (
          <Card>
            <CardHeader>
              <CardTitle>Runway Forecast</CardTitle>
              <CardDescription>
                Predicted zero date: <strong>{runway.predictedZeroDate}</strong> ({runway.daysOfRunway} days of runway at{' '}
                {formatCurrency(runway.avgDailySpend, currency)}/day)
              </CardDescription>
            </CardHeader>
            <CardContent className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={runway.forecastPoints}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border/60" />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(val: number) => formatCurrency(val, currency)} />
                  <Area
                    type="monotone"
                    dataKey="projectedBalance"
                    stroke={runway.alertTriggered ? '#EF4444' : '#10B981'}
                    fill={runway.alertTriggered ? '#EF4444' : '#10B981'}
                    fillOpacity={0.15}
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        )}

        {healthScore && <HealthScoreCard data={healthScore} />}
      </div>

      <ExpenseModal open={modalOpen} onClose={() => setModalOpen(false)} />
    </motion.div>
  );
}
