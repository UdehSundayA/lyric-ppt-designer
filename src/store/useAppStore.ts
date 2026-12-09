import { create } from 'zustand';
import type {
  BackgroundAsset,
  CompositionPresetId,
  CustomFontAsset,
  OverlayImageItem,
  ServiceMasterPalette,
  ServiceSetlist,
  ShapeFormatOptions,
  Slide,
  SlideFormatProfile,
  SlideLayoutSettings,
  Song,
  SongBackgroundMode,
  SongBankEntry,
  SongBankImportSummary,
  SongBankInput,
  SongCategory,
  TextBoxRect,
  TextRoleFormatOptions,
  TextStyleId,
  TypographySettings,
} from '@/types';
import {
  DEFAULT_FORMAT_PROFILE,
  cloneFormatProfile,
  getFormatPresetById,
} from '@/color';
import {
  DEFAULT_TEXT_POSITIONING,
  clampBoxToSlide,
  cloneTextPositioning,
  getCompositionPresetById,
} from '@/backgrounds';
import {
  buildSetlistJsonBundle,
  buildSongBankJsonBundle,
  bulkSaveSongBankEntries,
  deleteBackground,
  deleteService,
  deleteSongBankEntry as removeBankEntryFromDb,
  getLastActiveService,
  getService,
  getUiTheme,
  importSetlistJsonBundle,
  importSongBankJsonBundle,
  isSongBankSeeded,
  listBackgrounds,
  listFonts,
  listServices,
  listSongBank,
  markSongBankSeeded,
  recordSongBankUsage,
  saveBackground,
  saveFont,
  saveService,
  saveSongBankEntry,
  setUiTheme as persistUiTheme,
  type SavedServiceSummary,
} from '@/db';
import {
  createStarterSongBankEntries,
  detectPrimarySongLanguage,
  findMatchingSlideIndex,
  mergeSongBankEntries,
  normalizeSongKey,
  parseBulkTextImport,
  sanitizeTags,
} from '@/songBank';
import { createDefaultService, createEmptySong, createId } from './defaults';
import {
  deriveSongTitleFromLyrics,
  parseLyricsToSlides,
  recalculateSlidesAutoFit,
} from '@/parser';

export type MobileTab = 'songs' | 'bank' | 'edit' | 'preview' | 'export';
export type DesktopInspectorTab =
  | 'lyrics'
  | 'bank'
  | 'colors'
  | 'format'
  | 'backgrounds'
  | 'layout';
export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

export interface AppState {
  service: ServiceSetlist;
  savedServices: SavedServiceSummary[];
  backgrounds: BackgroundAsset[];
  fonts: CustomFontAsset[];
  songBank: SongBankEntry[];
  selectedSongId: string | null;
  selectedSlideId: string | null;
  selectedOverlayId: string | null;
  moveModeEnabled: boolean;
  activeMobileTab: MobileTab;
  activeDesktopTab: DesktopInspectorTab;
  uiTheme: 'light' | 'dark';
  hydrated: boolean;
  saveStatus: SaveStatus;
  errorMessage: string | null;

  hydrate: () => Promise<void>;
  createNewService: (meta?: { title?: string; date?: string; label?: string }) => Promise<void>;
  loadService: (id: string) => Promise<void>;
  removeSavedService: (id: string) => Promise<void>;
  updateServiceMeta: (patch: Partial<Pick<ServiceSetlist, 'title' | 'date' | 'label' | 'defaultLinesPerSlide' | 'masterThemeId'>>) => void;

  addSong: (song?: Partial<Song>) => Song;
  pasteAndCreateSong: (
    rawLyrics: string,
    meta?: Partial<Pick<Song, 'title' | 'artist' | 'category' | 'linesPerSlideOverride'>>,
  ) => Song;
  reparseSong: (songId: string) => void;
  updateSong: (songId: string, patch: Partial<Song>) => void;
  duplicateSong: (songId: string) => Song | null;
  removeSong: (songId: string) => void;
  reorderSongs: (fromIndex: number, toIndex: number) => void;
  selectSong: (songId: string | null) => void;
  selectSlide: (slideId: string | null) => void;

  updateSlide: (songId: string, slideId: string, patch: Partial<Slide>) => void;
  duplicateSlide: (songId: string, slideId: string) => void;
  splitSlide: (songId: string, slideId: string, splitAtLineIndex?: number) => void;
  mergeSlideWithNext: (songId: string, slideId: string) => void;
  deleteSlide: (songId: string, slideId: string) => void;
  reorderSlides: (songId: string, fromIndex: number, toIndex: number) => void;

  setMasterPalette: (palette: ServiceMasterPalette) => void;
  setTextStyle: (style: TextStyleId) => void;
  applyFormatPreset: (presetId: string) => void;
  updateShapeFormat: (patch: Partial<ShapeFormatOptions>) => void;
  updateTextRoleFormat: (
    role: 'heading' | 'lyrics' | 'cue',
    patch: Partial<TextRoleFormatOptions>,
  ) => void;
  resetFormatProfile: () => void;
  updateTypography: (patch: Partial<TypographySettings>) => void;
  updateLayout: (patch: Partial<SlideLayoutSettings>) => void;

  updateTextPositioning: (
    role: 'heading' | 'lyrics' | 'cue',
    patch: Partial<TextBoxRect>,
  ) => void;
  applyCompositionPreset: (presetId: CompositionPresetId) => void;
  resetTextPositioning: () => void;

  selectOverlay: (id: string | null) => void;
  setMoveModeEnabled: (enabled: boolean) => void;
  addOverlayImage: (item: OverlayImageItem) => void;
  updateOverlayImage: (id: string, patch: Partial<OverlayImageItem>) => void;
  removeOverlayImage: (id: string) => void;
  duplicateOverlayImage: (id: string) => void;

  addBackgroundToLibrary: (asset: BackgroundAsset) => Promise<void>;
  removeBackgroundFromLibrary: (assetId: string) => Promise<void>;
  assignBackgroundToSongs: (songIds: string[], assetId: string, mode?: SongBackgroundMode) => void;
  toggleSharedPoolBackground: (assetId: string) => void;

  addCustomFont: (font: CustomFontAsset) => Promise<void>;

