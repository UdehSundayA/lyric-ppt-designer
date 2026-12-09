import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Dices,
  Eye,
  Monitor,
  Sparkles,
  Wrench,
} from 'lucide-react';
import type {
  ColorBlindMode,
  ColorThemePreset,
  HarmonyScheme,
  HexColor,
  Song,
  SongCategory,
  TextStyleId,
} from '@/types';
import {
  CURATED_THEMES,
  applyProjectorSafety,
  assessSlideReadability,
  checkColorClash,
  generateHarmonyPalette,
  oklchToHex,
  pickSmartTextColors,
  pickSurprisePreset,
  simulatePaletteColorBlindness,
} from '@/color';
import { buildProceduralCssBackground } from '@/backgrounds';
import { useAppStore } from '@/store';
import { HarmonyWheel } from './HarmonyWheel';

const SCHEMES: Array<{ id: HarmonyScheme; label: string }> = [
  { id: 'analogous', label: 'Analogous' },
  { id: 'complementary', label: 'Complementary' },
  { id: 'split-complementary', label: 'Split Comp.' },
  { id: 'triadic', label: 'Triadic' },
  { id: 'tetradic', label: 'Tetradic' },
  { id: 'monochromatic', label: 'Monochrome' },
];

const TEXT_STYLES: Array<{ id: TextStyleId; label: string; hint: string }> = [
  { id: 'clean-white', label: 'Clean White', hint: 'Crisp high-legibility off-white' },
  { id: 'gold-glow', label: 'Gold Glow', hint: 'Accent halo behind bold lyrics' },
  { id: 'neon-outline', label: 'Neon Outline', hint: 'Accent stroke + bright glow' },
  { id: 'soft-shadow', label: 'Soft Shadow', hint: 'Classic sanctuary drop shadow' },
];

const CB_MODES: Array<{ id: ColorBlindMode; label: string }> = [
  { id: 'none', label: 'Normal' },
  { id: 'deuteranopia', label: 'Deuteranopia' },
  { id: 'protanopia', label: 'Protanopia' },
  { id: 'tritanopia', label: 'Tritanopia' },
];

export interface ColorsPanelProps {
  activeSong: Song | null;
}

