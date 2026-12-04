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

const FEMALE_VOICE_HINTS = [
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
  'male',
];

export function selectIndianFemaleVoice(lang: AssistantLang): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  const targetBcp = getBcp47(lang).toLowerCase();
  const shortCode = lang.toLowerCase();

  let bestVoice: SpeechSynthesisVoice | null = null;
  let bestScore = -999;

  for (const voice of voices) {
    const vLang = voice.lang.toLowerCase().replace('_', '-');
    const vName = voice.name.toLowerCase();
    let score = 0;

    if (vLang === targetBcp) score += 60;
    else if (vLang.startsWith(shortCode + '-')) score += 35;
    else if (vLang.startsWith(shortCode)) score += 20;
    else if (vLang.endsWith('-in')) score += 10;

    if (vName.includes('india') || vName.includes('indian')) score += 15;
    if (vName.includes('natural') || vName.includes('online') || vName.includes('neural')) score += 25;
    if (vName.includes('google') || vName.includes('microsoft')) score += 10;

    if (FEMALE_VOICE_HINTS.some((hint) => vName.includes(hint))) score += 35;
    if (MALE_VOICE_HINTS.some((hint) => vName.includes(hint))) score -= 45;

    if (score > bestScore) {
      bestScore = score;
      bestVoice = voice;
    }
  }

  return bestVoice;
}

export function stopSpeaking(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

export function speakText(
  text: string,
  lang: AssistantLang,
  options?: {
    onStart?: () => void;
    onEnd?: () => void;
    onError?: () => void;
  }
): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text.trim()) {
    return false;
  }

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = getBcp47(lang);
    utterance.rate = 0.98;
    utterance.pitch = 1.06;
    utterance.volume = 1;

    const voice = selectIndianFemaleVoice(lang);
    if (voice) {
      utterance.voice = voice;
    }

    utterance.onstart = () => options?.onStart?.();
    utterance.onend = () => options?.onEnd?.();
    utterance.onerror = () => options?.onError?.();

    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    options?.onError?.();
    return false;
  }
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

  const recognition = new RecognitionCtor();
  recognition.lang = getBcp47(lang);
  recognition.interimResults = true;
  recognition.continuous = false;
  recognition.maxAlternatives = 1;

  let finalTranscript = '';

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
      callbacks.onInterim(interim.trim());
    }
    if (finalTranscript.trim()) {
      callbacks.onFinal(finalTranscript.trim());
    }
  };

  recognition.onerror = (event: { error: string }) => {
    const msg =
      event.error === 'not-allowed'
        ? 'Microphone permission denied. Please allow mic access in your browser.'
        : event.error === 'no-speech'
          ? 'No speech detected. Please try speaking again.'
          : `Voice error: ${event.error}`;
    callbacks.onError(msg);
  };

  recognition.onend = () => {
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
}
