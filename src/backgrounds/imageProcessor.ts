import type {
  BackgroundAsset,
  FocusPoint,
  ImageQualityWarning,
} from '@/types';
import { extractPaletteFromPixels } from '@/color';
import { createId } from '@/utils/id';

export interface CropRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

export interface ProcessImageOptions {
  file: File;
  focusPoint?: FocusPoint;
  maxWidthPx?: number;
  projectorMode?: boolean;
}

const TARGET_ASPECT = 16 / 9;

/**
 * Computes a 16:9 crop rectangle inside (srcWidth x srcHeight) centered around
 * focusPoint (normalized 0..1) and clamped cleanly inside source bounds.
 */
export function compute16x9CropRect(
  srcWidth: number,
  srcHeight: number,
  focusPoint: FocusPoint = { x: 0.5, y: 0.5 },
): CropRect {
  const safeW = Math.max(1, srcWidth);
  const safeH = Math.max(1, srcHeight);
  const fx = Math.min(1, Math.max(0, focusPoint.x));
  const fy = Math.min(1, Math.max(0, focusPoint.y));

  const srcAspect = safeW / safeH;

  let sw = safeW;
  let sh = safeH;

  if (srcAspect > TARGET_ASPECT) {
    // Wider than 16:9 -> crop horizontally around focusPoint.x
    sh = safeH;
    sw = Math.min(safeW, Math.round(safeH * TARGET_ASPECT));
  } else if (srcAspect < TARGET_ASPECT) {
    // Taller than 16:9 -> crop vertically around focusPoint.y
    sw = safeW;
    sh = Math.min(safeH, Math.round(safeW / TARGET_ASPECT));
  }

  const maxSx = Math.max(0, safeW - sw);
  const maxSy = Math.max(0, safeH - sh);
  const sx = Math.min(maxSx, Math.max(0, Math.round(fx * safeW - sw / 2)));
  const sy = Math.min(maxSy, Math.max(0, Math.round(fy * safeH - sh / 2)));

  return { sx, sy, sw, sh };
}

function estimateLaplacianSharpness(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): number {
  if (width < 4 || height < 4) return 999;

  const luma = (x: number, y: number): number => {
    const idx = (y * width + x) * 4;
    return 0.2126 * rgba[idx] + 0.7152 * rgba[idx + 1] + 0.0722 * rgba[idx + 2];
  };

  let sumAbsLap = 0;
  let count = 0;
  let minL = 255;
  let maxL = 0;

  for (let y = 1; y < height - 1; y += 2) {
    for (let x = 1; x < width - 1; x += 2) {
      const c = luma(x, y);
      if (c < minL) minL = c;
      if (c > maxL) maxL = c;
      const lap = Math.abs(
        luma(x - 1, y) + luma(x + 1, y) + luma(x, y - 1) + luma(x, y + 1) - 4 * c,
      );
      sumAbsLap += lap;
      count += 1;
    }
  }

  // Flat/solid graphics have near-zero contrast range; don't label intentional solid gradients blurry.
  if (maxL - minL < 12) {
    return 999;
  }

  return count > 0 ? sumAbsLap / count : 999;
}

/**
 * Evaluates uploaded image resolution, aspect-crop loss, and optional Laplacian sharpness.
 */
export function analyzeImageQuality(
  srcWidth: number,
  srcHeight: number,
  rgba?: Uint8ClampedArray,
  sampleW?: number,
  sampleH?: number,
): ImageQualityWarning[] {
  const warnings: ImageQualityWarning[] = [];

  if (srcWidth < 960 || srcHeight < 540) {
    warnings.push({
      code: 'LOW_RESOLUTION',
      message: `Image is ${srcWidth}×${srcHeight}px (below 960×540px) and may look soft on a sanctuary projector.`,
    });
  }

  const crop = compute16x9CropRect(srcWidth, srcHeight);
  const keptAreaRatio = (crop.sw * crop.sh) / Math.max(1, srcWidth * srcHeight);
  if (keptAreaRatio < 0.55) {
    warnings.push({
      code: 'EXTREME_ASPECT',
      message: 'Tall or ultrawide image — over 45% was cropped to fit 16:9 widescreen. Adjust the focus point if needed.',
    });
  }

  if (rgba && sampleW && sampleH) {
    const sharpness = estimateLaplacianSharpness(rgba, sampleW, sampleH);
    if (sharpness < 3.6) {
      warnings.push({
        code: 'POTENTIALLY_BLURRY',
        message: 'Image edges look soft or out of focus; check how it looks in Preview.',
      });
    }
  }

  return warnings;
}

