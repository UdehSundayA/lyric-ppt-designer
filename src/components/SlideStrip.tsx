import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  Combine,
  Copy,
  Pencil,
  Scissors,
  Trash2,
  X,
} from 'lucide-react';
import type { BackgroundAsset, Slide, Song } from '@/types';
import { buildProceduralCssBackground } from '@/backgrounds';
import { resolveSongVisual } from '@/pptx';
import { useAppStore } from '@/store';

export interface SlideStripProps {
  song: Song | null;
  selectedSlide: Slide | null;
}

export function SlideStrip({ song, selectedSlide }: SlideStripProps) {
  const service = useAppStore((s) => s.service);
  const backgrounds = useAppStore((s) => s.backgrounds);
  const selectSlide = useAppStore((s) => s.selectSlide);
  const updateSlide = useAppStore((s) => s.updateSlide);
  const duplicateSlide = useAppStore((s) => s.duplicateSlide);
  const splitSlide = useAppStore((s) => s.splitSlide);
  const mergeSlideWithNext = useAppStore((s) => s.mergeSlideWithNext);
  const deleteSlide = useAppStore((s) => s.deleteSlide);
  const reorderSlides = useAppStore((s) => s.reorderSlides);

  const [editingSlideId, setEditingSlideId] = useState<string | null>(null);
  const [draftCue, setDraftCue] = useState('');
  const [draftText, setDraftText] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const optionRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    setEditingSlideId(null);
    setConfirmDeleteId(null);
  }, [song?.id, selectedSlide?.id]);

  useEffect(() => {
    if (!confirmDeleteId) return;
    const timer = setTimeout(() => setConfirmDeleteId(null), 3000);
    return () => clearTimeout(timer);
  }, [confirmDeleteId]);

  useEffect(() => {
    if (!selectedSlide?.id) return;
    const target = optionRefs.current[selectedSlide.id];
    target?.scrollIntoView?.({
      behavior: 'smooth',
      inline: 'nearest',
      block: 'nearest',
    });
  }, [selectedSlide?.id]);

  const backgroundsById = useMemo(() => {
    const map: Record<string, BackgroundAsset> = {};
    for (const bg of backgrounds) {
      map[bg.id] = bg;
    }
    return map;
  }, [backgrounds]);

  const songVisual = useMemo(() => {
    if (!song) return null;
    const idx = Math.max(
      0,
      service.songs.findIndex((s) => s.id === song.id),
    );
    return resolveSongVisual({
      song,
      songIndex: idx,
      service,
      backgroundsById,
      skipRasterize: true,
    });
  }, [song, service, backgroundsById]);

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

  const canSplit = Boolean(
    selectedSlide && selectedSlide.type === 'lyric' && selectedSlide.lines.length >= 2,
  );
  const canMerge = Boolean(
    selectedSlide &&
      nextSlide &&
      selectedSlide.type === 'lyric' &&
      nextSlide.type === 'lyric',
  );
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

  const cardBackgroundCss = songVisual
    ? songVisual.backgroundAsset
      ? undefined
      : buildProceduralCssBackground(songVisual.effectivePalette, songVisual.variation.pattern)
    : undefined;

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
              data-help="Edit the cue label or lines on this slide directly without changing the main song lyrics."
              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Edit</span>
            </button>

            <button
              type="button"
              onClick={() => duplicateSlide(song.id, selectedSlide.id)}
              aria-label="Duplicate selected slide"
              data-help="Clone this slide immediately after itself for repeated choruses or refrains."
              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden xl:inline">Copy</span>
            </button>

            <button
              type="button"
              disabled={!canSplit}
              onClick={() => splitSlide(song.id, selectedSlide.id)}
              aria-label="Split slide into two"
              data-help="Split this multi-line lyric slide into two separate slides."
              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Scissors className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Split</span>
            </button>

            <button
              type="button"
              disabled={!canMerge}
              onClick={() => mergeSlideWithNext(song.id, selectedSlide.id)}
              aria-label="Merge with next slide"
              data-help="Combine this lyric slide with the slide immediately following it."
              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Combine className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Merge</span>
            </button>

            <button
              type="button"
              disabled={!canMoveLeft}
              onClick={() => reorderSlides(song.id, selectedIndex, selectedIndex - 1)}
              aria-label="Move slide left"
              className="inline-flex min-h-[40px] min-w-[38px] items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              disabled={!canMoveRight}
              onClick={() => reorderSlides(song.id, selectedIndex, selectedIndex + 1)}
              aria-label="Move slide right"
              className="inline-flex min-h-[40px] min-w-[38px] items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => {
                if (confirmDeleteId === selectedSlide.id) {
                  deleteSlide(song.id, selectedSlide.id);
                  setConfirmDeleteId(null);
                } else {
                  setConfirmDeleteId(selectedSlide.id);
                }
              }}
              aria-label={
                confirmDeleteId === selectedSlide.id
                  ? 'Confirm delete selected slide'
                  : 'Delete selected slide'
              }
              className={`inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-1 rounded-lg border px-2 text-xs font-bold transition ${
                confirmDeleteId === selectedSlide.id
                  ? 'border-rose-600 bg-rose-600 text-white'
                  : 'border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300 dark:hover:bg-rose-500/20'
              }`}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              {confirmDeleteId === selectedSlide.id && <span>Delete?</span>}
            </button>
          </div>
        )}
      </div>

      {/* Inline Slide Editor Drawer */}
      {editingSlideId && (
        <div className="animate-fade-slide-up rounded-xl border border-indigo-400/50 bg-indigo-50/70 p-3 space-y-2.5 dark:bg-indigo-950/30 dark:border-indigo-500/40">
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

      {/* Horizontal Styled Thumbnail Strip */}
      <div
        role="listbox"
        aria-label="Song slides strip"
        className="flex gap-2.5 overflow-x-auto pb-2"
      >
        {song.slides.map((slide, idx) => {
          const isSelected = selectedSlide?.id === slide.id;
          const isHeading = slide.type === 'song-heading';
          const textColor = songVisual
            ? isHeading
              ? songVisual.textColors.headingHex
              : songVisual.textColors.lyricHex
            : '#f8fafc';
          const cueColor = songVisual?.textColors.cueHex ?? '#fbbf24';

          return (
            <button
              key={slide.id}
              ref={(el) => {
                optionRefs.current[slide.id] = el;
              }}
              type="button"
              role="option"
              aria-selected={isSelected}
              onClick={() => selectSlide(slide.id)}
              style={{
                background:
                  cardBackgroundCss ??
                  songVisual?.effectivePalette.darkest.hex ??
                  '#0f172a',
              }}
              className={`group relative flex-shrink-0 w-36 aspect-video overflow-hidden rounded-xl border p-2 text-left transition flex flex-col justify-between ${
                isSelected
                  ? 'border-indigo-400 ring-2 ring-indigo-500/60 shadow-md'
                  : 'border-slate-300/80 hover:border-slate-400 dark:border-slate-700 dark:hover:border-slate-500'
              }`}
            >
              {songVisual?.backgroundAsset && (
                <img
                  src={songVisual.backgroundAsset.thumbnailDataUrl}
                  alt=""
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 h-full w-full object-cover"
                />
              )}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  backgroundColor:
                    songVisual?.readability.overlayColorHex ?? '#05070d',
                  opacity:
                    songVisual?.readability.recommendedOverlayOpacity ?? 0.45,
                }}
              />

              <div className="relative z-10 flex items-center justify-between gap-1">
                <span
                  className="rounded bg-black/35 px-1.5 py-0.5 text-[10px] font-bold backdrop-blur-xs"
                  style={{ color: cueColor }}
                >
                  {isHeading
                    ? 'TITLE'
                    : slide.cueLabel || `Slide ${idx + 1}`}
                </span>
                <span className="flex items-center gap-1 rounded bg-black/35 px-1 text-[10px] font-semibold text-white/90">
                  {slide.autoFitWarning && (
                    <AlertTriangle
                      className="h-3 w-3 text-amber-400"
                      aria-label="Auto-fit warning"
                    />
                  )}
                  #{idx + 1}
                </span>
              </div>

              <p
                className="relative z-10 line-clamp-2 text-[11px] font-semibold leading-tight drop-shadow-xs"
                style={{ color: textColor }}
              >
                {slide.lines.join(' / ')}
              </p>
            </button>
          );
        })}
      </div>
    </div>
  );
}
