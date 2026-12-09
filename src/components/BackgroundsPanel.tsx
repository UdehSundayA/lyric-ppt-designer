import { type DragEvent, type MouseEvent, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  Crosshair,
  ImagePlus,
  Layers,
  Palette,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  BackgroundAsset,
  FocusPoint,
  Slide,
  Song,
  SongBackgroundMode,
} from '@/types';
import { processUploadedBackground } from '@/backgrounds';
import { useAppStore } from '@/store';
import { OverlayImagesPanel } from './OverlayImagesPanel';

export interface BackgroundsPanelProps {
  activeSong: Song | null;
  activeSlide?: Slide | null;
}

export function BackgroundsPanel({
  activeSong,
  activeSlide = null,
}: BackgroundsPanelProps) {
  const service = useAppStore((s) => s.service);
  const backgrounds = useAppStore((s) => s.backgrounds);
  const addBackgroundToLibrary = useAppStore((s) => s.addBackgroundToLibrary);
  const removeBackgroundFromLibrary = useAppStore((s) => s.removeBackgroundFromLibrary);
  const assignBackgroundToSongs = useAppStore((s) => s.assignBackgroundToSongs);
  const toggleSharedPoolBackground = useAppStore((s) => s.toggleSharedPoolBackground);
  const updateSong = useAppStore((s) => s.updateSong);
  const setMasterPalette = useAppStore((s) => s.setMasterPalette);

  const [subMode, setSubMode] = useState<'background' | 'pictures'>('background');
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [focusAssetId, setFocusAssetId] = useState<string | null>(null);

  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const selectedFocusAsset =
    backgrounds.find((b) => b.id === focusAssetId) ??
    backgrounds.find((b) => b.id === activeSong?.backgroundAssetId) ??
    backgrounds[0] ??
    null;

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploadError(null);
    setIsProcessing(true);
    try {
      const added: BackgroundAsset[] = [];
      for (const file of Array.from(files)) {
        if (!/^image\/(jpeg|png|webp)$/i.test(file.type)) {
          throw new Error(`"${file.name}" is not a JPG, PNG, or WebP image.`);
        }
        const asset = await processUploadedBackground({
          file,
          projectorMode: service.masterPalette.projectorMode,
        });
        await addBackgroundToLibrary(asset);
        added.push(asset);
      }
      if (added.length > 0 && activeSong) {
        updateSong(activeSong.id, {
          backgroundMode: 'image',
          backgroundAssetId: added[0].id,
        });
        setFocusAssetId(added[0].id);
      }
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Unable to process uploaded image.',
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    void handleFiles(e.dataTransfer.files);
  };

  const handleFocusClick = async (
    e: MouseEvent<HTMLDivElement>,
    asset: BackgroundAsset,
  ) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const y = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    const updated: BackgroundAsset = {
      ...asset,
      focusPoint: { x: Number(x.toFixed(2)), y: Number(y.toFixed(2)) } as FocusPoint,
    };
    await addBackgroundToLibrary(updated);
  };

  const setSongBgMode = (mode: SongBackgroundMode) => {
    if (!activeSong) return;
    updateSong(activeSong.id, { backgroundMode: mode });
  };

  const applyToCategory = (assetId: string) => {
    if (!activeSong) return;
    const matching = service.songs
      .filter((s) => s.category === activeSong.category)
      .map((s) => s.id);
    assignBackgroundToSongs(matching, assetId, 'image');
  };

  const applyToAllSongs = (assetId: string) => {
    assignBackgroundToSongs(
      service.songs.map((s) => s.id),
      assetId,
      'image',
    );
  };

  return (
    <div className="space-y-5">
      {/* Sub-mode switcher: Background Layer vs Pictures on Top */}
      <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-slate-200 bg-white p-1.5 dark:border-slate-800 dark:bg-slate-900/90">
        <button
          type="button"
          onClick={() => setSubMode('background')}
          data-help="Choose generated harmony art, a single photo, or a rotating service pool for the full-bleed background."
          className={`min-h-[42px] rounded-xl text-xs font-bold transition ${
            subMode === 'background'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          Background Layer
        </button>
        <button
          type="button"
          onClick={() => setSubMode('pictures')}
          data-help="Insert transparent church logos, speaker photos, or badges on top of the slide background."
          className={`min-h-[42px] rounded-xl text-xs font-bold transition ${
            subMode === 'pictures'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          Pictures on Top ({(service.overlayImages ?? []).length})
        </button>
      </div>

      {subMode === 'pictures' ? (
        <OverlayImagesPanel activeSong={activeSong} activeSlide={activeSlide} />
      ) : (
        <>
      {/* Song Background Mode */}
      {activeSong && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5 dark:border-slate-800 dark:bg-slate-900/90">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Background Source for “{activeSong.title}”
            </h3>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { id: 'auto', label: 'Auto Harmony' },
                { id: 'image', label: 'Single Image' },
                { id: 'pool', label: 'Shared Pool' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSongBgMode(opt.id)}
                className={`min-h-[44px] rounded-xl border px-2 text-xs font-semibold transition ${
                  activeSong.backgroundMode === opt.id
                    ? 'border-indigo-500 bg-indigo-600 text-white'
                    : 'border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Default <strong>Auto Harmony</strong> generates fresh gradients, light rays, or bokeh per song with zero uploads.
          </p>
        </div>
      )}

      {/* Upload / Drag-and-drop / Phone Camera */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`rounded-2xl border-2 border-dashed p-5 text-center transition ${
          isDragging
            ? 'border-indigo-500 bg-indigo-500/10'
            : 'border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900/70'
        }`}
      >
        <Upload
          className="mx-auto h-7 w-7 text-indigo-500"
          aria-hidden="true"
        />
        <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
          Add optional background photos (JPG, PNG, WebP)
        </p>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Auto-cropped to 16:9, downscaled to max 1920px, and saved in “My backgrounds”.
        </p>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            className="hidden"
            onChange={(e) => {
              void handleFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              void handleFiles(e.target.files);
              e.target.value = '';
            }}
          />

          <button
            type="button"
            disabled={isProcessing}
            onClick={() => galleryInputRef.current?.click()}
            data-help="Upload JPG, PNG, or WebP background images (auto-cropped 16:9 and saved offline)."
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-indigo-600 px-4 text-xs font-bold text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            <ImagePlus className="h-4 w-4" aria-hidden="true" />
            {isProcessing ? 'Processing image...' : 'Choose from Gallery'}
          </button>

          <button
            type="button"
            disabled={isProcessing}
            onClick={() => cameraInputRef.current?.click()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-4 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Camera className="h-4 w-4" aria-hidden="true" />
            Take Photo
          </button>
        </div>

        {uploadError && (
          <p className="mt-3 text-xs font-medium text-rose-600 dark:text-rose-400">
            {uploadError}
          </p>
        )}
      </div>

      {/* Interactive Focus-Point Picker */}
      {selectedFocusAsset && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5 dark:border-slate-800 dark:bg-slate-900/90">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
              <Crosshair className="h-3.5 w-3.5 text-indigo-500" aria-hidden="true" />
              Focus-Point Picker — {selectedFocusAsset.name}
            </h3>
            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
              {Math.round(selectedFocusAsset.focusPoint.x * 100)}%,{' '}
              {Math.round(selectedFocusAsset.focusPoint.y * 100)}%
            </span>
          </div>
          <div
            role="button"
            tabIndex={0}
            aria-label="Tap to set image focal point"
            onClick={(e) => void handleFocusClick(e, selectedFocusAsset)}
            onKeyDown={() => {}}
            className="relative aspect-video w-full overflow-hidden rounded-xl border border-slate-300 cursor-crosshair dark:border-slate-700"
          >
            <img
              src={selectedFocusAsset.dataUrl}
              alt={selectedFocusAsset.name}
              className="h-full w-full object-cover"
              style={{
                objectPosition: `${Math.round(selectedFocusAsset.focusPoint.x * 100)}% ${Math.round(selectedFocusAsset.focusPoint.y * 100)}%`,
              }}
            />
            <div
              className="pointer-events-none absolute h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-indigo-500/40 shadow"
              style={{
                left: `${selectedFocusAsset.focusPoint.x * 100}%`,
                top: `${selectedFocusAsset.focusPoint.y * 100}%`,
              }}
            />
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Click anywhere on the preview to set where the 16:9 crop anchors.
          </p>
        </div>
      )}

      {/* "My backgrounds" Library */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 dark:border-slate-800 dark:bg-slate-900/90">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            My backgrounds ({backgrounds.length})
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Shared pool: {service.sharedBackgroundPoolIds.length} selected
          </span>
        </div>

        {backgrounds.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
            No uploaded images yet. Your songs already look great with Auto Harmony backgrounds!
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {backgrounds.map((asset) => {
              const isAssigned = activeSong?.backgroundAssetId === asset.id;
              const isInPool = service.sharedBackgroundPoolIds.includes(asset.id);
              return (
                <div
                  key={asset.id}
                  className={`rounded-xl border p-2.5 space-y-2 ${
                    isAssigned
                      ? 'border-indigo-500 ring-2 ring-indigo-500/25'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setFocusAssetId(asset.id)}
                    className="relative aspect-video w-full overflow-hidden rounded-lg bg-slate-950 block"
                  >
                    <img
                      src={asset.thumbnailDataUrl}
                      alt={asset.name}
                      className="h-full w-full object-cover"
                    />
                    {asset.warnings.length > 0 && (
                      <span
                        title={asset.warnings.map((w) => w.message).join(' ')}
                        className="absolute top-1.5 left-1.5 inline-flex items-center gap-1 rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-slate-950"
                      >
                        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                        {asset.warnings[0].code === 'LOW_RESOLUTION'
                          ? 'Low res'
                          : asset.warnings[0].code === 'POTENTIALLY_BLURRY'
                            ? 'Soft'
                            : 'Cropped'}
                      </span>
                    )}
                  </button>

                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                        {asset.name}
                      </p>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400">
                        {asset.processedWidth}×{asset.processedHeight} ·{' '}
                        {Math.max(1, Math.round(asset.fileSizeBytes / 1024))} KB
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label={`Delete ${asset.name}`}
                      onClick={() => void removeBackgroundFromLibrary(asset.id)}
                      className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/15"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>

                  {/* Multi-song & palette actions */}
                  <div className="flex flex-wrap gap-1.5">
                    {activeSong && (
                      <button
                        type="button"
                        onClick={() =>
                          assignBackgroundToSongs([activeSong.id], asset.id, 'image')
                        }
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-indigo-600 px-2.5 text-[11px] font-semibold text-white hover:bg-indigo-500"
                      >
                        <Check className="h-3 w-3" aria-hidden="true" />
                        This Song
                      </button>
                    )}
                    {activeSong && (
                      <button
                        type="button"
                        onClick={() => applyToCategory(asset.id)}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-300 px-2.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        All {activeSong.category}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => applyToAllSongs(asset.id)}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-300 px-2.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      All Songs
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleSharedPoolBackground(asset.id)}
                      className={`inline-flex min-h-[36px] items-center gap-1 rounded-lg border px-2.5 text-[11px] font-semibold ${
                        isInPool
                          ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'border-slate-300 text-slate-700 dark:border-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <Layers className="h-3 w-3" aria-hidden="true" />
                      {isInPool ? 'In Pool' : '+ Pool'}
                    </button>
                    {asset.extractedPalette && (
                      <button
                        type="button"
                        onClick={() =>
                          setMasterPalette({
                            ...service.masterPalette,
                            baseHex: asset.extractedPalette!.dominant.hex,
                            palette: asset.extractedPalette!,
                          })
                        }
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-indigo-400/50 bg-indigo-500/10 px-2.5 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300"
                      >
                        <Palette className="h-3 w-3" aria-hidden="true" />
                        Use Palette
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
        </>
      )}
    </div>
  );
}
