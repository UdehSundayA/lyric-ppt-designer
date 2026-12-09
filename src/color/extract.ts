import { wcagLuminance } from 'culori';
import type { HexColor, OklchColor, Palette5 } from '@/types';
import {
  hueDistanceDeg,
  makeSwatch,
  normalizeHue,
  oklchToHex,
  rgbToHex,
  rgbToOklch,
} from './oklch';
import { applyProjectorSafety, avoidRedGreenClash } from './safety';

interface Bucket {
  count: number;
  sumL: number;
  sumC: number;
  sumCosH: number;
  sumSinH: number;
}

export interface TextZoneSample {
  averageHex: HexColor;
  bright90thHex: HexColor;
  busyness: number;
}

const HUE_BUCKETS = 24; // 15 deg per bucket

function bucketCentroid(b: Bucket): OklchColor {
  const n = Math.max(b.count, 1);
  const meanRad = Math.atan2(b.sumSinH / n, b.sumCosH / n);
  return {
    l: b.sumL / n,
    c: b.sumC / n,
    h: normalizeHue((meanRad * 180) / Math.PI),
  };
}

/**
 * Extracts a 5-color OKLCH palette (dominant, secondary, accent, lightest, darkest)
 * from raw RGBA pixel data while ignoring near-grey noise.
 */
export function extractPaletteFromPixels(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  options?: { projectorMode?: boolean },
): Palette5 {
  const totalPixels = Math.max(width * height, 1);
  const stride = Math.max(1, Math.floor(totalPixels / 3600));

  const buckets = new Map<string, Bucket>();
  let chromaticCount = 0;
  let validCount = 0;

  let lightestColor: OklchColor = { l: 0.94, c: 0.01, h: 80 };
  let lightestScore = -1;
  let darkestColor: OklchColor = { l: 0.14, c: 0.02, h: 255 };
  let darkestScore = 2;

  for (let idx = 0; idx < totalPixels; idx += stride) {
    const offset = idx * 4;
    const a = rgba[offset + 3] ?? 255;
    if (a < 128) continue;

    const ok = rgbToOklch({
      r: rgba[offset],
      g: rgba[offset + 1],
      b: rgba[offset + 2],
    });
    validCount += 1;

    if (ok.l > lightestScore) {
      lightestScore = ok.l;
      lightestColor = ok;
    }
    if (ok.l < darkestScore) {
      darkestScore = ok.l;
      darkestColor = ok;
    }

    // Ignore near-grey noise and clipped black/white extremes
    if (ok.c < 0.035 || ok.l < 0.08 || ok.l > 0.94 || ok.h === undefined) {
      continue;
    }

    chromaticCount += 1;
    const hueIdx = Math.floor(normalizeHue(ok.h) / (360 / HUE_BUCKETS)) % HUE_BUCKETS;
    const lightTier = ok.l < 0.36 ? 0 : ok.l < 0.68 ? 1 : 2;
    const key = `${hueIdx}:${lightTier}`;

    const rad = (ok.h * Math.PI) / 180;
    const existing = buckets.get(key);
    if (existing) {
      existing.count += 1;
      existing.sumL += ok.l;
      existing.sumC += ok.c;
      existing.sumCosH += Math.cos(rad);
      existing.sumSinH += Math.sin(rad);
    } else {
      buckets.set(key, {
        count: 1,
        sumL: ok.l,
        sumC: ok.c,
        sumCosH: Math.cos(rad),
        sumSinH: Math.sin(rad),
      });
    }
  }

  // Fallback for monochrome / greyscale images
  if (validCount === 0 || chromaticCount < Math.max(8, validCount * 0.02)) {
    const baseHue = lightestColor.h ?? 240;
    const neutralPalette: Palette5 = {
      dominant: makeSwatch('dominant', { l: 0.24, c: 0.015, h: baseHue }, 'Dominant'),
      secondary: makeSwatch('secondary', { l: 0.38, c: 0.02, h: baseHue }, 'Secondary'),
      accent: makeSwatch('accent', { l: 0.78, c: 0.04, h: 75 }, 'Accent'),
      lightest: makeSwatch('lightest', { l: 0.96, c: 0.008, h: baseHue }, 'Lightest'),
      darkest: makeSwatch('darkest', { l: 0.14, c: 0.012, h: baseHue }, 'Darkest'),
    };
    return options?.projectorMode ? applyProjectorSafety(neutralPalette) : neutralPalette;
  }

  const ranked = Array.from(buckets.values())
    .map((b) => {
      const centroid = bucketCentroid(b);
      const score = b.count * (0.55 + centroid.c * 2.5);
      return { centroid, count: b.count, score };
    })
    .sort((a, b) => b.score - a.score);

  const dom = ranked[0].centroid;
  const domHue = dom.h ?? 250;

  // Pick secondary distinct in hue (>= 24 deg) or lightness (>= 0.18)
  const secCandidate =
    ranked.find((item) => {
      const hDist = hueDistanceDeg(item.centroid.h ?? domHue, domHue);
      const lDist = Math.abs(item.centroid.l - dom.l);
      return hDist >= 24 || lDist >= 0.18;
    }) ?? ranked[0];

  // Pick accent prioritizing high chroma and distinct hue from dominant
  const accentRanked = [...ranked].sort((a, b) => {
    const distA = hueDistanceDeg(a.centroid.h ?? domHue, domHue);
    const distB = hueDistanceDeg(b.centroid.h ?? domHue, domHue);
    const scoreA = a.centroid.c * (distA >= 28 ? 1.8 : 0.7) * Math.log2(a.count + 2);
    const scoreB = b.centroid.c * (distB >= 28 ? 1.8 : 0.7) * Math.log2(b.count + 2);
    return scoreB - scoreA;
  });

  const bestAccent = accentRanked[0]?.centroid;
  const accentHue =
    bestAccent && hueDistanceDeg(bestAccent.h ?? domHue, domHue) >= 24
      ? (bestAccent.h ?? normalizeHue(domHue + 180))
      : normalizeHue(domHue + 180);

  const domSwatchHex = oklchToHex({
    l: Math.min(Math.max(dom.l, 0.19), 0.34),
    c: Math.min(dom.c, 0.16),
    h: domHue,
  });

  const rawAccentHex = oklchToHex({
    l: Math.min(Math.max(bestAccent?.l ?? 0.75, 0.70), 0.84),
    c: Math.min(Math.max(bestAccent?.c ?? 0.14, 0.11), 0.18),
    h: accentHue,
  });
  const safeAccentHex = avoidRedGreenClash(rawAccentHex, domSwatchHex);

  const palette: Palette5 = {
    dominant: makeSwatch('dominant', domSwatchHex, 'Dominant'),
    secondary: makeSwatch(
      'secondary',
      {
        l: Math.min(Math.max(secCandidate.centroid.l, 0.28), 0.52),
        c: Math.min(secCandidate.centroid.c, 0.15),
        h: secCandidate.centroid.h ?? normalizeHue(domHue + 28),
      },
      'Secondary',
    ),
    accent: makeSwatch('accent', safeAccentHex, 'Accent'),
    lightest: makeSwatch(
      'lightest',
      {
        l: Math.min(Math.max(lightestColor.l, 0.92), 0.965),
        c: Math.min(lightestColor.c, 0.025),
        h: lightestColor.h ?? accentHue,
      },
      'Lightest',
    ),
    darkest: makeSwatch(
      'darkest',
      {
        l: Math.min(Math.max(darkestColor.l, 0.13), 0.19),
        c: Math.min(darkestColor.c, 0.05),
        h: darkestColor.h ?? domHue,
      },
      'Darkest',
    ),
  };

  return options?.projectorMode ? applyProjectorSafety(palette) : palette;
}

