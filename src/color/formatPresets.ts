import type {
  FormatPreset,
  HexColor,
  Palette5,
  ShapeFormatOptions,
  SlideFormatProfile,
  SmartTextColors,
  TextRoleFormatOptions,
} from '@/types';
import { hexToOklch, oklchToHex } from './oklch';

function baseTextRole(
  overrides: Partial<Omit<TextRoleFormatOptions, 'fill' | 'outline' | 'shadow' | 'glow' | 'reflection' | 'textBox'>> & {
    fill?: Partial<TextRoleFormatOptions['fill']>;
    outline?: Partial<TextRoleFormatOptions['outline']>;
    shadow?: Partial<TextRoleFormatOptions['shadow']>;
    glow?: Partial<TextRoleFormatOptions['glow']>;
    reflection?: Partial<TextRoleFormatOptions['reflection']>;
    textBox?: Partial<TextRoleFormatOptions['textBox']>;
  } = {},
): TextRoleFormatOptions {
  return {
    fill: {
      mode: 'solid',
      color: '#F6F4EF',
      autoTintFromPalette: true,
      transparencyPct: 0,
      gradient: {
        color1: '#FFF5C0',
        color2: '#E6A22E',
        angleDeg: 90,
        transparency1Pct: 0,
        transparency2Pct: 0,
        autoTintFromPalette: true,
      },
      ...overrides.fill,
    },
    outline: {
      enabled: false,
      color: '#0D1024',
      autoTintFromPalette: true,
      widthPt: 1.0,
      transparencyPct: 0,
      ...overrides.outline,
    },
    shadow: {
      enabled: true,
      color: '#090B14',
      blurPt: 8,
      distancePt: 3,
      angleDeg: 45,
      transparencyPct: 24,
      ...overrides.shadow,
    },
    glow: {
      enabled: false,
      color: '#E6AE4C',
      sizePt: 10,
      transparencyPct: 45,
      autoTintFromPalette: true,
      ...overrides.glow,
    },
    reflection: {
      enabled: false,
      blurPt: 2,
      distancePt: 2,
      startOpacityPct: 35,
      endPositionPct: 42,
      ...overrides.reflection,
    },
    textBox: {
      bold: false,
      italic: false,
      allCaps: false,
      letterSpacingPt: 0,
      lineSpacingMultiple: 1.24,
      align: 'center',
      valign: 'top',
      marginIn: { top: 0.08, bottom: 0.08, left: 0.14, right: 0.14 },
      ...overrides.textBox,
    },
  };
}

function baseShapeOptions(
  overrides: Partial<Omit<ShapeFormatOptions, 'fill' | 'line' | 'shadow' | 'glow' | 'paddingIn'>> & {
    fill?: Partial<ShapeFormatOptions['fill']>;
    line?: Partial<ShapeFormatOptions['line']>;
    shadow?: Partial<ShapeFormatOptions['shadow']>;
    glow?: Partial<ShapeFormatOptions['glow']>;
    paddingIn?: Partial<ShapeFormatOptions['paddingIn']>;
  } = {},
): ShapeFormatOptions {
  return {
    shapeKind: 'none',
    autoEnableOnBusyBg: true,
    fill: {
      mode: 'solid',
      color: '#0D1024',
      autoTintFromPalette: true,
      transparencyPct: 54,
      gradient: {
        color1: '#171C42',
        color2: '#0D1024',
        angleDeg: 135,
        transparency1Pct: 44,
        transparency2Pct: 58,
        autoTintFromPalette: true,
      },
      ...overrides.fill,
    },
    line: {
      enabled: true,
      color: '#E6AE4C',
      autoTintFromPalette: true,
      widthPt: 1.0,
      dashStyle: 'solid',
      transparencyPct: 72,
      ...overrides.line,
    },
    shadow: {
      enabled: true,
      color: '#05070D',
      blurPt: 14,
      distancePt: 4,
      angleDeg: 90,
      transparencyPct: 45,
      ...overrides.shadow,
    },
    glow: {
      enabled: false,
      color: '#E6AE4C',
      sizePt: 8,
      transparencyPct: 65,
      autoTintFromPalette: true,
      ...overrides.glow,
    },
    softEdgePt: 0,
    cornerRadius: 0.22,
    backdropBlurPx: 12,
    paddingIn: {
      top: 0.45,
      bottom: 0.35,
      left: 0.35,
      right: 0.35,
      ...overrides.paddingIn,
    },
    ...overrides.shapeKind !== undefined ? { shapeKind: overrides.shapeKind } : {},
    ...overrides.autoEnableOnBusyBg !== undefined
      ? { autoEnableOnBusyBg: overrides.autoEnableOnBusyBg }
      : {},
    ...overrides.softEdgePt !== undefined ? { softEdgePt: overrides.softEdgePt } : {},
    ...overrides.cornerRadius !== undefined ? { cornerRadius: overrides.cornerRadius } : {},
    ...overrides.backdropBlurPx !== undefined
      ? { backdropBlurPx: overrides.backdropBlurPx }
      : {},
  };
}

