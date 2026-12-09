import type {
  BackgroundAsset,
  Palette5,
  ReadabilityAssessment,
  ServiceSetlist,
  SmartTextColors,
  Song,
  SongColorVariation,
} from '@/types';
import {
  assessSlideReadability,
  computeSongColorVariation,
  resolveTextStyle,
  type ResolvedTextStyle,
} from '@/color';
import { renderProceduralBackgroundDataUrl } from '@/backgrounds';

export interface ResolvedSongVisual {
  variation: SongColorVariation;
  effectivePalette: Palette5;
  backgroundDataUrl: string;
  backgroundKind: 'procedural' | 'image';
  backgroundId: string;
  backgroundAsset?: BackgroundAsset;
  readability: ReadabilityAssessment;
  textColors: SmartTextColors;
  textStyle: ResolvedTextStyle;
}

export interface ResolveSongVisualOptions {
  song: Song;
  songIndex: number;
  service: ServiceSetlist;
  backgroundsById: Record<string, BackgroundAsset>;
  renderWidth?: number;
  renderHeight?: number;
  skipRasterize?: boolean;
}

/**
 * Resolves the cohesive per-song palette variation, background image/procedural art,
 * WCAG readability overlay/blur flags, and resolved text style for a song.
 * Guarantees consecutive songs do not share identical auto backgrounds or pool images.
 */
export function resolveSongVisual(options: ResolveSongVisualOptions): ResolvedSongVisual {
  const {
    song,
    songIndex,
    service,
    backgroundsById,
    renderWidth = 1920,
    renderHeight = 1080,
    skipRasterize = false,
  } = options;

  const variation = computeSongColorVariation({
    songId: song.id,
    songIndex,
    masterPalette: service.masterPalette,
    category: song.category,
    themeOverrideId: song.themeOverrideId,
    customAccentHex: song.customAccentHex,
  });

  // Determine background asset if song uses an image or shared service pool
  let chosenAsset: BackgroundAsset | undefined;
  if (song.backgroundMode === 'image' && song.backgroundAssetId) {
    chosenAsset = backgroundsById[song.backgroundAssetId];
  } else if (
    song.backgroundMode === 'pool' &&
    service.sharedBackgroundPoolIds.length > 0
  ) {
    const poolIdx = songIndex % service.sharedBackgroundPoolIds.length;
    chosenAsset = backgroundsById[service.sharedBackgroundPoolIds[poolIdx]];
  }

  const effectivePalette = chosenAsset?.extractedPalette ?? variation.palette;

  let backgroundDataUrl = '';
  let backgroundKind: 'procedural' | 'image' = 'procedural';
  let backgroundId = `auto:${variation.pattern}:${variation.palette.dominant.hex}:${variation.palette.accent.hex}`;

  if (chosenAsset) {
    backgroundDataUrl = chosenAsset.dataUrl;
    backgroundKind = 'image';
    backgroundId = `image:${chosenAsset.id}`;
  } else if (!skipRasterize) {
    backgroundDataUrl = renderProceduralBackgroundDataUrl({
      width: renderWidth,
      height: renderHeight,
      palette: variation.palette,
      pattern: variation.pattern,
      projectorMode: service.masterPalette.projectorMode,
    });
  }

  const { assessment, textColors } = assessSlideReadability({
    backgroundHex: chosenAsset
      ? effectivePalette.dominant.hex
      : variation.palette.dominant.hex,
    brightZoneHex: chosenAsset
      ? effectivePalette.lightest.hex
      : variation.palette.secondary.hex,
    busyness: chosenAsset ? 0.26 : 0.08,
    palette: effectivePalette,
    baseOverlayOpacity: service.layout.baseOverlayOpacity,
    projectorMode: service.masterPalette.projectorMode,
  });

  const textStyle = resolveTextStyle(
    song.textStyleOverride ?? service.textStyle,
    textColors,
    effectivePalette,
  );

  return {
    variation,
    effectivePalette,
    backgroundDataUrl,
    backgroundKind,
    backgroundId,
    backgroundAsset: chosenAsset,
    readability: assessment,
    textColors,
    textStyle,
  };
}
