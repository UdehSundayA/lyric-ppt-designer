import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  FileText,
  FolderPlus,
  Library,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  LinesPerSlide,
  SongBankEntry,
  SongBankSortBy,
  SongCategory,
} from '@/types';
import {
  detectPrimarySongLanguage,
  estimateSlideCount,
  extractAllLanguages,
  extractAllTags,
  normalizeSongKey,
  sanitizeTags,
  searchSongBank,
} from '@/songBank';
import { saveTextAsJsonFile } from '@/platform/fileSave';
import { getTodayIsoDate, useAppStore } from '@/store';
import { QuickPullBar } from './QuickPullBar';

const CATEGORY_FILTERS: Array<'All' | SongCategory> = [
  'All',
  'Praise',
  'Worship',
  'Special Song',
];

const SONG_CATEGORIES: SongCategory[] = ['Praise', 'Worship', 'Special Song'];

interface BankFormDraft {
  editingId: string | null;
  title: string;
  artist: string;
  category: SongCategory;
  language: string;
  keySignature: string;
  defaultLinesPerSlide: LinesPerSlide | undefined;
  tagsText: string;
  rawLyrics: string;
}

const EMPTY_DRAFT: BankFormDraft = {
  editingId: null,
  title: '',
  artist: '',
  category: 'Worship',
  language: '',
  keySignature: '',
  defaultLinesPerSlide: undefined,
  tagsText: '',
  rawLyrics: '',
};

