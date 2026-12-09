import type {
  BackgroundAsset,
  CustomFontAsset,
  ServiceSetlist,
  SetlistJsonBundle,
  SongBankEntry,
  SongBankImportSummary,
  SongBankJsonBundle,
} from '@/types';
import { mergeSongBankEntries, parseSongBankImportPayload } from '@/songBank';
import { db } from './database';

const META_LAST_SERVICE_ID = 'lastActiveServiceId';
const META_UI_THEME = 'uiTheme';
const META_SONG_BANK_SEEDED = 'songBankSeeded';

export interface SavedServiceSummary {
  id: string;
  title: string;
  date: string;
  label?: string;
  updatedAt: number;
  songCount: number;
}

export async function saveService(service: ServiceSetlist): Promise<void> {
  const stamped: ServiceSetlist = {
    ...service,
    updatedAt: Date.now(),
  };
  await db.services.put(stamped);
  await setLastActiveServiceId(stamped.id);
}

export async function getService(id: string): Promise<ServiceSetlist | undefined> {
  return db.services.get(id);
}

export async function listServices(): Promise<SavedServiceSummary[]> {
  const all = await db.services.orderBy('updatedAt').reverse().toArray();
  return all.map((svc) => ({
    id: svc.id,
    title: svc.title,
    date: svc.date,
    label: svc.label,
    updatedAt: svc.updatedAt,
    songCount: svc.songs.length,
  }));
}

export async function deleteService(id: string): Promise<void> {
  await db.services.delete(id);
  const lastId = await getLastActiveServiceId();
  if (lastId === id) {
    await db.meta.delete(META_LAST_SERVICE_ID);
  }
}

export async function getLastActiveServiceId(): Promise<string | null> {
  const row = await db.meta.get(META_LAST_SERVICE_ID);
  return typeof row?.value === 'string' ? row.value : null;
}

export async function setLastActiveServiceId(id: string): Promise<void> {
  await db.meta.put({ key: META_LAST_SERVICE_ID, value: id });
}

export async function getLastActiveService(): Promise<ServiceSetlist | undefined> {
  const lastId = await getLastActiveServiceId();
  if (lastId) {
    const found = await db.services.get(lastId);
    if (found) return found;
  }
  const latest = await db.services.orderBy('updatedAt').reverse().first();
  return latest;
}

export async function saveBackground(asset: BackgroundAsset): Promise<void> {
  await db.backgrounds.put(asset);
}

export async function listBackgrounds(): Promise<BackgroundAsset[]> {
  return db.backgrounds.orderBy('createdAt').reverse().toArray();
}

export async function getBackground(id: string): Promise<BackgroundAsset | undefined> {
  return db.backgrounds.get(id);
}

export async function deleteBackground(id: string): Promise<void> {
  await db.backgrounds.delete(id);
}

export async function saveFont(font: CustomFontAsset): Promise<void> {
  await db.fonts.put(font);
}

export async function listFonts(): Promise<CustomFontAsset[]> {
  return db.fonts.orderBy('createdAt').reverse().toArray();
}

export async function deleteFont(id: string): Promise<void> {
  await db.fonts.delete(id);
}

export async function getUiTheme(): Promise<'light' | 'dark' | null> {
  const row = await db.meta.get(META_UI_THEME);
  if (row?.value === 'light' || row?.value === 'dark') {
    return row.value;
  }
  return null;
}

export async function setUiTheme(theme: 'light' | 'dark'): Promise<void> {
  await db.meta.put({ key: META_UI_THEME, value: theme });
}

/**
 * Collects a ServiceSetlist and all referenced background assets into a single
 * self-contained JSON bundle suitable for sharing via WhatsApp or local backup.
 */
export async function buildSetlistJsonBundle(
  service: ServiceSetlist,
): Promise<SetlistJsonBundle> {
  const referencedIds = new Set<string>(service.sharedBackgroundPoolIds);
  for (const song of service.songs) {
    if (song.backgroundAssetId) {
      referencedIds.add(song.backgroundAssetId);
    }
    for (const slide of song.slides) {
      if (slide.backgroundOverrideId) {
        referencedIds.add(slide.backgroundOverrideId);
      }
    }
  }

  const backgrounds: BackgroundAsset[] = [];
  for (const id of referencedIds) {
    const asset = await db.backgrounds.get(id);
    if (asset) {
      backgrounds.push(asset);
    }
  }

  return {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    service,
    backgrounds,
    fontNames: [service.typography.fontFamily],
  };
}

/**
 * Validates and imports a portable JSON setlist bundle into IndexedDB.
 */
export async function importSetlistJsonBundle(
  raw: unknown,
): Promise<ServiceSetlist> {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid setlist file: expected a JSON object.');
  }

  const candidate = raw as Partial<SetlistJsonBundle>;
  if (candidate.schemaVersion !== 1 || !candidate.service) {
    throw new Error('Unsupported or incomplete setlist bundle (expected schemaVersion 1).');
  }

  const backgrounds = Array.isArray(candidate.backgrounds) ? candidate.backgrounds : [];
  if (backgrounds.length > 0) {
    await db.backgrounds.bulkPut(backgrounds);
  }

  const importedService: ServiceSetlist = {
    ...candidate.service,
    updatedAt: Date.now(),
  };

  await saveService(importedService);
  return importedService;
}

// ---------------------------------------------------------------------------
// Song Bank Repository
// ---------------------------------------------------------------------------

export async function listSongBank(): Promise<SongBankEntry[]> {
  return db.songBank.orderBy('title').toArray();
}

export async function getSongBankEntry(id: string): Promise<SongBankEntry | undefined> {
  return db.songBank.get(id);
}

export async function saveSongBankEntry(entry: SongBankEntry): Promise<void> {
  await db.songBank.put(entry);
}

export async function bulkSaveSongBankEntries(entries: SongBankEntry[]): Promise<void> {
  if (entries.length === 0) return;
  await db.songBank.bulkPut(entries);
}

export async function deleteSongBankEntry(id: string): Promise<void> {
  await db.songBank.delete(id);
}

export async function recordSongBankUsage(id: string): Promise<SongBankEntry | undefined> {
  const existing = await db.songBank.get(id);
  if (!existing) return undefined;
  const updated: SongBankEntry = {
    ...existing,
    usageCount: existing.usageCount + 1,
    lastUsedAt: Date.now(),
  };
  await db.songBank.put(updated);
  return updated;
}

export async function isSongBankSeeded(): Promise<boolean> {
  const row = await db.meta.get(META_SONG_BANK_SEEDED);
  return row?.value === true;
}

export async function markSongBankSeeded(): Promise<void> {
  await db.meta.put({ key: META_SONG_BANK_SEEDED, value: true });
}

export function buildSongBankJsonBundle(
  entries: SongBankEntry[],
  bankName = 'Church Youth Service Song Bank',
): SongBankJsonBundle {
  return {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    bankName,
    songs: entries,
  };
}

export async function importSongBankJsonBundle(
  raw: unknown,
): Promise<{ entries: SongBankEntry[]; summary: SongBankImportSummary }> {
  const incoming = parseSongBankImportPayload(raw);
  const existing = await listSongBank();
  const { toPersist, summary } = mergeSongBankEntries(existing, incoming);
  if (toPersist.length > 0) {
    await bulkSaveSongBankEntries(toPersist);
  }
  const entries = await listSongBank();
  return { entries, summary };
}