export const FORMAT_PRESETS: readonly FormatPreset[] = [
  {
    id: 'broadcast-clean',
    name: 'Clean Broadcast',
    description: 'Clean full-bleed lyrics with automatic frosted card only on busy photos.',
    profile: {
      presetId: 'broadcast-clean',
      shape: baseShapeOptions({ shapeKind: 'none', autoEnableOnBusyBg: true }),
      heading: baseTextRole({
        textBox: { bold: true, valign: 'middle', letterSpacingPt: 0.5 },
      }),
      lyrics: baseTextRole({
        textBox: { bold: false, valign: 'top', lineSpacingMultiple: 1.24 },
      }),
      cue: baseTextRole({
        shadow: { blurPt: 5, distancePt: 2, transparencyPct: 35 },
        textBox: { italic: true, valign: 'middle' },
      }),
    },
  },
  {
    id: 'metallic-gold',
    name: 'Metallic Gold Title',
    description: '2-stop vertical gold gradient on song headings with soft reflection & warm glow.',
    profile: {
      presetId: 'metallic-gold',
      shape: baseShapeOptions({
        shapeKind: 'roundRect',
        fill: { mode: 'gradient', transparencyPct: 50 },
        line: { enabled: true, widthPt: 1.0, transparencyPct: 68 },
      }),
      heading: baseTextRole({
        fill: {
          mode: 'gradient',
          autoTintFromPalette: true,
          gradient: {
            color1: '#FFF6C8',
            color2: '#E59B28',
            angleDeg: 90,
            transparency1Pct: 0,
            transparency2Pct: 0,
            autoTintFromPalette: true,
          },
        },
        glow: { enabled: true, sizePt: 10, transparencyPct: 48, autoTintFromPalette: true },
        reflection: {
          enabled: true,
          blurPt: 2,
          distancePt: 2,
          startOpacityPct: 32,
          endPositionPct: 40,
        },
        textBox: { bold: true, valign: 'middle', letterSpacingPt: 0.5 },
      }),
      lyrics: baseTextRole({
        glow: { enabled: true, sizePt: 6, transparencyPct: 65, autoTintFromPalette: true },
        textBox: { bold: false, valign: 'top', lineSpacingMultiple: 1.26 },
      }),
      cue: baseTextRole({
        textBox: { italic: true, letterSpacingPt: 1.5, valign: 'middle' },
      }),
    },
  },
  {
    id: 'glass-card',
    name: 'Glassmorphism Card',
    description: 'Frosted rounded gradient backdrop card with crisp hairline accent border.',
    profile: {
      presetId: 'glass-card',
      shape: baseShapeOptions({
        shapeKind: 'roundRect',
        cornerRadius: 0.28,
        backdropBlurPx: 16,
        fill: {
          mode: 'gradient',
          gradient: {
            color1: '#1E254D',
            color2: '#0B0E20',
            angleDeg: 140,
            transparency1Pct: 38,
            transparency2Pct: 52,
            autoTintFromPalette: true,
          },
        },
        line: { enabled: true, widthPt: 1.25, dashStyle: 'solid', transparencyPct: 55 },
        shadow: { enabled: true, blurPt: 18, distancePt: 6, transparencyPct: 42 },
      }),
      heading: baseTextRole({
        textBox: { bold: true, valign: 'middle' },
      }),
      lyrics: baseTextRole({
        textBox: { bold: false, valign: 'top', lineSpacingMultiple: 1.28 },
      }),
      cue: baseTextRole({
        textBox: { italic: true, allCaps: true, letterSpacingPt: 2.0, valign: 'middle' },
      }),
    },
  },
  {
    id: 'neon-stage',
    name: 'Neon Stage Outline',
    description: 'Bold outlined lyrics with accent neon glow and glowing border frame.',
    profile: {
      presetId: 'neon-stage',
      shape: baseShapeOptions({
        shapeKind: 'roundRect',
        cornerRadius: 0.2,
        fill: { mode: 'solid', transparencyPct: 58 },
        line: { enabled: true, widthPt: 1.75, dashStyle: 'solid', transparencyPct: 28 },
        glow: { enabled: true, sizePt: 10, transparencyPct: 52, autoTintFromPalette: true },
      }),
      heading: baseTextRole({
        outline: { enabled: true, widthPt: 1.5, transparencyPct: 10, autoTintFromPalette: true },
        glow: { enabled: true, sizePt: 14, transparencyPct: 30, autoTintFromPalette: true },
        textBox: { bold: true, valign: 'middle', letterSpacingPt: 1.0 },
      }),
      lyrics: baseTextRole({
        outline: { enabled: true, widthPt: 1.1, transparencyPct: 15, autoTintFromPalette: true },
        glow: { enabled: true, sizePt: 11, transparencyPct: 38, autoTintFromPalette: true },
        textBox: { bold: true, valign: 'top' },
      }),
      cue: baseTextRole({
        glow: { enabled: true, sizePt: 8, transparencyPct: 45, autoTintFromPalette: true },
        textBox: { bold: true, allCaps: true, letterSpacingPt: 2.5, valign: 'middle' },
      }),
    },
  },
  {
    id: 'editorial-cinema',
    name: 'Cinematic Editorial',
    description: 'ALL CAPS wide-tracked headings & cues with airy line spacing and soft-edge frame.',
    profile: {
      presetId: 'editorial-cinema',
      shape: baseShapeOptions({
        shapeKind: 'rect',
        cornerRadius: 0,
        softEdgePt: 10,
        fill: { mode: 'solid', transparencyPct: 48 },
        line: { enabled: false, widthPt: 0.75, transparencyPct: 75 },
      }),
      heading: baseTextRole({
        textBox: { bold: true, allCaps: true, letterSpacingPt: 4.0, valign: 'middle' },
      }),
      lyrics: baseTextRole({
        textBox: { bold: false, letterSpacingPt: 0.4, lineSpacingMultiple: 1.35, valign: 'top' },
      }),
      cue: baseTextRole({
        textBox: { bold: true, italic: false, allCaps: true, letterSpacingPt: 3.5, valign: 'middle' },
      }),
    },
  },
  {
    id: 'sanctuary-high-contrast',
    name: 'High-Contrast Sanctuary',
    description: 'Deep matte backdrop pill with strong dark text outline for bright sanctuaries.',
    profile: {
      presetId: 'sanctuary-high-contrast',
      shape: baseShapeOptions({
        shapeKind: 'pill',
        cornerRadius: 0.45,
        fill: { mode: 'solid', transparencyPct: 26 },
        line: { enabled: true, widthPt: 1.5, dashStyle: 'solid', transparencyPct: 48 },
        shadow: { enabled: true, blurPt: 16, distancePt: 5, transparencyPct: 30 },
      }),
      heading: baseTextRole({
        outline: { enabled: true, color: '#090B14', autoTintFromPalette: false, widthPt: 1.25, transparencyPct: 10 },
        shadow: { enabled: true, blurPt: 10, distancePt: 3, transparencyPct: 18 },
        textBox: { bold: true, valign: 'middle' },
      }),
      lyrics: baseTextRole({
        outline: { enabled: true, color: '#090B14', autoTintFromPalette: false, widthPt: 1.0, transparencyPct: 15 },
        shadow: { enabled: true, blurPt: 9, distancePt: 3, transparencyPct: 18 },
        textBox: { bold: true, valign: 'top', lineSpacingMultiple: 1.26 },
      }),
      cue: baseTextRole({
        textBox: { bold: true, italic: true, valign: 'middle' },
      }),
    },
  },
] as const;

