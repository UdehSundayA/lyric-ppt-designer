import { describe, expect, it } from 'vitest';
import {
  applyNoOrphanWrap,
  chunkStanzaLines,
  computeAutoFit,
  deriveSongTitleFromLyrics,
  parseLyricsToSlides,
  parseSectionTagLine,
  wrapLineToBox,
} from '@/parser';

const BASE_OPTIONS = {
  songId: 'song-1',
  songTitle: 'Way Maker',
  linesPerSlide: 2 as const,
  lyricSizePt: 60,
  headingSizePt: 100,
  minAutoFitSizePt: 40,
  autoFitStepPt: 4,
};

describe('parseSectionTagLine', () => {
  it('recognizes all 7 canonical section tags case-insensitively with wrappers and numbers', () => {
    expect(parseSectionTagLine('intro')).toEqual({ tag: 'Intro', cueLabel: 'Intro' });
    expect(parseSectionTagLine('[VERSE 1]')).toEqual({ tag: 'Verse', cueLabel: 'Verse 1' });
    expect(parseSectionTagLine('  chorus:  ')).toEqual({ tag: 'Chorus', cueLabel: 'Chorus' });
    expect(parseSectionTagLine('(Bridge 2x)')).toEqual({ tag: 'Bridge', cueLabel: 'Bridge 2x' });
    expect(parseSectionTagLine('**REPEAT x3**')).toEqual({ tag: 'Repeat', cueLabel: 'Repeat 3x' });
    expect(parseSectionTagLine('Tag 1a')).toEqual({ tag: 'Tag', cueLabel: 'Tag 1a' });
    expect(parseSectionTagLine('OUTRO —')).toEqual({ tag: 'Outro', cueLabel: 'Outro' });
    expect(parseSectionTagLine('Verse II')).toEqual({ tag: 'Verse', cueLabel: 'Verse II' });
  });

  it('does not misclassify real lyric sentences starting with a section word', () => {
    expect(parseSectionTagLine('Repeat the sounding joy')).toBeNull();
    expect(parseSectionTagLine('Bridge over troubled water')).toBeNull();
    expect(parseSectionTagLine('Verse by verse we sing Your praise')).toBeNull();
    expect(parseSectionTagLine('Tag along with me tonight')).toBeNull();
  });
});

describe('orphan-word protection', () => {
  it('binds the last two words with a non-breaking space on multi-word lines', () => {
    expect(applyNoOrphanWrap('You are here moving in our midst')).toBe(
      'You are here moving in our\u00A0midst',
    );
    expect(applyNoOrphanWrap('Two words')).toBe('Two words');
    expect(applyNoOrphanWrap('Amen')).toBe('Amen');
  });

  it('prevents a single orphan word from wrapping alone when wrapping inside a box', () => {
    const wrapped = wrapLineToBox('We lift our hands and sing Your praise today', 520, 60);
    expect(wrapped.length).toBeGreaterThanOrEqual(2);
    const lastVisualLineWords = wrapped[wrapped.length - 1].split(' ').filter(Boolean);
    expect(lastVisualLineWords.length).toBeGreaterThanOrEqual(2);
  });

  it('merges a trailing single orphan-word line in 2-line chunking instead of leaving a 1-word slide', () => {
    const chunks = chunkStanzaLines(
      ['You are my strength and shield', 'My heart will trust in You', 'Amen'],
      2,
    );
    expect(chunks).toHaveLength(1);
    expect(chunks[0]).toHaveLength(3);
  });

  it('balances 3-line chunking when a stanza has 3n + 1 lines (4 -> 2+2)', () => {
    const chunks = chunkStanzaLines(['Line one', 'Line two', 'Line three', 'Line four'], 3);
    expect(chunks).toEqual([
      ['Line one', 'Line two'],
      ['Line three', 'Line four'],
    ]);
  });
});

