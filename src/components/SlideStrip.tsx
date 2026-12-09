import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  Combine,
  Pencil,
  Scissors,
  Trash2,
  X,
} from 'lucide-react';
import type { Slide, Song } from '@/types';
import { useAppStore } from '@/store';

export interface SlideStripProps {
  song: Song | null;
  selectedSlide: Slide | null;
}

export function SlideStrip({ song, selectedSlide }: SlideStripProps) {
  const selectSlide = useAppStore((s) => s.selectSlide);
  const updateSlide = useAppStore((s) => s.updateSlide);
  const splitSlide = useAppStore((s) => s.splitSlide);
  const mergeSlideWithNext = useAppStore((s) => s.mergeSlideWithNext);
  const deleteSlide = useAppStore((s) => s.deleteSlide);
  const reorderSlides = useAppStore((s) => s.reorderSlides);

  const [editingSlideId, setEditingSlideId] = useState<string | null>(null);
  const [draftCue, setDraftCue] = useState('');
  const [draftText, setDraftText] = useState('');

  useEffect(() => {
    setEditingSlideId(null);
  }, [song?.id, selectedSlide?.id]);

  if (!song) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
        Add or select a song to inspect and organize its slides.
      </div>
    );
  }

  if (song.slides.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
        Paste lyrics on the left to generate slides for “{song.title}”.
      </div>
    );
  }

  const selectedIndex = selectedSlide
    ? song.slides.findIndex((sl) => sl.id === selectedSlide.id)
    : -1;
  const nextSlide =
    selectedIndex >= 0 && selectedIndex < song.slides.length - 1
      ? song.slides[selectedIndex + 1]
      : null;

  const canSplit =
    Boolean(selectedSlide && selectedSlide.type === 'lyric' && selectedSlide.lines.length >= 2);
  const canMerge =
    Boolean(selectedSlide && nextSlide && selectedSlide.type === 'lyric' && nextSlide.type === 'lyric');
  const canMoveLeft = selectedIndex > 0;
  const canMoveRight = selectedIndex >= 0 && selectedIndex < song.slides.length - 1;

  const openInlineEdit = (slide: Slide) => {
    setEditingSlideId(slide.id);
    setDraftCue(slide.cueLabel ?? '');
    setDraftText(slide.lines.join('\n'));
  };

  const commitInlineEdit = () => {
    if (!editingSlideId) return;
    const cleanedLines = draftText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    updateSlide(song.id, editingSlideId, {
      cueLabel: draftCue.trim() || undefined,
      lines: cleanedLines.length > 0 ? cleanedLines : [' '],
    });
    setEditingSlideId(null);
  };

  return (
    <div className="space-y-3">
      {/* Slide Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Slides ({song.slides.length})
        </span>

        {selectedSlide && (
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => openInlineEdit(selectedSlide)}
              aria-label="Edit selected slide text"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Edit</span>
            </button>

            <button
              type="button"
              disabled={!canSplit}
              onClick={() => splitSlide(song.id, selectedSlide.id)}
              aria-label="Split slide into two"
              title="Split multi-line slide into two"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Scissors className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Split</span>
            </button>

            <button
              type="button"
              disabled={!canMerge}
              onClick={() => mergeSlideWithNext(song.id, selectedSlide.id)}
              aria-label="Merge with next slide"
              title="Merge with next lyric slide"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Combine className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Merge</span>
            </button>

            <button
              type="button"
              disabled={!canMoveLeft}
              onClick={() => reorderSlides(song.id, selectedIndex, selectedIndex - 1)}
              aria-label="Move slide left"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              disabled={!canMoveRight}
              onClick={() => reorderSlides(song.id, selectedIndex, selectedIndex + 1)}
              aria-label="Move slide right"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => deleteSlide(song.id, selectedSlide.id)}
              aria-label="Delete selected slide"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300 dark:hover:bg-rose-500/20"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {/* Inline Slide Editor Drawer */}
      {editingSlideId && (
        <div className="rounded-xl border border-indigo-400/50 bg-indigo-50/70 p-3 space-y-2.5 dark:bg-indigo-950/30 dark:border-indigo-500/40">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-indigo-800 dark:text-indigo-200">
              Edit Slide Content
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setEditingSlideId(null)}
                aria-label="Cancel slide edit"
                className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                Cancel
              </button>
              <button
                type="button"
                onClick={commitInlineEdit}
                aria-label="Save slide edit"
                className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-indigo-600 px-3 text-xs font-semibold text-white hover:bg-indigo-500"
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                Save
              </button>
            </div>
          </div>
          {selectedSlide?.type === 'lyric' && (
            <input
              type="text"
              value={draftCue}
              onChange={(e) => setDraftCue(e.target.value)}
              placeholder="Section cue label (e.g. Chorus)"
              aria-label="Slide cue label"
              className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          )}
          <textarea
            rows={3}
            value={draftText}
            onChange={(e) => setDraftText(e.target.value)}
            aria-label="Slide lines"
            className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </div>
      )}

      {/* Horizontal Thumbnail Strip */}
      <div
        role="listbox"
        aria-label="Song slides strip"
        className="flex gap-2.5 overflow-x-auto pb-2"
      >
        {song.slides.map((slide, idx) => {
          const isSelected = selectedSlide?.id === slide.id;
          return (
            <button
              key={slide.id}
              type="button"
              role="option"
              aria-selected={isSelected}
              onClick={() => selectSlide(slide.id)}
              className={`group relative flex-shrink-0 w-36 aspect-video rounded-xl border p-2 text-left transition flex flex-col justify-between ${
                isSelected
                  ? 'border-indigo-500 bg-indigo-950/90 text-white ring-2 ring-indigo-500/40'
                  : 'border-slate-300 bg-slate-900 text-slate-200 hover:border-slate-400 dark:border-slate-700 dark:hover:border-slate-500'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="rounded bg-white/15 px-1.5 py-0.5 text-[10px] font-semibold">
                  {slide.type === 'song-heading'
                    ? 'TITLE'
                    : slide.cueLabel || `Slide ${idx + 1}`}
                </span>
                <span className="flex items-center gap-1 text-[10px] text-slate-300">
                  {slide.autoFitWarning && (
                    <AlertTriangle
                      className="h-3 w-3 text-amber-400"
                      aria-label="Auto-fit warning"
                    />
                  )}
                  #{idx + 1}
                </span>
              </div>
              <p className="line-clamp-2 text-[11px] font-medium leading-tight text-slate-100">
                {slide.lines.join(' / ')}
              </p>
            </button>
          );
        })}
      </div>
    </div>
  );
}
