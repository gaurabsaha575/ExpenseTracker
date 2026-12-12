import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Target, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { goalsApi } from '@/api/endpoints';
import { formatCurrency } from '@/lib/utils';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';

export function GoalsPage() {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [contribAmounts, setContribAmounts] = useState<Record<number, string>>({});

  const { data: goals = [] } = useQuery({
    queryKey: ['goals'],
    queryFn: goalsApi.list,
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !targetAmount || !targetDate) return;
    try {
      await goalsApi.create({
        name: name.trim(),
        targetAmount: parseFloat(targetAmount),
        targetDate,
        color: '#6366F1',
      });
      setName('');
      setTargetAmount('');
      setTargetDate('');
      queryClient.invalidateQueries({ queryKey: ['goals'] });
      toast.success('Savings goal created!');
    } catch {
      toast.error('Failed to create goal');
    }
  };

  const handleContribute = async (goalId: number) => {
    const val = parseFloat(contribAmounts[goalId] || '0');
    if (!val || val <= 0) return;
    try {
      await goalsApi.contribute(goalId, val);
      setContribAmounts((prev) => ({ ...prev, [goalId]: '' }));
      queryClient.invalidateQueries({ queryKey: ['goals'] });
      toast.success('Contribution added!');
    } catch {
      toast.error('Failed to add contribution');
    }
  };

  const handleDelete = async (goalId: number) => {
    try {
      await goalsApi.remove(goalId);
      queryClient.invalidateQueries({ queryKey: ['goals'] });
      toast.success('Goal deleted');
    } catch {
      toast.error('Failed to delete goal');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <Target className="h-6 w-6 text-primary" /> Savings Goals
        </h1>
        <p className="text-sm text-muted-foreground">
          Set target amounts and dates with automatic monthly contribution planning.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Create New Goal</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Goal name (e.g., New Laptop)"
              className="rounded-lg border bg-background px-3 py-2 text-sm"
            />
            <input
              type="number"
              step="0.01"
              value={targetAmount}
              onChange={(e) => setTargetAmount(e.target.value)}
              placeholder="Target amount (₹)"
              className="rounded-lg border bg-background px-3 py-2 text-sm"
            />
            <input
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              className="rounded-lg border bg-background px-3 py-2 text-sm"
            />
            <Button type="submit">
              <Plus className="h-4 w-4" /> Add Goal
            </Button>
          </form>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {goals.map((g) => {
          const r = 36;
          const circ = 2 * Math.PI * r;
          const offset = circ - (g.progressPercent / 100) * circ;
          return (
            <Card key={g.id}>
              <CardHeader className="flex flex-row items-start justify-between">
                <div>
                  <CardTitle>{g.name}</CardTitle>
                  <CardDescription>Target: {g.targetDate} ({g.monthsRemaining} mo left)</CardDescription>
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(g.id)}
                  className="text-muted-foreground hover:text-destructive"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center gap-4">
                  <div className="relative h-24 w-24 shrink-0 flex items-center justify-center">
                    <svg className="h-24 w-24 -rotate-90" viewBox="0 0 88 88">
                      <circle cx="44" cy="44" r={r} stroke="currentColor" strokeWidth="7" fill="none" className="text-muted/40" />
                      <circle
                        cx="44"
                        cy="44"
                        r={r}
                        stroke={g.color || '#6366F1'}
                        strokeWidth="7"
                        strokeLinecap="round"
                        fill="none"
                        strokeDasharray={circ}
                        strokeDashoffset={offset}
                      />
                    </svg>
                    <span className="absolute text-sm font-bold">{g.progressPercent.toFixed(0)}%</span>
                  </div>
                  <div className="text-xs space-y-1">
                    <p>Saved: <strong>{formatCurrency(g.currentAmount, 'INR')}</strong></p>
                    <p>Goal: <strong>{formatCurrency(g.targetAmount, 'INR')}</strong></p>
                    <p className="text-primary font-semibold">
                      Need {formatCurrency(g.requiredMonthlyContribution, 'INR')}/mo
                    </p>
                  </div>
                </div>

                <div className="flex gap-2">
                  <input
                    type="number"
                    placeholder="Add ₹"
                    value={contribAmounts[g.id] || ''}
                    onChange={(e) =>
                      setContribAmounts((prev) => ({ ...prev, [g.id]: e.target.value }))
                    }
                    className="flex-1 rounded-lg border bg-background px-3 py-1.5 text-sm"
                  />
                  <Button size="sm" onClick={() => handleContribute(g.id)}>
                    Contribute
                  </Button>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
