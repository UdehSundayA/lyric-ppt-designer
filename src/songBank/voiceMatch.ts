import { parseSectionTagLine } from '@/parser';
import type { Slide, SongBankEntry } from '@/types';
import {
  AFRICAN_COMMAND_PREFIXES,
  africanPhoneticKey,
  compactPhoneticPhrase,
  detectPrimarySongLanguage,
  expandWorshipConceptTokens,
  foldAfricanText,
} from './africanLanguages';

export type QuickMatchMode = 'typing' | 'voice';
export type QuickMatchSource =
  | 'title'
  | 'lyrics'
  | 'artist'
  | 'tag'
  | 'language'
  | 'meaning';

export interface SongQuickMatch {
  entry: SongBankEntry;
  /** Calibrated confidence score in [0, 100]. */
  confidence: number;
  score: number;
  /** Best matching lyric line (if matched via lyrics). */
  matchedLine?: string;
  matchedVia: QuickMatchSource;
  /** Number of distinct query tokens that matched the winning target. */
  matchedTokenCount: number;
  /** True when the entry has a 1-word title that matched cleanly (e.g. "Adonai"). */
  exactSingleWordTitle: boolean;
}

const LOW_SIGNAL_FILLER = new Set([
  'oh',
  'ah',
  'yeah',
  'uh',
  'um',
  'ok',
  'okay',
  'thank',
  'thanks',
  'everybody',
  'everyone',
  'church',
  'please',
  'hey',
  'hallelujah',
  'alleluya',
  'haleluya',
  'amen',
  'oya',
  'abeg',
]);

function normalizeRawText(text: string): string {
  return foldAfricanText(text);
}

function tokenize(text: string): string[] {
  const norm = normalizeRawText(text);
  return norm ? norm.split(' ').filter(Boolean) : [];
}

/**
 * Cleans spoken speech-to-text transcripts or typed queries by normalizing
 * Nigerian/African orthographies and removing lead-in commands across English,
 * Nigerian Pidgin, Yoruba, Igbo, Hausa, Swahili, and French.
 */
export function cleanSpokenQuery(rawText: string): string {
  let cleaned = normalizeRawText(rawText);
  if (!cleaned) return '';

  let stripped = true;
  while (stripped) {
    stripped = false;
    for (const prefix of AFRICAN_COMMAND_PREFIXES) {
      const normalizedPrefix = normalizeRawText(prefix);
      if (cleaned === normalizedPrefix) {
        return '';
      }
      if (cleaned.startsWith(`${normalizedPrefix} `)) {
        cleaned = cleaned.slice(normalizedPrefix.length).trim();
        stripped = true;
        break;
      }
    }
  }

  return cleaned;
}

function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  let prev = new Array<number>(n + 1);
  let curr = new Array<number>(n + 1);

  for (let j = 0; j <= n; j++) {
    prev[j] = j;
  }

  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    const chA = a.charCodeAt(i - 1);
    for (let j = 1; j <= n; j++) {
      const cost = chA === b.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }

  return prev[n];
}

function fastTokenSimilarity(
  left: string,
  leftPhonetic: string,
  right: string,
  rightPhonetic: string,
): number {
  if (!left || !right) return 0;
  if (left === right) return 1.0;

  const minLen = Math.min(left.length, right.length);
  if (minLen >= 3 && (left.startsWith(right) || right.startsWith(left))) {
    return 0.88;
  }

  const minPLen = Math.min(leftPhonetic.length, rightPhonetic.length);
  if (leftPhonetic && leftPhonetic === rightPhonetic && minPLen >= 3) {
    return 0.92;
  }

  let best = 0;
  if (minLen >= 4) {
    const maxLen = Math.max(left.length, right.length);
    if ((maxLen - minLen) / maxLen <= 0.28) {
      const sim = 1 - levenshteinDistance(left, right) / maxLen;
      if (sim >= 0.72) {
        best = sim;
      }
    }
  }

  if (minPLen >= 4) {
    const pMaxLen = Math.max(leftPhonetic.length, rightPhonetic.length);
    if ((pMaxLen - minPLen) / pMaxLen <= 0.28) {
      const pSim = 1 - levenshteinDistance(leftPhonetic, rightPhonetic) / pMaxLen;
      if (pSim >= 0.72) {
        best = Math.max(best, pSim * 0.94);
      }
    }
  }

  return best;
}

