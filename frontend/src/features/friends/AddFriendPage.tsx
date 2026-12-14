import { useQuery } from '@tanstack/react-query';
import { UserPlus } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { friendsApi } from '@/api/endpoints';
import { Card, CardContent } from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/Skeleton';
import { FriendCard } from './FriendCard';
import { useState } from 'react';
import type { FriendProfilePreview } from '@/types';

/** Landing page for invite links: /add-friend/SWID-XXXXXX */
export function AddFriendPage() {
  const { code = '' } = useParams();
  const [override, setOverride] = useState<FriendProfilePreview | null>(null);
  const { data, isLoading, isError } = useQuery({
    queryKey: ['friend-preview', code],
    queryFn: () => friendsApi.preview(code),
    retry: false,
  });
  const profile = override ?? data;

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <div className="text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
          <UserPlus className="h-7 w-7" />
        </span>
        <h1 className="mt-3 text-2xl font-bold tracking-tight">Friend invite</h1>
        <p className="mt-1 text-sm text-muted-foreground">Connect to split trip expenses and chat in groups.</p>
      </div>

      <Card>
        <CardContent className="p-4 sm:p-5">
          {isLoading && <Skeleton className="h-20 w-full" />}
          {isError && (
            <p className="rounded-xl bg-destructive/10 p-4 text-sm font-medium text-destructive">
              This invite link is not valid. Ask your friend to send their SpendWise ID again.
            </p>
          )}
          {profile && <FriendCard profile={profile} onChanged={(next) => next && setOverride(next)} />}
        </CardContent>
      </Card>

      <p className="text-center text-sm">
        <Link to="/friends" className="font-semibold text-primary">
          Go to your friends
        </Link>
      </p>
    </div>
  );
}
