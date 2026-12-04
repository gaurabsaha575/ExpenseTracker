import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  Filter,
  Pencil,
  Plus,
  Receipt,
  Repeat,
  Search,
  Trash2,
} from 'lucide-react';
import { motion } from 'framer-motion';
import { categoryApi, expenseApi, type ExpenseFilters } from '@/api/endpoints';
import { getApiErrorMessage } from '@/api/client';
import { useAuth } from '@/context/AuthContext';
import { formatCurrency, formatDate } from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/Skeleton';
import { CategoryIcon } from '@/components/common/CategoryIcon';
import { EmptyState } from '@/components/common/EmptyState';
import { ExpenseModal } from './ExpenseModal';
import type { Expense, PaymentMethod } from '@/types';

export function ExpensesPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();

  const [filters, setFilters] = useState<ExpenseFilters>({
    search: searchParams.get('search') || '',
    categoryId: undefined,
    paymentMethod: '',
    startDate: '',
    endDate: '',
    minAmount: undefined,
    maxAmount: undefined,
    recurring: undefined,
    page: 0,
    size: 12,
    sort: 'expenseDate,desc',
  });

  const [showFilters, setShowFilters] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [exporting, setExporting] = useState<'csv' | 'pdf' | null>(null);

  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: categoryApi.getAll,
  });

  const { data: pageData, isLoading } = useQuery({
    queryKey: ['expenses', filters],
    queryFn: () => expenseApi.list(filters),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => expenseApi.remove(id),
    onSuccess: () => {
      toast.success('Expense deleted');
      void queryClient.invalidateQueries({ queryKey: ['expenses'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['budgets'] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  const handleExport = async (type: 'csv' | 'pdf') => {
    setExporting(type);
    try {
      const blob =
        type === 'csv'
          ? await expenseApi.exportCsv(filters)
          : await expenseApi.exportPdf(filters);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `spendwise-expenses.${type}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast.success(`Exported expenses to ${type.toUpperCase()}`);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Export failed'));
    } finally {
      setExporting(null);
    }
  };

  const resetFilters = () => {
    setFilters({
      search: '',
      categoryId: undefined,
      paymentMethod: '',
      startDate: '',
      endDate: '',
      minAmount: undefined,
      maxAmount: undefined,
      recurring: undefined,
      page: 0,
      size: 12,
      sort: 'expenseDate,desc',
    });
  };

  const currency = user?.currency || 'INR';

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Expenses</h1>
          <p className="text-sm text-muted-foreground">
            Search, filter, manage, and export your student transactions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            isLoading={exporting === 'csv'}
            onClick={() => handleExport('csv')}
          >
            <FileSpreadsheet className="h-4 w-4" /> Export CSV
          </Button>
          <Button
            variant="outline"
            size="sm"
            isLoading={exporting === 'pdf'}
            onClick={() => handleExport('pdf')}
          >
            <Download className="h-4 w-4" /> Export PDF
          </Button>
          <Button
            onClick={() => {
              setEditingExpense(null);
              setModalOpen(true);
            }}
          >
            <Plus className="h-4 w-4" /> Add Expense
          </Button>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <Card className="p-4 space-y-4">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              placeholder="Search by title, notes, or receipt tag..."
              value={filters.search || ''}
              onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value, page: 0 }))}
              className="h-10 w-full rounded-lg border border-input bg-background pl-9 pr-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>

          <select
            aria-label="Filter by category"
            value={filters.categoryId ?? ''}
            onChange={(e) =>
              setFilters((f) => ({
                ...f,
                categoryId: e.target.value ? Number(e.target.value) : undefined,
                page: 0,
              }))
            }
            className="h-10 rounded-lg border border-input bg-background px-3 text-sm"
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by payment method"
            value={filters.paymentMethod || ''}
            onChange={(e) =>
              setFilters((f) => ({
                ...f,
                paymentMethod: e.target.value as PaymentMethod | '',
                page: 0,
              }))
            }
            className="h-10 rounded-lg border border-input bg-background px-3 text-sm"
          >
            <option value="">All Methods</option>
            <option value="UPI">UPI</option>
            <option value="CARD">Card</option>
            <option value="CASH">Cash</option>
            <option value="BANK_TRANSFER">Bank Transfer</option>
          </select>

          <select
            aria-label="Sort expenses"
            value={filters.sort}
            onChange={(e) => setFilters((f) => ({ ...f, sort: e.target.value, page: 0 }))}
            className="h-10 rounded-lg border border-input bg-background px-3 text-sm"
          >
            <option value="expenseDate,desc">Newest First</option>
            <option value="expenseDate,asc">Oldest First</option>
            <option value="amount,desc">Highest Amount</option>
            <option value="amount,asc">Lowest Amount</option>
          </select>

          <Button
            type="button"
            variant="outline"
            onClick={() => setShowFilters((s) => !s)}
          >
            <Filter className="h-4 w-4" /> More
          </Button>
        </div>

        {showFilters && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-3 border-t">
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">
                From Date
              </label>
              <input
                type="date"
                value={filters.startDate || ''}
                onChange={(e) =>
                  setFilters((f) => ({ ...f, startDate: e.target.value, page: 0 }))
                }
                className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">
                To Date
              </label>
              <input
                type="date"
                value={filters.endDate || ''}
                onChange={(e) => setFilters((f) => ({ ...f, endDate: e.target.value, page: 0 }))}
                className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">
                Min Amount
              </label>
              <input
                type="number"
                placeholder="0"
                value={filters.minAmount ?? ''}
                onChange={(e) =>
                  setFilters((f) => ({
                    ...f,
                    minAmount: e.target.value ? Number(e.target.value) : undefined,
                    page: 0,
                  }))
                }
                className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">
                Max Amount
              </label>
              <input
                type="number"
                placeholder="Any"
                value={filters.maxAmount ?? ''}
                onChange={(e) =>
                  setFilters((f) => ({
                    ...f,
                    maxAmount: e.target.value ? Number(e.target.value) : undefined,
                    page: 0,
                  }))
                }
                className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-sm"
              />
            </div>
            <div className="flex items-end gap-2">
              <label className="flex items-center gap-2 text-xs font-medium h-9 cursor-pointer">
                <input
                  type="checkbox"
                  checked={!!filters.recurring}
                  onChange={(e) =>
                    setFilters((f) => ({
                      ...f,
                      recurring: e.target.checked ? true : undefined,
                      page: 0,
                    }))
                  }
                />
                Recurring only
              </label>
              <Button type="button" variant="ghost" size="sm" onClick={resetFilters}>
                Reset
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Data Table */}
      <Card className="overflow-hidden">
        {isLoading ? (
          <div className="p-6 space-y-3">
            {[...Array(6)].map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : !pageData || pageData.content.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={Receipt}
              title="No matching expenses found"
              description="Try clearing your filters or record a new expense."
              actionLabel="Add Expense"
              onAction={() => {
                setEditingExpense(null);
                setModalOpen(true);
              }}
            />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-muted/60 text-xs uppercase tracking-wider text-muted-foreground border-b">
                  <tr>
                    <th className="px-4 py-3 text-left font-semibold">Expense</th>
                    <th className="px-4 py-3 text-left font-semibold">Category</th>
                    <th className="px-4 py-3 text-left font-semibold">Date</th>
                    <th className="px-4 py-3 text-left font-semibold">Method</th>
                    <th className="px-4 py-3 text-right font-semibold">Amount</th>
                    <th className="px-4 py-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {pageData.content.map((expense) => (
                    <tr key={expense.id} className="hover:bg-muted/40 transition-colors">
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-medium text-foreground">{expense.title}</span>
                              {expense.recurring && (
                                <Badge variant="default" className="text-[10px] px-1.5 py-0">
                                  <Repeat className="h-2.5 w-2.5" />
                                  {expense.recurringFrequency}
                                </Badge>
                              )}
                              {expense.receiptTag && (
                                <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                                  #{expense.receiptTag}
                                </Badge>
                              )}
                            </div>
                            {expense.notes && (
                              <p className="text-xs text-muted-foreground truncate max-w-xs mt-0.5">
                                {expense.notes}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium bg-muted">
                          <span
                            className="flex h-4 w-4 items-center justify-center rounded-full text-white"
                            style={{ backgroundColor: expense.category.color }}
                          >
                            <CategoryIcon name={expense.category.icon} className="h-2.5 w-2.5" />
                          </span>
                          {expense.category.name}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-muted-foreground whitespace-nowrap">
                        {formatDate(expense.expenseDate)}
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge variant="secondary">{expense.paymentMethod}</Badge>
                      </td>
                      <td className="px-4 py-3.5 text-right font-semibold tabular-nums whitespace-nowrap">
                        {formatCurrency(expense.amount, currency)}
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingExpense(expense);
                              setModalOpen(true);
                            }}
                            aria-label={`Edit ${expense.title}`}
                            className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteMutation.mutate(expense.id)}
                            aria-label={`Delete ${expense.title}`}
                            className="rounded-lg p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition-colors"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="flex items-center justify-between border-t px-4 py-3 text-xs text-muted-foreground">
              <span>
                Showing page {pageData.number + 1} of {Math.max(pageData.totalPages, 1)} (
                {pageData.totalElements} total)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={pageData.first}
                  onClick={() => setFilters((f) => ({ ...f, page: (f.page || 0) - 1 }))}
                >
                  <ChevronLeft className="h-4 w-4" /> Prev
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={pageData.last}
                  onClick={() => setFilters((f) => ({ ...f, page: (f.page || 0) + 1 }))}
                >
                  Next <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </>
        )}
      </Card>

      <ExpenseModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingExpense(null);
        }}
        expense={editingExpense}
      />
    </motion.div>
  );
}