/**
 * Computes fuzzy token similarity in [0, 1] tolerant of partial typing,
 * English-trained STT misspellings, and Nigerian/African phonetic variants
 * (e.g. "adonay"/"adoni" -> "adonai", "imella" -> "imela", "olohun" -> "olorun").
 */
export function wordSimilarity(a: string, b: string): number {
  const left = normalizeRawText(a);
  const right = normalizeRawText(b);
  if (!left || !right) return 0;
  if (left === right) return 1.0;
  return fastTokenSimilarity(
    left,
    africanPhoneticKey(left),
    right,
    africanPhoneticKey(right),
  );
}

interface TokenMatchEvaluation {
  confidence: number;
  score: number;
  matchedTokens: number;
  substantiveMatches: number;
}

function evaluatePrecomputedTokenMatch(
  queryTokens: string[],
  queryPhonetics: string[],
  targetTokens: string[],
  targetPhonetics: string[],
  exactPhraseMatch: boolean,
  substringPhraseMatch: boolean,
  compactPhraseMatch: 'none' | 'exact' | 'substring' = 'none',
): TokenMatchEvaluation {
  if (queryTokens.length === 0 || targetTokens.length === 0) {
    return { confidence: 0, score: 0, matchedTokens: 0, substantiveMatches: 0 };
  }

  if (exactPhraseMatch) {
    const substantive = queryTokens.filter((t) => !LOW_SIGNAL_FILLER.has(t)).length;
    return {
      confidence: 100,
      score: 160 + queryTokens.length * 15,
      matchedTokens: queryTokens.length,
      substantiveMatches: Math.max(substantive, queryTokens.length === 1 ? 1 : 0),
    };
  }

  if (compactPhraseMatch === 'exact') {
    const effectiveTokens = Math.max(targetTokens.length, 2);
    return {
      confidence: 95,
      score: 145 + effectiveTokens * 10,
      matchedTokens: effectiveTokens,
      substantiveMatches: effectiveTokens,
    };
  }

  let matchedSum = 0;
  let matchedCount = 0;
  let substantiveMatches = 0;
  const targetHitIndices = new Set<number>();

  for (let qIdx = 0; qIdx < queryTokens.length; qIdx++) {
    const qTok = queryTokens[qIdx];
    const qPhon = queryPhonetics[qIdx];
    let bestSim = 0;
    let bestIdx = -1;

    for (let i = 0; i < targetTokens.length; i++) {
      const sim = fastTokenSimilarity(qTok, qPhon, targetTokens[i], targetPhonetics[i]);
      if (sim > bestSim) {
        bestSim = sim;
        bestIdx = i;
        if (sim === 1) break;
      }
    }

    if (bestSim > 0 && bestIdx >= 0) {
      matchedCount += 1;
      matchedSum += bestSim;
      targetHitIndices.add(bestIdx);
      if (!LOW_SIGNAL_FILLER.has(qTok) && qTok.length >= 3) {
        substantiveMatches += 1;
      }
    }
  }

  if (matchedCount === 0 && compactPhraseMatch === 'none') {
    return { confidence: 0, score: 0, matchedTokens: 0, substantiveMatches: 0 };
  }

  if (compactPhraseMatch === 'substring') {
    const effectiveMatches = Math.max(matchedCount, targetHitIndices.size, 2);
    const boostedConfidence = Math.min(
      93,
      Math.max(84, Math.round(78 + (matchedSum / queryTokens.length) * 18)),
    );
    return {
      confidence: boostedConfidence,
      score: boostedConfidence + effectiveMatches * 8 + 14,
      matchedTokens: effectiveMatches,
      substantiveMatches: Math.max(substantiveMatches, 2),
    };
  }

  const queryCoverage = matchedSum / queryTokens.length;
  const targetCoverage = targetHitIndices.size / targetTokens.length;

  // Reject single-word coincidental noise on long targets unless phrase/substantive matches exist
  if (matchedCount === 1 && substantiveMatches === 0 && !substringPhraseMatch) {
    return { confidence: 0, score: 0, matchedTokens: 1, substantiveMatches: 0 };
  }

  let confidence = queryCoverage * 74 + targetCoverage * 22;
  if (substringPhraseMatch) {
    confidence = Math.max(confidence + 10, Math.min(97, 68 + queryCoverage * 28));
  }
  if (queryTokens.length >= 3 && queryCoverage >= 0.85 && substantiveMatches >= 2) {
    confidence = Math.max(confidence, 86);
  }

  const clampedConfidence = Math.min(99, Math.round(confidence));
  const score = clampedConfidence + matchedCount * 8 + (substringPhraseMatch ? 18 : 0);

  return {
    confidence: clampedConfidence,
    score,
    matchedTokens: matchedCount,
    substantiveMatches,
  };
}

