import type {
  CompositionPresetId,
  OverlayImageItem,
  OverlayImageScope,
  SlideTextPositioning,
  SnapAnchor9,
  TextHorizontalAlign,
} from '@/types';

export const SLIDE_W_IN = 13.333;
export const SLIDE_H_IN = 7.5;
export const DEFAULT_SAFE_MARGIN_IN = 0.5;

export const DEFAULT_TEXT_POSITIONING: SlideTextPositioning = {
  heading: {
    useCustom: false,
    xIn: 0.85,
    yIn: 2.1,
    wIn: 11.633,
    hIn: 2.6,
  },
  lyrics: {
    useCustom: false,
    xIn: 0.85,
    yIn: 1.8,
    wIn: 11.633,
    hIn: 5.2,
  },
  cue: {
    useCustom: false,
    xIn: 0.85,
    yIn: 1.18,
    wIn: 11.633,
    hIn: 0.52,
  },
};

export function cloneTextPositioning(
  src: SlideTextPositioning = DEFAULT_TEXT_POSITIONING,
): SlideTextPositioning {
  return {
    heading: { ...src.heading },
    lyrics: { ...src.lyrics },
    cue: { ...src.cue },
  };
}

export interface CompositionPresetSpec {
  id: CompositionPresetId;
  label: string;
  description: string;
  align: TextHorizontalAlign;
  positioning: SlideTextPositioning;
}

export const COMPOSITION_PRESETS: readonly CompositionPresetSpec[] = [
  {
    id: 'center-stage',
    label: 'Center Stage',
    description: 'Classic centered worship layout inside safe margins.',
    align: 'center',
    positioning: cloneTextPositioning(DEFAULT_TEXT_POSITIONING),
  },
  {
    id: 'text-left',
    label: 'Text Left · Image Right',
    description: 'Places lyrics & headings on the left 60% so a picture shines on the right.',
    align: 'left',
    positioning: {
      heading: { useCustom: true, xIn: 0.65, yIn: 1.85, wIn: 7.4, hIn: 3.1 },
      lyrics: { useCustom: true, xIn: 0.65, yIn: 1.75, wIn: 7.4, hIn: 5.1 },
      cue: { useCustom: true, xIn: 0.65, yIn: 1.12, wIn: 7.4, hIn: 0.52 },
    },
  },
  {
    id: 'text-right',
    label: 'Text Right · Image Left',
    description: 'Places lyrics & headings on the right 60% with room for art on the left.',
    align: 'right',
    positioning: {
      heading: { useCustom: true, xIn: 5.28, yIn: 1.85, wIn: 7.4, hIn: 3.1 },
      lyrics: { useCustom: true, xIn: 5.28, yIn: 1.75, wIn: 7.4, hIn: 5.1 },
      cue: { useCustom: true, xIn: 5.28, yIn: 1.12, wIn: 7.4, hIn: 0.52 },
    },
  },
  {
    id: 'lower-third',
    label: 'Lower Third',
    description: 'Anchors lyrics near the bottom so upper background art stays unobstructed.',
    align: 'center',
    positioning: {
      heading: { useCustom: true, xIn: 0.85, yIn: 3.8, wIn: 11.633, hIn: 2.3 },
      lyrics: { useCustom: true, xIn: 0.85, yIn: 4.15, wIn: 11.633, hIn: 2.85 },
      cue: { useCustom: true, xIn: 0.85, yIn: 3.55, wIn: 11.633, hIn: 0.5 },
    },
  },
  {
    id: 'upper-focus',
    label: 'Upper Focus',
    description: 'Lifts lyrics high near the top for standing rooms or bottom stage graphics.',
    align: 'center',
    positioning: {
      heading: { useCustom: true, xIn: 0.85, yIn: 1.1, wIn: 11.633, hIn: 2.4 },
      lyrics: { useCustom: true, xIn: 0.85, yIn: 1.15, wIn: 11.633, hIn: 4.1 },
      cue: { useCustom: true, xIn: 0.85, yIn: 0.62, wIn: 11.633, hIn: 0.48 },
    },
  },
] as const;

export function getCompositionPresetById(
  id: CompositionPresetId,
): CompositionPresetSpec | undefined {
  return COMPOSITION_PRESETS.find((p) => p.id === id);
}

/**
 * Computes (xIn, yIn) coordinates in inches for any 9-point slide snap anchor,
 * respecting safe margins.
 */
