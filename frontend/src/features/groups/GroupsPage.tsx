import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, ExternalLink, Plus, Users } from 'lucide-react';
import { toast } from 'sonner';
import { groupsApi } from '@/api/endpoints';
import { formatCurrency } from '@/lib/utils';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';

export function GroupsPage() {
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [groupName, setGroupName] = useState('');
  const [memberNames, setMemberNames] = useState('');
  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberUpi, setNewMemberUpi] = useState('');

  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [paidBy, setPaidBy] = useState<number>(0);
  const [splitType, setSplitType] = useState<'EQUAL' | 'PERCENTAGE' | 'EXACT'>('EQUAL');
  const [shareInputs, setShareInputs] = useState<Record<number, string>>({});

  const { data: groups = [] } = useQuery({
    queryKey: ['groups'],
    queryFn: groupsApi.list,
  });

  const activeGroupId = selectedId ?? groups[0]?.id ?? null;

  const { data: detail } = useQuery({
    queryKey: ['group-detail', activeGroupId],
    queryFn: () => groupsApi.detail(activeGroupId!),
    enabled: Boolean(activeGroupId),
  });

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupName.trim()) return;
    try {
      const members = memberNames
        .split(',')
        .map((n) => n.trim())
        .filter(Boolean)
        .map((name) => ({ name }));
      const created = await groupsApi.create({ name: groupName.trim(), members });
      setGroupName('');
      setMemberNames('');
      setSelectedId(created.id);
      queryClient.invalidateQueries({ queryKey: ['groups'] });
      toast.success(`Group "${created.name}" created`);
    } catch {
      toast.error('Failed to create group');
    }
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGroupId || !newMemberName.trim()) return;
    try {
      await groupsApi.addMember(activeGroupId, {
        name: newMemberName.trim(),
        upiId: newMemberUpi.trim() || undefined,
      });
      setNewMemberName('');
      setNewMemberUpi('');
      queryClient.invalidateQueries({ queryKey: ['group-detail', activeGroupId] });
      queryClient.invalidateQueries({ queryKey: ['groups'] });
      toast.success('Member added');
    } catch {
      toast.error('Failed to add member');
    }
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGroupId || !detail || !title.trim() || !amount) return;
    const payerId = paidBy || detail.members[0]?.id;
    if (!payerId) return;

    const shares =
      splitType === 'EQUAL'
        ? undefined
        : detail.members.map((m) => ({
            memberId: m.id,
            value: parseFloat(shareInputs[m.id] || '0') || 0,
          }));

    try {
      await groupsApi.addExpense(activeGroupId, {
        paidByMemberId: payerId,
        title: title.trim(),
        amount: parseFloat(amount),
        splitType,
        expenseDate: new Date().toISOString().slice(0, 10),
        shares,
      });
      setTitle('');
      setAmount('');
      setShareInputs({});
      queryClient.invalidateQueries({ queryKey: ['group-detail', activeGroupId] });
      queryClient.invalidateQueries({ queryKey: ['groups'] });
      toast.success('Group expense added');
    } catch {
      toast.error('Failed to add group expense');
    }
  };

  const handleSettle = async (fromMemberId: number, toMemberId: number, amt: number) => {
    if (!activeGroupId) return;
    try {
      await groupsApi.settle(activeGroupId, { fromMemberId, toMemberId, amount: amt });
      queryClient.invalidateQueries({ queryKey: ['group-detail', activeGroupId] });
      toast.success('Marked as settled');
    } catch {
      toast.error('Failed to settle');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <Users className="h-6 w-6 text-primary" /> Group Splits
        </h1>
        <p className="text-sm text-muted-foreground">
          Split hostel, trip, or roommate bills with simplified debts and instant UPI settle-up links.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Your Groups</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={handleCreateGroup} className="space-y-2 border-b pb-4">
              <input
                type="text"
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                placeholder="New group (e.g., Goa Trip)"
                className="w-full rounded-lg border bg-background px-3 py-2 text-sm"
              />
              <input
                type="text"
                value={memberNames}
                onChange={(e) => setMemberNames(e.target.value)}
                placeholder="Members (comma separated: Rahul, Priya)"
                className="w-full rounded-lg border bg-background px-3 py-2 text-sm"
              />
              <Button type="submit" size="sm" className="w-full">
                <Plus className="h-4 w-4" /> Create Group
              </Button>
            </form>

            <div className="space-y-2">
              {groups.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setSelectedId(g.id)}
                  className={`w-full text-left rounded-xl border p-3 transition-colors ${
                    activeGroupId === g.id ? 'border-primary bg-primary/5' : 'hover:bg-muted/50'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-sm">{g.name}</span>
                    <Badge>{g.memberCount} members</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    Total spent: {formatCurrency(g.totalSpent, 'INR')}
                  </p>
                </button>
              ))}
            </div>
          </CardContent>
        </Card>

        {detail && (
          <div className="lg:col-span-2 space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>{detail.name} — Simplified Debts</CardTitle>
                <CardDescription>Minimum transfers needed to settle all balances</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {detail.simplifiedDebts.length === 0 ? (
                  <p className="text-sm text-muted-foreground">All settled up! No pending debts.</p>
                ) : (
                  detail.simplifiedDebts.map((d, idx) => (
                    <div key={idx} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border p-3">
                      <div className="flex items-center gap-2 text-sm">
                        <span className="font-semibold">{d.fromName}</span>
                        <ArrowRight className="h-4 w-4 text-muted-foreground" />
                        <span className="font-semibold">{d.toName}</span>
                        <Badge variant="warning">{formatCurrency(d.amount, 'INR')}</Badge>
                      </div>
                      <div className="flex items-center gap-2">
                        <a
                          href={d.upiDeepLink}
                          className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-medium text-primary hover:bg-primary/10"
                        >
                          Pay via UPI <ExternalLink className="h-3 w-3" />
                        </a>
                        <Button size="sm" onClick={() => handleSettle(d.fromMemberId, d.toMemberId, d.amount)}>
                          Mark Settled
                        </Button>
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <Card>
                <CardHeader>
                  <CardTitle>Add Group Expense</CardTitle>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleAddExpense} className="space-y-3">
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Title (e.g., Dinner, Cab)"
                      className="w-full rounded-lg border bg-background px-3 py-2 text-sm"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="number"
                        step="0.01"
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        placeholder="Amount"
                        className="w-full rounded-lg border bg-background px-3 py-2 text-sm"
                      />
                      <select
                        value={splitType}
                        onChange={(e) => setSplitType(e.target.value as 'EQUAL' | 'PERCENTAGE' | 'EXACT')}
                        className="w-full rounded-lg border bg-background px-3 py-2 text-sm"
                      >
                        <option value="EQUAL">Equal Split</option>
                        <option value="PERCENTAGE">Percentage (%)</option>
                        <option value="EXACT">Exact Amount</option>
                      </select>
                    </div>
                    <select
                      value={paidBy || detail.members[0]?.id || 0}
                      onChange={(e) => setPaidBy(Number(e.target.value))}
                      className="w-full rounded-lg border bg-background px-3 py-2 text-sm"
                    >
                      {detail.members.map((m) => (
                        <option key={m.id} value={m.id}>
                          Paid by: {m.name}
                        </option>
                      ))}
                    </select>
                    {splitType !== 'EQUAL' && (
                      <div className="space-y-1.5 rounded-lg border p-2.5">
                        {detail.members.map((m) => (
                          <div key={m.id} className="flex items-center justify-between gap-2 text-xs">
                            <span>{m.name}</span>
                            <input
                              type="number"
                              step="0.01"
                              placeholder={splitType === 'PERCENTAGE' ? '%' : '₹'}
                              value={shareInputs[m.id] || ''}
                              onChange={(e) =>
                                setShareInputs((prev) => ({ ...prev, [m.id]: e.target.value }))
                              }
                              className="w-24 rounded border bg-background px-2 py-1"
                            />
                          </div>
                        ))}
                      </div>
                    )}
                    <Button type="submit" className="w-full">
                      Add Split Expense
                    </Button>
                  </form>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Members & Activity</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <form onSubmit={handleAddMember} className="flex gap-2">
                    <input
                      type="text"
                      value={newMemberName}
                      onChange={(e) => setNewMemberName(e.target.value)}
                      placeholder="Name"
                      className="flex-1 rounded-lg border bg-background px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      value={newMemberUpi}
                      onChange={(e) => setNewMemberUpi(e.target.value)}
                      placeholder="UPI ID (optional)"
                      className="flex-1 rounded-lg border bg-background px-2.5 py-1.5 text-xs"
                    />
                    <Button type="submit" size="sm">Add</Button>
                  </form>

                  <div className="space-y-2 max-h-52 overflow-y-auto text-xs">
                    {detail.activityFeed.map((a, i) => (
                      <div key={i} className="flex items-center justify-between rounded-lg bg-muted/40 px-3 py-2">
                        <span>{a.description}</span>
                        <span className="font-semibold">{formatCurrency(a.amount, 'INR')}</span>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
