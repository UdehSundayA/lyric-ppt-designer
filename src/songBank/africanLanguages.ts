export type VoiceLanguageGroup = 'Nigerian' | 'African' | 'International';

export interface VoiceLanguageOption {
  id: VoiceLanguage;
  shortLabel: string;
  label: string;
  group: VoiceLanguageGroup;
}

export type VoiceLanguage =
  | 'en-NG'
  | 'yo-NG'
  | 'ig-NG'
  | 'ha-NG'
  | 'en-GH'
  | 'en-KE'
  | 'en-ZA'
  | 'sw-KE'
  | 'sw-TZ'
  | 'zu-ZA'
  | 'af-ZA'
  | 'am-ET'
  | 'fr-FR'
  | 'en-US'
  | 'en-GB';

export const AFRICAN_VOICE_LANGUAGES: VoiceLanguageOption[] = [
  { id: 'en-NG', shortLabel: 'EN-NG', label: 'English (Nigeria)', group: 'Nigerian' },
  { id: 'yo-NG', shortLabel: 'YO-NG', label: 'Yorùbá (Nigeria)', group: 'Nigerian' },
  { id: 'ig-NG', shortLabel: 'IG-NG', label: 'Igbo (Nigeria)', group: 'Nigerian' },
  { id: 'ha-NG', shortLabel: 'HA-NG', label: 'Hausa (Nigeria)', group: 'Nigerian' },
  { id: 'en-GH', shortLabel: 'EN-GH', label: 'English (Ghana)', group: 'African' },
  { id: 'en-KE', shortLabel: 'EN-KE', label: 'English (Kenya)', group: 'African' },
  { id: 'en-ZA', shortLabel: 'EN-ZA', label: 'English (South Africa)', group: 'African' },
  { id: 'sw-KE', shortLabel: 'SW-KE', label: 'Kiswahili (Kenya)', group: 'African' },
  { id: 'sw-TZ', shortLabel: 'SW-TZ', label: 'Kiswahili (Tanzania)', group: 'African' },
  { id: 'zu-ZA', shortLabel: 'ZU-ZA', label: 'isiZulu (South Africa)', group: 'African' },
  { id: 'af-ZA', shortLabel: 'AF-ZA', label: 'Afrikaans (South Africa)', group: 'African' },
  { id: 'am-ET', shortLabel: 'AM-ET', label: 'Amharic (Ethiopia)', group: 'African' },
  { id: 'fr-FR', shortLabel: 'FR-AF', label: 'French (West/Central Africa)', group: 'African' },
  { id: 'en-US', shortLabel: 'EN-US', label: 'English (US)', group: 'International' },
  { id: 'en-GB', shortLabel: 'EN-GB', label: 'English (UK)', group: 'International' },
];

export const AFRICAN_COMMAND_PREFIXES = [
  'pull up',
  'pull',
  'find',
  'search for',
  'search',
  'open',
  'load',
  'play',
  'next song',
  "let's sing",
  'lets sing',
  'sing',
  // Nigerian Pidgin & Nigerian / African worship lead-ins
  'make we sing',
  'abeg pull',
  'abeg sing',
  'oya sing',
  'oya',
  'e je ka korin',
  'ka anyi bua',
  'mu rera',
  'tuimbe',
  'chantons',
];

const AFRICAN_CHAR_MAP: Record<string, string> = {
  ɓ: 'b',
  ɗ: 'd',
  ƙ: 'k',
  ƴ: 'y',
  ɛ: 'e',
  ɔ: 'o',
  ŋ: 'n',
  ɲ: 'ny',
  ɣ: 'g',
  ʋ: 'v',
  ɖ: 'd',
  ƒ: 'f',
  ø: 'o',
  æ: 'ae',
  œ: 'oe',
  ə: 'e',
  ɪ: 'i',
  ʊ: 'u',
};

const AFRICAN_CHAR_REGEX = new RegExp(`[${Object.keys(AFRICAN_CHAR_MAP).join('')}]`, 'g');

/**
 * Normalizes Nigerian and African orthographies into plain lowercase ASCII-friendly text:
 * decomposes Unicode tonal/underdot diacritics (ọ́, ẹ, ṣ, ị, ụ, ṅ, é, è), maps hooked/IPA
 * letters (ɓ, ɗ, ƙ, ƴ, ɛ, ɔ, ŋ, ɲ), removes apostrophes/punctuation, and collapses spaces.
 */
