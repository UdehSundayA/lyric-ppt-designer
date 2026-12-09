import { useRef, useState } from 'react';
import {
  AlertTriangle,
  AlignHorizontalJustifyCenter,
  FileType2,
  Move,
  RotateCcw,
  Upload,
} from 'lucide-react';
import {
  COMPOSITION_PRESETS,
  DEFAULT_TEXT_POSITIONING,
} from '@/backgrounds';
import { readFontFileAsAsset } from '@/hooks/useCustomFonts';
import { useAppStore } from '@/store';

const BUILTIN_FONT_CHOICES = [
  'Aloevera',
  'Inter',
  'Montserrat',
  'Segoe UI',
  'Arial',
  'Georgia',
];

export function LayoutPanel() {
  const service = useAppStore((s) => s.service);
  const fonts = useAppStore((s) => s.fonts);
  const updateTypography = useAppStore((s) => s.updateTypography);
  const updateLayout = useAppStore((s) => s.updateLayout);
  const updateServiceMeta = useAppStore((s) => s.updateServiceMeta);
  const addCustomFont = useAppStore((s) => s.addCustomFont);
  const updateTextPositioning = useAppStore((s) => s.updateTextPositioning);
  const applyCompositionPreset = useAppStore((s) => s.applyCompositionPreset);
  const resetTextPositioning = useAppStore((s) => s.resetTextPositioning);
  const moveModeEnabled = useAppStore((s) => s.moveModeEnabled);
  const setMoveModeEnabled = useAppStore((s) => s.setMoveModeEnabled);
  const setActiveMobileTab = useAppStore((s) => s.setActiveMobileTab);

  const [fontError, setFontError] = useState<string | null>(null);
  const [posRole, setPosRole] = useState<'lyrics' | 'heading' | 'cue'>('lyrics');
  const fontInputRef = useRef<HTMLInputElement | null>(null);

  const { typography, layout } = service;
  const textPos = layout.textPositioning ?? DEFAULT_TEXT_POSITIONING;
  const activeRect = textPos[posRole];
  const allFontChoices = Array.from(
    new Set([...BUILTIN_FONT_CHOICES, ...fonts.map((f) => f.familyName)]),
  );

  const handleFontUpload = async (file: File | undefined) => {
    if (!file) return;
    setFontError(null);
    try {
      const asset = await readFontFileAsAsset(file);
      await addCustomFont(asset);
      updateTypography({
        fontFamily: asset.familyName,
        customFontId: asset.id,
      });
    } catch (err) {
      setFontError(err instanceof Error ? err.message : 'Unable to read font file.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Typography & Custom Font Upload */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-4 dark:border-slate-800 dark:bg-slate-900/90">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <FileType2 className="h-4 w-4 text-indigo-500" aria-hidden="true" />
              Font & Typography
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Defaults: Aloevera · Lyrics 60 pt · Headings 100 pt · Cues 28 pt
            </p>
          </div>

          <input
            ref={fontInputRef}
            type="file"
            accept=".ttf,.otf"
            className="hidden"
            onChange={(e) => {
              void handleFontUpload(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => fontInputRef.current?.click()}
            data-help="Load a custom .ttf/.otf font for live browser preview (install it on the presenting PC too)."
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            Upload .ttf / .otf
          </button>
        </div>

        <div>
          <label
            htmlFor="font-family-select"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
          >
            Presentation Font
          </label>
          <select
            id="font-family-select"
            value={typography.fontFamily}
            onChange={(e) =>
              updateTypography({ fontFamily: e.target.value, customFontId: undefined })
            }
            className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          >
            {allFontChoices.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-start gap-2 rounded-xl border border-amber-400/40 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            PowerPoint references the font name (not embedded binary). Make sure{' '}
            <strong>{typography.fontFamily}</strong> is installed on the presenting Windows/Mac PC.
          </span>
        </div>

        {fontError && (
          <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
            {fontError}
          </p>
        )}

        {/* Font Size Sliders */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <div className="flex justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
              <span>Lyric Size</span>
              <span>{typography.lyricSizePt} pt</span>
            </div>
            <input
              type="range"
              min={40}
              max={84}
              step={2}
              value={typography.lyricSizePt}
              onChange={(e) =>
                updateTypography({ lyricSizePt: Number(e.target.value) })
              }
              aria-label="Lyric font size in points"
              className="mt-1.5 w-full accent-indigo-600"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
              <span>Song Heading Size</span>
              <span>{typography.headingSizePt} pt</span>
            </div>
            <input
              type="range"
              min={60}
              max={120}
              step={4}
              value={typography.headingSizePt}
              onChange={(e) =>
                updateTypography({ headingSizePt: Number(e.target.value) })
              }
              aria-label="Song heading font size in points"
              className="mt-1.5 w-full accent-indigo-600"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
              <span>Section Cue Size</span>
              <span>{typography.cueSizePt} pt</span>
            </div>
            <input
              type="range"
              min={18}
              max={40}
              step={2}
              value={typography.cueSizePt}
              onChange={(e) =>
                updateTypography({ cueSizePt: Number(e.target.value) })
              }
              aria-label="Section cue font size in points"
              className="mt-1.5 w-full accent-indigo-600"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
              <span>Auto-fit Minimum</span>
              <span>{typography.minAutoFitSizePt} pt</span>
            </div>
            <input
              type="range"
              min={32}
              max={52}
              step={2}
              value={typography.minAutoFitSizePt}
              onChange={(e) =>
                updateTypography({ minAutoFitSizePt: Number(e.target.value) })
              }
              aria-label="Minimum auto-fit font size in points"
              className="mt-1.5 w-full accent-indigo-600"
            />
          </div>
        </div>
      </div>

      {/* Slide Layout & Framing */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-4 dark:border-slate-800 dark:bg-slate-900/90">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
          16:9 Framing & Readability Defaults
        </h3>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <div className="flex justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
              <span>Lyrics Top Offset</span>
              <span>{layout.lyricsTopIn.toFixed(1)} in</span>
            </div>
            <input
              type="range"
              min={0.8}
              max={3.5}
              step={0.1}
              value={layout.lyricsTopIn}
              onChange={(e) =>
                updateLayout({ lyricsTopIn: Number(e.target.value) })
              }
              aria-label="Lyrics block top offset in inches"
              className="mt-1.5 w-full accent-indigo-600"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
              <span>Base Dark Overlay</span>
              <span>{Math.round(layout.baseOverlayOpacity * 100)}%</span>
            </div>
            <input
              type="range"
              min={0.15}
              max={0.8}
              step={0.05}
              value={layout.baseOverlayOpacity}
              onChange={(e) =>
                updateLayout({ baseOverlayOpacity: Number(e.target.value) })
              }
              aria-label="Base dark overlay opacity"
              className="mt-1.5 w-full accent-indigo-600"
            />
          </div>
        </div>

        <div>
          <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
            Default Lines per Slide (Global)
          </span>
          <div className="grid grid-cols-2 gap-2">
            {([2, 3] as const).map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => updateServiceMeta({ defaultLinesPerSlide: n })}
                className={`min-h-[44px] rounded-xl border text-xs font-bold transition ${
                  service.defaultLinesPerSlide === n
                    ? 'border-indigo-500 bg-indigo-600 text-white'
                    : 'border-slate-300 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                }`}
              >
                {n} Lines per Slide
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Text & Slide Positioning */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-4 dark:border-slate-800 dark:bg-slate-900/90">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3
              data-help-title="Slide Positioning & Layouts"
              data-help="Apply quick Center, Left/Right split, or Lower-Third presets, or toggle Drag Mode to move & resize text boxes."
              className="text-sm font-bold text-slate-900 dark:text-white"
            >
              Text Box Positioning & Layouts
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Choose a quick split/lower-third layout or drag text directly on the preview.
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setMoveModeEnabled(!moveModeEnabled);
                if (window.innerWidth < 1024 && !moveModeEnabled) {
                  setActiveMobileTab('preview');
                }
              }}
              className={`inline-flex min-h-[36px] items-center gap-1 rounded-lg border px-2.5 text-xs font-bold transition ${
                moveModeEnabled
                  ? 'border-amber-500 bg-amber-500 text-slate-950'
                  : 'border-slate-300 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
              }`}
            >
              <Move className="h-3.5 w-3.5" aria-hidden="true" />
              {moveModeEnabled ? 'Dragging ON' : 'Drag on Preview'}
            </button>
            <button
              type="button"
              onClick={resetTextPositioning}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-300 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset
            </button>
          </div>
        </div>

        {/* 5 Composition Presets */}
        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {COMPOSITION_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => applyCompositionPreset(preset.id)}
              className="min-h-[48px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-left transition hover:border-indigo-500 hover:bg-indigo-50/40 dark:border-slate-800 dark:bg-slate-950 dark:hover:border-indigo-500"
            >
              <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                {preset.label}
              </p>
              <p className="text-[10px] text-slate-500 dark:text-slate-400">
                {preset.description}
              </p>
            </button>
          ))}
        </div>

        {/* Fine X / Y / W / H Controls per Text Role */}
        <div className="space-y-3 border-t border-slate-200 pt-3 dark:border-slate-800">
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { id: 'lyrics', label: 'Lyrics Box' },
                { id: 'heading', label: 'Heading Box' },
                { id: 'cue', label: 'Cue Box' },
              ] as const
            ).map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setPosRole(r.id)}
                className={`min-h-[38px] rounded-lg border text-xs font-bold ${
                  posRole === r.id
                    ? 'border-indigo-500 bg-indigo-600 text-white'
                    : 'border-slate-300 dark:border-slate-700'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={activeRect.useCustom}
                onChange={(e) =>
                  updateTextPositioning(posRole, { useCustom: e.target.checked })
                }
                className="accent-indigo-600"
              />
              Use custom {posRole} position
            </label>

            <button
              type="button"
              onClick={() =>
                updateTextPositioning(posRole, {
                  useCustom: true,
                  xIn: Number(((layout.slideWidthIn - activeRect.wIn) / 2).toFixed(2)),
                })
              }
              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-300 px-2.5 text-[11px] font-semibold dark:border-slate-700"
            >
              <AlignHorizontalJustifyCenter className="h-3.5 w-3.5" aria-hidden="true" />
              Center Horizontally
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="flex justify-between text-[11px] font-semibold">
                <span>X Offset</span>
                <span>{activeRect.xIn.toFixed(2)} in</span>
              </div>
              <input
                type="range"
                min={0}
                max={10}
                step={0.1}
                value={activeRect.xIn}
                onChange={(e) =>
                  updateTextPositioning(posRole, {
                    useCustom: true,
                    xIn: Number(e.target.value),
                  })
                }
                aria-label="Text box X position"
                className="w-full accent-indigo-600"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px] font-semibold">
                <span>Y Offset</span>
                <span>{activeRect.yIn.toFixed(2)} in</span>
              </div>
              <input
                type="range"
                min={0.2}
                max={6}
                step={0.1}
                value={activeRect.yIn}
                onChange={(e) =>
                  updateTextPositioning(posRole, {
                    useCustom: true,
                    yIn: Number(e.target.value),
                  })
                }
                aria-label="Text box Y position"
                className="w-full accent-indigo-600"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px] font-semibold">
                <span>Width</span>
                <span>{activeRect.wIn.toFixed(2)} in</span>
              </div>
              <input
                type="range"
                min={3}
                max={12.8}
                step={0.1}
                value={activeRect.wIn}
                onChange={(e) =>
                  updateTextPositioning(posRole, {
                    useCustom: true,
                    wIn: Number(e.target.value),
                  })
                }
                aria-label="Text box width"
                className="w-full accent-indigo-600"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px] font-semibold">
                <span>Height</span>
                <span>{activeRect.hIn.toFixed(2)} in</span>
              </div>
              <input
                type="range"
                min={0.4}
                max={6.8}
                step={0.1}
                value={activeRect.hIn}
                onChange={(e) =>
                  updateTextPositioning(posRole, {
                    useCustom: true,
                    hIn: Number(e.target.value),
                  })
                }
                aria-label="Text box height"
                className="w-full accent-indigo-600"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
