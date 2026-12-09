import { describe, expect, it } from 'vitest';
import {
  CURATED_THEMES,
  applyProjectorSafety,
  assessSlideReadability,
  avoidRedGreenClash,
  blendHexOverHex,
  checkColorClash,
  computeSongColorVariation,
  extractPaletteFromPixels,
  generateHarmonyPalette,
  getContrastRatio,
  getPresetsByCategory,
  hueDistanceDeg,
  isPureWhiteOrBlackGlare,
  isRedGreenPair,
  pickSmartTextColors,
  pickSurprisePreset,
  resolveTextStyle,
  sampleTextZoneFromPixels,
  simulateColorBlindness,
} from '@/color';
import type { HarmonyScheme, HexColor } from '@/types';

function makeImageBuffer(
  width: number,
  height: number,
  paintPixel: (x: number, y: number) => [number, number, number, number],
): Uint8ClampedArray {
  const buf = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [r, g, b, a] = paintPixel(x, y);
      const idx = (y * width + x) * 4;
      buf[idx] = r;
      buf[idx + 1] = g;
      buf[idx + 2] = b;
      buf[idx + 3] = a;
    }
  }
  return buf;
}

describe('OKLCH & contrast maths', () => {
  it('computes accurate WCAG contrast ratios and alpha overlay blends', () => {
    expect(getContrastRatio('#F6F4EF', '#0C1026')).toBeGreaterThan(14);
    expect(getContrastRatio('#334455', '#334455')).toBe(1);

    const blended = blendHexOverHex('#FFFFFF', '#101428', 0.5);
    expect(blended).not.toBe('#FFFFFF');
    expect(getContrastRatio('#F6F4EF', blended)).toBeGreaterThan(
      getContrastRatio('#F6F4EF', '#FFFFFF'),
    );
  });

  it('detects harsh pure #FFFFFF on #000000 glare', () => {
    expect(isPureWhiteOrBlackGlare('#FFFFFF', '#000000')).toBe(true);
    expect(isPureWhiteOrBlackGlare('#F6F4EF', '#0E0E12')).toBe(false);
  });
});

