import { useState } from 'react';
import { isAxiosError } from 'axios';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  Coins,
  Landmark,
  Pencil,
  PiggyBank,
  Plus,
  Smartphone,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { toast } from 'sonner';
import { categoryApi, savingsApi } from '@/api/endpoints';
import { useAuth } from '@/context/AuthContext';
import { cn, formatCurrency, formatDate } from '@/lib/utils';
import type { SavingsAccount, SavingsAccountType, SavingsTransaction } from '@/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';

const TYPES: { value: SavingsAccountType; label: string; icon: LucideIcon; bar: string }[] = [
  { value: 'BANK', label: 'Bank account', icon: Landmark, bar: 'bg-indigo-500' },
  { value: 'CASH', label: 'Cash', icon: Banknote, bar: 'bg-emerald-500' },
  { value: 'WALLET', label: 'Wallet', icon: Wallet, bar: 'bg-amber-500' },
  { value: 'UPI', label: 'UPI / Paytm / PhonePe', icon: Smartphone, bar: 'bg-sky-500' },
  { value: 'FD', label: 'Fixed deposit', icon: PiggyBank, bar: 'bg-violet-500' },
  { value: 'OTHER', label: 'Other', icon: Coins, bar: 'bg-rose-500' },
];
const typeMeta = (t: SavingsAccountType) => TYPES.find((x) => x.value === t) ?? TYPES[5];

const field =
  'w-full min-w-0 rounded-xl border bg-background px-3.5 py-2.5 text-base outline-none transition focus-visible:ring-2 focus-visible:ring-ring sm:text-sm';

const todayLocal = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

function errorMessage(err: unknown, fallback: string) {
  if (isAxiosError(err)) {
    const msg = (err.response?.data as { message?: string } | undefined)?.message;
    if (msg) return msg;
  }
  return fallback;
}

interface TxnDraft {
  id?: number;
  accountId: number;
  type: 'DEPOSIT' | 'WITHDRAWAL';
  amount: string;
  title: string;
  place: string;
  date: string;
  recordAsExpense: boolean;
  categoryId: string;
}

interface AccountDraft {
  id?: number;
  name: string;
  accountType: SavingsAccountType;
  openingBalance: string;
  notes: string;
}