export function ColorsPanel({ activeSong }: ColorsPanelProps) {
  const service = useAppStore((s) => s.service);
  const setMasterPalette = useAppStore((s) => s.setMasterPalette);
  const setTextStyle = useAppStore((s) => s.setTextStyle);
  const updateServiceMeta = useAppStore((s) => s.updateServiceMeta);
  const updateSong = useAppStore((s) => s.updateSong);

  const [galleryFilter, setGalleryFilter] = useState<'All' | SongCategory>('All');
  const [manualAccent, setManualAccent] = useState<HexColor>(
    activeSong?.customAccentHex ?? service.masterPalette.palette.accent.hex,
  );

  useEffect(() => {
    setManualAccent(
      activeSong?.customAccentHex ?? service.masterPalette.palette.accent.hex,
    );
  }, [activeSong?.id, activeSong?.customAccentHex, service.masterPalette.palette.accent.hex]);

  const { masterPalette } = service;
  const activeHue = masterPalette.palette.dominant.oklch.h ?? 255;

  const displayedPalette = useMemo(
    () =>
      simulatePaletteColorBlindness(
        masterPalette.palette,
        masterPalette.colorBlindPreview,
      ),
    [masterPalette.palette, masterPalette.colorBlindPreview],
  );

  const { assessment: readability } = useMemo(
    () =>
      assessSlideReadability({
        backgroundHex: masterPalette.palette.dominant.hex,
        brightZoneHex: masterPalette.palette.secondary.hex,
        busyness: 0.08,
        palette: masterPalette.palette,
        baseOverlayOpacity: service.layout.baseOverlayOpacity,
        projectorMode: masterPalette.projectorMode,
      }),
    [masterPalette, service.layout.baseOverlayOpacity],
  );

  const clashResult = useMemo(
    () =>
      checkColorClash(
        manualAccent,
        masterPalette.palette,
        masterPalette.scheme,
      ),
    [manualAccent, masterPalette.palette, masterPalette.scheme],
  );

  const applyThemePreset = (preset: ColorThemePreset) => {
    const palette = masterPalette.projectorMode
      ? applyProjectorSafety(preset.palette)
      : preset.palette;
    setMasterPalette({
      ...masterPalette,
      baseHex: preset.baseHex,
      scheme: preset.scheme,
      palette,
    });
    updateServiceMeta({ masterThemeId: preset.id });
    setManualAccent(palette.accent.hex);
  };

  const handleSurpriseMe = () => {
    const pick = pickSurprisePreset(activeSong?.category, service.masterThemeId);
    applyThemePreset(pick);
  };

  const handleSelectHue = (hueDeg: number) => {
    const baseHex = oklchToHex({ l: 0.25, c: 0.11, h: hueDeg });
    const palette = generateHarmonyPalette(baseHex, masterPalette.scheme, {
      projectorMode: masterPalette.projectorMode,
    });
    setMasterPalette({
      ...masterPalette,
      baseHex,
      palette,
    });
    setManualAccent(palette.accent.hex);
  };

  const handleChangeScheme = (scheme: HarmonyScheme) => {
    const palette = generateHarmonyPalette(masterPalette.baseHex, scheme, {
      projectorMode: masterPalette.projectorMode,
    });
    setMasterPalette({
      ...masterPalette,
      scheme,
      palette,
    });
    setManualAccent(palette.accent.hex);
  };

  const toggleProjectorMode = () => {
    const nextMode = !masterPalette.projectorMode;
    const palette = generateHarmonyPalette(
      masterPalette.baseHex,
      masterPalette.scheme,
      { projectorMode: nextMode },
    );
    setMasterPalette({
      ...masterPalette,
      projectorMode: nextMode,
      palette,
    });
  };

  const applyAccentToPaletteOrSong = (hex: HexColor) => {
    setManualAccent(hex);
    if (activeSong) {
      updateSong(activeSong.id, { customAccentHex: hex });
    } else {
      const updated = {
        ...masterPalette.palette,
        accent: {
          ...masterPalette.palette.accent,
          hex,
        },
      };
      setMasterPalette({ ...masterPalette, palette: updated });
    }
  };

  const visibleThemes =
    galleryFilter === 'All'
      ? CURATED_THEMES
      : CURATED_THEMES.filter((t) => t.category === galleryFilter);

  return (
    <div className="space-y-5">
      {/* 5-Color Swatch Strip */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 dark:border-slate-800 dark:bg-slate-900/90">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3
              data-help-title="Service Master Palette"
              data-help="Generated in perceptually uniform OKLCH space so consecutive songs smoothly harmonize."
              className="text-sm font-bold text-slate-900 dark:text-white"
            >
              Service Master Palette (OKLCH)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Each consecutive song shifts 15°–30° in hue so the deck feels cohesive without repetition.
            </p>
          </div>
          <button
            type="button"
            onClick={toggleProjectorMode}
            aria-pressed={masterPalette.projectorMode}
            data-help="Raises text contrast and softens overly bright hues so lyrics never wash out on projectors."
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3 text-xs font-semibold transition ${
              masterPalette.projectorMode
                ? 'border-emerald-500 bg-emerald-600 text-white shadow-sm'
                : 'border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
            }`}
          >
            <Monitor className="h-4 w-4" aria-hidden="true" />
            Projector Mode {masterPalette.projectorMode ? 'ON' : 'OFF'}
          </button>
        </div>

        <div className="grid grid-cols-5 gap-2">
          {(
            [
              displayedPalette.darkest,
              displayedPalette.dominant,
              displayedPalette.secondary,
              displayedPalette.accent,
              displayedPalette.lightest,
            ] as const
          ).map((sw) => (
            <div
              key={sw.role}
              className="rounded-xl border border-slate-200 p-1.5 text-center dark:border-slate-700"
            >
              <div
                className="h-10 w-full rounded-lg border border-black/10"
                style={{ backgroundColor: sw.hex }}
              />
              <p className="mt-1 text-[10px] font-semibold uppercase tracking-wide text-slate-700 dark:text-slate-200">
                {sw.role}
              </p>
              <p className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                {sw.hex}
              </p>
            </div>
          ))}
        </div>

        {/* Contrast Meter */}
        <div className="grid grid-cols-1 gap-2 rounded-xl bg-slate-50 p-3 sm:grid-cols-2 dark:bg-slate-950/70">
          <div>
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-600 dark:text-slate-300">
                Lyrics Contrast (min 7:1)
              </span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                {readability.lyricContrast}:1
              </span>
            </div>
            <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all"
                style={{
                  width: `${Math.min(100, (readability.lyricContrast / 15) * 100)}%`,
                }}
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-600 dark:text-slate-300">
                Heading Accent (min 4.5:1)
              </span>
              <span className="font-bold text-indigo-600 dark:text-indigo-400">
                {readability.headingContrast}:1
              </span>
            </div>
            <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-indigo-500 transition-all"
                style={{
                  width: `${Math.min(100, (readability.headingContrast / 12) * 100)}%`,
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Harmony Wheel + Scheme Selector */}
      <div
        data-help-title="Color Harmony Wheel"
        data-help="Pick a base hue and harmony rule (analogous, complementary, triadic) to derive all 5 slide colors."
        className="grid grid-cols-1 gap-4 rounded-2xl border border-slate-200 bg-white p-4 md:grid-cols-[auto_1fr] dark:border-slate-800 dark:bg-slate-900/90"
      >
        <HarmonyWheel
          baseHue={activeHue}
          scheme={masterPalette.scheme}
          onSelectHue={handleSelectHue}
        />

        <div className="space-y-4">
          <div>
            <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Harmony Rule
            </span>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {SCHEMES.map((sch) => (
                <button
                  key={sch.id}
                  type="button"
                  onClick={() => handleChangeScheme(sch.id)}
                  className={`min-h-[44px] rounded-xl border px-2 text-xs font-semibold transition ${
                    masterPalette.scheme === sch.id
                      ? 'border-indigo-500 bg-indigo-600 text-white'
                      : 'border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                  }`}
                >
                  {sch.label}
                </button>
              ))}
            </div>
          </div>

          {/* Color-blind simulation */}
          <div>
            <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              Colour-Blind Preview
            </span>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {CB_MODES.map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() =>
                    setMasterPalette({
                      ...masterPalette,
                      colorBlindPreview: mode.id,
                    })
                  }
                  className={`min-h-[40px] rounded-lg border px-2 text-xs font-medium transition ${
                    masterPalette.colorBlindPreview === mode.id
                      ? 'border-indigo-500 bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                      : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Text Style Selector */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5 dark:border-slate-800 dark:bg-slate-900/90">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
          Text Effect Style (Auto-Tinted from Palette)
        </h3>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {TEXT_STYLES.map((st) => {
            const active =
              (activeSong?.textStyleOverride ?? service.textStyle) === st.id;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => setTextStyle(st.id)}
                className={`min-h-[52px] rounded-xl border p-2.5 text-left transition ${
                  active
                    ? 'border-indigo-500 bg-indigo-600 text-white'
                    : 'border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                }`}
              >
                <p className="text-xs font-bold">{st.label}</p>
                <p
                  className={`text-[10px] mt-0.5 ${
                    active ? 'text-indigo-100' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {st.hint}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Manual Accent Picker + Clash Guard */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 dark:border-slate-800 dark:bg-slate-900/90">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Custom Accent Picker & Harmony Guard
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {activeSong
                ? `Applies custom accent to “${activeSong.title}”`
                : 'Applies to master service accent'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="color"
              aria-label="Pick custom accent color"
              value={manualAccent}
              onChange={(e) =>
                applyAccentToPaletteOrSong(e.target.value.toUpperCase() as HexColor)
              }
              className="h-11 w-14 cursor-pointer rounded-lg border border-slate-300 bg-transparent p-1 dark:border-slate-700"
            />
            {activeSong?.customAccentHex && (
              <button
                type="button"
                onClick={() => updateSong(activeSong.id, { customAccentHex: undefined })}
                className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Harmonious snap chips */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mr-1">
            Harmonious snaps:
          </span>
          {clashResult.harmoniousSnaps.map((snapHex) => (
            <button
              key={snapHex}
              type="button"
              aria-label={`Snap accent to ${snapHex}`}
              onClick={() => applyAccentToPaletteOrSong(snapHex)}
              className="h-8 w-8 rounded-full border-2 border-white shadow-sm ring-1 ring-slate-300 transition hover:scale-110 dark:border-slate-900 dark:ring-slate-700"
              style={{ backgroundColor: snapHex }}
            />
          ))}
        </div>

        {clashResult.clashes ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/50 bg-amber-500/10 p-3">
            <div className="flex items-start gap-2 text-xs text-amber-800 dark:text-amber-200">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                <strong>Clashes with your palette:</strong> {clashResult.reason}
              </span>
            </div>
            <button
              type="button"
              onClick={() => applyAccentToPaletteOrSong(clashResult.suggestedFixHex)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-amber-600 px-3 text-xs font-bold text-white hover:bg-amber-500"
            >
              <Wrench className="h-3.5 w-3.5" aria-hidden="true" />
              Fix it
            </button>
          </div>
        ) : (
          <p className="flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            Selected accent harmonizes cleanly with your {masterPalette.scheme} palette.
          </p>
        )}
      </div>

      {/* 12-Theme Gallery + Surprise Me */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 dark:border-slate-800 dark:bg-slate-900/90">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Sparkles className="h-4 w-4 text-indigo-500" aria-hidden="true" />
              Curated Youth Service Themes (12)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Starter mood presets tested for projector legibility.
            </p>
          </div>
          <button
            type="button"
            onClick={handleSurpriseMe}
            data-help="Randomly pick a curated, high-contrast youth service color theme."
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 text-xs font-bold text-white shadow-sm hover:bg-indigo-500"
          >
            <Dices className="h-4 w-4" aria-hidden="true" />
            Surprise me
          </button>
        </div>

        {/* Filter pills */}
        <div className="flex flex-wrap gap-1.5">
          {(['All', 'Praise', 'Worship', 'Special Song'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setGalleryFilter(cat)}
              className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold transition ${
                galleryFilter === cat
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Live miniature slide thumbnails */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {visibleThemes.map((theme) => {
            const active = service.masterThemeId === theme.id;
            const smart = pickSmartTextColors(theme.palette, theme.palette.dominant.hex);
            return (
              <button
                key={theme.id}
                type="button"
                onClick={() => applyThemePreset(theme)}
                className={`group rounded-xl border p-2 text-left transition ${
                  active
                    ? 'border-indigo-500 ring-2 ring-indigo-500/35 bg-indigo-50/40 dark:bg-indigo-950/30'
                    : 'border-slate-200 hover:border-slate-400 dark:border-slate-800 dark:hover:border-slate-600'
                }`}
              >
                <div
                  className="aspect-video w-full rounded-lg p-3 flex flex-col items-center justify-center text-center overflow-hidden relative"
                  style={{
                    background: buildProceduralCssBackground(
                      theme.palette,
                      theme.backgroundPattern,
                    ),
                  }}
                >
                  <span
                    className="text-[9px] font-semibold uppercase tracking-widest"
                    style={{ color: smart.cueHex }}
                  >
                    {theme.category}
                  </span>
                  <span
                    className="text-xs font-bold mt-0.5 leading-tight"
                    style={{ color: smart.headingHex }}
                  >
                    {theme.name}
                  </span>
                  <span
                    className="text-[10px] mt-1 leading-tight"
                    style={{ color: smart.lyricHex }}
                  >
                    Amazing grace how sweet the sound
                  </span>
                </div>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                    {theme.name}
                  </span>
                  <div className="flex items-center gap-1">
                    {[
                      theme.palette.dominant.hex,
                      theme.palette.secondary.hex,
                      theme.palette.accent.hex,
                    ].map((hex, i) => (
                      <span
                        key={i}
                        className="h-3 w-3 rounded-full border border-black/15"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>
                <p className="mt-1 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                  {theme.rationale}
                </p>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
