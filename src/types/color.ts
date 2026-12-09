/**
 * Domain types for the standalone Color Harmony Engine (/src/color).
 * All perceptual color math operates in OKLCH; hex strings are normalized as #RRGGBB.
 */

export type HexColor = `#${string}`;

export interface OklchColor {
  /** Perceptual lightness in [0, 1]. */
  l: number;
  /** Chroma (typically 0 to ~0.37). */
  c: number;
  /** Hue angle in degrees [0, 360). Undefined for achromatic colors. */
  h?: number;
  /** Optional opacity in [0, 1]. */
  alpha?: number;
}

export interface RgbColor {
  /** Red channel in [0, 255]. */
  r: number;
  /** Green channel in [0, 255]. */
  g: number;
  /** Blue channel in [0, 255]. */
  b: number;
}

export type SwatchRole = 'dominant' | 'secondary' | 'accent' | 'lightest' | 'darkest';

export interface ColorSwatch {
  role: SwatchRole;
  hex: HexColor;
  oklch: OklchColor;
  label?: string;
}

/**
 * 5-color palette produced by image extraction, harmony generation, or curated themes.
 */
export interface Palette5 {
  dominant: ColorSwatch;
  secondary: ColorSwatch;
  accent: ColorSwatch;
  lightest: ColorSwatch;
  darkest: ColorSwatch;
}

export type HarmonyScheme =
  | 'analogous'
  | 'complementary'
  | 'split-complementary'
  | 'triadic'
  | 'tetradic'
  | 'monochromatic';

export type ColorBlindMode = 'none' | 'deuteranopia' | 'protanopia' | 'tritanopia';

export type TextStyleId = 'clean-white' | 'gold-glow' | 'neon-outline' | 'soft-shadow';

export type ProceduralPatternKind =
  | 'radial-glow'
  | 'light-rays'
  | 'soft-bokeh'
  | 'diagonal-wash'
  | 'mesh-aura'
  | 'subtle-waves';

export interface SmartTextColors {
  /** Lyric body text color (guaranteed >= 7:1 contrast against effective background). */
  lyricHex: HexColor;
  /** Song heading color (uses strongest accent adjusted for >= 4.5:1 contrast). */
  headingHex: HexColor;
  /** Section cue color (softer tint of accent adjusted for legibility). */
  cueHex: HexColor;
  /** Accent-tinted glow color for Gold Glow / Neon styles. */
  glowHex: HexColor;
  /** Outline stroke color for Neon Outline / high-contrast fallback. */
  outlineHex: HexColor;
  /** Shadow tint color (near-black, never pure #000000 glare). */
  shadowHex: HexColor;
}

export type ReadabilityGrade = 'AAA' | 'AA' | 'Needs Boost';

export interface ReadabilityAssessment {
  lyricContrast: number;
  headingContrast: number;
  cueContrast: number;
  /** Effective dark overlay opacity in [0, 0.9] chosen to guarantee >= 7:1 lyric contrast. */
  recommendedOverlayOpacity: number;
  overlayColorHex: HexColor;
  needsBlurZone: boolean;
  needsTextShadow: boolean;
  needsTextOutline: boolean;
  /** Normalized image/background luminance variance [0, 1] in the lyric zone. */
  backgroundBusyness: number;
  grade: ReadabilityGrade;
  warnings: string[];
}

export interface ClashCheckResult {
  clashes: boolean;
  reason?: string;
  deltaHueDeg?: number;
  suggestedFixHex: HexColor;
  harmoniousSnaps: HexColor[];
}

export interface ColorThemePreset {
  id: string;
  name: string;
  category: 'Praise' | 'Worship' | 'Special Song';
  scheme: HarmonyScheme;
  baseHex: HexColor;
  palette: Palette5;
  /** Flagged true when hex values are placeholder curator suggestions editable by the user. */
  isPlaceholderSuggestion: boolean;
  rationale: string;
  backgroundPattern: ProceduralPatternKind;
}

export interface ServiceMasterPalette {
  baseHex: HexColor;
  scheme: HarmonyScheme;
  palette: Palette5;
  /** Lifts contrast and slightly mutes high chroma so projectors do not clip or wash out. */
  projectorMode: boolean;
  colorBlindPreview: ColorBlindMode;
}

export interface SongColorVariation {
  songId: string;
  /** Hue rotation in degrees (typically 15-30 deg step across consecutive songs). */
  hueShiftDeg: number;
  lightnessShift: number;
  palette: Palette5;
  textColors: SmartTextColors;
  pattern: ProceduralPatternKind;
}
