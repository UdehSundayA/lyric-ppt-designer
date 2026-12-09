import { useCallback, useEffect, useRef, useState } from 'react';
import { AFRICAN_VOICE_LANGUAGES, type VoiceLanguage } from '@/songBank';

export type { VoiceLanguage };
export type VoiceListenMode = 'single' | 'leader';

const STORAGE_KEY_LANG = 'lpd-voice-lang';
const VALID_LANG_SET = new Set<string>(AFRICAN_VOICE_LANGUAGES.map((l) => l.id));

function readStoredLanguage(fallback: VoiceLanguage): VoiceLanguage {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_LANG);
    if (raw && VALID_LANG_SET.has(raw)) {
      return raw as VoiceLanguage;
    }
  } catch {
    // Ignore storage quota/privacy restrictions
  }
  return fallback;
}

function writeStoredLanguage(lang: VoiceLanguage): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY_LANG, lang);
  } catch {
    // Ignore storage quota/privacy restrictions
  }
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  readonly isFinal: boolean;
  readonly length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionResultListLike {
  readonly length: number;
  [index: number]: SpeechRecognitionResultLike;
}

interface SpeechRecognitionEventLike {
  readonly resultIndex: number;
  readonly results: SpeechRecognitionResultListLike;
}

interface SpeechRecognitionErrorEventLike {
  readonly error: string;
  readonly message?: string;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

interface WindowWithSpeechRecognition extends Window {
  SpeechRecognition?: SpeechRecognitionCtor;
  webkitSpeechRecognition?: SpeechRecognitionCtor;
}

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as WindowWithSpeechRecognition;
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

function capWords(text: string, maxWords: number): string {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length <= maxWords) return words.join(' ');
  return words.slice(-maxWords).join(' ');
}

function mapSpeechError(code: string): string {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone permission was blocked. Allow mic access in your browser/app settings and try again.';
    case 'audio-capture':
      return 'No microphone was detected on this device. Connect a mic or type to pull a song.';
    case 'network':
      return 'Speech recognition requires an active speech service connection (offline browsers can still use Typing Pull).';
    case 'no-speech':
      return 'No speech was heard. Speak clearly near the mic and try again.';
    case 'language-not-supported':
      return 'Selected speech language pack is unavailable in this browser.';
    default:
      return `Voice recognition stopped (${code}).`;
  }
}

export interface UseVoiceRecognitionResult {
  supported: boolean;
  isListening: boolean;
  mode: VoiceListenMode;
  lang: VoiceLanguage;
  setLang: (lang: VoiceLanguage) => void;
  finalTranscript: string;
  interimTranscript: string;
  combinedTranscript: string;
  alternativeTranscripts: string[];
  notice: string | null;
  error: string | null;
  startListening: (mode: VoiceListenMode) => void;
  stopListening: () => void;
  clearTranscript: () => void;
}

