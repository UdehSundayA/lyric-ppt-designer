import type { LinesPerSlide, SectionTag, Slide } from '@/types';

export interface ParseLyricsOptions {
  songId: string;
  songTitle: string;
  artist?: string;
  rawLyrics: string;
  linesPerSlide: LinesPerSlide;
  lyricSizePt: number;
  headingSizePt: number;
  minAutoFitSizePt: number;
  autoFitStepPt: number;
  /** Optional slide geometry overrides (defaults to 16:9 widescreen 13.333x7.5 in). */
  slideWidthIn?: number;
  slideHeightIn?: number;
  safeMarginIn?: number;
  lyricsTopIn?: number;
  includeHeadingSlide?: boolean;
}

export interface SectionTagMatch {
  tag: SectionTag;
  cueLabel: string;
}

export interface AutoFitResult {
  effectiveFontSizePt: number;
  autoFitWarning: boolean;
  overflowAtMin: boolean;
  estimatedVisualLines: number;
  wrappedLines: string[];
}

export interface ParsedSection {
  tag?: SectionTag;
  cueLabel?: string;
  lines: string[];
}

export interface ParseLyricsResult {
  sections: ParsedSection[];
  slides: Slide[];
  warnings: string[];
}
