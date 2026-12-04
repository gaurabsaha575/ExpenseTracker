import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Globe,
  Mic,
  MicOff,
  Send,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { toast } from 'sonner';
import { assistantApi } from '@/api/endpoints';
import { useAuth } from '@/context/AuthContext';
import {
  AUTO_SPEAK_STORAGE_KEY,
  LANG_STORAGE_KEY,
  SpeechRecognitionHandle,
  VOICE_LANGUAGES,
  initVoices,
  isSpeechRecognitionSupported,
  speakText,
  startSpeechRecognition,
  stopSpeaking,
} from '@/lib/voice';
import { cn } from '@/lib/utils';
import type { AssistantLang } from '@/types';

interface ChatMessage {
  id: string;
  sender: 'ai' | 'user';
  text: string;
  actionType?: string;
  isAlert?: boolean;
}

export function AiVoiceAssistant() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [isOpen, setIsOpen] = useState(false);
  const [lang, setLang] = useState<AssistantLang>(() => {
    const saved = localStorage.getItem(LANG_STORAGE_KEY) as AssistantLang | null;
    return saved && VOICE_LANGUAGES.some((l) => l.code === saved) ? saved : 'en';
  });
  const [autoSpeak, setAutoSpeak] = useState<boolean>(() => {
    const saved = localStorage.getItem(AUTO_SPEAK_STORAGE_KEY);
    return saved === null ? true : saved === 'true';
  });

  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [inputText, setInputText] = useState('');
  const [pendingAutoBriefing, setPendingAutoBriefing] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  const recognitionRef = useRef<SpeechRecognitionHandle | null>(null);
  const hasSpokenInitialRef = useRef(false);
  const feedEndRef = useRef<HTMLDivElement | null>(null);

  // Ensure browser voices are loaded early
  useEffect(() => {
    initVoices();
  }, []);

  const { data: briefing, isError: isBriefingError, refetch: refetchBriefing } = useQuery({
    queryKey: ['assistant-briefing', lang],
    queryFn: () => assistantApi.briefing(lang),
    enabled: Boolean(user && user.onboardingCompleted),
    staleTime: 60_000,
    retry: false,
  });

  const speak = useCallback(
    (text: string, targetLang: AssistantLang = lang) => {
      if (!text) return false;
      return speakText(text, targetLang, {
        onStart: () => setIsSpeaking(true),
        onEnd: () => setIsSpeaking(false),
        onError: () => setIsSpeaking(false),
      });
    },
    [lang]
  );

  // Add initial briefing message and auto-speak on app open
  useEffect(() => {
    if (isBriefingError) {
      setMessages((prev) => {
        if (prev.length === 0) {
          return [
            {
              id: 'briefing-error',
              sender: 'ai',
              text: 'AI Assistant backend endpoint is not reachable yet. Please restart your backend server (mvn spring-boot:run) so the new /api/v1/assistant endpoints load.',
              isAlert: true,
            },
          ];
        }
        return prev;
      });
      return;
    }

    if (!briefing) return;

    setMessages((prev) => {
      if (prev.length === 0) {
        return [
          {
            id: 'briefing-init',
            sender: 'ai',
            text: briefing.displayText,
            isAlert: briefing.anyBudgetExceeded,
          },
        ];
      }
      return prev;
    });

    if (autoSpeak && !hasSpokenInitialRef.current) {
      hasSpokenInitialRef.current = true;
      if (briefing.anyBudgetExceeded) {
        toast.warning('Monthly Budget Alert', {
          description: `Exceeded: ${briefing.exceededCategories.join(', ')}`,
          duration: 6000,
        });
      }
      const started = speak(briefing.spokenText, lang);
      if (!started) {
        setPendingAutoBriefing(true);
      }
    }
  }, [briefing, isBriefingError, autoSpeak, lang, speak]);

  // If browser blocked autoplay speech on first load, speak on first user interaction
  useEffect(() => {
    if (!pendingAutoBriefing || !briefing) return;
    const handleFirstInteraction = () => {
      setPendingAutoBriefing(false);
      speak(briefing.spokenText, lang);
    };
    window.addEventListener('pointerdown', handleFirstInteraction, { once: true });
    return () => window.removeEventListener('pointerdown', handleFirstInteraction);
  }, [pendingAutoBriefing, briefing, lang, speak]);

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, interimText, isOpen]);

  const handleLanguageChange = (newLang: AssistantLang) => {
    setLang(newLang);
    localStorage.setItem(LANG_STORAGE_KEY, newLang);
    stopSpeaking();
    setTimeout(() => {
      refetchBriefing().then((res) => {
        if (res.data) {
          setMessages((prev) => [
            ...prev,
            {
              id: `lang-${Date.now()}`,
              sender: 'ai',
              text: res.data.displayText,
              isAlert: res.data.anyBudgetExceeded,
            },
          ]);
          if (autoSpeak) {
            speak(res.data.spokenText, newLang);
          }
        }
      });
    }, 50);
  };

  const toggleAutoSpeak = () => {
    const next = !autoSpeak;
    setAutoSpeak(next);
    localStorage.setItem(AUTO_SPEAK_STORAGE_KEY, String(next));
    if (!next) {
      stopSpeaking();
      setIsSpeaking(false);
    }
  };

  const executeCommand = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || isProcessing) return;

      setMessages((prev) => [
        ...prev,
        { id: `u-${Date.now()}`, sender: 'user', text: trimmed },
      ]);
      setInputText('');
      setInterimText('');
      setIsProcessing(true);

      try {
        const res = await assistantApi.command({ text: trimmed, lang });

        setMessages((prev) => [
          ...prev,
          {
            id: `ai-${Date.now()}`,
            sender: 'ai',
            text: res.replyText,
            actionType: res.actionExecuted ? res.actionType : undefined,
            isAlert: res.budgetExceededAlert,
          },
        ]);

        if (res.actionExecuted) {
          queryClient.invalidateQueries({ queryKey: ['dashboard'] });
          queryClient.invalidateQueries({ queryKey: ['expenses'] });
          queryClient.invalidateQueries({ queryKey: ['budgets'] });
          queryClient.invalidateQueries({ queryKey: ['incomes'] });
          queryClient.invalidateQueries({ queryKey: ['categories'] });
          queryClient.invalidateQueries({ queryKey: ['reports'] });
          queryClient.invalidateQueries({ queryKey: ['assistant-briefing'] });
          toast.success(res.replyText);
        }

        if (res.budgetExceededAlert) {
          toast.warning('Budget Limit Exceeded!', { description: res.replyText });
        }

        if (res.navigateTo) {
          navigate(res.navigateTo);
        }

        if (autoSpeak) {
          speak(res.spokenText, lang);
        }
      } catch (err: unknown) {
        const status = (err as { response?: { status?: number } })?.response?.status;
        const errMsg =
          status === 404
            ? 'AI endpoint not found (404). Please restart your backend server (mvn spring-boot:run) to load the new AI Assistant API.'
            : 'Sorry, I could not process that request. Please check that the backend server is running.';
        setMessages((prev) => [
          ...prev,
          { id: `err-${Date.now()}`, sender: 'ai', text: errMsg, isAlert: true },
        ]);
        toast.error(errMsg);
        if (autoSpeak) {
          speak(errMsg, lang);
        }
      } finally {
        setIsProcessing(false);
      }
    },
    [isProcessing, lang, queryClient, navigate, autoSpeak, speak]
  );

  const handleToggleListening = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    stopSpeaking();
    setIsSpeaking(false);
    setInterimText('');

    if (!isSpeechRecognitionSupported()) {
      toast.error('Voice input is not supported in this browser. Please type your command.');
      setIsOpen(true);
      return;
    }

    setIsListening(true);
    setIsOpen(true);

    recognitionRef.current = startSpeechRecognition(lang, {
      onInterim: (text) => setInterimText(text),
      onFinal: (text) => {
        setInterimText('');
        setIsListening(false);
        executeCommand(text);
      },
      onError: (msg) => {
        setIsListening(false);
        setInterimText('');
        toast.error(msg);
      },
      onEnd: () => {
        setIsListening(false);
      },
    });
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (inputText.trim()) {
      executeCommand(inputText);
    }
  };

  const handleReplayBriefing = () => {
    if (briefing) {
      speak(briefing.spokenText, lang);
    }
  };

  return (
    <div className="fixed bottom-6 right-6 z-50 flex flex-col items-end gap-3">
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.96 }}
            transition={{ duration: 0.2 }}
            className="w-[360px] sm:w-[400px] max-w-[calc(100vw-2rem)] rounded-2xl border bg-card shadow-2xl overflow-hidden flex flex-col"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-2 border-b bg-primary/5 px-4 py-3">
              <div className="flex items-center gap-2.5">
                <div className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
                  <Bot className="h-5 w-5" />
                  {(isListening || isSpeaking) && (
                    <span className="absolute -top-1 -right-1 flex h-3 w-3">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                      <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500" />
                    </span>
                  )}
                </div>
                <div>
                  <h3 className="text-sm font-bold leading-none flex items-center gap-1.5">
                    SpendWise AI
                    <Sparkles className="h-3.5 w-3.5 text-primary" />
                  </h3>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    {isListening
                      ? 'Listening...'
                      : isProcessing
                        ? 'Thinking & updating...'
                        : isSpeaking
                          ? 'Speaking...'
                          : 'Voice & Smart Tracker'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={isSpeaking ? () => { stopSpeaking(); setIsSpeaking(false); } : handleReplayBriefing}
                  title={isSpeaking ? 'Stop speaking' : 'Hear monthly briefing'}
                  className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                >
                  {isSpeaking ? <VolumeX className="h-4 w-4 text-destructive" /> : <Volume2 className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label="Close AI assistant"
                  className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Language & Auto-Speak Bar */}
            <div className="flex items-center justify-between gap-2 border-b bg-muted/30 px-4 py-2 text-xs">
              <div className="flex items-center gap-1.5">
                <Globe className="h-3.5 w-3.5 text-muted-foreground" />
                <select
                  value={lang}
                  onChange={(e) => handleLanguageChange(e.target.value as AssistantLang)}
                  aria-label="Select assistant language"
                  className="rounded-md border bg-background px-2 py-1 text-xs font-medium focus:outline-none focus:ring-1 focus:ring-primary"
                >
                  {VOICE_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.nativeLabel} — {l.label}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={toggleAutoSpeak}
                className={cn(
                  'rounded-full px-2.5 py-0.5 text-[11px] font-medium border transition-colors',
                  autoSpeak
                    ? 'bg-primary/10 text-primary border-primary/30'
                    : 'bg-muted text-muted-foreground border-transparent'
                )}
              >
                {autoSpeak ? 'Voice On' : 'Muted'}
              </button>
            </div>

            {/* Chat Feed */}
            <div className="h-72 overflow-y-auto p-4 space-y-3 bg-background/50">
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={cn(
                    'flex flex-col max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed',
                    m.sender === 'user'
                      ? 'ml-auto bg-primary text-primary-foreground rounded-br-sm'
                      : m.isAlert
                        ? 'mr-auto bg-destructive/10 border border-destructive/30 text-foreground rounded-bl-sm'
                        : 'mr-auto bg-muted text-foreground rounded-bl-sm'
                  )}
                >
                  {m.isAlert && m.sender === 'ai' && (
                    <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-destructive mb-1">
                      <AlertTriangle className="h-3 w-3" /> Budget Alert
                    </span>
                  )}
                  {m.actionType && (
                    <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 mb-1">
                      <CheckCircle2 className="h-3 w-3" /> {m.actionType.replace('_', ' ')}
                    </span>
                  )}
                  <span>{m.text}</span>
                </div>
              ))}

              {interimText && (
                <div className="ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-primary/20 px-3.5 py-2 text-xs italic text-foreground">
                  {interimText}...
                </div>
              )}

              {isProcessing && (
                <div className="mr-auto rounded-2xl rounded-bl-sm bg-muted px-3.5 py-2 text-xs text-muted-foreground">
                  Thinking & executing...
                </div>
              )}
              <div ref={feedEndRef} />
            </div>

            {/* Quick Voice/Text Suggestions */}
            <div className="flex items-center gap-1.5 overflow-x-auto px-3 py-2 border-t bg-muted/20 no-scrollbar">
              {[
                'Monthly analysis',
                'Spent 200 on lunch via UPI',
                'Increase food budget by 500',
                'Show budgets',
              ].map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => executeCommand(chip)}
                  className="shrink-0 rounded-full border bg-background px-2.5 py-1 text-[11px] font-medium text-muted-foreground hover:border-primary hover:text-primary transition-colors"
                >
                  {chip}
                </button>
              ))}
            </div>

            {/* Input & Mic Bar */}
            <form onSubmit={handleSubmitForm} className="flex items-center gap-2 border-t bg-card p-3">
              <button
                type="button"
                onClick={handleToggleListening}
                aria-label={isListening ? 'Stop listening' : 'Speak command'}
                className={cn(
                  'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-all',
                  isListening
                    ? 'bg-destructive text-destructive-foreground animate-pulse shadow-md'
                    : 'bg-primary/10 text-primary hover:bg-primary hover:text-primary-foreground'
                )}
              >
                {isListening ? <MicOff className="h-4.5 w-4.5" /> : <Mic className="h-4.5 w-4.5" />}
              </button>

              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="Speak or type expense, budget..."
                className="flex-1 rounded-xl border bg-background px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-primary/40"
              />

              <button
                type="submit"
                disabled={!inputText.trim() || isProcessing}
                aria-label="Send command"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground disabled:opacity-50 hover:opacity-90 transition-opacity"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Bottom-Right Floating Action Buttons */}
      <div className="flex items-center gap-2.5">
        {pendingAutoBriefing && !isOpen && (
          <button
            type="button"
            onClick={() => {
              setPendingAutoBriefing(false);
              if (briefing) speak(briefing.spokenText, lang);
            }}
            className="rounded-full border bg-card px-3.5 py-2 text-xs font-semibold shadow-lg hover:bg-muted transition-colors flex items-center gap-1.5"
          >
            <Volume2 className="h-3.5 w-3.5 text-primary" />
            Tap to hear AI briefing
          </button>
        )}

        <button
          type="button"
          onClick={handleToggleListening}
          title="Quick Voice Command"
          aria-label="Quick Voice Command"
          className={cn(
            'flex h-12 w-12 items-center justify-center rounded-full shadow-lg border transition-all',
            isListening
              ? 'bg-destructive text-destructive-foreground animate-pulse scale-105'
              : 'bg-card text-primary hover:bg-muted'
          )}
        >
          {isListening ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
        </button>

        <button
          type="button"
          onClick={() => setIsOpen((o) => !o)}
          title="Open SpendWise AI Assistant"
          aria-label="Open SpendWise AI Assistant"
          className="relative flex h-14 w-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-xl hover:scale-105 active:scale-95 transition-transform"
        >
          <Bot className="h-6 w-6" />
          {briefing?.anyBudgetExceeded && (
            <span className="absolute -top-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-destructive text-[10px] font-bold text-destructive-foreground">
              !
            </span>
          )}
        </button>
      </div>
    </div>
  );
}
