import type { AssistantLang } from '@/types';

export interface VoiceLanguageOption {
  code: AssistantLang;
  bcp47: string;
  label: string;
  nativeLabel: string;
}

export const VOICE_LANGUAGES: VoiceLanguageOption[] = [
  { code: 'en', bcp47: 'en-IN', label: 'English (India)', nativeLabel: 'English' },
  { code: 'hi', bcp47: 'hi-IN', label: 'Hindi', nativeLabel: 'हिन्दी' },
  { code: 'kn', bcp47: 'kn-IN', label: 'Kannada', nativeLabel: 'ಕನ್ನಡ' },
  { code: 'ta', bcp47: 'ta-IN', label: 'Tamil', nativeLabel: 'தமிழ்' },
  { code: 'te', bcp47: 'te-IN', label: 'Telugu', nativeLabel: 'తెలుగు' },
];

export const LANG_STORAGE_KEY = 'spendwise_ai_lang';
export const AUTO_SPEAK_STORAGE_KEY = 'spendwise_ai_autospeak';

export function getBcp47(lang: AssistantLang): string {
  return VOICE_LANGUAGES.find((l) => l.code === lang)?.bcp47 ?? 'en-IN';
}

const INDIAN_FEMALE_VOICE_HINTS = [
  'neerja',
  'swara',
  'sapna',
  'pallavi',
  'shruti',
  'lekha',
  'veena',
  'heera',
  'kalpana',
  'priya',
  'kanya',
  'aditi',
  'raveena',
  'meera',
  'ananya',
  'female',
  'woman',
];

const MALE_VOICE_HINTS = [
  'prabhat',
  'madhur',
  'gagan',
  'valluvar',
  'mohan',
  'ravi',
  'hemant',
  'david',
  'mark',
  'daniel',
  'george',
  'male',
];

let cachedVoices: SpeechSynthesisVoice[] = [];
let activeUtterance: SpeechSynthesisUtterance | null = null;
let keepAliveTimer: ReturnType<typeof setInterval> | null = null;
let speechCancelled = false;

export function initVoices(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  const load = () => {
    const list = window.speechSynthesis.getVoices();
    if (list.length > 0) {
      cachedVoices = list;
    }
  };
  load();
  window.speechSynthesis.onvoiceschanged = load;
}

export function selectIndianFemaleVoice(lang: AssistantLang): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  const pool = voices.length > 0 ? voices : cachedVoices;
  if (!pool.length) return null;

  const targetBcp = getBcp47(lang).toLowerCase();
  const shortCode = lang.toLowerCase();

  let bestVoice: SpeechSynthesisVoice | null = null;
  let bestScore = -999;

  for (const voice of pool) {
    const vLang = voice.lang.toLowerCase().replace('_', '-');
    const vName = voice.name.toLowerCase();
    let score = 0;

    // Strongly prioritize exact Indian locale (en-IN, hi-IN, kn-IN, ta-IN, te-IN)
    if (vLang === targetBcp) score += 90;
    else if (vLang.startsWith(shortCode + '-') && vLang.endsWith('-in')) score += 80;
    else if (vLang.startsWith(shortCode + '-')) score += 30;
    else if (vLang.startsWith(shortCode)) score += 20;
    else if (vLang.endsWith('-in')) score += 15;
    else score -= 30;

    // Strongly prioritize Natural / Neural / Online Indian voices for fluency
    if (vName.includes('natural') || vName.includes('online') || vName.includes('neural')) score += 50;
    if (vName.includes('india') || vName.includes('indian')) score += 25;
    if (vName.includes('google') || vName.includes('microsoft')) score += 10;

    // Prioritize Indian female voices
    if (INDIAN_FEMALE_VOICE_HINTS.some((hint) => vName.includes(hint))) score += 40;
    if (MALE_VOICE_HINTS.some((hint) => vName.includes(hint))) score -= 60;

    if (score > bestScore) {
      bestScore = score;
      bestVoice = voice;
    }
  }

  return bestVoice;
}

function clearKeepAlive(): void {
  if (keepAliveTimer) {
    clearInterval(keepAliveTimer);
    keepAliveTimer = null;
  }
}

export function stopSpeaking(): void {
  speechCancelled = true;
  clearKeepAlive();
  if (activeUtterance) {
    activeUtterance.onend = null;
    activeUtterance.onerror = null;
    activeUtterance = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
      window.speechSynthesis.cancel();
    }
  }
}

function splitIntoFluentChunks(text: string): string[] {
  const normalized = text
    .replace(/₹\s*(\d+)/g, '$1 rupees')
    .replace(/\s+/g, ' ')
    .trim();
  const rawChunks = normalized.split(/(?<=[.!?।])\s+/);
  return rawChunks.map((c) => c.trim()).filter((c) => c.length > 0);
}

