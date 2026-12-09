import { clampChroma, converter, formatHex, parse } from 'culori';
import type { ColorSwatch, HexColor, OklchColor, RgbColor, SwatchRole } from '@/types';

const toOklch = converter('oklch');
const toRgb = converter('rgb');

export function normalizeHue(deg: number): number {
  const mod = deg % 360;
  return mod < 0 ? mod + 360 : mod;
}

export function hueDistanceDeg(a: number, b: number): number {
  const diff = Math.abs(normalizeHue(a) - normalizeHue(b));
  return diff > 180 ? 360 - diff : diff;
}

export function normalizeHex(hex: string): HexColor {
  const parsed = parse(hex.trim());
  const formatted = parsed ? formatHex(parsed) : '#000000';
  return (formatted ?? '#000000').toUpperCase() as HexColor;
}

export function hexToRgb(hex: string): RgbColor {
  const rgb = toRgb(hex) ?? { mode: 'rgb', r: 0, g: 0, b: 0 };
  return {
    r: Math.round(Math.min(1, Math.max(0, rgb.r)) * 255),
    g: Math.round(Math.min(1, Math.max(0, rgb.g)) * 255),
    b: Math.round(Math.min(1, Math.max(0, rgb.b)) * 255),
  };
}

export function rgbToHex(rgb: RgbColor): HexColor {
  const clampByte = (v: number) => Math.min(255, Math.max(0, Math.round(v)));
  const r = clampByte(rgb.r).toString(16).padStart(2, '0');
  const g = clampByte(rgb.g).toString(16).padStart(2, '0');
  const b = clampByte(rgb.b).toString(16).padStart(2, '0');
  return `#${r}${g}${b}`.toUpperCase() as HexColor;
}

export function hexToOklch(hex: string): OklchColor {
  const res = toOklch(hex);
  if (!res) {
    return { l: 0, c: 0, h: undefined };
  }
  return {
    l: Number.isFinite(res.l) ? res.l : 0,
    c: Number.isFinite(res.c) ? res.c : 0,
    h: typeof res.h === 'number' && Number.isFinite(res.h) ? normalizeHue(res.h) : undefined,
  };
}

export function rgbToOklch(rgb: RgbColor): OklchColor {
  const res = toOklch({
    mode: 'rgb',
    r: rgb.r / 255,
    g: rgb.g / 255,
    b: rgb.b / 255,
  });
  return {
    l: Number.isFinite(res.l) ? res.l : 0,
    c: Number.isFinite(res.c) ? res.c : 0,
    h: typeof res.h === 'number' && Number.isFinite(res.h) ? normalizeHue(res.h) : undefined,
  };
}

export function oklchToHex(color: OklchColor): HexColor {
  const l = Math.min(1, Math.max(0, color.l));
  const c = Math.max(0, color.c);
  const h = typeof color.h === 'number' && Number.isFinite(color.h) ? normalizeHue(color.h) : 0;

  const clamped = clampChroma({ mode: 'oklch', l, c, h }, 'oklch');
  const hex = formatHex(clamped) ?? '#000000';
  return hex.toUpperCase() as HexColor;
}

export function makeSwatch(
  role: SwatchRole,
  input: HexColor | OklchColor,
  label?: string,
): ColorSwatch {
  if (typeof input === 'string') {
    const hex = normalizeHex(input);
    return {
      role,
      hex,
      oklch: hexToOklch(hex),
      label,
    };
  }
  const hex = oklchToHex(input);
  return {
    role,
    hex,
    oklch: hexToOklch(hex),
    label,
  };
}

/**
 * Alpha-blends a semi-transparent overlay color over a base background color in sRGB.
 */
export function blendHexOverHex(
  bgHex: HexColor,
  overlayHex: HexColor,
  opacity: number,
): HexColor {
  const alpha = Math.min(1, Math.max(0, opacity));
  const bg = hexToRgb(bgHex);
  const ov = hexToRgb(overlayHex);
  return rgbToHex({
    r: bg.r * (1 - alpha) + ov.r * alpha,
    g: bg.g * (1 - alpha) + ov.g * alpha,
    b: bg.b * (1 - alpha) + ov.b * alpha,
  });
}

/**
 * Guards against harsh pure #FFFFFF text on pure #000000 background glare on projectors.
 */
export function isPureWhiteOrBlackGlare(fgHex: HexColor, bgHex: HexColor): boolean {
  const fg = normalizeHex(fgHex);
  const bg = normalizeHex(bgHex);
  return (fg === '#FFFFFF' && bg === '#000000') || (fg === '#000000' && bg === '#FFFFFF');
}