export function SavingsPage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const currency = user?.currency ?? 'INR';
  const money = (n: number) => formatCurrency(n, currency);

  const [filterId, setFilterId] = useState<number | null>(null);
  const [accountDraft, setAccountDraft] = useState<AccountDraft | null>(null);
  const [txnDraft, setTxnDraft] = useState<TxnDraft | null>(null);
  const [busy, setBusy] = useState(false);

  const { data: summary } = useQuery({ queryKey: ['savings'], queryFn: savingsApi.summary });
  const { data: txns = [] } = useQuery({
    queryKey: ['savings-txns', filterId],
    queryFn: () => savingsApi.transactions(filterId ?? undefined),
  });
  const { data: categories = [] } = useQuery({ queryKey: ['categories'], queryFn: categoryApi.getAll });

  const accounts = summary?.accounts ?? [];
  const total = summary?.totalSavings ?? 0;

  const refresh = () => {
    queryClient.invalidateQueries();
  };

  // ----------------------------------------------------------------- accounts
  const openNewAccount = () =>
    setAccountDraft({ name: '', accountType: 'BANK', openingBalance: '', notes: '' });

  const openEditAccount = (a: SavingsAccount) =>
    setAccountDraft({ id: a.id, name: a.name, accountType: a.accountType, openingBalance: '', notes: a.notes ?? '' });

  const saveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accountDraft || !accountDraft.name.trim()) return;
    setBusy(true);
    try {
      if (accountDraft.id) {
        await savingsApi.updateAccount(accountDraft.id, {
          name: accountDraft.name.trim(),
          accountType: accountDraft.accountType,
          notes: accountDraft.notes.trim() || undefined,
        });
        toast.success('Account updated');
      } else {
        await savingsApi.createAccount({
          name: accountDraft.name.trim(),
          accountType: accountDraft.accountType,
          openingBalance: parseFloat(accountDraft.openingBalance) || 0,
          notes: accountDraft.notes.trim() || undefined,
        });
        toast.success('Account added');
      }
      setAccountDraft(null);
      refresh();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not save the account'));
    } finally {
      setBusy(false);
    }
  };

  const deleteAccount = async (a: SavingsAccount) => {
    const ok = window.confirm(`Delete "${a.name}" and its history? Expenses already added to your expense list stay.`);
    if (!ok) return;
    try {
      await savingsApi.deleteAccount(a.id);
      if (filterId === a.id) setFilterId(null);
      toast.success('Account deleted');
      refresh();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not delete the account'));
    }
  };

  // ------------------------------------------------------------- transactions
  const openTxn = (type: 'DEPOSIT' | 'WITHDRAWAL', accountId?: number) => {
    const id = accountId ?? filterId ?? accounts[0]?.id;
    if (!id) {
      toast.info('Add a savings account first');
      openNewAccount();
      return;
    }
    setTxnDraft({ accountId: id, type, amount: '', title: '', place: '', date: todayLocal(), recordAsExpense: true, categoryId: '' });
  };

  const editTxn = (t: SavingsTransaction) =>
    setTxnDraft({
      id: t.id,
      accountId: t.accountId,
      type: t.type,
      amount: String(t.amount),
      title: t.title,
      place: t.place ?? '',
      date: t.date,
      recordAsExpense: t.linkedExpense,
      categoryId: '',
    });

  const selectedAccount = accounts.find((a) => a.id === txnDraft?.accountId);
  const editing = txns.find((t) => t.id === txnDraft?.id);
  const draftAmount = parseFloat(txnDraft?.amount ?? '') || 0;
  let baseBalance = selectedAccount?.balance ?? 0;
  if (editing && selectedAccount && editing.accountId === selectedAccount.id) {
    baseBalance = editing.type === 'WITHDRAWAL' ? baseBalance + editing.amount : baseBalance - editing.amount;
  }
  const balanceAfter = txnDraft?.type === 'WITHDRAWAL' ? baseBalance - draftAmount : baseBalance + draftAmount;
  const insufficient = Boolean(txnDraft && txnDraft.type === 'WITHDRAWAL' && draftAmount > 0 && balanceAfter < 0);
  const canSaveTxn = Boolean(txnDraft && draftAmount > 0 && txnDraft.title.trim() && !insufficient && !busy);

  const saveTxn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!txnDraft || !canSaveTxn) return;
    const payload = {
      accountId: txnDraft.accountId,
      type: txnDraft.type,
      amount: draftAmount,
      title: txnDraft.title.trim(),
      place: txnDraft.place.trim() || undefined,
      date: txnDraft.date,
      recordAsExpense: txnDraft.type === 'WITHDRAWAL' ? txnDraft.recordAsExpense : false,
      categoryId: txnDraft.categoryId ? Number(txnDraft.categoryId) : undefined,
    };
    setBusy(true);
    try {
      if (txnDraft.id) await savingsApi.updateTransaction(txnDraft.id, payload);
      else await savingsApi.addTransaction(payload);
      toast.success(txnDraft.type === 'WITHDRAWAL' ? 'Spend recorded and deducted from savings' : 'Money added to savings');
      setTxnDraft(null);
      refresh();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not save the transaction'));
    } finally {
      setBusy(false);
    }
  };

  const deleteTxn = async (t: SavingsTransaction) => {
    const ok = window.confirm(
      t.type === 'WITHDRAWAL'
        ? `Delete this spend? ${money(t.amount)} will be added back to ${t.accountName}.`
        : `Delete this deposit? ${money(t.amount)} will be removed from ${t.accountName}.`
    );
    if (!ok) return;
    try {
      await savingsApi.deleteTransaction(t.id);
      toast.success('Transaction deleted and balance corrected');
      refresh();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not delete the transaction'));
    }
  };

  return (
    <div className="min-w-0 space-y-5 sm:space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <Landmark className="h-6 w-6 text-primary" /> Savings
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Track where your savings are kept. Every spend is deducted from the account you choose.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" className="flex-1 sm:flex-none" onClick={() => openTxn('WITHDRAWAL')}>
            <ArrowUpRight className="h-4 w-4" /> I spent money
          </Button>
          <Button className="flex-1 sm:flex-none" onClick={() => openTxn('DEPOSIT')}>
            <Plus className="h-4 w-4" /> Add money
          </Button>
        </div>
      </div>

      {/* hero */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-600 via-violet-600 to-indigo-800 p-5 text-white shadow-elevated sm:p-7">
        <div className="pointer-events-none absolute -right-12 -top-16 h-56 w-56 rounded-full bg-white/10 blur-3xl" />
        <div className="relative grid gap-5 sm:grid-cols-[1fr_auto] sm:items-end">
          <div>
            <p className="text-sm font-medium text-indigo-100">Total savings</p>
            <p className="mt-1 break-words text-4xl font-extrabold tracking-tight tabular-nums sm:text-5xl">{money(total)}</p>
            <p className="mt-2 text-sm text-indigo-100">
              Across {accounts.length} {accounts.length === 1 ? 'account' : 'accounts'}
            </p>
          </div>
          <div className="rounded-2xl bg-white/12 px-4 py-3 ring-1 ring-white/15">
            <p className="text-xs text-indigo-100">Spent from savings this month</p>
            <p className="mt-0.5 text-xl font-bold tabular-nums">{money(summary?.spentThisMonth ?? 0)}</p>
          </div>
        </div>
        {total > 0 && (
          <div className="relative mt-5">
            <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-white/20" role="img" aria-label="Savings split by account">
              {accounts
                .filter((a) => a.balance > 0)
                .map((a) => (
                  <div key={a.id} className={cn('h-full', typeMeta(a.accountType).bar)} style={{ width: `${(a.balance / total) * 100}%` }} title={a.name} />
                ))}
            </div>
          </div>
        )}
      </div>

      {/* transaction form */}
      {txnDraft && (
        <Card className="border-primary/40">
          <CardHeader className="flex-row items-start justify-between space-y-0">
            <div>
              <CardTitle>{txnDraft.id ? 'Edit transaction' : txnDraft.type === 'WITHDRAWAL' ? 'Record a spend' : 'Add money'}</CardTitle>
              <CardDescription>
                {txnDraft.type === 'WITHDRAWAL'
                  ? 'The amount is deducted from the account you pick.'
                  : 'The amount is added to the account you pick.'}
              </CardDescription>
            </div>
            <button type="button" aria-label="Close" onClick={() => setTxnDraft(null)} className="rounded-lg p-2 hover:bg-muted">
              <X className="h-4 w-4" />
            </button>
          </CardHeader>
          <CardContent>
            <form onSubmit={saveTxn} className="space-y-4">
              {!txnDraft.id && (
                <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted/60 p-1" role="tablist" aria-label="Transaction type">
                  {(['WITHDRAWAL', 'DEPOSIT'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      role="tab"
                      aria-selected={txnDraft.type === t}
                      onClick={() => setTxnDraft({ ...txnDraft, type: t })}
                      className={cn(
                        'inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-semibold transition',
                        txnDraft.type === t ? 'bg-background text-primary shadow-sm' : 'text-muted-foreground'
                      )}
                    >
                      {t === 'WITHDRAWAL' ? <ArrowUpRight className="h-4 w-4" /> : <ArrowDownLeft className="h-4 w-4" />}
                      {t === 'WITHDRAWAL' ? 'I spent' : 'Add money'}
                    </button>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <select
                  aria-label="Account"
                  value={txnDraft.accountId}
                  onChange={(e) => setTxnDraft({ ...txnDraft, accountId: Number(e.target.value) })}
                  className={field}
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({money(a.balance)})
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  value={txnDraft.amount}
                  onChange={(e) => setTxnDraft({ ...txnDraft, amount: e.target.value })}
                  placeholder="Amount"
                  className={field}
                />
                <input
                  type="text"
                  value={txnDraft.title}
                  onChange={(e) => setTxnDraft({ ...txnDraft, title: e.target.value })}
                  placeholder={txnDraft.type === 'WITHDRAWAL' ? 'What did you spend on?' : 'Where is this money from?'}
                  className={field}
                />
                <input
                  type="text"
                  value={txnDraft.place}
                  onChange={(e) => setTxnDraft({ ...txnDraft, place: e.target.value })}
                  placeholder={txnDraft.type === 'WITHDRAWAL' ? 'Where? (shop, app, ATM)' : 'Note (optional)'}
                  className={field}
                />
                <input
                  type="date"
                  value={txnDraft.date}
                  onChange={(e) => setTxnDraft({ ...txnDraft, date: e.target.value })}
                  className={field}
                  aria-label="Date"
                />
                {txnDraft.type === 'WITHDRAWAL' && txnDraft.recordAsExpense && (
                  <select
                    aria-label="Expense category"
                    value={txnDraft.categoryId}
                    onChange={(e) => setTxnDraft({ ...txnDraft, categoryId: e.target.value })}
                    className={field}
                  >
                    <option value="">Category: Others</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {txnDraft.type === 'WITHDRAWAL' && (
                <label className="flex cursor-pointer items-start gap-3 rounded-xl bg-muted/40 p-3 text-sm">
                  <input
                    type="checkbox"
                    checked={txnDraft.recordAsExpense}
                    onChange={(e) => setTxnDraft({ ...txnDraft, recordAsExpense: e.target.checked })}
                    className="mt-0.5 h-4 w-4 accent-[hsl(var(--primary))]"
                  />
                  <span>
                    <span className="font-medium">Also add to my expenses</span>
                    <span className="block text-xs text-muted-foreground">Keeps your dashboard and budgets accurate.</span>
                  </span>
                </label>
              )}

              {selectedAccount && draftAmount > 0 && (
                <div
                  className={cn(
                    'rounded-xl px-3.5 py-2.5 text-sm',
                    insufficient ? 'bg-destructive/10 text-destructive' : 'bg-primary/5'
                  )}
                >
                  {insufficient
                    ? `Not enough in ${selectedAccount.name}. Only ${money(baseBalance)} available.`
                    : `${selectedAccount.name} balance after this: ${money(balanceAfter)}`}
                </div>
              )}

              <div className="flex gap-2">
                <Button type="button" variant="outline" className="flex-1" onClick={() => setTxnDraft(null)}>
                  Cancel
                </Button>
                <Button type="submit" className="flex-1" disabled={!canSaveTxn} isLoading={busy}>
                  {txnDraft.id ? 'Save changes' : txnDraft.type === 'WITHDRAWAL' ? 'Deduct from savings' : 'Add to savings'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* accounts */}
      <div>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-semibold">Your accounts</h2>
          <Button size="sm" variant="outline" onClick={openNewAccount}>
            <Plus className="h-4 w-4" /> Add account
          </Button>
        </div>

        {accountDraft && (
          <Card className="mb-4 border-primary/40">
            <CardContent className="p-4 sm:p-5">
              <form onSubmit={saveAccount} className="space-y-3">
                <p className="text-sm font-semibold">{accountDraft.id ? 'Edit account' : 'New savings account'}</p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <input
                    type="text"
                    value={accountDraft.name}
                    onChange={(e) => setAccountDraft({ ...accountDraft, name: e.target.value })}
                    placeholder="Name (e.g. SBI Savings, Wallet cash)"
                    className={field}
                  />
                  <select
                    aria-label="Account type"
                    value={accountDraft.accountType}
                    onChange={(e) => setAccountDraft({ ...accountDraft, accountType: e.target.value as SavingsAccountType })}
                    className={field}
                  >
                    {TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                  {!accountDraft.id && (
                    <input
                      type="number"
                      inputMode="decimal"
                      step="0.01"
                      min="0"
                      value={accountDraft.openingBalance}
                      onChange={(e) => setAccountDraft({ ...accountDraft, openingBalance: e.target.value })}
                      placeholder="How much is in it now?"
                      className={field}
                    />
                  )}
                  <input
                    type="text"
                    value={accountDraft.notes}
                    onChange={(e) => setAccountDraft({ ...accountDraft, notes: e.target.value })}
                    placeholder="Note (optional)"
                    className={field}
                  />
                </div>
                <div className="flex gap-2">
                  <Button type="button" variant="outline" className="flex-1" onClick={() => setAccountDraft(null)}>
                    Cancel
                  </Button>
                  <Button type="submit" className="flex-1" isLoading={busy} disabled={!accountDraft.name.trim()}>
                    {accountDraft.id ? 'Save' : 'Add account'}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        )}

        {accounts.length === 0 && !accountDraft ? (
          <Card>
            <CardContent className="flex flex-col items-center gap-3 p-8 text-center">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <PiggyBank className="h-7 w-7" />
              </span>
              <p className="max-w-sm text-sm text-muted-foreground">
                Add the places you keep your savings, like your bank account, cash at home or a wallet, with how much is in each.
              </p>
              <Button onClick={openNewAccount}>
                <Plus className="h-4 w-4" /> Add your first account
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {accounts.map((a) => {
              const meta = typeMeta(a.accountType);
              const Icon = meta.icon;
              return (
                <Card key={a.id} className={cn(filterId === a.id && 'ring-2 ring-primary')}>
                  <CardContent className="space-y-3 p-4 sm:p-5">
                    <div className="flex items-start gap-3">
                      <span className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white', meta.bar)}>
                        <Icon className="h-5 w-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">{a.name}</p>
                        <p className="text-xs text-muted-foreground">{meta.label}</p>
                      </div>
                      <button type="button" aria-label={`Edit ${a.name}`} onClick={() => openEditAccount(a)} className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted">
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button type="button" aria-label={`Delete ${a.name}`} onClick={() => deleteAccount(a)} className="rounded-lg p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <p className="break-words text-2xl font-extrabold tabular-nums">{money(a.balance)}</p>
                    {a.notes && <p className="truncate text-xs text-muted-foreground">{a.notes}</p>}
                    <div className="grid grid-cols-2 gap-2">
                      <Button size="sm" variant="outline" onClick={() => openTxn('WITHDRAWAL', a.id)}>
                        <ArrowUpRight className="h-4 w-4" /> Spend
                      </Button>
                      <Button size="sm" onClick={() => openTxn('DEPOSIT', a.id)}>
                        <Plus className="h-4 w-4" /> Add
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* history */}
      <Card>
        <CardHeader>
          <CardTitle>History</CardTitle>
          <CardDescription>Every deposit and spend, newest first.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {accounts.length > 1 && (
            <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
              {[{ id: null as number | null, name: 'All accounts' }, ...accounts.map((a) => ({ id: a.id as number | null, name: a.name }))].map((o) => (
                <button
                  key={o.id ?? 'all'}
                  type="button"
                  onClick={() => setFilterId(o.id)}
                  className={cn(
                    'shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition',
                    filterId === o.id ? 'border-primary bg-primary/10 text-primary' : 'text-muted-foreground'
                  )}
                >
                  {o.name}
                </button>
              ))}
            </div>
          )}

          {txns.length === 0 ? (
            <p className="rounded-xl bg-muted/40 p-4 text-sm text-muted-foreground">No transactions yet.</p>
          ) : (
            <ul className="space-y-2">
              {txns.map((t) => {
                const spend = t.type === 'WITHDRAWAL';
                return (
                  <li key={t.id} className="flex items-center gap-3 rounded-xl bg-muted/40 px-3 py-2.5">
                    <span
                      className={cn(
                        'flex h-9 w-9 shrink-0 items-center justify-center rounded-full',
                        spend ? 'bg-rose-500/15 text-rose-600' : 'bg-emerald-500/15 text-emerald-600'
                      )}
                    >
                      {spend ? <ArrowUpRight className="h-4 w-4" /> : <ArrowDownLeft className="h-4 w-4" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{t.title}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {t.place ? `${t.place} · ` : ''}
                        {t.accountName} · {formatDate(t.date)}
                        {t.linkedExpense ? ' · in expenses' : ''}
                      </p>
                    </div>
                    <p className={cn('shrink-0 text-sm font-bold tabular-nums', spend ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400')}>
                      {spend ? '-' : '+'}
                      {money(t.amount)}
                    </p>
                    <button type="button" aria-label={`Edit ${t.title}`} onClick={() => editTxn(t)} className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted">
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button type="button" aria-label={`Delete ${t.title}`} onClick={() => deleteTxn(t)} className="rounded-lg p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
