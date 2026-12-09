import type {
  HexColor,
  ReadabilityAssessment,
  ServiceMasterPalette,
  TextStyleId,
} from './color';
import type { OverlayImageItem, SongBackgroundMode } from './background';
import type { SlideFormatProfile, SlideTextPositioning } from './formatting';

export type SongCategory = 'Praise' | 'Worship' | 'Special Song';

export type SectionTag =
  | 'Intro'
  | 'Verse'
  | 'Chorus'
  | 'Bridge'
  | 'Repeat'
  | 'Tag'
  | 'Outro';

export type LinesPerSlide = 2 | 3;

export interface TypographySettings {
  fontFamily: string;
  customFontId?: string;
  /** Default 60 pt. */
  lyricSizePt: number;
  /** Default 100 pt. */
  headingSizePt: number;
  /** Default 28 pt. */
  cueSizePt: number;
  /** Minimum point size when auto-fitting overflowing lyrics (default 40 pt). */
  minAutoFitSizePt: number;
  /** Step size in pt when auto-shrinking overflowing slides (default 4 pt). */
  autoFitStepPt: number;
}

export interface SlideLayoutSettings {
  aspectRatio: '16:9';
  /** Standard widescreen PowerPoint 16:9 width in inches (13.333 in). */
  slideWidthIn: number;
  /** Standard widescreen PowerPoint 16:9 height in inches (7.5 in). */
  slideHeightIn: number;
  /** Safe margin from all slide edges (default 0.5 in). */
  safeMarginIn: number;
  /** Top offset where the lyric text box starts (default 1.8 in, adjustable). */
  lyricsTopIn: number;
  horizontalAlign: 'center';
  /** Default dark overlay opacity (0.45 = 45%); auto-raised by readability checks if needed. */
  baseOverlayOpacity: number;
  /** Optional custom X/Y/W/H bounds for Heading, Lyrics, and Cue text boxes. */
  textPositioning?: SlideTextPositioning;
}

export type SlideKind = 'song-heading' | 'lyric';

export interface Slide {
  id: string;
  songId: string;
  index: number;
  type: SlideKind;
  /** Recognised section cue label (e.g. "Chorus", "Verse 1"), not included in lyric body. */
  cueLabel?: string;
  sectionTag?: SectionTag;
  lines: string[];
  /** True when edited/split/merged directly in the slide editor rather than regenerated. */
  isManuallyEdited: boolean;
  /** Computed lyric or heading font size after auto-fit shrinking. */
  effectiveFontSizePt: number;
  /** True when auto-fit had to shrink text or text still approaches bounds at minimum pt. */
  autoFitWarning: boolean;
  /** Optional slide-specific background asset override. */
  backgroundOverrideId?: string;
  readability?: ReadabilityAssessment;
}

export interface Song {
  id: string;
  /** Optional reference to the Song Bank entry this song was pulled from or saved to. */
  songBankId?: string;
  title: string;
  artist?: string;
  category: SongCategory;
  rawLyrics: string;
  /** Optional per-song override for 2 or 3 lines per slide. */
  linesPerSlideOverride?: LinesPerSlide;
  slides: Slide[];
  backgroundMode: SongBackgroundMode;
  backgroundAssetId?: string;
  /** Index used by Color Harmony Engine to shift consecutive songs smoothly. */
  colorVariationIndex: number;
  themeOverrideId?: string;
  customAccentHex?: HexColor;
  textStyleOverride?: TextStyleId;
  createdAt: number;
  updatedAt: number;
}

export interface ServiceSetlist {
  id: string;
  schemaVersion: 1;
  title: string;
  /** ISO date string YYYY-MM-DD. */
  date: string;
  /** Optional service label, e.g. "Youth Service". */
  label?: string;
  defaultLinesPerSlide: LinesPerSlide;
  typography: TypographySettings;
  layout: SlideLayoutSettings;
  masterThemeId: string;
  masterPalette: ServiceMasterPalette;
  textStyle: TextStyleId;
  /** Optional PowerPoint-grade Shape Options & Text Options profile. */
  formatProfile?: SlideFormatProfile;
  /** Background asset IDs cycled across songs whose mode is 'pool' or fallback. */
  sharedBackgroundPoolIds: string[];
  /** Foreground pictures/logos placed on top of the background image. */
  overlayImages?: OverlayImageItem[];
  songs: Song[];
  createdAt: number;
  updatedAt: number;
}
