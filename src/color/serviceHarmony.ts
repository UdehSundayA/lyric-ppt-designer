import type {
  HexColor,
  Palette5,
  ProceduralPatternKind,
  ServiceMasterPalette,
  SongCategory,
  SongColorVariation,
} from '@/types';
import { pickSmartTextColors } from './contrast';
import { makeSwatch, normalizeHue, oklchToHex, hexToOklch } from './oklch';
import { getPresetById } from './presets';
import { applyProjectorSafety, avoidRedGreenClash } from './safety';

const HUE_SHIFTS_DEG = [0, 18, -22, 28, -16, 24, -28, 15] as const;
const LIGHTNESS_SHIFTS = [0, 0.025, -0.02, 0.035, -0.025, 0.02] as const;
const PROCEDURAL_PATTERNS: readonly ProceduralPatternKind[] = [
  'radial-glow',
  'light-rays',
  'soft-bokeh',
  'diagonal-wash',
  'mesh-aura',
  'subtle-waves',
] as const;

function shiftSwatchHueAndLightness(
  hex: HexColor,
  hueShiftDeg: number,
  lightnessShift: number,
): HexColor {
  const ok = hexToOklch(hex);
  const nextL = Math.min(0.965, Math.max(0.12, ok.l + lightnessShift));
  const nextHue = ok.h !== undefined ? normalizeHue(ok.h + hueShiftDeg) : undefined;
  return oklchToHex({ l: nextL, c: ok.c, h: nextHue });
}

export interface SongVariationInput {
  songId: string;
  songIndex: number;
  masterPalette: ServiceMasterPalette;
  category?: SongCategory;
  themeOverrideId?: string;
  customAccentHex?: HexColor;
}

/**
 * Produces a cohesive per-song variation from the service master palette by
 * rotating OKLCH hue 15-30 deg and adjusting lightness/pattern so consecutive
 * songs never look identical while the full deck feels unified.
 */
export function computeSongColorVariation(input: SongVariationInput): SongColorVariation {
  const { songId, songIndex, masterPalette, themeOverrideId, customAccentHex } = input;
  const overridePreset = themeOverrideId ? getPresetById(themeOverrideId) : undefined;
  const sourcePalette: Palette5 = overridePreset?.palette ?? masterPalette.palette;

  const safeIndex = Math.max(0, Math.floor(songIndex));
  const hueShiftDeg = overridePreset ? 0 : HUE_SHIFTS_DEG[safeIndex % HUE_SHIFTS_DEG.length];
  const lightnessShift = overridePreset ? 0 : LIGHTNESS_SHIFTS[safeIndex % LIGHTNESS_SHIFTS.length];

  const domHex = shiftSwatchHueAndLightness(
    sourcePalette.dominant.hex,
    hueShiftDeg,
    lightnessShift,
  );
  const secHex = shiftSwatchHueAndLightness(
    sourcePalette.secondary.hex,
    hueShiftDeg,
    lightnessShift * 0.8,
  );

  const baseAccent = customAccentHex ?? sourcePalette.accent.hex;
  const shiftedAccent = customAccentHex
    ? customAccentHex
    : shiftSwatchHueAndLightness(baseAccent, hueShiftDeg * 0.75, 0);
  const safeAccentHex = avoidRedGreenClash(shiftedAccent, domHex);

  const darkestHex = shiftSwatchHueAndLightness(
    sourcePalette.darkest.hex,
    hueShiftDeg * 0.5,
    0,
  );

  let variedPalette: Palette5 = {
    dominant: makeSwatch('dominant', domHex, 'Dominant'),
    secondary: makeSwatch('secondary', secHex, 'Secondary'),
    accent: makeSwatch('accent', safeAccentHex, 'Accent'),
    lightest: sourcePalette.lightest,
    darkest: makeSwatch('darkest', darkestHex, 'Darkest'),
  };

  if (masterPalette.projectorMode) {
    variedPalette = applyProjectorSafety(variedPalette);
  }

  const pattern: ProceduralPatternKind =
    overridePreset?.backgroundPattern ??
    PROCEDURAL_PATTERNS[safeIndex % PROCEDURAL_PATTERNS.length];

  const textColors = pickSmartTextColors(variedPalette, variedPalette.dominant.hex, {
    projectorMode: masterPalette.projectorMode,
  });

  return {
    songId,
    hueShiftDeg,
    lightnessShift,
    palette: variedPalette,
    textColors,
    pattern,
  };
}
