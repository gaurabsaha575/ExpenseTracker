import { useState } from 'react';
import { isAxiosError } from 'axios';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, ExternalLink, Plus, Receipt, Search, UserPlus, Users, X } from 'lucide-react';
import { toast } from 'sonner';
import { friendsApi, groupsApi } from '@/api/endpoints';
import { useAuth } from '@/context/AuthContext';
import { cn, formatCurrency, formatDate, getInitials } from '@/lib/utils';
import type { GroupDebt, SplitGroupDetail } from '@/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { UserIdCard } from '@/components/common/UserIdCard';

type SplitType = 'EQUAL' | 'PERCENTAGE' | 'EXACT' | 'SHARES';

const SPLIT_OPTIONS: { value: SplitType; label: string; hint: string }[] = [
  { value: 'EQUAL', label: 'Equal', hint: 'Everyone selected pays the same amount.' },
  { value: 'EXACT', label: 'Exact', hint: 'Type the exact amount each person owes.' },
  { value: 'PERCENTAGE', label: 'Percent', hint: 'Percentages must add up to 100.' },
  { value: 'SHARES', label: 'Shares', hint: 'Use shares, e.g. 2 for two nights and 1 for one night.' },
];

const field =
  'w-full min-w-0 rounded-xl border bg-background px-3.5 py-2.5 text-base outline-none transition focus-visible:ring-2 focus-visible:ring-ring sm:text-sm';

function errorMessage(err: unknown, fallback: string) {
  if (isAxiosError(err)) {
    const msg = (err.response?.data as { message?: string } | undefined)?.message;
    if (msg) return msg;
  }
  return fallback;
}

interface FriendPreview {
  userCode: string;
  fullName: string;
}

