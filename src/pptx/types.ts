import type {
  BackgroundAsset,
  PptxExportOptions,
  PptxExportResult,
  ServiceSetlist,
} from '@/types';

export interface PptxGeneratorInput {
  service: ServiceSetlist;
  backgroundsById: Record<string, BackgroundAsset>;
  options?: Partial<PptxExportOptions>;
  /** Optional procedural render dimensions (defaults to 1920x1080). */
  renderWidth?: number;
  renderHeight?: number;
}

export type PptxGenerator = (input: PptxGeneratorInput) => Promise<PptxExportResult>;
