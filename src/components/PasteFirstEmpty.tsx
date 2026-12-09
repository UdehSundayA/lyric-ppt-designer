import { useMemo, useState } from 'react';
import { Library, Mic, Sparkles, Wand2 } from 'lucide-react';
import type { SongCategory } from '@/types';
import { estimateSlideCount } from '@/songBank';
import { useAppStore } from '@/store';

const CATEGORIES: SongCategory[] = ['Praise', 'Worship', 'Special Song'];

const SAMPLE_LYRICS = `[Verse 1]
You are here, moving in our midst
I worship You, I worship You
You are here, working in this place
I worship You, I worship You

[Chorus]
Way maker, miracle worker, promise keeper
Light in the darkness, my God, that is who You are`;

export interface PasteFirstEmptyProps {
  onOpenQuickPull?: () => void;
}

export function PasteFirstEmpty({ onOpenQuickPull }: PasteFirstEmptyProps) {
  const service = useAppStore((s) => s.service);
  const songBankCount = useAppStore((s) => s.songBank.length);
  const pasteAndCreateSong = useAppStore((s) => s.pasteAndCreateSong);
  const setActiveMobileTab = useAppStore((s) => s.setActiveMobileTab);
  const setActiveDesktopTab = useAppStore((s) => s.setActiveDesktopTab);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<SongCategory>('Praise');
  const [rawLyrics, setRawLyrics] = useState('');

  const estimatedSlides = useMemo(
    () =>
      rawLyrics.trim()
        ? estimateSlideCount(rawLyrics, service.defaultLinesPerSlide)
        : 0,
    [rawLyrics, service.defaultLinesPerSlide],
  );

  const handleCreate = () => {
    if (!rawLyrics.trim()) return;
    pasteAndCreateSong(rawLyrics, {
      title: title.trim() || undefined,
      category,
    });
    setActiveMobileTab('preview');
  };

  const handleLoadSample = () => {
    setTitle('Way Maker');
    setCategory('Worship');
    setRawLyrics(SAMPLE_LYRICS);
  };

  const handleOpenBank = () => {
    setActiveDesktopTab('bank');
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setActiveMobileTab('bank');
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200/90 bg-white/95 p-5 shadow-sm space-y-4 dark:border-slate-800 dark:bg-slate-900/90">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            2-Tap Quick Start
          </span>
          <h2 className="mt-2 text-lg font-bold tracking-tight text-slate-900 dark:text-white">
            Paste song lyrics
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            No image upload or colour setup needed — we style and size your slides automatically.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onOpenQuickPull && (
            <button
              type="button"
              onClick={onOpenQuickPull}
              data-help="Open Typing & Voice Quick-Pull to find and project a song by typing or mic."
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 text-xs font-bold text-rose-700 hover:bg-rose-500/20 dark:text-rose-300"
            >
              <Mic className="h-4 w-4" aria-hidden="true" />
              Voice / Type Pull
            </button>
          )}

          <button
            type="button"
            onClick={handleOpenBank}
            data-help="Browse all saved English, Nigerian, and African worship songs in your offline Song Bank."
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-indigo-500/40 bg-indigo-500/10 px-3.5 text-xs font-bold text-indigo-700 hover:bg-indigo-500/20 dark:text-indigo-300"
          >
            <Library className="h-4 w-4" aria-hidden="true" />
            Pull from Song Bank ({songBankCount})
          </button>

          <button
            type="button"
            onClick={handleLoadSample}
            data-help="Fill in an example song so you can preview styled slides in one click."
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Wand2 className="h-4 w-4" aria-hidden="true" />
            Try Sample Lyrics
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label
            htmlFor="paste-first-title"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
          >
            Song Title (optional — auto-detected if blank)
          </label>
          <input
            id="paste-first-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. This Is Amazing Grace"
            className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>

        <div>
          <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Mood Category
          </span>
          <div className="grid grid-cols-3 gap-1.5">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`min-h-[44px] rounded-xl border px-2 text-xs font-semibold transition ${
                  category === cat
                    ? 'border-indigo-500 bg-indigo-600 text-white shadow-sm'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between gap-2 mb-1">
          <label
            htmlFor="paste-first-lyrics"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
          >
            Lyrics (blank lines split slides; tags like [Verse 1], Chorus become cues)
          </label>
          {estimatedSlides > 0 && (
            <span className="shrink-0 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
              ~{estimatedSlides} slides ready
            </span>
          )}
        </div>
        <textarea
          id="paste-first-lyrics"
          rows={9}
          value={rawLyrics}
          onChange={(e) => setRawLyrics(e.target.value)}
          placeholder={`[Verse 1]\nPaste your first verse here...\n\n[Chorus]\nPaste your chorus here...`}
          className="w-full rounded-xl border border-slate-300 bg-slate-50 p-3.5 font-sans text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:bg-slate-950"
        />
      </div>

      <button
        type="button"
        disabled={!rawLyrics.trim()}
        onClick={handleCreate}
        className="w-full min-h-[48px] rounded-xl bg-indigo-600 px-5 text-sm font-bold text-white shadow-lg shadow-indigo-600/20 transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-45"
      >
        {estimatedSlides > 0
          ? `Create ${estimatedSlides} Styled Slides`
          : 'Create Styled Slides'}
      </button>
    </div>
  );
}