export function computeSnapPosition(
  anchor: SnapAnchor9,
  wIn: number,
  hIn: number,
  slideW = SLIDE_W_IN,
  slideH = SLIDE_H_IN,
  marginIn = DEFAULT_SAFE_MARGIN_IN,
): { xIn: number; yIn: number } {
  const minX = marginIn;
  const maxX = Math.max(marginIn, slideW - marginIn - wIn);
  const centerX = Math.max(0, (slideW - wIn) / 2);

  const minY = marginIn;
  const maxY = Math.max(marginIn, slideH - marginIn - hIn);
  const centerY = Math.max(0, (slideH - hIn) / 2);

  let xIn = centerX;
  if (anchor.endsWith('left')) xIn = minX;
  else if (anchor.endsWith('right')) xIn = maxX;

  let yIn = centerY;
  if (anchor.startsWith('top')) yIn = minY;
  else if (anchor.startsWith('bottom')) yIn = maxY;

  return {
    xIn: Number(xIn.toFixed(2)),
    yIn: Number(yIn.toFixed(2)),
  };
}

export function clampBoxToSlide(
  rect: { xIn: number; yIn: number; wIn: number; hIn: number },
  slideW = SLIDE_W_IN,
  slideH = SLIDE_H_IN,
): { xIn: number; yIn: number; wIn: number; hIn: number } {
  const wIn = Number(Math.min(slideW, Math.max(0.4, rect.wIn)).toFixed(2));
  const hIn = Number(Math.min(slideH, Math.max(0.35, rect.hIn)).toFixed(2));
  const xIn = Number(Math.min(slideW - 0.3, Math.max(-wIn + 0.3, rect.xIn)).toFixed(2));
  const yIn = Number(Math.min(slideH - 0.3, Math.max(-hIn + 0.3, rect.yIn)).toFixed(2));
  return { xIn, yIn, wIn, hIn };
}

function createOverlayId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `pic_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
}

function loadFileAsImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`Unable to read picture file "${file.name}".`));
    };
    img.src = url;
  });
}

/**
 * Processes an uploaded foreground picture or transparent PNG logo for insertion
 * on top of the slide background, preserving alpha transparency and placing it
 * neatly at the top-right safe corner with proportional sizing.
 */
export async function processOverlayImageFile(
  file: File,
  options?: {
    scope?: OverlayImageScope;
    songId?: string;
    slideId?: string;
    maxDimPx?: number;
  },
): Promise<OverlayImageItem> {
  if (typeof document === 'undefined') {
    throw new Error('processOverlayImageFile requires a browser DOM canvas environment.');
  }

  const img = await loadFileAsImage(file);
  const natW = Math.max(1, img.naturalWidth || img.width);
  const natH = Math.max(1, img.naturalHeight || img.height);
  const maxDim = options?.maxDimPx ?? 1200;
  const scale = Math.min(1, maxDim / Math.max(natW, natH));
  const outW = Math.max(16, Math.round(natW * scale));
  const outH = Math.max(16, Math.round(natH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable.');
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, outW, outH);

  // Preserve alpha channel via PNG for PNG/WebP/SVG; JPEG for opaque photos
  const isJpeg = file.type === 'image/jpeg';
  const dataUrl = isJpeg
    ? canvas.toDataURL('image/jpeg', 0.88)
    : canvas.toDataURL('image/png');

  const aspect = natW / natH;
  const wIn = Number(Math.min(4.2, Math.max(1.4, aspect >= 1 ? 2.4 : 2.0)).toFixed(2));
  const hIn = Number(Math.min(5.0, Math.max(0.5, wIn / aspect)).toFixed(2));
  const pos = computeSnapPosition('top-right', wIn, hIn);

  return {
    id: createOverlayId(),
    name: file.name,
    dataUrl,
    naturalWidth: natW,
    naturalHeight: natH,
    scope: options?.scope ?? 'all-slides',
    songId: options?.songId,
    slideId: options?.slideId,
    xIn: pos.xIn,
    yIn: pos.yIn,
    wIn,
    hIn,
    lockAspectRatio: true,
    rotationDeg: 0,
    opacityPct: 100,
    layer: 'above-text',
    frame: 'none',
    borderEnabled: false,
    borderColor: '#FFFFFF',
    borderWidthPt: 2,
    shadowEnabled: true,
    createdAt: Date.now(),
  };
}
