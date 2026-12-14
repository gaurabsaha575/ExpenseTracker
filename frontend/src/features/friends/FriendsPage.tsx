import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Clock, MessageCircle, Search, UserMinus, UserPlus, Users, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { friendsApi } from '@/api/endpoints';
import { cn, formatDate, getInitials } from '@/lib/utils';
import type { FriendProfilePreview } from '@/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { UserIdCard } from '@/components/common/UserIdCard';
import { FriendCard, apiMessage } from './FriendCard';

const field =
  'w-full min-w-0 rounded-xl border bg-background px-3.5 py-2.5 text-base uppercase outline-none transition focus-visible:ring-2 focus-visible:ring-ring sm:text-sm';

function Avatar({ name }: { name: string }) {
  return (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-bold text-primary">
      {getInitials(name)}
    </span>
  );
}

export function FriendsPage() {
  const queryClient = useQueryClient();
  const [code, setCode] = useState('');
  const [found, setFound] = useState<FriendProfilePreview | null>(null);
  const [searching, setSearching] = useState(false);

  const { data } = useQuery({ queryKey: ['friends'], queryFn: friendsApi.overview, refetchInterval: 15000 });
  const friends = data?.friends ?? [];
  const incoming = data?.incoming ?? [];
  const outgoing = data?.outgoing ?? [];

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['friends'] });

  const find = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    setSearching(true);
    try {
      setFound(await friendsApi.preview(code.trim()));
    } catch (err) {
      setFound(null);
      toast.error(apiMessage(err, 'No SpendWise user found with that ID'));
    } finally {
      setSearching(false);
    }
  };

  const respond = async (id: number, accept: boolean) => {
    try {
      if (accept) await friendsApi.accept(id);
      else await friendsApi.decline(id);
      toast.success(accept ? 'Friend added' : 'Request declined');
      refresh();
    } catch (err) {
      toast.error(apiMessage(err, 'Something went wrong'));
    }
  };

  const remove = async (id: number, name: string, isFriend: boolean) => {
    if (isFriend && !window.confirm(`Remove ${name} from your friends?`)) return;
    try {
      await friendsApi.remove(id);
      refresh();
      toast.success(isFriend ? 'Friend removed' : 'Request cancelled');
    } catch (err) {
      toast.error(apiMessage(err, 'Something went wrong'));
    }
  };

  return (
    <div className="min-w-0 space-y-5 sm:space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
          <UserPlus className="h-6 w-6 text-primary" /> Friends
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Connect with friends once, then add them to trip groups and split bills in a tap.
        </p>
      </div>

      <div className="grid min-w-0 grid-cols-1 gap-5 lg:grid-cols-[360px_minmax(0,1fr)] lg:gap-6">
        <div className="min-w-0 space-y-5 lg:sticky lg:top-24 lg:self-start">
          <UserIdCard />
        </div>

        <div className="min-w-0 space-y-5 sm:space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Add a friend</CardTitle>
              <CardDescription>Type the SpendWise ID your friend shared with you.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <form onSubmit={find} className="flex gap-2">
                <input
                  type="text"
                  value={code}
                  onChange={(e) => {
                    setCode(e.target.value);
                    setFound(null);
                  }}
                  placeholder="SWID-XXXXXX"
                  autoCapitalize="characters"
                  className={field}
                />
                <Button type="submit" variant="outline" className="shrink-0" isLoading={searching}>
                  <Search className="h-4 w-4" /> Find
                </Button>
              </form>
              {found && <FriendCard profile={found} onChanged={setFound} />}
            </CardContent>
          </Card>

          {incoming.length > 0 && (
            <Card className="border-primary/40">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  Friend requests <Badge>{incoming.length}</Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {incoming.map((r) => (
                  <div key={r.id} className="flex flex-col gap-3 rounded-xl bg-muted/40 p-3 sm:flex-row sm:items-center">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <Avatar name={r.fullName} />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{r.fullName}</p>
                        <p className="text-xs tabular-nums text-muted-foreground">
                          {r.userCode} · {formatDate(r.createdAt)}
                        </p>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <Button size="sm" className="flex-1 sm:flex-none" onClick={() => respond(r.id, true)}>
                        <Check className="h-4 w-4" /> Accept
                      </Button>
                      <Button size="sm" variant="outline" className="flex-1 sm:flex-none" onClick={() => respond(r.id, false)}>
                        <X className="h-4 w-4" /> Decline
                      </Button>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Users className="h-5 w-5 text-primary" /> Your friends <Badge>{friends.length}</Badge>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {friends.length === 0 ? (
                <p className="rounded-xl bg-muted/40 p-4 text-sm text-muted-foreground">
                  No friends yet. Share your ID or invite link on WhatsApp, or add a friend above.
                </p>
              ) : (
                <ul className="space-y-2">
                  {friends.map((f) => (
                    <li key={f.friendshipId} className="flex items-center gap-3 rounded-xl bg-muted/40 px-3 py-2.5">
                      <Avatar name={f.fullName} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">{f.fullName}</p>
                        <p className="truncate text-xs tabular-nums text-muted-foreground">{f.userCode}</p>
                      </div>
                      <Link
                        to="/groups"
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-primary hover:bg-primary/10"
                      >
                        <MessageCircle className="h-4 w-4" /> <span className="hidden sm:inline">Add to group</span>
                      </Link>
                      <button
                        type="button"
                        aria-label={`Remove ${f.fullName}`}
                        onClick={() => remove(f.friendshipId, f.fullName, true)}
                        className="rounded-lg p-2 text-muted-foreground transition hover:bg-destructive/10 hover:text-destructive"
                      >
                        <UserMinus className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          {outgoing.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Waiting for a reply</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {outgoing.map((r) => (
                  <div key={r.id} className={cn('flex items-center gap-3 rounded-xl bg-muted/40 px-3 py-2.5')}>
                    <Avatar name={r.fullName} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{r.fullName}</p>
                      <p className="flex items-center gap-1 text-xs text-muted-foreground">
                        <Clock className="h-3 w-3" /> Request sent {formatDate(r.createdAt)}
                      </p>
                    </div>
                    <Button size="sm" variant="outline" onClick={() => remove(r.id, r.fullName, false)}>
                      Cancel
                    </Button>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
