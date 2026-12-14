import { useState } from 'react';
import { CheckCircle2, Download, MoreVertical, PlusSquare, Share, Smartphone, X } from 'lucide-react';
import { toast } from 'sonner';
import { useInstallApp } from '@/lib/install';
import { Button } from '@/components/ui/Button';

const DISMISS_KEY = 'spendwise_install_banner_dismissed';
const DISMISS_DAYS = 7;

function wasDismissedRecently(): boolean {
  try {
    const at = Number(localStorage.getItem(DISMISS_KEY) ?? 0);
    return Date.now() - at < DISMISS_DAYS * 86400000;
  } catch {
    return false;
  }
}

/** Full install card for the Settings page: one tap on Android and desktop, step-by-step on iPhone. */
export function InstallAppCard() {
  const { canPrompt, install, installed, ios } = useInstallApp();

  const handleInstall = async () => {
    const ok = await install();
    if (ok) toast.success('SpendWise is being installed');
  };

  return (
    <div className="rounded-2xl border bg-card p-5 shadow-card">
      <div className="flex items-start gap-3">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-glow">
          <Smartphone className="h-6 w-6" />
        </span>
        <div className="min-w-0">
          <h3 className="text-base font-semibold">Get the SpendWise app</h3>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Install it on your phone for a full-screen app icon, faster launch and offline support. No app store needed.
          </p>
        </div>
      </div>

      {installed ? (
        <p className="mt-4 flex items-center gap-2 rounded-xl bg-emerald-500/10 px-3.5 py-2.5 text-sm font-medium text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4" /> SpendWise is installed on this device.
        </p>
      ) : canPrompt ? (
        <Button className="mt-4 w-full sm:w-auto" onClick={handleInstall}>
          <Download className="h-4 w-4" /> Install SpendWise
        </Button>
      ) : ios ? (
        <ol className="mt-4 space-y-2.5 text-sm">
          <li className="flex items-center gap-3 rounded-xl bg-muted/50 px-3.5 py-2.5">
            <Share className="h-4 w-4 shrink-0 text-primary" />
            <span>
              Open this page in <b>Safari</b> and tap the <b>Share</b> button.
            </span>
          </li>
          <li className="flex items-center gap-3 rounded-xl bg-muted/50 px-3.5 py-2.5">
            <PlusSquare className="h-4 w-4 shrink-0 text-primary" />
            <span>
              Choose <b>Add to Home Screen</b>, then tap <b>Add</b>.
            </span>
          </li>
        </ol>
      ) : (
        <ol className="mt-4 space-y-2.5 text-sm">
          <li className="flex items-center gap-3 rounded-xl bg-muted/50 px-3.5 py-2.5">
            <MoreVertical className="h-4 w-4 shrink-0 text-primary" />
            <span>
              Open this site in <b>Chrome</b> and tap the <b>menu (three dots)</b>.
            </span>
          </li>
          <li className="flex items-center gap-3 rounded-xl bg-muted/50 px-3.5 py-2.5">
            <Download className="h-4 w-4 shrink-0 text-primary" />
            <span>
              Tap <b>Install app</b> or <b>Add to Home screen</b>.
            </span>
          </li>
        </ol>
      )}
    </div>
  );
}

/** Small dismissible nudge for phones. Hidden once installed, and for 7 days after it is closed. */
export function InstallBanner() {
  const { canPrompt, install, installed, ios } = useInstallApp();
  const [hidden, setHidden] = useState(wasDismissedRecently);

  if (installed || hidden || (!canPrompt && !ios)) return null;

  const dismiss = () => {
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      /* ignore */
    }
    setHidden(true);
  };

  return (
    <div className="flex items-center gap-3 rounded-2xl border border-primary/25 bg-primary/5 p-3 md:hidden">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white">
        <Smartphone className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">Install the SpendWise app</p>
        <p className="truncate text-xs text-muted-foreground">
          {ios ? 'Tap Share, then Add to Home Screen' : 'Works full screen and offline'}
        </p>
      </div>
      {canPrompt && (
        <Button size="sm" onClick={() => void install()}>
          Install
        </Button>
      )}
      <button type="button" aria-label="Dismiss" onClick={dismiss} className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
