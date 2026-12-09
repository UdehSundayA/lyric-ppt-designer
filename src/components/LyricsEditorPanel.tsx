import { useMemo, useRef, useState } from 'react';
import { AlertCircle, BookmarkPlus, Check, RefreshCw } from 'lucide-react';
import type { LinesPerSlide, Song, SongCategory } from '@/types';
import { parseLyricsToSlides } from '@/parser';
import { useAppStore } from '@/store';

const CATEGORIES: SongCategory[] = ['Praise', 'Worship', 'Special Song'];
const QUICK_TAGS = ['[Verse 1]', '[Chorus]', '[Bridge]', '[Repeat]', '[Tag]', '[Outro]'];

export interface LyricsEditorPanelProps {
  song: Song;
}

export function LyricsEditorPanel({ song }: LyricsEditorPanelProps) {
  const service = useAppStore((s) => s.service);
  const updateSong = useAppStore((s) => s.updateSong);
  const reparseSong = useAppStore((s) => s.reparseSong);
  const saveSetlistSongToBank = useAppStore((s) => s.saveSetlistSongToBank);

  const [bankFeedback, setBankFeedback] = useState<'added' | 'updated' | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const parseWarnings = useMemo(() => {
    if (!song.rawLyrics.trim()) return [];
    return parseLyricsToSlides({
      songId: song.id,
      songTitle: song.title,
      artist: song.artist,
      rawLyrics: song.rawLyrics,
      linesPerSlide: song.linesPerSlideOverride ?? service.defaultLinesPerSlide,
      lyricSizePt: service.typography.lyricSizePt,
      headingSizePt: service.typography.headingSizePt,
      minAutoFitSizePt: service.typography.minAutoFitSizePt,
      autoFitStepPt: service.typography.autoFitStepPt,
      slideWidthIn: service.layout.slideWidthIn,
      slideHeightIn: service.layout.slideHeightIn,
      safeMarginIn: service.layout.safeMarginIn,
      lyricsTopIn: service.layout.lyricsTopIn,
    }).warnings;
  }, [song, service.defaultLinesPerSlide, service.typography, service.layout]);

  const insertSectionTag = (tagText: string) => {
    const el = textareaRef.current;
    if (!el) {
      const next = song.rawLyrics
        ? `${song.rawLyrics.trimEnd()}\n\n${tagText}\n`
        : `${tagText}\n`;
      updateSong(song.id, { rawLyrics: next });
      return;
    }

    const start = el.selectionStart ?? song.rawLyrics.length;
    const end = el.selectionEnd ?? start;
    const before = song.rawLyrics.slice(0, start);
    const after = song.rawLyrics.slice(end);
    const prefix = before.length === 0 || before.endsWith('\n') ? '' : '\n\n';
    const suffix = after.startsWith('\n') ? '' : '\n';
    const next = `${before}${prefix}${tagText}${suffix}${after}`;
    updateSong(song.id, { rawLyrics: next });
  };

  const hasManualEdits = song.slides.some((sl) => sl.isManuallyEdited);

  return (
    <div className="space-y-4">
      {/* Song Metadata */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label
            htmlFor="song-title-input"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
          >
            Song Title
          </label>
          <input
            id="song-title-input"
            type="text"
            value={song.title}
            onChange={(e) => updateSong(song.id, { title: e.target.value })}
            placeholder="Song title"
            className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>

        <div>
          <label
            htmlFor="song-artist-input"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
          >
            Artist / Worship Team (optional)
          </label>
          <input
            id="song-artist-input"
            type="text"
            value={song.artist ?? ''}
            onChange={(e) => updateSong(song.id, { artist: e.target.value || undefined })}
            placeholder="e.g. Elevation Worship"
            className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>
      </div>

      {/* Category + Lines Per Slide Override */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <span
            data-help-title="Mood Category"
            data-help="Tailors slide colors for Praise (warm vibrant), Worship (calm deep), or Special Song."
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
          >
            Song Category
          </span>
          <div className="grid grid-cols-3 gap-1.5">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => updateSong(song.id, { category: cat })}
                className={`min-h-[44px] rounded-xl border px-2 text-xs font-semibold transition ${
                  song.category === cat
                    ? 'border-indigo-500 bg-indigo-600 text-white'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div>
          <span
            data-help-title="Lines per Slide"
            data-help="Choose 2 or 3 lyric lines per slide for this song without splitting any line mid-way."
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
          >
            Lines per Slide (this song)
          </span>
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { label: `Auto (${service.defaultLinesPerSlide})`, val: undefined },
                { label: '2 Lines', val: 2 as LinesPerSlide },
                { label: '3 Lines', val: 3 as LinesPerSlide },
              ] as const
            ).map((opt) => {
              const active = song.linesPerSlideOverride === opt.val;
              return (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => updateSong(song.id, { linesPerSlideOverride: opt.val })}
                  className={`min-h-[44px] rounded-xl border px-2 text-xs font-semibold transition ${
                    active
                      ? 'border-indigo-500 bg-indigo-600 text-white'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Quick Section Tags */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Quick Section Tags
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!song.rawLyrics.trim()}
              data-help="Store or update this song inside your offline Song Bank for future services."
              onClick={async () => {
                const res = await saveSetlistSongToBank(song.id);
                if (!res) return;
                setBankFeedback(res);
                setTimeout(() => setBankFeedback(null), 2000);
              }}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-indigo-400/50 bg-indigo-500/10 px-2.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-500/20 disabled:opacity-40 dark:text-indigo-300"
            >
              {bankFeedback ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                  {bankFeedback === 'updated' ? 'Updated in Bank' : 'Saved to Bank'}
                </>
              ) : (
                <>
                  <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  {song.songBankId ? 'Update in Bank' : 'Save to Bank'}
                </>
              )}
            </button>
            {hasManualEdits && (
              <button
                type="button"
                onClick={() => reparseSong(song.id)}
                data-help="Rebuild all slides freshly from the lyrics box (overwrites manual split/merge edits)."
                className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-amber-400/50 bg-amber-500/10 px-2.5 text-xs font-semibold text-amber-700 hover:bg-amber-500/20 dark:text-amber-300"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Re-parse from lyrics
              </button>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {QUICK_TAGS.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => insertSectionTag(tag)}
              className="min-h-[36px] rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              + {tag.slice(1, -1)}
            </button>
          ))}
        </div>
      </div>

      {/* Lyrics Textarea */}
      <div>
        <label
          htmlFor="song-lyrics-textarea"
          className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
        >
          Lyrics
        </label>
        <textarea
          ref={textareaRef}
          id="song-lyrics-textarea"
          rows={12}
          value={song.rawLyrics}
          onChange={(e) => updateSong(song.id, { rawLyrics: e.target.value })}
          data-help="Paste or edit lyrics here. Blank lines start a new slide; [Verse]/[Chorus] become small cue labels."
          placeholder="Paste song lyrics here. Separate slides with blank lines."
          className="w-full rounded-xl border border-slate-300 bg-white p-3.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
        />
      </div>

      {/* Parser Warnings */}
      {parseWarnings.length > 0 && (
        <div className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-3 space-y-1">
          {parseWarnings.map((warn, i) => (
            <p
              key={i}
              className="flex items-start gap-2 text-xs text-amber-800 dark:text-amber-200"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{warn}</span>
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
