/**
 * Platform-aware file saving helper.
 * - Inside Tauri v2 Windows desktop: opens native Save As dialog (to any chosen folder)
 *   and writes bytes atomically via the Rust `save_binary_file` command.
 * - Inside Browser / PWA: triggers an offline Blob download.
 */

export interface SaveFileResult {
  savedPath?: string;
  cancelled?: boolean;
}

interface TauriInternals {
  invoke: <T = unknown>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
}

declare global {
  interface Window {
    __TAURI_INTERNALS__?: TauriInternals;
  }
}

export function isTauriDesktop(): boolean {
  return typeof window !== 'undefined' && Boolean(window.__TAURI_INTERNALS__?.invoke);
}

function triggerBrowserDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function saveBlobToFile(
  blob: Blob,
  fileName: string,
  filterLabel = 'PowerPoint Presentation',
  extensions: string[] = ['pptx'],
): Promise<SaveFileResult> {
  if (isTauriDesktop() && window.__TAURI_INTERNALS__) {
    const invoke = window.__TAURI_INTERNALS__.invoke;
    const selectedPath = await invoke<string | null>('plugin:dialog|save', {
      options: {
        defaultPath: fileName,
        filters: [{ name: filterLabel, extensions }],
      },
    });

    if (!selectedPath) {
      return { cancelled: true };
    }

    const bytes = Array.from(new Uint8Array(await blob.arrayBuffer()));
    await invoke<string>('save_binary_file', {
      path: selectedPath,
      bytes,
    });
    return { savedPath: selectedPath };
  }

  triggerBrowserDownload(blob, fileName);
  return {};
}

export async function saveTextAsJsonFile(
  json: string,
  fileName: string,
): Promise<SaveFileResult> {
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  return saveBlobToFile(blob, fileName, 'Lyric Setlist JSON', ['json']);
}
