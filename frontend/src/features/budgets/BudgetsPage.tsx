import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { AlertTriangle, CheckCircle2, PiggyBank, Plus, Trash2 } from 'lucide-react';
import { motion } from 'framer-motion';
import { budgetApi, categoryApi } from '@/api/endpoints';
import { getApiErrorMessage } from '@/api/client';
import { useAuth } from '@/context/AuthContext';
import { formatCurrency } from '@/lib/utils';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Skeleton } from '@/components/ui/Skeleton';
import { CategoryIcon } from '@/components/common/CategoryIcon';
import { EmptyState } from '@/components/common/EmptyState';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export function BudgetsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('');
  const [amountLimit, setAmountLimit] = useState<string>('5000');

  const { data: budgets = [], isLoading } = useQuery({
    queryKey: ['budgets', month, year],
    queryFn: () => budgetApi.list(month, year),
  });

  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: categoryApi.getAll,
  });

  const saveMutation = useMutation({
    mutationFn: () =>
      budgetApi.upsert({
        categoryId: selectedCategoryId ? Number(selectedCategoryId) : null,
        budgetMonth: month,
        budgetYear: year,
        amountLimit: Number(amountLimit),
      }),
    onSuccess: () => {
      toast.success('Budget saved');
      void queryClient.invalidateQueries({ queryKey: ['budgets'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      setModalOpen(false);
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => budgetApi.remove(id),
    onSuccess: () => {
      toast.success('Budget removed');
      void queryClient.invalidateQueries({ queryKey: ['budgets'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  const currency = user?.currency || 'INR';

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Monthly Budgets</h1>
          <p className="text-sm text-muted-foreground">
            Set overall and per-category spending limits with automatic 80% and 100% alerts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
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
            <Plus className="h-4 w-4" /> Set Budget
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[...Array(4)].map((_, i) => (
            <Skeleton key={i} className="h-44" />
          ))}
        </div>
      ) : budgets.length === 0 ? (
        <EmptyState
          icon={PiggyBank}
          title="No budgets for this month"
          description="Create an overall monthly cap or category-specific budgets to stay on track."
          actionLabel="Set Your First Budget"
          onAction={() => setModalOpen(true)}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {budgets.map((b) => {
            const pct = Math.min(b.percentageUsed, 100);
            const barClass =
              b.alertLevel === 'EXCEEDED_100'
                ? 'bg-destructive'
                : b.alertLevel === 'WARNING_80'
                ? 'bg-warning'
                : 'bg-success';

            return (
              <Card key={b.id} className={b.overall ? 'border-primary/40 bg-primary/[0.03]' : ''}>
                <CardHeader className="flex flex-row items-start justify-between pb-2">
                  <div className="flex items-center gap-2.5">
                    <div
                      className="flex h-9 w-9 items-center justify-center rounded-xl text-white"
                      style={{ backgroundColor: b.category?.color || '#6366F1' }}
                    >
                      {b.category ? (
                        <CategoryIcon name={b.category.icon} className="h-4 w-4" />
                      ) : (
                        <PiggyBank className="h-4 w-4" />
                      )}
                    </div>
                    <div>
                      <CardTitle className="text-sm">
                        {b.overall ? 'Overall Monthly Budget' : b.category?.name}
                      </CardTitle>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {MONTHS[b.budgetMonth - 1]} {b.budgetYear}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteMutation.mutate(b.id)}
                    aria-label="Delete budget"
                    className="rounded-lg p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </CardHeader>

                <CardContent className="space-y-3">
                  <div className="flex items-baseline justify-between">
                    <span className="text-xl font-bold tabular-nums">
                      {formatCurrency(b.spentAmount, currency)}
                    </span>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      of {formatCurrency(b.amountLimit, currency)}
                    </span>
                  </div>

                  <div className="h-2.5 w-full rounded-full bg-muted overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${barClass}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-xs">
                    <span className="tabular-nums text-muted-foreground">
                      {b.remainingAmount >= 0
                        ? `${formatCurrency(b.remainingAmount, currency)} left`
                        : `${formatCurrency(Math.abs(b.remainingAmount), currency)} over`}
                    </span>

                    {b.alertLevel === 'EXCEEDED_100' ? (
                      <Badge variant="destructive">
                        <AlertTriangle className="h-3 w-3" /> {b.percentageUsed.toFixed(0)}% Exceeded
                      </Badge>
                    ) : b.alertLevel === 'WARNING_80' ? (
                      <Badge variant="warning">
                        <AlertTriangle className="h-3 w-3" /> {b.percentageUsed.toFixed(0)}% Alert
                      </Badge>
                    ) : (
                      <Badge variant="success">
                        <CheckCircle2 className="h-3 w-3" /> {b.percentageUsed.toFixed(0)}% On Track
                      </Badge>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Set Monthly Budget"
        description={`Configure limit for ${MONTHS[month - 1]} ${year}.`}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="space-y-1.5">
            <label className="block text-sm font-medium">Budget Scope</label>
            <select
              value={selectedCategoryId}
              onChange={(e) => setSelectedCategoryId(e.target.value)}
              className="flex h-10 w-full rounded-lg border border-input bg-background px-3 text-sm"
            >
              <option value="">Overall Monthly Budget</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <Input
            label="Monthly Limit"
            type="number"
            min="1"
            step="0.01"
            required
            value={amountLimit}
            onChange={(e) => setAmountLimit(e.target.value)}
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={saveMutation.isPending}>
              Save Budget
            </Button>
          </div>
        </form>
      </Modal>
    </motion.div>
  );
}
