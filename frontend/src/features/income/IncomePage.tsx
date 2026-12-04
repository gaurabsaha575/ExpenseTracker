import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Pencil, Plus, Repeat, Trash2, Wallet } from 'lucide-react';
import { motion } from 'framer-motion';
import { incomeApi } from '@/api/endpoints';
import { getApiErrorMessage } from '@/api/client';
import { useAuth } from '@/context/AuthContext';
import { formatCurrency, formatDate } from '@/lib/utils';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/common/EmptyState';
import type { Income } from '@/types';

const incomeSchema = z.object({
  source: z.string().min(1, 'Source is required').max(120),
  amount: z.coerce.number().positive('Amount must be greater than 0'),
  incomeDate: z.string().min(1, 'Date is required'),
  recurring: z.boolean().default(false),
  notes: z.string().max(500).optional(),
});

type IncomeForm = z.infer<typeof incomeSchema>;

export function IncomePage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Income | null>(null);

  const { data: pageData, isLoading } = useQuery({
    queryKey: ['incomes'],
    queryFn: () => incomeApi.list(0, 50),
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<IncomeForm>({
    resolver: zodResolver(incomeSchema),
    defaultValues: {
      source: '',
      amount: 0,
      incomeDate: new Date().toISOString().slice(0, 10),
      recurring: false,
      notes: '',
    },
  });

  const openModal = (item?: Income) => {
    if (item) {
      setEditing(item);
      reset({
        source: item.source,
        amount: item.amount,
        incomeDate: item.incomeDate,
        recurring: item.recurring,
        notes: item.notes || '',
      });
    } else {
      setEditing(null);
      reset({
        source: '',
        amount: undefined as unknown as number,
        incomeDate: new Date().toISOString().slice(0, 10),
        recurring: false,
        notes: '',
      });
    }
    setModalOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: (values: IncomeForm) =>
      editing ? incomeApi.update(editing.id, values) : incomeApi.create(values),
    onSuccess: () => {
      toast.success(editing ? 'Income updated' : 'Income recorded');
      void queryClient.invalidateQueries({ queryKey: ['incomes'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['reports'] });
      setModalOpen(false);
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => incomeApi.remove(id),
    onSuccess: () => {
      toast.success('Income entry deleted');
      void queryClient.invalidateQueries({ queryKey: ['incomes'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  const currency = user?.currency || 'INR';
  const totalRecorded = (pageData?.content || []).reduce((acc, i) => acc + i.amount, 0);

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Income & Allowance</h1>
          <p className="text-sm text-muted-foreground">
            Track monthly allowances, stipends, scholarships, and freelance earnings.
          </p>
        </div>
        <Button onClick={() => openModal()}>
          <Plus className="h-4 w-4" /> Add Income
        </Button>
      </div>

      <Card className="p-5 flex items-center justify-between bg-gradient-to-r from-emerald-500/10 via-card to-card border-success/20">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            Total Recorded Income
          </p>
          <p className="text-2xl font-bold tabular-nums text-success mt-1">
            {formatCurrency(totalRecorded, currency)}
          </p>
        </div>
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-success/15 text-success">
          <Wallet className="h-5 w-5" />
        </div>
      </Card>

      <Card className="overflow-hidden">
        {isLoading ? (
          <div className="p-6 space-y-3">
            {[...Array(4)].map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : !pageData || pageData.content.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={Wallet}
              title="No income records yet"
              description="Add your monthly allowance or stipend to calculate your remaining balance."
              actionLabel="Add Income"
              onAction={() => openModal()}
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/60 text-xs uppercase tracking-wider text-muted-foreground border-b">
                <tr>
                  <th className="px-4 py-3 text-left font-semibold">Source</th>
                  <th className="px-4 py-3 text-left font-semibold">Date</th>
                  <th className="px-4 py-3 text-left font-semibold">Notes</th>
                  <th className="px-4 py-3 text-right font-semibold">Amount</th>
                  <th className="px-4 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {pageData.content.map((item) => (
                  <tr key={item.id} className="hover:bg-muted/40 transition-colors">
                    <td className="px-4 py-3.5 font-medium">
                      <div className="flex items-center gap-2">
                        {item.source}
                        {item.recurring && (
                          <Badge variant="success" className="text-[10px]">
                            <Repeat className="h-2.5 w-2.5" /> Monthly
                          </Badge>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-muted-foreground">{formatDate(item.incomeDate)}</td>
                    <td className="px-4 py-3.5 text-muted-foreground max-w-xs truncate">
                      {item.notes || '—'}
                    </td>
                    <td className="px-4 py-3.5 text-right font-semibold tabular-nums text-success">
                      +{formatCurrency(item.amount, currency)}
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openModal(item)}
                        className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                        aria-label={`Edit ${item.source}`}
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteMutation.mutate(item.id)}
                        className="rounded-lg p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                        aria-label={`Delete ${item.source}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Income' : 'Add Income / Allowance'}
      >
        <form onSubmit={handleSubmit((v) => saveMutation.mutate(v))} className="space-y-4">
          <Input
            label="Income Source"
            placeholder="e.g. Monthly Allowance, Internship Stipend"
            {...register('source')}
            error={errors.source?.message}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Amount"
              type="number"
              step="0.01"
              {...register('amount')}
              error={errors.amount?.message}
            />
            <Input
              label="Date"
              type="date"
              {...register('incomeDate')}
              error={errors.incomeDate?.message}
            />
          </div>
          <Input label="Notes (optional)" {...register('notes')} />
          <label className="flex items-center gap-2 text-sm font-medium cursor-pointer">
            <input type="checkbox" {...register('recurring')} className="h-4 w-4 rounded" />
            Recurring monthly income
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={saveMutation.isPending}>
              {editing ? 'Save Changes' : 'Add Income'}
            </Button>
          </div>
        </form>
      </Modal>
    </motion.div>
  );
}
