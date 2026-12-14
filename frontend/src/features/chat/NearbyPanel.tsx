import { useCallback, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Radio, Users, Wifi, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils';
import { nearby, useNearbyStatus } from './nearby';
import { QrScanner } from './QrScanner';

interface NearbyPanelProps {
  groupId: number;
  selfName: string;
  onClose: () => void;
}

function CodeBox({ label, code }: { label: string; code: string }) {
  const [qr, setQr] = useState('');

  useEffect(() => {
    let alive = true;
    QRCode.toDataURL(code, { errorCorrectionLevel: 'L', margin: 2, width: 420 })
      .then((url) => alive && setQr(url))
      .catch(() => alive && setQr(''));
    return () => {
      alive = false;
    };
  }, [code]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      toast.success('Code copied');
    } catch {
      toast.error('Could not copy');
    }
  };

  return (
    <div className="space-y-3">
      <p className="text-sm font-medium">{label}</p>
      {qr && <img src={qr} alt="QR code to scan with the other phone" className="mx-auto w-full max-w-[340px] rounded-2xl border bg-white p-2" />}
      <textarea
        readOnly
        value={code}
        rows={2}
        aria-label="Connection code"
        className="w-full resize-none rounded-xl border bg-background p-2.5 font-mono text-[11px] text-muted-foreground"
      />
      <Button type="button" variant="outline" size="sm" onClick={copy}>
        <Copy className="h-4 w-4" /> Copy code
      </Button>
    </div>
  );
}

function CodeInput({
  label,
  scanLabel,
  onCode,
  busy,
}: {
  label: string;
  scanLabel: string;
  onCode: (code: string) => void;
  busy: boolean;
}) {
  const [scanning, setScanning] = useState(false);
  const [text, setText] = useState('');
  const handleScan = useCallback(
    (value: string) => {
      setScanning(false);
      onCode(value);
    },
    [onCode]
  );

  return (
    <div className="space-y-3">
      <p className="text-sm font-medium">{label}</p>
      {scanning ? (
        <>
          <QrScanner onResult={handleScan} />
          <Button type="button" variant="outline" size="sm" onClick={() => setScanning(false)}>
            Cancel scan
          </Button>
        </>
      ) : (
        <>
          <Button type="button" className="w-full" onClick={() => setScanning(true)} disabled={busy}>
            {scanLabel}
          </Button>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={2}
            placeholder="Or paste the code here"
            aria-label="Paste connection code"
            className="w-full resize-none rounded-xl border bg-background p-2.5 font-mono text-[11px] outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <Button type="button" variant="outline" size="sm" disabled={!text.trim() || busy} onClick={() => onCode(text.trim())}>
            Connect with pasted code
          </Button>
        </>
      )}
    </div>
  );
}

/** Pair phones for chat without internet. Works on one shared Wi-Fi or a phone hotspot. */
export function NearbyPanel({ groupId, selfName, onClose }: NearbyPanelProps) {
  const status = useNearbyStatus();
  const [mode, setMode] = useState<'menu' | 'host' | 'join'>('menu');
  const [invite, setInvite] = useState<{ id: string; code: string } | null>(null);
  const [reply, setReply] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const active = status.role !== null && status.groupId === groupId;

  const startHost = () => {
    nearby.startHosting(groupId, selfName);
    setMode('host');
  };

  const newInvite = async () => {
    setBusy(true);
    setError(null);
    try {
      setInvite(await nearby.createInvite());
    } catch {
      setError('Could not create the code. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const takeReply = async (code: string) => {
    if (!invite) return;
    setBusy(true);
    setError(null);
    try {
      await nearby.acceptReply(invite.id, code);
      setInvite(null);
      toast.success('Connecting to your friend...');
    } catch {
      setError('That reply code is not valid for this invite. Scan again.');
    } finally {
      setBusy(false);
    }
  };

  const takeInvite = async (code: string) => {
    setBusy(true);
    setError(null);
    try {
      const res = await nearby.join(code, selfName);
      if (res.groupId !== groupId) toast.info('This invite is for another trip group.');
      setReply(res.reply);
    } catch {
      setError('That is not a valid invite code. Ask the host to show a new one.');
    } finally {
      setBusy(false);
    }
  };

  const leave = () => {
    nearby.stop();
    setMode('menu');
    setInvite(null);
    setReply(null);
  };

  return (
    <div className="max-h-[70vh] space-y-4 overflow-y-auto border-b bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-sm font-semibold">
            <Radio className="h-4 w-4 text-primary" /> Nearby chat (no internet needed)
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Everyone must be on the same Wi-Fi, or connected to one person's phone hotspot. The hotspot works even without mobile data.
          </p>
        </div>
        <button type="button" aria-label="Close nearby panel" onClick={onClose} className="rounded-lg p-1.5 hover:bg-muted">
          <X className="h-4 w-4" />
        </button>
      </div>

      {active && (
        <div className="space-y-2 rounded-xl bg-emerald-500/10 p-3 text-sm">
          <p className="flex items-center gap-2 font-semibold text-emerald-700 dark:text-emerald-300">
            <Users className="h-4 w-4" />
            {status.connectedCount > 0 ? `${status.connectedCount} phone${status.connectedCount > 1 ? 's' : ''} connected` : 'Waiting for phones'}
          </p>
          <ul className="space-y-1">
            {status.peers.map((p) => (
              <li key={p.id} className="flex items-center gap-2 text-xs">
                <span className={cn('h-2 w-2 rounded-full', p.connected ? 'bg-emerald-500' : 'bg-amber-500')} />
                {p.name} {p.connected ? '' : '(connecting)'}
              </li>
            ))}
          </ul>
        </div>
      )}

      {error && <p className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}

      {mode === 'menu' && (
        <div className="grid gap-2 sm:grid-cols-2">
          <Button type="button" onClick={startHost}>
            <Wifi className="h-4 w-4" /> Host a room
          </Button>
          <Button type="button" variant="outline" onClick={() => setMode('join')}>
            Join a room
          </Button>
          <p className="text-xs text-muted-foreground sm:col-span-2">
            One person hosts (for example the trip leader). Everyone else joins by scanning the host's QR code.
          </p>
        </div>
      )}

      {mode === 'host' && (
        <div className="space-y-4">
          {!invite ? (
            <Button type="button" className="w-full" onClick={newInvite} isLoading={busy}>
              Add a friend (show QR code)
            </Button>
          ) : (
            <>
              <CodeBox label="1. Your friend scans this with SpendWise (Nearby chat, Join a room)" code={invite.code} />
              <CodeInput label="2. Then scan the reply code on your friend's phone" scanLabel="Scan friend's reply" onCode={takeReply} busy={busy} />
              <Button type="button" variant="ghost" size="sm" onClick={() => { nearby.cancelInvite(invite.id); setInvite(null); }}>
                Cancel this invite
              </Button>
            </>
          )}
          <Button type="button" variant="outline" size="sm" onClick={leave}>
            Stop hosting
          </Button>
        </div>
      )}

      {mode === 'join' && (
        <div className="space-y-4">
          {!reply ? (
            <CodeInput label="Scan the host's QR code" scanLabel="Scan host's QR" onCode={takeInvite} busy={busy} />
          ) : (
            <>
              <CodeBox label="Show this reply code to the host so they can scan it" code={reply} />
              {status.connectedCount > 0 && (
                <p className="flex items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                  <Check className="h-4 w-4" /> Connected. You can chat now.
                </p>
              )}
            </>
          )}
          <Button type="button" variant="outline" size="sm" onClick={leave}>
            Leave nearby room
          </Button>
        </div>
      )}
    </div>
  );
}