describe('palette extraction on sample images', () => {
  it('extracts vibrant dominant & accent colors while ignoring near-grey noise', () => {
    // 60x40 image: 45% near-grey fog, 35% deep indigo-purple, 20% warm gold sun
    const rgba = makeImageBuffer(60, 40, (x, y) => {
      if ((x + y) % 5 === 0 || y < 12) {
        return [128, 129, 131, 255]; // near-grey noise
      }
      if (x > 40 && y >= 18) {
        return [240, 172, 46, 255]; // warm amber accent
      }
      return [42, 28, 92, 255]; // deep purple-indigo dominant
    });

    const palette = extractPaletteFromPixels(rgba, 60, 40);
    // Dominant should stay deep indigo/purple (chroma > 0.04, not grey)
    expect(palette.dominant.oklch.c).toBeGreaterThan(0.04);
    expect(palette.accent.oklch.c).toBeGreaterThan(0.08);
    // Accent hue should lean warm amber (~50-100 deg) while dominant leans violet (~260-310 deg)
    expect(palette.accent.oklch.h).toBeGreaterThan(40);
    expect(palette.accent.oklch.h).toBeLessThan(110);
    expect(palette.dominant.oklch.h).toBeGreaterThan(240);
  });

  it('extracts distinct 5-color palette from a dark concert stage image', () => {
    const rgba = makeImageBuffer(64, 36, (x, y) => {
      if (x < 16 && y < 16) return [36, 195, 225, 255]; // cyan stage beam
      if (x > 48 && y < 16) return [225, 72, 165, 255]; // magenta spotlight
      if (x === 32 && y === 18) return [250, 248, 240, 255]; // bright highlight
      return [14, 20, 46, 255]; // deep navy crowd/stage
    });

    const palette = extractPaletteFromPixels(rgba, 64, 36);
    expect(palette.darkest.oklch.l).toBeLessThan(0.22);
    expect(palette.lightest.oklch.l).toBeGreaterThan(0.90);
    expect(palette.accent.hex).not.toBe(palette.dominant.hex);
  });

  it('gracefully handles monochrome/greyscale images without NaN or crashes', () => {
    const rgba = makeImageBuffer(32, 32, (x) => {
      const v = Math.round((x / 31) * 200) + 20;
      return [v, v, v, 255];
    });
    const palette = extractPaletteFromPixels(rgba, 32, 32);
    expect(palette.dominant.hex).toMatch(/^#[0-9A-F]{6}$/);
    expect(palette.accent.hex).toMatch(/^#[0-9A-F]{6}$/);
  });

  it('measures higher busyness on high-contrast checkerboards than solid backgrounds', () => {
    const solid = makeImageBuffer(40, 40, () => [24, 32, 68, 255]);
    const busy = makeImageBuffer(40, 40, (x, y) =>
      (x + y) % 2 === 0 ? [245, 245, 245, 255] : [18, 20, 32, 255],
    );

    const solidSample = sampleTextZoneFromPixels(solid, 40, 40);
    const busySample = sampleTextZoneFromPixels(busy, 40, 40);

    expect(solidSample.busyness).toBeLessThan(0.05);
    expect(busySample.busyness).toBeGreaterThan(0.75);
  });
});

describe('OKLCH harmony generation', () => {
  const schemes: HarmonyScheme[] = [
    'analogous',
    'complementary',
    'split-complementary',
    'triadic',
    'tetradic',
    'monochromatic',
  ];

  it.each(schemes)('generates a valid 5-color palette in OKLCH for %s', (scheme) => {
    const palette = generateHarmonyPalette('#2D3A8C', scheme);
    expect(palette.dominant.hex).toMatch(/^#[0-9A-F]{6}$/);
    expect(palette.secondary.hex).toMatch(/^#[0-9A-F]{6}$/);
    expect(palette.accent.hex).toMatch(/^#[0-9A-F]{6}$/);
    expect(palette.lightest.oklch.l).toBeGreaterThan(0.9);
    expect(palette.darkest.oklch.l).toBeLessThan(0.22);
  });

  it('rotates complementary accent ~180 deg in OKLCH and mutes neon chroma in projector mode', () => {
    const palette = generateHarmonyPalette('#1E3A8A', 'complementary');
    const domHue = palette.dominant.oklch.h ?? 0;
    const accHue = palette.accent.oklch.h ?? 0;
    expect(hueDistanceDeg(domHue, accHue)).toBeGreaterThan(150);

    const neon = generateHarmonyPalette('#FF00AA', 'triadic');
    const safe = applyProjectorSafety(neon);
    expect(safe.accent.oklch.c).toBeLessThanOrEqual(0.175);
    expect(safe.lightest.hex).not.toBe('#FFFFFF');
    expect(safe.darkest.hex).not.toBe('#000000');
  });
});

describe('smart text selection & readability contrast guarantee', () => {
  it('picks >= 7:1 lyrics, >= 4.5:1 heading & cue on dark backgrounds without pure #FFF/#000 glare', () => {
    const palette = generateHarmonyPalette('#1B2452', 'complementary');
    const colors = pickSmartTextColors(palette, palette.dominant.hex);

    expect(getContrastRatio(colors.lyricHex, palette.dominant.hex)).toBeGreaterThanOrEqual(7.0);
    expect(getContrastRatio(colors.headingHex, palette.dominant.hex)).toBeGreaterThanOrEqual(4.5);
    expect(getContrastRatio(colors.cueHex, palette.dominant.hex)).toBeGreaterThanOrEqual(4.5);
    expect(isPureWhiteOrBlackGlare(colors.lyricHex, palette.dominant.hex)).toBe(false);
  });

  it('automatically increases overlay opacity on bright images until lyric contrast reaches >= 7:1', () => {
    const palette = generateHarmonyPalette('#2B3570', 'complementary');
    const { assessment, textColors } = assessSlideReadability({
      backgroundHex: '#F2EFE9',
      brightZoneHex: '#FAFAFA',
      busyness: 0.1,
      palette,
      baseOverlayOpacity: 0.45,
    });

    expect(assessment.recommendedOverlayOpacity).toBeGreaterThan(0.45);
    expect(assessment.lyricContrast).toBeGreaterThanOrEqual(7.0);
    expect(assessment.headingContrast).toBeGreaterThanOrEqual(4.5);
    expect(assessment.grade).toBe('AAA');
    expect(textColors.lyricHex).toMatch(/^#[0-9A-F]{6}$/);
  });

  it('enables blur zone and text shadow on busy backgrounds', () => {
    const palette = generateHarmonyPalette('#1B2452', 'analogous');
    const { assessment } = assessSlideReadability({
      backgroundHex: '#485478',
      brightZoneHex: '#D8DCE8',
      busyness: 0.55,
      palette,
    });

    expect(assessment.needsBlurZone).toBe(true);
    expect(assessment.needsTextShadow).toBe(true);
    expect(assessment.needsTextOutline).toBe(true);
  });
});

describe('12 curated mood presets & Surprise me', () => {
  it('provides exactly 12 curated presets (4 per category) flagged as placeholder suggestions', () => {
    expect(CURATED_THEMES).toHaveLength(12);
    expect(getPresetsByCategory('Praise')).toHaveLength(4);
    expect(getPresetsByCategory('Worship')).toHaveLength(4);
    expect(getPresetsByCategory('Special Song')).toHaveLength(4);
    expect(CURATED_THEMES.every((t) => t.isPlaceholderSuggestion)).toBe(true);
  });

  it('ensures every curated preset passes >= 7:1 lyric and >= 4.5:1 heading contrast out of the box', () => {
    for (const preset of CURATED_THEMES) {
      const colors = pickSmartTextColors(preset.palette, preset.palette.dominant.hex);
      const lyricContrast = getContrastRatio(colors.lyricHex, preset.palette.dominant.hex);
      const headingContrast = getContrastRatio(colors.headingHex, preset.palette.dominant.hex);
      expect(lyricContrast, `${preset.name} lyric contrast`).toBeGreaterThanOrEqual(7.0);
      expect(headingContrast, `${preset.name} heading contrast`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('pickSurprisePreset respects category and excludes current preset id', () => {
    const pick = pickSurprisePreset('Praise', 'praise-sunset-revival', () => 0);
    expect(pick.category).toBe('Praise');
    expect(pick.id).not.toBe('praise-sunset-revival');
  });
});

describe('service-wide per-song variations, color-blind safety & clash detection', () => {
  it('shifts hue 15-30 deg and cycles patterns across consecutive songs', () => {
    const master = {
      baseHex: '#171C42' as HexColor,
      scheme: 'complementary' as const,
      palette: CURATED_THEMES[4].palette,
      projectorMode: false,
      colorBlindPreview: 'none' as const,
    };

    const s0 = computeSongColorVariation({ songId: 'a', songIndex: 0, masterPalette: master });
    const s1 = computeSongColorVariation({ songId: 'b', songIndex: 1, masterPalette: master });
    const s2 = computeSongColorVariation({ songId: 'c', songIndex: 2, masterPalette: master });

    expect(s0.hueShiftDeg).toBe(0);
    expect(Math.abs(s1.hueShiftDeg)).toBeGreaterThanOrEqual(15);
    expect(Math.abs(s1.hueShiftDeg)).toBeLessThanOrEqual(30);
    expect(s1.palette.dominant.hex).not.toBe(s0.palette.dominant.hex);
    expect(s2.pattern).not.toBe(s1.pattern);
  });

  it('simulates deuteranopia, protanopia, tritanopia and guards against red-on-green', () => {
    const red: HexColor = '#D92B2B';
    const green: HexColor = '#21A64A';
    expect(simulateColorBlindness(red, 'none')).toBe(red);
    expect(simulateColorBlindness(red, 'deuteranopia')).not.toBe(red);
    expect(simulateColorBlindness(red, 'protanopia')).not.toBe(red);
    expect(simulateColorBlindness('#3B82F6', 'tritanopia')).not.toBe('#3B82F6');

    expect(isRedGreenPair(red, green)).toBe(true);
    const fixed = avoidRedGreenClash(red, green);
    expect(isRedGreenPair(fixed, green)).toBe(false);
  });

  it('detects manual hue clashes and offers a one-tap harmonious fix', () => {
    const palette = generateHarmonyPalette('#1B2A6B', 'analogous');
    const clashingGreen: HexColor = '#2DC95A';
    const check = checkColorClash(clashingGreen, palette, 'analogous');

    expect(check.clashes).toBe(true);
    expect(check.harmoniousSnaps.length).toBeGreaterThan(0);

    const recheck = checkColorClash(check.suggestedFixHex, palette, 'analogous');
    expect(recheck.clashes).toBe(false);
  });

  it('resolves all 4 text styles with accent-tinted glow/outline', () => {
    const palette = CURATED_THEMES[0].palette;
    const textColors = pickSmartTextColors(palette, palette.dominant.hex);

    const clean = resolveTextStyle('clean-white', textColors, palette);
    const glow = resolveTextStyle('gold-glow', textColors, palette);
    const neon = resolveTextStyle('neon-outline', textColors, palette);
    const shadow = resolveTextStyle('soft-shadow', textColors, palette);

    expect(clean.glow).toBeUndefined();
    expect(glow.glow?.colorHex).toBe(palette.accent.hex);
    expect(neon.outline?.colorHex).toBe(palette.accent.hex);
    expect(shadow.shadow?.opacity).toBeGreaterThan(0.7);
  });
});
