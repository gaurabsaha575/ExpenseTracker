import { ShieldCheck } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import type { FinancialHealthData } from '@/types';

export function HealthScoreCard({ data }: { data: FinancialHealthData }) {
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (data.score / 100) * circumference;
  const strokeColor =
    data.score >= 80 ? '#10B981' : data.score >= 60 ? '#6366F1' : data.score >= 40 ? '#F59E0B' : '#EF4444';

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-primary" /> Financial Health Score
        </CardTitle>
        <CardDescription>0–100 score across savings, budget adherence & consistency</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center gap-5">
          <div className="relative h-28 w-28 shrink-0 flex items-center justify-center">
            <svg className="h-28 w-28 -rotate-90" viewBox="0 0 100 100">
              <circle cx="50" cy="50" r={radius} stroke="currentColor" strokeWidth="8" fill="none" className="text-muted/40" />
              <circle
                cx="50"
                cy="50"
                r={radius}
                stroke={strokeColor}
                strokeWidth="8"
                strokeLinecap="round"
                fill="none"
                strokeDasharray={circumference}
                strokeDashoffset={offset}
                className="transition-all duration-700"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-2xl font-extrabold">{data.score}</span>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                {data.grade}
              </span>
            </div>
          </div>

          <div className="flex-1 grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-lg border p-2">
              <p className="text-muted-foreground">Savings</p>
              <p className="font-bold">{data.savingsScore} / 30</p>
            </div>
            <div className="rounded-lg border p-2">
              <p className="text-muted-foreground">Budgets</p>
              <p className="font-bold">{data.budgetAdherenceScore} / 30</p>
            </div>
            <div className="rounded-lg border p-2">
              <p className="text-muted-foreground">Consistency</p>
              <p className="font-bold">{data.consistencyScore} / 20</p>
            </div>
            <div className="rounded-lg border p-2">
              <p className="text-muted-foreground">Buffer</p>
              <p className="font-bold">{data.emergencyBufferScore} / 20</p>
            </div>
          </div>
        </div>

        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Personalized Tips</p>
          {data.tips.slice(0, 3).map((tip, i) => (
            <p key={i} className="text-xs rounded-lg bg-muted/40 px-3 py-2">
              • {tip}
            </p>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