  addSongToBank: (input: SongBankInput) => Promise<SongBankEntry>;
  updateSongBankEntry: (id: string, patch: Partial<SongBankInput>) => Promise<void>;
  deleteSongBankEntry: (id: string) => Promise<void>;
  toggleSongBankFavorite: (id: string) => Promise<void>;
  saveSetlistSongToBank: (songId: string) => Promise<'added' | 'updated' | null>;
  saveEntireSetlistToBank: () => Promise<{ added: number; updated: number }>;
  pullSongFromBank: (
    bankId: string,
    options?: { selectAfterAdd?: boolean },
  ) => Promise<Song | null>;
  pullOrFocusSongFromBank: (
    bankId: string,
    options?: { lyricHint?: string; allowDuplicate?: boolean },
  ) => Promise<{ song: Song; action: 'pulled' | 'focused'; slideIndex: number } | null>;
  pullMultipleSongsFromBank: (bankIds: string[]) => Promise<Song[]>;
  exportSongBankJson: () => Promise<string>;
  importSongBankJson: (raw: unknown) => Promise<SongBankImportSummary>;
  importSongBankFromText: (
    rawText: string,
    defaultCategory?: SongCategory,
  ) => Promise<SongBankImportSummary>;
  restoreStarterSongs: () => Promise<SongBankImportSummary>;

  setUiTheme: (theme: 'light' | 'dark') => Promise<void>;
  setActiveMobileTab: (tab: MobileTab) => void;
  setActiveDesktopTab: (tab: DesktopInspectorTab) => void;
  clearError: () => void;

  exportBundleJson: () => Promise<string>;
  importBundle: (raw: unknown) => Promise<ServiceSetlist>;
}

let autosaveTimer: ReturnType<typeof setTimeout> | null = null;

function scheduleAutosave(
  get: () => AppState,
  set: (partial: Partial<AppState>) => void,
): void {
  if (autosaveTimer) {
    clearTimeout(autosaveTimer);
  }
  set({ saveStatus: 'saving' });
  autosaveTimer = setTimeout(async () => {
    try {
      const current = get().service;
      await saveService(current);
      const summaries = await listServices();
      set({ saveStatus: 'saved', savedServices: summaries });
    } catch (error) {
      set({
        saveStatus: 'error',
        errorMessage: error instanceof Error ? error.message : 'Failed to autosave service.',
      });
    }
  }, 300);
}

function reindexSlides(slides: Slide[]): Slide[] {
  return slides.map((slide, idx) => ({ ...slide, index: idx }));
}

function toBankEntryFromSong(
  song: Song,
  existing: SongBankEntry | undefined,
  now: number,
): SongBankEntry {
  const title = song.title.trim() || existing?.title || deriveSongTitleFromLyrics(song.rawLyrics);
  const detectedLang = detectPrimarySongLanguage(title, song.rawLyrics);

  if (existing) {
    return {
      ...existing,
      title,
      artist: song.artist?.trim() || undefined,
      category: song.category,
      language: existing.language || detectedLang,
      rawLyrics: song.rawLyrics,
      defaultLinesPerSlide: song.linesPerSlideOverride,
      defaultBackgroundAssetId: song.backgroundAssetId,
      updatedAt: now,
    };
  }

  return {
    id: createId(),
    title,
    artist: song.artist?.trim() || undefined,
    category: song.category,
    language: detectedLang,
    rawLyrics: song.rawLyrics,
    tags: [],
    defaultLinesPerSlide: song.linesPerSlideOverride,
    defaultBackgroundAssetId: song.backgroundAssetId,
    favorite: false,
    usageCount: 1,
    lastUsedAt: now,
    source: 'user',
    createdAt: now,
    updatedAt: now,
  };
}

function toServiceSongFromBank(
  entry: SongBankEntry,
  service: ServiceSetlist,
  colorVariationIndex: number,
): Song {
  const baseSong = createEmptySong({
    songBankId: entry.id,
    title: entry.title,
    artist: entry.artist,
    category: entry.category,
    rawLyrics: entry.rawLyrics,
    linesPerSlideOverride: entry.defaultLinesPerSlide,
    backgroundAssetId: entry.defaultBackgroundAssetId,
    backgroundMode: entry.defaultBackgroundAssetId ? 'image' : 'auto',
    colorVariationIndex,
  });
  const parsedSlides = baseSong.rawLyrics.trim()
    ? parseSongSlides(baseSong, service)
    : baseSong.slides;
  return { ...baseSong, slides: parsedSlides };
}

function parseSongSlides(
  song: Song,
  service: ServiceSetlist,
  defaultLinesOverride?: ServiceSetlist['defaultLinesPerSlide'],
): Slide[] {
  return parseLyricsToSlides({
    songId: song.id,
    songTitle: song.title,
    artist: song.artist,
    rawLyrics: song.rawLyrics,
    linesPerSlide:
      song.linesPerSlideOverride ?? defaultLinesOverride ?? service.defaultLinesPerSlide,
    lyricSizePt: service.typography.lyricSizePt,
    headingSizePt: service.typography.headingSizePt,
    minAutoFitSizePt: service.typography.minAutoFitSizePt,
    autoFitStepPt: service.typography.autoFitStepPt,
    slideWidthIn: service.layout.slideWidthIn,
    slideHeightIn: service.layout.slideHeightIn,
    safeMarginIn: service.layout.safeMarginIn,
    lyricsTopIn: service.layout.lyricsTopIn,
  }).slides;
}