function getNonTagLyricLines(rawLyrics: string): string[] {
  return rawLyrics
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !parseSectionTagLine(line));
}

function buildPhonetics(tokens: string[]): string[] {
  return tokens.map((tok) => africanPhoneticKey(tok));
}

interface PreparedLyricWindow {
  text: string;
  norm: string;
  tokens: string[];
  phonetics: string[];
  compact: string;
  lines: string[];
  lineTokens: string[][];
  linePhonetics: string[][];
}

interface PreparedSongIndex {
  updatedAt: number;
  rawLyrics: string;
  title: string;
  artist?: string;
  language: string;
  titleNorm: string;
  titleTokens: string[];
  titlePhonetics: string[];
  titleCompact: string;
  lyricWindows: PreparedLyricWindow[];
  allSongTokenSet: Set<string>;
  allSongPhoneticSet: Set<string>;
  artistNorm: string;
  artistTokens: string[];
  artistPhonetics: string[];
  languageNorm: string;
  languageTokens: string[];
  languagePhonetics: string[];
  tags: Array<{ norm: string; tokens: string[]; phonetics: string[] }>;
}

const SONG_INDEX_CACHE = new WeakMap<SongBankEntry, PreparedSongIndex>();

function getPreparedSongIndex(entry: SongBankEntry): PreparedSongIndex {
  const language =
    entry.language?.trim() || detectPrimarySongLanguage(entry.title, entry.rawLyrics);
  const cached = SONG_INDEX_CACHE.get(entry);
  if (
    cached &&
    cached.updatedAt === entry.updatedAt &&
    cached.rawLyrics === entry.rawLyrics &&
    cached.title === entry.title &&
    cached.artist === entry.artist &&
    cached.language === language
  ) {
    return cached;
  }

  const titleNorm = normalizeRawText(entry.title);
  const titleTokens = tokenize(entry.title);
  const titlePhonetics = buildPhonetics(titleTokens);
  const titleCompact = compactPhoneticPhrase(entry.title);

  const lines = getNonTagLyricLines(entry.rawLyrics);
  const perLineTokens = lines.map((l) => tokenize(l));
  const perLinePhonetics = perLineTokens.map((toks) => buildPhonetics(toks));

  const lyricWindows: PreparedLyricWindow[] = [];
  for (let i = 0; i < lines.length; i++) {
    const pushWindow = (startIdx: number, count: number) => {
      const sliceLines = lines.slice(startIdx, startIdx + count);
      const sliceLineTokens = perLineTokens.slice(startIdx, startIdx + count);
      const sliceLinePhonetics = perLinePhonetics.slice(startIdx, startIdx + count);
      const text = sliceLines.join(' ');
      const tokens = sliceLineTokens.flat();
      const phonetics = sliceLinePhonetics.flat();
      lyricWindows.push({
        text,
        norm: tokens.join(' '),
        tokens,
        phonetics,
        compact: compactPhoneticPhrase(text),
        lines: sliceLines,
        lineTokens: sliceLineTokens,
        linePhonetics: sliceLinePhonetics,
      });
    };

    pushWindow(i, 1);
    if (i + 1 < lines.length) pushWindow(i, 2);
    if (i + 2 < lines.length) pushWindow(i, 3);
  }

  const allSongTokenSet = new Set<string>([
    ...titleTokens,
    ...perLineTokens.flat(),
    ...entry.tags.flatMap((t) => tokenize(t)),
  ]);
  const allSongPhoneticSet = new Set<string>(
    Array.from(allSongTokenSet).map((t) => africanPhoneticKey(t)),
  );

  const artistNorm = normalizeRawText(entry.artist ?? '');
  const artistTokens = tokenize(entry.artist ?? '');
  const languageNorm = normalizeRawText(language);
  const languageTokens = tokenize(language);

  const prepared: PreparedSongIndex = {
    updatedAt: entry.updatedAt,
    rawLyrics: entry.rawLyrics,
    title: entry.title,
    artist: entry.artist,
    language,
    titleNorm,
    titleTokens,
    titlePhonetics,
    titleCompact,
    lyricWindows,
    allSongTokenSet,
    allSongPhoneticSet,
    artistNorm,
    artistTokens,
    artistPhonetics: buildPhonetics(artistTokens),
    languageNorm,
    languageTokens,
    languagePhonetics: buildPhonetics(languageTokens),
    tags: entry.tags.map((t) => {
      const toks = tokenize(t);
      return { norm: normalizeRawText(t), tokens: toks, phonetics: buildPhonetics(toks) };
    }),
  };

  SONG_INDEX_CACHE.set(entry, prepared);
  return prepared;
}

