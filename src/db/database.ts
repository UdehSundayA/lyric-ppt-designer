import Dexie, { type EntityTable } from 'dexie';
import type { BackgroundAsset, CustomFontAsset, ServiceSetlist } from '@/types';

export interface MetaRecord {
  key: string;
  value: unknown;
}

/**
 * Local-first IndexedDB database powered by Dexie.
 * Persists services, reusable "My backgrounds" assets, uploaded custom fonts,
 * and lightweight UI metadata so volunteers never lose work offline.
 */
export class LyricPptDatabase extends Dexie {
  services!: EntityTable<ServiceSetlist, 'id'>;
  backgrounds!: EntityTable<BackgroundAsset, 'id'>;
  fonts!: EntityTable<CustomFontAsset, 'id'>;
  meta!: EntityTable<MetaRecord, 'key'>;

  constructor() {
    super('lyric-ppt-designer-db');
    this.version(1).stores({
      services: 'id, updatedAt, date, title',
      backgrounds: 'id, createdAt, name',
      fonts: 'id, familyName, createdAt',
      meta: 'key',
    });
  }
}

export const db = new LyricPptDatabase();
