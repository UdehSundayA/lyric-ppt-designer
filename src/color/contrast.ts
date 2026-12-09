import { wcagContrast, wcagLuminance } from 'culori';
import type {
  HexColor,
  Palette5,
  ReadabilityAssessment,
  ReadabilityGrade,
  SmartTextColors,
} from '@/types';
import {
  blendHexOverHex,
  hexToOklch,
  isPureWhiteOrBlackGlare,
  normalizeHex,
  oklchToHex,
} from './oklch';
import { avoidRedGreenClash } from './safety';

export function getContrastRatio(fgHex: HexColor, bgHex: HexColor): number {
  return Number(wcagContrast(fgHex, bgHex).toFixed(2));
}

export function getRelativeLuminance(hex: HexColor): number {
  return wcagLuminance(hex) ?? 0;
}

function tuneLightnessForContrast(
  candidateHex: HexColor,
  bgHex: HexColor,
  targetRatio: number,
  preferLight: boolean,
): HexColor {
  let ok = hexToOklch(candidateHex);
  let current = normalizeHex(candidateHex);

  if (getContrastRatio(current, bgHex) >= targetRatio) {
    return current;
  }

  // Step lightness toward glare-safe off-white (0.97) or near-black (0.11)
  const step = preferLight ? 0.03 : -0.03;
  for (let i = 0; i < 32; i += 1) {
    const nextL = Math.min(0.97, Math.max(0.11, ok.l + step));
    // Slightly reduce chroma near extreme lightness to stay cleanly in sRGB gamut
    const nextC = nextL > 0.90 || nextL < 0.18 ? Math.min(ok.c, 0.08) : ok.c;
    ok = { ...ok, l: nextL, c: nextC };
    current = oklchToHex(ok);
    if (getContrastRatio(current, bgHex) >= targetRatio) {
      return current;
    }
    if ((preferLight && nextL >= 0.97) || (!preferLight && nextL <= 0.11)) {
      break;
    }
  }

  // Fallback to glare-safe tinted neutral if chromatic accent still falls short
  const fallback = preferLight
    ? oklchToHex({ l: 0.965, c: 0.012, h: ok.h })
    : oklchToHex({ l: 0.12, c: 0.015, h: ok.h });

  return getContrastRatio(fallback, bgHex) > getContrastRatio(current, bgHex)
    ? fallback
    : current;
}

/**
 * Selects lyric (>= 7:1), heading (>= 4.5:1, strongest accent), and cue (softer accent tint)
 * colors from the palette against an effective background color.
 */
export function pickSmartTextColors(
  palette: Palette5,
  effectiveBgHex: HexColor,
  options?: { projectorMode?: boolean },
): SmartTextColors {
  const bgLum = getRelativeLuminance(effectiveBgHex);
  const preferLight = bgLum < 0.35;

  // Glare-safe base lyric color (never pure #FFFFFF on pure #000000)
  const baseLyric = preferLight
    ? oklchToHex({
        l: options?.projectorMode ? 0.96 : 0.965,
        c: Math.min(palette.lightest.oklch.c, 0.014),
        h: palette.lightest.oklch.h,
      })
    : oklchToHex({
        l: 0.14,
        c: Math.min(palette.darkest.oklch.c, 0.025),
        h: palette.darkest.oklch.h,
      });

  let lyricHex = tuneLightnessForContrast(baseLyric, effectiveBgHex, 7.0, preferLight);
  if (isPureWhiteOrBlackGlare(lyricHex, effectiveBgHex)) {
    lyricHex = preferLight ? '#F6F7FA' : '#12151F';
  }

  // Heading uses the strongest accent (with red-green guard + 4.5:1 check)
  const clashSafeAccent = avoidRedGreenClash(palette.accent.hex, effectiveBgHex);
  const headingHex = tuneLightnessForContrast(
    clashSafeAccent,
    effectiveBgHex,
    4.5,
    preferLight,
  );

  // Cue uses a softer tint of the accent
  const accentOk = hexToOklch(clashSafeAccent);
  const softCueStart = oklchToHex({
    l: preferLight ? Math.max(accentOk.l, 0.80) : Math.min(accentOk.l, 0.30),
    c: accentOk.c * 0.65,
    h: accentOk.h,
  });
  const cueHex = tuneLightnessForContrast(softCueStart, effectiveBgHex, 4.5, preferLight);

  const shadowHex: HexColor = '#0B0E17';
  const outlineHex = oklchToHex({
    l: Math.min(Math.max(palette.darkest.oklch.l, 0.12), 0.18),
    c: Math.min(palette.darkest.oklch.c, 0.04),
    h: palette.darkest.oklch.h,
  });

  return {
    lyricHex,
    headingHex,
    cueHex,
    glowHex: clashSafeAccent,
    outlineHex,
    shadowHex,
  };
}