export function GroupsPage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const currency = user?.currency ?? 'INR';
  const money = (n: number) => formatCurrency(n, currency);

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  // create group
  const [groupName, setGroupName] = useState('');
  const [friendCode, setFriendCode] = useState('');
  const [pendingFriends, setPendingFriends] = useState<FriendPreview[]>([]);
  const [guestNames, setGuestNames] = useState('');
  const [busy, setBusy] = useState(false);

  // add member
  const [memberCode, setMemberCode] = useState('');
  const [memberPreview, setMemberPreview] = useState<FriendPreview | null>(null);
  const [guestMode, setGuestMode] = useState(false);
  const [guestName, setGuestName] = useState('');
  const [guestUpi, setGuestUpi] = useState('');

  // expense form
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [paidBy, setPaidBy] = useState<number>(0);
  const [splitType, setSplitType] = useState<SplitType>('EQUAL');
  const [shareInputs, setShareInputs] = useState<Record<number, string>>({});
  const [participants, setParticipants] = useState<number[] | null>(null);

  const { data: groups = [] } = useQuery({ queryKey: ['groups'], queryFn: groupsApi.list });
  const { data: friendsData } = useQuery({ queryKey: ['friends'], queryFn: friendsApi.overview });
  const friendList = friendsData?.friends ?? [];
  const activeGroupId = selectedId ?? groups[0]?.id ?? null;

  const { data: detail } = useQuery({
    queryKey: ['group-detail', activeGroupId],
    queryFn: () => groupsApi.detail(activeGroupId!),
    enabled: Boolean(activeGroupId),
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['group-detail', activeGroupId] });
    queryClient.invalidateQueries({ queryKey: ['groups'] });
    queryClient.invalidateQueries({ queryKey: ['notifications'] });
  };

  // ------------------------------------------------------------- create group
  const findFriend = async (code: string): Promise<FriendPreview | null> => {
    try {
      return await groupsApi.lookup(code.trim());
    } catch (err) {
      toast.error(errorMessage(err, 'No SpendWise user found with that ID'));
      return null;
    }
  };

  const addPendingFriend = async () => {
    if (!friendCode.trim()) return;
    const found = await findFriend(friendCode);
    if (!found) return;
    if (found.userCode === user?.userCode) {
      toast.info('You are added to the group automatically');
    } else if (!pendingFriends.some((f) => f.userCode === found.userCode)) {
      setPendingFriends((prev) => [...prev, found]);
    }
    setFriendCode('');
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupName.trim()) return;
    setBusy(true);
    try {
      const guests = guestNames
        .split(',')
        .map((n) => n.trim())
        .filter(Boolean)
        .map((name) => ({ name }));
      const created = await groupsApi.create({
        name: groupName.trim(),
        members: [...pendingFriends.map((f) => ({ userCode: f.userCode })), ...guests],
      });
      setGroupName('');
      setGuestNames('');
      setPendingFriends([]);
      setShowCreate(false);
      setSelectedId(created.id);
      queryClient.invalidateQueries({ queryKey: ['groups'] });
      toast.success(`Group "${created.name}" created`);
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to create group'));
    } finally {
      setBusy(false);
    }
  };

  // --------------------------------------------------------------- add member
  const handleFindMember = async () => {
    if (!memberCode.trim()) return;
    setMemberPreview(await findFriend(memberCode));
  };

  const handleAddMember = async (payload: { userCode?: string; name?: string; upiId?: string }) => {
    if (!activeGroupId) return;
    setBusy(true);
    try {
      await groupsApi.addMember(activeGroupId, payload);
      setMemberCode('');
      setMemberPreview(null);
      setGuestName('');
      setGuestUpi('');
      refresh();
      toast.success('Member added');
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to add member'));
    } finally {
      setBusy(false);
    }
  };

  // ------------------------------------------------------------------ expense
  const total = parseFloat(amount) || 0;
  const members = detail?.members ?? [];
  const selectedParticipants = participants ?? members.map((m) => m.id);
  const inputValue = (id: number) => parseFloat(shareInputs[id] || '0') || 0;
  const inputSum = members.reduce((s, m) => s + inputValue(m.id), 0);

  const previewShare = (id: number): number => {
    if (splitType === 'EQUAL') return selectedParticipants.includes(id) && selectedParticipants.length ? total / selectedParticipants.length : 0;
    if (splitType === 'EXACT') return inputValue(id);
    if (splitType === 'PERCENTAGE') return (total * inputValue(id)) / 100;
    return inputSum > 0 ? (total * inputValue(id)) / inputSum : 0;
  };

  let splitProblem: string | null = null;
  if (total > 0) {
    if (splitType === 'EQUAL' && selectedParticipants.length === 0) splitProblem = 'Select at least one person.';
    if (splitType === 'PERCENTAGE' && Math.abs(inputSum - 100) > 0.01) splitProblem = `Percentages add up to ${inputSum.toFixed(1)} of 100.`;
    if (splitType === 'EXACT' && Math.abs(inputSum - total) > 0.01)
      splitProblem = `${money(Math.abs(total - inputSum))} ${inputSum < total ? 'still to assign' : 'too much assigned'}.`;
    if (splitType === 'SHARES' && inputSum <= 0) splitProblem = 'Enter at least one share.';
  }
  const canSubmit = Boolean(title.trim()) && total > 0 && !splitProblem && !busy;

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGroupId || !detail || !canSubmit) return;
    const payerId = paidBy || detail.currentMemberId || detail.members[0]?.id;
    if (!payerId) return;

    const shares =
      splitType === 'EQUAL'
        ? undefined
        : detail.members.filter((m) => inputValue(m.id) > 0).map((m) => ({ memberId: m.id, value: inputValue(m.id) }));
    const partial = splitType === 'EQUAL' && participants !== null && participants.length < members.length;

    setBusy(true);
    try {
      await groupsApi.addExpense(activeGroupId, {
        paidByMemberId: payerId,
        title: title.trim(),
        amount: total,
        splitType,
        expenseDate: new Date().toISOString().slice(0, 10),
        shares,
        participantIds: partial ? participants! : undefined,
      });
      setTitle('');
      setAmount('');
      setShareInputs({});
      setParticipants(null);
      refresh();
      toast.success('Expense added and split');
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to add group expense'));
    } finally {
      setBusy(false);
    }
  };

  const handleSettle = async (d: GroupDebt) => {
    if (!activeGroupId) return;
    const ok = window.confirm(`Record that ${d.fromName} paid ${money(d.amount)} to ${d.toName}?`);
    if (!ok) return;
    try {
      await groupsApi.settle(activeGroupId, { fromMemberId: d.fromMemberId, toMemberId: d.toMemberId, amount: d.amount });
      refresh();
      toast.success('Payment recorded');
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to record payment'));
    }
  };

  const toggleFriend = (f: FriendPreview) =>
    setPendingFriends((prev) => (prev.some((x) => x.userCode === f.userCode) ? prev.filter((x) => x.userCode !== f.userCode) : [...prev, f]));

  const toggleParticipant = (id: number) => {
    const current = participants ?? members.map((m) => m.id);
    setParticipants(current.includes(id) ? current.filter((x) => x !== id) : [...current, id]);
  };

  const me = detail?.currentMemberId ?? null;
  const myDebts = detail?.simplifiedDebts.filter((d) => d.fromMemberId === me || d.toMemberId === me) ?? [];
  const otherDebts = detail?.simplifiedDebts.filter((d) => d.fromMemberId !== me && d.toMemberId !== me) ?? [];
  const hint = SPLIT_OPTIONS.find((o) => o.value === splitType)?.hint;

  return (
    <div className="min-w-0 space-y-5 sm:space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
          <Users className="h-6 w-6 text-primary" /> Group Splits
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Add friends with their SpendWise ID. Everyone sees what they owe, who to pay, and how much.
        </p>
      </div>

      <div className="grid min-w-0 grid-cols-1 gap-5 lg:grid-cols-[340px_minmax(0,1fr)] lg:gap-6">
        {/* ------------------------------------------------ left column */}
        <div className="min-w-0 space-y-5 lg:sticky lg:top-24 lg:self-start">
          <UserIdCard />

          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <CardTitle>Your groups</CardTitle>
              <Button size="sm" variant={showCreate ? 'outline' : 'default'} onClick={() => setShowCreate((v) => !v)}>
                {showCreate ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                {showCreate ? 'Close' : 'New'}
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              {showCreate && (
                <form onSubmit={handleCreateGroup} className="space-y-3 rounded-2xl bg-muted/40 p-3.5">
                  <input
                    type="text"
                    value={groupName}
                    onChange={(e) => setGroupName(e.target.value)}
                    placeholder="Group name (e.g. Goa Trip)"
                    className={field}
                  />
                  <div>
                    <p className="mb-1.5 text-xs font-medium text-muted-foreground">Add friends by SpendWise ID</p>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={friendCode}
                        onChange={(e) => setFriendCode(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addPendingFriend();
                          }
                        }}
                        placeholder="SWID-XXXXXX"
                        autoCapitalize="characters"
                        className={cn(field, 'uppercase')}
                      />
                      <Button type="button" variant="outline" onClick={addPendingFriend} className="shrink-0">
                        Add
                      </Button>
                    </div>
                    {pendingFriends.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {pendingFriends.map((f) => (
                          <span key={f.userCode} className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 py-1 pl-3 pr-1.5 text-xs font-medium text-primary">
                            {f.fullName}
                            <button
                              type="button"
                              aria-label={`Remove ${f.fullName}`}
                              onClick={() => setPendingFriends((prev) => prev.filter((x) => x.userCode !== f.userCode))}
                              className="rounded-full p-0.5 hover:bg-primary/20"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  {friendList.length > 0 && (
                    <div>
                      <p className="mb-1.5 text-xs font-medium text-muted-foreground">Or pick from your friends</p>
                      <div className="flex flex-wrap gap-2">
                        {friendList.map((f) => {
                          const on = pendingFriends.some((x) => x.userCode === f.userCode);
                          return (
                            <button
                              key={f.userId}
                              type="button"
                              aria-pressed={on}
                              onClick={() => toggleFriend({ userCode: f.userCode, fullName: f.fullName })}
                              className={cn(
                                'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition',
                                on ? 'border-primary bg-primary/10 text-primary' : 'bg-background text-muted-foreground'
                              )}
                            >
                              {on && <Check className="h-3 w-3" />} {f.fullName}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                  <div>
                    <p className="mb-1.5 text-xs font-medium text-muted-foreground">Friends without an account (optional)</p>
                    <input
                      type="text"
                      value={guestNames}
                      onChange={(e) => setGuestNames(e.target.value)}
                      placeholder="Names, comma separated"
                      className={field}
                    />
                  </div>
                  <Button type="submit" className="w-full" isLoading={busy}>
                    Create group
                  </Button>
                </form>
              )}

              {groups.length === 0 && !showCreate ? (
                <p className="rounded-xl bg-muted/40 p-4 text-sm text-muted-foreground">
                  No groups yet. Tap <span className="font-semibold text-foreground">New</span> to create one, or ask a friend to add you with your ID.
                </p>
              ) : (
                <div className="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-1 lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0">
                  {groups.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setSelectedId(g.id)}
                      className={cn(
                        'min-w-[210px] shrink-0 snap-start rounded-2xl border p-3.5 text-left transition lg:min-w-0',
                        activeGroupId === g.id ? 'border-primary bg-primary/5 shadow-glow' : 'hover:bg-muted/50'
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="truncate text-sm font-semibold">{g.name}</span>
                        <Badge>{g.memberCount}</Badge>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {money(g.totalSpent)} spent{g.owner ? '' : ' · shared with you'}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* ----------------------------------------------- right column */}
        {detail && (
          <div className="min-w-0 space-y-5 sm:space-y-6">
            <BalanceHero detail={detail} money={money} />

            <Card>
              <CardHeader>
                <CardTitle>Who pays whom</CardTitle>
                <CardDescription>Fewest possible payments to settle everything in {detail.name}.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {detail.simplifiedDebts.length === 0 ? (
                  <p className="rounded-xl bg-emerald-500/10 p-4 text-sm font-medium text-emerald-700 dark:text-emerald-300">
                    All settled up. Nobody owes anything.
                  </p>
                ) : (
                  <>
                    {myDebts.map((d, i) => (
                      <DebtRow key={`m${i}`} debt={d} meId={me} money={money} onSettle={() => handleSettle(d)} />
                    ))}
                    {otherDebts.length > 0 && (
                      <p className="pt-1 text-xs font-medium text-muted-foreground">Between other members</p>
                    )}
                    {otherDebts.map((d, i) => (
                      <DebtRow key={`o${i}`} debt={d} meId={me} money={money} onSettle={() => handleSettle(d)} />
                    ))}
                  </>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Add an expense</CardTitle>
                <CardDescription>Anyone in the group can add an expense, whoever paid.</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleAddExpense} className="space-y-4">
                  <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="What was it for? (Dinner, Cab, Hotel)" className={field} />
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <input
                      type="number"
                      inputMode="decimal"
                      step="0.01"
                      min="0"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      placeholder="Total amount"
                      className={field}
                    />
                    <select value={paidBy || me || detail.members[0]?.id || 0} onChange={(e) => setPaidBy(Number(e.target.value))} className={field} aria-label="Paid by">
                      {detail.members.map((m) => (
                        <option key={m.id} value={m.id}>
                          Paid by {m.you ? 'you' : m.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <div className="grid grid-cols-4 gap-1 rounded-xl bg-muted/60 p-1" role="tablist" aria-label="Split type">
                      {SPLIT_OPTIONS.map((o) => (
                        <button
                          key={o.value}
                          type="button"
                          role="tab"
                          aria-selected={splitType === o.value}
                          onClick={() => setSplitType(o.value)}
                          className={cn(
                            'rounded-lg px-1 py-2 text-xs font-semibold transition sm:text-sm',
                            splitType === o.value ? 'bg-background text-primary shadow-sm' : 'text-muted-foreground hover:text-foreground'
                          )}
                        >
                          {o.label}
                        </button>
                      ))}
                    </div>
                    <p className="mt-2 text-xs text-muted-foreground">{hint}</p>
                  </div>

                  {splitType === 'EQUAL' ? (
                    <div>
                      <div className="mb-2 flex items-center justify-between">
                        <p className="text-xs font-medium text-muted-foreground">Who shares this?</p>
                        <button type="button" className="text-xs font-semibold text-primary" onClick={() => setParticipants(null)}>
                          Select all
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {detail.members.map((m) => {
                          const on = selectedParticipants.includes(m.id);
                          return (
                            <button
                              key={m.id}
                              type="button"
                              aria-pressed={on}
                              onClick={() => toggleParticipant(m.id)}
                              className={cn(
                                'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition',
                                on ? 'border-primary bg-primary/10 text-primary' : 'text-muted-foreground'
                              )}
                            >
                              {on && <Check className="h-3.5 w-3.5" />}
                              {m.you ? 'You' : m.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2 rounded-2xl border p-3">
                      {detail.members.map((m) => (
                        <div key={m.id} className="flex items-center gap-3">
                          <span className="min-w-0 flex-1 truncate text-sm">{m.you ? 'You' : m.name}</span>
                          <span className="w-20 text-right text-xs tabular-nums text-muted-foreground">{total > 0 ? money(previewShare(m.id)) : ''}</span>
                          <input
                            type="number"
                            inputMode="decimal"
                            step="0.01"
                            min="0"
                            aria-label={`${m.name} value`}
                            placeholder={splitType === 'PERCENTAGE' ? '%' : splitType === 'SHARES' ? 'Shares' : currency}
                            value={shareInputs[m.id] || ''}
                            onChange={(e) => setShareInputs((prev) => ({ ...prev, [m.id]: e.target.value }))}
                            className="w-24 rounded-lg border bg-background px-2.5 py-2 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
                          />
                        </div>
                      ))}
                    </div>
                  )}

                  {total > 0 && (
                    <div className={cn('rounded-xl px-3.5 py-2.5 text-sm', splitProblem ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300' : 'bg-primary/5 text-foreground')}>
                      {splitProblem ??
                        (splitType === 'EQUAL'
                          ? `${money(total / Math.max(selectedParticipants.length, 1))} each for ${selectedParticipants.length} ${selectedParticipants.length === 1 ? 'person' : 'people'}.`
                          : 'Looks good. The split adds up to the total.')}
                    </div>
                  )}

                  <Button type="submit" className="w-full" disabled={!canSubmit} isLoading={busy}>
                    <Receipt className="h-4 w-4" /> Add and split
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Members</CardTitle>
                <CardDescription>
                  Created by {detail.ownerName}. {detail.owner ? 'You can add more friends below.' : 'Only the creator can add people.'}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {detail.owner && (
                  <div className="space-y-3 rounded-2xl bg-muted/40 p-3.5">
                    {guestMode ? (
                      <div className="space-y-2">
                        <input type="text" value={guestName} onChange={(e) => setGuestName(e.target.value)} placeholder="Friend's name" className={field} />
                        <input type="text" value={guestUpi} onChange={(e) => setGuestUpi(e.target.value)} placeholder="UPI ID (optional)" className={field} />
                        <Button
                          type="button"
                          className="w-full"
                          disabled={!guestName.trim() || busy}
                          onClick={() => handleAddMember({ name: guestName.trim(), upiId: guestUpi.trim() || undefined })}
                        >
                          <UserPlus className="h-4 w-4" /> Add without account
                        </Button>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={memberCode}
                            onChange={(e) => {
                              setMemberCode(e.target.value);
                              setMemberPreview(null);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleFindMember();
                              }
                            }}
                            placeholder="SWID-XXXXXX"
                            autoCapitalize="characters"
                            className={cn(field, 'uppercase')}
                          />
                          <Button type="button" variant="outline" className="shrink-0" onClick={handleFindMember}>
                            <Search className="h-4 w-4" /> Find
                          </Button>
                        </div>
                        {memberPreview && (
                          <div className="flex items-center gap-3 rounded-xl bg-background p-3 ring-1 ring-primary/30">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-bold text-primary">
                              {getInitials(memberPreview.fullName)}
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-semibold">{memberPreview.fullName}</p>
                              <p className="text-xs text-muted-foreground">{memberPreview.userCode}</p>
                            </div>
                            <Button type="button" size="sm" disabled={busy} onClick={() => handleAddMember({ userCode: memberPreview.userCode })}>
                              Add
                            </Button>
                          </div>
                        )}
                      </div>
                    )}
                    {!guestMode && detail && friendList.filter((f) => !detail.members.some((m) => m.userCode === f.userCode)).length > 0 && (
                      <div>
                        <p className="mb-1.5 text-xs font-medium text-muted-foreground">Add from your friends</p>
                        <div className="flex flex-wrap gap-2">
                          {friendList
                            .filter((f) => !detail.members.some((m) => m.userCode === f.userCode))
                            .map((f) => (
                              <button
                                key={f.userId}
                                type="button"
                                disabled={busy}
                                onClick={() => handleAddMember({ userCode: f.userCode })}
                                className="inline-flex items-center gap-1.5 rounded-full border bg-background px-3 py-1.5 text-xs font-medium transition hover:border-primary hover:text-primary"
                              >
                                <Plus className="h-3 w-3" /> {f.fullName}
                              </button>
                            ))}
                        </div>
                      </div>
                    )}
                    <button type="button" className="text-xs font-semibold text-primary" onClick={() => setGuestMode((v) => !v)}>
                      {guestMode ? 'Add by SpendWise ID instead' : 'Friend has no account? Add by name'}
                    </button>
                  </div>
                )}

                <ul className="space-y-2">
                  {detail.members.map((m) => (
                    <li key={m.id} className="flex items-center gap-3 rounded-xl bg-muted/40 px-3 py-2.5">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-bold text-primary">
                        {getInitials(m.name)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-2 truncate text-sm font-semibold">
                          {m.name}
                          {m.you && <Badge>You</Badge>}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {m.linked ? m.userCode : 'No account'}
                          {m.upiId ? ` · ${m.upiId}` : ''}
                        </p>
                      </div>
                      <span
                        className={cn(
                          'shrink-0 text-right text-xs font-semibold tabular-nums',
                          m.netBalance > 0.005 && 'text-emerald-600 dark:text-emerald-400',
                          m.netBalance < -0.005 && 'text-rose-600 dark:text-rose-400',
                          Math.abs(m.netBalance) <= 0.005 && 'text-muted-foreground'
                        )}
                      >
                        {m.netBalance > 0.005 ? `gets back ${money(m.netBalance)}` : m.netBalance < -0.005 ? `owes ${money(-m.netBalance)}` : 'settled'}
                      </span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Activity</CardTitle>
              </CardHeader>
              <CardContent>
                {detail.activityFeed.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No expenses yet. Add the first one above.</p>
                ) : (
                  <ul className="max-h-96 space-y-2 overflow-y-auto pr-1">
                    {detail.activityFeed.map((a, i) => (
                      <li key={i} className="flex items-start gap-3 rounded-xl bg-muted/40 px-3 py-2.5">
                        <span
                          className={cn(
                            'mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full',
                            a.type === 'SETTLEMENT' ? 'bg-emerald-500/15 text-emerald-600' : 'bg-primary/15 text-primary'
                          )}
                        >
                          {a.type === 'SETTLEMENT' ? <Check className="h-4 w-4" /> : <Receipt className="h-4 w-4" />}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="break-words text-sm font-medium">{a.description}</p>
                          <p className="text-xs text-muted-foreground">
                            {formatDate(a.timestamp)}
                            {a.type === 'EXPENSE' && (a.yourShare && a.yourShare > 0 ? ` · your share ${money(a.yourShare)}` : ' · not in your share')}
                          </p>
                        </div>
                        <span className="shrink-0 text-sm font-semibold tabular-nums">{money(a.amount)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}

function BalanceHero({ detail, money }: { detail: SplitGroupDetail; money: (n: number) => string }) {
  const settled = detail.youOwe < 0.01 && detail.youAreOwed < 0.01;
  return (
    <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-600 via-violet-600 to-indigo-800 p-5 text-white shadow-elevated sm:p-6">
      <div className="pointer-events-none absolute -right-12 -top-16 h-52 w-52 rounded-full bg-white/10 blur-3xl" />
      <p className="relative text-sm font-medium text-indigo-100">{detail.name}</p>
      {settled ? (
        <p className="relative mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl">You are all settled up</p>
      ) : (
        <div className="relative mt-3 grid grid-cols-2 gap-3">
          <div className="rounded-2xl bg-white/12 p-3.5 ring-1 ring-white/15">
            <p className="text-xs text-indigo-100">You owe</p>
            <p className="mt-0.5 break-words text-xl font-extrabold tabular-nums sm:text-2xl">{money(detail.youOwe)}</p>
          </div>
          <div className="rounded-2xl bg-white/12 p-3.5 ring-1 ring-white/15">
            <p className="text-xs text-indigo-100">You are owed</p>
            <p className="mt-0.5 break-words text-xl font-extrabold tabular-nums sm:text-2xl">{money(detail.youAreOwed)}</p>
          </div>
        </div>
      )}
      <p className="relative mt-3 text-xs text-indigo-100">
        {detail.members.length} members. Balances update automatically after every expense and payment.
      </p>
    </div>
  );
}

function DebtRow({
  debt,
  meId,
  money,
  onSettle,
}: {
  debt: GroupDebt;
  meId: number | null;
  money: (n: number) => string;
  onSettle: () => void;
}) {
  const iPay = debt.fromMemberId === meId;
  const iReceive = debt.toMemberId === meId;
  return (
    <div
      className={cn(
        'rounded-2xl border p-3.5 sm:p-4',
        iPay && 'border-rose-300/60 bg-rose-500/5',
        iReceive && 'border-emerald-300/60 bg-emerald-500/5'
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="break-words text-sm font-semibold">
            {iPay ? `You pay ${debt.toName}` : iReceive ? `${debt.fromName} pays you` : `${debt.fromName} pays ${debt.toName}`}
          </p>
          {iPay && (
            <p className="mt-0.5 truncate text-xs text-muted-foreground">
              {debt.toUpiId ? `UPI: ${debt.toUpiId}` : `No UPI ID saved for ${debt.toName}. Pay in cash and tap "I've paid".`}
            </p>
          )}
        </div>
        <p
          className={cn(
            'shrink-0 text-lg font-bold tabular-nums',
            iPay && 'text-rose-600 dark:text-rose-400',
            iReceive && 'text-emerald-600 dark:text-emerald-400'
          )}
        >
          {money(debt.amount)}
        </p>
      </div>
      {(iPay || iReceive) && (
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          {iPay && debt.upiDeepLink && (
            <a
              href={debt.upiDeepLink}
              className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-primary text-sm font-semibold text-primary-foreground shadow-glow"
            >
              Pay via UPI <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
          <Button type="button" variant="outline" className="flex-1" onClick={onSettle}>
            {iPay ? "I've paid" : 'Mark as received'}
          </Button>
        </div>
      )}
    </div>
  );
}
