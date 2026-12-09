import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CornerDownLeft,
  Keyboard,
  Mic,
  MicOff,
  Radio,
  RotateCcw,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import {
  useVoiceRecognition,
  type VoiceLanguage,
  type VoiceListenMode,
} from '@/hooks/useVoiceRecognition';
import {
  AFRICAN_VOICE_LANGUAGES,
  findMatchingSlideIndex,
  matchSongsFromSpeechOrTyping,
  normalizeSongKey,
  shouldAutoPullMatch,
  type SongQuickMatch,
  type VoiceLanguageGroup,
} from '@/songBank';
import { useAppStore } from '@/store';

export interface QuickPullBarProps {
  variant?: 'embedded' | 'modal';
  onClose?: () => void;
  autoFocus?: boolean;
  initialVoiceMode?: VoiceListenMode | null;
}

const LANGUAGE_GROUPS: VoiceLanguageGroup[] = [
  'Nigerian',
  'African',
  'International',
];

export function QuickPullBar({
  variant = 'embedded',
  onClose,
  autoFocus = false,
  initialVoiceMode = null,
}: QuickPullBarProps) {
  const songBank = useAppStore((s) => s.songBank);
  const service = useAppStore((s) => s.service);
  const selectedSongId = useAppStore((s) => s.selectedSongId);
  const selectedSlideId = useAppStore((s) => s.selectedSlideId);
  const pullOrFocusSongFromBank = useAppStore((s) => s.pullOrFocusSongFromBank);
  const setActiveMobileTab = useAppStore((s) => s.setActiveMobileTab);

  const [typedQuery, setTypedQuery] = useState('');
  const [inputSource, setInputSource] = useState<'typing' | 'voice'>('typing');
  const [autoPullEnabled, setAutoPullEnabled] = useState(true);
  const [highlightedIdx, setHighlightedIdx] = useState(0);
  const [feedback, setFeedback] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const lastAutoPulledRef = useRef<{ key: string; timestamp: number } | null>(null);
  const initialVoiceStartedRef = useRef(false);

  const voice = useVoiceRecognition('en-NG');
  const { startListening } = voice;

  useEffect(() => {
    if (autoFocus) {
      inputRef.current?.focus();
    }
  }, [autoFocus]);

  useEffect(() => {
    if (initialVoiceMode && !initialVoiceStartedRef.current) {
      initialVoiceStartedRef.current = true;
      setInputSource('voice');
      startListening(initialVoiceMode);
    }
  }, [initialVoiceMode, startListening]);

  const setlistKeys = useMemo(() => {
    const idSet = new Set<string>();
    const keySet = new Set<string>();
    for (const song of service.songs) {
      if (song.songBankId) idSet.add(song.songBankId);
      keySet.add(normalizeSongKey(song.title, song.artist));
    }
    return { idSet, keySet };
  }, [service.songs]);

  const activeQuery =
    inputSource === 'voice'
      ? voice.combinedTranscript || typedQuery
      : typedQuery || voice.combinedTranscript;

  const activeMatchMode =
    inputSource === 'voice' && voice.combinedTranscript ? 'voice' : 'typing';

  const matches = useMemo(
    () =>
      matchSongsFromSpeechOrTyping(songBank, activeQuery, {
        mode: activeMatchMode,
        maxResults: 5,
        alternatives:
          activeMatchMode === 'voice' ? voice.alternativeTranscripts : undefined,
      }),
    [songBank, activeQuery, activeMatchMode, voice.alternativeTranscripts],
  );

  useEffect(() => {
    setHighlightedIdx(0);
  }, [matches.length, activeQuery]);

  const executePullMatch = useCallback(
    async (match: SongQuickMatch, isAuto = false) => {
      const hint =
        match.matchedLine ??
        (activeMatchMode === 'voice' ? voice.combinedTranscript : typedQuery);

      const res = await pullOrFocusSongFromBank(match.entry.id, {
        lyricHint: hint,
      });
      if (!res) return;

      const slideLabel = `Slide ${res.slideIndex + 1}`;
      const prefix = isAuto ? 'Auto-pulled' : res.action === 'focused' ? 'Jumped to' : 'Pulled';
      setFeedback(`${prefix} "${res.song.title}" → ${slideLabel}`);

      if (!isAuto && variant === 'modal') {
        if (window.innerWidth < 1024) {
          setActiveMobileTab('preview');
        }
        if (!(voice.isListening && voice.mode === 'leader')) {
          onClose?.();
        }
      } else if (!isAuto && window.innerWidth < 1024 && variant === 'embedded') {
        setActiveMobileTab('preview');
      }
    },
    [
      activeMatchMode,
      onClose,
      pullOrFocusSongFromBank,
      setActiveMobileTab,
      typedQuery,
      variant,
      voice.combinedTranscript,
      voice.isListening,
      voice.mode,
    ],
  );

  // Continuous "Listen to Song Leader" auto-pull: prevents re-triggering identical (song, slide)
  useEffect(() => {
    if (!voice.isListening || voice.mode !== 'leader' || !autoPullEnabled) return;
    if (inputSource !== 'voice') return;

    const top = matches[0];
    if (!shouldAutoPullMatch(top)) return;

    const hint = top.matchedLine ?? voice.combinedTranscript;
    const existingSetlistSong = service.songs.find(
      (s) =>
        s.songBankId === top.entry.id ||
        normalizeSongKey(s.title, s.artist) ===
          normalizeSongKey(top.entry.title, top.entry.artist),
    );
    const predictedSlideIndex = existingSetlistSong
      ? (findMatchingSlideIndex(existingSetlistSong.slides, hint) ?? 0)
      : 0;

    if (existingSetlistSong && existingSetlistSong.id === selectedSongId) {
      const targetSlideId = existingSetlistSong.slides[predictedSlideIndex]?.id;
      if (targetSlideId && targetSlideId === selectedSlideId) {
        return;
      }
    }

    const triggerKey = `${top.entry.id}:${predictedSlideIndex}`;
    const now = Date.now();
    const last = lastAutoPulledRef.current;
    if (last && last.key === triggerKey && now - last.timestamp < 4000) {
      return;
    }

    lastAutoPulledRef.current = { key: triggerKey, timestamp: now };
    void executePullMatch(top, true);
  }, [
    autoPullEnabled,
    executePullMatch,
    inputSource,
    matches,
    selectedSlideId,
    selectedSongId,
    service.songs,
    voice.combinedTranscript,
    voice.isListening,
    voice.mode,
  ]);

  const handleToggleVoice = (targetMode: VoiceListenMode) => {
    if (voice.isListening && voice.mode === targetMode) {
      voice.stopListening();
      return;
    }
    setInputSource('voice');
    voice.startListening(targetMode);
  };

  const handleTypingKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' && matches.length > 0) {
      e.preventDefault();
      setHighlightedIdx((prev) => (prev + 1) % matches.length);
    } else if (e.key === 'ArrowUp' && matches.length > 0) {
      e.preventDefault();
      setHighlightedIdx((prev) => (prev - 1 + matches.length) % matches.length);
    } else if (e.key === 'Enter' && matches.length > 0) {
      e.preventDefault();
      const target = matches[highlightedIdx] ?? matches[0];
      if (target) {
        void executePullMatch(target, false);
      }
    } else if (e.key === 'Escape' && variant === 'modal') {
      e.preventDefault();
      onClose?.();
    }
  };

  return (
    <section
      aria-label="Quick Pull Song by Typing or Voice"
      className={`rounded-2xl border p-4 space-y-3 ${
        variant === 'modal'
          ? 'border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900'
          : 'border-indigo-500/30 bg-gradient-to-br from-indigo-500/5 via-white to-amber-500/5 dark:border-indigo-500/35 dark:from-indigo-950/35 dark:via-slate-900 dark:to-slate-900'
      }`}
    >
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Quick Pull: Type or Speak
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Supports English, Yoruba, Igbo, Hausa, Pidgin, Swahili, Zulu & more.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Voice recognition language"
            data-help-title="Mic Language / Accent"
            data-help="Pick Nigerian English, Yorùbá, Igbo, Hausa, Swahili, Zulu, French, or International English."
            value={voice.lang}
            onChange={(e) => voice.setLang(e.target.value as VoiceLanguage)}
            className="min-h-[36px] max-w-[180px] rounded-lg border border-slate-300 bg-white px-2 text-[11px] font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            {LANGUAGE_GROUPS.map((group) => (
              <optgroup key={group} label={group}>
                {AFRICAN_VOICE_LANGUAGES.filter((l) => l.group === group).map((langOpt) => (
                  <option key={langOpt.id} value={langOpt.id}>
                    {langOpt.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>

          {variant === 'modal' && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Quick Pull"
              className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl border border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Mode 1: Typing + Mode 2: Mic Controls */}
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Keyboard
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            ref={inputRef}
            type="text"
            aria-label="Type song title, lyric, or meaning to pull"
            data-help="Type a title, lyric snippet, or worship meaning (in English or African languages) and press Enter to pull."
            value={typedQuery}
            onChange={(e) => {
              setTypedQuery(e.target.value);
              setInputSource('typing');
            }}
            onKeyDown={handleTypingKeyDown}
            placeholder="Type title, Nigerian/African lyric, or meaning… (Enter pulls)"
            className="w-full min-h-[46px] rounded-xl border border-slate-300 bg-white pl-9 pr-20 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
          <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1">
            {typedQuery && (
              <button
                type="button"
                onClick={() => setTypedQuery('')}
                aria-label="Clear typed query"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
            <span className="hidden sm:inline-flex items-center gap-0.5 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
              <CornerDownLeft className="h-3 w-3" aria-hidden="true" />
              Pull
            </span>
          </div>
        </div>

        {/* Voice Actions */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={!voice.supported}
            onClick={() => handleToggleVoice('single')}
            data-help-title="Speak to Pull"
            data-help="Speak one song title or lyric phrase into your mic to find and pull matching slides."
            className={`inline-flex min-h-[46px] items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-45 ${
              voice.isListening && voice.mode === 'single'
                ? 'border-rose-500 bg-rose-600 text-white shadow-sm'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800'
            }`}
          >
            {voice.isListening && voice.mode === 'single' ? (
              <>
                <MicOff className="h-4 w-4" aria-hidden="true" />
                Stop Mic
              </>
            ) : (
              <>
                <Mic className="h-4 w-4 text-indigo-500" aria-hidden="true" />
                Speak to Pull
              </>
            )}
          </button>

          <button
            type="button"
            disabled={!voice.supported}
            onClick={() => handleToggleVoice('leader')}
            data-help-title="Listen to Song Leader (Live)"
            data-help="Continuously listens while a worship leader sings and auto-pulls matching songs and slides."
            className={`inline-flex min-h-[46px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-45 ${
              voice.isListening && voice.mode === 'leader'
                ? 'bg-rose-600 text-white shadow-md shadow-rose-600/25'
                : 'bg-indigo-600 text-white hover:bg-indigo-500'
            }`}
          >
            <Radio
              className={`h-4 w-4 ${
                voice.isListening && voice.mode === 'leader' ? 'animate-pulse' : ''
              }`}
              aria-hidden="true"
            />
            {voice.isListening && voice.mode === 'leader' ? (
              <>
                <span>Listening Live</span>
                <span className="rounded bg-white/25 px-1.5 py-0.5 text-[9px] font-extrabold tracking-wider">
                  LIVE
                </span>
              </>
            ) : (
              <span>Listen to Leader</span>
            )}
          </button>
        </div>
      </div>

      {/* Leader Mode Options & Live Transcript */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-slate-700 dark:text-slate-300">
          <input
            type="checkbox"
            checked={autoPullEnabled}
            onChange={(e) => setAutoPullEnabled(e.target.checked)}
            className="h-4 w-4 rounded accent-indigo-600"
          />
          <span>Auto-pull high-confidence matches while listening to leader</span>
        </label>

        {!voice.supported && (
          <span className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
            Voice API unavailable in this browser — Typing Quick-Pull works offline anytime.
          </span>
        )}
      </div>

      {(voice.combinedTranscript || voice.isListening) && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-950">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <Volume2
              className={`h-4 w-4 shrink-0 ${
                voice.isListening ? 'text-rose-500 animate-pulse' : 'text-slate-400'
              }`}
              aria-hidden="true"
            />
            <p className="truncate text-slate-700 dark:text-slate-200">
              {voice.finalTranscript && <span>{voice.finalTranscript} </span>}
              {voice.interimTranscript && (
                <span className="italic text-indigo-600 dark:text-indigo-300">
                  {voice.interimTranscript}
                </span>
              )}
              {!voice.combinedTranscript && (
                <span className="text-slate-400">
                  Listening… speak a song title or let the song leader sing a line.
                </span>
              )}
            </p>
          </div>
          {voice.combinedTranscript && (
            <button
              type="button"
              onClick={voice.clearTranscript}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-500 hover:bg-slate-200 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              Reset Buffer
            </button>
          )}
        </div>
      )}

      {voice.notice && (
        <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs font-medium text-amber-800 dark:text-amber-200">
          {voice.notice}
        </div>
      )}

      {voice.error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-200"
        >
          {voice.error}
        </div>
      )}

      {feedback && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
          <span className="flex items-center gap-1.5">
            <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
            {feedback}
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss pull feedback"
            className="rounded p-1 hover:bg-emerald-500/20"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Ranked Quick-Pull Results */}
      {activeQuery.trim() && (
        <div className="space-y-1.5">
          {matches.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-300 px-3 py-3 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
              No Song Bank match found for “{activeQuery}”.
            </p>
          ) : (
            <ul aria-label="Quick pull matches" className="space-y-1.5">
              {matches.map((match, idx) => {
                const isHighlighted = idx === highlightedIdx;
                const alreadyInSetlist =
                  setlistKeys.idSet.has(match.entry.id) ||
                  setlistKeys.keySet.has(
                    normalizeSongKey(match.entry.title, match.entry.artist),
                  );
                const badgeColor =
                  match.confidence >= 80
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : match.confidence >= 60
                      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300';

                return (
                  <li
                    key={match.entry.id}
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 transition ${
                      isHighlighted
                        ? 'border-indigo-500 bg-indigo-500/10'
                        : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950/70'
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-sm font-bold text-slate-900 dark:text-white">
                          {match.entry.title}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${badgeColor}`}
                        >
                          {match.confidence}% match
                        </span>
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                          via {match.matchedVia}
                        </span>
                        {match.entry.language && (
                          <span className="rounded bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                            {match.entry.language}
                          </span>
                        )}
                        <span className="rounded bg-indigo-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700 dark:text-indigo-300">
                          {match.entry.category}
                        </span>
                        {match.entry.keySignature && (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            Key {match.entry.keySignature}
                          </span>
                        )}
                      </div>
                      {match.matchedLine && (
                        <p className="truncate text-xs italic text-amber-800 dark:text-amber-200">
                          “…{match.matchedLine}…”
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => void executePullMatch(match, false)}
                      className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl bg-indigo-600 px-3 text-xs font-bold text-white hover:bg-indigo-500"
                    >
                      {alreadyInSetlist ? 'Jump to Slide' : 'Pull to Slides'}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
