import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { parseLyricsToSlides } from '@/parser';
import { generateSetlistPptx } from '@/pptx';
import {
  createStarterSongBankEntries,
  estimateSlideCount,
  extractAllTags,
  mergeSongBankEntries,
  normalizeSongKey,
  parseBulkTextImport,
  parseSongBankImportPayload,
  sanitizeTags,
  searchSongBank,
} from '@/songBank';
import { createDefaultService, createEmptySong } from '@/store/defaults';
import type { SongBankEntry } from '@/types';

function makeBankEntry(
  overrides: Partial<SongBankEntry> & Pick<SongBankEntry, 'id' | 'title' | 'rawLyrics'>,
): SongBankEntry {
  return {
    artist: 'Youth Worship',
    category: 'Worship',
    tags: [],
    favorite: false,
    usageCount: 0,
    source: 'user',
    createdAt: 1000,
    updatedAt: 1000,
    ...overrides,
  };
}

describe('Song Bank search, filtering, and ranking', () => {
  const entries: SongBankEntry[] = [
    makeBankEntry({
      id: '1',
      title: 'Amazing Grace',
      artist: 'John Newton',
      category: 'Worship',
      tags: ['hymn', 'grace'],
      favorite: true,
      usageCount: 5,
      lastUsedAt: 3000,
      rawLyrics: '[Verse 1]\nAmazing grace how sweet the sound\nThat saved a wretch like me',
    }),
    makeBankEntry({
      id: '2',
      title: 'Grace Alone',
      artist: 'Modern Choir',
      category: 'Special Song',
      tags: ['special'],
      favorite: false,
      usageCount: 12,
      lastUsedAt: 5000,
      rawLyrics: '[Chorus]\nBy grace alone we stand\nLifting holy hands',
    }),
    makeBankEntry({
      id: '3',
      title: 'Victory Chant',
      artist: 'Praise Team',
      category: 'Praise',
      tags: ['opener', 'fast'],
      favorite: false,
      usageCount: 2,
      lastUsedAt: 2000,
      rawLyrics: '[Chorus]\nHail Jesus You are my King\nYour amazing grace sets me free',
    }),
  ];

  it('ranks title matches above lyric-only matches and populates matchedLine', () => {
    const results = searchSongBank(entries, { query: 'grace' });
    expect(results.map((r) => r.entry.id)).toEqual(['2', '1', '3']);
    //Wait: Grace Alone starts with 'grace' (100 + 50 = 150) vs Amazing Grace includes 'grace' (80 + 38 + 12 = 130)
    expect(results[2].matchedLine).toBe('Your amazing grace sets me free');
  });

  it('supports multi-token queries spanning artist, tag, and lyrics', () => {
    const results = searchSongBank(entries, { query: 'newton wretch' });
    expect(results).toHaveLength(1);
    expect(results[0].entry.id).toBe('1');
    expect(results[0].matchedLine).toBe('That saved a wretch like me');
  });

  it('filters by category, favoritesOnly, and tag', () => {
    expect(searchSongBank(entries, { category: 'Praise' }).map((r) => r.entry.id)).toEqual(['3']);
    expect(searchSongBank(entries, { favoritesOnly: true }).map((r) => r.entry.id)).toEqual(['1']);
    expect(searchSongBank(entries, { tag: '#OPENER' }).map((r) => r.entry.id)).toEqual(['3']);
  });

  it('sorts by most-used, title, and recent', () => {
    expect(searchSongBank(entries, { sortBy: 'most-used' }).map((r) => r.entry.id)).toEqual([
      '2',
      '1',
      '3',
    ]);
    expect(searchSongBank(entries, { sortBy: 'title' }).map((r) => r.entry.id)).toEqual([
      '1',
      '2',
      '3',
    ]);
    expect(searchSongBank(entries, { sortBy: 'recent' }).map((r) => r.entry.id)).toEqual([
      '2',
      '1',
      '3',
    ]);
  });

  it('sanitizes and counts tags cleanly', () => {
    expect(sanitizeTags([' #Youth ', 'youth', 'Opener', ''])).toEqual(['youth', 'opener']);
    const tags = extractAllTags(entries);
    expect(tags.some((t) => t.tag === 'grace' && t.count === 1)).toBe(true);
  });
});

