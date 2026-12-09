import { type DragEvent, useRef, useState } from 'react';
import {
  Camera,
  Copy,
  ImagePlus,
  Layers,
  Lock,
  Move,
  Trash2,
  Unlock,
  Upload,
} from 'lucide-react';
import type {
  HexColor,
  OverlayImageFrame,
  OverlayImageLayer,
  OverlayImageScope,
  Slide,
  SnapAnchor9,
  Song,
} from '@/types';
import { computeSnapPosition, processOverlayImageFile } from '@/backgrounds';
import { useAppStore } from '@/store';

export interface OverlayImagesPanelProps {
  activeSong: Song | null;
  activeSlide: Slide | null;
}

const SNAP_GRID: Array<{ id: SnapAnchor9; label: string }> = [
  { id: 'top-left', label: 'TL' },
  { id: 'top-center', label: 'TC' },
  { id: 'top-right', label: 'TR' },
  { id: 'middle-left', label: 'ML' },
  { id: 'center', label: 'C' },
  { id: 'middle-right', label: 'MR' },
  { id: 'bottom-left', label: 'BL' },
  { id: 'bottom-center', label: 'BC' },
  { id: 'bottom-right', label: 'BR' },
];

const SCOPES: Array<{ id: OverlayImageScope; label: string }> = [
  { id: 'all-slides', label: 'All Slides' },
  { id: 'title-and-headings', label: 'Title & Headings' },
  { id: 'lyrics-only', label: 'Lyrics Only' },
  { id: 'song', label: 'This Song' },
  { id: 'slide', label: 'This Slide' },
];

