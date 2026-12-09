import type { LinesPerSlide, SongCategory } from './service';

export type SongBankSource = 'built-in' | 'user' | 'imported';

export type SongBankSortBy = 'relevance' | 'most-used' | 'title' | 'recent';

/**
 * Reusable song stored in the offline-first local Song Bank (IndexedDB).
 * Can be searched, organized with tags/favorites, and pulled into any service setlist.
 */
export interface SongBankEntry {
  id: string;
  title: string;
  artist?: string;
  category: SongCategory;
  rawLyrics: string;
  tags: string[];
  /** Primary or bilingual language(s), e.g. "English", "Yoruba", "Igbo", "Hausa", "Swahili", "Zulu". */
  language?: string;
  /** Optional musical key hint for musicians/worship leaders (e.g. "G", "D", "F#m"). */
  keySignature?: string;
  /** Optional preferred slide density when pulled into a setlist. */
  defaultLinesPerSlide?: LinesPerSlide;
  /** Optional default background asset ID from "My backgrounds" library. */
  defaultBackgroundAssetId?: string;
  favorite: boolean;
  usageCount: number;
  lastUsedAt?: number;
  source: SongBankSource;
  createdAt: number;
  updatedAt: number;
}

export interface SongBankInput {
  title: string;
  artist?: string;
  category: SongCategory;
  rawLyrics: string;
  tags?: string[];
  language?: string;
  keySignature?: string;
  defaultLinesPerSlide?: LinesPerSlide;
  defaultBackgroundAssetId?: string;
  favorite?: boolean;
  source?: SongBankSource;
}

export interface SongBankSearchFilter {
  query?: string;
  category?: 'All' | SongCategory;
  favoritesOnly?: boolean;
  tag?: string | null;
  language?: string | null;
  sortBy?: SongBankSortBy;
}

export interface SongBankSearchResult {
  entry: SongBankEntry;
  score: number;
  /** First matching lyric line when query matched inside lyrics. */
  matchedLine?: string;
}

export interface SongBankJsonBundle {
  schemaVersion: 1;
  exportedAt: string;
  bankName?: string;
  songs: SongBankEntry[];
}

export interface SongBankImportSummary {
  added: number;
  updated: number;
  skipped: number;
}
