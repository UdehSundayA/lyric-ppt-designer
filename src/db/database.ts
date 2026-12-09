import Dexie, { type EntityTable } from 'dexie';
import type {
  BackgroundAsset,
  CustomFontAsset,
  ServiceSetlist,
  SongBankEntry,
} from '@/types';

export interface MetaRecord {
  key: string;
  value: unknown;
}

/**
 * Local-first IndexedDB database powered by Dexie.
 * Persists services, reusable "My backgrounds" assets, uploaded custom fonts,
 * offline Song Bank entries, and lightweight UI metadata so volunteers never lose work offline.
 */
export class LyricPptDatabase extends Dexie {
  services!: EntityTable<ServiceSetlist, 'id'>;
  backgrounds!: EntityTable<BackgroundAsset, 'id'>;
  fonts!: EntityTable<CustomFontAsset, 'id'>;
  meta!: EntityTable<MetaRecord, 'key'>;
  songBank!: EntityTable<SongBankEntry, 'id'>;

  constructor() {
    super('lyric-ppt-designer-db');
    this.version(1).stores({
      services: 'id, updatedAt, date, title',
      backgrounds: 'id, createdAt, name',
      fonts: 'id, familyName, createdAt',
      meta: 'key',
    });
    this.version(2).stores({
      services: 'id, updatedAt, date, title',
      backgrounds: 'id, createdAt, name',
      fonts: 'id, familyName, createdAt',
      meta: 'key',
      songBank: 'id, title, artist, category, favorite, usageCount, updatedAt, *tags',
    });
  }
}

export const db = new LyricPptDatabase();
