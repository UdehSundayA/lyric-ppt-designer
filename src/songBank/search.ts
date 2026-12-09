import { deriveSongTitleFromLyrics, parseSectionTagLine } from '@/parser';
import type {
  LinesPerSlide,
  ServiceSetlist,
  SongBankEntry,
  SongBankImportSummary,
  SongBankInput,
  SongBankJsonBundle,
  SongBankSearchFilter,
  SongBankSearchResult,
  SongCategory,
} from '@/types';
import { createId } from '@/utils/id';
import { detectPrimarySongLanguage, foldAfricanText } from './africanLanguages';

const VALID_CATEGORIES = new Set<SongCategory>(['Praise', 'Worship', 'Special Song']);

export function normalizeSongKey(title: string, artist?: string): string {
  const t = foldAfricanText(title);
  const a = artist ? foldAfricanText(artist) : '';
  return a ? `${t}::${a}` : t;
}

export function sanitizeTags(tags: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of tags) {
    const cleaned = raw.trim().replace(/^#+/, '').toLowerCase();
    if (!cleaned || seen.has(cleaned)) continue;
    seen.add(cleaned);
    out.push(cleaned);
  }
  return out;
}

export function extractAllTags(
  entries: SongBankEntry[],
): Array<{ tag: string; count: number }> {
  const counts = new Map<string, number>();
  for (const entry of entries) {
    for (const tag of sanitizeTags(entry.tags)) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }
  return Array.from(counts.entries())
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

export function extractAllLanguages(
  entries: SongBankEntry[],
): Array<{ language: string; count: number }> {
  const counts = new Map<string, number>();
  for (const entry of entries) {
    const rawLang =
      entry.language?.trim() || detectPrimarySongLanguage(entry.title, entry.rawLyrics);
    const parts = rawLang
      .split(/[/,;]+/)
      .map((p) => p.trim())
      .filter(Boolean);
    const seenForSong = new Set<string>();
    for (const part of parts) {
      if (seenForSong.has(part)) continue;
      seenForSong.add(part);
      counts.set(part, (counts.get(part) ?? 0) + 1);
    }
  }
  return Array.from(counts.entries())
    .map(([language, count]) => ({ language, count }))
    .sort((a, b) => b.count - a.count || a.language.localeCompare(b.language));
}

function scoreEntryForTokens(
  entry: SongBankEntry,
  tokens: string[],
  foldedQuery: string,
): { matched: boolean; score: number; matchedLine?: string } {
  const titleFolded = foldAfricanText(entry.title);
  const artistFolded = foldAfricanText(entry.artist ?? '');
  const languageFolded = foldAfricanText(
    entry.language ?? detectPrimarySongLanguage(entry.title, entry.rawLyrics),
  );
  const tagsFolded = entry.tags.map((t) => foldAfricanText(t));
  const lyricLines = entry.rawLyrics
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  const lyricsFolded = lyricLines.map((l) => foldAfricanText(l));

  let totalScore = 0;
  let firstMatchedLine: string | undefined;

  if (titleFolded === foldedQuery) {
    totalScore += 140;
  } else if (titleFolded.startsWith(foldedQuery)) {
    totalScore += 100;
  } else if (titleFolded.includes(foldedQuery)) {
    totalScore += 80;
  }

  for (const token of tokens) {
    let tokenMatched = false;

    if (titleFolded.includes(token)) {
      totalScore += titleFolded.startsWith(token) ? 50 : 38;
      tokenMatched = true;
    }

    if (artistFolded.includes(token)) {
      totalScore += 22;
      tokenMatched = true;
    }

    if (languageFolded.includes(token)) {
      totalScore += 18;
      tokenMatched = true;
    }

    if (tagsFolded.some((t) => t.includes(token))) {
      totalScore += 20;
      tokenMatched = true;
    }

    const lineIdx = lyricsFolded.findIndex((line) => line.includes(token));
    if (lineIdx >= 0) {
      totalScore += 12;
      tokenMatched = true;
      if (!firstMatchedLine) {
        firstMatchedLine = lyricLines[lineIdx];
      }
    }

    if (!tokenMatched) {
      return { matched: false, score: 0 };
    }
  }

  return {
    matched: true,
    score: totalScore,
    matchedLine: firstMatchedLine,
  };
}

/**
 * Searches, filters, and sorts Song Bank entries by title, artist, language, tags, and lyric lines.
 * Automatically folds Nigerian & African diacritics so plain-ASCII queries match tonal orthographies.
 */
export function searchSongBank(
  entries: SongBankEntry[],
  filter: SongBankSearchFilter = {},
): SongBankSearchResult[] {
  const {
    query = '',
    category = 'All',
    favoritesOnly = false,
    tag = null,
    language = null,
    sortBy = 'relevance',
  } = filter;

  const foldedQuery = foldAfricanText(query);
  const tokens = foldedQuery ? foldedQuery.split(' ').filter(Boolean) : [];
  const normalizedFilterTag = tag ? tag.trim().replace(/^#+/, '').toLowerCase() : null;
  const normalizedFilterLang = language ? foldAfricanText(language) : null;

  const results: SongBankSearchResult[] = [];

  for (const entry of entries) {
    if (category !== 'All' && entry.category !== category) {
      continue;
    }
    if (favoritesOnly && !entry.favorite) {
      continue;
    }
    if (
      normalizedFilterTag &&
      !entry.tags.some((t) => t.toLowerCase() === normalizedFilterTag)
    ) {
      continue;
    }
    if (normalizedFilterLang) {
      const entryLangFolded = foldAfricanText(
        entry.language ?? detectPrimarySongLanguage(entry.title, entry.rawLyrics),
      );
      if (!entryLangFolded.split(' ').includes(normalizedFilterLang)) {
        continue;
      }
    }

    if (tokens.length === 0) {
      results.push({ entry, score: 0 });
      continue;
    }

    const match = scoreEntryForTokens(entry, tokens, foldedQuery);
    if (match.matched) {
      results.push({
        entry,
        score: match.score,
        matchedLine: match.matchedLine,
      });
    }
  }

  results.sort((a, b) => {
    if (sortBy === 'most-used') {
      return (
        b.entry.usageCount - a.entry.usageCount ||
        Number(b.entry.favorite) - Number(a.entry.favorite) ||
        a.entry.title.localeCompare(b.entry.title)
      );
    }
    if (sortBy === 'title') {
      return a.entry.title.localeCompare(b.entry.title);
    }
    if (sortBy === 'recent') {
      return (
        (b.entry.lastUsedAt ?? b.entry.updatedAt) -
          (a.entry.lastUsedAt ?? a.entry.updatedAt) ||
        a.entry.title.localeCompare(b.entry.title)
      );
    }

    // Relevance: search score -> favorite -> usageCount -> title
    return (
      b.score - a.score ||
      Number(b.entry.favorite) - Number(a.entry.favorite) ||
      b.entry.usageCount - a.entry.usageCount ||
      a.entry.title.localeCompare(b.entry.title)
    );
  });

  return results;
}

function normalizeCategory(raw: unknown, fallback: SongCategory = 'Worship'): SongCategory {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim().toLowerCase();
  if (trimmed === 'praise') return 'Praise';
  if (trimmed === 'worship') return 'Worship';
  if (trimmed === 'special song' || trimmed === 'special') return 'Special Song';
  return fallback;
}

/**
 * Splits multi-song pasted text (delimited by `===` or `---` separator lines)
 * into SongBankInput items, recognizing optional `Title:`, `Artist:`, `Category:`,
 * `Key:`, and `Tags:` header lines.
 */
export function parseBulkTextImport(
  rawText: string,
  defaultCategory: SongCategory = 'Worship',
): SongBankInput[] {
  const normalized = rawText.replace(/\r\n?/g, '\n').trim();
  if (!normalized) return [];

  const blocks = normalized
    .split(/\n\s*(?:={3,}|-{3,})\s*\n/g)
    .map((block) => block.trim())
    .filter(Boolean);

  const items: SongBankInput[] = [];

  for (const block of blocks) {
    const lines = block.split('\n');
    let title: string | undefined;
    let artist: string | undefined;
    let category: SongCategory = defaultCategory;
    let language: string | undefined;
    let keySignature: string | undefined;
    let tags: string[] = [];
    let bodyStartIndex = 0;

    for (let i = 0; i < lines.length; i++) {
      const trimmed = lines[i].trim();
      if (!trimmed) {
        bodyStartIndex = i + 1;
        continue;
      }

      const headerMatch = /^(Title|Artist|Category|Language|Lang|Key|Tags)\s*:\s*(.+)$/i.exec(
        trimmed,
      );
      if (!headerMatch) {
        bodyStartIndex = i;
        break;
      }

      const field = headerMatch[1].toLowerCase();
      const value = headerMatch[2].trim();
      if (field === 'title') title = value;
      else if (field === 'artist') artist = value;
      else if (field === 'category') category = normalizeCategory(value, defaultCategory);
      else if (field === 'language' || field === 'lang') language = value;
      else if (field === 'key') keySignature = value;
      else if (field === 'tags') {
        tags = sanitizeTags(value.split(/[,;]/));
      }
      bodyStartIndex = i + 1;
    }

    const rawLyrics = lines.slice(bodyStartIndex).join('\n').trim();
    if (!rawLyrics) continue;

    const resolvedTitle = title?.trim() || deriveSongTitleFromLyrics(rawLyrics);
    items.push({
      title: resolvedTitle,
      artist: artist || undefined,
      category,
      language: language || detectPrimarySongLanguage(resolvedTitle, rawLyrics),
      rawLyrics,
      keySignature: keySignature || undefined,
      tags,
      source: 'imported',
    });
  }

  return items;
}

function coerceSongEntry(candidate: unknown, now: number): SongBankEntry | null {
  if (!candidate || typeof candidate !== 'object') return null;
  const obj = candidate as Record<string, unknown>;
  const rawLyrics = typeof obj.rawLyrics === 'string' ? obj.rawLyrics.trim() : '';
  const rawTitle = typeof obj.title === 'string' ? obj.title.trim() : '';
  if (!rawLyrics && !rawTitle) return null;

  const title = rawTitle || deriveSongTitleFromLyrics(rawLyrics);
  const category = VALID_CATEGORIES.has(obj.category as SongCategory)
    ? (obj.category as SongCategory)
    : normalizeCategory(obj.category, 'Worship');

  const linesOverride =
    obj.defaultLinesPerSlide === 2 || obj.defaultLinesPerSlide === 3
      ? (obj.defaultLinesPerSlide as LinesPerSlide)
      : obj.linesPerSlideOverride === 2 || obj.linesPerSlideOverride === 3
        ? (obj.linesPerSlideOverride as LinesPerSlide)
        : undefined;

  const finalLyrics = rawLyrics || title;
  return {
    id: typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : createId(),
    title,
    artist: typeof obj.artist === 'string' && obj.artist.trim() ? obj.artist.trim() : undefined,
    category,
    language:
      typeof obj.language === 'string' && obj.language.trim()
        ? obj.language.trim()
        : detectPrimarySongLanguage(title, finalLyrics),
    rawLyrics: finalLyrics,
    tags: Array.isArray(obj.tags)
      ? sanitizeTags(obj.tags.filter((t): t is string => typeof t === 'string'))
      : [],
    keySignature:
      typeof obj.keySignature === 'string' && obj.keySignature.trim()
        ? obj.keySignature.trim()
        : undefined,
    defaultLinesPerSlide: linesOverride,
    defaultBackgroundAssetId:
      typeof obj.defaultBackgroundAssetId === 'string' && obj.defaultBackgroundAssetId.trim()
        ? obj.defaultBackgroundAssetId.trim()
        : undefined,
    favorite: Boolean(obj.favorite),
    usageCount: typeof obj.usageCount === 'number' && obj.usageCount >= 0 ? obj.usageCount : 0,
    lastUsedAt: typeof obj.lastUsedAt === 'number' ? obj.lastUsedAt : undefined,
    source:
      obj.source === 'built-in' || obj.source === 'user' || obj.source === 'imported'
        ? obj.source
        : 'imported',
    createdAt: typeof obj.createdAt === 'number' ? obj.createdAt : now,
    updatedAt: typeof obj.updatedAt === 'number' ? obj.updatedAt : now,
  };
}

/**
 * Parses JSON payloads exported as a Song Bank bundle, Setlist JSON bundle,
 * or raw array of song entries into normalized `SongBankEntry[]`.
 */
export function parseSongBankImportPayload(raw: unknown): SongBankEntry[] {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid JSON file: expected a Song Bank bundle, Setlist bundle, or song list.');
  }

  const now = Date.now();
  let list: unknown[] | null = null;

  if (Array.isArray(raw)) {
    list = raw;
  } else {
    const record = raw as Partial<SongBankJsonBundle> & {
      service?: Partial<ServiceSetlist>;
    };
    if (Array.isArray(record.songs)) {
      list = record.songs;
    } else if (record.service && Array.isArray(record.service.songs)) {
      list = record.service.songs;
    }
  }

  if (!list) {
    throw new Error(
      'Unsupported JSON format: expected a "songs" array or a Lyric PPT setlist bundle.',
    );
  }

  const parsed = list
    .map((item) => coerceSongEntry(item, now))
    .filter((item): item is SongBankEntry => item !== null);

  if (parsed.length === 0) {
    throw new Error('No valid songs were found in the imported JSON file.');
  }

  return parsed;
}

function entriesContentEqual(a: SongBankEntry, b: SongBankEntry): boolean {
  return (
    a.title.trim() === b.title.trim() &&
    (a.artist ?? '').trim() === (b.artist ?? '').trim() &&
    a.category === b.category &&
    (a.language ?? '').trim() === (b.language ?? '').trim() &&
    a.rawLyrics.trim() === b.rawLyrics.trim() &&
    (a.keySignature ?? '').trim() === (b.keySignature ?? '').trim() &&
    a.defaultLinesPerSlide === b.defaultLinesPerSlide &&
    a.tags.join(',') === b.tags.join(',')
  );
}

/**
 * Merges incoming Song Bank entries into an existing collection by ID or normalized
 * `(title, artist)` key without duplicates.
 */
export function mergeSongBankEntries(
  existing: SongBankEntry[],
  incoming: SongBankEntry[],
): {
  merged: SongBankEntry[];
  toPersist: SongBankEntry[];
  summary: SongBankImportSummary;
} {
  const merged = [...existing];
  const toPersistMap = new Map<string, SongBankEntry>();
  const summary: SongBankImportSummary = { added: 0, updated: 0, skipped: 0 };

  const findIndexFor = (item: SongBankEntry): number => {
    const byId = merged.findIndex((e) => e.id === item.id);
    if (byId >= 0) return byId;
    const itemKey = normalizeSongKey(item.title, item.artist);
    return merged.findIndex((e) => normalizeSongKey(e.title, e.artist) === itemKey);
  };

  for (const item of incoming) {
    const matchIdx = findIndexFor(item);
    if (matchIdx < 0) {
      merged.push(item);
      toPersistMap.set(item.id, item);
      summary.added += 1;
      continue;
    }

    const current = merged[matchIdx];
    if (entriesContentEqual(current, item)) {
      summary.skipped += 1;
      continue;
    }

    if (item.updatedAt >= current.updatedAt) {
      const updatedEntry: SongBankEntry = {
        ...current,
        ...item,
        id: current.id,
        favorite: current.favorite || item.favorite,
        usageCount: Math.max(current.usageCount, item.usageCount),
        tags: sanitizeTags([...current.tags, ...item.tags]),
        createdAt: current.createdAt,
        updatedAt: Math.max(current.updatedAt, item.updatedAt),
      };
      merged[matchIdx] = updatedEntry;
      toPersistMap.set(updatedEntry.id, updatedEntry);
      summary.updated += 1;
    } else {
      summary.skipped += 1;
    }
  }

  return { merged, toPersist: Array.from(toPersistMap.values()), summary };
}

/**
 * Estimates slide count (1 heading + lyric chunks) for quick display on Song Bank cards.
 */
export function estimateSlideCount(rawLyrics: string, linesPerSlide: LinesPerSlide = 2): number {
  const normalized = rawLyrics.replace(/\r\n?/g, '\n').trim();
  if (!normalized) return 1;
  const stanzas = normalized.split(/\n\s*\n/);
  let lyricSlides = 0;
  for (const stanza of stanzas) {
    const lines = stanza
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length > 0 && !parseSectionTagLine(l));
    if (lines.length === 0) continue;
    lyricSlides += Math.ceil(lines.length / linesPerSlide);
  }
  return 1 + lyricSlides;
}
