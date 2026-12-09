import type { LinesPerSlide, SectionTag, Slide, SlideLayoutSettings, TypographySettings } from '@/types';
import { createId } from '@/utils/id';
import { computeAutoFit } from './autoFit';
import { applyNoOrphanWrap, isSingleWord, parseSectionTagLine } from './sectionTags';
import type { ParseLyricsOptions, ParseLyricsResult, ParsedSection } from './types';

const DEFAULT_WIDTH_IN = 13.333;
const DEFAULT_HEIGHT_IN = 7.5;
const DEFAULT_MARGIN_IN = 0.5;
const DEFAULT_LYRICS_TOP_IN = 1.8;

/**
 * Splits a stanza's lines into 2- or 3-line slide chunks without ever splitting
 * a line mid-way and without leaving a single orphan word slide or awkward 3+1 tail.
 */
export function chunkStanzaLines(lines: string[], linesPerSlide: LinesPerSlide): string[][] {
  if (lines.length === 0) return [];
  if (lines.length <= linesPerSlide) {
    return [lines];
  }

  const chunks: string[][] = [];
  for (let i = 0; i < lines.length; i += linesPerSlide) {
    chunks.push(lines.slice(i, i + linesPerSlide));
  }

  if (chunks.length >= 2) {
    const last = chunks[chunks.length - 1];
    const prev = chunks[chunks.length - 2];

    // If 3-line mode leaves a trailing 1-line slide, balance [3, 1] -> [2, 2].
    if (linesPerSlide === 3 && last.length === 1 && prev.length === 3) {
      const moved = prev.pop()!;
      last.unshift(moved);
    }

    // If 2-line mode leaves a trailing 1-line slide whose sole line is a single orphan word,
    // merge it onto the preceding chunk so no slide displays a lone orphan word.
    if (linesPerSlide === 2 && last.length === 1 && isSingleWord(last[0])) {
      prev.push(last[0]);
      chunks.pop();
    }
  }

  return chunks;
}

export function extractSections(rawLyrics: string): {
  sections: ParsedSection[];
  warnings: string[];
} {
  const normalized = rawLyrics.replace(/\r\n?/g, '\n');
  const rawLines = normalized.split('\n');

  const sections: ParsedSection[] = [];
  const warnings: string[] = [];

  let currentTag: SectionTag | undefined;
  let currentCueLabel: string | undefined;
  let currentStanzaLines: string[] = [];
  let pendingTagHasLines = false;

  const flushStanza = () => {
    if (currentStanzaLines.length === 0) return;
    sections.push({
      tag: currentTag,
      cueLabel: currentCueLabel,
      lines: currentStanzaLines,
    });
    currentStanzaLines = [];
  };

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();

    if (!trimmed) {
      flushStanza();
      continue;
    }

    const tagMatch = parseSectionTagLine(trimmed);
    if (tagMatch) {
      flushStanza();
      if (currentCueLabel && !pendingTagHasLines) {
        warnings.push(`Empty section "${currentCueLabel}" was skipped.`);
      }
      currentTag = tagMatch.tag;
      currentCueLabel = tagMatch.cueLabel;
      pendingTagHasLines = false;
      continue;
    }

    currentStanzaLines.push(applyNoOrphanWrap(trimmed));
    pendingTagHasLines = true;
  }

  flushStanza();

  if (currentCueLabel && !pendingTagHasLines) {
    warnings.push(`Empty section "${currentCueLabel}" was skipped.`);
  }

  return { sections, warnings };
}

