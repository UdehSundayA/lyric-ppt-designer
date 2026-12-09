import type { SectionTag } from '@/types';
import type { SectionTagMatch } from './types';

export const CANONICAL_SECTION_TAGS: readonly SectionTag[] = [
  'Intro',
  'Verse',
  'Chorus',
  'Bridge',
  'Repeat',
  'Tag',
  'Outro',
] as const;

const TAG_LOOKUP: Record<string, SectionTag> = {
  intro: 'Intro',
  verse: 'Verse',
  chorus: 'Chorus',
  bridge: 'Bridge',
  repeat: 'Repeat',
  tag: 'Tag',
  outro: 'Outro',
};

/**
 * Suffix allowed after a section tag on its own line:
 * - Optional number / letter (e.g. "1", "2a", "II", "IV")
 * - Optional repeat multiplier (e.g. "x2", "2x", "(2x)", "x3")
 * - Optional both (e.g. "1 x2", "2 (x3)")
 */
const SUFFIX_PATTERN =
  /^(?:(\d+(?![xX]\b)[a-z]?|[ivxlcdm]+)(?=\s|$|\())?(?:\s*\(?\s*(?:x\s*(\d+)|(\d+)\s*x)\s*\)?)?$/i;

function normalizeMultiplier(raw: string): string {
  const digits = raw.replace(/[^0-9]/g, '');
  return digits ? `${digits}x` : '';
}

function stripSectionWrappers(line: string): string {
  let cleaned = line.trim();
  // Strip outer markdown emphasis or brackets/parentheses repeatedly
  for (let i = 0; i < 3; i += 1) {
    cleaned = cleaned
      .replace(/^\[(.*)\]$/, '$1')
      .replace(/^\((.*)\)$/, '$1')
      .replace(/^\*\*(.*)\*\*$/, '$1')
      .replace(/^__(.*)__$/, '$1')
      .trim();
  }
  // Strip trailing colon or dash separators like "Chorus:" or "Bridge -"
  cleaned = cleaned.replace(/[:\-—–]+$/, '').trim();
  return cleaned;
}

/**
 * Recognises standalone section cue lines (case-insensitive):
 * Intro, Verse, Chorus, Bridge, Repeat, Tag, Outro.
 * Rejects real lyric lines that happen to start with a tag word
 * (e.g., "Repeat the sounding joy" or "Bridge over troubled water").
 */
export function parseSectionTagLine(rawLine: string): SectionTagMatch | null {
  const trimmed = rawLine.trim();
  if (!trimmed) return null;

  const unwrapped = stripSectionWrappers(trimmed);
  if (!unwrapped) return null;

  const match = unwrapped.match(/^(intro|verse|chorus|bridge|repeat|tag|outro)(?:\s+(.*))?$/i);
  if (!match) return null;

  const canonical = TAG_LOOKUP[match[1].toLowerCase()];
  if (!canonical) return null;

  const rest = (match[2] ?? '').trim();
  if (!rest) {
    return { tag: canonical, cueLabel: canonical };
  }

  const suffixMatch = rest.match(SUFFIX_PATTERN);
  if (!suffixMatch) {
    return null;
  }

  const parts: string[] = [canonical];
  if (suffixMatch[1]) {
    const token = suffixMatch[1];
    // Preserve uppercase Roman numerals, otherwise lowercase trailing sub-letter (e.g. "1a")
    const formatted = /^[ivxlcdm]+$/i.test(token)
      ? token.toUpperCase()
      : token.toLowerCase();
    parts.push(formatted);
  }

  const multRaw = suffixMatch[2] ?? suffixMatch[3] ?? '';
  if (multRaw) {
    const mult = normalizeMultiplier(multRaw);
    if (mult) {
      parts.push(mult);
    }
  }

  return {
    tag: canonical,
    cueLabel: parts.join(' '),
  };
}

/**
 * Joins the final two words with a non-breaking space (\u00A0) on multi-word
 * lines so neither the HTML preview nor PowerPoint strands a single orphan word
 * on a wrapped trailing line.
 */
export function applyNoOrphanWrap(line: string): string {
  const collapsed = line.replace(/\s+/g, ' ').trim();
  if (!collapsed) return '';

  const words = collapsed.split(' ');
  if (words.length < 3) {
    return collapsed;
  }

  const lastTwoLength = words[words.length - 2].length + 1 + words[words.length - 1].length;
  if (lastTwoLength > 24) {
    return collapsed;
  }

  const head = words.slice(0, -2).join(' ');
  const tail = `${words[words.length - 2]}\u00A0${words[words.length - 1]}`;
  return `${head} ${tail}`;
}

export function isSingleWord(line: string): boolean {
  const words = line.trim().split(/\s+/).filter(Boolean);
  return words.length === 1;
}

/**
 * Derives a readable fallback song title from the first non-tag lyric line
 * for fast 2-tap paste-first creation.
 */
export function deriveSongTitleFromLyrics(
  rawLyrics: string,
  fallback = 'Untitled Song',
): string {
  const normalized = rawLyrics.replace(/\r\n?/g, '\n');
  for (const rawLine of normalized.split('\n')) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    if (parseSectionTagLine(trimmed)) continue;

    const clean = trimmed.replace(/\s+/g, ' ').replace(/[,;:\-]+$/, '').trim();
    if (!clean) continue;
    if (clean.length <= 48) return clean;

    const sliced = clean.slice(0, 48);
    const lastSpace = sliced.lastIndexOf(' ');
    return `${(lastSpace > 16 ? sliced.slice(0, lastSpace) : sliced).trim()}…`;
  }
  return fallback;
}
