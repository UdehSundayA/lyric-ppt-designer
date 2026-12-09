import type { ClashCheckResult, HarmonyScheme, HexColor, Palette5 } from '@/types';
import { getHarmonyAnchorHues } from './harmony';
import { hexToOklch, hueDistanceDeg, normalizeHue, oklchToHex } from './oklch';
import { avoidRedGreenClash, isRedGreenPair } from './safety';

const CLASH_THRESHOLD_DEG = 24;

/**
 * Checks whether a manually picked color harmonizes with the active palette & scheme.
 * Offers harmonious snap swatches and a one-tap "fix it" suggestion if it clashes.
 */
export function checkColorClash(
  candidateHex: HexColor,
  palette: Palette5,
  scheme: HarmonyScheme,
): ClashCheckResult {
  const candidate = hexToOklch(candidateHex);
  const baseHue = palette.dominant.oklch.h ?? 255;
  const anchors = getHarmonyAnchorHues(baseHue, scheme);

  // Build harmonious snap swatches across the scheme anchors + palette accents
  const snaps: HexColor[] = [
    palette.accent.hex,
    palette.secondary.hex,
    ...anchors.map((h) =>
      avoidRedGreenClash(
        oklchToHex({ l: 0.76, c: 0.14, h }),
        palette.dominant.hex,
      ),
    ),
    ...anchors.map((h) =>
      avoidRedGreenClash(
        oklchToHex({ l: 0.42, c: 0.11, h }),
        palette.dominant.hex,
      ),
    ),
  ];

  const uniqueSnaps = Array.from(new Set(snaps)).slice(0, 8);

  // Near-neutral colors (off-whites, charcoals) never clash hue-wise
  if (candidate.c < 0.04 || candidate.h === undefined) {
    return {
      clashes: false,
      deltaHueDeg: 0,
      suggestedFixHex: candidateHex,
      harmoniousSnaps: uniqueSnaps,
    };
  }

  // Red-on-green safety guard
  if (
    isRedGreenPair(candidateHex, palette.dominant.hex) ||
    isRedGreenPair(candidateHex, palette.darkest.hex)
  ) {
    const fixed = avoidRedGreenClash(candidateHex, palette.dominant.hex);
    return {
      clashes: true,
      reason: 'Red-on-green contrast fails color-blind & projector safety.',
      deltaHueDeg: 180,
      suggestedFixHex: fixed,
      harmoniousSnaps: uniqueSnaps,
    };
  }

  // Measure shortest angular distance to any valid anchor hue in the scheme
  let nearestAnchor = anchors[0];
  let minDistance = 180;
  for (const anchor of anchors) {
    const dist = hueDistanceDeg(candidate.h, anchor);
    if (dist < minDistance) {
      minDistance = dist;
      nearestAnchor = anchor;
    }
  }

  if (minDistance > CLASH_THRESHOLD_DEG) {
    const suggestedFixHex = avoidRedGreenClash(
      oklchToHex({
        l: Math.min(Math.max(candidate.l, 0.22), 0.85),
        c: Math.min(candidate.c, 0.17),
        h: normalizeHue(nearestAnchor),
      }),
      palette.dominant.hex,
    );

    return {
      clashes: true,
      reason: `Hue sits ${Math.round(minDistance)}° away from your ${scheme} harmony anchors.`,
      deltaHueDeg: Math.round(minDistance),
      suggestedFixHex,
      harmoniousSnaps: uniqueSnaps,
    };
  }

  return {
    clashes: false,
    deltaHueDeg: Math.round(minDistance),
    suggestedFixHex: candidateHex,
    harmoniousSnaps: uniqueSnaps,
  };
}
