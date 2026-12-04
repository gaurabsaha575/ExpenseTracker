import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { categoryApi, expenseApi } from '@/api/endpoints';
import { getApiErrorMessage } from '@/api/client';
import { useAuth } from '@/context/AuthContext';
import { getCurrencySymbol } from '@/lib/utils';
import type { Expense } from '@/types';

const expenseSchema = z.object({
  title: z.string().min(1, 'Title is required').max(150),
  amount: z.coerce.number().positive('Amount must be greater than 0'),
  categoryId: z.coerce.number().positive('Select a category'),
  expenseDate: z.string().min(1, 'Date is required'),
  paymentMethod: z.enum(['UPI', 'CARD', 'CASH', 'BANK_TRANSFER']),
  receiptTag: z.string().max(100).optional(),
  notes: z.string().max(500).optional(),
  recurring: z.boolean().default(false),
  recurringFrequency: z.enum(['WEEKLY', 'MONTHLY', 'YEARLY']).optional(),
});

type ExpenseFormValues = z.infer<typeof expenseSchema>;

interface ExpenseModalProps {
  open: boolean;
  onClose: () => void;
  expense?: Expense | null;
}

export function ExpenseModal({ open, onClose, expense }: ExpenseModalProps) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isEditing = !!expense;

  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: categoryApi.getAll,
    enabled: open,
  });

  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors },
  } = useForm<ExpenseFormValues>({
    resolver: zodResolver(expenseSchema),
    defaultValues: {
      title: '',
      amount: 0,
      categoryId: 1,
      expenseDate: new Date().toISOString().slice(0, 10),
      paymentMethod: 'UPI',
      receiptTag: '',
      notes: '',
      recurring: false,
      recurringFrequency: 'MONTHLY',
    },
  });

  useEffect(() => {
    if (expense) {
      reset({
        title: expense.title,
        amount: expense.amount,
        categoryId: expense.category.id,
        expenseDate: expense.expenseDate,
        paymentMethod: expense.paymentMethod,
        receiptTag: expense.receiptTag || '',
        notes: expense.notes || '',
        recurring: expense.recurring,
        recurringFrequency: expense.recurringFrequency || 'MONTHLY',
      });
    } else {
      reset({
        title: '',
        amount: undefined as unknown as number,
        categoryId: categories[0]?.id || 1,
        expenseDate: new Date().toISOString().slice(0, 10),
        paymentMethod: 'UPI',
        receiptTag: '',
        notes: '',
        recurring: false,
        recurringFrequency: 'MONTHLY',
      });
    }
  }, [expense, categories, reset, open]);

  const isRecurring = watch('recurring');

  const mutation = useMutation({
    mutationFn: (values: ExpenseFormValues) => {
      const payload = {
        ...values,
        recurringFrequency: values.recurring ? values.recurringFrequency || 'MONTHLY' : undefined,
      };
      return isEditing && expense
        ? expenseApi.update(expense.id, payload)
        : expenseApi.create(payload);
    },
    onSuccess: () => {
      toast.success(isEditing ? 'Expense updated' : 'Expense added');
      void queryClient.invalidateQueries({ queryKey: ['expenses'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['budgets'] });
      void queryClient.invalidateQueries({ queryKey: ['reports'] });
      onClose();
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err));
    },
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEditing ? 'Edit Expense' : 'Add New Expense'}
      description="Record a transaction to keep your student budget accurate."
    >
      <form onSubmit={handleSubmit((v) => mutation.mutate(v))} className="space-y-4">
        <Input
          label="Title"
          placeholder="e.g. Campus Mess Lunch, Metro Pass"
          {...register('title')}
          error={errors.title?.message}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="block text-sm font-medium">
              Amount ({getCurrencySymbol(user?.currency)})
            </label>
            <input
              type="number"
              step="0.01"
              placeholder="0.00"
              {...register('amount')}
              className="flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            {errors.amount && (
              <p className="text-xs font-medium text-destructive">{errors.amount.message}</p>
            )}
          </div>

          <Input
            label="Date"
            type="date"
            {...register('expenseDate')}
            error={errors.expenseDate?.message}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="block text-sm font-medium">Category</label>
            <select
              {...register('categoryId')}
              className="flex h-10 w-full rounded-lg border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
            {errors.categoryId && (
              <p className="text-xs font-medium text-destructive">{errors.categoryId.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-medium">Payment Method</label>
            <select
              {...register('paymentMethod')}
              className="flex h-10 w-full rounded-lg border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="UPI">UPI</option>
              <option value="CARD">Card</option>
              <option value="CASH">Cash</option>
              <option value="BANK_TRANSFER">Bank Transfer</option>
            </select>
          </div>
        </div>

        <Input
          label="Receipt Tag (optional)"
          placeholder="e.g. MESS-W1, AMZ-9921"
          {...register('receiptTag')}
          error={errors.receiptTag?.message}
        />

        <div className="space-y-1.5">
          <label className="block text-sm font-medium">Notes (optional)</label>
          <textarea
            rows={2}
            placeholder="Any extra context..."
            {...register('notes')}
            className="flex w-full rounded-lg border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>

        <div className="rounded-xl border bg-muted/30 p-3 space-y-3">
          <label className="flex items-center gap-2.5 text-sm font-medium cursor-pointer">
            <input
              type="checkbox"
              {...register('recurring')}
              className="h-4 w-4 rounded border-input text-primary focus:ring-primary"
            />
            Recurring expense (e.g. rent, subscriptions)
          </label>

          {isRecurring && (
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-muted-foreground">Frequency</label>
              <select
                {...register('recurringFrequency')}
                className="flex h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
              >
                <option value="WEEKLY">Weekly</option>
                <option value="MONTHLY">Monthly</option>
                <option value="YEARLY">Yearly</option>
              </select>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" isLoading={mutation.isPending}>
            {isEditing ? 'Save Changes' : 'Add Expense'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
