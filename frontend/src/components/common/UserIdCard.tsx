import { Copy, Link2, MessageCircle, Share2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/lib/utils';
import { inviteLink, inviteMessage, whatsappShareUrl } from '@/lib/invite';

interface UserIdCardProps {
  className?: string;
}

async function copyText(text: string, done: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(done);
  } catch {
    toast.error('Could not copy. Please select and copy it manually.');
  }
}

/** Shows the user's permanent SpendWise ID with copy, invite-link and WhatsApp actions. */
export function UserIdCard({ className }: UserIdCardProps) {
  const { user } = useAuth();
  if (!user?.userCode) return null;
  const code = user.userCode;
  const canShare = typeof navigator !== 'undefined' && 'share' in navigator;

  const share = async () => {
    try {
      await navigator.share({ title: 'Add me on SpendWise', text: inviteMessage(code), url: inviteLink(code) });
    } catch {
      /* user closed the share sheet */
    }
  };

  const btn =
    'inline-flex h-10 items-center justify-center gap-2 rounded-xl px-3 text-sm font-semibold transition';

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
        Friends use this ID, or your invite link, to send you a friend request. It never changes.
      </p>
      <div className="relative mt-4 grid grid-cols-2 gap-2">
        <a
          href={whatsappShareUrl(code)}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(btn, 'col-span-2 bg-[#25D366] text-white hover:bg-[#1fb957]')}
        >
          <MessageCircle className="h-4 w-4" /> Invite on WhatsApp
        </a>
        <button type="button" onClick={() => copyText(code, 'SpendWise ID copied')} className={cn(btn, 'bg-white/15 ring-1 ring-white/25 hover:bg-white/25')}>
          <Copy className="h-4 w-4" /> Copy ID
        </button>
        <button type="button" onClick={() => copyText(inviteLink(code), 'Invite link copied')} className={cn(btn, 'bg-white/15 ring-1 ring-white/25 hover:bg-white/25')}>
          <Link2 className="h-4 w-4" /> Copy link
        </button>
        {canShare && (
          <button type="button" onClick={share} className={cn(btn, 'col-span-2 bg-white text-indigo-700 hover:bg-indigo-50')}>
            <Share2 className="h-4 w-4" /> More sharing options
          </button>
        )}
      </div>
    </div>
  );
}
