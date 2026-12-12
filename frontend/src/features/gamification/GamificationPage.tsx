import { useQuery } from '@tanstack/react-query';
import { Award, Flame, ShieldCheck, Trophy } from 'lucide-react';
import { analyticsApi } from '@/api/endpoints';
import { formatCurrency } from '@/lib/utils';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';

export function GamificationPage() {
  const { data } = useQuery({
    queryKey: ['gamification'],
    queryFn: analyticsApi.gamification,
  });

  if (!data) return null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <Trophy className="h-6 w-6 text-primary" /> Streaks, Badges & Challenges
        </h1>
        <p className="text-sm text-muted-foreground">
          Build mindful spending habits with no-spend streaks and monthly savings challenges.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs uppercase tracking-wider text-muted-foreground">Current No-Spend Streak</p>
              <p className="mt-2 text-3xl font-extrabold">{data.currentStreakDays} days</p>
            </div>
            <Flame className="h-9 w-9 text-orange-500" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs uppercase tracking-wider text-muted-foreground">No-Spend Days This Month</p>
              <p className="mt-2 text-3xl font-extrabold">{data.noSpendDaysThisMonth}</p>
            </div>
            <ShieldCheck className="h-9 w-9 text-emerald-500" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs uppercase tracking-wider text-muted-foreground">Badges Unlocked</p>
              <p className="mt-2 text-3xl font-extrabold">
                {data.badges.filter((b) => b.unlocked).length} / {data.badges.length}
              </p>
            </div>
            <Award className="h-9 w-9 text-primary" />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Monthly 20% Saving Challenge</CardTitle>
          <CardDescription>
            Saved {formatCurrency(data.savedThisMonth, 'INR')} of {formatCurrency(data.monthlyChallengeTarget, 'INR')} target
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          <div className="h-3 w-full rounded-full bg-muted overflow-hidden">
            <div
              className="h-full bg-primary transition-all duration-500"
              style={{ width: `${data.challengeProgressPercent}%` }}
            />
          </div>
          <p className="text-xs text-muted-foreground text-right">{data.challengeProgressPercent.toFixed(1)}% complete</p>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {data.badges.map((b) => (
          <Card key={b.id} className={b.unlocked ? 'border-primary/40 bg-primary/5' : 'opacity-60'}>
            <CardContent className="p-5 flex items-center justify-between gap-4">
              <div>
                <p className="font-bold text-sm">{b.name}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{b.description}</p>
              </div>
              <Badge variant={b.unlocked ? 'success' : 'default'}>
                {b.unlocked ? 'Unlocked' : 'Locked'}
              </Badge>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
