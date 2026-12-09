import { Download, Library, Mic, Moon, Presentation, RotateCcw, Sun } from 'lucide-react';
import { useAppStore } from '@/store';

export interface TopBarProps {
  onOpenExport: () => void;
  onOpenBank: () => void;
  onOpenQuickPull: (startVoice?: 'single' | 'leader') => void;
  isLayoutCustomized?: boolean;
  onResetLayout?: () => void;
}

export function TopBar({
  onOpenExport,
  onOpenBank,
  onOpenQuickPull,
  isLayoutCustomized = false,
  onResetLayout,
}: TopBarProps) {
  const service = useAppStore((s) => s.service);
  const songBankCount = useAppStore((s) => s.songBank.length);
  const saveStatus = useAppStore((s) => s.saveStatus);
  const uiTheme = useAppStore((s) => s.uiTheme);
  const setUiTheme = useAppStore((s) => s.setUiTheme);

  const totalSlides = service.songs.reduce((acc, song) => acc + song.slides.length, 0);

  const statusText =
    saveStatus === 'saving'
      ? 'Saving…'
      : saveStatus === 'saved'
        ? 'Saved offline'
        : saveStatus === 'error'
          ? 'Save error'
          : 'Ready';

  const statusDotColor =
    saveStatus === 'error'
      ? 'bg-rose-500'
      : saveStatus === 'saving'
        ? 'bg-amber-400 animate-pulse'
        : 'bg-emerald-500';

  const statusBadgeColor =
    saveStatus === 'error'
      ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
      : saveStatus === 'saving'
        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
        : 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300';

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-950/80">
      <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-2 px-3 py-2.5 sm:px-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 via-indigo-500 to-amber-500 text-white shadow-md shadow-indigo-600/20">
            <Presentation className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-sm font-extrabold tracking-tight text-slate-900 sm:text-base dark:text-white">
                Lyric PPT Designer
              </h1>
              <span
                className={`hidden sm:inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ${statusBadgeColor}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${statusDotColor}`} aria-hidden="true" />
                {statusText}
              </span>
            </div>
            <p className="truncate text-[11px] text-slate-500 sm:text-xs dark:text-slate-400">
              {service.title} · {service.songs.length} song
              {service.songs.length === 1 ? '' : 's'}
              {totalSlides > 0 ? ` · ${totalSlides} slides` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {isLayoutCustomized && onResetLayout && (
            <button
              type="button"
              onClick={onResetLayout}
              title="Reset workspace section sizes to default"
              className="hidden lg:inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-300/90 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5 text-indigo-500" aria-hidden="true" />
              <span>Reset Layout</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void setUiTheme(uiTheme === 'dark' ? 'light' : 'dark')}
            aria-label={`Switch to ${uiTheme === 'dark' ? 'light' : 'dark'} theme`}
            className="inline-flex min-h-[42px] min-w-[42px] items-center justify-center rounded-xl border border-slate-300/90 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {uiTheme === 'dark' ? (
              <Sun className="h-4 w-4 text-amber-400" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4 text-indigo-600" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onOpenQuickPull()}
            title="Pull a song from the Song Bank by typing or voice (Ctrl+K)"
            aria-label="Listen or type to pull song from bank"
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-indigo-500/40 bg-indigo-500/10 px-2.5 text-xs font-bold text-indigo-700 hover:bg-indigo-500/20 sm:px-3 dark:text-indigo-300"
          >
            <Mic className="h-4 w-4 text-rose-500" aria-hidden="true" />
            <span className="hidden md:inline">Listen / Pull</span>
            <kbd className="hidden xl:inline rounded border border-indigo-400/40 bg-white/75 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700 dark:bg-slate-900/75 dark:text-indigo-300">
              Ctrl+K
            </kbd>
          </button>

          <button
            type="button"
            onClick={onOpenBank}
            aria-label={`Open Song Bank (${songBankCount} songs)`}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-300/90 bg-white px-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100 sm:px-3 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Library className="h-4 w-4 text-indigo-500" aria-hidden="true" />
            <span className="hidden sm:inline">Song Bank</span>
            <span className="rounded-full bg-indigo-500/15 px-1.5 py-0.5 text-[10px] font-extrabold text-indigo-700 dark:text-indigo-300">
              {songBankCount}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenExport}
            aria-label="Export PowerPoint .pptx"
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-500 px-3 text-xs font-bold text-white shadow-md shadow-indigo-600/25 hover:from-indigo-500 hover:to-indigo-400 sm:px-4"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Export .pptx</span>
            <span className="sm:hidden">PPTX</span>
          </button>
        </div>
      </div>
    </header>
  );
}