export function useVoiceRecognition(
  initialLang: VoiceLanguage = 'en-NG',
): UseVoiceRecognitionResult {
  const resolvedInitial = readStoredLanguage(initialLang);

  const [supported] = useState<boolean>(() => getSpeechRecognitionConstructorSafe());
  const [isListening, setIsListening] = useState(false);
  const [mode, setMode] = useState<VoiceListenMode>('single');
  const [lang, setLangState] = useState<VoiceLanguage>(resolvedInitial);
  const [finalTranscript, setFinalTranscript] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [alternativeTranscripts, setAlternativeTranscripts] = useState<string[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const activeRef = useRef(false);
  const modeRef = useRef<VoiceListenMode>('single');
  const langRef = useRef<VoiceLanguage>(resolvedInitial);
  const restartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearRestartTimer = useCallback(() => {
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
  }, []);

  const teardownInstance = useCallback(() => {
    clearRestartTimer();
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    if (rec) {
      rec.onstart = null;
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.abort();
      } catch {
        // Ignore abort errors on already-ended instances
      }
    }
  }, [clearRestartTimer]);

  const stopListening = useCallback(() => {
    activeRef.current = false;
    teardownInstance();
    setIsListening(false);
    setInterimTranscript('');
    setAlternativeTranscripts([]);
  }, [teardownInstance]);

  const launchSession = useCallback(
    (targetMode: VoiceListenMode, targetLang: VoiceLanguage) => {
      const Ctor = getSpeechRecognitionCtor();
      if (!Ctor) {
        setError(
          'Voice recognition is not supported in this browser. Use Chrome, Edge, or Typing Pull instead.',
        );
        activeRef.current = false;
        setIsListening(false);
        return;
      }

      teardownInstance();

      const rec = new Ctor();
      rec.continuous = targetMode === 'leader';
      rec.interimResults = true;
      rec.lang = targetLang;
      rec.maxAlternatives = 3;

      rec.onstart = () => {
        if (!activeRef.current) return;
        setIsListening(true);
        setError(null);
      };

      rec.onresult = (event) => {
        let finalizedChunk = '';
        let interimChunk = '';
        const latestAlts: string[] = [];

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          const primaryText = result[0]?.transcript ?? '';
          if (result.isFinal) {
            finalizedChunk += `${primaryText} `;
          } else {
            interimChunk += `${primaryText} `;
          }

          for (let altIdx = 1; altIdx < Math.min(result.length, 3); altIdx++) {
            const altText = result[altIdx]?.transcript?.trim();
            if (altText && altText.toLowerCase() !== primaryText.trim().toLowerCase()) {
              latestAlts.push(altText);
            }
          }
        }

        if (finalizedChunk.trim()) {
          setFinalTranscript((prev) =>
            capWords(`${prev} ${finalizedChunk}`, targetMode === 'leader' ? 28 : 20),
          );
        }
        setInterimTranscript(interimChunk.trim());
        setAlternativeTranscripts(Array.from(new Set(latestAlts)).slice(0, 4));
      };

      rec.onerror = (event) => {
        const code = event.error;
        if (code === 'aborted') return;

        // Graceful fallback if browser lacks local speech pack for an African locale
        if (code === 'language-not-supported' && targetLang !== 'en-NG') {
          const label =
            AFRICAN_VOICE_LANGUAGES.find((l) => l.id === targetLang)?.label ?? targetLang;
          langRef.current = 'en-NG';
          setLangState('en-NG');
          writeStoredLanguage('en-NG');
          setError(null);
          setNotice(
            `${label} speech pack isn't installed in this browser — switched mic to English (Nigeria) with African phonetic matching.`,
          );
          if (activeRef.current) {
            clearRestartTimer();
            restartTimerRef.current = setTimeout(() => {
              if (activeRef.current) {
                launchSession(modeRef.current, 'en-NG');
              }
            }, 150);
          }
          return;
        }

        // Ignore transient silence during continuous worship-leader listening
        if (code === 'no-speech' && modeRef.current === 'leader' && activeRef.current) {
          return;
        }

        const fatal =
          code === 'not-allowed' ||
          code === 'service-not-allowed' ||
          code === 'audio-capture' ||
          code === 'language-not-supported';

        setError(mapSpeechError(code));
        if (fatal || modeRef.current === 'single') {
          activeRef.current = false;
          setIsListening(false);
          setInterimTranscript('');
          setAlternativeTranscripts([]);
        }
      };

      rec.onend = () => {
        if (activeRef.current && modeRef.current === 'leader') {
          clearRestartTimer();
          restartTimerRef.current = setTimeout(() => {
            if (activeRef.current && modeRef.current === 'leader') {
              launchSession('leader', langRef.current);
            }
          }, 250);
          return;
        }

        activeRef.current = false;
        setIsListening(false);
        setInterimTranscript('');
      };

      recognitionRef.current = rec;
      try {
        rec.start();
      } catch (err) {
        activeRef.current = false;
        setIsListening(false);
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to start microphone recognition.',
        );
      }
    },
    [clearRestartTimer, teardownInstance],
  );

  const startListening = useCallback(
    (targetMode: VoiceListenMode) => {
      activeRef.current = true;
      modeRef.current = targetMode;
      setMode(targetMode);
      setError(null);
      setNotice(null);
      if (targetMode === 'single') {
        setFinalTranscript('');
        setInterimTranscript('');
        setAlternativeTranscripts([]);
      }
      launchSession(targetMode, langRef.current);
    },
    [launchSession],
  );

  const setLang = useCallback(
    (nextLang: VoiceLanguage) => {
      langRef.current = nextLang;
      setLangState(nextLang);
      setNotice(null);
      writeStoredLanguage(nextLang);
      if (activeRef.current) {
        launchSession(modeRef.current, nextLang);
      }
    },
    [launchSession],
  );

  const clearTranscript = useCallback(() => {
    setFinalTranscript('');
    setInterimTranscript('');
    setAlternativeTranscripts([]);
    setError(null);
  }, []);

  useEffect(() => {
    return () => {
      activeRef.current = false;
      teardownInstance();
    };
  }, [teardownInstance]);

  const combinedTranscript = `${finalTranscript} ${interimTranscript}`.trim();

  return {
    supported,
    isListening,
    mode,
    lang,
    setLang,
    finalTranscript,
    interimTranscript,
    combinedTranscript,
    alternativeTranscripts,
    notice,
    error,
    startListening,
    stopListening,
    clearTranscript,
  };
}

function getSpeechRecognitionConstructorSafe(): boolean {
  return getSpeechRecognitionCtor() !== null;
}