describe('Song Bank deduplication, bulk text import, and JSON import', () => {
  it('normalizes title + artist keys consistently', () => {
    expect(normalizeSongKey('Lord, I Lift Your Name!', 'Youth Worship')).toBe(
      normalizeSongKey('  lord i lift your name ', 'youth   worship'),
    );
  });

  it('parses bulk multi-song text split by === or --- with optional headers', () => {
    const raw = `
Title: Joy Unspeakable
Artist: Choir
Category: Praise
Key: F
Tags: opener, joy

[Chorus]
Oh it is joy unspeakable
And full of glory
===
---
Jesus You love me too much oh
Too much oh excess love oh
    `;

    const parsed = parseBulkTextImport(raw, 'Worship');
    expect(parsed).toHaveLength(2);
    expect(parsed[0]).toMatchObject({
      title: 'Joy Unspeakable',
      artist: 'Choir',
      category: 'Praise',
      keySignature: 'F',
      tags: ['opener', 'joy'],
    });
    expect(parsed[1].title).toBe('Jesus You love me too much oh');
    expect(parsed[1].category).toBe('Worship');
  });

  it('parses SongBankJsonBundle, SetlistJsonBundle, and raw arrays, and rejects invalid input', () => {
    const bundlePayload = {
      schemaVersion: 1,
      exportedAt: '2026-12-09T10:00:00Z',
      songs: [{ title: 'Song A', rawLyrics: 'Line 1\nLine 2', category: 'Praise' }],
    };
    expect(parseSongBankImportPayload(bundlePayload)).toHaveLength(1);

    const setlistPayload = {
      schemaVersion: 1,
      exportedAt: '2026-12-09T10:00:00Z',
      service: {
        songs: [{ title: 'Song B', rawLyrics: 'Line 3\nLine 4', category: 'Worship' }],
      },
    };
    expect(parseSongBankImportPayload(setlistPayload)[0].title).toBe('Song B');

    const arrayPayload = [{ title: 'Song C', rawLyrics: 'Line 5\nLine 6' }];
    expect(parseSongBankImportPayload(arrayPayload)[0].title).toBe('Song C');

    expect(() => parseSongBankImportPayload({})).toThrow();
    expect(() => parseSongBankImportPayload({ songs: [] })).toThrow();
  });

  it('merges entries by ID or normalized key without duplicating identical songs', () => {
    const existing = [
      makeBankEntry({
        id: 'a',
        title: 'Amazing Grace',
        artist: 'John Newton',
        rawLyrics: 'Amazing grace',
        tags: ['hymn'],
        updatedAt: 1000,
      }),
    ];

    const incoming = [
      makeBankEntry({
        id: 'diff-id-same-song',
        title: 'Amazing Grace',
        artist: 'John Newton',
        rawLyrics: 'Amazing grace',
        tags: ['hymn'],
        updatedAt: 1000,
      }),
      makeBankEntry({
        id: 'diff-id-older',
        title: 'Amazing Grace',
        artist: 'John Newton',
        rawLyrics: 'Older lyrics edit',
        tags: ['hymn'],
        updatedAt: 500,
      }),
      makeBankEntry({
        id: 'diff-id-newer',
        title: 'Amazing Grace',
        artist: 'John Newton',
        rawLyrics: 'Amazing grace, how sweet the sound',
        tags: ['altar-call'],
        updatedAt: 2000,
      }),
      makeBankEntry({
        id: 'b',
        title: 'Blessed Assurance',
        artist: 'Fanny Crosby',
        rawLyrics: 'Blessed assurance, Jesus is mine',
        updatedAt: 1500,
      }),
    ];

    const { merged, toPersist, summary } = mergeSongBankEntries(existing, incoming);
    expect(summary).toEqual({ added: 1, updated: 1, skipped: 2 });
    expect(merged).toHaveLength(2);
    expect(toPersist).toHaveLength(2);
    expect(merged[0].tags).toEqual(['hymn', 'altar-call']);
  });
});

describe('Starter Song Bank end-to-end PPTX readiness', () => {
  it('provides 15 curated starter songs (including Nigerian & African worship) that parse and export to valid OOXML .pptx', async () => {
    const starters = createStarterSongBankEntries();
    expect(starters).toHaveLength(15);

    const categories = new Set(starters.map((s) => s.category));
    expect(categories).toEqual(new Set(['Praise', 'Worship', 'Special Song']));

    // Every starter song parses cleanly with at least heading + lyric slide and no empty slides
    for (const entry of starters) {
      const parsed = parseLyricsToSlides({
        songId: entry.id,
        songTitle: entry.title,
        artist: entry.artist,
        rawLyrics: entry.rawLyrics,
        linesPerSlide: 2,
        lyricSizePt: 60,
        headingSizePt: 100,
        minAutoFitSizePt: 40,
        autoFitStepPt: 4,
      });
      expect(parsed.slides.length).toBeGreaterThanOrEqual(2);
      expect(parsed.slides.every((sl) => sl.lines.length > 0)).toBe(true);
      expect(estimateSlideCount(entry.rawLyrics, 2)).toBeGreaterThanOrEqual(2);
    }

    // Export a mixed setlist containing English + Yoruba + Igbo songs to verify UTF-8 diacritics in OOXML
    const selectedEntries = [
      starters[0],
      starters.find((s) => s.id === 'starter-olorun-tobi')!,
      starters.find((s) => s.id === 'starter-imela-igbo')!,
    ];

    const pulledSongs = selectedEntries.map((entry, idx) =>
      createEmptySong({
        songBankId: entry.id,
        title: entry.title,
        artist: entry.artist,
        category: entry.category,
        rawLyrics: entry.rawLyrics,
        colorVariationIndex: idx,
        backgroundMode: 'auto',
      }),
    );

    const service = createDefaultService({
      title: 'Sunday Youth Service',
      date: '2026-12-09',
      label: 'Youth Service',
      songs: pulledSongs,
    });

    const result = await generateSetlistPptx({
      service,
      backgroundsById: {},
      renderWidth: 160,
      renderHeight: 90,
    });

    expect(result.songCount).toBe(3);
    expect(result.slideCount).toBeGreaterThan(6);

    const zip = await JSZip.loadAsync(new Uint8Array(await result.blob.arrayBuffer()));
    expect(zip.file('[Content_Types].xml')).toBeTruthy();
    expect(zip.file('ppt/presentation.xml')).toBeTruthy();
    expect(zip.file('ppt/slides/slide1.xml')).toBeTruthy();

    const slideXmlEntries = Object.keys(zip.files).filter((k) =>
      /^ppt\/slides\/slide\d+\.xml$/.test(k),
    );
    const allSlideXml = (
      await Promise.all(slideXmlEntries.map((name) => zip.file(name)!.async('string')))
    ).join('\n');
    expect(allSlideXml).toContain('Ọlọ́run');
    expect(allSlideXml).toContain('Chineke');
  });
});