export const DEFAULT_FORMAT_PROFILE: SlideFormatProfile = cloneFormatProfile(
  FORMAT_PRESETS[0].profile,
);

export function cloneFormatProfile(profile: SlideFormatProfile): SlideFormatProfile {
  return JSON.parse(JSON.stringify(profile)) as SlideFormatProfile;
}

export function getFormatPresetById(id: string): FormatPreset | undefined {
  return FORMAT_PRESETS.find((p) => p.id === id);
}

function buildBrightAccentTint(accentHex: HexColor): HexColor {
  const ok = hexToOklch(accentHex);
  return oklchToHex({
    l: Math.min(0.95, Math.max(0.86, ok.l + 0.16)),
    c: Math.min(ok.c * 0.72, 0.12),
    h: ok.h,
  });
}

function resolveTextRole(
  roleOpts: TextRoleFormatOptions,
  defaultSolidColor: HexColor,
  palette: Palette5,
  textColors: SmartTextColors,
): TextRoleFormatOptions {
  const solidColor = roleOpts.fill.autoTintFromPalette
    ? defaultSolidColor
    : roleOpts.fill.color;

  const gradColor1 = roleOpts.fill.gradient.autoTintFromPalette
    ? buildBrightAccentTint(palette.accent.hex)
    : roleOpts.fill.gradient.color1;
  const gradColor2 = roleOpts.fill.gradient.autoTintFromPalette
    ? palette.accent.hex
    : roleOpts.fill.gradient.color2;

  const outlineColor = roleOpts.outline.autoTintFromPalette
    ? palette.accent.hex
    : roleOpts.outline.color;

  const glowColor = roleOpts.glow.autoTintFromPalette
    ? textColors.glowHex
    : roleOpts.glow.color;

  return {
    ...roleOpts,
    fill: {
      ...roleOpts.fill,
      color: solidColor,
      gradient: {
        ...roleOpts.fill.gradient,
        color1: gradColor1,
        color2: gradColor2,
      },
    },
    outline: {
      ...roleOpts.outline,
      color: outlineColor,
    },
    glow: {
      ...roleOpts.glow,
      color: glowColor,
    },
  };
}