export interface ReadabilityInput {
  backgroundHex: HexColor;
  brightZoneHex?: HexColor;
  busyness?: number;
  palette: Palette5;
  baseOverlayOpacity?: number;
  projectorMode?: boolean;
}

/**
 * Evaluates contrast across both average and bright-zone samples, automatically
 * raising the dark overlay opacity (and recommending blur/shadow/outline) until
 * lyric text hits >= 7:1 and headings hit >= 4.5:1.
 */
export function assessSlideReadability(input: ReadabilityInput): {
  assessment: ReadabilityAssessment;
  textColors: SmartTextColors;
} {
  const {
    backgroundHex,
    brightZoneHex = backgroundHex,
    busyness = 0,
    palette,
    baseOverlayOpacity = 0.45,
    projectorMode = false,
  } = input;

  // Glare-safe dark overlay derived from palette.darkest (never pure #000000)
  const overlayColorHex = oklchToHex({
    l: Math.min(Math.max(palette.darkest.oklch.l, 0.10), 0.14),
    c: Math.min(palette.darkest.oklch.c, 0.035),
    h: palette.darkest.oklch.h,
  });

  let overlayOpacity = Math.min(
    0.88,
    Math.max(projectorMode ? Math.max(baseOverlayOpacity, 0.55) : baseOverlayOpacity, 0),
  );

  let effectiveWorstBg = blendHexOverHex(brightZoneHex, overlayColorHex, overlayOpacity);
  let textColors = pickSmartTextColors(palette, effectiveWorstBg, { projectorMode });
  let lyricContrast = getContrastRatio(textColors.lyricHex, effectiveWorstBg);
  let headingContrast = getContrastRatio(textColors.headingHex, effectiveWorstBg);

  while ((lyricContrast < 7.0 || headingContrast < 4.5) && overlayOpacity < 0.88) {
    overlayOpacity = Math.min(0.88, Number((overlayOpacity + 0.04).toFixed(2)));
    effectiveWorstBg = blendHexOverHex(brightZoneHex, overlayColorHex, overlayOpacity);
    textColors = pickSmartTextColors(palette, effectiveWorstBg, { projectorMode });
    lyricContrast = getContrastRatio(textColors.lyricHex, effectiveWorstBg);
    headingContrast = getContrastRatio(textColors.headingHex, effectiveWorstBg);
  }

  const cueContrast = getContrastRatio(textColors.cueHex, effectiveWorstBg);
  const needsBlurZone = busyness > 0.22 || overlayOpacity >= 0.65;
  const needsTextShadow = busyness > 0.14 || lyricContrast < 9.0 || projectorMode;
  const needsTextOutline = busyness > 0.36 || lyricContrast < 7.0;

  let grade: ReadabilityGrade = 'Needs Boost';
  if (lyricContrast >= 7.0 && headingContrast >= 4.5) {
    grade = 'AAA';
  } else if (lyricContrast >= 4.5 && headingContrast >= 3.0) {
    grade = 'AA';
  }

  const warnings: string[] = [];
  if (overlayOpacity > baseOverlayOpacity + 0.05) {
    warnings.push(
      `Dark overlay automatically raised to ${Math.round(overlayOpacity * 100)}% to guarantee 7:1 lyric readability.`,
    );
  }
  if (needsBlurZone) {
    warnings.push('Busy or bright background detected — soft backdrop blur zone enabled behind lyrics.');
  }
  if (lyricContrast < 7.0) {
    warnings.push('Lyric contrast is below 7:1 even at maximum overlay; consider a darker image.');
  }

  return {
    assessment: {
      lyricContrast,
      headingContrast,
      cueContrast,
      recommendedOverlayOpacity: overlayOpacity,
      overlayColorHex,
      needsBlurZone,
      needsTextShadow,
      needsTextOutline,
      backgroundBusyness: Number(busyness.toFixed(2)),
      grade,
      warnings,
    },
    textColors,
  };
}
