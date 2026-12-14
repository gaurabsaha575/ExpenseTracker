import { Copy, UserPlus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuth } from '@/context/AuthContext';

/** Compact "your ID" chip for page headers. */
export function IdPill() {
  const { user } = useAuth();
  if (!user?.userCode) return null;
  const code = user.userCode;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      toast.success('SpendWise ID copied');
    } catch {
      toast.error('Could not copy');
    }
  };

  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={copy}
        className="inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1.5 text-xs font-semibold tabular-nums shadow-sm transition hover:bg-muted"
        aria-label={`Copy your SpendWise ID ${code}`}
      >
        <span className="text-muted-foreground">Your ID</span> {code} <Copy className="h-3.5 w-3.5 text-primary" />
      </button>
      <Link
        to="/friends"
        className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary transition hover:bg-primary/15"
      >
        <UserPlus className="h-3.5 w-3.5" /> Invite friends
      </Link>
    </div>
  );
}