function getCompactMatchKind(
  windowCompact: string,
  targetCompact: string,
): 'none' | 'exact' | 'substring' {
  if (windowCompact.length < 5 || targetCompact.length < 5) return 'none';
  if (windowCompact === targetCompact) return 'exact';
  if (windowCompact.length >= 6 && targetCompact.includes(windowCompact)) return 'substring';
  if (targetCompact.length >= 6 && windowCompact.includes(targetCompact)) return 'substring';
  return 'none';
}

interface CandidateWindow {
  text: string;
  tokens: string[];
  phonetics: string[];
  compact: string;
  recencyBonus: number;
}

function scoreEntryAgainstWindow(
  entry: SongBankEntry,
  win: CandidateWindow,
  mode: QuickMatchMode,
): SongQuickMatch | null {
  const prep = getPreparedSongIndex(entry);

  const exactTitle = prep.titleNorm === win.text;
  const substrTitle =
    !exactTitle &&
    win.text.length >= 3 &&
    (prep.titleNorm.includes(win.text) ||
      (prep.titleNorm.length >= 4 && win.text.includes(prep.titleNorm)));

  const titleCompactKind = getCompactMatchKind(win.compact, prep.titleCompact);
  const titleEval = evaluatePrecomputedTokenMatch(
    win.tokens,
    win.phonetics,
    prep.titleTokens,
    prep.titlePhonetics,
    exactTitle,
    substrTitle,
    titleCompactKind,
  );

  const exactSingleWordTitle =
    prep.titleTokens.length === 1 &&
    win.tokens.length === 1 &&
    fastTokenSimilarity(
      win.tokens[0],
      win.phonetics[0],
      prep.titleTokens[0],
      prep.titlePhonetics[0],
    ) >= 0.85;

  let bestCandidate: SongQuickMatch | null = null;

  const considerCandidate = (
    evalRes: TokenMatchEvaluation,
    via: QuickMatchSource,
    matchedLine?: string,
    weightBonus = 0,
    isSingleWordTitle = false,
  ) => {
    if (evalRes.confidence < 35) return;
    if (
      mode === 'voice' &&
      evalRes.matchedTokens === 1 &&
      !isSingleWordTitle &&
      evalRes.substantiveMatches === 0 &&
      (via === 'title' || via === 'lyrics')
    ) {
      return;
    }

    const totalScore = evalRes.score + weightBonus + win.recencyBonus;
    if (
      !bestCandidate ||
      evalRes.confidence > bestCandidate.confidence ||
      (evalRes.confidence === bestCandidate.confidence && totalScore > bestCandidate.score)
    ) {
      bestCandidate = {
        entry,
        confidence: Math.min(100, evalRes.confidence),
        score: totalScore,
        matchedLine,
        matchedVia: via,
        matchedTokenCount: evalRes.matchedTokens,
        exactSingleWordTitle: isSingleWordTitle,
      };
    }
  };

  if (titleEval.confidence > 0) {
    considerCandidate(
      titleEval,
      'title',
      undefined,
      mode === 'typing' ? 24 : 16,
      exactSingleWordTitle,
    );
  }

  for (const lw of prep.lyricWindows) {
    const exactLyric = lw.norm === win.text;
    const substrLyric =
      !exactLyric &&
      win.text.length >= 5 &&
      (lw.norm.includes(win.text) ||
        (lw.norm.length >= 6 && win.text.includes(lw.norm)));
    const compactKind = getCompactMatchKind(win.compact, lw.compact);

    const lyricEval = evaluatePrecomputedTokenMatch(
      win.tokens,
      win.phonetics,
      lw.tokens,
      lw.phonetics,
      exactLyric,
      substrLyric,
      compactKind,
    );
    if (lyricEval.confidence > 0) {
      let bestLineDisplay = lw.lines[0];
      if (lw.lines.length > 1) {
        let topLineHit = -1;
        for (let i = 0; i < lw.lines.length; i++) {
          const subEval = evaluatePrecomputedTokenMatch(
            win.tokens,
            win.phonetics,
            lw.lineTokens[i],
            lw.linePhonetics[i],
            false,
            false,
          );
          if (subEval.confidence > topLineHit) {
            topLineHit = subEval.confidence;
            bestLineDisplay = lw.lines[i];
          }
        }
      }
      considerCandidate(lyricEval, 'lyrics', bestLineDisplay, 10, false);
    }
  }

  if (prep.artistNorm) {
    const artistEval = evaluatePrecomputedTokenMatch(
      win.tokens,
      win.phonetics,
      prep.artistTokens,
      prep.artistPhonetics,
      prep.artistNorm === win.text,
      win.text.length >= 3 && prep.artistNorm.includes(win.text),
    );
    if (artistEval.confidence > 0) {
      const scaled =
        mode === 'typing'
          ? artistEval
          : { ...artistEval, confidence: Math.round(artistEval.confidence * 0.8) };
      considerCandidate(scaled, 'artist', undefined, mode === 'typing' ? 8 : 0, false);
    }
  }

  if (prep.languageNorm) {
    const langEval = evaluatePrecomputedTokenMatch(
      win.tokens,
      win.phonetics,
      prep.languageTokens,
      prep.languagePhonetics,
      prep.languageNorm === win.text,
      win.text.length >= 3 && prep.languageNorm.includes(win.text),
    );
    if (langEval.confidence > 0) {
      const scaled =
        mode === 'typing'
          ? { ...langEval, confidence: Math.min(82, langEval.confidence) }
          : { ...langEval, confidence: Math.round(langEval.confidence * 0.72) };
      considerCandidate(scaled, 'language', undefined, mode === 'typing' ? 6 : 0, false);
    }
  }

  for (const tag of prep.tags) {
    const tagEval = evaluatePrecomputedTokenMatch(
      win.tokens,
      win.phonetics,
      tag.tokens,
      tag.phonetics,
      tag.norm === win.text,
      win.text.length >= 3 && tag.norm.includes(win.text),
    );
    if (tagEval.confidence > 0) {
      const scaled =
        mode === 'typing'
          ? tagEval
          : { ...tagEval, confidence: Math.round(tagEval.confidence * 0.75) };
      considerCandidate(scaled, 'tag', undefined, mode === 'typing' ? 6 : 0, false);
    }
  }

  // Cross-language African worship concept discovery (capped below 75% so auto-pull stays strict)
  if (!bestCandidate && mode === 'typing') {
    const conceptTokens = expandWorshipConceptTokens(win.tokens);
    if (conceptTokens.length > 0) {
      const matchingConcepts = conceptTokens.filter(
        (c) =>
          prep.allSongTokenSet.has(c) ||
          prep.allSongPhoneticSet.has(africanPhoneticKey(c)),
      );
      if (matchingConcepts.length > 0) {
        const matchingSet = new Set(matchingConcepts);
        const matchingLine = prep.lyricWindows.find(
          (w) => w.lines.length === 1 && w.tokens.some((t) => matchingSet.has(t)),
        )?.lines[0];
        const meaningConf = Math.min(72, 54 + matchingConcepts.length * 6);
        considerCandidate(
          {
            confidence: meaningConf,
            score: meaningConf,
            matchedTokens: matchingConcepts.length,
            substantiveMatches: matchingConcepts.length,
          },
          'meaning',
          matchingLine,
          0,
          false,
        );
      }
    }
  }

  return bestCandidate;
}

