import { Copy, Share2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/lib/utils';

interface UserIdCardProps {
  className?: string;
}

/** Shows the user's permanent SpendWise ID with copy / share actions. */
export function UserIdCard({ className }: UserIdCardProps) {
  const { user } = useAuth();
  if (!user?.userCode) return null;
  const code = user.userCode;
  const canShare = typeof navigator !== 'undefined' && 'share' in navigator;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      toast.success('SpendWise ID copied');
    } catch {
      toast.error('Could not copy. Please select and copy it manually.');
    }
  };

  const share = async () => {
    try {
      await navigator.share({ title: 'My SpendWise ID', text: `Add me on SpendWise with my ID: ${code}` });
    } catch {
      /* user closed the share sheet */
    }
  };

  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-2xl bg-gradient-to-br from-indigo-600 via-violet-600 to-indigo-800 p-5 text-white shadow-elevated',
        className
      )}
    >
      <div className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full bg-white/10 blur-2xl" />
      <p className="relative text-sm font-medium text-indigo-100">Your SpendWise ID</p>
      <p className="relative mt-1 break-all text-2xl font-extrabold tracking-wider tabular-nums sm:text-3xl">{code}</p>
      <p className="relative mt-2 text-xs text-indigo-100">
        Share this ID with friends so they can add you to their groups. It never changes.
      </p>
      <div className="relative mt-4 flex gap-2">
        <button
          type="button"
          onClick={copy}
          className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-white/15 text-sm font-semibold ring-1 ring-white/25 transition hover:bg-white/25"
        >
          <Copy className="h-4 w-4" /> Copy ID
        </button>
        {canShare && (
          <button
            type="button"
            onClick={share}
            className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-white text-sm font-semibold text-indigo-700 transition hover:bg-indigo-50"
          >
            <Share2 className="h-4 w-4" /> Share
          </button>
        )}
      </div>
    </div>
  );
}
