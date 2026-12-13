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
import {
  analyticsApi,
  assistantApi,
  budgetApi,
  categoryApi,
  expenseApi,
  incomeApi,
} from '@/api/endpoints';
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
import type { AssistantLang, Category, PaymentMethod } from '@/types';

interface ChatMessage {
  id: string;
  sender: 'ai' | 'user';
  text: string;
  actionType?: string;
  isAlert?: boolean;
}

type GuidedFlow =
  | { type: 'idle' }
  | {
      type: 'expense';
      step: 'where' | 'category' | 'amount' | 'payment' | 'datetime';
      draft: {
        title?: string;
        categoryInput?: string;
        amount?: number;
        paymentMethod?: PaymentMethod;
      };
    }
  | {
      type: 'income';
      step: 'source' | 'amount' | 'frequency' | 'note';
      draft: {
        source?: string;
        amount?: number;
        frequency?: 'monthly' | 'yearly' | 'one-time';
      };
    }
  | { type: 'analytics'; step: 'date' }
  | { type: 'delete'; step: 'target' }
  | { type: 'category'; step: 'action' | 'add_name' | 'delete_name' };

function parseSpokenAmount(text: string): number | null {
  const m = text.replace(/,/g, '').match(/\d+(?:\.\d{1,2})?/);
  if (!m) return null;
  const val = parseFloat(m[0]);
  return Number.isFinite(val) && val > 0 ? val : null;
}

function parseSpokenPaymentMethod(text: string): PaymentMethod {
  const lower = text.toLowerCase();
  if (lower.includes('card') || lower.includes('credit') || lower.includes('debit')) return 'CARD';
  if (lower.includes('cash')) return 'CASH';
  if (lower.includes('bank') || lower.includes('transfer') || lower.includes('neft') || lower.includes('imps')) {
    return 'BANK_TRANSFER';
  }
  return 'UPI';
}