/**
 * Matches typed queries or continuous live speech transcripts (including Web Speech
 * recognition alternatives) against the Song Bank with full Nigerian & African language support.
 */
export function matchSongsFromSpeechOrTyping(
  entries: SongBankEntry[],
  rawInput: string,
  options?: {
    mode?: QuickMatchMode;
    maxResults?: number;
    rollingWindowWords?: number;
    alternatives?: string[];
  },
): SongQuickMatch[] {
  const mode: QuickMatchMode = options?.mode ?? 'typing';
  const maxResults = options?.maxResults ?? 5;
  const rollingWindowWords = options?.rollingWindowWords ?? 20;

  const rawCandidates = [rawInput, ...(options?.alternatives ?? [])];
  const candidateWindows: CandidateWindow[] = [];
  const seenWindowTexts = new Set<string>();

  for (const raw of rawCandidates) {
    const cleaned = cleanSpokenQuery(raw);
    if (!cleaned) continue;

    const allTokens = cleaned.split(' ').filter(Boolean);
    if (allTokens.length === 0) continue;

    if (mode === 'voice') {
      const windowSizes = [4, 6, 10, 14, rollingWindowWords];
      const capped = allTokens.slice(-rollingWindowWords);
      for (let i = 0; i < windowSizes.length; i++) {
        const slice = capped.slice(-windowSizes[i]);
        const text = slice.join(' ');
        if (slice.length > 0 && !seenWindowTexts.has(text)) {
          seenWindowTexts.add(text);
          candidateWindows.push({
            text,
            tokens: slice,
            phonetics: buildPhonetics(slice),
            compact: compactPhoneticPhrase(text),
            recencyBonus: windowSizes.length - i,
          });
        }
      }
    } else if (!seenWindowTexts.has(cleaned)) {
      seenWindowTexts.add(cleaned);
      candidateWindows.push({
        text: cleaned,
        tokens: allTokens,
        phonetics: buildPhonetics(allTokens),
        compact: compactPhoneticPhrase(cleaned),
        recencyBonus: 0,
      });
    }
  }

  if (candidateWindows.length === 0) return [];

  const matches: SongQuickMatch[] = [];

  for (const entry of entries) {
    let bestForEntry: SongQuickMatch | null = null;
    for (const win of candidateWindows) {
      const candidate = scoreEntryAgainstWindow(entry, win, mode);
      if (!candidate) continue;
      if (
        !bestForEntry ||
        candidate.confidence > bestForEntry.confidence ||
        (candidate.confidence === bestForEntry.confidence &&
          candidate.score > bestForEntry.score)
      ) {
        bestForEntry = candidate;
      }
    }

    if (bestForEntry) {
      matches.push(bestForEntry);
    }
  }

  matches.sort(
    (a, b) =>
      b.confidence - a.confidence ||
      b.score - a.score ||
      Number(b.entry.favorite) - Number(a.entry.favorite) ||
      b.entry.usageCount - a.entry.usageCount ||
      a.entry.title.localeCompare(b.entry.title),
  );

  return matches.slice(0, maxResults);
}

