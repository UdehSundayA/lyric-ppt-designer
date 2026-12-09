import { describe, expect, it } from 'vitest';
import {
  africanPhoneticKey,
  cleanSpokenQuery,
  compactPhoneticPhrase,
  createStarterSongBankEntries,
  detectPrimarySongLanguage,
  detectSongLanguages,
  expandWorshipConceptTokens,
  foldAfricanText,
  matchSongsFromSpeechOrTyping,
  searchSongBank,
  shouldAutoPullMatch,
} from '@/songBank';

describe('Nigerian & African orthography normalization and phonetics', () => {
  it('folds Yoruba, Igbo, Hausa, Twi, and French diacritics/hooked letters to plain ASCII', () => {
    expect(foldAfricanText('Ọlọ́run Tóbí')).toBe('olorun tobi');
    expect(foldAfricanText('Ẹ ṣé, Kábíyèsí')).toBe('e se kabiyesi');
    expect(foldAfricanText('Ị dị mma, Mụọ Nsọ')).toBe('i di mma muo nso');
    expect(foldAfricanText('Ɗaukaka da ƙauna ƴ')).toBe('daukaka da kauna y');
    expect(foldAfricanText('Onyankopɔn ɛyɛ')).toBe('onyankopon eye');
    expect(foldAfricanText('Jésus Seigneur')).toBe('jesus seigneur');
  });

  it('normalizes STT phonetic variants and split/merged African words', () => {
    expect(africanPhoneticKey('imella')).toBe(africanPhoneticKey('Imela'));
    expect(africanPhoneticKey('ezeh')).toBe(africanPhoneticKey('Eze'));
    expect(compactPhoneticPhrase('chi neke')).toBe(compactPhoneticPhrase('Chineke'));
    expect(compactPhoneticPhrase('o lo run to bi')).toBe(compactPhoneticPhrase('Ọlọ́run Tóbí'));
    expect(compactPhoneticPhrase('siya bonga jesu')).toBe(compactPhoneticPhrase('Siyabonga Jesu'));
  });

  it('detects Nigerian, African, and English languages automatically', () => {
    expect(
      detectSongLanguages('Ọlọ́run Tóbí', 'Ọlọ́run tóbí, Kábíyèsí Ọba àwọn ọba\nẸ ṣé Olúwa'),
    ).toContain('Yoruba');
    expect(detectPrimarySongLanguage('Imela, Imela', 'Chineke Ị dị mma\nAnyị na-aja gị mma')).toBe(
      'Igbo',
    );
    expect(
      detectPrimarySongLanguage('Na Gode Ubangiji', 'Na gode Ubangiji Yesu\nƊaukaka da yabo'),
    ).toBe('Hausa');
    expect(
      detectPrimarySongLanguage('Hakuna Mungu Kama Wewe', 'Bwana wa mabwana, Mfalme wa wafalme'),
    ).toBe('Swahili');
    expect(
      detectPrimarySongLanguage('Siyabonga Jesu', 'Siyabonga Jesu, Nkosi\nNkulunkulu wethu'),
    ).toBe('Zulu');
  });

  it('strips Pidgin, Yoruba, Igbo, Hausa, Swahili, and French spoken prefixes', () => {
    expect(cleanSpokenQuery('make we sing Hakuna Mungu')).toBe('hakuna mungu');
    expect(cleanSpokenQuery('abeg pull Olorun Tobi')).toBe('olorun tobi');
    expect(cleanSpokenQuery('oya sing Imela')).toBe('imela');
    expect(cleanSpokenQuery('e je ka korin Olorun Tobi')).toBe('olorun tobi');
    expect(cleanSpokenQuery('ka anyi bua Imela')).toBe('imela');
    expect(cleanSpokenQuery('mu rera Na Gode')).toBe('na gode');
    expect(cleanSpokenQuery('tuimbe Hakuna Mungu')).toBe('hakuna mungu');
    expect(cleanSpokenQuery('chantons Imela')).toBe('imela');
  });
});