function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return dataUrl.length;
  const base64 = dataUrl.slice(commaIdx + 1);
  return Math.floor((base64.length * 3) / 4);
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
      reject(new Error(`Unable to read image file "${file.name}".`));
    };
    img.src = url;
  });
}

function normalizeMimeType(type: string): BackgroundAsset['mimeType'] {
  if (type === 'image/png') return 'image/png';
  if (type === 'image/webp') return 'image/webp';
  return 'image/jpeg';
}

/**
 * Browser pipeline for JPG/PNG/WebP uploads:
 * 16:9 crop around focusPoint, downscale to max 1920px wide, compress as JPEG,
 * generate gallery thumbnail, extract 5-color OKLCH palette, and collect warnings.
 */
export async function processUploadedBackground(
  options: ProcessImageOptions,
): Promise<BackgroundAsset> {
  const {
    file,
    focusPoint = { x: 0.5, y: 0.5 },
    maxWidthPx = 1920,
    projectorMode = false,
  } = options;

  if (typeof document === 'undefined') {
    throw new Error('processUploadedBackground requires a browser DOM canvas environment.');
  }

  const img = await loadFileAsImage(file);
  const srcWidth = img.naturalWidth || img.width;
  const srcHeight = img.naturalHeight || img.height;
  const crop = compute16x9CropRect(srcWidth, srcHeight, focusPoint);

  const targetWidth = Math.min(maxWidthPx, Math.max(320, crop.sw));
  const targetHeight = Math.round(targetWidth / TARGET_ASPECT);

  const mainCanvas = document.createElement('canvas');
  mainCanvas.width = targetWidth;
  mainCanvas.height = targetHeight;
  const mainCtx = mainCanvas.getContext('2d');
  if (!mainCtx) {
    throw new Error('Canvas 2D context is unavailable.');
  }
  mainCtx.imageSmoothingEnabled = true;
  mainCtx.imageSmoothingQuality = 'high';
  mainCtx.drawImage(
    img,
    crop.sx,
    crop.sy,
    crop.sw,
    crop.sh,
    0,
    0,
    targetWidth,
    targetHeight,
  );

  // Use JPEG 0.84 for fast, compact, universally supported PPTX embedding
  const dataUrl = mainCanvas.toDataURL('image/jpeg', 0.84);

  // Thumbnail + analysis sample (320x180)
  const thumbW = 320;
  const thumbH = 180;
  const thumbCanvas = document.createElement('canvas');
  thumbCanvas.width = thumbW;
  thumbCanvas.height = thumbH;
  const thumbCtx = thumbCanvas.getContext('2d');
  let extractedPalette = undefined;
  let sampleRgba: Uint8ClampedArray | undefined;
  let thumbnailDataUrl = dataUrl;

  if (thumbCtx) {
    thumbCtx.drawImage(mainCanvas, 0, 0, thumbW, thumbH);
    thumbnailDataUrl = thumbCanvas.toDataURL('image/jpeg', 0.72);
    sampleRgba = thumbCtx.getImageData(0, 0, thumbW, thumbH).data;
    extractedPalette = extractPaletteFromPixels(sampleRgba, thumbW, thumbH, { projectorMode });
  }

  const warnings = analyzeImageQuality(srcWidth, srcHeight, sampleRgba, thumbW, thumbH);

  return {
    id: createId(),
    name: file.name,
    mimeType: normalizeMimeType(file.type),
    originalWidth: srcWidth,
    originalHeight: srcHeight,
    processedWidth: targetWidth,
    processedHeight: targetHeight,
    focusPoint,
    dataUrl,
    thumbnailDataUrl,
    fileSizeBytes: estimateDataUrlBytes(dataUrl),
    extractedPalette,
    warnings,
    createdAt: Date.now(),
  };
}
