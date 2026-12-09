import { useEffect } from 'react';
import type { CustomFontAsset } from '@/types';
import { createId } from '@/store/defaults';

const loadedFontIds = new Set<string>();

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export async function readFontFileAsAsset(file: File): Promise<CustomFontAsset> {
  const lower = file.name.toLowerCase();
  if (!lower.endsWith('.ttf') && !lower.endsWith('.otf')) {
    throw new Error('Please upload a .ttf or .otf font file.');
  }
  const format: 'ttf' | 'otf' = lower.endsWith('.otf') ? 'otf' : 'ttf';
  const familyName = file.name
    .replace(/\.(ttf|otf)$/i, '')
    .replace(/[_-]+/g, ' ')
    .trim() || 'Custom Font';

  const buffer = await file.arrayBuffer();
  return {
    id: createId(),
    familyName,
    fileName: file.name,
    format,
    dataBase64: arrayBufferToBase64(buffer),
    createdAt: Date.now(),
  };
}

/**
 * Registers uploaded .ttf/.otf fonts from IndexedDB into the browser's FontFaceSet
 * so live 16:9 previews match the chosen typeface offline.
 */
export function useCustomFonts(fonts: CustomFontAsset[]): void {
  useEffect(() => {
    if (typeof FontFace === 'undefined' || typeof document === 'undefined') return;

    let cancelled = false;
    for (const font of fonts) {
      if (loadedFontIds.has(font.id)) continue;
      loadedFontIds.add(font.id);

      try {
        const bytes = base64ToUint8Array(font.dataBase64);
        const ab = new ArrayBuffer(bytes.byteLength);
        new Uint8Array(ab).set(bytes);
        const face = new FontFace(font.familyName, ab);
        void face.load().then((loaded) => {
          if (!cancelled) {
            document.fonts.add(loaded);
          }
        });
      } catch {
        // Ignore malformed font bytes gracefully without blocking UI
      }
    }

    return () => {
      cancelled = true;
    };
  }, [fonts]);
}