describe('parseLyricsToSlides', () => {
  it('splits lyrics on blank lines and assigns section tags as cue labels, not lyric lines', () => {
    const rawLyrics = [
      '[Verse 1]',
      'You are here moving in our midst',
      'I worship You I worship You',
      '',
      'Chorus:',
      'Way maker miracle worker',
      'Promise keeper light in the darkness',
      'My God that is who You are',
    ].join('\n');

    const result = parseLyricsToSlides({
      ...BASE_OPTIONS,
      rawLyrics,
    });

    expect(result.slides[0].type).toBe('song-heading');
    expect(result.slides[0].lines).toEqual(['Way Maker']);

    const lyricSlides = result.slides.filter((s) => s.type === 'lyric');
    expect(lyricSlides).toHaveLength(3);

    expect(lyricSlides[0].cueLabel).toBe('Verse 1');
    expect(lyricSlides[0].sectionTag).toBe('Verse');
    expect(lyricSlides[0].lines).toEqual([
      'You are here moving in our\u00A0midst',
      'I worship You I worship\u00A0You',
    ]);

    expect(lyricSlides[1].cueLabel).toBe('Chorus');
    expect(lyricSlides[1].lines).toHaveLength(2);
    expect(lyricSlides[2].cueLabel).toBe('Chorus');
    expect(lyricSlides[2].lines).toHaveLength(1);

    // Ensure no lyric slide contains a standalone section tag line
    const allLyricText = lyricSlides.flatMap((s) => s.lines).join(' ');
    expect(allLyricText).not.toContain('Verse 1');
    expect(allLyricText).not.toContain('Chorus:');
  });

  it('handles Windows CRLF and old Mac CR line endings identically to LF', () => {
    const lf = 'Line one here\nLine two here\n\nLine three here\nLine four here';
    const crlf = lf.replace(/\n/g, '\r\n');
    const cr = lf.replace(/\n/g, '\r');

    const resLf = parseLyricsToSlides({ ...BASE_OPTIONS, rawLyrics: lf, includeHeadingSlide: false });
    const resCrlf = parseLyricsToSlides({ ...BASE_OPTIONS, rawLyrics: crlf, includeHeadingSlide: false });
    const resCr = parseLyricsToSlides({ ...BASE_OPTIONS, rawLyrics: cr, includeHeadingSlide: false });

    expect(resCrlf.slides.map((s) => s.lines)).toEqual(resLf.slides.map((s) => s.lines));
    expect(resCr.slides.map((s) => s.lines)).toEqual(resLf.slides.map((s) => s.lines));
  });

  it('handles lyrics with NO blank lines by chunking cleanly at 2 or 3 lines without splitting lines mid-way', () => {
    const continuous = [
      'First full line of the song',
      'Second full line of the song',
      'Third full line of the song',
      'Fourth full line of the song',
      'Fifth full line of the song',
      'Sixth full line of the song',
    ].join('\n');

    const twoPerSlide = parseLyricsToSlides({
      ...BASE_OPTIONS,
      rawLyrics: continuous,
      linesPerSlide: 2,
      includeHeadingSlide: false,
    });
    expect(twoPerSlide.slides.map((s) => s.lines.length)).toEqual([2, 2, 2]);

    const threePerSlide = parseLyricsToSlides({
      ...BASE_OPTIONS,
      rawLyrics: continuous,
      linesPerSlide: 3,
      includeHeadingSlide: false,
    });
    expect(threePerSlide.slides.map((s) => s.lines.length)).toEqual([3, 3]);
    expect(threePerSlide.slides[0].lines[0]).toBe('First full line of the\u00A0song');
  });

  it('skips empty sections cleanly and emits warnings without generating blank slides', () => {
    const rawLyrics = [
      '[Intro]',
      '',
      '[Verse 1]',
      'Grace alone has rescued me',
      'Love has called me by my name',
      '',
      '[Outro]',
      '   ',
    ].join('\n');

    const result = parseLyricsToSlides({
      ...BASE_OPTIONS,
      rawLyrics,
      includeHeadingSlide: false,
    });

    expect(result.slides).toHaveLength(1);
    expect(result.slides[0].cueLabel).toBe('Verse 1');
    expect(result.warnings).toContain('Empty section "Intro" was skipped.');
    expect(result.warnings).toContain('Empty section "Outro" was skipped.');
  });

  it('warns when lyrics are empty and still creates the heading slide if enabled', () => {
    const result = parseLyricsToSlides({
      ...BASE_OPTIONS,
      rawLyrics: '   \r\n  ',
      includeHeadingSlide: true,
    });

    expect(result.slides).toHaveLength(1);
    expect(result.slides[0].type).toBe('song-heading');
    expect(result.warnings.some((w) => w.includes('No lyric lines found'))).toBe(true);
  });
});

describe('auto-fit sizing and warnings', () => {
  it('keeps normal 2-line slides at 60 pt with no warning', () => {
    const fit = computeAutoFit({
      lines: ['You are worthy of it all', 'For from You are all things'],
      targetSizePt: 60,
      minSizePt: 40,
      stepPt: 4,
      boxWidthIn: 12.333,
      boxHeightIn: 5.2,
    });
    expect(fit.effectiveFontSizePt).toBe(60);
    expect(fit.autoFitWarning).toBe(false);
    expect(fit.overflowAtMin).toBe(false);
  });

  it('shrinks very long lines step by step and flags autoFitWarning, clamping at min 40 pt', () => {
    const longLyrics = [
      'Every single nation and every single generation will rise up and declare Your majesty across the heavens and the earth forevermore',
      'Let the sound of praise echo through the valleys and over every mountain top until every heart awakens to Your endless grace and mercy',
      'Nothing in creation could ever separate us from the overwhelming power of Your victorious love',
    ].join('\n');

    const result = parseLyricsToSlides({
      ...BASE_OPTIONS,
      linesPerSlide: 3,
      rawLyrics: longLyrics,
      includeHeadingSlide: false,
    });

    const slide = result.slides[0];
    expect(slide.effectiveFontSizePt).toBeLessThan(60);
    expect(slide.effectiveFontSizePt).toBeGreaterThanOrEqual(40);
    expect(slide.autoFitWarning).toBe(true);
    expect(result.warnings.some((w) => w.includes('auto-shrunk'))).toBe(true);
  });

  it('shrinks long song titles on heading slides from 100 pt and sets autoFitWarning', () => {
    const result = parseLyricsToSlides({
      ...BASE_OPTIONS,
      songTitle: 'This Is A Very Long Youth Worship Anthem Title That Must Wrap Cleanly On Screen',
      rawLyrics: 'Hallelujah\nAmen',
      includeHeadingSlide: true,
    });

    expect(result.slides[0].type).toBe('song-heading');
    expect(result.slides[0].effectiveFontSizePt).toBeLessThan(100);
    expect(result.slides[0].autoFitWarning).toBe(true);
  });
});

describe('deriveSongTitleFromLyrics', () => {
  it('extracts the first lyric line while skipping blank lines and section headers', () => {
    const lyrics = '\n[Intro]\n\n[Verse 1]\nHere I am to worship,\nHere I am to bow down';
    expect(deriveSongTitleFromLyrics(lyrics)).toBe('Here I am to worship');
  });
});