export function parseLyricsToSlides(options: ParseLyricsOptions): ParseLyricsResult {
  const {
    songId,
    songTitle,
    artist,
    rawLyrics,
    linesPerSlide,
    lyricSizePt,
    headingSizePt,
    minAutoFitSizePt,
    autoFitStepPt,
    slideWidthIn = DEFAULT_WIDTH_IN,
    slideHeightIn = DEFAULT_HEIGHT_IN,
    safeMarginIn = DEFAULT_MARGIN_IN,
    lyricsTopIn = DEFAULT_LYRICS_TOP_IN,
    includeHeadingSlide = true,
  } = options;

  const boxWidthIn = Math.max(slideWidthIn - safeMarginIn * 2, 2);
  const lyricBoxHeightIn = Math.max(slideHeightIn - lyricsTopIn - safeMarginIn, 2);
  const headingBoxHeightIn = Math.max(slideHeightIn - safeMarginIn * 2, 2);

  const { sections, warnings } = extractSections(rawLyrics);
  const slides: Slide[] = [];

  if (includeHeadingSlide) {
    const titleText = songTitle.trim() || 'Untitled Song';
    const headingLines = artist?.trim() ? [titleText, artist.trim()] : [titleText];
    const headingFit = computeAutoFit({
      lines: [titleText],
      targetSizePt: headingSizePt,
      minSizePt: Math.min(48, headingSizePt),
      stepPt: autoFitStepPt,
      boxWidthIn,
      boxHeightIn: headingBoxHeightIn,
      maxComfortableVisualLines: 3,
    });

    slides.push({
      id: createId(),
      songId,
      index: slides.length,
      type: 'song-heading',
      lines: headingLines,
      isManuallyEdited: false,
      effectiveFontSizePt: headingFit.effectiveFontSizePt,
      autoFitWarning: headingFit.autoFitWarning,
    });
  }

  let autoFitCount = 0;

  for (const section of sections) {
    const chunks = chunkStanzaLines(section.lines, linesPerSlide);
    for (const chunk of chunks) {
      const fit = computeAutoFit({
        lines: chunk,
        targetSizePt: lyricSizePt,
        minSizePt: minAutoFitSizePt,
        stepPt: autoFitStepPt,
        boxWidthIn,
        boxHeightIn: lyricBoxHeightIn,
        maxComfortableVisualLines: 6,
      });

      if (fit.autoFitWarning) {
        autoFitCount += 1;
      }

      slides.push({
        id: createId(),
        songId,
        index: slides.length,
        type: 'lyric',
        cueLabel: section.cueLabel,
        sectionTag: section.tag,
        lines: chunk,
        isManuallyEdited: false,
        effectiveFontSizePt: fit.effectiveFontSizePt,
        autoFitWarning: fit.autoFitWarning,
      });
    }
  }

  if (sections.length === 0) {
    warnings.push('No lyric lines found. Paste song lyrics to generate slides.');
  }

  if (autoFitCount > 0) {
    warnings.push(
      `${autoFitCount} slide${autoFitCount === 1 ? ' was' : 's were'} auto-shrunk to fit safely inside the 16:9 frame.`,
    );
  }

  return { sections, slides, warnings };
}

/**
 * Recomputes auto-fit sizing on existing slides (preserving manual edits, IDs, and order)
 * when global typography or layout settings change.
 */
export function recalculateSlidesAutoFit(
  slides: Slide[],
  typography: TypographySettings,
  layout: SlideLayoutSettings,
): Slide[] {
  const boxWidthIn = Math.max(layout.slideWidthIn - layout.safeMarginIn * 2, 2);
  const lyricBoxHeightIn = Math.max(layout.slideHeightIn - layout.lyricsTopIn - layout.safeMarginIn, 2);
  const headingBoxHeightIn = Math.max(layout.slideHeightIn - layout.safeMarginIn * 2, 2);

  return slides.map((slide) => {
    if (slide.type === 'song-heading') {
      const titleLine = slide.lines[0] ?? 'Untitled Song';
      const fit = computeAutoFit({
        lines: [titleLine],
        targetSizePt: typography.headingSizePt,
        minSizePt: Math.min(48, typography.headingSizePt),
        stepPt: typography.autoFitStepPt,
        boxWidthIn,
        boxHeightIn: headingBoxHeightIn,
        maxComfortableVisualLines: 3,
      });
      return {
        ...slide,
        effectiveFontSizePt: fit.effectiveFontSizePt,
        autoFitWarning: fit.autoFitWarning,
      };
    }

    const fit = computeAutoFit({
      lines: slide.lines,
      targetSizePt: typography.lyricSizePt,
      minSizePt: typography.minAutoFitSizePt,
      stepPt: typography.autoFitStepPt,
      boxWidthIn,
      boxHeightIn: lyricBoxHeightIn,
      maxComfortableVisualLines: 6,
    });
    return {
      ...slide,
      effectiveFontSizePt: fit.effectiveFontSizePt,
      autoFitWarning: fit.autoFitWarning,
    };
  });
}
