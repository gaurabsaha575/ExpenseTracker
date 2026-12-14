import { Check, Clock, UserPlus, Users } from 'lucide-react';
import { isAxiosError } from 'axios';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { friendsApi } from '@/api/endpoints';
import { getInitials } from '@/lib/utils';
import type { FriendProfilePreview } from '@/types';
import { Button } from '@/components/ui/Button';

export function apiMessage(err: unknown, fallback: string) {
  if (isAxiosError(err)) {
    const msg = (err.response?.data as { message?: string } | undefined)?.message;
    if (msg) return msg;
  }
  return fallback;
}

/** Profile preview with the right action for how the two people are related. */
export function FriendCard({
  profile,
  onChanged,
}: {
  profile: FriendProfilePreview;
  onChanged?: (next: FriendProfilePreview | null) => void;
}) {
  const queryClient = useQueryClient();

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['friends'] });

  const send = async () => {
    try {
      const next = await friendsApi.request(profile.userCode);
      toast.success(next.relation === 'FRIENDS' ? `You and ${profile.fullName} are now friends` : 'Friend request sent');
      refresh();
      onChanged?.(next);
    } catch (err) {
      toast.error(apiMessage(err, 'Could not send the request'));
    }
  };

  const accept = async () => {
    if (!profile.requestId) return;
    try {
      await friendsApi.accept(profile.requestId);
      toast.success(`You and ${profile.fullName} are now friends`);
      refresh();
      onChanged?.({ ...profile, relation: 'FRIENDS' });
    } catch (err) {
      toast.error(apiMessage(err, 'Could not accept the request'));
    }
  };

  return (
    <div className="flex flex-col gap-4 rounded-2xl bg-background p-4 ring-1 ring-primary/25 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary/15 text-sm font-bold text-primary">
          {getInitials(profile.fullName)}
        </span>
        <div className="min-w-0">
          <p className="truncate text-base font-semibold">{profile.fullName}</p>
          <p className="text-xs tabular-nums text-muted-foreground">{profile.userCode}</p>
        </div>
      </div>
      <div className="sm:w-48">
        {profile.relation === 'NONE' && (
          <Button className="w-full" onClick={send}>
            <UserPlus className="h-4 w-4" /> Send friend request
          </Button>
        )}
        {profile.relation === 'REQUEST_RECEIVED' && (
          <Button className="w-full" onClick={accept}>
            <Check className="h-4 w-4" /> Accept request
          </Button>
        )}
        {profile.relation === 'REQUEST_SENT' && (
          <p className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-muted px-3 py-2.5 text-sm font-medium text-muted-foreground">
            <Clock className="h-4 w-4" /> Request sent
          </p>
        )}
        {profile.relation === 'FRIENDS' && (
          <p className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500/10 px-3 py-2.5 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
            <Users className="h-4 w-4" /> Friends
          </p>
        )}
        {profile.relation === 'SELF' && (
          <p className="rounded-xl bg-muted px-3 py-2.5 text-center text-sm font-medium text-muted-foreground">This is you</p>
        )}
      </div>
    </div>
  );
}