export function speakText(
  text: string,
  lang: AssistantLang,
  options?: {
    onStart?: () => void;
    onEnd?: () => void;
    onError?: (reason?: string) => void;
  }
): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text.trim()) {
    return false;
  }

  const chunks = splitIntoFluentChunks(text);
  if (chunks.length === 0) return false;

  stopSpeaking();
  speechCancelled = false;

  const speakChunk = (index: number, useSelectedVoice: boolean) => {
    if (speechCancelled) return;
    if (index >= chunks.length) {
      clearKeepAlive();
      activeUtterance = null;
      options?.onEnd?.();
      return;
    }

    try {
      const utterance = new SpeechSynthesisUtterance(chunks[index]);
      utterance.lang = getBcp47(lang);
      utterance.rate = 0.96;
      utterance.pitch = 1.03;
      utterance.volume = 1;

      if (useSelectedVoice) {
        const voice = selectIndianFemaleVoice(lang);
        if (voice) {
          utterance.voice = voice;
        }
      }

      utterance.onstart = () => {
        if (index === 0) {
          options?.onStart?.();
        }
        clearKeepAlive();
        keepAliveTimer = setInterval(() => {
          if (window.speechSynthesis.speaking && !window.speechSynthesis.paused) {
            window.speechSynthesis.pause();
            window.speechSynthesis.resume();
          }
        }, 10000);
      };

      utterance.onend = () => {
        clearKeepAlive();
        activeUtterance = null;
        if (!speechCancelled) {
          speakChunk(index + 1, useSelectedVoice);
        }
      };

      utterance.onerror = (ev) => {
        clearKeepAlive();
        activeUtterance = null;
        if (speechCancelled) return;
        if (useSelectedVoice && utterance.voice) {
          speakChunk(index, false);
          return;
        }
        options?.onError?.(ev.error || 'speech-error');
      };

      activeUtterance = utterance;
      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
      }
      window.speechSynthesis.speak(utterance);
    } catch {
      clearKeepAlive();
      options?.onError?.('exception');
    }
  };

  speakChunk(0, true);
  return true;
}

export interface SpeechRecognitionHandle {
  stop: () => void;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function isSpeechRecognitionSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as Record<string, unknown>;
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

export function startSpeechRecognition(
  lang: AssistantLang,
  callbacks: {
    onInterim: (text: string) => void;
    onFinal: (text: string) => void;
    onError: (message: string) => void;
    onEnd: () => void;
  }
): SpeechRecognitionHandle | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  const RecognitionCtor = w.SpeechRecognition || w.webkitSpeechRecognition;
  if (!RecognitionCtor) {
    callbacks.onError('Voice recognition is not supported in this browser. Please use Chrome or Edge, or type below.');
    return null;
  }

  try {
    const recognition = new RecognitionCtor();
    recognition.lang = getBcp47(lang);
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;

    let finalTranscript = '';
    let latestInterim = '';
    let deliveredFinal = false;

    const deliver = (text: string) => {
      if (deliveredFinal || !text.trim()) return;
      deliveredFinal = true;
      callbacks.onFinal(text.trim());
    };

    recognition.onresult = (event: SpeechRecognitionEventLike) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const transcript = result[0]?.transcript ?? '';
        if (result.isFinal) {
          finalTranscript += transcript + ' ';
        } else {
          interim += transcript;
        }
      }
      if (interim.trim()) {
        latestInterim = interim.trim();
        callbacks.onInterim(latestInterim);
      }
      if (finalTranscript.trim()) {
        deliver(finalTranscript);
      }
    };

    recognition.onerror = (event: { error: string }) => {
      const msg =
        event.error === 'not-allowed' || event.error === 'service-not-allowed'
          ? 'Microphone permission denied. Please allow mic access in your browser.'
          : event.error === 'no-speech'
            ? 'No speech detected. Please speak clearly into your microphone.'
            : event.error === 'network'
              ? 'Voice recognition network error. Chrome/Edge requires internet for speech-to-text, or you can type below.'
              : `Voice error: ${event.error}`;
      callbacks.onError(msg);
    };

    recognition.onend = () => {
      if (!deliveredFinal && latestInterim) {
        deliver(latestInterim);
      }
      callbacks.onEnd();
    };

    recognition.start();
    return {
      stop: () => {
        try {
          recognition.stop();
        } catch {
          // ignore
        }
      },
    };
  } catch (err) {
    callbacks.onError(err instanceof Error ? err.message : 'Could not start microphone.');
    return null;
  }
}
