import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  FolderOpen,
  Library,
  Music2,
  Plus,
  Trash2,
} from 'lucide-react';
import { computeSongColorVariation } from '@/color';
import { useAppStore } from '@/store';

export interface SetlistPanelProps {
  onSongChosen?: () => void;
}

export function SetlistPanel({ onSongChosen }: SetlistPanelProps) {
  const service = useAppStore((s) => s.service);
  const savedServices = useAppStore((s) => s.savedServices);
  const selectedSongId = useAppStore((s) => s.selectedSongId);

  const updateServiceMeta = useAppStore((s) => s.updateServiceMeta);
  const addSong = useAppStore((s) => s.addSong);
  const selectSong = useAppStore((s) => s.selectSong);
  const removeSong = useAppStore((s) => s.removeSong);
  const reorderSongs = useAppStore((s) => s.reorderSongs);
  const createNewService = useAppStore((s) => s.createNewService);
  const loadService = useAppStore((s) => s.loadService);
  const removeSavedService = useAppStore((s) => s.removeSavedService);
  const setActiveDesktopTab = useAppStore((s) => s.setActiveDesktopTab);

  const [showSavedList, setShowSavedList] = useState(false);

  const handleAddBlankSong = () => {
    addSong({
      title: `Song ${service.songs.length + 1}`,
      category: 'Praise',
      rawLyrics: '',
    });
    onSongChosen?.();
  };

  return (
    <aside
      aria-label="Service Setlist"
      className="flex flex-col gap-4"
    >
      {/* Service Metadata Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 dark:border-slate-800 dark:bg-slate-900/90">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Service Details
          </h2>
          <button
            type="button"
            onClick={() => setShowSavedList((v) => !v)}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-300 px-2.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
            Saved ({savedServices.length})
            {showSavedList ? (
              <ChevronUp className="h-3 w-3" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3 w-3" aria-hidden="true" />
            )}
          </button>
        </div>

        {/* Saved / Resume Last Service Drawer */}
        {showSavedList && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 space-y-2 dark:border-slate-800 dark:bg-slate-950">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Resume or start fresh
              </span>
              <button
                type="button"
                onClick={() => {
                  void createNewService();
                  setShowSavedList(false);
                }}
                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-indigo-600 px-2.5 text-[11px] font-bold text-white hover:bg-indigo-500"
              >
                <Plus className="h-3 w-3" aria-hidden="true" />
                New Service
              </button>
            </div>
            <div className="max-h-44 overflow-y-auto space-y-1">
              {savedServices.map((item) => {
                const isCurrent = item.id === service.id;
                return (
                  <div
                    key={item.id}
                    className={`flex items-center justify-between gap-1 rounded-lg px-2 py-1.5 text-xs ${
                      isCurrent
                        ? 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                        : 'hover:bg-slate-200/70 dark:hover:bg-slate-800'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        void loadService(item.id);
                        setShowSavedList(false);
                      }}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="truncate font-semibold">{item.title}</p>
                      <p className="text-[10px] opacity-75">
                        {item.date} · {item.songCount} songs
                      </p>
                    </button>
                    {!isCurrent && (
                      <button
                        type="button"
                        aria-label={`Delete saved service ${item.title}`}
                        onClick={() => void removeSavedService(item.id)}
                        className="p-1.5 text-rose-500 hover:bg-rose-500/15 rounded"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div>
          <label
            htmlFor="service-title-input"
            className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1"
          >
            Setlist Title
          </label>
          <input
            id="service-title-input"
            type="text"
            value={service.title}
            onChange={(e) => updateServiceMeta({ title: e.target.value })}
            placeholder="Sunday Youth Service"
            className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label
              htmlFor="service-date-input"
              className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1"
            >
              Date
            </label>
            <input
              id="service-date-input"
              type="date"
              value={service.date}
              onChange={(e) => updateServiceMeta({ date: e.target.value })}
              className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <div>
            <label
              htmlFor="service-label-input"
              className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1"
            >
              Label (optional)
            </label>
            <input
              id="service-label-input"
              type="text"
              value={service.label ?? ''}
              onChange={(e) =>
                updateServiceMeta({ label: e.target.value || undefined })
              }
              placeholder="Youth Service"
              className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-2.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
        </div>
      </div>

      {/* Songs List */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 dark:border-slate-800 dark:bg-slate-900/90">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Songs ({service.songs.length})
          </h2>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setActiveDesktopTab('bank');
                onSongChosen?.();
              }}
              className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-indigo-500/40 bg-indigo-500/10 px-2.5 text-xs font-bold text-indigo-700 hover:bg-indigo-500/20 dark:text-indigo-300"
            >
              <Library className="h-3.5 w-3.5" aria-hidden="true" />
              From Bank
            </button>
            <button
              type="button"
              onClick={handleAddBlankSong}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-indigo-600 px-3 text-xs font-bold text-white hover:bg-indigo-500"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Song
            </button>
          </div>
        </div>

        {service.songs.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 p-4 text-center space-y-2 dark:border-slate-700">
            <Music2
              className="mx-auto h-6 w-6 text-slate-400"
              aria-hidden="true"
            />
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No songs in this setlist yet. Paste lyrics in the editor to start!
            </p>
          </div>
        ) : (
          <ul className="space-y-2" aria-label="Songs in setlist">
            {service.songs.map((song, idx) => {
              const selected = song.id === selectedSongId;
              const variation = computeSongColorVariation({
                songId: song.id,
                songIndex: idx,
                masterPalette: service.masterPalette,
                category: song.category,
                themeOverrideId: song.themeOverrideId,
                customAccentHex: song.customAccentHex,
              });

              return (
                <li
                  key={song.id}
                  className={`rounded-xl border p-2 transition ${
                    selected
                      ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/35'
                      : 'border-slate-200 bg-slate-50/60 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950/60 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        selectSong(song.id);
                        onSongChosen?.();
                      }}
                      className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2.5 text-left"
                    >
                      <span
                        className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/40 shadow-sm"
                        style={{
                          background: `linear-gradient(135deg, ${variation.palette.dominant.hex}, ${variation.palette.accent.hex})`,
                        }}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-slate-900 dark:text-white">
                          {idx + 1}. {song.title || 'Untitled Song'}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {song.category} · {song.slides.length} slide
                          {song.slides.length === 1 ? '' : 's'}
                        </p>
                      </div>
                    </button>

                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => reorderSongs(idx, idx - 1)}
                        aria-label={`Move ${song.title} up`}
                        className="inline-flex min-h-[38px] min-w-[34px] items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70 disabled:opacity-30 dark:text-slate-400 dark:hover:bg-slate-800"
                      >
                        <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === service.songs.length - 1}
                        onClick={() => reorderSongs(idx, idx + 1)}
                        aria-label={`Move ${song.title} down`}
                        className="inline-flex min-h-[38px] min-w-[34px] items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70 disabled:opacity-30 dark:text-slate-400 dark:hover:bg-slate-800"
                      >
                        <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeSong(song.id)}
                        aria-label={`Remove ${song.title}`}
                        className="inline-flex min-h-[38px] min-w-[34px] items-center justify-center rounded-lg text-rose-500 hover:bg-rose-500/15"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </aside>
  );
}