export function OverlayImagesPanel({
  activeSong,
  activeSlide,
}: OverlayImagesPanelProps) {
  const service = useAppStore((s) => s.service);
  const selectedOverlayId = useAppStore((s) => s.selectedOverlayId);
  const moveModeEnabled = useAppStore((s) => s.moveModeEnabled);
  const selectOverlay = useAppStore((s) => s.selectOverlay);
  const setMoveModeEnabled = useAppStore((s) => s.setMoveModeEnabled);
  const addOverlayImage = useAppStore((s) => s.addOverlayImage);
  const updateOverlayImage = useAppStore((s) => s.updateOverlayImage);
  const removeOverlayImage = useAppStore((s) => s.removeOverlayImage);
  const duplicateOverlayImage = useAppStore((s) => s.duplicateOverlayImage);
  const setActiveMobileTab = useAppStore((s) => s.setActiveMobileTab);

  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const overlays = service.overlayImages ?? [];
  const selected =
    overlays.find((o) => o.id === selectedOverlayId) ?? overlays[0] ?? null;

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setErrorText(null);
    setIsProcessing(true);
    try {
      for (const file of Array.from(files)) {
        if (!/^image\/(png|jpeg|webp|svg\+xml)$/i.test(file.type)) {
          throw new Error(`"${file.name}" is not a PNG, JPG, WebP, or SVG image.`);
        }
        const item = await processOverlayImageFile(file, {
          scope: 'all-slides',
          songId: activeSong?.id,
          slideId: activeSlide?.id,
        });
        addOverlayImage(item);
      }
    } catch (err) {
      setErrorText(
        err instanceof Error ? err.message : 'Unable to insert picture.',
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

  const handleSnap = (anchor: SnapAnchor9) => {
    if (!selected) return;
    const pos = computeSnapPosition(
      anchor,
      selected.wIn,
      selected.hIn,
      service.layout.slideWidthIn,
      service.layout.slideHeightIn,
      service.layout.safeMarginIn,
    );
    updateOverlayImage(selected.id, pos);
  };

  return (
    <div className="space-y-4">
      {/* Upload Picture / Transparent Logo */}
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
        <Upload className="mx-auto h-7 w-7 text-amber-500" aria-hidden="true" />
        <p className="mt-2 text-sm font-bold text-slate-900 dark:text-white">
          Insert picture or transparent logo on top of background
        </p>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          PNG (with transparent background), WebP, JPG, or SVG — drag & move freely on the 16:9 preview.
        </p>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/svg+xml"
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
            onClick={() => fileInputRef.current?.click()}
            data-help="Add a PNG logo or picture that sits above the slide background (position & resize on preview)."
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-indigo-600 px-4 text-xs font-bold text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            <ImagePlus className="h-4 w-4" aria-hidden="true" />
            {isProcessing ? 'Inserting...' : 'Insert Picture / Logo'}
          </button>

          <button
            type="button"
            disabled={isProcessing}
            onClick={() => cameraInputRef.current?.click()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-4 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Camera className="h-4 w-4" aria-hidden="true" />
            Camera
          </button>
        </div>

        {errorText && (
          <p className="mt-3 text-xs font-medium text-rose-600 dark:text-rose-400">
            {errorText}
          </p>
        )}
      </div>

      {/* Inserted Pictures List */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 dark:border-slate-800 dark:bg-slate-900/90">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Foreground Pictures ({overlays.length})
          </h3>
          {overlays.length > 0 && (
            <button
              type="button"
              data-help="Enable direct drag-and-drop moving and 8-handle resizing for pictures right on the 16:9 canvas."
              onClick={() => {
                setMoveModeEnabled(!moveModeEnabled);
                if (window.innerWidth < 1024 && !moveModeEnabled) {
                  setActiveMobileTab('preview');
                }
              }}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition ${
                moveModeEnabled
                  ? 'border-amber-500 bg-amber-500 text-slate-950'
                  : 'border-slate-300 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
              }`}
            >
              <Move className="h-3.5 w-3.5" aria-hidden="true" />
              {moveModeEnabled ? 'Drag Mode Active' : 'Drag on Preview'}
            </button>
          )}
        </div>

        {overlays.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
            No foreground pictures added yet. Insert a youth ministry logo, speaker badge, or stage photo above.
          </p>
        ) : (
          <div className="flex gap-2 overflow-x-auto pb-1">
            {overlays.map((item) => {
              const active = selected?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectOverlay(item.id)}
                  className={`flex-shrink-0 w-28 rounded-xl border p-1.5 text-left transition ${
                    active
                      ? 'border-indigo-500 ring-2 ring-indigo-500/30 bg-indigo-50/40 dark:bg-indigo-950/40'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="aspect-video w-full overflow-hidden rounded-lg bg-slate-900/80 flex items-center justify-center">
                    <img
                      src={item.dataUrl}
                      alt={item.name}
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                  <p className="mt-1 truncate text-[11px] font-semibold text-slate-800 dark:text-slate-100">
                    {item.name}
                  </p>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Selected Picture Inspector */}
      {selected && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-4 dark:border-slate-800 dark:bg-slate-900/90">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h4 className="truncate text-sm font-bold text-slate-900 dark:text-white">
                {selected.name}
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {selected.naturalWidth}×{selected.naturalHeight}px · ({selected.xIn}",{' '}
                {selected.yIn}")
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => duplicateOverlayImage(selected.id)}
                aria-label="Duplicate picture"
                className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-slate-300 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                Copy
              </button>
              <button
                type="button"
                onClick={() => removeOverlayImage(selected.id)}
                aria-label="Remove picture"
                className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-rose-300 bg-rose-50 px-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Delete
              </button>
            </div>
          </div>

          {/* Scope & Z-Layer */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="overlay-scope-select"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                Show on
              </label>
              <select
                id="overlay-scope-select"
                value={selected.scope}
                onChange={(e) => {
                  const scope = e.target.value as OverlayImageScope;
                  updateOverlayImage(selected.id, {
                    scope,
                    songId: scope === 'song' ? activeSong?.id : selected.songId,
                    slideId: scope === 'slide' ? activeSlide?.id : selected.slideId,
                  });
                }}
                className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {SCOPES.map((sc) => (
                  <option key={sc.id} value={sc.id}>
                    {sc.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Layer Order
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'above-text', label: 'Above Text' },
                    { id: 'above-bg-behind-text', label: 'Behind Text' },
                  ] as Array<{ id: OverlayImageLayer; label: string }>
                ).map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => updateOverlayImage(selected.id, { layer: l.id })}
                    className={`min-h-[42px] rounded-xl border px-2 text-xs font-semibold flex items-center justify-center gap-1 ${
                      selected.layer === l.id
                        ? 'border-indigo-500 bg-indigo-600 text-white'
                        : 'border-slate-300 dark:border-slate-700'
                    }`}
                  >
                    <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                    {l.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 9-Point Snap Grid + Size Lock */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-[auto_1fr] items-start">
            <div>
              <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Quick Snap
              </span>
              <div className="grid grid-cols-3 gap-1 w-32">
                {SNAP_GRID.map((cell) => (
                  <button
                    key={cell.id}
                    type="button"
                    aria-label={`Snap picture to ${cell.id}`}
                    onClick={() => handleSnap(cell.id)}
                    className="h-9 rounded-lg border border-slate-300 bg-slate-50 text-[10px] font-bold text-slate-700 hover:bg-indigo-600 hover:text-white hover:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300"
                  >
                    {cell.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Position & Size (13.33×7.5 in)
                </span>
                <button
                  type="button"
                  onClick={() =>
                    updateOverlayImage(selected.id, {
                      lockAspectRatio: !selected.lockAspectRatio,
                    })
                  }
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-slate-300 px-2 text-[11px] font-semibold dark:border-slate-700"
                >
                  {selected.lockAspectRatio ? (
                    <Lock className="h-3 w-3 text-indigo-500" aria-hidden="true" />
                  ) : (
                    <Unlock className="h-3 w-3" aria-hidden="true" />
                  )}
                  {selected.lockAspectRatio ? 'Aspect Locked' : 'Free Resize'}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <div className="flex justify-between text-[11px] font-medium">
                    <span>X</span>
                    <span>{selected.xIn.toFixed(2)} in</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={12.5}
                    step={0.1}
                    value={selected.xIn}
                    onChange={(e) =>
                      updateOverlayImage(selected.id, { xIn: Number(e.target.value) })
                    }
                    aria-label="Picture X position"
                    className="w-full accent-indigo-600"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] font-medium">
                    <span>Y</span>
                    <span>{selected.yIn.toFixed(2)} in</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={6.8}
                    step={0.1}
                    value={selected.yIn}
                    onChange={(e) =>
                      updateOverlayImage(selected.id, { yIn: Number(e.target.value) })
                    }
                    aria-label="Picture Y position"
                    className="w-full accent-indigo-600"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] font-medium">
                    <span>Width</span>
                    <span>{selected.wIn.toFixed(2)} in</span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={10}
                    step={0.1}
                    value={selected.wIn}
                    onChange={(e) =>
                      updateOverlayImage(selected.id, { wIn: Number(e.target.value) })
                    }
                    aria-label="Picture width"
                    className="w-full accent-indigo-600"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] font-medium">
                    <span>Height</span>
                    <span>{selected.hIn.toFixed(2)} in</span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={7}
                    step={0.1}
                    value={selected.hIn}
                    onChange={(e) =>
                      updateOverlayImage(selected.id, { hIn: Number(e.target.value) })
                    }
                    aria-label="Picture height"
                    className="w-full accent-indigo-600"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Opacity, Rotation, Frame, Border, Shadow */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 border-t border-slate-200 pt-3 dark:border-slate-800">
            <div>
              <div className="flex justify-between text-xs font-semibold">
                <span>Opacity</span>
                <span>{selected.opacityPct}%</span>
              </div>
              <input
                type="range"
                min={10}
                max={100}
                step={5}
                value={selected.opacityPct}
                onChange={(e) =>
                  updateOverlayImage(selected.id, {
                    opacityPct: Number(e.target.value),
                  })
                }
                aria-label="Picture opacity"
                className="mt-1 w-full accent-indigo-600"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs font-semibold">
                <span>Rotation</span>
                <span>{selected.rotationDeg}°</span>
              </div>
              <input
                type="range"
                min={-180}
                max={180}
                step={3}
                value={selected.rotationDeg}
                onChange={(e) =>
                  updateOverlayImage(selected.id, {
                    rotationDeg: Number(e.target.value),
                  })
                }
                aria-label="Picture rotation in degrees"
                className="mt-1 w-full accent-indigo-600"
              />
            </div>
          </div>

          <div className="space-y-2.5 border-t border-slate-200 pt-3 dark:border-slate-800">
            <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Picture Frame
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'none', label: 'Sharp Rect' },
                  { id: 'rounded', label: 'Rounded' },
                  { id: 'circle', label: 'Circle / Oval' },
                ] as Array<{ id: OverlayImageFrame; label: string }>
              ).map((fr) => (
                <button
                  key={fr.id}
                  type="button"
                  onClick={() => updateOverlayImage(selected.id, { frame: fr.id })}
                  className={`min-h-[38px] rounded-lg border text-xs font-semibold ${
                    selected.frame === fr.id
                      ? 'border-indigo-500 bg-indigo-600 text-white'
                      : 'border-slate-300 dark:border-slate-700'
                  }`}
                >
                  {fr.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={selected.shadowEnabled}
                  onChange={(e) =>
                    updateOverlayImage(selected.id, {
                      shadowEnabled: e.target.checked,
                    })
                  }
                  className="accent-indigo-600"
                />
                Drop Shadow
              </label>

              <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={selected.borderEnabled}
                  onChange={(e) =>
                    updateOverlayImage(selected.id, {
                      borderEnabled: e.target.checked,
                    })
                  }
                  className="accent-indigo-600"
                />
                Picture Border
              </label>

              {selected.borderEnabled && (
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    aria-label="Picture border color"
                    value={selected.borderColor}
                    onChange={(e) =>
                      updateOverlayImage(selected.id, {
                        borderColor: e.target.value.toUpperCase() as HexColor,
                      })
                    }
                    className="h-8 w-10 rounded"
                  />
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={selected.borderWidthPt}
                    onChange={(e) =>
                      updateOverlayImage(selected.id, {
                        borderWidthPt: Math.max(1, Number(e.target.value) || 1),
                      })
                    }
                    aria-label="Picture border width in points"
                    className="w-14 min-h-[34px] rounded-lg border border-slate-300 px-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
