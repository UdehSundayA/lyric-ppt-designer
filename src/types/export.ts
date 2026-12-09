import type { BackgroundAsset } from './background';
import type { ServiceSetlist } from './service';

export interface PptxExportOptions {
  /** Override output filename; defaults to YYYY-MM-DD_Youth-Service.pptx. */
  fileName?: string;
  includeServiceTitleSlide: boolean;
  /** Store the service palette inside PPTX theme colors for easy PowerPoint recoloring. */
  embedThemePalette: boolean;
  /** Optional native folder path when running inside Tauri desktop shell. */
  targetFolder?: string;
}

export interface PptxExportResult {
  fileName: string;
  blob: Blob;
  slideCount: number;
  songCount: number;
  warnings: string[];
}

/**
 * Self-contained portable JSON bundle for sharing a complete service over WhatsApp.
 */
export interface SetlistJsonBundle {
  schemaVersion: 1;
  exportedAt: string;
  service: ServiceSetlist;
  backgrounds: BackgroundAsset[];
  fontNames: string[];
}
