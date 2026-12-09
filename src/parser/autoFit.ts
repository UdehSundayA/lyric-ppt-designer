import type { AutoFitResult } from './types';

export interface AutoFitOptions {
  lines: string[];
  targetSizePt: number;
  minSizePt: number;
  stepPt: number;
  boxWidthIn: number;
  boxHeightIn: number;
  maxComfortableVisualLines?: number;
}

const POINTS_PER_INCH = 72;
const NARROW_CHARS = new Set(['i', 'l', 'I', '1', '.', ',', "'", ':', ';', '!', '|', 'j', 't', 'r', 'f']);
const WIDE_CHARS = new Set(['m', 'w', 'M', 'W', 'G', 'O', 'Q', '@', 'D', 'H', 'N', 'U']);

/**
 * Estimates horizontal text width in points for proportional sans/display fonts
 * like Aloevera so auto-fit behaves deterministically without DOM layout dependency.
 */
export function estimateTextWidthPt(text: string, fontSizePt: number): number {
  let units = 0;
  for (const ch of text) {
    if (ch === ' ' || ch === '\u00A0') {
      units += 0.28;
    } else if (NARROW_CHARS.has(ch)) {
      units += 0.30;
    } else if (WIDE_CHARS.has(ch)) {
      units += 0.74;
    } else if (ch >= 'A' && ch <= 'Z') {
      units += 0.62;
    } else {
      units += 0.54;
    }
  }
  return units * fontSizePt;
}

/**
 * Wraps a single logical line into visual lines inside maxWidthPt without
 * splitting mid-word and pulling the last two words together when possible
 * so no orphan single-word trailing line appears.
 */
export function wrapLineToBox(
  line: string,
  maxWidthPt: number,
  fontSizePt: number,
): string[] {
  const clean = line.replace(/\u00A0/g, ' ').replace(/\s+/g, ' ').trim();
  if (!clean) return [];

  const words = clean.split(' ');
  const visualLines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (!current || estimateTextWidthPt(candidate, fontSizePt) <= maxWidthPt) {
      current = candidate;
    } else {
      visualLines.push(current);
      current = word;
    }
  }
  if (current) {
    visualLines.push(current);
  }

  // Orphan-word protection across wrapped visual lines:
  // If the last visual line is a single word and the preceding visual line has >= 3 words,
  // try pulling one word down from the previous line if it fits comfortably.
  if (visualLines.length >= 2) {
    const lastIdx = visualLines.length - 1;
    const lastWords = visualLines[lastIdx].split(' ');
    const prevWords = visualLines[lastIdx - 1].split(' ');
    if (lastWords.length === 1 && prevWords.length >= 3) {
      const movedWord = prevWords[prevWords.length - 1];
      const newLast = `${movedWord} ${visualLines[lastIdx]}`;
      if (estimateTextWidthPt(newLast, fontSizePt) <= maxWidthPt) {
        visualLines[lastIdx - 1] = prevWords.slice(0, -1).join(' ');
        visualLines[lastIdx] = newLast;
      }
    }
  }

  return visualLines;
}

function measureLinesAtSize(
  lines: string[],
  fontSizePt: number,
  boxWidthPt: number,
  boxHeightPt: number,
  maxComfortableVisualLines: number,
): { fits: boolean; visualLines: string[]; singleWordOverflow: boolean } {
  const visualLines: string[] = [];
  let singleWordOverflow = false;

  for (const line of lines) {
    const tokens = line.replace(/\u00A0/g, ' ').trim().split(/\s+/).filter(Boolean);
    for (const token of tokens) {
      if (estimateTextWidthPt(token, fontSizePt) > boxWidthPt) {
        singleWordOverflow = true;
      }
    }
    const wrapped = wrapLineToBox(line, boxWidthPt, fontSizePt);
    visualLines.push(...wrapped);
  }

  const lineCount = Math.max(visualLines.length, 1);
  const paragraphGap = Math.max(lines.length - 1, 0) * fontSizePt * 0.18;
  const totalHeightPt = lineCount * fontSizePt * 1.28 + paragraphGap;

  const fits =
    !singleWordOverflow &&
    totalHeightPt <= boxHeightPt &&
    visualLines.length <= maxComfortableVisualLines;

  return { fits, visualLines, singleWordOverflow };
}

/**
 * Shrinks font size step-by-step down to minSizePt until text fits the slide box.
 * Flags autoFitWarning whenever shrinking was needed or text still overflows at minSizePt.
 */
export function computeAutoFit(options: AutoFitOptions): AutoFitResult {
  const {
    lines,
    targetSizePt,
    minSizePt,
    stepPt,
    boxWidthIn,
    boxHeightIn,
    maxComfortableVisualLines = 6,
  } = options;

  const nonEmptyLines = lines.map((l) => l.trim()).filter(Boolean);
  const safeMin = Math.min(minSizePt, targetSizePt);
  const safeStep = Math.max(stepPt, 1);
  const boxWidthPt = Math.max(boxWidthIn * POINTS_PER_INCH, 72);
  const boxHeightPt = Math.max(boxHeightIn * POINTS_PER_INCH, 72);

  if (nonEmptyLines.length === 0) {
    return {
      effectiveFontSizePt: targetSizePt,
      autoFitWarning: false,
      overflowAtMin: false,
      estimatedVisualLines: 0,
      wrappedLines: [],
    };
  }

  let currentSize = targetSizePt;
  let lastMeasure = measureLinesAtSize(
    nonEmptyLines,
    currentSize,
    boxWidthPt,
    boxHeightPt,
    maxComfortableVisualLines,
  );

  while (!lastMeasure.fits && currentSize > safeMin) {
    currentSize = Math.max(safeMin, currentSize - safeStep);
    lastMeasure = measureLinesAtSize(
      nonEmptyLines,
      currentSize,
      boxWidthPt,
      boxHeightPt,
      maxComfortableVisualLines,
    );
  }

  const overflowAtMin = !lastMeasure.fits;
  const autoFitWarning = currentSize < targetSizePt || overflowAtMin;

  return {
    effectiveFontSizePt: currentSize,
    autoFitWarning,
    overflowAtMin,
    estimatedVisualLines: lastMeasure.visualLines.length,
    wrappedLines: lastMeasure.visualLines,
  };
}
