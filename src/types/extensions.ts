import type { ServiceSetlist } from './service';

/**
 * Clean extension points for v2 features that are explicitly out of scope in v1:
 * undo/redo, full-screen preview, live projection mode, shared cloud song bank,
 * PNG/PDF export, and user accounts.
 */

export interface UndoRedoExtension {
  canUndo(): boolean;
  canRedo(): boolean;
  pushSnapshot(state: ServiceSetlist, label?: string): void;
  undo(): ServiceSetlist | null;
  redo(): ServiceSetlist | null;
  clear(): void;
}

export interface LiveProjectionExtension {
  openFullscreenPreview(slideId: string): Promise<void>;
  startLiveProjection(serviceId: string, startingSlideId?: string): Promise<void>;
  goToSlide(slideId: string): void;
  blackoutScreen(enabled: boolean): void;
}

export interface CloudSongBankExtension {
  searchSongs(query: string): Promise<Array<{ id: string; title: string; artist?: string; rawLyrics: string }>>;
  publishSong(songId: string): Promise<void>;
}

export interface AlternateExportExtension {
  exportSlideImagesPng(service: ServiceSetlist): Promise<Blob[]>;
  exportSetlistPdf(service: ServiceSetlist): Promise<Blob>;
}

export interface AccountExtension {
  isAuthenticated(): boolean;
  getCurrentUser(): { id: string; displayName: string; role: string } | null;
  signIn(): Promise<void>;
  signOut(): Promise<void>;
}

export interface ExtensionRegistry {
  undoRedo?: UndoRedoExtension;
  liveProjection?: LiveProjectionExtension;
  cloudSongBank?: CloudSongBankExtension;
  alternateExport?: AlternateExportExtension;
  account?: AccountExtension;
}