function parseSpokenDate(text: string): { dateStr: string; timeNote: string } {
  const lower = text.toLowerCase();
  const now = new Date();
  let target = new Date(now);

  if (lower.includes('yesterday')) {
    target.setDate(now.getDate() - 1);
  } else {
    const isoMatch = text.match(/\b(\d{4}-\d{2}-\d{2})\b/);
    if (isoMatch) {
      return { dateStr: isoMatch[1], timeNote: text.trim() };
    }
    const months: Record<string, number> = {
      jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2, apr: 3, april: 3,
      may: 4, jun: 5, june: 5, jul: 6, july: 6, aug: 7, august: 7,
      sep: 8, september: 8, oct: 9, october: 9, nov: 10, november: 10, dec: 11, december: 11,
    };
    const dayMonth = lower.match(/\b(\d{1,2})\s*(?:st|nd|rd|th)?\s*(?:of\s+)?([a-z]+)\b/)
      || lower.match(/\b([a-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?\b/);
    if (dayMonth) {
      const p1 = dayMonth[1];
      const p2 = dayMonth[2];
      const mIdx = months[p1] ?? months[p2];
      const dayNum = parseInt(months[p1] !== undefined ? p2 : p1, 10);
      if (mIdx !== undefined && dayNum >= 1 && dayNum <= 31) {
        target = new Date(now.getFullYear(), mIdx, dayNum);
      }
    }
  }

  const yyyy = target.getFullYear();
  const mm = String(target.getMonth() + 1).padStart(2, '0');
  const dd = String(target.getDate()).padStart(2, '0');
  return { dateStr: `${yyyy}-${mm}-${dd}`, timeNote: text.trim() };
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
  const [flow, setFlow] = useState<GuidedFlow>({ type: 'idle' });

  const recognitionRef = useRef<SpeechRecognitionHandle | null>(null);
  const hasSpokenInitialRef = useRef(false);
  const feedEndRef = useRef<HTMLDivElement | null>(null);
  const flowRef = useRef<GuidedFlow>({ type: 'idle' });
  const executeCommandRef = useRef<(text: string) => void>(() => {});

  useEffect(() => {
    flowRef.current = flow;
  }, [flow]);

  useEffect(() => {
    initVoices();
  }, []);

  const { data: briefing, isError: isBriefingError, refetch: refetchBriefing } = useQuery({
    queryKey: ['assistant-briefing', lang],
    queryFn: () => assistantApi.briefing(lang),
    enabled: Boolean(user && user.onboardingCompleted),
    staleTime: 30_000,
    retry: false,
  });

  const invalidateFinanceQueries = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    queryClient.invalidateQueries({ queryKey: ['expenses'] });
    queryClient.invalidateQueries({ queryKey: ['budgets'] });
    queryClient.invalidateQueries({ queryKey: ['incomes'] });
    queryClient.invalidateQueries({ queryKey: ['categories'] });
    queryClient.invalidateQueries({ queryKey: ['reports'] });
    queryClient.invalidateQueries({ queryKey: ['assistant-briefing'] });
  }, [queryClient]);

  const startListening = useCallback(() => {
    if (!isSpeechRecognitionSupported()) return;
    stopSpeaking();
    setIsSpeaking(false);
    setInterimText('');
    setIsListening(true);

    recognitionRef.current = startSpeechRecognition(lang, {
      onInterim: (text) => setInterimText(text),
      onFinal: (text) => {
        setInterimText('');
        setIsListening(false);
        executeCommandRef.current(text);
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
  }, [lang]);

  const speak = useCallback(
    (text: string, targetLang: AssistantLang = lang, listenAfter = false) => {
      if (!text) return false;
      return speakText(text, targetLang, {
        onStart: () => setIsSpeaking(true),
        onEnd: () => {
          setIsSpeaking(false);
          if (listenAfter && isSpeechRecognitionSupported()) {
            setTimeout(() => startListening(), 200);
          }
        },
        onError: (reason) => {
          setIsSpeaking(false);
          if (reason === 'not-allowed') {
            setPendingAutoBriefing(true);
          }
        },
      });
    },
    [lang, startListening]
  );

  const pushAiMessage = useCallback(
    (text: string, options?: { actionType?: string; isAlert?: boolean; listenAfter?: boolean }) => {
      setMessages((prev) => [
        ...prev,
        {
          id: `ai-${Date.now()}-${Math.random()}`,
          sender: 'ai',
          text,
          actionType: options?.actionType,
          isAlert: options?.isAlert,
        },
      ]);
      if (autoSpeak) {
        speak(text, lang, Boolean(options?.listenAfter));
      } else if (options?.listenAfter) {
        startListening();
      }
    },
    [autoSpeak, lang, speak, startListening]
  );

  // Initial app-open briefing
  useEffect(() => {
    if (isBriefingError) {
      setMessages((prev) =>
        prev.length === 0
          ? [
              {
                id: 'briefing-error',
                sender: 'ai',
                text: 'AI Assistant backend endpoint is not reachable yet. Please restart your backend server (mvn spring-boot:run).',
                isAlert: true,
              },
            ]
          : prev
      );
      return;
    }

    if (!briefing) return;

    setMessages((prev) =>
      prev.length === 0
        ? [
            {
              id: 'briefing-init',
              sender: 'ai',
              text: briefing.displayText,
              isAlert: briefing.anyBudgetExceeded,
            },
          ]
        : prev
    );

    if (autoSpeak && !hasSpokenInitialRef.current) {
      hasSpokenInitialRef.current = true;
      if (briefing.anyBudgetExceeded) {
        toast.warning('Monthly Budget Alert', {
          description: `Exceeded: ${briefing.exceededCategories.join(', ')}`,
          duration: 6000,
        });
      }
      const started = speak(briefing.spokenText, lang, false);
      if (!started) {
        setPendingAutoBriefing(true);
      }
    }
  }, [briefing, isBriefingError, autoSpeak, lang, speak]);

  useEffect(() => {
    if (!pendingAutoBriefing || !briefing) return;
    const handleFirstInteraction = () => {
      setPendingAutoBriefing(false);
      speak(briefing.spokenText, lang, false);
    };
    window.addEventListener('pointerdown', handleFirstInteraction, { once: true });
    return () => window.removeEventListener('pointerdown', handleFirstInteraction);
  }, [pendingAutoBriefing, briefing, lang, speak]);

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, interimText, isOpen]);

  const handleOpenAssistant = () => {
    const nextOpen = !isOpen;
    setIsOpen(nextOpen);
    if (nextOpen) {
      const greeting =
        briefing?.openingGreetingText ||
        briefing?.spokenText ||
        'Hello! I am your SpendWise AI assistant. What would you like to do—add an expense, delete an entry, update income and allowance, or check analytics?';
      setFlow({ type: 'idle' });
      pushAiMessage(greeting, { isAlert: Boolean(briefing?.anyBudgetExceeded), listenAfter: true });
    } else {
      stopSpeaking();
      recognitionRef.current?.stop();
      setIsListening(false);
      setIsSpeaking(false);
    }
  };

  const resolveOrCreateCategory = async (input: string, titleFallback: string): Promise<Category> => {
    const categories = await categoryApi.getAll();
    const lower = input.toLowerCase().trim();
    if (lower !== 'auto' && lower !== 'automatic') {
      const exact = categories.find((c) => c.name.toLowerCase() === lower);
      if (exact) return exact;
      const partial = categories.find((c) => lower.includes(c.name.toLowerCase()));
      if (partial) return partial;
      const cleanName = input.trim().replace(/[.,!?]+/g, '');
      if (cleanName.length >= 2) {
        const cap = cleanName.charAt(0).toUpperCase() + cleanName.slice(1);
        return categoryApi.create({ name: cap.slice(0, 60), color: '#8B5CF6', icon: 'tag' });
      }
    }
    const others = categories.find((c) => c.name.toLowerCase() === 'others');
    if (others) return others;
    if (categories.length > 0) return categories[0];
    return categoryApi.create({ name: titleFallback || 'General', color: '#8B5CF6', icon: 'tag' });
  };

  const handleGuidedTurn = async (text: string, activeFlow: GuidedFlow): Promise<boolean> => {
    const lower = text.toLowerCase().trim();
    if (lower === 'cancel' || lower === 'stop' || lower === 'exit') {
      setFlow({ type: 'idle' });
      pushAiMessage('Okay, cancelled. What else can I help you with?', { listenAfter: false });
      return true;
    }

    if (activeFlow.type === 'expense') {
      if (activeFlow.step === 'where') {
        const title = text.trim().replace(/[.,!?]+/g, '');
        setFlow({ type: 'expense', step: 'category', draft: { ...activeFlow.draft, title } });
        pushAiMessage(
          `Got it, "${title}". Which category should this go under? (For example: Food, Travel, Books, Utensils, or say "auto")`,
          { listenAfter: true }
        );
        return true;
      }
      if (activeFlow.step === 'category') {
        setFlow({
          type: 'expense',
          step: 'amount',
          draft: { ...activeFlow.draft, categoryInput: text.trim() },
        });
        pushAiMessage('How much was the amount?', { listenAfter: true });
        return true;
      }
      if (activeFlow.step === 'amount') {
        const amt = parseSpokenAmount(text);
        if (!amt) {
          pushAiMessage('I could not catch the amount. Please say a number like 250 rupees.', {
            listenAfter: true,
          });
          return true;
        }
        setFlow({
          type: 'expense',
          step: 'payment',
          draft: { ...activeFlow.draft, amount: amt },
        });
        pushAiMessage('Paid via which method—UPI, Card, Cash, or Bank Transfer?', {
          listenAfter: true,
        });
        return true;
      }
      if (activeFlow.step === 'payment') {
        const method = parseSpokenPaymentMethod(text);
        setFlow({
          type: 'expense',
          step: 'datetime',
          draft: { ...activeFlow.draft, paymentMethod: method },
        });
        pushAiMessage('Which date and time? Say "today", "yesterday", or a date like "December 3".', {
          listenAfter: true,
        });
        return true;
      }
      if (activeFlow.step === 'datetime') {
        const { dateStr, timeNote } = parseSpokenDate(text);
        const title = activeFlow.draft.title || 'Expense';
        const amount = activeFlow.draft.amount || 0;
        const paymentMethod = activeFlow.draft.paymentMethod || 'UPI';
        const cat = await resolveOrCreateCategory(activeFlow.draft.categoryInput || 'auto', title);

        await expenseApi.create({
          categoryId: cat.id,
          title,
          amount,
          expenseDate: dateStr,
          paymentMethod,
          notes: `Time: ${timeNote} | Added via Voice AI`,
          recurring: false,
        });

        setFlow({ type: 'idle' });
        invalidateFinanceQueries();
        navigate('/expenses');
        const msg = `Done! Added ${amount} rupees for ${title} under ${cat.name} via ${paymentMethod} on ${dateStr}. Opening your Expenses dashboard now.`;
        toast.success(msg);
        pushAiMessage(msg, { actionType: 'EXPENSE_ADDED', listenAfter: false });
        return true;
      }
    }

    if (activeFlow.type === 'income') {
      if (activeFlow.step === 'source') {
        const source = text.trim().replace(/[.,!?]+/g, '');
        setFlow({ type: 'income', step: 'amount', draft: { source } });
        pushAiMessage(`Got it, ${source}. How much is the income or increase amount?`, {
          listenAfter: true,
        });
        return true;
      }
      if (activeFlow.step === 'amount') {
        const amt = parseSpokenAmount(text);
        if (!amt) {
          pushAiMessage('Please say the income amount, for example 5000 rupees.', {
            listenAfter: true,
          });
          return true;
        }
        setFlow({
          type: 'income',
          step: 'frequency',
          draft: { ...activeFlow.draft, amount: amt },
        });
        pushAiMessage('Is this monthly, yearly, or a one-time income?', { listenAfter: true });
        return true;
      }
      if (activeFlow.step === 'frequency') {
        const freq: 'monthly' | 'yearly' | 'one-time' = lower.includes('year')
          ? 'yearly'
          : lower.includes('month')
            ? 'monthly'
            : 'one-time';
        setFlow({
          type: 'income',
          step: 'note',
          draft: { ...activeFlow.draft, frequency: freq },
        });
        pushAiMessage('Would you like to add any note for this income? Say "no" or "skip" if none.', {
          listenAfter: true,
        });
        return true;
      }
      if (activeFlow.step === 'note') {
        const skip = lower === 'no' || lower === 'skip' || lower === 'none';
        const freq = activeFlow.draft.frequency || 'one-time';
        const noteText = skip ? `Frequency: ${freq}` : `Frequency: ${freq} | ${text.trim()}`;
        const now = new Date();
        const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

        await incomeApi.create({
          source: activeFlow.draft.source || 'Allowance',
          amount: activeFlow.draft.amount || 0,
          incomeDate: todayStr,
          recurring: freq === 'monthly' || freq === 'yearly',
          notes: noteText,
        });

        setFlow({ type: 'idle' });
        invalidateFinanceQueries();
        navigate('/income');
        const msg = `Added ${activeFlow.draft.amount} rupees from ${activeFlow.draft.source} (${freq}). Opening your Income and Allowance page now.`;
        toast.success(msg);
        pushAiMessage(msg, { actionType: 'INCOME_ADDED', listenAfter: false });
        return true;
      }
    }

    if (activeFlow.type === 'analytics' && activeFlow.step === 'date') {
      if (lower === 'done' || lower === 'no' || lower === 'nothing') {
        setFlow({ type: 'idle' });
        pushAiMessage('Alright! Let me know anytime you need more analytics.', { listenAfter: false });
        return true;
      }
      const { dateStr } = parseSpokenDate(text);
      const page = await expenseApi.list({ startDate: dateStr, endDate: dateStr, size: 50 });
      const total = page.content.reduce((sum, e) => sum + e.amount, 0);
      if (page.content.length === 0) {
        pushAiMessage(
          `There are no recorded expenses on ${dateStr}. Would you like to check another date, or say "done"?`,
          { listenAfter: true }
        );
      } else {
        const summary = page.content
          .slice(0, 5)
          .map((e) => `${e.title} (${e.amount} rupees)`)
          .join(', ');
        pushAiMessage(
          `On ${dateStr}, you had ${page.content.length} expenses totaling ${total} rupees: ${summary}. Would you like another date, or say "done"?`,
          { listenAfter: true }
        );
      }
      return true;
    }

    if (activeFlow.type === 'delete' && activeFlow.step === 'target') {
      const page = await expenseApi.list({ size: 20, sort: 'expenseDate,desc' });
      if (page.content.length === 0) {
        setFlow({ type: 'idle' });
        pushAiMessage('You have no expenses to delete.', { listenAfter: false });
        return true;
      }
      const target =
        lower.includes('last') || lower.includes('latest') || lower.includes('recent')
          ? page.content[0]
          : page.content.find((e) => e.title.toLowerCase().includes(lower));

      if (!target) {
        pushAiMessage(
          `I couldn't find an expense matching "${text}". Please say the exact title or say "last expense".`,
          { listenAfter: true }
        );
        return true;
      }

      await expenseApi.remove(target.id);
      setFlow({ type: 'idle' });
      invalidateFinanceQueries();
      navigate('/expenses');
      const msg = `Deleted expense "${target.title}" of ${target.amount} rupees.`;
      toast.success(msg);
      pushAiMessage(msg, { actionType: 'EXPENSE_DELETED', listenAfter: false });
      return true;
    }

    if (activeFlow.type === 'category') {
      if (activeFlow.step === 'action') {
        if (lower.includes('delete') || lower.includes('remove')) {
          const allCats = await categoryApi.getAll();
          const custom = allCats.filter((c) => !c.defaultCategory);
          if (custom.length === 0) {
            setFlow({ type: 'idle' });
            pushAiMessage('You have no custom categories to delete. Default categories cannot be deleted.', { listenAfter: false });
            return true;
          }
          setFlow({ type: 'category', step: 'delete_name' });
          pushAiMessage(
            `Your custom categories are: ${custom.map((c) => c.name).join(', ')}. Which one would you like to delete?`,
            { listenAfter: true }
          );
          return true;
        }
        setFlow({ type: 'category', step: 'add_name' });
        pushAiMessage('What name would you like for the new category?', { listenAfter: true });
        return true;
      }

      if (activeFlow.step === 'add_name') {
        const clean = text.trim().replace(/[.,!?]+/g, '');
        if (clean.length < 2) {
          pushAiMessage('Please say a valid category name with at least 2 characters.', { listenAfter: true });
          return true;
        }
        const name = clean.charAt(0).toUpperCase() + clean.slice(1);
        await categoryApi.create({ name: name.slice(0, 60), color: '#6366F1', icon: 'tag' });
        setFlow({ type: 'idle' });
        invalidateFinanceQueries();
        navigate('/categories');
        const msg = `Created new category "${name}".`;
        toast.success(msg);
        pushAiMessage(msg, { actionType: 'CATEGORY_CREATED', listenAfter: false });
        return true;
      }

      if (activeFlow.step === 'delete_name') {
        const allCats = await categoryApi.getAll();
        const match = allCats.find(
          (c) => c.name.toLowerCase() === lower || lower.includes(c.name.toLowerCase())
        );
        if (!match) {
          pushAiMessage(`I couldn't find a category named "${text}". Please say the exact category name.`, {
            listenAfter: true,
          });
          return true;
        }
        if (match.defaultCategory) {
          pushAiMessage(`${match.name} is a default category and cannot be deleted. Please choose a custom category.`, {
            listenAfter: true,
          });
          return true;
        }
        await categoryApi.remove(match.id);
        setFlow({ type: 'idle' });
        invalidateFinanceQueries();
        navigate('/categories');
        const msg = `Deleted category "${match.name}".`;
        toast.success(msg);
        pushAiMessage(msg, { actionType: 'CATEGORY_DELETED', listenAfter: false });
        return true;
      }
    }

    return false;
  };

  const executeCommand = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || isProcessing) return;

      setMessages((prev) => [...prev, { id: `u-${Date.now()}`, sender: 'user', text: trimmed }]);
      setInputText('');
      setInterimText('');
      setIsProcessing(true);

      try {
        // 1. Handle active multi-turn guided flow
        if (flowRef.current.type !== 'idle') {
          const handled = await handleGuidedTurn(trimmed, flowRef.current);
          if (handled) return;
        }

        const lower = trimmed.toLowerCase();
        const hasAmount = /\d+/.test(trimmed);

        // 2. Start Guided Expense Flow when user just says "expense" / "add expense"
        if (!hasAmount && /\b(expense|expenses|add expense|new expense|spend)\b/i.test(lower)) {
          setFlow({ type: 'expense', step: 'where', draft: {} });
          pushAiMessage('Sure! Where did you spend, or what was the expense for?', {
            listenAfter: true,
          });
          return;
        }

        // 3. Start Guided Income & Allowance Flow
        if (!hasAmount && /\b(income|allowance|salary|stipend|scholarship)\b/i.test(lower)) {
          setFlow({ type: 'income', step: 'source', draft: {} });
          pushAiMessage(
            'Certainly! Did your income or allowance increase, or is this a new income? Please tell me the source (such as Allowance, Scholarship, or Salary).',
            { listenAfter: true }
          );
          return;
        }

        // 4. Start Guided Delete Flow (Expense or Category)
        if (/\b(delete|remove)\b/i.test(lower) && /\b(category|categories)\b/i.test(lower)) {
          const allCats = await categoryApi.getAll();
          const custom = allCats.filter((c) => !c.defaultCategory);
          const directMatch = allCats.find(
            (c) => lower.includes(c.name.toLowerCase()) && !c.defaultCategory
          );
          if (directMatch) {
            await categoryApi.remove(directMatch.id);
            invalidateFinanceQueries();
            navigate('/categories');
            const msg = `Deleted custom category "${directMatch.name}".`;
            toast.success(msg);
            pushAiMessage(msg, { actionType: 'CATEGORY_DELETED', listenAfter: false });
            return;
          }
          navigate('/categories');
          if (custom.length === 0) {
            pushAiMessage('You have no custom categories to delete.', { listenAfter: false });
            return;
          }
          setFlow({ type: 'category', step: 'delete_name' });
          pushAiMessage(
            `Opened Categories. Your custom categories are: ${custom.map((c) => c.name).join(', ')}. Which one would you like to delete?`,
            { listenAfter: true }
          );
          return;
        }

        if (/\b(delete|remove)\b/i.test(lower)) {
          navigate('/expenses');
          setFlow({ type: 'delete', step: 'target' });
          pushAiMessage(
            'I opened your Expenses page. Which expense would you like to delete? Say its title or say "last expense".',
            { listenAfter: true }
          );
          return;
        }

        // 4b. Guided Category Flow ("category", "categories", "add category")
        if (
          /^(category|categories|add category|new category|create category)$/i.test(lower)
        ) {
          navigate('/categories');
          if (lower.includes('add') || lower.includes('new') || lower.includes('create')) {
            setFlow({ type: 'category', step: 'add_name' });
            pushAiMessage('Opened your Categories page. What name would you like for the new category?', {
              listenAfter: true,
            });
          } else {
            setFlow({ type: 'category', step: 'action' });
            pushAiMessage(
              'Opened your Categories page. Would you like to add a new category or delete a custom category?',
              { listenAfter: true }
            );
          }
          return;
        }

        // 5. Open Analytics & Read Live Data + Ask for Specific Date
        if (/\b(analytics|report|reports|analysis|monthly analysis)\b/i.test(lower)) {
          navigate('/reports');
          const now = new Date();
          const [dash, rep] = await Promise.all([
            analyticsApi.dashboard(now.getMonth() + 1, now.getFullYear()),
            analyticsApi.reports(6),
          ]);
          const topCat = dash.topCategory?.categoryName || 'None';
          const topMethod = rep.paymentMethodBreakdown[0]?.paymentMethod || 'UPI';
          setFlow({ type: 'analytics', step: 'date' });
          pushAiMessage(
            `Opening your Analytics dashboard. This month you have spent ${dash.totalSpent} rupees out of ${dash.totalIncome} rupees income, with a ${dash.savingsRate.toFixed(0)}% savings rate. Your top category is ${topCat}, and your most used payment method is ${topMethod}. Which specific date's expenses would you like me to check? Say a date like "December 3", or say "done".`,
            { actionType: 'ANALYTICS_OPENED', listenAfter: true }
          );
          return;
        }

        // 6. Budgets page summary
        if (!hasAmount && /\b(budget|budgets)\b/i.test(lower)) {
          navigate('/budgets');
          const now = new Date();
          const budgets = await budgetApi.list(now.getMonth() + 1, now.getFullYear());
          const exceeded = budgets.filter((b) => b.alertLevel === 'EXCEEDED_100').length;
          pushAiMessage(
            `Opened your Budgets page. You have ${budgets.length} active budgets this month, with ${exceeded} exceeded. Say something like "Increase food budget by 500" to update any limit.`,
            { actionType: 'BUDGETS_OPENED', listenAfter: true }
          );
          return;
        }

        // 7. Full one-shot backend command (e.g. "I spent 500 on utensils", "Increase food budget by 500")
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
          invalidateFinanceQueries();
          toast.success(res.replyText);
          if (res.actionType === 'EXPENSE_ADDED') navigate('/expenses');
          else if (res.actionType === 'INCOME_ADDED') navigate('/income');
          else if (res.actionType === 'BUDGET_UPDATED') navigate('/budgets');
        }
        if (res.budgetExceededAlert) {
          toast.warning('Budget Limit Exceeded!', { description: res.replyText });
        }
        if (res.navigateTo) {
          navigate(res.navigateTo);
        }
        if (autoSpeak) {
          speak(res.spokenText, lang, false);
        }
      } catch (err: unknown) {
        const status = (err as { response?: { status?: number } })?.response?.status;
        const errMsg =
          status === 404
            ? 'AI endpoint not found (404). Please restart your backend server (mvn spring-boot:run).'
            : 'Sorry, I could not process that request. Please check that the backend server is running.';
        pushAiMessage(errMsg, { isAlert: true, listenAfter: false });
        toast.error(errMsg);
      } finally {
        setIsProcessing(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isProcessing, lang, autoSpeak, navigate, invalidateFinanceQueries, pushAiMessage, speak]
  );

  useEffect(() => {
    executeCommandRef.current = executeCommand;
  }, [executeCommand]);

  const handleLanguageChange = (newLang: AssistantLang) => {
    setLang(newLang);
    localStorage.setItem(LANG_STORAGE_KEY, newLang);
    stopSpeaking();
    setTimeout(() => {
      refetchBriefing().then((res) => {
        if (res.data) {
          pushAiMessage(res.data.openingGreetingText || res.data.displayText, {
            isAlert: res.data.anyBudgetExceeded,
            listenAfter: isOpen,
          });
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

  const handleToggleListening = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }
    if (!isSpeechRecognitionSupported()) {
      toast.error('Voice input is not supported in this browser. Please type your command.');
      setIsOpen(true);
      return;
    }
    setIsOpen(true);
    startListening();
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (inputText.trim()) {
      executeCommand(inputText);
    }
  };

  return (
    <div className="fixed bottom-4 right-4 z-50 sm:bottom-6 sm:right-6 flex flex-col items-end gap-3">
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
                      ? 'Listening... speak now'
                      : isProcessing
                        ? 'Thinking & updating...'
                        : isSpeaking
                          ? 'Speaking...'
                          : flow.type !== 'idle'
                            ? `Guided ${flow.type} mode`
                            : 'Voice & Smart Tracker'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={
                    isSpeaking
                      ? () => {
                          stopSpeaking();
                          setIsSpeaking(false);
                        }
                      : () => briefing && speak(briefing.openingGreetingText || briefing.spokenText, lang, true)
                  }
                  title={isSpeaking ? 'Stop speaking' : 'Hear today summary'}
                  className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                >
                  {isSpeaking ? <VolumeX className="h-4 w-4 text-destructive" /> : <Volume2 className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={handleOpenAssistant}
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
              {['Expense', 'Income and allowance', 'Analytics', 'Categories', 'Delete expense', 'Budgets'].map(
                (chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => executeCommand(chip)}
                    className="shrink-0 rounded-full border bg-background px-2.5 py-1 text-[11px] font-medium text-muted-foreground hover:border-primary hover:text-primary transition-colors"
                  >
                    {chip}
                  </button>
                )
              )}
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
                placeholder={flow.type !== 'idle' ? 'Speak or type your answer...' : 'Speak or type expense, income, analytics...'}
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
              if (briefing) speak(briefing.spokenText, lang, false);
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
          onClick={handleOpenAssistant}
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
