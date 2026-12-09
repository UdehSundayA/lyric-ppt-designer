import { Download, Library, Mic, Moon, Presentation, Sun } from 'lucide-react';
import { useAppStore } from '@/store';

export interface TopBarProps {
  onOpenExport: () => void;
  onOpenBank: () => void;
  onOpenQuickPull: (startVoice?: 'single' | 'leader') => void;
}

export function TopBar({ onOpenExport, onOpenBank, onOpenQuickPull }: TopBarProps) {
  const service = useAppStore((s) => s.service);
  const songBankCount = useAppStore((s) => s.songBank.length);
  const saveStatus = useAppStore((s) => s.saveStatus);
  const uiTheme = useAppStore((s) => s.uiTheme);
  const setUiTheme = useAppStore((s) => s.setUiTheme);

  const statusText =
    saveStatus === 'saving'
      ? 'Saving...'
      : saveStatus === 'saved'
        ? 'Saved offline'
        : saveStatus === 'error'
          ? 'Save error'
          : 'Ready';

  const statusColor =
    saveStatus === 'error'
      ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
      : saveStatus === 'saving'
        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
        : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/90">
      <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-3 px-4 py-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-amber-500 text-white shadow">
            <Presentation className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-base font-extrabold tracking-tight text-slate-900 dark:text-white">
                Lyric PPT Designer
              </h1>
              <span
                className={`hidden sm:inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${statusColor}`}
              >
                {statusText}
              </span>
            </div>
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
              {service.title} · {service.songs.length} song
              {service.songs.length === 1 ? '' : 's'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void setUiTheme(uiTheme === 'dark' ? 'light' : 'dark')}
            aria-label={`Switch to ${uiTheme === 'dark' ? 'light' : 'dark'} theme`}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {uiTheme === 'dark' ? (
              <Sun className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onOpenQuickPull()}
            title="Pull a song from the Song Bank by typing or voice (Ctrl+K)"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-indigo-500/40 bg-indigo-500/10 px-3 text-xs font-bold text-indigo-700 hover:bg-indigo-500/20 dark:text-indigo-300"
          >
            <Mic className="h-4 w-4 text-rose-500" aria-hidden="true" />
            <span className="hidden md:inline">Listen / Pull</span>
            <kbd className="hidden xl:inline rounded border border-indigo-400/40 bg-white/70 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700 dark:bg-slate-900/70 dark:text-indigo-300">
              Ctrl+K
            </kbd>
          </button>

          <button
            type="button"
            onClick={onOpenBank}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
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
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-indigo-600 px-4 text-xs font-bold text-white shadow-sm hover:bg-indigo-500"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Export .pptx</span>
          </button>
        </div>
      </div>
    </header>
  );
}
