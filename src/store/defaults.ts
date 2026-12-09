import type {
  Palette5,
  ServiceMasterPalette,
  ServiceSetlist,
  SlideLayoutSettings,
  Song,
  SongCategory,
  TypographySettings,
} from '@/types';
import {
  CURATED_THEMES,
  DEFAULT_FORMAT_PROFILE,
  cloneFormatProfile,
  getPresetById,
} from '@/color';
import {
  DEFAULT_TEXT_POSITIONING,
  cloneTextPositioning,
} from '@/backgrounds';

import { createId } from '@/utils/id';

export { createId };

export function getTodayIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Generates default PPTX output filename: "YYYY-MM-DD_Youth-Service.pptx"
 */
export function generateExportFileName(date: string, label?: string): string {
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(date.trim())
    ? date.trim()
    : getTodayIsoDate();
  const rawLabel = (label || 'Youth Service').trim() || 'Youth Service';
  const slugLabel = rawLabel
    .replace(/[^a-zA-Z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
  return `${safeDate}_${slugLabel || 'Youth-Service'}.pptx`;
}

export const DEFAULT_TYPOGRAPHY: TypographySettings = {
  fontFamily: 'Aloevera',
  lyricSizePt: 60,
  headingSizePt: 100,
  cueSizePt: 28,
  // PLACEHOLDER DEFAULT: 40 pt minimum auto-fit floor per brief estimate
  minAutoFitSizePt: 40,
  // PLACEHOLDER DEFAULT: 4 pt shrink step per auto-fit pass
  autoFitStepPt: 4,
};

export const DEFAULT_LAYOUT: SlideLayoutSettings = {
  aspectRatio: '16:9',
  slideWidthIn: 13.333,
  slideHeightIn: 7.5,
  safeMarginIn: 0.5,
  lyricsTopIn: 1.8,
  horizontalAlign: 'center',
  // PLACEHOLDER DEFAULT: 45% dark overlay, dynamically raised by readability checks
  baseOverlayOpacity: 0.45,
  textPositioning: cloneTextPositioning(DEFAULT_TEXT_POSITIONING),
};

const DEFAULT_CURATED_PRESET =
  getPresetById('worship-indigo-hush') ?? CURATED_THEMES[0];

export const DEFAULT_PALETTE_5: Palette5 = DEFAULT_CURATED_PRESET.palette;

export const DEFAULT_MASTER_PALETTE: ServiceMasterPalette = {
  baseHex: DEFAULT_CURATED_PRESET.baseHex,
  scheme: DEFAULT_CURATED_PRESET.scheme,
  palette: DEFAULT_PALETTE_5,
  projectorMode: false,
  colorBlindPreview: 'none',
};

export function createEmptySong(
  overrides: Partial<Song> & { category?: SongCategory; colorVariationIndex?: number } = {},
): Song {
  const now = Date.now();
  return {
    id: createId(),
    title: overrides.title ?? 'Untitled Song',
    artist: overrides.artist,
    category: overrides.category ?? 'Worship',
    rawLyrics: overrides.rawLyrics ?? '',
    linesPerSlideOverride: overrides.linesPerSlideOverride,
    slides: overrides.slides ?? [],
    backgroundMode: overrides.backgroundMode ?? 'auto',
    backgroundAssetId: overrides.backgroundAssetId,
    colorVariationIndex: overrides.colorVariationIndex ?? 0,
    themeOverrideId: overrides.themeOverrideId,
    customAccentHex: overrides.customAccentHex,
    textStyleOverride: overrides.textStyleOverride,
    createdAt: now,
    updatedAt: now,
  };
}

export function createDefaultService(overrides: Partial<ServiceSetlist> = {}): ServiceSetlist {
  const now = Date.now();
  return {
    id: createId(),
    schemaVersion: 1,
    title: overrides.title ?? 'Sunday Youth Service',
    date: overrides.date ?? getTodayIsoDate(),
    label: overrides.label ?? 'Youth Service',
    defaultLinesPerSlide: overrides.defaultLinesPerSlide ?? 2,
    typography: overrides.typography ?? { ...DEFAULT_TYPOGRAPHY },
    layout: overrides.layout ?? { ...DEFAULT_LAYOUT },
    masterThemeId: overrides.masterThemeId ?? DEFAULT_CURATED_PRESET.id,
    masterPalette: overrides.masterPalette ?? {
      ...DEFAULT_MASTER_PALETTE,
      palette: { ...DEFAULT_PALETTE_5 },
    },
    textStyle: overrides.textStyle ?? 'soft-shadow',
    formatProfile:
      overrides.formatProfile ?? cloneFormatProfile(DEFAULT_FORMAT_PROFILE),
    sharedBackgroundPoolIds: overrides.sharedBackgroundPoolIds ?? [],
    overlayImages: overrides.overlayImages ?? [],
    songs: overrides.songs ?? [],
    createdAt: now,
    updatedAt: now,
  };
}
