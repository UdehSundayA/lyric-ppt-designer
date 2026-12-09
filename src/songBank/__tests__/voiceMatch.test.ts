import { describe, expect, it } from 'vitest';
import { parseLyricsToSlides } from '@/parser';
import {
  cleanSpokenQuery,
  createStarterSongBankEntries,
  findMatchingSlideIndex,
  matchSongsFromSpeechOrTyping,
  shouldAutoPullMatch,
  wordSimilarity,
} from '@/songBank';

describe('cleanSpokenQuery & wordSimilarity', () => {
  it('strips common spoken trigger phrases while keeping song words intact', () => {
    expect(cleanSpokenQuery('Pull up Amazing Grace')).toBe('amazing grace');
    expect(cleanSpokenQuery("Let's sing Adonai!")).toBe('adonai');
    expect(cleanSpokenQuery('Find Excess Love')).toBe('excess love');
    expect(cleanSpokenQuery('next song Blessed Assurance')).toBe('blessed assurance');
    expect(cleanSpokenQuery('pull up')).toBe('');
  });

  it('handles exact, prefix, and speech-to-text typo similarity', () => {
    expect(wordSimilarity('adonai', 'adonai')).toBe(1.0);
    expect(wordSimilarity('exces', 'excess')).toBeGreaterThanOrEqual(0.8);
    expect(wordSimilarity('adonay', 'adonai')).toBeGreaterThanOrEqual(0.72);
    expect(wordSimilarity('adoni', 'adonai')).toBeGreaterThanOrEqual(0.72);
    expect(wordSimilarity('heaven', 'monkey')).toBe(0);
  });
});

describe('matchSongsFromSpeechOrTyping & shouldAutoPullMatch', () => {
  const starters = createStarterSongBankEntries();

  it('matches typed partial title or typo queries reliably', () => {
    const typedTitle = matchSongsFromSpeechOrTyping(starters, 'amazi grc', {
      mode: 'typing',
    });
    expect(typedTitle[0]?.entry.id).toBe('starter-amazing-grace');
    expect(typedTitle[0]?.matchedVia).toBe('title');

    const typoSingle = matchSongsFromSpeechOrTyping(starters, 'adonay', {
      mode: 'typing',
    });
    expect(typoSingle[0]?.entry.id).toBe('starter-adonai');
  });

  it('matches exact sung lyric phrases in voice mode with matchedLine and >= 80% confidence', () => {
    const results = matchSongsFromSpeechOrTyping(
      starters,
      'You came from heaven to earth to show the way',
      { mode: 'voice' },
    );
    expect(results[0]?.entry.id).toBe('starter-lord-i-lift-your-name');
    expect(results[0]?.matchedVia).toBe('lyrics');
    expect(results[0]?.confidence).toBeGreaterThanOrEqual(80);
    expect(results[0]?.matchedLine).toBe('You came from heaven to earth');
    expect(shouldAutoPullMatch(results[0])).toBe(true);
  });

  it('extracts sung lyrics from rolling speech after worship leader chatter', () => {
    const transcript =
      'thank you Jesus everybody lift your hands casting crowns lifting hands bowing hearts';
    const results = matchSongsFromSpeechOrTyping(starters, transcript, {
      mode: 'voice',
    });

    expect(results[0]?.entry.id).toBe('starter-adonai');
    expect(results[0]?.confidence).toBeGreaterThanOrEqual(80);
    expect(shouldAutoPullMatch(results[0])).toBe(true);
  });

  it('matches STT misspellings in sung lyrics', () => {
    const results = matchSongsFromSpeechOrTyping(
      starters,
      'adoni you reign on high',
      { mode: 'voice' },
    );
    expect(results[0]?.entry.id).toBe('starter-adonai');
    expect(results[0]?.confidence).toBeGreaterThanOrEqual(80);
    expect(shouldAutoPullMatch(results[0])).toBe(true);
  });

  it('blocks stray generic words and chatter from triggering auto-pull', () => {
    const singleGeneric = matchSongsFromSpeechOrTyping(starters, 'Lord', {
      mode: 'voice',
    });
    expect(shouldAutoPullMatch(singleGeneric[0])).toBe(false);

    const chatter = matchSongsFromSpeechOrTyping(starters, 'oh yeah thank you', {
      mode: 'voice',
    });
    expect(shouldAutoPullMatch(chatter[0])).toBe(false);
  });

  it('allows exact single-word song title commands like "Adonai" to auto-pull', () => {
    const results = matchSongsFromSpeechOrTyping(starters, 'Adonai', {
      mode: 'voice',
    });
    expect(results[0]?.entry.id).toBe('starter-adonai');
    expect(results[0]?.exactSingleWordTitle).toBe(true);
    expect(shouldAutoPullMatch(results[0])).toBe(true);
  });
});

describe('findMatchingSlideIndex', () => {
  it('jumps straight to the Chorus slide when the chorus lyric is spoken or typed', () => {
    const entry = createStarterSongBankEntries().find(
      (e) => e.id === 'starter-adonai',
    )!;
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

    // Slide 0 = heading, Slide 1-2 = Verse 1, Slide 3+ = Chorus
    const idx = findMatchingSlideIndex(parsed.slides, 'Adonai you reign on high');
    expect(idx).not.toBeNull();
    expect(parsed.slides[idx!].cueLabel).toBe('Chorus');
    expect(parsed.slides[idx!].lines.join(' ')).toContain('Adonai');
  });
});