/**
 * Samples the lyric-text region of an image to determine its average color,
 * 90th-percentile brightest spot (worst-case contrast), and luminance variance (busyness).
 */
export function sampleTextZoneFromPixels(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  zone?: { topRatio?: number; bottomRatio?: number; leftRatio?: number; rightRatio?: number },
): TextZoneSample {
  const x0 = Math.max(0, Math.floor(width * (zone?.leftRatio ?? 0.08)));
  const x1 = Math.min(width, Math.ceil(width * (zone?.rightRatio ?? 0.92)));
  const y0 = Math.max(0, Math.floor(height * (zone?.topRatio ?? 0.22)));
  const y1 = Math.min(height, Math.ceil(height * (zone?.bottomRatio ?? 0.88)));

  const regionW = Math.max(1, x1 - x0);
  const regionH = Math.max(1, y1 - y0);
  const step = Math.max(1, Math.floor(Math.sqrt((regionW * regionH) / 900)));

  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  const samples: Array<{ lum: number; hex: HexColor }> = [];

  for (let y = y0; y < y1; y += step) {
    for (let x = x0; x < x1; x += step) {
      const idx = (y * width + x) * 4;
      const r = rgba[idx];
      const g = rgba[idx + 1];
      const b = rgba[idx + 2];
      sumR += r;
      sumG += g;
      sumB += b;
      const hex = rgbToHex({ r, g, b });
      const lum = wcagLuminance(hex) ?? 0;
      samples.push({ lum, hex });
    }
  }

  if (samples.length === 0) {
    return {
      averageHex: '#181C2E',
      bright90thHex: '#181C2E',
      busyness: 0,
    };
  }

  const avgHex = rgbToHex({
    r: sumR / samples.length,
    g: sumG / samples.length,
    b: sumB / samples.length,
  });

  samples.sort((a, b) => a.lum - b.lum);
  const p90Idx = Math.min(samples.length - 1, Math.floor(samples.length * 0.9));
  const bright90thHex = samples[p90Idx].hex;

  const meanLum = samples.reduce((acc, s) => acc + s.lum, 0) / samples.length;
  const variance =
    samples.reduce((acc, s) => acc + (s.lum - meanLum) ** 2, 0) / samples.length;
  const stdDev = Math.sqrt(variance);
  // stdDev of 0.35+ corresponds to heavy high-contrast texture -> busyness = 1.0
  const busyness = Math.min(1, stdDev / 0.35);

  return {
    averageHex: avgHex,
    bright90thHex,
    busyness,
  };
}