export function SongBankPanel() {
  const songBank = useAppStore((s) => s.songBank);
  const service = useAppStore((s) => s.service);

  const addSongToBank = useAppStore((s) => s.addSongToBank);
  const updateSongBankEntry = useAppStore((s) => s.updateSongBankEntry);
  const deleteSongBankEntry = useAppStore((s) => s.deleteSongBankEntry);
  const toggleSongBankFavorite = useAppStore((s) => s.toggleSongBankFavorite);
  const saveEntireSetlistToBank = useAppStore((s) => s.saveEntireSetlistToBank);
  const pullSongFromBank = useAppStore((s) => s.pullSongFromBank);
  const pullMultipleSongsFromBank = useAppStore((s) => s.pullMultipleSongsFromBank);
  const exportSongBankJson = useAppStore((s) => s.exportSongBankJson);
  const importSongBankJson = useAppStore((s) => s.importSongBankJson);
  const importSongBankFromText = useAppStore((s) => s.importSongBankFromText);
  const restoreStarterSongs = useAppStore((s) => s.restoreStarterSongs);
  const setActiveMobileTab = useAppStore((s) => s.setActiveMobileTab);
  const setActiveDesktopTab = useAppStore((s) => s.setActiveDesktopTab);

  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | SongCategory>('All');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [languageFilter, setLanguageFilter] = useState<string>('All');
  const [sortBy, setSortBy] = useState<SongBankSortBy>('relevance');

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [recentPulledId, setRecentPulledId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (!confirmDeleteId) return;
    const timer = setTimeout(() => setConfirmDeleteId(null), 3000);
    return () => clearTimeout(timer);
  }, [confirmDeleteId]);

  const [showForm, setShowForm] = useState(false);
  const [draft, setDraft] = useState<BankFormDraft>(EMPTY_DRAFT);

  const [showToolsDrawer, setShowToolsDrawer] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [bulkCategory, setBulkCategory] = useState<SongCategory>('Worship');
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);

  const jsonInputRef = useRef<HTMLInputElement | null>(null);

  const allTags = useMemo(() => extractAllTags(songBank), [songBank]);
  const allLanguages = useMemo(() => extractAllLanguages(songBank), [songBank]);

  const searchResults = useMemo(
    () =>
      searchSongBank(songBank, {
        query,
        category: categoryFilter,
        favoritesOnly,
        tag: activeTag,
        language: languageFilter === 'All' ? null : languageFilter,
        sortBy,
      }),
    [songBank, query, categoryFilter, favoritesOnly, activeTag, languageFilter, sortBy],
  );

  const setlistKeys = useMemo(() => {
    const idSet = new Set<string>();
    const keySet = new Set<string>();
    for (const song of service.songs) {
      if (song.songBankId) idSet.add(song.songBankId);
      keySet.add(normalizeSongKey(song.title, song.artist));
    }
    return { idSet, keySet };
  }, [service.songs]);

  const isInSetlist = (entry: SongBankEntry): boolean =>
    setlistKeys.idSet.has(entry.id) ||
    setlistKeys.keySet.has(normalizeSongKey(entry.title, entry.artist));

  const notify = (message: string) => {
    setErrorNotice(null);
    setStatusNotice(message);
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const openCreateForm = () => {
    setDraft(EMPTY_DRAFT);
    setShowForm(true);
    setShowToolsDrawer(false);
  };

  const openEditForm = (entry: SongBankEntry) => {
    setDraft({
      editingId: entry.id,
      title: entry.title,
      artist: entry.artist ?? '',
      category: entry.category,
      language: entry.language ?? '',
      keySignature: entry.keySignature ?? '',
      defaultLinesPerSlide: entry.defaultLinesPerSlide,
      tagsText: entry.tags.join(', '),
      rawLyrics: entry.rawLyrics,
    });
    setShowForm(true);
    setShowToolsDrawer(false);
  };

  const handleSaveDraft = async () => {
    if (!draft.rawLyrics.trim()) {
      setErrorNotice('Please enter song lyrics before saving to the Song Bank.');
      return;
    }

    const tags = sanitizeTags(draft.tagsText.split(/[,;]/));
    if (draft.editingId) {
      await updateSongBankEntry(draft.editingId, {
        title: draft.title.trim() || 'Untitled Song',
        artist: draft.artist.trim() || undefined,
        category: draft.category,
        language: draft.language.trim() || undefined,
        keySignature: draft.keySignature.trim() || undefined,
        defaultLinesPerSlide: draft.defaultLinesPerSlide,
        tags,
        rawLyrics: draft.rawLyrics,
      });
      notify(`Updated "${draft.title.trim() || 'song'}" in Song Bank.`);
    } else {
      const created = await addSongToBank({
        title: draft.title,
        artist: draft.artist.trim() || undefined,
        category: draft.category,
        language: draft.language.trim() || undefined,
        keySignature: draft.keySignature.trim() || undefined,
        defaultLinesPerSlide: draft.defaultLinesPerSlide,
        tags,
        rawLyrics: draft.rawLyrics,
        source: 'user',
      });
      notify(`Saved "${created.title}" to Song Bank.`);
    }

    setDraft(EMPTY_DRAFT);
    setShowForm(false);
  };

  const handlePullSingle = async (entry: SongBankEntry) => {
    const added = await pullSongFromBank(entry.id, { selectAfterAdd: true });
    if (!added) return;
    setRecentPulledId(entry.id);
    notify(`Pulled "${entry.title}" into setlist (${added.slides.length} slides ready).`);
    setTimeout(() => {
      setRecentPulledId((curr) => (curr === entry.id ? null : curr));
    }, 1800);
  };

  const handlePullSelected = async () => {
    if (selectedIds.length === 0) return;
    const pulled = await pullMultipleSongsFromBank(selectedIds);
    const totalSlides = pulled.reduce((acc, s) => acc + s.slides.length, 0);
    setSelectedIds([]);
    notify(
      `Pulled ${pulled.length} song${pulled.length === 1 ? '' : 's'} (${totalSlides} slides) into your setlist.`,
    );
    if (window.innerWidth < 1024) {
      setActiveMobileTab('preview');
    } else {
      setActiveDesktopTab('lyrics');
    }
  };

  const handleExportJson = async () => {
    try {
      const json = await exportSongBankJson();
      const fileName = `${getTodayIsoDate()}_Song-Bank.json`;
      await saveTextAsJsonFile(json, fileName);
      notify(`Exported ${songBank.length} songs to ${fileName}.`);
    } catch (error) {
      setErrorNotice(
        error instanceof Error ? error.message : 'Unable to export Song Bank JSON.',
      );
    }
  };

  const handleImportJsonFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      const summary = await importSongBankJson(parsed);
      notify(
        `Imported JSON: ${summary.added} added, ${summary.updated} updated, ${summary.skipped} unchanged.`,
      );
    } catch (error) {
      setErrorNotice(
        error instanceof Error ? error.message : 'Invalid JSON file selected.',
      );
    }
  };

  const handleBulkTextImport = async () => {
    if (!bulkText.trim()) return;
    const summary = await importSongBankFromText(bulkText, bulkCategory);
    setBulkText('');
    notify(
      `Bulk text import: ${summary.added} added, ${summary.updated} updated, ${summary.skipped} skipped.`,
    );
  };

  const handleSaveSetlistToBank = async () => {
    const res = await saveEntireSetlistToBank();
    notify(
      `Setlist saved to Song Bank: ${res.added} added, ${res.updated} updated.`,
    );
  };

  const handleRestoreStarters = async () => {
    const res = await restoreStarterSongs();
    notify(
      `Starter songs synced: ${res.added} added, ${res.updated} updated, ${res.skipped} already in bank.`,
    );
  };

  return (
    <div className="space-y-4">
      <QuickPullBar variant="embedded" />

      {/* Header Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 dark:border-slate-800 dark:bg-slate-900/90">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
              <Library className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Song Bank
                </h2>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  {songBank.length}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Pull ready songs straight into your service setlist and PPT slides.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowToolsDrawer((v) => !v)}
              data-help="Export Song Bank JSON, import team song bundles, paste multiple songs at once, or restore starters."
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              Import / Share
            </button>
            <button
              type="button"
              onClick={openCreateForm}
              data-help="Save a new song into your offline Song Bank with title, key, language, and tags."
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 text-xs font-bold text-white shadow-sm hover:bg-indigo-500"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              New Song
            </button>
          </div>
        </div>

        {/* Notices */}
        {statusNotice && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-800 dark:text-emerald-200">
            <span>{statusNotice}</span>
            <button
              type="button"
              onClick={() => setStatusNotice(null)}
              aria-label="Dismiss notice"
              className="rounded p-1 hover:bg-emerald-500/20"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {errorNotice && (
          <div
            role="alert"
            className="flex items-center justify-between gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-200"
          >
            <span>{errorNotice}</span>
            <button
              type="button"
              onClick={() => setErrorNotice(null)}
              aria-label="Dismiss error"
              className="rounded p-1 hover:bg-rose-500/20"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Import / Share Drawer */}
        {showToolsDrawer && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-3 dark:border-slate-800 dark:bg-slate-950">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                Offline Sharing & Bulk Import
              </span>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleExportJson()}
                  disabled={songBank.length === 0}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Export Bank JSON
                </button>
                <button
                  type="button"
                  onClick={() => jsonInputRef.current?.click()}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  Import JSON
                </button>
                <input
                  ref={jsonInputRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={handleImportJsonFile}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => void handleSaveSetlistToBank()}
                  disabled={service.songs.length === 0}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-indigo-400/50 bg-indigo-500/10 px-2.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-500/20 disabled:opacity-40 dark:text-indigo-300"
                >
                  <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  Save Setlist to Bank
                </button>
                <button
                  type="button"
                  onClick={() => void handleRestoreStarters()}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Restore Starters
                </button>
              </div>
            </div>

            {/* Bulk Multi-Song Text Paste */}
            <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="bulk-song-import-textarea"
                  className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                  Bulk Paste Multiple Songs (separate songs with a line of <code className="rounded bg-slate-200 px-1 dark:bg-slate-800">===</code>)
                </label>
                <select
                  aria-label="Default category for bulk pasted songs"
                  value={bulkCategory}
                  onChange={(e) => setBulkCategory(e.target.value as SongCategory)}
                  className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  {SONG_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      Default: {cat}
                    </option>
                  ))}
                </select>
              </div>
              <textarea
                id="bulk-song-import-textarea"
                rows={4}
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                placeholder={`Title: Song One\nCategory: Praise\nKey: G\n\n[Chorus]\nFirst song lyrics...\n===\nTitle: Song Two\nSecond song lyrics...`}
                className="w-full rounded-xl border border-slate-300 bg-white p-2.5 text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={!bulkText.trim()}
                  onClick={() => void handleBulkTextImport()}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 text-xs font-bold text-white hover:bg-indigo-500 disabled:opacity-40"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Import Pasted Songs
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Inline Add / Edit Form */}
        {showForm && (
          <div className="rounded-xl border border-indigo-400/50 bg-indigo-50/40 p-3.5 space-y-3 dark:border-indigo-500/40 dark:bg-indigo-950/25">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                {draft.editingId ? 'Edit Song Bank Entry' : 'Add Song to Bank'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  setDraft(EMPTY_DRAFT);
                }}
                aria-label="Close form"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="bank-form-title"
                  className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Title
                </label>
                <input
                  id="bank-form-title"
                  type="text"
                  value={draft.title}
                  onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                  placeholder="Auto-detected from first line if blank"
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div>
                <label
                  htmlFor="bank-form-artist"
                  className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Artist / Writer (optional)
                </label>
                <input
                  id="bank-form-artist"
                  type="text"
                  value={draft.artist}
                  onChange={(e) => setDraft({ ...draft, artist: e.target.value })}
                  placeholder="e.g. Sinach / Youth Choir"
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <div>
                <span className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Category
                </span>
                <select
                  aria-label="Song category"
                  value={draft.category}
                  onChange={(e) =>
                    setDraft({ ...draft, category: e.target.value as SongCategory })
                  }
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  {SONG_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="bank-form-key"
                  className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Key (optional)
                </label>
                <input
                  id="bank-form-key"
                  type="text"
                  value={draft.keySignature}
                  onChange={(e) => setDraft({ ...draft, keySignature: e.target.value })}
                  placeholder="e.g. G, D, Bb"
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div>
                <span className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Default Lines / Slide
                </span>
                <select
                  aria-label="Default lines per slide"
                  value={draft.defaultLinesPerSlide ?? 'auto'}
                  onChange={(e) => {
                    const val = e.target.value;
                    setDraft({
                      ...draft,
                      defaultLinesPerSlide:
                        val === '2' ? 2 : val === '3' ? 3 : undefined,
                    });
                  }}
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="auto">Service Default</option>
                  <option value="2">2 Lines / Slide</option>
                  <option value="3">3 Lines / Slide</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="bank-form-language"
                  className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Language (optional — auto-detected)
                </label>
                <input
                  id="bank-form-language"
                  type="text"
                  value={draft.language}
                  onChange={(e) => setDraft({ ...draft, language: e.target.value })}
                  placeholder="e.g. Yoruba, Igbo, Hausa, Swahili, English"
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div>
                <label
                  htmlFor="bank-form-tags"
                  className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Tags (comma-separated, e.g. opener, youth, altar-call)
                </label>
                <input
                  id="bank-form-tags"
                  type="text"
                  value={draft.tagsText}
                  onChange={(e) => setDraft({ ...draft, tagsText: e.target.value })}
                  placeholder="opener, fast, choir"
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="bank-form-lyrics"
                className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                Lyrics
              </label>
              <textarea
                id="bank-form-lyrics"
                rows={7}
                value={draft.rawLyrics}
                onChange={(e) => setDraft({ ...draft, rawLyrics: e.target.value })}
                placeholder={`[Verse 1]\nLine one...\nLine two...\n\n[Chorus]\nChorus line...`}
                className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm leading-relaxed text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  setDraft(EMPTY_DRAFT);
                }}
                className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleSaveDraft()}
                className="min-h-[42px] rounded-xl bg-indigo-600 px-4 text-xs font-bold text-white hover:bg-indigo-500"
              >
                {draft.editingId ? 'Save Changes' : 'Save to Song Bank'}
              </button>
            </div>
          </div>
        )}

        {/* Search & Filters */}
        <div className="space-y-2.5 pt-1">
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Search Song Bank"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search title, lyrics line, artist, or #tag..."
                className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-slate-50 pl-9 pr-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-800"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>

            <select
              aria-label="Filter by language"
              value={languageFilter}
              onChange={(e) => setLanguageFilter(e.target.value)}
              className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <option value="All">All Languages</option>
              {allLanguages.map(({ language, count }) => (
                <option key={language} value={language}>
                  {language} ({count})
                </option>
              ))}
            </select>

            <select
              aria-label="Sort songs"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SongBankSortBy)}
              className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <option value="relevance">Sort: Relevance</option>
              <option value="most-used">Sort: Most Used</option>
              <option value="title">Sort: A – Z</option>
              <option value="recent">Sort: Recently Used</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {CATEGORY_FILTERS.map((cat) => {
              const active = categoryFilter === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`min-h-[38px] rounded-xl border px-3 text-xs font-semibold transition ${
                    active
                      ? 'border-indigo-500 bg-indigo-600 text-white'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  {cat}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setFavoritesOnly((v) => !v)}
              aria-pressed={favoritesOnly}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition ${
                favoritesOnly
                  ? 'border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <Star
                className={`h-3.5 w-3.5 ${favoritesOnly ? 'fill-amber-400 text-amber-400' : ''}`}
                aria-hidden="true"
              />
              Favorites
            </button>
          </div>

          {/* Tag Chips */}
          {allTags.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              {allTags.slice(0, 14).map(({ tag, count }) => {
                const active = activeTag === tag;
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setActiveTag(active ? null : tag)}
                    className={`min-h-[30px] rounded-full px-2.5 text-[11px] font-medium transition ${
                      active
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                    }`}
                  >
                    #{tag} <span className="opacity-70">({count})</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Multi-Select Batch Pull Bar */}
      {selectedIds.length > 0 && (
        <div className="sticky top-16 z-20 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-indigo-500/50 bg-indigo-600 px-4 py-3 text-white shadow-lg">
          <div className="text-xs font-bold">
            {selectedIds.length} song{selectedIds.length === 1 ? '' : 's'} selected
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="min-h-[38px] rounded-xl bg-white/15 px-3 text-xs font-semibold hover:bg-white/25"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => void handlePullSelected()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-white px-4 text-xs font-extrabold text-indigo-700 shadow hover:bg-indigo-50"
            >
              <FolderPlus className="h-4 w-4" aria-hidden="true" />
              Pull {selectedIds.length} Song{selectedIds.length === 1 ? '' : 's'} to Slides
            </button>
          </div>
        </div>
      )}

      {/* Results List */}
      <div className="space-y-2.5">
        {searchResults.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center space-y-2 dark:border-slate-700 dark:bg-slate-900/60">
            <Library className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
            <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
              No matching songs in your Song Bank
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Try clearing filters, or click New Song to save a song here for reuse across services.
            </p>
          </div>
        ) : (
          searchResults.map(({ entry, matchedLine }) => {
            const checked = selectedIds.includes(entry.id);
            const expanded = expandedId === entry.id;
            const alreadyInSetlist = isInSetlist(entry);
            const justPulled = recentPulledId === entry.id;
            const slideCount = estimateSlideCount(
              entry.rawLyrics,
              entry.defaultLinesPerSlide ?? service.defaultLinesPerSlide,
            );

            return (
              <article
                key={entry.id}
                className={`rounded-2xl border bg-white p-3.5 transition dark:bg-slate-900/90 ${
                  checked
                    ? 'border-indigo-500 ring-2 ring-indigo-500/20'
                    : 'border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2.5">
                  <div className="flex min-w-0 flex-1 items-start gap-2.5">
                    <input
                      type="checkbox"
                      aria-label={`Select ${entry.title} for batch pull`}
                      checked={checked}
                      onChange={() => toggleSelect(entry.id)}
                      className="mt-1 h-5 w-5 shrink-0 cursor-pointer rounded border-slate-300 accent-indigo-600"
                    />

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="truncate text-sm font-bold text-slate-900 dark:text-white">
                          {entry.title}
                        </h3>
                        <span className="rounded-full bg-indigo-500/10 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:text-indigo-300">
                          {entry.category}
                        </span>
                        <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                          {entry.language ||
                            detectPrimarySongLanguage(entry.title, entry.rawLyrics)}
                        </span>
                        {entry.keySignature && (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            Key {entry.keySignature}
                          </span>
                        )}
                        {alreadyInSetlist && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                            <Check className="h-3 w-3" aria-hidden="true" />
                            In Setlist
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {entry.artist ? `${entry.artist} · ` : ''}
                        ~{slideCount} slides
                        {entry.usageCount > 0 ? ` · Used ${entry.usageCount}×` : ''}
                      </p>

                      {matchedLine && (
                        <p className="truncate rounded-lg bg-amber-500/10 px-2 py-1 text-xs italic text-amber-800 dark:text-amber-200">
                          “…{matchedLine}…”
                        </p>
                      )}

                      {entry.tags.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {entry.tags.map((tag) => (
                            <span
                              key={tag}
                              className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                            >
                              #{tag}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Card Actions */}
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void toggleSongBankFavorite(entry.id)}
                      aria-label={
                        entry.favorite
                          ? `Unfavorite ${entry.title}`
                          : `Favorite ${entry.title}`
                      }
                      className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Star
                        className={`h-4 w-4 ${
                          entry.favorite ? 'fill-amber-400 text-amber-400' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>

                    <button
                      type="button"
                      onClick={() => void handlePullSingle(entry)}
                      data-help="Add this song to your active setlist and generate styled 16:9 slides right away."
                      className={`inline-flex min-h-[40px] items-center gap-1 rounded-xl px-3 text-xs font-bold transition ${
                        justPulled
                          ? 'bg-emerald-600 text-white'
                          : 'bg-indigo-600 text-white hover:bg-indigo-500'
                      }`}
                    >
                      {justPulled ? (
                        <>
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          Added
                        </>
                      ) : (
                        <>
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          Pull
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setExpandedId(expanded ? null : entry.id)}
                      aria-label={expanded ? 'Hide lyrics preview' : 'Preview lyrics'}
                      className="inline-flex min-h-[40px] min-w-[38px] items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      {expanded ? (
                        <ChevronUp className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => openEditForm(entry)}
                      aria-label={`Edit ${entry.title}`}
                      className="inline-flex min-h-[40px] min-w-[38px] items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (confirmDeleteId === entry.id) {
                          void deleteSongBankEntry(entry.id);
                          setConfirmDeleteId(null);
                        } else {
                          setConfirmDeleteId(entry.id);
                        }
                      }}
                      aria-label={
                        confirmDeleteId === entry.id
                          ? `Confirm delete ${entry.title}`
                          : `Delete ${entry.title}`
                      }
                      className={`inline-flex min-h-[40px] min-w-[38px] items-center justify-center gap-1 rounded-xl px-2 text-xs font-bold transition ${
                        confirmDeleteId === entry.id
                          ? 'bg-rose-600 text-white'
                          : 'text-rose-500 hover:bg-rose-500/15'
                      }`}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      {confirmDeleteId === entry.id && <span>Delete?</span>}
                    </button>
                  </div>
                </div>

                {/* Expanded Lyrics Preview */}
                {expanded && (
                  <pre className="mt-3 max-h-60 overflow-y-auto whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50 p-3 font-sans text-xs leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
                    {entry.rawLyrics}
                  </pre>
                )}
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}
