import {
  filterDeficiencyDeuter,
  filterDeficiencyProt,
  filterDeficiencyTrit,
  formatHex,
  parse,
} from 'culori';
import type { ColorBlindMode, HexColor, Palette5, SwatchRole } from '@/types';
import { hexToOklch, makeSwatch, normalizeHex, normalizeHue, oklchToHex } from './oklch';

const deuterFilter = filterDeficiencyDeuter(1);
const protFilter = filterDeficiencyProt(1);
const tritFilter = filterDeficiencyTrit(1);

export function simulateColorBlindness(hex: HexColor, mode: ColorBlindMode): HexColor {
  if (mode === 'none') {
    return normalizeHex(hex);
  }
  const parsed = parse(hex);
  if (!parsed) {
    return normalizeHex(hex);
  }
  const filter =
    mode === 'deuteranopia'
      ? deuterFilter
      : mode === 'protanopia'
        ? protFilter
        : tritFilter;
  const converted = filter(parsed);
  const formatted = converted ? formatHex(converted) : hex;
  return (formatted ?? hex).toUpperCase() as HexColor;
}

export function simulatePaletteColorBlindness(
  palette: Palette5,
  mode: ColorBlindMode,
): Palette5 {
  if (mode === 'none') return palette;
  return {
    dominant: makeSwatch(
      'dominant',
      simulateColorBlindness(palette.dominant.hex, mode),
      palette.dominant.label,
    ),
    secondary: makeSwatch(
      'secondary',
      simulateColorBlindness(palette.secondary.hex, mode),
      palette.secondary.label,
    ),
    accent: makeSwatch(
      'accent',
      simulateColorBlindness(palette.accent.hex, mode),
      palette.accent.label,
    ),
    lightest: makeSwatch(
      'lightest',
      simulateColorBlindness(palette.lightest.hex, mode),
      palette.lightest.label,
    ),
    darkest: makeSwatch(
      'darkest',
      simulateColorBlindness(palette.darkest.hex, mode),
      palette.darkest.label,
    ),
  };
}

function isWarmRedHue(h: number | undefined, c: number): boolean {
  if (h === undefined || c < 0.08) return false;
  const hue = normalizeHue(h);
  return hue >= 345 || hue <= 35;
}

function isGreenHue(h: number | undefined, c: number): boolean {
  if (h === undefined || c < 0.08) return false;
  const hue = normalizeHue(h);
  return hue >= 105 && hue <= 165;
}

/**
 * Flags saturated red paired with saturated green, which collapses for
 * red-green color blindness and vibrates painfully on church projectors.
 */
export function isRedGreenPair(hexA: HexColor, hexB: HexColor): boolean {
  const a = hexToOklch(hexA);
  const b = hexToOklch(hexB);
  return (
    (isWarmRedHue(a.h, a.c) && isGreenHue(b.h, b.c)) ||
    (isGreenHue(a.h, a.c) && isWarmRedHue(b.h, b.c))
  );
}

/**
 * Shifts a clashing foreground color away from red-on-green toward warm gold or cool sky.
 */
export function avoidRedGreenClash(fgHex: HexColor, bgHex: HexColor): HexColor {
  if (!isRedGreenPair(fgHex, bgHex)) {
    return normalizeHex(fgHex);
  }
  const fg = hexToOklch(fgHex);
  const bg = hexToOklch(bgHex);
  // If background is green, warm gold (75 deg) stays harmonious and accessible;
  // if background is red, cool sky blue (230 deg) avoids red-green confusion.
  const safeHue = isGreenHue(bg.h, bg.c) ? 75 : 230;
  return oklchToHex({
    l: Math.max(fg.l, 0.72),
    c: Math.min(Math.max(fg.c, 0.09), 0.16),
    h: safeHue,
  });
}

/**
 * Projector safety:
 * - Mutes excessive chroma (<= 0.18) because projectors clip & wash out neon colors.
 * - Replaces pure #FFFFFF / #000000 with off-white (l <= 0.96) and near-black (l >= 0.14).
 */
export function applyProjectorSafetyToHex(hex: HexColor, role: SwatchRole): HexColor {
  const ok = hexToOklch(hex);
  const cappedChroma = Math.min(ok.c, role === 'accent' ? 0.17 : 0.14);

  let l = ok.l;
  if (role === 'lightest') {
    l = Math.min(Math.max(ok.l, 0.91), 0.96);
  } else if (role === 'darkest') {
    l = Math.min(Math.max(ok.l, 0.13), 0.18);
  } else if (role === 'dominant') {
    l = Math.min(Math.max(ok.l, 0.18), 0.30);
  } else if (role === 'secondary') {
    l = Math.min(Math.max(ok.l, 0.28), 0.44);
  } else if (role === 'accent') {
    l = Math.min(Math.max(ok.l, 0.70), 0.85);
  }

  return oklchToHex({
    l,
    c: role === 'lightest' ? Math.min(cappedChroma, 0.025) : cappedChroma,
    h: ok.h,
  });
}

export function applyProjectorSafety(palette: Palette5): Palette5 {
  return {
    dominant: makeSwatch(
      'dominant',
      applyProjectorSafetyToHex(palette.dominant.hex, 'dominant'),
      palette.dominant.label,
    ),
    secondary: makeSwatch(
      'secondary',
      applyProjectorSafetyToHex(palette.secondary.hex, 'secondary'),
      palette.secondary.label,
    ),
    accent: makeSwatch(
      'accent',
      applyProjectorSafetyToHex(palette.accent.hex, 'accent'),
      palette.accent.label,
    ),
    lightest: makeSwatch(
      'lightest',
      applyProjectorSafetyToHex(palette.lightest.hex, 'lightest'),
      palette.lightest.label,
    ),
    darkest: makeSwatch(
      'darkest',
      applyProjectorSafetyToHex(palette.darkest.hex, 'darkest'),
      palette.darkest.label,
    ),
  };
}