describe('African speech & typing Song Bank matching', () => {
  const starters = createStarterSongBankEntries();

  it('matches Nigerian and African songs from plain ASCII typing, diacritics, and language filter', () => {
    const yorubaSearch = searchSongBank(starters, { query: 'olorun tobi' });
    expect(yorubaSearch[0]?.entry.id).toBe('starter-olorun-tobi');

    const igboDiacritic = searchSongBank(starters, { query: 'i di mma' });
    expect(igboDiacritic[0]?.entry.id).toBe('starter-imela-igbo');

    const langFiltered = searchSongBank(starters, { language: 'Hausa' });
    expect(langFiltered.map((r) => r.entry.id)).toEqual(['starter-nagode-hausa']);
  });

  it('matches split-word and phonetically misheard African lyrics in voice mode', () => {
    const igboSplit = matchSongsFromSpeechOrTyping(starters, 'chi neke i di mma', {
      mode: 'voice',
    });
    expect(igboSplit[0]?.entry.id).toBe('starter-imela-igbo');
    expect(igboSplit[0]?.confidence).toBeGreaterThanOrEqual(80);
    expect(shouldAutoPullMatch(igboSplit[0])).toBe(true);

    const yorubaSplit = matchSongsFromSpeechOrTyping(starters, 'o lo run to bi kabiesi', {
      mode: 'voice',
    });
    expect(yorubaSplit[0]?.entry.id).toBe('starter-olorun-tobi');
    expect(yorubaSplit[0]?.confidence).toBeGreaterThanOrEqual(80);

    const hausaVoice = matchSongsFromSpeechOrTyping(starters, 'na gode ubangiji yesu', {
      mode: 'voice',
    });
    expect(hausaVoice[0]?.entry.id).toBe('starter-nagode-hausa');
    expect(shouldAutoPullMatch(hausaVoice[0])).toBe(true);

    const swahiliVoice = matchSongsFromSpeechOrTyping(starters, 'hakuna mungu kama wewe', {
      mode: 'voice',
    });
    expect(swahiliVoice[0]?.entry.id).toBe('starter-hakuna-mungu-swahili');
    expect(shouldAutoPullMatch(swahiliVoice[0])).toBe(true);

    const zuluVoice = matchSongsFromSpeechOrTyping(starters, 'siya bonga jesu', {
      mode: 'voice',
    });
    expect(zuluVoice[0]?.entry.id).toBe('starter-siyabonga-zulu');
    expect(shouldAutoPullMatch(zuluVoice[0])).toBe(true);
  });

  it('uses STT recognition alternatives when the primary hypothesis is misheard', () => {
    const matches = matchSongsFromSpeechOrTyping(starters, 'email a', {
      mode: 'voice',
      alternatives: ['imela okaka chineke', 'in my life'],
    });
    expect(matches[0]?.entry.id).toBe('starter-imela-igbo');
    expect(shouldAutoPullMatch(matches[0])).toBe(true);
  });

  it('supports cross-language worship concept discovery while keeping live auto-pull strict', () => {
    const conceptExpansion = expandWorshipConceptTokens(['thank']);
    expect(conceptExpansion).toContain('imela');
    expect(conceptExpansion).toContain('nagode');
    expect(conceptExpansion).toContain('siyabonga');

    const meaningMatches = matchSongsFromSpeechOrTyping(starters, 'ese', {
      mode: 'typing',
    });
    // "ese" matches Yoruba direct line AND cross-language thanksgiving concept songs
    expect(meaningMatches.length).toBeGreaterThan(0);

    const englishQueryForAfrican = matchSongsFromSpeechOrTyping(starters, 'medaase', {
      mode: 'typing',
    });
    expect(englishQueryForAfrican.some((m) => m.matchedVia === 'meaning')).toBe(true);
    expect(shouldAutoPullMatch(englishQueryForAfrican[0])).toBe(false);
  });
});
