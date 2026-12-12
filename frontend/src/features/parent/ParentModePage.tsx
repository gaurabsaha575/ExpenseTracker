import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, Check, Link2, Shield, Send, X } from 'lucide-react';
import { toast } from 'sonner';
import { parentApi } from '@/api/endpoints';
import { formatCurrency } from '@/lib/utils';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';

export function ParentModePage() {
  const queryClient = useQueryClient();
  const [inviteInput, setInviteInput] = useState('');
  const [extraAmount, setExtraAmount] = useState('');
  const [extraReason, setExtraReason] = useState('');
  const [allowanceInputs, setAllowanceInputs] = useState<Record<number, string>>({});

  const { data: overview } = useQuery({
    queryKey: ['parent-overview'],
    queryFn: parentApi.overview,
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['parent-overview'] });

  const handleGenerateCode = async () => {
    try {
      const res = await parentApi.generateInviteCode();
      toast.success(`Invite Code: ${res.inviteCode}`);
      refresh();
    } catch {
      toast.error('Failed to generate invite code');
    }
  };

  const handleLinkStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteInput.trim()) return;
    try {
      await parentApi.linkStudent(inviteInput.trim());
      setInviteInput('');
      toast.success('Linked to student account!');
      refresh();
    } catch {
      toast.error('Invalid invite code');
    }
  };

  const handleExtraRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!extraAmount || !extraReason.trim()) return;
    try {
      await parentApi.requestExtraMoney({
        amount: parseFloat(extraAmount),
        reason: extraReason.trim(),
      });
      setExtraAmount('');
      setExtraReason('');
      toast.success('Extra money request sent to parent!');
      refresh();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(msg || 'Could not send request');
    }
  };

  const handleDecide = async (id: number, approved: boolean) => {
    try {
      await parentApi.decideRequest(id, { approved });
      toast.success(approved ? 'Request approved & added to student income' : 'Request declined');
      refresh();
    } catch {
      toast.error('Failed to process decision');
    }
  };

  const handleSetAllowance = async (studentId: number) => {
    const val = parseFloat(allowanceInputs[studentId] || '0');
    if (Number.isNaN(val) || val < 0) return;
    try {
      await parentApi.updateAllowance(studentId, val);
      toast.success('Monthly allowance updated');
      refresh();
    } catch {
      toast.error('Failed to update allowance');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <Shield className="h-6 w-6 text-primary" /> Parent Mode & Allowance Control
        </h1>
        <p className="text-sm text-muted-foreground">
          Link parent & student accounts via invite code for read-only category insights and extra money approvals.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Student Invite & Extra Request */}
        <Card>
          <CardHeader>
            <CardTitle>Student Controls</CardTitle>
            <CardDescription>Share your invite code with a parent or request extra funds</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between rounded-xl border bg-muted/40 p-3">
              <div>
                <p className="text-xs text-muted-foreground">Your Student Invite Code</p>
                <p className="text-lg font-bold tracking-widest">
                  {overview?.inviteCode || 'Not generated'}
                </p>
              </div>
              <Button size="sm" onClick={handleGenerateCode}>
                {overview?.inviteCode ? 'Refresh' : 'Generate Code'}
              </Button>
            </div>

            <form onSubmit={handleExtraRequest} className="space-y-2.5 border-t pt-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Request Extra Money from Parent
              </p>
              <input
                type="number"
                step="0.01"
                value={extraAmount}
                onChange={(e) => setExtraAmount(e.target.value)}
                placeholder="Amount (₹)"
                className="w-full rounded-lg border bg-background px-3 py-2 text-sm"
              />
              <input
                type="text"
                value={extraReason}
                onChange={(e) => setExtraReason(e.target.value)}
                placeholder="Reason (e.g., Semester lab books)"
                className="w-full rounded-lg border bg-background px-3 py-2 text-sm"
              />
              <Button type="submit" className="w-full">
                <Send className="h-4 w-4" /> Send Request
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Parent Link & Notifications */}
        <Card>
          <CardHeader>
            <CardTitle>Parent Link & Notifications</CardTitle>
            <CardDescription>Parents: enter a student invite code to view category-level summaries</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={handleLinkStudent} className="flex gap-2">
              <input
                type="text"
                value={inviteInput}
                onChange={(e) => setInviteInput(e.target.value)}
                placeholder="Enter invite code (e.g. SW-XXXXXX)"
                className="flex-1 rounded-lg border bg-background px-3 py-2 text-sm"
              />
              <Button type="submit">
                <Link2 className="h-4 w-4" /> Link
              </Button>
            </form>

            <div className="space-y-2 border-t pt-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold flex items-center gap-1.5">
                  <Bell className="h-3.5 w-3.5" /> Notifications
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    await parentApi.markAllRead();
                    refresh();
                  }}
                  className="text-xs text-primary hover:underline"
                >
                  Mark all read
                </button>
              </div>
              <div className="max-h-44 overflow-y-auto space-y-2">
                {overview?.notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`rounded-lg border p-2.5 text-xs ${n.read ? 'opacity-65' : 'bg-primary/5 border-primary/20'}`}
                  >
                    <p className="font-semibold">{n.title}</p>
                    <p className="text-muted-foreground">{n.message}</p>
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Parent Read-Only Student Dashboard */}
      {overview && overview.linkedStudents.length > 0 && (
        <div className="space-y-4">
          <h2 className="text-lg font-bold">Linked Students (Category-Level Read-Only View)</h2>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {overview.linkedStudents.map((st) => (
              <Card key={st.studentId}>
                <CardHeader>
                  <CardTitle>{st.studentName}</CardTitle>
                  <CardDescription>
                    Spent {formatCurrency(st.totalSpent, st.currency)} • Balance{' '}
                    {formatCurrency(st.remainingBalance, st.currency)}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex gap-2">
                    <input
                      type="number"
                      placeholder={`Allowance (${st.monthlyAllowance})`}
                      value={allowanceInputs[st.studentId] ?? ''}
                      onChange={(e) =>
                        setAllowanceInputs((prev) => ({ ...prev, [st.studentId]: e.target.value }))
                      }
                      className="flex-1 rounded-lg border bg-background px-3 py-2 text-sm"
                    />
                    <Button size="sm" onClick={() => handleSetAllowance(st.studentId)}>
                      Set Allowance
                    </Button>
                  </div>
                  <div className="space-y-2">
                    {st.categoryBreakdown.map((c) => (
                      <div key={c.categoryId} className="flex items-center justify-between text-xs rounded-lg bg-muted/40 px-3 py-2">
                        <span className="font-medium">{c.categoryName}</span>
                        <span>
                          {formatCurrency(c.amount, st.currency)} ({c.percentage.toFixed(0)}%)
                        </span>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* Extra Money Requests */}
      {overview && overview.requests.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Extra Money Requests</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {overview.requests.map((r) => (
              <div key={r.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border p-3 text-sm">
                <div>
                  <p className="font-semibold">
                    {r.studentName} requested {formatCurrency(r.amount, 'INR')}
                  </p>
                  <p className="text-xs text-muted-foreground">Reason: {r.reason}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge
                    variant={
                      r.status === 'APPROVED' ? 'success' : r.status === 'DECLINED' ? 'destructive' : 'warning'
                    }
                  >
                    {r.status}
                  </Badge>
                  {r.status === 'PENDING' && overview.linkedStudents.some((s) => s.studentId === r.studentId) && (
                    <>
                      <Button size="sm" onClick={() => handleDecide(r.id, true)}>
                        <Check className="h-3.5 w-3.5" /> Approve
                      </Button>
                      <Button size="sm" variant="destructive" onClick={() => handleDecide(r.id, false)}>
                        <X className="h-3.5 w-3.5" /> Decline
                      </Button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
