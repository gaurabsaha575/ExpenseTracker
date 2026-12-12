import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Sliders } from 'lucide-react';
import { analyticsApi } from '@/api/endpoints';
import { formatCurrency } from '@/lib/utils';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';

export function SimulatorPage() {
  const now = new Date();
  const { data: dashboard } = useQuery({
    queryKey: ['dashboard', now.getMonth() + 1, now.getFullYear()],
    queryFn: () => analyticsApi.dashboard(now.getMonth() + 1, now.getFullYear()),
  });

  const [cuts, setCuts] = useState<Record<number, number>>({});

  const simulation = useMemo(() => {
    const categories = dashboard?.categoryBreakdown || [];
    const monthlySavedDelta = categories.reduce((sum, cat) => {
      const cutPct = cuts[cat.categoryId] ?? 0;
      return sum + (cat.amount * cutPct) / 100;
    }, 0);
    const currentMonthSavings = dashboard?.savings || 0;
    const projectedMonthEnd = currentMonthSavings + monthlySavedDelta;
    const projectedSemesterEnd = projectedMonthEnd * 4;
    return { monthlySavedDelta, projectedMonthEnd, projectedSemesterEnd };
  }, [dashboard, cuts]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <Sliders className="h-6 w-6 text-primary" /> What-If Savings Simulator
        </h1>
        <p className="text-sm text-muted-foreground">
          Adjust category spending sliders to see projected month-end and semester-end (4-month) savings.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-5">
            <p className="text-xs uppercase tracking-wider text-muted-foreground">Extra Monthly Savings</p>
            <p className="mt-2 text-2xl font-extrabold text-emerald-500">
              +{formatCurrency(simulation.monthlySavedDelta, 'INR')}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-xs uppercase tracking-wider text-muted-foreground">Projected Month-End Savings</p>
            <p className="mt-2 text-2xl font-extrabold text-primary">
              {formatCurrency(simulation.projectedMonthEnd, 'INR')}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-xs uppercase tracking-wider text-muted-foreground">Projected Semester-End (4 mo)</p>
            <p className="mt-2 text-2xl font-extrabold text-indigo-500">
              {formatCurrency(simulation.projectedSemesterEnd, 'INR')}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Category Cut Sliders</CardTitle>
          <CardDescription>Slide to simulate reducing spending by 0% to 50% per category</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {(dashboard?.categoryBreakdown || []).map((cat) => {
            const pct = cuts[cat.categoryId] ?? 0;
            const saved = (cat.amount * pct) / 100;
            return (
              <div key={cat.categoryId} className="space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-semibold">{cat.categoryName}</span>
                  <span className="text-xs text-muted-foreground">
                    Current: {formatCurrency(cat.amount, 'INR')} • Cut: <strong>{pct}%</strong> (Save{' '}
                    {formatCurrency(saved, 'INR')})
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={50}
                  step={5}
                  value={pct}
                  onChange={(e) =>
                    setCuts((prev) => ({ ...prev, [cat.categoryId]: Number(e.target.value) }))
                  }
                  className="w-full accent-primary"
                />
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
