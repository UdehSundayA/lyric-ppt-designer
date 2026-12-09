import type { HexColor } from './color';

export type ShapeKind = 'none' | 'roundRect' | 'rect' | 'pill';
export type ShapeFillMode = 'none' | 'solid' | 'gradient';
export type TextFillMode = 'solid' | 'gradient';
export type LineDashStyle = 'solid' | 'dash' | 'dot' | 'dashDot';
export type TextHorizontalAlign = 'left' | 'center' | 'right';
export type TextVerticalAlign = 'top' | 'middle' | 'bottom';

export interface GradientFillSpec {
  color1: HexColor;
  color2: HexColor;
  angleDeg: number;
  /** 0 (opaque) to 100 (invisible), matching PowerPoint Transparency % slider. */
  transparency1Pct: number;
  transparency2Pct: number;
  /** Automatically harmonizes stops with the active song/service OKLCH palette. */
  autoTintFromPalette: boolean;
}

export interface ShadowEffectSpec {
  enabled: boolean;
  color: HexColor;
  blurPt: number;
  distancePt: number;
  angleDeg: number;
  transparencyPct: number;
}

export interface GlowEffectSpec {
  enabled: boolean;
  color: HexColor;
  sizePt: number;
  transparencyPct: number;
  autoTintFromPalette: boolean;
}

export interface ReflectionEffectSpec {
  enabled: boolean;
  blurPt: number;
  distancePt: number;
  startOpacityPct: number;
  endPositionPct: number;
}

export interface BoxInsetsIn {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

/**
 * Mirrors PowerPoint's Format Shape -> Shape Options pane:
 * Fill & Line, Effects (Shadow, Glow, Soft Edges), and Size & Card Geometry.
 */
export interface ShapeFormatOptions {
  shapeKind: ShapeKind;
  /** When true, automatically activates a soft backdrop card on busy or bright images. */
  autoEnableOnBusyBg: boolean;
  fill: {
    mode: ShapeFillMode;
    color: HexColor;
    autoTintFromPalette: boolean;
    transparencyPct: number;
    gradient: GradientFillSpec;
  };
  line: {
    enabled: boolean;
    color: HexColor;
    autoTintFromPalette: boolean;
    widthPt: number;
    dashStyle: LineDashStyle;
    transparencyPct: number;
  };
  shadow: ShadowEffectSpec;
  glow: GlowEffectSpec;
  /** OOXML Soft Edges radius in points (0 = crisp edge, up to 24 pt). */
  softEdgePt: number;
  /** Rounded rectangle corner radius in inches/ratio (0..0.5). */
  cornerRadius: number;
  /** Live browser preview frosted glass blur in px (0..24). */
  backdropBlurPx: number;
  paddingIn: BoxInsetsIn;
}

/**
 * Mirrors PowerPoint's Format Shape -> Text Options pane:
 * Text Fill & Outline, Text Effects (Shadow, Glow, Reflection), and Text Box Layout.
 */
export interface TextRoleFormatOptions {
  fill: {
    mode: TextFillMode;
    color: HexColor;
    autoTintFromPalette: boolean;
    transparencyPct: number;
    gradient: GradientFillSpec;
  };
  outline: {
    enabled: boolean;
    color: HexColor;
    autoTintFromPalette: boolean;
    widthPt: number;
    transparencyPct: number;
  };
  shadow: ShadowEffectSpec;
  glow: GlowEffectSpec;
  reflection: ReflectionEffectSpec;
  textBox: {
    bold: boolean;
    italic: boolean;
    allCaps: boolean;
    letterSpacingPt: number;
    lineSpacingMultiple: number;
    align: TextHorizontalAlign;
    valign: TextVerticalAlign;
    marginIn: BoxInsetsIn;
  };
}

export interface SlideFormatProfile {
  presetId: string;
  shape: ShapeFormatOptions;
  heading: TextRoleFormatOptions;
  lyrics: TextRoleFormatOptions;
  cue: TextRoleFormatOptions;
}

export interface FormatPreset {
  id: string;
  name: string;
  description: string;
  profile: SlideFormatProfile;
}

export interface TextBoxRect {
  /** When false, uses automatic card-inset centering; when true, uses exact (xIn, yIn, wIn, hIn). */
  useCustom: boolean;
  xIn: number;
  yIn: number;
  wIn: number;
  hIn: number;
}

export interface SlideTextPositioning {
  heading: TextBoxRect;
  lyrics: TextBoxRect;
  cue: TextBoxRect;
}

export type CompositionPresetId =
  | 'center-stage'
  | 'text-left'
  | 'text-right'
  | 'lower-third'
  | 'upper-focus';

export type SnapAnchor9 =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'middle-left'
  | 'center'
  | 'middle-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right';
