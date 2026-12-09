import type { HarmonyScheme, HexColor, Palette5 } from '@/types';
import { hexToOklch, makeSwatch, normalizeHue, oklchToHex } from './oklch';
import { applyProjectorSafety, avoidRedGreenClash } from './safety';

/**
 * Returns anchor hues in OKLCH degrees for the requested harmony rule.
 */
export function getHarmonyAnchorHues(baseHue: number, scheme: HarmonyScheme): number[] {
  const h = normalizeHue(baseHue);
  switch (scheme) {
    case 'analogous':
      return [h, normalizeHue(h + 30), normalizeHue(h - 30)];
    case 'complementary':
      return [h, normalizeHue(h + 18), normalizeHue(h + 180)];
    case 'split-complementary':
      return [h, normalizeHue(h + 150), normalizeHue(h + 210)];
    case 'triadic':
      return [h, normalizeHue(h + 120), normalizeHue(h + 240)];
    case 'tetradic':
      return [h, normalizeHue(h + 90), normalizeHue(h + 180), normalizeHue(h + 270)];
    case 'monochromatic':
      return [h];
  }
}

/**
 * Generates a projector-friendly 5-color palette strictly in OKLCH
 * from any base color and harmony scheme.
 */
export function generateHarmonyPalette(
  baseHex: HexColor,
  scheme: HarmonyScheme,
  options?: { projectorMode?: boolean },
): Palette5 {
  const base = hexToOklch(baseHex);
  const baseHue = base.h ?? 255;
  const isNeutral = base.c < 0.02;
  const anchors = getHarmonyAnchorHues(baseHue, scheme);

  const domChroma = isNeutral ? 0.015 : Math.min(Math.max(base.c, 0.06), 0.14);
  const secHue =
    scheme === 'monochromatic'
      ? baseHue
      : anchors[1] ?? normalizeHue(baseHue + 30);
  const accentRawHue =
    scheme === 'monochromatic'
      ? baseHue
      : anchors[anchors.length - 1] ?? normalizeHue(baseHue + 180);

  const domL = Math.min(Math.max(base.l, 0.20), 0.30);
  const secL = Math.min(domL + 0.13, 0.44);
  const accentC = isNeutral ? 0.04 : Math.min(Math.max(base.c * 1.15, 0.12), 0.18);

  const dominantHex = oklchToHex({ l: domL, c: domChroma, h: baseHue });
  const rawAccentHex = oklchToHex({ l: 0.77, c: accentC, h: accentRawHue });
  const safeAccentHex = avoidRedGreenClash(rawAccentHex, dominantHex);

  const palette: Palette5 = {
    dominant: makeSwatch('dominant', dominantHex, 'Dominant'),
    secondary: makeSwatch(
      'secondary',
      { l: secL, c: isNeutral ? 0.02 : Math.min(domChroma + 0.02, 0.15), h: secHue },
      'Secondary',
    ),
    accent: makeSwatch('accent', safeAccentHex, 'Accent'),
    lightest: makeSwatch(
      'lightest',
      { l: 0.96, c: isNeutral ? 0.005 : 0.015, h: hexToOklch(safeAccentHex).h ?? baseHue },
      'Lightest',
    ),
    darkest: makeSwatch(
      'darkest',
      { l: 0.15, c: isNeutral ? 0.01 : Math.min(domChroma * 0.65, 0.06), h: baseHue },
      'Darkest',
    ),
  };

  return options?.projectorMode ? applyProjectorSafety(palette) : palette;
}