/**
 * Safety gate for automatic slide switching while listening live to a song leader:
 * avoids false triggers on stray single generic words or indirect meaning/tag matches.
 */
export function shouldAutoPullMatch(match: SongQuickMatch | undefined): boolean {
  if (!match) return false;
  if (match.matchedVia !== 'title' && match.matchedVia !== 'lyrics') {
    return false;
  }
  if (match.exactSingleWordTitle && match.confidence >= 90) {
    return true;
  }
  return match.confidence >= 80 && match.matchedTokenCount >= 2;
}

/**
 * Finds the best matching lyric slide index within a song for a sung or typed lyric hint
 * so pulling or focusing a song can jump straight to the Verse or Chorus being led.
 */
export function findMatchingSlideIndex(
  slides: Slide[],
  lyricHint: string,
): number | null {
  const hintTokens = tokenize(lyricHint);
  if (hintTokens.length === 0) return null;
  const hintPhonetics = buildPhonetics(hintTokens);
  const hintCompact = compactPhoneticPhrase(lyricHint);

  let bestIndex: number | null = null;
  let bestConfidence = 0;

  for (let i = 0; i < slides.length; i++) {
    const slide = slides[i];
    if (slide.type !== 'lyric') continue;
    const slideText = slide.lines.join(' ');
    const slideNorm = normalizeRawText(slideText);
    const slideTokens = tokenize(slideText);
    const slidePhonetics = buildPhonetics(slideTokens);
    const slideCompact = compactPhoneticPhrase(slideText);
    const evalRes = evaluatePrecomputedTokenMatch(
      hintTokens,
      hintPhonetics,
      slideTokens,
      slidePhonetics,
      slideNorm === hintTokens.join(' '),
      slideNorm.includes(hintTokens.join(' ')),
      getCompactMatchKind(hintCompact, slideCompact),
    );
    if (evalRes.confidence > bestConfidence && evalRes.confidence >= 45) {
      bestConfidence = evalRes.confidence;
      bestIndex = i;
    }
  }

  return bestIndex;
}