export const useAppStore = create<AppState>((set, get) => ({
  service: createDefaultService(),
  savedServices: [],
  backgrounds: [],
  fonts: [],
  songBank: [],
  selectedSongId: null,
  selectedSlideId: null,
  selectedOverlayId: null,
  moveModeEnabled: false,
  activeMobileTab: 'edit',
  activeDesktopTab: 'lyrics',
  uiTheme: 'dark',
  hydrated: false,
  saveStatus: 'idle',
  errorMessage: null,

  hydrate: async () => {
    try {
      const [
        lastService,
        savedServices,
        backgrounds,
        fonts,
        savedTheme,
        existingBank,
        seeded,
      ] = await Promise.all([
        getLastActiveService(),
        listServices(),
        listBackgrounds(),
        listFonts(),
        getUiTheme(),
        listSongBank(),
        isSongBankSeeded(),
      ]);

      let songBank = existingBank;
      if (songBank.length === 0 && !seeded) {
        const starters = createStarterSongBankEntries();
        await bulkSaveSongBankEntries(starters);
        await markSongBankSeeded();
        songBank = await listSongBank();
      }

      const activeService = lastService ?? createDefaultService();
      if (!lastService) {
        await saveService(activeService);
      }

      const firstSong = activeService.songs[0] ?? null;
      const firstSlide = firstSong?.slides[0] ?? null;

      set({
        service: activeService,
        savedServices: savedServices.length > 0 ? savedServices : await listServices(),
        backgrounds,
        fonts,
        songBank,
        selectedSongId: firstSong?.id ?? null,
        selectedSlideId: firstSlide?.id ?? null,
        uiTheme: savedTheme ?? 'dark',
        hydrated: true,
        saveStatus: 'saved',
      });
    } catch (error) {
      set({
        hydrated: true,
        saveStatus: 'error',
        errorMessage:
          error instanceof Error ? error.message : 'Unable to load saved data from browser storage.',
      });
    }
  },

  createNewService: async (meta) => {
    const fresh = createDefaultService(meta);
    await saveService(fresh);
    const summaries = await listServices();
    set({
      service: fresh,
      savedServices: summaries,
      selectedSongId: null,
      selectedSlideId: null,
      saveStatus: 'saved',
    });
  },

  loadService: async (id) => {
    const found = await getService(id);
    if (!found) {
      set({ errorMessage: 'Requested service could not be found in local storage.' });
      return;
    }
    const firstSong = found.songs[0] ?? null;
    set({
      service: found,
      selectedSongId: firstSong?.id ?? null,
      selectedSlideId: firstSong?.slides[0]?.id ?? null,
      saveStatus: 'saved',
    });
  },

  removeSavedService: async (id) => {
    await deleteService(id);
    const summaries = await listServices();
    set({ savedServices: summaries });
  },

  updateServiceMeta: (patch) => {
    set((state) => {
      const nextDefaultLines = patch.defaultLinesPerSlide ?? state.service.defaultLinesPerSlide;
      const shouldReparse =
        patch.defaultLinesPerSlide !== undefined &&
        patch.defaultLinesPerSlide !== state.service.defaultLinesPerSlide;

      const updatedSongs = shouldReparse
        ? state.service.songs.map((song) => {
            if (song.linesPerSlideOverride !== undefined) return song;
            return {
              ...song,
              slides: parseSongSlides(song, state.service, nextDefaultLines),
              updatedAt: Date.now(),
            };
          })
        : state.service.songs;

      return {
        service: {
          ...state.service,
          ...patch,
          songs: updatedSongs,
          updatedAt: Date.now(),
        },
      };
    });
    scheduleAutosave(get, set);
  },

  addSong: (songPatch = {}) => {
    const state = get();
    const existingCount = state.service.songs.length;
    const baseSong = createEmptySong({
      colorVariationIndex: existingCount,
      ...songPatch,
    });
    const parsedSlides =
      songPatch.slides ??
      (baseSong.rawLyrics.trim() ? parseSongSlides(baseSong, state.service) : baseSong.slides);

    const newSong: Song = { ...baseSong, slides: parsedSlides };
    set((prev) => ({
      service: {
        ...prev.service,
        songs: [...prev.service.songs, newSong],
        updatedAt: Date.now(),
      },
      selectedSongId: newSong.id,
      selectedSlideId: newSong.slides[0]?.id ?? null,
    }));
    scheduleAutosave(get, set);
    return newSong;
  },

  pasteAndCreateSong: (rawLyrics, meta = {}) => {
    const title = meta.title?.trim() || deriveSongTitleFromLyrics(rawLyrics);
    return get().addSong({
      ...meta,
      title,
      rawLyrics,
    });
  },

  reparseSong: (songId) => {
    set((state) => {
      let nextSelectedSlide = state.selectedSlideId;
      const songs = state.service.songs.map((song) => {
        if (song.id !== songId) return song;
        const nextSlides = parseSongSlides(song, state.service);
        if (state.selectedSongId === songId) {
          nextSelectedSlide = nextSlides[0]?.id ?? null;
        }
        return {
          ...song,
          slides: nextSlides,
          updatedAt: Date.now(),
        };
      });

      return {
        service: {
          ...state.service,
          songs,
          updatedAt: Date.now(),
        },
        selectedSlideId: nextSelectedSlide,
      };
    });
    scheduleAutosave(get, set);
  },

  updateSong: (songId, patch) => {
    set((state) => {
      let nextSelectedSlide = state.selectedSlideId;
      const shouldReparse =
        patch.slides === undefined &&
        (patch.rawLyrics !== undefined ||
          patch.linesPerSlideOverride !== undefined ||
          patch.title !== undefined ||
          patch.artist !== undefined);

      const songs = state.service.songs.map((song) => {
        if (song.id !== songId) return song;
        const merged: Song = { ...song, ...patch, updatedAt: Date.now() };
        if (!shouldReparse) {
          return merged;
        }
        const nextSlides = parseSongSlides(merged, state.service);
        if (
          state.selectedSongId === songId &&
          !nextSlides.some((sl) => sl.id === nextSelectedSlide)
        ) {
          nextSelectedSlide = nextSlides[0]?.id ?? null;
        }
        return {
          ...merged,
          slides: nextSlides,
        };
      });

      return {
        service: {
          ...state.service,
          songs,
          updatedAt: Date.now(),
        },
        selectedSlideId: nextSelectedSlide,
      };
    });
    scheduleAutosave(get, set);
  },

  duplicateSong: (songId) => {
    const state = get();
    const idx = state.service.songs.findIndex((s) => s.id === songId);
    if (idx === -1) return null;
    const src = state.service.songs[idx];
    const newSongId = createId();
    const now = Date.now();
    const cloned: Song = {
      ...src,
      id: newSongId,
      title: src.title.endsWith('(Reprise)') ? src.title : `${src.title} (Reprise)`,
      slides: src.slides.map((sl, slideIdx) => ({
        ...sl,
        id: createId(),
        songId: newSongId,
        index: slideIdx,
        lines: [...sl.lines],
      })),
      createdAt: now,
      updatedAt: now,
    };
    const nextSongs = [...state.service.songs];
    nextSongs.splice(idx + 1, 0, cloned);
    const reindexed = nextSongs.map((s, i) => ({ ...s, colorVariationIndex: i }));
    set({
      service: {
        ...state.service,
        songs: reindexed,
        updatedAt: now,
      },
      selectedSongId: cloned.id,
      selectedSlideId: cloned.slides[0]?.id ?? null,
    });
    scheduleAutosave(get, set);
    return cloned;
  },

  removeSong: (songId) => {
    set((state) => {
      const remaining = state.service.songs
        .filter((s) => s.id !== songId)
        .map((s, idx) => ({ ...s, colorVariationIndex: idx }));
      const nextSelectedSong =
        state.selectedSongId === songId ? (remaining[0]?.id ?? null) : state.selectedSongId;
      const selectedObj = remaining.find((s) => s.id === nextSelectedSong);
      return {
        service: {
          ...state.service,
          songs: remaining,
          updatedAt: Date.now(),
        },
        selectedSongId: nextSelectedSong,
        selectedSlideId:
          state.selectedSongId === songId
            ? (selectedObj?.slides[0]?.id ?? null)
            : state.selectedSlideId,
      };
    });
    scheduleAutosave(get, set);
  },

  reorderSongs: (fromIndex, toIndex) => {
    set((state) => {
      const songs = [...state.service.songs];
      if (
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= songs.length ||
        toIndex >= songs.length ||
        fromIndex === toIndex
      ) {
        return state;
      }
      const [moved] = songs.splice(fromIndex, 1);
      songs.splice(toIndex, 0, moved);
      const reindexed = songs.map((s, idx) => ({ ...s, colorVariationIndex: idx }));
      return {
        service: {
          ...state.service,
          songs: reindexed,
          updatedAt: Date.now(),
        },
      };
    });
    scheduleAutosave(get, set);
  },

  selectSong: (songId) => {
    const song = get().service.songs.find((s) => s.id === songId) ?? null;
    set({
      selectedSongId: songId,
      selectedSlideId: song?.slides[0]?.id ?? null,
    });
  },

  selectSlide: (slideId) => {
    set({ selectedSlideId: slideId });
  },

  updateSlide: (songId, slideId, patch) => {
    set((state) => ({
      service: {
        ...state.service,
        songs: state.service.songs.map((song) => {
          if (song.id !== songId) return song;
          return {
            ...song,
            slides: song.slides.map((slide) =>
              slide.id === slideId
                ? { ...slide, ...patch, isManuallyEdited: true }
                : slide,
            ),
            updatedAt: Date.now(),
          };
        }),
        updatedAt: Date.now(),
      },
    }));
    scheduleAutosave(get, set);
  },

  duplicateSlide: (songId, slideId) => {
    set((state) => {
      let nextSelectedSlide = state.selectedSlideId;
      const songs = state.service.songs.map((song) => {
        if (song.id !== songId) return song;
        const idx = song.slides.findIndex((sl) => sl.id === slideId);
        if (idx === -1) return song;
        const src = song.slides[idx];
        const copy: Slide = {
          ...src,
          id: createId(),
          lines: [...src.lines],
          isManuallyEdited: true,
        };
        const nextSlides = [...song.slides];
        nextSlides.splice(idx + 1, 0, copy);
        if (state.selectedSongId === songId) {
          nextSelectedSlide = copy.id;
        }
        return {
          ...song,
          slides: reindexSlides(nextSlides),
          updatedAt: Date.now(),
        };
      });
      return {
        service: {
          ...state.service,
          songs,
          updatedAt: Date.now(),
        },
        selectedSlideId: nextSelectedSlide,
      };
    });
    scheduleAutosave(get, set);
  },

  splitSlide: (songId, slideId, splitAtLineIndex) => {
    set((state) => ({
      service: {
        ...state.service,
        songs: state.service.songs.map((song) => {
          if (song.id !== songId) return song;
          const idx = song.slides.findIndex((sl) => sl.id === slideId);
          if (idx === -1) return song;
          const target = song.slides[idx];
          if (target.lines.length < 2) return song;
          const cut =
            splitAtLineIndex && splitAtLineIndex > 0 && splitAtLineIndex < target.lines.length
              ? splitAtLineIndex
              : Math.ceil(target.lines.length / 2);

          const firstHalf: Slide = {
            ...target,
            lines: target.lines.slice(0, cut),
            isManuallyEdited: true,
          };
          const secondHalf: Slide = {
            ...target,
            id: createId(),
            lines: target.lines.slice(cut),
            isManuallyEdited: true,
          };
          const nextSlides = [...song.slides];
          nextSlides.splice(idx, 1, firstHalf, secondHalf);
          return {
            ...song,
            slides: reindexSlides(nextSlides),
            updatedAt: Date.now(),
          };
        }),
        updatedAt: Date.now(),
      },
    }));
    scheduleAutosave(get, set);
  },

  mergeSlideWithNext: (songId, slideId) => {
    set((state) => ({
      service: {
        ...state.service,
        songs: state.service.songs.map((song) => {
          if (song.id !== songId) return song;
          const idx = song.slides.findIndex((sl) => sl.id === slideId);
          if (idx === -1 || idx >= song.slides.length - 1) return song;
          const current = song.slides[idx];
          const next = song.slides[idx + 1];
          if (current.type !== 'lyric' || next.type !== 'lyric') return song;

          const merged: Slide = {
            ...current,
            lines: [...current.lines, ...next.lines],
            isManuallyEdited: true,
          };
          const nextSlides = [...song.slides];
          nextSlides.splice(idx, 2, merged);
          return {
            ...song,
            slides: reindexSlides(nextSlides),
            updatedAt: Date.now(),
          };
        }),
        updatedAt: Date.now(),
      },
    }));
    scheduleAutosave(get, set);
  },

  deleteSlide: (songId, slideId) => {
    set((state) => {
      let nextSelectedSlide = state.selectedSlideId;
      const updatedSongs = state.service.songs.map((song) => {
        if (song.id !== songId) return song;
        const nextSlides = reindexSlides(song.slides.filter((sl) => sl.id !== slideId));
        if (state.selectedSlideId === slideId) {
          nextSelectedSlide = nextSlides[0]?.id ?? null;
        }
        return {
          ...song,
          slides: nextSlides,
          updatedAt: Date.now(),
        };
      });
      return {
        service: {
          ...state.service,
          songs: updatedSongs,
          updatedAt: Date.now(),
        },
        selectedSlideId: nextSelectedSlide,
      };
    });
    scheduleAutosave(get, set);
  },

  reorderSlides: (songId, fromIndex, toIndex) => {
    set((state) => ({
      service: {
        ...state.service,
        songs: state.service.songs.map((song) => {
          if (song.id !== songId) return song;
          const slides = [...song.slides];
          if (
            fromIndex < 0 ||
            toIndex < 0 ||
            fromIndex >= slides.length ||
            toIndex >= slides.length ||
            fromIndex === toIndex
          ) {
            return song;
          }
          const [moved] = slides.splice(fromIndex, 1);
          slides.splice(toIndex, 0, moved);
          return {
            ...song,
            slides: reindexSlides(slides),
            updatedAt: Date.now(),
          };
        }),
        updatedAt: Date.now(),
      },
    }));
    scheduleAutosave(get, set);
  },

  setMasterPalette: (palette) => {
    set((state) => ({
      service: {
        ...state.service,
        masterPalette: palette,
        updatedAt: Date.now(),
      },
    }));
    scheduleAutosave(get, set);
  },

  setTextStyle: (textStyle) => {
    set((state) => {
      const currentProfile: SlideFormatProfile = cloneFormatProfile(
        state.service.formatProfile ?? DEFAULT_FORMAT_PROFILE,
      );
      if (textStyle === 'clean-white') {
        currentProfile.lyrics.outline.enabled = false;
        currentProfile.lyrics.glow.enabled = false;
        currentProfile.lyrics.shadow = {
          ...currentProfile.lyrics.shadow,
          enabled: true,
          blurPt: 3,
          distancePt: 1,
          transparencyPct: 55,
        };
        currentProfile.lyrics.textBox.bold = false;
      } else if (textStyle === 'gold-glow') {
        currentProfile.lyrics.outline.enabled = false;
        currentProfile.lyrics.glow = {
          ...currentProfile.lyrics.glow,
          enabled: true,
          sizePt: 10,
          transparencyPct: 45,
          autoTintFromPalette: true,
        };
        currentProfile.lyrics.textBox.bold = true;
        currentProfile.heading.glow = {
          ...currentProfile.heading.glow,
          enabled: true,
          sizePt: 12,
          transparencyPct: 40,
          autoTintFromPalette: true,
        };
      } else if (textStyle === 'neon-outline') {
        currentProfile.lyrics.outline = {
          ...currentProfile.lyrics.outline,
          enabled: true,
          widthPt: 1.2,
          transparencyPct: 10,
          autoTintFromPalette: true,
        };
        currentProfile.lyrics.glow = {
          ...currentProfile.lyrics.glow,
          enabled: true,
          sizePt: 12,
          transparencyPct: 28,
          autoTintFromPalette: true,
        };
        currentProfile.lyrics.textBox.bold = true;
      } else {
        currentProfile.lyrics.outline.enabled = false;
        currentProfile.lyrics.glow.enabled = false;
        currentProfile.lyrics.shadow = {
          ...currentProfile.lyrics.shadow,
          enabled: true,
          blurPt: 8,
          distancePt: 3,
          transparencyPct: 22,
        };
        currentProfile.lyrics.textBox.bold = false;
      }

      return {
        service: {
          ...state.service,
          textStyle,
          formatProfile: currentProfile,
          updatedAt: Date.now(),
        },
      };
    });
    scheduleAutosave(get, set);
  },

  applyFormatPreset: (presetId) => {
    const preset = getFormatPresetById(presetId);
    if (!preset) return;
    const syncedTextStyle: TextStyleId =
      presetId === 'neon-stage'
        ? 'neon-outline'
        : presetId === 'metallic-gold'
          ? 'gold-glow'
          : 'soft-shadow';

    set((state) => ({
      service: {
        ...state.service,
        textStyle: syncedTextStyle,
        formatProfile: cloneFormatProfile(preset.profile),
        updatedAt: Date.now(),
      },
    }));
    scheduleAutosave(get, set);
  },

  updateShapeFormat: (patch) => {
    set((state) => {
      const current = cloneFormatProfile(
        state.service.formatProfile ?? DEFAULT_FORMAT_PROFILE,
      );
      return {
        service: {
          ...state.service,
          formatProfile: {
            ...current,
            presetId: 'custom',
            shape: {
              ...current.shape,
              ...patch,
            },
          },
          updatedAt: Date.now(),
        },
      };
    });
    scheduleAutosave(get, set);
  },

  updateTextRoleFormat: (role, patch) => {
    set((state) => {
      const current = cloneFormatProfile(
        state.service.formatProfile ?? DEFAULT_FORMAT_PROFILE,
      );
      return {
        service: {
          ...state.service,
          formatProfile: {
            ...current,
            presetId: 'custom',
            [role]: {
              ...current[role],
              ...patch,
            },
          },
          updatedAt: Date.now(),
        },
      };
    });
    scheduleAutosave(get, set);
  },

  resetFormatProfile: () => {
    set((state) => ({
      service: {
        ...state.service,
        textStyle: 'soft-shadow',
        formatProfile: cloneFormatProfile(DEFAULT_FORMAT_PROFILE),
        updatedAt: Date.now(),
      },
    }));
    scheduleAutosave(get, set);
  },

  updateTypography: (patch) => {
    set((state) => {
      const nextTypography = {
        ...state.service.typography,
        ...patch,
      };
      return {
        service: {
          ...state.service,
          typography: nextTypography,
          songs: state.service.songs.map((song) => ({
            ...song,
            slides: recalculateSlidesAutoFit(
              song.slides,
              nextTypography,
              state.service.layout,
            ),
          })),
          updatedAt: Date.now(),
        },
      };
    });
    scheduleAutosave(get, set);
  },

  updateLayout: (patch) => {
    set((state) => {
      const nextLayout = {
        ...state.service.layout,
        ...patch,
      };
      return {
        service: {
          ...state.service,
          layout: nextLayout,
          songs: state.service.songs.map((song) => ({
            ...song,
            slides: recalculateSlidesAutoFit(
              song.slides,
              state.service.typography,
              nextLayout,
            ),
          })),
          updatedAt: Date.now(),
        },
      };
    });
    scheduleAutosave(get, set);
  },

  updateTextPositioning: (role, patch) => {
    set((state) => {
      const currentPos = cloneTextPositioning(
        state.service.layout.textPositioning ?? DEFAULT_TEXT_POSITIONING,
      );
      const merged = { ...currentPos[role], ...patch };
      const clamped = clampBoxToSlide(
        merged,
        state.service.layout.slideWidthIn,
        state.service.layout.slideHeightIn,
      );
      currentPos[role] = {
        ...merged,
        ...clamped,
      };
      const nextLayout: SlideLayoutSettings = {
        ...state.service.layout,
        textPositioning: currentPos,
      };
      return {
        service: {
          ...state.service,
          layout: nextLayout,
          updatedAt: Date.now(),
        },
      };
    });
    scheduleAutosave(get, set);
  },

  applyCompositionPreset: (presetId) => {
    const preset = getCompositionPresetById(presetId);
    if (!preset) return;
    set((state) => {
      const nextPos = cloneTextPositioning(preset.positioning);
      const nextProfile = cloneFormatProfile(
        state.service.formatProfile ?? DEFAULT_FORMAT_PROFILE,
      );
      nextProfile.heading.textBox.align = preset.align;
      nextProfile.lyrics.textBox.align = preset.align;
      nextProfile.cue.textBox.align = preset.align;
      return {
        service: {
          ...state.service,
          layout: {
            ...state.service.layout,
            lyricsTopIn: nextPos.lyrics.yIn,
            textPositioning: nextPos,
          },
          formatProfile: nextProfile,
          updatedAt: Date.now(),
        },
      };
    });
    scheduleAutosave(get, set);
  },

  resetTextPositioning: () => {
    set((state) => {
      const nextPos = cloneTextPositioning(DEFAULT_TEXT_POSITIONING);
      const nextProfile = cloneFormatProfile(
        state.service.formatProfile ?? DEFAULT_FORMAT_PROFILE,
      );
      nextProfile.heading.textBox.align = 'center';
      nextProfile.lyrics.textBox.align = 'center';
      nextProfile.cue.textBox.align = 'center';
      return {
        service: {
          ...state.service,
          layout: {
            ...state.service.layout,
            lyricsTopIn: 1.8,
            textPositioning: nextPos,
          },
          formatProfile: nextProfile,
          updatedAt: Date.now(),
        },
      };
    });
    scheduleAutosave(get, set);
  },

  selectOverlay: (selectedOverlayId) => set({ selectedOverlayId }),
  setMoveModeEnabled: (moveModeEnabled) => set({ moveModeEnabled }),

  addOverlayImage: (item) => {
    set((state) => ({
      service: {
        ...state.service,
        overlayImages: [...(state.service.overlayImages ?? []), item],
        updatedAt: Date.now(),
      },
      selectedOverlayId: item.id,
      moveModeEnabled: true,
    }));
    scheduleAutosave(get, set);
  },

  updateOverlayImage: (id, patch) => {
    set((state) => {
      const slideW = state.service.layout.slideWidthIn;
      const slideH = state.service.layout.slideHeightIn;
      const nextOverlays = (state.service.overlayImages ?? []).map((item) => {
        if (item.id !== id) return item;
        const aspect = Math.max(0.1, item.naturalWidth / Math.max(1, item.naturalHeight));
        const next: OverlayImageItem = { ...item, ...patch };
        if (next.lockAspectRatio) {
          if (patch.wIn !== undefined && patch.hIn === undefined) {
            next.hIn = Number((patch.wIn / aspect).toFixed(2));
          } else if (patch.hIn !== undefined && patch.wIn === undefined) {
            next.wIn = Number((patch.hIn * aspect).toFixed(2));
          }
        }
        const clamped = clampBoxToSlide(next, slideW, slideH);
        return { ...next, ...clamped };
      });
      return {
        service: {
          ...state.service,
          overlayImages: nextOverlays,
          updatedAt: Date.now(),
        },
      };
    });
    scheduleAutosave(get, set);
  },

  removeOverlayImage: (id) => {
    set((state) => {
      const remaining = (state.service.overlayImages ?? []).filter((o) => o.id !== id);
      return {
        service: {
          ...state.service,
          overlayImages: remaining,
          updatedAt: Date.now(),
        },
        selectedOverlayId:
          state.selectedOverlayId === id ? (remaining[0]?.id ?? null) : state.selectedOverlayId,
      };
    });
    scheduleAutosave(get, set);
  },

  duplicateOverlayImage: (id) => {
    set((state) => {
      const src = (state.service.overlayImages ?? []).find((o) => o.id === id);
      if (!src) return state;
      const copy: OverlayImageItem = {
        ...src,
        id: createId(),
        name: `${src.name} (Copy)`,
        xIn: Number(Math.min(state.service.layout.slideWidthIn - src.wIn, src.xIn + 0.35).toFixed(2)),
        yIn: Number(Math.min(state.service.layout.slideHeightIn - src.hIn, src.yIn + 0.35).toFixed(2)),
        createdAt: Date.now(),
      };
      return {
        service: {
          ...state.service,
          overlayImages: [...(state.service.overlayImages ?? []), copy],
          updatedAt: Date.now(),
        },
        selectedOverlayId: copy.id,
      };
    });
    scheduleAutosave(get, set);
  },

  addBackgroundToLibrary: async (asset) => {
    await saveBackground(asset);
    const backgrounds = await listBackgrounds();
    set({ backgrounds });
  },

  removeBackgroundFromLibrary: async (assetId) => {
    await deleteBackground(assetId);
    const backgrounds = await listBackgrounds();
    set((state) => ({
      backgrounds,
      service: {
        ...state.service,
        sharedBackgroundPoolIds: state.service.sharedBackgroundPoolIds.filter(
          (id) => id !== assetId,
        ),
        songs: state.service.songs.map((song) =>
          song.backgroundAssetId === assetId
            ? { ...song, backgroundAssetId: undefined, backgroundMode: 'auto' }
            : song,
        ),
        updatedAt: Date.now(),
      },
    }));
    scheduleAutosave(get, set);
  },

  assignBackgroundToSongs: (songIds, assetId, mode = 'image') => {
    const idSet = new Set(songIds);
    set((state) => ({
      service: {
        ...state.service,
        songs: state.service.songs.map((song) =>
          idSet.has(song.id)
            ? { ...song, backgroundAssetId: assetId, backgroundMode: mode, updatedAt: Date.now() }
            : song,
        ),
        updatedAt: Date.now(),
      },
    }));
    scheduleAutosave(get, set);
  },

  toggleSharedPoolBackground: (assetId) => {
    set((state) => {
      const exists = state.service.sharedBackgroundPoolIds.includes(assetId);
      const nextPool = exists
        ? state.service.sharedBackgroundPoolIds.filter((id) => id !== assetId)
        : [...state.service.sharedBackgroundPoolIds, assetId];
      return {
        service: {
          ...state.service,
          sharedBackgroundPoolIds: nextPool,
          updatedAt: Date.now(),
        },
      };
    });
    scheduleAutosave(get, set);
  },

  addCustomFont: async (font) => {
    await saveFont(font);
    const fonts = await listFonts();
    set({ fonts });
  },

  addSongToBank: async (input) => {
    const now = Date.now();
    const title = input.title.trim() || deriveSongTitleFromLyrics(input.rawLyrics);
    const entry: SongBankEntry = {
      id: createId(),
      title,
      artist: input.artist?.trim() || undefined,
      category: input.category,
      language:
        input.language?.trim() || detectPrimarySongLanguage(title, input.rawLyrics),
      rawLyrics: input.rawLyrics,
      tags: sanitizeTags(input.tags ?? []),
      keySignature: input.keySignature?.trim() || undefined,
      defaultLinesPerSlide: input.defaultLinesPerSlide,
      defaultBackgroundAssetId: input.defaultBackgroundAssetId,
      favorite: Boolean(input.favorite),
      usageCount: 0,
      source: input.source ?? 'user',
      createdAt: now,
      updatedAt: now,
    };
    await saveSongBankEntry(entry);
    const songBank = await listSongBank();
    set({ songBank });
    return entry;
  },

  updateSongBankEntry: async (id, patch) => {
    const existing = get().songBank.find((e) => e.id === id);
    if (!existing) return;
    const nextTitle =
      patch.title !== undefined
        ? patch.title.trim() || existing.title
        : existing.title;
    const nextLyrics = patch.rawLyrics ?? existing.rawLyrics;
    const nextLanguage =
      patch.language !== undefined
        ? patch.language.trim() || detectPrimarySongLanguage(nextTitle, nextLyrics)
        : existing.language || detectPrimarySongLanguage(nextTitle, nextLyrics);

    const updated: SongBankEntry = {
      ...existing,
      ...patch,
      title: nextTitle,
      artist:
        patch.artist !== undefined
          ? patch.artist.trim() || undefined
          : existing.artist,
      language: nextLanguage,
      keySignature:
        patch.keySignature !== undefined
          ? patch.keySignature.trim() || undefined
          : existing.keySignature,
      tags: patch.tags !== undefined ? sanitizeTags(patch.tags) : existing.tags,
      updatedAt: Date.now(),
    };
    await saveSongBankEntry(updated);
    const songBank = await listSongBank();
    set({ songBank });
  },

  deleteSongBankEntry: async (id) => {
    await removeBankEntryFromDb(id);
    const songBank = await listSongBank();
    set({ songBank });
  },

  toggleSongBankFavorite: async (id) => {
    const existing = get().songBank.find((e) => e.id === id);
    if (!existing) return;
    const updated: SongBankEntry = {
      ...existing,
      favorite: !existing.favorite,
      updatedAt: Date.now(),
    };
    await saveSongBankEntry(updated);
    const songBank = await listSongBank();
    set({ songBank });
  },

  saveSetlistSongToBank: async (songId) => {
    const state = get();
    const song = state.service.songs.find((s) => s.id === songId);
    if (!song || !song.rawLyrics.trim()) return null;

    const now = Date.now();
    const targetKey = normalizeSongKey(song.title, song.artist);
    const existing =
      (song.songBankId
        ? state.songBank.find((e) => e.id === song.songBankId)
        : undefined) ??
      state.songBank.find((e) => normalizeSongKey(e.title, e.artist) === targetKey);

    const entry = toBankEntryFromSong(song, existing, now);
    const resultKind: 'added' | 'updated' = existing ? 'updated' : 'added';
    const bankId = entry.id;
    await saveSongBankEntry(entry);

    const songBank = await listSongBank();
    set((prev) => ({
      songBank,
      service: {
        ...prev.service,
        songs: prev.service.songs.map((s) =>
          s.id === songId ? { ...s, songBankId: bankId } : s,
        ),
        updatedAt: Date.now(),
      },
    }));
    scheduleAutosave(get, set);
    return resultKind;
  },

  saveEntireSetlistToBank: async () => {
    const state = get();
    const now = Date.now();
    let added = 0;
    let updated = 0;
    const toPersist: SongBankEntry[] = [];
    const linkedBankIds = new Map<string, string>();
    const workingBank = [...state.songBank];

    for (const song of state.service.songs) {
      if (!song.rawLyrics.trim()) continue;
      const targetKey = normalizeSongKey(song.title, song.artist);
      const matchIdx = workingBank.findIndex(
        (e) =>
          (song.songBankId && e.id === song.songBankId) ||
          normalizeSongKey(e.title, e.artist) === targetKey,
      );

      if (matchIdx >= 0) {
        const nextEntry = toBankEntryFromSong(song, workingBank[matchIdx], now);
        workingBank[matchIdx] = nextEntry;
        toPersist.push(nextEntry);
        linkedBankIds.set(song.id, nextEntry.id);
        updated += 1;
      } else {
        const newEntry = toBankEntryFromSong(song, undefined, now);
        workingBank.push(newEntry);
        toPersist.push(newEntry);
        linkedBankIds.set(song.id, newEntry.id);
        added += 1;
      }
    }

    if (toPersist.length > 0) {
      await bulkSaveSongBankEntries(toPersist);
    }

    const songBank = await listSongBank();
    set((prev) => ({
      songBank,
      service: {
        ...prev.service,
        songs: prev.service.songs.map((s) =>
          linkedBankIds.has(s.id) ? { ...s, songBankId: linkedBankIds.get(s.id) } : s,
        ),
        updatedAt: Date.now(),
      },
    }));
    scheduleAutosave(get, set);
    return { added, updated };
  },

  pullSongFromBank: async (bankId, options = { selectAfterAdd: true }) => {
    const state = get();
    const entry = state.songBank.find((e) => e.id === bankId);
    if (!entry) return null;

    const newSong = toServiceSongFromBank(
      entry,
      state.service,
      state.service.songs.length,
    );

    set((prev) => ({
      service: {
        ...prev.service,
        songs: [...prev.service.songs, newSong],
        updatedAt: Date.now(),
      },
      selectedSongId:
        options.selectAfterAdd === false ? prev.selectedSongId : newSong.id,
      selectedSlideId:
        options.selectAfterAdd === false
          ? prev.selectedSlideId
          : (newSong.slides[0]?.id ?? null),
    }));
    scheduleAutosave(get, set);

    const updatedUsage = await recordSongBankUsage(bankId);
    if (updatedUsage) {
      const songBank = await listSongBank();
      set({ songBank });
    }
    return newSong;
  },

  pullOrFocusSongFromBank: async (bankId, options = {}) => {
    const state = get();
    const entry = state.songBank.find((e) => e.id === bankId);
    if (!entry) return null;

    const { lyricHint, allowDuplicate = false } = options;
    const targetKey = normalizeSongKey(entry.title, entry.artist);
    const existingSong = allowDuplicate
      ? undefined
      : state.service.songs.find(
          (s) =>
            s.songBankId === entry.id ||
            normalizeSongKey(s.title, s.artist) === targetKey,
        );

    if (existingSong) {
      const matchedIdx = lyricHint
        ? findMatchingSlideIndex(existingSong.slides, lyricHint)
        : null;
      const slideIndex =
        matchedIdx !== null && existingSong.slides[matchedIdx] ? matchedIdx : 0;
      const targetSlideId = existingSong.slides[slideIndex]?.id ?? null;

      set({
        selectedSongId: existingSong.id,
        selectedSlideId: targetSlideId,
      });

      const updatedUsage = await recordSongBankUsage(bankId);
      if (updatedUsage) {
        const songBank = await listSongBank();
        set({ songBank });
      }
      return { song: existingSong, action: 'focused', slideIndex };
    }

    const newSong = toServiceSongFromBank(
      entry,
      state.service,
      state.service.songs.length,
    );
    const matchedIdx = lyricHint ? findMatchingSlideIndex(newSong.slides, lyricHint) : null;
    const slideIndex =
      matchedIdx !== null && newSong.slides[matchedIdx] ? matchedIdx : 0;
    const targetSlideId = newSong.slides[slideIndex]?.id ?? null;

    set((prev) => ({
      service: {
        ...prev.service,
        songs: [...prev.service.songs, newSong],
        updatedAt: Date.now(),
      },
      selectedSongId: newSong.id,
      selectedSlideId: targetSlideId,
    }));
    scheduleAutosave(get, set);

    const updatedUsage = await recordSongBankUsage(bankId);
    if (updatedUsage) {
      const songBank = await listSongBank();
      set({ songBank });
    }
    return { song: newSong, action: 'pulled', slideIndex };
  },

  pullMultipleSongsFromBank: async (bankIds) => {
    const state = get();
    const entryMap = new Map(state.songBank.map((e) => [e.id, e]));
    const newSongs: Song[] = [];
    const pulledIds: string[] = [];

    for (const id of bankIds) {
      const entry = entryMap.get(id);
      if (!entry) continue;
      newSongs.push(
        toServiceSongFromBank(
          entry,
          state.service,
          state.service.songs.length + newSongs.length,
        ),
      );
      pulledIds.push(entry.id);
    }

    if (newSongs.length === 0) return [];

    const firstPulled = newSongs[0];
    set((prev) => ({
      service: {
        ...prev.service,
        songs: [...prev.service.songs, ...newSongs],
        updatedAt: Date.now(),
      },
      selectedSongId: firstPulled.id,
      selectedSlideId: firstPulled.slides[0]?.id ?? null,
    }));
    scheduleAutosave(get, set);

    await Promise.all(pulledIds.map((id) => recordSongBankUsage(id)));
    const songBank = await listSongBank();
    set({ songBank });
    return newSongs;
  },

  exportSongBankJson: async () => {
    const bundle = buildSongBankJsonBundle(get().songBank);
    return JSON.stringify(bundle, null, 2);
  },

  importSongBankJson: async (raw) => {
    const { entries, summary } = await importSongBankJsonBundle(raw);
    set({ songBank: entries });
    return summary;
  },

  importSongBankFromText: async (rawText, defaultCategory = 'Worship') => {
    const parsedInputs = parseBulkTextImport(rawText, defaultCategory);
    if (parsedInputs.length === 0) {
      return { added: 0, updated: 0, skipped: 0 };
    }
    const now = Date.now();
    const incomingEntries: SongBankEntry[] = parsedInputs.map((item, idx) => ({
      id: createId(),
      title: item.title,
      artist: item.artist,
      category: item.category,
      language:
        item.language || detectPrimarySongLanguage(item.title, item.rawLyrics),
      rawLyrics: item.rawLyrics,
      tags: sanitizeTags(item.tags ?? []),
      keySignature: item.keySignature,
      defaultLinesPerSlide: item.defaultLinesPerSlide,
      defaultBackgroundAssetId: item.defaultBackgroundAssetId,
      favorite: false,
      usageCount: 0,
      source: 'imported',
      createdAt: now + idx,
      updatedAt: now + idx,
    }));

    const existing = await listSongBank();
    const { toPersist, summary } = mergeSongBankEntries(existing, incomingEntries);
    if (toPersist.length > 0) {
      await bulkSaveSongBankEntries(toPersist);
    }
    const songBank = await listSongBank();
    set({ songBank });
    return summary;
  },

  restoreStarterSongs: async () => {
    const starters = createStarterSongBankEntries();
    const existing = await listSongBank();
    const { toPersist, summary } = mergeSongBankEntries(existing, starters);
    if (toPersist.length > 0) {
      await bulkSaveSongBankEntries(toPersist);
    }
    await markSongBankSeeded();
    const songBank = await listSongBank();
    set({ songBank });
    return summary;
  },

  setUiTheme: async (theme) => {
    await persistUiTheme(theme);
    set({ uiTheme: theme });
  },

  setActiveMobileTab: (activeMobileTab) => set({ activeMobileTab }),
  setActiveDesktopTab: (activeDesktopTab) => set({ activeDesktopTab }),
  clearError: () => set({ errorMessage: null }),

  exportBundleJson: async () => {
    const bundle = await buildSetlistJsonBundle(get().service);
    return JSON.stringify(bundle, null, 2);
  },

  importBundle: async (raw) => {
    const imported = await importSetlistJsonBundle(raw);
    const [summaries, backgrounds] = await Promise.all([listServices(), listBackgrounds()]);
    const firstSong = imported.songs[0] ?? null;
    set({
      service: imported,
      savedServices: summaries,
      backgrounds,
      selectedSongId: firstSong?.id ?? null,
      selectedSlideId: firstSong?.slides[0]?.id ?? null,
      saveStatus: 'saved',
    });
    return imported;
  },
}));
