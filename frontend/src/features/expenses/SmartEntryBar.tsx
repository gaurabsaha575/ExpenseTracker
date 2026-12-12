import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Check, Mic, MicOff, Sparkles, WifiOff, X } from 'lucide-react';
import { toast } from 'sonner';
import { expenseApi } from '@/api/endpoints';
import { isSpeechRecognitionSupported, startSpeechRecognition } from '@/lib/voice';
import { queueOfflineExpense } from '@/lib/pwa';
import { formatCurrency } from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import type { SmartExpenseParseResult } from '@/types';

export function SmartEntryBar({ currency = 'INR' }: { currency?: string }) {
  const queryClient = useQueryClient();
  const [text, setText] = useState('');
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [listening, setListening] = useState(false);
  const [preview, setPreview] = useState<SmartExpenseParseResult | null>(null);

  const handleParse = async (inputText: string) => {
    const trimmed = inputText.trim();
    if (!trimmed) return;
    setParsing(true);
    try {
      const result = await expenseApi.parse(trimmed);
      setPreview(result);
    } catch {
      toast.error('Could not parse expense text');
    } finally {
      setParsing(false);
    }
  };

  const handleVoice = () => {
    if (!isSpeechRecognitionSupported()) {
      toast.error('Voice input requires Chrome or Edge');
      return;
    }
    setListening(true);
    startSpeechRecognition('en', {
      onInterim: (t) => setText(t),
      onFinal: (t) => {
        setListening(false);
        setText(t);
        handleParse(t);
      },
      onError: (msg) => {
        setListening(false);
        toast.error(msg);
      },
      onEnd: () => setListening(false),
    });
  };

  const handleConfirmSave = async () => {
    if (!preview || !preview.amount || !preview.categoryId) {
      toast.error('Amount and category are required to save');
      return;
    }
    const payload = {
      categoryId: preview.categoryId,
      title: preview.title,
      amount: preview.amount,
      expenseDate: preview.expenseDate,
      paymentMethod: preview.paymentMethod,
      notes: `Smart Entry (${preview.parserSource})`,
      recurring: false,
    };

    if (!navigator.onLine) {
      queueOfflineExpense(payload);
      toast.info('You are offline — expense queued and will sync automatically when online.');
      setPreview(null);
      setText('');
      return;
    }

    setSaving(true);
    try {
      await expenseApi.create(payload);
      toast.success(`Saved ${preview.title} (${formatCurrency(preview.amount, currency)})`);
      setPreview(null);
      setText('');
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['expenses'] });
      queryClient.invalidateQueries({ queryKey: ['budgets'] });
      queryClient.invalidateQueries({ queryKey: ['safe-to-spend'] });
      queryClient.invalidateQueries({ queryKey: ['runway'] });
      queryClient.invalidateQueries({ queryKey: ['health-score'] });
    } catch {
      toast.error('Failed to save expense');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-2xl border bg-card p-3 sm:p-4 shadow-sm space-y-3">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleParse(text);
        }}
        className="flex items-center gap-2"
      >
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Sparkles className="h-4 w-4" />
        </div>
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder='Smart Entry: e.g. "250 auto to college UPI yesterday"'
          className="flex-1 bg-transparent text-sm focus:outline-none placeholder:text-muted-foreground"
        />
        <button
          type="button"
          onClick={handleVoice}
          title="Voice Smart Entry"
          className={`flex h-9 w-9 items-center justify-center rounded-xl border transition-colors ${
            listening
              ? 'bg-destructive text-destructive-foreground animate-pulse'
              : 'hover:bg-muted text-muted-foreground'
          }`}
        >
          {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
        </button>
        <Button type="submit" size="sm" isLoading={parsing} disabled={!text.trim()}>
          Parse
        </Button>
      </form>

      {preview && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border bg-muted/40 p-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="default">{preview.categoryName}</Badge>
            <span className="font-semibold text-sm">{preview.title}</span>
            <span className="font-bold text-primary">
              {preview.amount ? formatCurrency(preview.amount, currency) : 'No amount'}
            </span>
            <span className="text-muted-foreground">• {preview.paymentMethod}</span>
            <span className="text-muted-foreground">• {preview.expenseDate}</span>
            <span className="text-[11px] text-muted-foreground">
              ({Math.round(preview.confidence * 100)}% {preview.parserSource})
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button size="sm" variant="ghost" onClick={() => setPreview(null)}>
              <X className="h-3.5 w-3.5 mr-1" /> Discard
            </Button>
            <Button size="sm" onClick={handleConfirmSave} isLoading={saving} disabled={!preview.amount}>
              {!navigator.onLine ? <WifiOff className="h-3.5 w-3.5 mr-1" /> : <Check className="h-3.5 w-3.5 mr-1" />}
              {!navigator.onLine ? 'Queue Offline' : 'Save Expense'}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
