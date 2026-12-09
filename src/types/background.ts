import type { HexColor, Palette5 } from './color';

export interface FocusPoint {
  /** Normalized horizontal focal coordinate in [0, 1] (0.5 = center). */
  x: number;
  /** Normalized vertical focal coordinate in [0, 1] (0.5 = center). */
  y: number;
}

export type ImageQualityWarningCode =
  | 'LOW_RESOLUTION'
  | 'POTENTIALLY_BLURRY'
  | 'EXTREME_ASPECT';

export interface ImageQualityWarning {
  code: ImageQualityWarningCode;
  message: string;
}

/**
 * Processed 16:9 background image persisted in IndexedDB ("My backgrounds" library).
 */
export interface BackgroundAsset {
  id: string;
  name: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  originalWidth: number;
  originalHeight: number;
  processedWidth: number;
  processedHeight: number;
  focusPoint: FocusPoint;
  /** Downscaled (max 1920px wide) 16:9 cropped image as a data URL. */
  dataUrl: string;
  /** Small preview thumbnail data URL for the gallery and slide strip. */
  thumbnailDataUrl: string;
  fileSizeBytes: number;
  extractedPalette?: Palette5;
  warnings: ImageQualityWarning[];
  createdAt: number;
}

export type SongBackgroundMode = 'auto' | 'image' | 'pool';

export type OverlayImageScope =
  | 'all-slides'
  | 'title-and-headings'
  | 'lyrics-only'
  | 'song'
  | 'slide';

export type OverlayImageLayer = 'above-bg-behind-text' | 'above-text';

export type OverlayImageFrame = 'none' | 'rounded' | 'circle';

/**
 * Foreground picture/logo placed on top of the slide background (in inches, 16:9 widescreen).
 */
export interface OverlayImageItem {
  id: string;
  name: string;
  dataUrl: string;
  naturalWidth: number;
  naturalHeight: number;
  scope: OverlayImageScope;
  songId?: string;
  slideId?: string;
  xIn: number;
  yIn: number;
  wIn: number;
  hIn: number;
  lockAspectRatio: boolean;
  rotationDeg: number;
  /** Opacity in [10, 100]. */
  opacityPct: number;
  layer: OverlayImageLayer;
  frame: OverlayImageFrame;
  borderEnabled: boolean;
  borderColor: HexColor;
  borderWidthPt: number;
  shadowEnabled: boolean;
  createdAt: number;
}

/**
 * User-uploaded .ttf/.otf font stored locally in IndexedDB for live browser preview.
 * Note: PowerPoint relies on the font being installed on the presenting Windows/Mac PC.
 */
export interface CustomFontAsset {
  id: string;
  familyName: string;
  fileName: string;
  format: 'ttf' | 'otf';
  dataBase64: string;
  createdAt: number;
}