/**
 * Resolves all `autoTintFromPalette` flags on a SlideFormatProfile against
 * the active song's OKLCH palette and WCAG-verified SmartTextColors.
 */
export function resolveEffectiveFormatProfile(
  profile: SlideFormatProfile,
  palette: Palette5,
  textColors: SmartTextColors,
): SlideFormatProfile {
  const shapeFillColor = profile.shape.fill.autoTintFromPalette
    ? palette.darkest.hex
    : profile.shape.fill.color;

  const shapeGrad1 = profile.shape.fill.gradient.autoTintFromPalette
    ? palette.dominant.hex
    : profile.shape.fill.gradient.color1;

  const shapeGrad2 = profile.shape.fill.gradient.autoTintFromPalette
    ? palette.darkest.hex
    : profile.shape.fill.gradient.color2;

  const shapeLineColor = profile.shape.line.autoTintFromPalette
    ? palette.accent.hex
    : profile.shape.line.color;

  const shapeGlowColor = profile.shape.glow.autoTintFromPalette
    ? palette.accent.hex
    : profile.shape.glow.color;

  return {
    presetId: profile.presetId,
    shape: {
      ...profile.shape,
      fill: {
        ...profile.shape.fill,
        color: shapeFillColor,
        gradient: {
          ...profile.shape.fill.gradient,
          color1: shapeGrad1,
          color2: shapeGrad2,
        },
      },
      line: {
        ...profile.shape.line,
        color: shapeLineColor,
      },
      glow: {
        ...profile.shape.glow,
        color: shapeGlowColor,
      },
    },
    heading: resolveTextRole(profile.heading, textColors.headingHex, palette, textColors),
    lyrics: resolveTextRole(profile.lyrics, textColors.lyricHex, palette, textColors),
    cue: resolveTextRole(profile.cue, textColors.cueHex, palette, textColors),
  };
}
