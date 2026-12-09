import type { Palette5, ProceduralPatternKind, RgbColor } from '@/types';
import { hexToRgb } from '@/color';
import { encodeRgbaToPngDataUrl } from './pngEncoder';

export interface ProceduralBackgroundOptions {
  width: number;
  height: number;
  palette: Palette5;
  pattern: ProceduralPatternKind;
  projectorMode?: boolean;
}

function rgbaCss(rgb: RgbColor, alpha: number): string {
  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha.toFixed(3)})`;
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function mixRgb(a: RgbColor, b: RgbColor, t: number): RgbColor {
  const k = Math.max(0, Math.min(1, t));
  return {
    r: clampByte(lerp(a.r, b.r, k)),
    g: clampByte(lerp(a.g, b.g, k)),
    b: clampByte(lerp(a.b, b.b, k)),
  };
}

/**
 * Lightweight CSS background string for instant 60fps UI thumbnails and live previews.
 */
export function buildProceduralCssBackground(
  palette: Palette5,
  pattern: ProceduralPatternKind,
): string {
  const dom = hexToRgb(palette.dominant.hex);
  const sec = hexToRgb(palette.secondary.hex);
  const acc = hexToRgb(palette.accent.hex);
  const dark = hexToRgb(palette.darkest.hex);

  switch (pattern) {
    case 'light-rays':
      return [
        `conic-gradient(from 215deg at 18% 8%, ${rgbaCss(acc, 0.36)} 0deg, transparent 22deg, ${rgbaCss(sec, 0.28)} 48deg, transparent 78deg, ${rgbaCss(acc, 0.22)} 105deg, transparent 140deg)`,
        `linear-gradient(155deg, ${palette.dominant.hex} 0%, ${palette.darkest.hex} 100%)`,
      ].join(', ');
    case 'soft-bokeh':
      return [
        `radial-gradient(circle at 20% 24%, ${rgbaCss(acc, 0.34)} 0%, transparent 34%)`,
        `radial-gradient(circle at 80% 72%, ${rgbaCss(sec, 0.48)} 0%, transparent 40%)`,
        `radial-gradient(circle at 65% 22%, ${rgbaCss(acc, 0.2)} 0%, transparent 28%)`,
        `linear-gradient(145deg, ${palette.darkest.hex} 0%, ${palette.dominant.hex} 100%)`,
      ].join(', ');
    case 'diagonal-wash':
      return [
        `linear-gradient(125deg, ${rgbaCss(dark, 0.96)} 0%, ${rgbaCss(dom, 0.9)} 45%, ${rgbaCss(sec, 0.85)} 78%, ${rgbaCss(acc, 0.35)} 100%)`,
      ].join(', ');
    case 'mesh-aura':
      return [
        `radial-gradient(ellipse at 18% 82%, ${rgbaCss(sec, 0.55)} 0%, transparent 56%)`,
        `radial-gradient(ellipse at 82% 20%, ${rgbaCss(acc, 0.34)} 0%, transparent 52%)`,
        `linear-gradient(160deg, ${palette.darkest.hex} 0%, ${palette.dominant.hex} 100%)`,
      ].join(', ');
    case 'subtle-waves':
      return [
        `radial-gradient(ellipse at 50% 110%, ${rgbaCss(sec, 0.55)} 0%, transparent 62%)`,
        `radial-gradient(ellipse at 50% -15%, ${rgbaCss(acc, 0.26)} 0%, transparent 55%)`,
        `linear-gradient(180deg, ${palette.darkest.hex} 0%, ${palette.dominant.hex} 100%)`,
      ].join(', ');
    case 'radial-glow':
    default:
      return [
        `radial-gradient(circle at 50% 38%, ${rgbaCss(sec, 0.56)} 0%, ${rgbaCss(dom, 0.8)} 52%, ${palette.darkest.hex} 100%)`,
        `radial-gradient(circle at 76% 24%, ${rgbaCss(acc, 0.26)} 0%, transparent 44%)`,
      ].join(', ');
  }
}

function drawOnCanvas2d(
  ctx: CanvasRenderingContext2D,
  options: ProceduralBackgroundOptions,
): void {
  const { width: w, height: h, palette, pattern, projectorMode } = options;
  const dom = hexToRgb(palette.dominant.hex);
  const sec = hexToRgb(palette.secondary.hex);
  const acc = hexToRgb(palette.accent.hex);
  const dark = hexToRgb(palette.darkest.hex);
  const boost = projectorMode ? 0.82 : 1;

  // Base gradient
  const baseGrad = ctx.createLinearGradient(0, 0, w, h);
  baseGrad.addColorStop(0, palette.darkest.hex);
  baseGrad.addColorStop(0.55, palette.dominant.hex);
  baseGrad.addColorStop(1, palette.secondary.hex);
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, w, h);

  const addRadialGlow = (
    cx: number,
    cy: number,
    radius: number,
    rgb: RgbColor,
    alpha: number,
  ) => {
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
    g.addColorStop(0, rgbaCss(rgb, alpha * boost));
    g.addColorStop(0.55, rgbaCss(rgb, alpha * 0.35 * boost));
    g.addColorStop(1, rgbaCss(rgb, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  };

  if (pattern === 'light-rays') {
    const originX = w * 0.14;
    const originY = -h * 0.08;
    const rayAngles = [0.22, 0.44, 0.72, 1.02];
    rayAngles.forEach((angle, idx) => {
      const spread = 0.09 + idx * 0.015;
      const len = Math.hypot(w, h) * 1.25;
      ctx.beginPath();
      ctx.moveTo(originX, originY);
      ctx.lineTo(originX + Math.cos(angle - spread) * len, originY + Math.sin(angle - spread) * len);
      ctx.lineTo(originX + Math.cos(angle + spread) * len, originY + Math.sin(angle + spread) * len);
      ctx.closePath();
      const rayGrad = ctx.createLinearGradient(originX, originY, w * 0.85, h * 0.9);
      const tint = idx % 2 === 0 ? acc : sec;
      rayGrad.addColorStop(0, rgbaCss(tint, 0.3 * boost));
      rayGrad.addColorStop(1, rgbaCss(tint, 0));
      ctx.fillStyle = rayGrad;
      ctx.fill();
    });
    addRadialGlow(w * 0.16, h * 0.12, w * 0.45, acc, 0.28);
  } else if (pattern === 'soft-bokeh') {
    const orbs: Array<[number, number, number, RgbColor, number]> = [
      [0.18, 0.25, 0.24, acc, 0.28],
      [0.82, 0.72, 0.28, sec, 0.38],
      [0.64, 0.2, 0.16, acc, 0.22],
      [0.34, 0.78, 0.18, dom, 0.35],
      [0.88, 0.26, 0.14, acc, 0.18],
    ];
    for (const [rx, ry, rr, color, a] of orbs) {
      addRadialGlow(w * rx, h * ry, w * rr, color, a);
    }
  } else if (pattern === 'diagonal-wash') {
    const diag = ctx.createLinearGradient(0, h, w, 0);
    diag.addColorStop(0, rgbaCss(dark, 0.88));
    diag.addColorStop(0.5, rgbaCss(dom, 0.45));
    diag.addColorStop(1, rgbaCss(acc, 0.34 * boost));
    ctx.fillStyle = diag;
    ctx.fillRect(0, 0, w, h);
    addRadialGlow(w * 0.82, h * 0.18, w * 0.48, acc, 0.22);
  } else if (pattern === 'mesh-aura') {
    addRadialGlow(w * 0.2, h * 0.82, w * 0.56, sec, 0.46);
    addRadialGlow(w * 0.82, h * 0.22, w * 0.5, acc, 0.32);
    addRadialGlow(w * 0.5, h * 0.5, w * 0.45, dom, 0.25);
  } else if (pattern === 'subtle-waves') {
    for (let i = 0; i < 4; i += 1) {
      ctx.beginPath();
      const baseY = h * (0.58 + i * 0.11);
      ctx.moveTo(0, h);
      ctx.lineTo(0, baseY);
      ctx.bezierCurveTo(
        w * 0.3,
        baseY - h * 0.14,
        w * 0.68,
        baseY + h * 0.12,
        w,
        baseY - h * 0.05,
      );
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fillStyle = rgbaCss(i % 2 === 0 ? sec : dark, 0.22 + i * 0.06);
      ctx.fill();
    }
    addRadialGlow(w * 0.5, h * 0.15, w * 0.45, acc, 0.24);
  } else {
    // radial-glow
    addRadialGlow(w * 0.5, h * 0.42, w * 0.55, sec, 0.45);
    addRadialGlow(w * 0.78, h * 0.22, w * 0.36, acc, 0.26);
  }

  // Subtle corner vignette for projector focus
  const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.25, w * 0.5, h * 0.5, w * 0.75);
  vig.addColorStop(0, rgbaCss(dark, 0));
  vig.addColorStop(1, rgbaCss(dark, 0.42));
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);
}

/**
 * Software rasterizer used when running outside a DOM Canvas 2D context (e.g. Node/Vitest).
 */
function renderSoftwareRgba(options: ProceduralBackgroundOptions): {
  rgba: Uint8ClampedArray;
  width: number;
  height: number;
} {
  const w = Math.min(Math.max(32, Math.round(options.width)), 320);
  const h = Math.min(Math.max(18, Math.round(options.height)), 180);
  const rgba = new Uint8ClampedArray(w * h * 4);

  const dom = hexToRgb(options.palette.dominant.hex);
  const sec = hexToRgb(options.palette.secondary.hex);
  const acc = hexToRgb(options.palette.accent.hex);
  const dark = hexToRgb(options.palette.darkest.hex);
  const accentScale = options.projectorMode ? 0.78 : 1;

  for (let y = 0; y < h; y += 1) {
    const ny = y / Math.max(1, h - 1);
    for (let x = 0; x < w; x += 1) {
      const nx = x / Math.max(1, w - 1);
      let base = mixRgb(dark, dom, ny * 0.75 + nx * 0.25);

      if (options.pattern === 'light-rays') {
        const angle = Math.atan2(ny + 0.08, nx - 0.12);
        const ray = Math.max(0, Math.sin(angle * 7)) * (1 - ny * 0.4);
        base = mixRgb(base, acc, ray * 0.34 * accentScale);
      } else if (options.pattern === 'soft-bokeh') {
        const d1 = Math.hypot(nx - 0.2, ny - 0.25);
        const d2 = Math.hypot(nx - 0.8, ny - 0.72);
        const orb1 = Math.max(0, 1 - d1 / 0.35);
        const orb2 = Math.max(0, 1 - d2 / 0.42);
        base = mixRgb(base, acc, orb1 * 0.32 * accentScale);
        base = mixRgb(base, sec, orb2 * 0.38);
      } else if (options.pattern === 'diagonal-wash') {
        const diag = Math.max(0, Math.min(1, nx * 0.65 + (1 - ny) * 0.35));
        base = mixRgb(base, mixRgb(sec, acc, 0.35), diag * 0.55 * accentScale);
      } else if (options.pattern === 'mesh-aura') {
        const d1 = Math.max(0, 1 - Math.hypot(nx - 0.2, ny - 0.82) / 0.6);
        const d2 = Math.max(0, 1 - Math.hypot(nx - 0.82, ny - 0.2) / 0.55);
        base = mixRgb(base, sec, d1 * 0.45);
        base = mixRgb(base, acc, d2 * 0.3 * accentScale);
      } else if (options.pattern === 'subtle-waves') {
        const wave = 0.62 + 0.08 * Math.sin(nx * Math.PI * 2.2);
        if (ny > wave) {
          base = mixRgb(base, sec, 0.42);
        }
        const topGlow = Math.max(0, 1 - Math.hypot(nx - 0.5, ny - 0.15) / 0.5);
        base = mixRgb(base, acc, topGlow * 0.24 * accentScale);
      } else {
        // radial-glow
        const centerGlow = Math.max(0, 1 - Math.hypot(nx - 0.5, ny - 0.42) / 0.65);
        const cornerGlow = Math.max(0, 1 - Math.hypot(nx - 0.78, ny - 0.22) / 0.42);
        base = mixRgb(base, sec, centerGlow * 0.45);
        base = mixRgb(base, acc, cornerGlow * 0.25 * accentScale);
      }

      const idx = (y * w + x) * 4;
      rgba[idx] = base.r;
      rgba[idx + 1] = base.g;
      rgba[idx + 2] = base.b;
      rgba[idx + 3] = 255;
    }
  }

  return { rgba, width: w, height: h };
}

/**
 * Generates a data URL for a procedural 16:9 background using Canvas 2D in browsers
 * or a deterministic software PNG fallback in headless Node/Vitest environments.
 */
export function renderProceduralBackgroundDataUrl(
  options: ProceduralBackgroundOptions,
): string {
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(16, Math.round(options.width));
    canvas.height = Math.max(9, Math.round(options.height));
    const ctx = canvas.getContext('2d');
    if (ctx) {
      drawOnCanvas2d(ctx, options);
      return canvas.toDataURL('image/jpeg', 0.86);
    }
  }

  const { rgba, width, height } = renderSoftwareRgba(options);
  return encodeRgbaToPngDataUrl(rgba, width, height);
}