export function foldAfricanText(text: string): string {
  if (!text) return '';
  const nfd = text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const mapped = nfd.replace(AFRICAN_CHAR_REGEX, (ch) => AFRICAN_CHAR_MAP[ch] ?? ch);
  return mapped
    .replace(/['’`]/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Produces a coarse phonetic stem tolerant of English-trained STT spellings
 * of Nigerian and African worship words (e.g. "imella" -> "imela", "ezeh" -> "eze",
 * "kabiyesi" -> "kabiesi", "olohun" -> "olorun" via fuzzy match).
 */
export function africanPhoneticKey(word: string): string {
  let w = foldAfricanText(word).replace(/\s+/g, '');
  if (!w) return '';

  // Common consonant & digraph normalizations
  w = w
    .replace(/gb/g, 'b')
    .replace(/kp/g, 'p')
    .replace(/gh/g, 'g')
    .replace(/kh/g, 'k')
    .replace(/ph/g, 'f')
    .replace(/sh/g, 's')
    .replace(/ch/g, 'c')
    .replace(/zh/g, 'z')
    .replace(/th/g, 't')
    .replace(/dh/g, 'd')
    .replace(/kw/g, 'k')
    .replace(/qu/g, 'k');

  // Vowel & semivowel glides frequently swapped by STT
  w = w
    .replace(/iye/g, 'ie')
    .replace(/iy/g, 'i')
    .replace(/(?:ey|ay|ai)/g, 'e')
    .replace(/(?:ow|ou)/g, 'o')
    .replace(/aw/g, 'a');

  // Collapse double consonants/vowels (abassi -> abasi, imella -> imela)
  w = w.replace(/(.)\1+/g, '$1');

  // Strip silent trailing 'h' or 'y'->'i' at word end
  if (w.length > 2 && w.endsWith('h')) {
    w = w.slice(0, -1);
  }
  if (w.length > 2 && w.endsWith('y')) {
    w = `${w.slice(0, -1)}i`;
  }

  return w;
}

/**
 * Strips spaces before computing a phonetic phrase key so split/merged STT output
 * ("chi neke" vs "Chineke", "o lo run to bi" vs "Olorun Tobi", "siya bonga" vs "Siyabonga")
 * compares cleanly.
 */
export function compactPhoneticPhrase(text: string): string {
  const joined = foldAfricanText(text).replace(/\s+/g, '');
  return joined ? africanPhoneticKey(joined) : '';
}

export interface WorshipConceptGroup {
  concept: string;
  terms: string[];
}

export const AFRICAN_WORSHIP_CONCEPTS: WorshipConceptGroup[] = [
  {
    concept: 'god',
    terms: [
      'god',
      'almighty',
      'olorun',
      'olodumare',
      'olohun',
      'chineke',
      'chukwu',
      'obasi',
      'abasi',
      'ubangiji',
      'allah',
      'mungu',
      'mwene',
      'nyame',
      'onyankopon',
      'nkosi',
      'unkulunkulu',
      'modimo',
      'nkulunkulu',
      'oghene',
      'osani',
      'dieu',
      'egziabher',
    ],
  },
  {
    concept: 'lord',
    terms: [
      'lord',
      'master',
      'oluwa',
      'baba',
      'onyenwe',
      'bwana',
      'nkosi',
      'morena',
      'seigneur',
      'adonai',
    ],
  },
  {
    concept: 'king',
    terms: [
      'king',
      'oba',
      'kabiyesi',
      'kabiesi',
      'eze',
      'igwe',
      'sarki',
      'mfalme',
      'ohene',
      'inkosi',
      'roi',
      'odumodu',
      'alagbada',
    ],
  },
  {
    concept: 'thank',
    terms: [
      'thank',
      'thanks',
      'thanksgiving',
      'grateful',
      'ese',
      'dupe',
      'modupe',
      'adupẹ',
      'adupe',
      'imela',
      'daalu',
      'nagode',
      'asante',
      'shukrani',
      'medaase',
      'siyabonga',
      'enkosi',
      'kea leboha',
      'merci',
      'do',
      'migwo',
      'sosongo',
    ],
  },
  {
    concept: 'praise',
    terms: [
      'praise',
      'worship',
      'adore',
      'iyin',
      'otuto',
      'yabo',
      'sifu',
      'msifu',
      'ayeyi',
      'dumisa',
      'louange',
      'hallelujah',
      'alleluya',
      'haleluya',
    ],
  },
  {
    concept: 'holy',
    terms: [
      'holy',
      'mimo',
      'nso',
      'tsarki',
      'mtakatifu',
      'kronkron',
      'ngcwele',
      'saint',
    ],
  },
  {
    concept: 'love',
    terms: ['love', 'ife', 'ifunanya', 'kauna', 'upendo', 'odo', 'uthando', 'amour'],
  },
  {
    concept: 'glory',
    terms: [
      'glory',
      'ogo',
      'ebube',
      'daukaka',
      'utukufu',
      'anuonyam',
      'inkazimulo',
      'gloire',
    ],
  },
  {
    concept: 'jesus',
    terms: ['jesus', 'jesu', 'yesu', 'yesua', 'yeshua', 'isa'],
  },
  {
    concept: 'spirit',
    terms: ['spirit', 'emi', 'muo', 'ruhu', 'honhom', 'umoya', 'esprit'],
  },
  {
    concept: 'good',
    terms: ['good', 'great', 'dara', 'tobi', 'nma', 'mma', 'ngwa', 'nagari', 'mwema', 'kazi', 'sarki'],
  },
];

const TERM_TO_CONCEPT_TERMS = new Map<string, string[]>();

for (const group of AFRICAN_WORSHIP_CONCEPTS) {
  const foldedTerms = Array.from(
    new Set(group.terms.map((t) => foldAfricanText(t)).filter(Boolean)),
  );
  for (const term of foldedTerms) {
    const existing = TERM_TO_CONCEPT_TERMS.get(term) ?? [];
    const merged = Array.from(new Set([...existing, ...foldedTerms]));
    TERM_TO_CONCEPT_TERMS.set(term, merged);
  }
}

/**
 * Given folded search tokens, returns associated cross-language African worship concept
 * terms (e.g. "thank" -> ["imela", "ese", "nagode", "asante", "siyabonga", "medaase"...]).
 */
export function expandWorshipConceptTokens(tokens: string[]): string[] {
  const expanded = new Set<string>();
  for (const rawTok of tokens) {
    const tok = foldAfricanText(rawTok);
    if (!tok) continue;
    const direct = TERM_TO_CONCEPT_TERMS.get(tok);
    if (direct) {
      for (const term of direct) {
        if (term !== tok) expanded.add(term);
      }
      continue;
    }

    // Fallback phonetic lookup across concept terms
    const phoneticTok = africanPhoneticKey(tok);
    if (phoneticTok.length >= 3) {
      for (const [key, groupTerms] of TERM_TO_CONCEPT_TERMS.entries()) {
        if (africanPhoneticKey(key) === phoneticTok) {
          for (const term of groupTerms) {
            if (term !== tok) expanded.add(term);
          }
          break;
        }
      }
    }
  }
  return Array.from(expanded);
}

const LANGUAGE_LEXICON: Array<{
  language: string;
  diacritics?: RegExp;
  keywords: string[];
}> = [
  {
    language: 'Yoruba',
    diacritics: /[ẹọṣẸỌṢ]/,
    keywords: [
      'olorun',
      'olodumare',
      'oluwa',
      'kabiyesi',
      'kabiesi',
      'oba',
      'tobi',
      'ese',
      'modupe',
      'adupe',
      'ogo',
      'mimo',
      'iyin',
      'awon',
      'alagbada',
      'olowogbogboro',
      'korin',
      'baba',
    ],
  },
  {
    language: 'Igbo',
    diacritics: /[ịụṅỊỤṄ]/,
    keywords: [
      'imela',
      'chineke',
      'chukwu',
      'okaka',
      'ebube',
      'mma',
      'nso',
      'idi',
      'ikpere',
      'eze',
      'igwe',
      'daalu',
      'otuto',
      'onyenwe',
      'muo',
    ],
  },
  {
    language: 'Hausa',
    diacritics: /[ɓɗƙƴƁƊƘƳ]/,
    keywords: [
      'ubangiji',
      'nagode',
      'gode',
      'daukaka',
      'kauna',
      'yabo',
      'tsarki',
      'sarki',
      'yesu',
      'karfi',
      'bisa',
      'duka',
    ],
  },
  {
    language: 'Pidgin',
    keywords: [
      'abeg',
      'dey',
      'wetin',
      'una',
      'na',
      'sef',
      'don',
      'papa',
      'no',
      'wahala',
      'oya',
    ],
  },
  {
    language: 'Swahili',
    keywords: [
      'mungu',
      'bwana',
      'hakuna',
      'kama',
      'wewe',
      'asante',
      'sifu',
      'msifu',
      'utukufu',
      'mwema',
      'mfalme',
      'mtakatifu',
      'roho',
      'tuimbe',
    ],
  },
  {
    language: 'Twi',
    diacritics: /[ɛɔŋƐƆŊ]/,
    keywords: [
      'onyankopon',
      'nyame',
      'medaase',
      'ayeyi',
      'kronkron',
      'ohene',
      'anuonyam',
      'odo',
    ],
  },
  {
    language: 'Zulu',
    keywords: [
      'siyabonga',
      'nkosi',
      'unkulunkulu',
      'nkulunkulu',
      'inkosi',
      'dumisa',
      'ngcwele',
      'uthando',
      'inkazimulo',
      'umoya',
      'nguwe',
      'kuphela',
    ],
  },
  {
    language: 'French',
    keywords: [
      'seigneur',
      'dieu',
      'merci',
      'louange',
      'gloire',
      'saint',
      'amour',
      'chantons',
      'alleluia',
    ],
  },
];

const ENGLISH_ANCHORS = new Set([
  'lord',
  'jesus',
  'god',
  'grace',
  'praise',
  'worship',
  'holy',
  'heaven',
  'earth',
  'cross',
  'love',
  'glory',
  'king',
  'you',
  'your',
  'name',
  'forever',
  'soul',
  'blessed',
  'thank',
  'spirit',
]);

/**
 * Detects Nigerian, African, and English languages present in a song's title and lyrics.
 */
export function detectSongLanguages(title: string, rawLyrics: string): string[] {
  const combinedRaw = `${title}\n${rawLyrics}`;
  const foldedTokens = foldAfricanText(combinedRaw).split(' ').filter(Boolean);
  const tokenSet = new Set(foldedTokens);

  const scores: Array<{ language: string; score: number }> = [];

  for (const spec of LANGUAGE_LEXICON) {
    let score = 0;
    if (spec.diacritics && spec.diacritics.test(combinedRaw)) {
      score += 3;
    }

    let keywordHits = 0;
    for (const kw of spec.keywords) {
      if (tokenSet.has(kw)) {
        keywordHits += 1;
      }
    }

    // Pidgin needs stronger evidence because short tokens ("na", "no") can overlap
    if (spec.language === 'Pidgin') {
      const pidginHits = ['abeg', 'dey', 'wetin', 'una', 'sef', 'wahala', 'oya'].filter(
        (w) => tokenSet.has(w),
      ).length;
      if (pidginHits >= 1) {
        score += pidginHits * 2;
      } else {
        continue;
      }
    } else {
      score += keywordHits * 2;
    }

    if (score >= 3 || (spec.language !== 'Pidgin' && keywordHits >= 2)) {
      scores.push({ language: spec.language, score });
    }
  }

  let englishHits = 0;
  for (const word of ENGLISH_ANCHORS) {
    if (tokenSet.has(word)) englishHits += 1;
  }
  if (englishHits >= 2 || scores.length === 0) {
    scores.push({ language: 'English', score: Math.max(2, englishHits) });
  }

  scores.sort((a, b) => b.score - a.score || a.language.localeCompare(b.language));

  // If an African language clearly dominates and English only had incidental overlap (<=2), omit English
  const nonEnglish = scores.filter((s) => s.language !== 'English');
  const english = scores.find((s) => s.language === 'English');
  if (nonEnglish.length > 0 && english && english.score <= 2) {
    return nonEnglish.map((s) => s.language);
  }

  return scores.slice(0, 2).map((s) => s.language);
}

/**
 * Returns a single concise display label such as "Yoruba", "Igbo", "English", or "English / Yoruba".
 */
export function detectPrimarySongLanguage(title: string, rawLyrics: string): string {
  const langs = detectSongLanguages(title, rawLyrics);
  if (langs.length === 0) return 'English';
  if (langs.length === 1) return langs[0];
  return `${langs[0]} / ${langs[1]}`;
}
