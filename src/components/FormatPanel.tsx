import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  AlignCenter,
  AlignLeft,
  AlignRight,
  Box,
  Paintbrush,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Square,
  Type,
  Wrench,
} from 'lucide-react';
import type {
  HexColor,
  LineDashStyle,
  ShapeKind,
  TextHorizontalAlign,
  TextRoleFormatOptions,
  TextVerticalAlign,
} from '@/types';
import {
  DEFAULT_FORMAT_PROFILE,
  FORMAT_PRESETS,
  assessSlideReadability,
  blendHexOverHex,
  getContrastRatio,
  resolveEffectiveFormatProfile,
} from '@/color';
import { useAppStore } from '@/store';

type PrimaryFormatTab = 'shape' | 'text';
type ShapeSubTab = 'fill-line' | 'effects' | 'size-card';
type TextSubTab = 'fill-outline' | 'effects' | 'textbox';
type TextRoleKey = 'heading' | 'lyrics' | 'cue';

function SliderRow({
  label,
  valueDisplay,
  min,
  max,
  step,
  value,
  onChange,
}: {
  label: string;
  valueDisplay: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (val: number) => void;
}) {
  return (
    <div>
      <div className="flex justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
        <span>{label}</span>
        <span className="font-mono text-[11px]">{valueDisplay}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-label={label}
        className="mt-1 w-full accent-indigo-600"
      />
    </div>
  );
}

export function FormatPanel() {
  const service = useAppStore((s) => s.service);
  const applyFormatPreset = useAppStore((s) => s.applyFormatPreset);
  const updateShapeFormat = useAppStore((s) => s.updateShapeFormat);
  const updateTextRoleFormat = useAppStore((s) => s.updateTextRoleFormat);
  const resetFormatProfile = useAppStore((s) => s.resetFormatProfile);

  const [primaryTab, setPrimaryTab] = useState<PrimaryFormatTab>('shape');
  const [shapeSubTab, setShapeSubTab] = useState<ShapeSubTab>('fill-line');
  const [textSubTab, setTextSubTab] = useState<TextSubTab>('fill-outline');
  const [textRole, setTextRole] = useState<TextRoleKey>('heading');

  const profile = service.formatProfile ?? DEFAULT_FORMAT_PROFILE;
  const shape = profile.shape;
  const activeRoleOpts: TextRoleFormatOptions = profile[textRole];

  const patchRole = (patch: Partial<TextRoleFormatOptions>) => {
    updateTextRoleFormat(textRole, patch);
  };

  // Live contrast safety meter ("Better than PowerPoint")
  const safety = useMemo(() => {
    const { assessment, textColors } = assessSlideReadability({
      backgroundHex: service.masterPalette.palette.dominant.hex,
      brightZoneHex: service.masterPalette.palette.secondary.hex,
      busyness: 0.08,
      palette: service.masterPalette.palette,
      baseOverlayOpacity: service.layout.baseOverlayOpacity,
      projectorMode: service.masterPalette.projectorMode,
    });
    const eff = resolveEffectiveFormatProfile(
      profile,
      service.masterPalette.palette,
      textColors,
    );
    const effBg =
      eff.shape.shapeKind !== 'none' && eff.shape.fill.mode !== 'none'
        ? blendHexOverHex(
            assessment.overlayColorHex,
            eff.shape.fill.mode === 'gradient'
              ? eff.shape.fill.gradient.color1
              : eff.shape.fill.color,
            Math.max(0.2, (100 - eff.shape.fill.transparencyPct) / 100),
          )
        : blendHexOverHex(
            service.masterPalette.palette.dominant.hex,
            assessment.overlayColorHex,
            assessment.recommendedOverlayOpacity,
          );
    const roleCfg = eff[textRole];
    const fgHex =
      roleCfg.fill.mode === 'gradient' ? roleCfg.fill.gradient.color1 : roleCfg.fill.color;
    const rawContrast = getContrastRatio(fgHex, effBg);
    // Account for heavy text transparency reducing visual contrast
    const opacityFactor = Math.max(0.2, (100 - roleCfg.fill.transparencyPct) / 100);
    const effectiveContrast = Number((1 + (rawContrast - 1) * opacityFactor).toFixed(2));
    const target = textRole === 'lyrics' ? 7.0 : 4.5;
    return {
      effectiveContrast,
      target,
      passes: effectiveContrast >= target,
    };
  }, [profile, service, textRole]);

  const restoreSafeContrast = () => {
    patchRole({
      fill: {
        ...activeRoleOpts.fill,
        autoTintFromPalette: true,
        transparencyPct: 0,
        gradient: {
          ...activeRoleOpts.fill.gradient,
          autoTintFromPalette: true,
          transparency1Pct: 0,
          transparency2Pct: 0,
        },
      },
    });
  };

  return (
    <div className="space-y-4">
      {/* Pro Quick Format Presets */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 dark:border-slate-800 dark:bg-slate-900/90">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3
              data-help-title="Pro Format Presets"
              data-help="Apply PowerPoint-ready backdrop cards, gradient fills, glows, and outlines in one tap."
              className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5"
            >
              <Sparkles className="h-4 w-4 text-indigo-500" aria-hidden="true" />
              Pro Format Presets (Shape & Text)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              One-tap PowerPoint-ready styles, or fine-tune Shape Options and Text Options below.
            </p>
          </div>
          <button
            type="button"
            onClick={resetFormatProfile}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-300 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset
          </button>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {FORMAT_PRESETS.map((preset) => {
            const active = profile.presetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyFormatPreset(preset.id)}
                className={`min-h-[56px] rounded-xl border p-2.5 text-left transition ${
                  active
                    ? 'border-indigo-500 bg-indigo-600 text-white shadow-sm'
                    : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-slate-400 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200'
                }`}
              >
                <p className="text-xs font-bold">{preset.name}</p>
                <p
                  className={`text-[11px] mt-0.5 leading-snug ${
                    active ? 'text-indigo-100' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {preset.description}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* PowerPoint Format Pane Header: Shape Options | Text Options */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-4 dark:border-slate-800 dark:bg-slate-900/90">
        {/* Live Contrast Safety Guard */}
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
            safety.passes
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
              : 'border-amber-500/45 bg-amber-500/15 text-amber-900 dark:text-amber-200'
          }`}
        >
          <div className="flex items-center gap-2 font-medium">
            {safety.passes ? (
              <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>
              {textRole === 'heading' ? 'Heading' : textRole === 'lyrics' ? 'Lyrics' : 'Cue'}{' '}
              contrast: <strong>{safety.effectiveContrast}:1</strong> (target ≥ {safety.target}:1)
            </span>
          </div>
          {!safety.passes && (
            <button
              type="button"
              onClick={restoreSafeContrast}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-amber-600 px-2.5 text-[11px] font-bold text-white hover:bg-amber-500"
            >
              <Wrench className="h-3 w-3" aria-hidden="true" />
              Restore Safe Contrast
            </button>
          )}
        </div>

        <div
          role="tablist"
          aria-label="Format Shape or Text Options"
          className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-950"
        >
          <button
            type="button"
            role="tab"
            aria-selected={primaryTab === 'shape'}
            data-help="Style the translucent backdrop card behind lyrics (fill, border, blur, shadow, corner radius)."
            onClick={() => setPrimaryTab('shape')}
            className={`flex min-h-[44px] items-center justify-center gap-2 rounded-lg text-xs font-bold transition ${
              primaryTab === 'shape'
                ? 'bg-white text-indigo-600 shadow-sm dark:bg-slate-800 dark:text-indigo-300'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Square className="h-4 w-4" aria-hidden="true" />
            Shape Options
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={primaryTab === 'text'}
            data-help="Style text fills, outlines, drop shadows, glows, reflections, alignment, and margins."
            onClick={() => setPrimaryTab('text')}
            className={`flex min-h-[44px] items-center justify-center gap-2 rounded-lg text-xs font-bold transition ${
              primaryTab === 'text'
                ? 'bg-white text-indigo-600 shadow-sm dark:bg-slate-800 dark:text-indigo-300'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Type className="h-4 w-4" aria-hidden="true" />
            Text Options
          </button>
        </div>

        {/* ==================== SHAPE OPTIONS ==================== */}
        {primaryTab === 'shape' && (
          <div className="space-y-4">
            {/* Sub-tabs: Fill & Line | Effects | Size & Card */}
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'fill-line', label: 'Fill & Line', icon: Paintbrush },
                  { id: 'effects', label: 'Effects', icon: Sparkles },
                  { id: 'size-card', label: 'Size & Card', icon: Box },
                ] as const
              ).map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setShapeSubTab(t.id)}
                    className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold transition ${
                      shapeSubTab === t.id
                        ? 'border-indigo-500 bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                        : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Shape Kind Selector (always accessible) */}
            <div>
              <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Backdrop Card Shape
              </span>
              <div className="grid grid-cols-4 gap-1.5">
                {(
                  [
                    { id: 'none', label: 'None' },
                    { id: 'roundRect', label: 'Rounded' },
                    { id: 'rect', label: 'Rectangle' },
                    { id: 'pill', label: 'Soft Pill' },
                  ] as Array<{ id: ShapeKind; label: string }>
                ).map((k) => (
                  <button
                    key={k.id}
                    type="button"
                    onClick={() => updateShapeFormat({ shapeKind: k.id })}
                    className={`min-h-[40px] rounded-lg border px-2 text-xs font-semibold transition ${
                      shape.shapeKind === k.id
                        ? 'border-indigo-500 bg-indigo-600 text-white'
                        : 'border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
                    }`}
                  >
                    {k.label}
                  </button>
                ))}
              </div>
            </div>

            {shapeSubTab === 'fill-line' && (
              <div className="space-y-4 border-t border-slate-200 pt-3 dark:border-slate-800">
                {/* Fill Mode */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      Fill
                    </span>
                    <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={shape.fill.autoTintFromPalette}
                        onChange={(e) =>
                          updateShapeFormat({
                            fill: {
                              ...shape.fill,
                              autoTintFromPalette: e.target.checked,
                              gradient: {
                                ...shape.fill.gradient,
                                autoTintFromPalette: e.target.checked,
                              },
                            },
                          })
                        }
                        className="accent-indigo-600"
                      />
                      Auto-tint from palette
                    </label>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    {(['none', 'solid', 'gradient'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() =>
                          updateShapeFormat({
                            fill: { ...shape.fill, mode },
                            ...(shape.shapeKind === 'none' && mode !== 'none'
                              ? { shapeKind: 'roundRect' }
                              : {}),
                          })
                        }
                        className={`min-h-[40px] rounded-lg border text-xs font-semibold capitalize ${
                          shape.fill.mode === mode
                            ? 'border-indigo-500 bg-indigo-600 text-white'
                            : 'border-slate-300 text-slate-700 dark:border-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {mode === 'none' ? 'No Fill' : `${mode} Fill`}
                      </button>
                    ))}
                  </div>

                  {shape.fill.mode === 'solid' && (
                    <div className="space-y-2.5 rounded-xl bg-slate-50 p-3 dark:bg-slate-950">
                      {!shape.fill.autoTintFromPalette && (
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-medium">Fill Color</span>
                          <input
                            type="color"
                            aria-label="Shape solid fill color"
                            value={shape.fill.color}
                            onChange={(e) =>
                              updateShapeFormat({
                                fill: {
                                  ...shape.fill,
                                  color: e.target.value.toUpperCase() as HexColor,
                                },
                              })
                            }
                            className="h-9 w-12 cursor-pointer rounded border border-slate-300 bg-transparent"
                          />
                        </div>
                      )}
                      <SliderRow
                        label="Transparency"
                        valueDisplay={`${shape.fill.transparencyPct}%`}
                        min={0}
                        max={95}
                        step={2}
                        value={shape.fill.transparencyPct}
                        onChange={(val) =>
                          updateShapeFormat({
                            fill: { ...shape.fill, transparencyPct: val },
                          })
                        }
                      />
                    </div>
                  )}

                  {shape.fill.mode === 'gradient' && (
                    <div className="space-y-2.5 rounded-xl bg-slate-50 p-3 dark:bg-slate-950">
                      {!shape.fill.autoTintFromPalette && (
                        <div className="flex items-center justify-between gap-3">
                          <label className="flex items-center gap-2 text-xs">
                            <span>Stop 1</span>
                            <input
                              type="color"
                              value={shape.fill.gradient.color1}
                              onChange={(e) =>
                                updateShapeFormat({
                                  fill: {
                                    ...shape.fill,
                                    gradient: {
                                      ...shape.fill.gradient,
                                      color1: e.target.value.toUpperCase() as HexColor,
                                    },
                                  },
                                })
                              }
                              className="h-8 w-10 rounded"
                            />
                          </label>
                          <label className="flex items-center gap-2 text-xs">
                            <span>Stop 2</span>
                            <input
                              type="color"
                              value={shape.fill.gradient.color2}
                              onChange={(e) =>
                                updateShapeFormat({
                                  fill: {
                                    ...shape.fill,
                                    gradient: {
                                      ...shape.fill.gradient,
                                      color2: e.target.value.toUpperCase() as HexColor,
                                    },
                                  },
                                })
                              }
                              className="h-8 w-10 rounded"
                            />
                          </label>
                        </div>
                      )}
                      <SliderRow
                        label="Gradient Angle"
                        valueDisplay={`${shape.fill.gradient.angleDeg}°`}
                        min={0}
                        max={360}
                        step={5}
                        value={shape.fill.gradient.angleDeg}
                        onChange={(val) =>
                          updateShapeFormat({
                            fill: {
                              ...shape.fill,
                              gradient: { ...shape.fill.gradient, angleDeg: val },
                            },
                          })
                        }
                      />
                      <SliderRow
                        label="Stop 1 Transparency"
                        valueDisplay={`${shape.fill.gradient.transparency1Pct}%`}
                        min={0}
                        max={95}
                        step={2}
                        value={shape.fill.gradient.transparency1Pct}
                        onChange={(val) =>
                          updateShapeFormat({
                            fill: {
                              ...shape.fill,
                              gradient: { ...shape.fill.gradient, transparency1Pct: val },
                            },
                          })
                        }
                      />
                      <SliderRow
                        label="Stop 2 Transparency"
                        valueDisplay={`${shape.fill.gradient.transparency2Pct}%`}
                        min={0}
                        max={95}
                        step={2}
                        value={shape.fill.gradient.transparency2Pct}
                        onChange={(val) =>
                          updateShapeFormat({
                            fill: {
                              ...shape.fill,
                              gradient: { ...shape.fill.gradient, transparency2Pct: val },
                            },
                          })
                        }
                      />
                    </div>
                  )}
                </div>

                {/* Border / Line */}
                <div className="space-y-2.5 border-t border-slate-200 pt-3 dark:border-slate-800">
                  <div className="flex items-center justify-between">
                    <label className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={shape.line.enabled}
                        onChange={(e) =>
                          updateShapeFormat({
                            line: { ...shape.line, enabled: e.target.checked },
                          })
                        }
                        className="accent-indigo-600"
                      />
                      Line / Border
                    </label>
                    {shape.line.enabled && (
                      <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={shape.line.autoTintFromPalette}
                          onChange={(e) =>
                            updateShapeFormat({
                              line: {
                                ...shape.line,
                                autoTintFromPalette: e.target.checked,
                              },
                            })
                          }
                          className="accent-indigo-600"
                        />
                        Auto-tint
                      </label>
                    )}
                  </div>

                  {shape.line.enabled && (
                    <div className="space-y-2.5 rounded-xl bg-slate-50 p-3 dark:bg-slate-950">
                      {!shape.line.autoTintFromPalette && (
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-medium">Border Color</span>
                          <input
                            type="color"
                            aria-label="Shape border color"
                            value={shape.line.color}
                            onChange={(e) =>
                              updateShapeFormat({
                                line: {
                                  ...shape.line,
                                  color: e.target.value.toUpperCase() as HexColor,
                                },
                              })
                            }
                            className="h-8 w-12 rounded"
                          />
                        </div>
                      )}
                      <SliderRow
                        label="Width"
                        valueDisplay={`${shape.line.widthPt.toFixed(2)} pt`}
                        min={0.5}
                        max={6}
                        step={0.25}
                        value={shape.line.widthPt}
                        onChange={(val) =>
                          updateShapeFormat({ line: { ...shape.line, widthPt: val } })
                        }
                      />
                      <SliderRow
                        label="Border Transparency"
                        valueDisplay={`${shape.line.transparencyPct}%`}
                        min={0}
                        max={95}
                        step={2}
                        value={shape.line.transparencyPct}
                        onChange={(val) =>
                          updateShapeFormat({
                            line: { ...shape.line, transparencyPct: val },
                          })
                        }
                      />
                      <div>
                        <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Dash Type
                        </span>
                        <div className="grid grid-cols-4 gap-1.5">
                          {(['solid', 'dash', 'dot', 'dashDot'] as LineDashStyle[]).map((d) => (
                            <button
                              key={d}
                              type="button"
                              onClick={() =>
                                updateShapeFormat({
                                  line: { ...shape.line, dashStyle: d },
                                })
                              }
                              className={`min-h-[36px] rounded-lg border text-[11px] font-semibold capitalize ${
                                shape.line.dashStyle === d
                                  ? 'border-indigo-500 bg-indigo-600 text-white'
                                  : 'border-slate-300 dark:border-slate-700'
                              }`}
                            >
                              {d}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {shapeSubTab === 'effects' && (
              <div className="space-y-4 border-t border-slate-200 pt-3 dark:border-slate-800">
                {/* Shadow */}
                <div className="rounded-xl bg-slate-50 p-3 space-y-2.5 dark:bg-slate-950">
                  <label className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={shape.shadow.enabled}
                      onChange={(e) =>
                        updateShapeFormat({
                          shadow: { ...shape.shadow, enabled: e.target.checked },
                        })
                      }
                      className="accent-indigo-600"
                    />
                    Outer Drop Shadow
                  </label>
                  {shape.shadow.enabled && (
                    <>
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium">Shadow Color</span>
                        <input
                          type="color"
                          aria-label="Shape shadow color"
                          value={shape.shadow.color}
                          onChange={(e) =>
                            updateShapeFormat({
                              shadow: {
                                ...shape.shadow,
                                color: e.target.value.toUpperCase() as HexColor,
                              },
                            })
                          }
                          className="h-8 w-12 rounded"
                        />
                      </div>
                      <SliderRow
                        label="Blur"
                        valueDisplay={`${shape.shadow.blurPt} pt`}
                        min={0}
                        max={30}
                        step={1}
                        value={shape.shadow.blurPt}
                        onChange={(val) =>
                          updateShapeFormat({
                            shadow: { ...shape.shadow, blurPt: val },
                          })
                        }
                      />
                      <SliderRow
                        label="Distance"
                        valueDisplay={`${shape.shadow.distancePt} pt`}
                        min={0}
                        max={20}
                        step={1}
                        value={shape.shadow.distancePt}
                        onChange={(val) =>
                          updateShapeFormat({
                            shadow: { ...shape.shadow, distancePt: val },
                          })
                        }
                      />
                      <SliderRow
                        label="Angle"
                        valueDisplay={`${shape.shadow.angleDeg}°`}
                        min={0}
                        max={360}
                        step={15}
                        value={shape.shadow.angleDeg}
                        onChange={(val) =>
                          updateShapeFormat({
                            shadow: { ...shape.shadow, angleDeg: val },
                          })
                        }
                      />
                      <SliderRow
                        label="Transparency"
                        valueDisplay={`${shape.shadow.transparencyPct}%`}
                        min={0}
                        max={90}
                        step={2}
                        value={shape.shadow.transparencyPct}
                        onChange={(val) =>
                          updateShapeFormat({
                            shadow: { ...shape.shadow, transparencyPct: val },
                          })
                        }
                      />
                    </>
                  )}
                </div>

                {/* Shape Glow */}
                <div className="rounded-xl bg-slate-50 p-3 space-y-2.5 dark:bg-slate-950">
                  <div className="flex items-center justify-between">
                    <label className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={shape.glow.enabled}
                        onChange={(e) =>
                          updateShapeFormat({
                            glow: { ...shape.glow, enabled: e.target.checked },
                          })
                        }
                        className="accent-indigo-600"
                      />
                      Card Glow
                    </label>
                    {shape.glow.enabled && (
                      <label className="flex items-center gap-1.5 text-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={shape.glow.autoTintFromPalette}
                          onChange={(e) =>
                            updateShapeFormat({
                              glow: {
                                ...shape.glow,
                                autoTintFromPalette: e.target.checked,
                              },
                            })
                          }
                          className="accent-indigo-600"
                        />
                        Auto-tint
                      </label>
                    )}
                  </div>
                  {shape.glow.enabled && (
                    <>
                      {!shape.glow.autoTintFromPalette && (
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-medium">Card Glow Color</span>
                          <input
                            type="color"
                            aria-label="Card glow color"
                            value={shape.glow.color}
                            onChange={(e) =>
                              updateShapeFormat({
                                glow: {
                                  ...shape.glow,
                                  color: e.target.value.toUpperCase() as HexColor,
                                },
                              })
                            }
                            className="h-8 w-12 rounded"
                          />
                        </div>
                      )}
                      <SliderRow
                        label="Glow Size"
                        valueDisplay={`${shape.glow.sizePt} pt`}
                        min={2}
                        max={28}
                        step={1}
                        value={shape.glow.sizePt}
                        onChange={(val) =>
                          updateShapeFormat({ glow: { ...shape.glow, sizePt: val } })
                        }
                      />
                      <SliderRow
                        label="Glow Transparency"
                        valueDisplay={`${shape.glow.transparencyPct}%`}
                        min={0}
                        max={90}
                        step={2}
                        value={shape.glow.transparencyPct}
                        onChange={(val) =>
                          updateShapeFormat({
                            glow: { ...shape.glow, transparencyPct: val },
                          })
                        }
                      />
                    </>
                  )}
                </div>

                {/* Soft Edges & Frosted Blur */}
                <div className="rounded-xl bg-slate-50 p-3 space-y-2.5 dark:bg-slate-950">
                  <SliderRow
                    label="Soft Edges (OOXML)"
                    valueDisplay={`${shape.softEdgePt} pt`}
                    min={0}
                    max={24}
                    step={1}
                    value={shape.softEdgePt}
                    onChange={(val) => updateShapeFormat({ softEdgePt: val })}
                  />
                  <SliderRow
                    label="Preview Backdrop Blur"
                    valueDisplay={`${shape.backdropBlurPx} px`}
                    min={0}
                    max={24}
                    step={1}
                    value={shape.backdropBlurPx}
                    onChange={(val) => updateShapeFormat({ backdropBlurPx: val })}
                  />
                </div>
              </div>
            )}

            {shapeSubTab === 'size-card' && (
              <div className="space-y-3 border-t border-slate-200 pt-3 dark:border-slate-800">
                <label className="flex min-h-[44px] items-center justify-between gap-2 rounded-xl border border-slate-200 px-3 text-xs font-medium dark:border-slate-800 cursor-pointer">
                  <span>Auto-enable frosted card on busy background photos</span>
                  <input
                    type="checkbox"
                    checked={shape.autoEnableOnBusyBg}
                    onChange={(e) =>
                      updateShapeFormat({ autoEnableOnBusyBg: e.target.checked })
                    }
                    className="accent-indigo-600 h-4 w-4"
                  />
                </label>
                <SliderRow
                  label="Corner Radius"
                  valueDisplay={shape.cornerRadius.toFixed(2)}
                  min={0}
                  max={0.5}
                  step={0.02}
                  value={shape.cornerRadius}
                  onChange={(val) => updateShapeFormat({ cornerRadius: val })}
                />
                <SliderRow
                  label="Horizontal Inset"
                  valueDisplay={`${shape.paddingIn.left.toFixed(2)} in`}
                  min={0}
                  max={1.5}
                  step={0.05}
                  value={shape.paddingIn.left}
                  onChange={(val) =>
                    updateShapeFormat({
                      paddingIn: { ...shape.paddingIn, left: val, right: val },
                    })
                  }
                />
                <SliderRow
                  label="Vertical Inset"
                  valueDisplay={`${shape.paddingIn.top.toFixed(2)} in`}
                  min={0}
                  max={1.2}
                  step={0.05}
                  value={shape.paddingIn.top}
                  onChange={(val) =>
                    updateShapeFormat({
                      paddingIn: { ...shape.paddingIn, top: val, bottom: val },
                    })
                  }
                />
              </div>
            )}
          </div>
        )}

        {/* ==================== TEXT OPTIONS ==================== */}
        {primaryTab === 'text' && (
          <div className="space-y-4">
            {/* Target Role Switcher: Heading | Lyrics | Cue */}
            <div>
              <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Target Text Element
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'heading', label: 'Headings' },
                    { id: 'lyrics', label: 'Lyrics' },
                    { id: 'cue', label: 'Section Cues' },
                  ] as Array<{ id: TextRoleKey; label: string }>
                ).map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setTextRole(r.id)}
                    className={`min-h-[40px] rounded-xl border text-xs font-bold transition ${
                      textRole === r.id
                        ? 'border-indigo-500 bg-indigo-600 text-white'
                        : 'border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Text Option Sub-tabs: Fill & Outline | Text Effects | Text Box */}
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'fill-outline', label: 'Fill & Outline' },
                  { id: 'effects', label: 'Text Effects' },
                  { id: 'textbox', label: 'Text Box' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTextSubTab(t.id)}
                  className={`min-h-[40px] rounded-xl border text-xs font-semibold transition ${
                    textSubTab === t.id
                      ? 'border-indigo-500 bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                      : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {textSubTab === 'fill-outline' && (
              <div className="space-y-4 border-t border-slate-200 pt-3 dark:border-slate-800">
                {/* Text Fill */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      Text Fill
                    </span>
                    <label className="flex items-center gap-1.5 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={activeRoleOpts.fill.autoTintFromPalette}
                        onChange={(e) =>
                          patchRole({
                            fill: {
                              ...activeRoleOpts.fill,
                              autoTintFromPalette: e.target.checked,
                              gradient: {
                                ...activeRoleOpts.fill.gradient,
                                autoTintFromPalette: e.target.checked,
                              },
                            },
                          })
                        }
                        className="accent-indigo-600"
                      />
                      Auto-tint from palette
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    {(['solid', 'gradient'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() =>
                          patchRole({ fill: { ...activeRoleOpts.fill, mode } })
                        }
                        className={`min-h-[40px] rounded-lg border text-xs font-semibold capitalize ${
                          activeRoleOpts.fill.mode === mode
                            ? 'border-indigo-500 bg-indigo-600 text-white'
                            : 'border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        {mode} Fill
                      </button>
                    ))}
                  </div>

                  {activeRoleOpts.fill.mode === 'solid' ? (
                    <div className="space-y-2.5 rounded-xl bg-slate-50 p-3 dark:bg-slate-950">
                      {!activeRoleOpts.fill.autoTintFromPalette && (
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-medium">Text Color</span>
                          <input
                            type="color"
                            value={activeRoleOpts.fill.color}
                            onChange={(e) =>
                              patchRole({
                                fill: {
                                  ...activeRoleOpts.fill,
                                  color: e.target.value.toUpperCase() as HexColor,
                                },
                              })
                            }
                            className="h-8 w-12 rounded"
                          />
                        </div>
                      )}
                      <SliderRow
                        label="Text Transparency"
                        valueDisplay={`${activeRoleOpts.fill.transparencyPct}%`}
                        min={0}
                        max={75}
                        step={2}
                        value={activeRoleOpts.fill.transparencyPct}
                        onChange={(val) =>
                          patchRole({
                            fill: { ...activeRoleOpts.fill, transparencyPct: val },
                          })
                        }
                      />
                    </div>
                  ) : (
                    <div className="space-y-2.5 rounded-xl bg-slate-50 p-3 dark:bg-slate-950">
                      {!activeRoleOpts.fill.autoTintFromPalette && (
                        <div className="flex items-center justify-between gap-3">
                          <label className="flex items-center gap-2 text-xs">
                            <span>Top / Start</span>
                            <input
                              type="color"
                              value={activeRoleOpts.fill.gradient.color1}
                              onChange={(e) =>
                                patchRole({
                                  fill: {
                                    ...activeRoleOpts.fill,
                                    gradient: {
                                      ...activeRoleOpts.fill.gradient,
                                      color1: e.target.value.toUpperCase() as HexColor,
                                    },
                                  },
                                })
                              }
                              className="h-8 w-10 rounded"
                            />
                          </label>
                          <label className="flex items-center gap-2 text-xs">
                            <span>Bottom / End</span>
                            <input
                              type="color"
                              value={activeRoleOpts.fill.gradient.color2}
                              onChange={(e) =>
                                patchRole({
                                  fill: {
                                    ...activeRoleOpts.fill,
                                    gradient: {
                                      ...activeRoleOpts.fill.gradient,
                                      color2: e.target.value.toUpperCase() as HexColor,
                                    },
                                  },
                                })
                              }
                              className="h-8 w-10 rounded"
                            />
                          </label>
                        </div>
                      )}
                      <SliderRow
                        label="Gradient Angle"
                        valueDisplay={`${activeRoleOpts.fill.gradient.angleDeg}°`}
                        min={0}
                        max={360}
                        step={5}
                        value={activeRoleOpts.fill.gradient.angleDeg}
                        onChange={(val) =>
                          patchRole({
                            fill: {
                              ...activeRoleOpts.fill,
                              gradient: {
                                ...activeRoleOpts.fill.gradient,
                                angleDeg: val,
                              },
                            },
                          })
                        }
                      />
                    </div>
                  )}
                </div>

                {/* Text Outline */}
                <div className="space-y-2.5 border-t border-slate-200 pt-3 dark:border-slate-800">
                  <div className="flex items-center justify-between">
                    <label className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={activeRoleOpts.outline.enabled}
                        onChange={(e) =>
                          patchRole({
                            outline: {
                              ...activeRoleOpts.outline,
                              enabled: e.target.checked,
                            },
                          })
                        }
                        className="accent-indigo-600"
                      />
                      Text Outline
                    </label>
                    {activeRoleOpts.outline.enabled && (
                      <label className="flex items-center gap-1.5 text-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={activeRoleOpts.outline.autoTintFromPalette}
                          onChange={(e) =>
                            patchRole({
                              outline: {
                                ...activeRoleOpts.outline,
                                autoTintFromPalette: e.target.checked,
                              },
                            })
                          }
                          className="accent-indigo-600"
                        />
                        Auto-tint
                      </label>
                    )}
                  </div>
                  {activeRoleOpts.outline.enabled && (
                    <div className="space-y-2.5 rounded-xl bg-slate-50 p-3 dark:bg-slate-950">
                      {!activeRoleOpts.outline.autoTintFromPalette && (
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-medium">Outline Color</span>
                          <input
                            type="color"
                            value={activeRoleOpts.outline.color}
                            onChange={(e) =>
                              patchRole({
                                outline: {
                                  ...activeRoleOpts.outline,
                                  color: e.target.value.toUpperCase() as HexColor,
                                },
                              })
                            }
                            className="h-8 w-12 rounded"
                          />
                        </div>
                      )}
                      <SliderRow
                        label="Outline Width"
                        valueDisplay={`${activeRoleOpts.outline.widthPt.toFixed(2)} pt`}
                        min={0.25}
                        max={4}
                        step={0.25}
                        value={activeRoleOpts.outline.widthPt}
                        onChange={(val) =>
                          patchRole({
                            outline: { ...activeRoleOpts.outline, widthPt: val },
                          })
                        }
                      />
                      <SliderRow
                        label="Outline Transparency"
                        valueDisplay={`${activeRoleOpts.outline.transparencyPct}%`}
                        min={0}
                        max={85}
                        step={2}
                        value={activeRoleOpts.outline.transparencyPct}
                        onChange={(val) =>
                          patchRole({
                            outline: {
                              ...activeRoleOpts.outline,
                              transparencyPct: val,
                            },
                          })
                        }
                      />
                    </div>
                  )}
                </div>
              </div>
            )}

            {textSubTab === 'effects' && (
              <div className="space-y-4 border-t border-slate-200 pt-3 dark:border-slate-800">
                {/* Text Shadow */}
                <div className="rounded-xl bg-slate-50 p-3 space-y-2.5 dark:bg-slate-950">
                  <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={activeRoleOpts.shadow.enabled}
                      onChange={(e) =>
                        patchRole({
                          shadow: { ...activeRoleOpts.shadow, enabled: e.target.checked },
                        })
                      }
                      className="accent-indigo-600"
                    />
                    Text Shadow
                  </label>
                  {activeRoleOpts.shadow.enabled && (
                    <>
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium">Shadow Color</span>
                        <input
                          type="color"
                          aria-label="Text shadow color"
                          value={activeRoleOpts.shadow.color}
                          onChange={(e) =>
                            patchRole({
                              shadow: {
                                ...activeRoleOpts.shadow,
                                color: e.target.value.toUpperCase() as HexColor,
                              },
                            })
                          }
                          className="h-8 w-12 rounded"
                        />
                      </div>
                      <SliderRow
                        label="Blur"
                        valueDisplay={`${activeRoleOpts.shadow.blurPt} pt`}
                        min={0}
                        max={24}
                        step={1}
                        value={activeRoleOpts.shadow.blurPt}
                        onChange={(val) =>
                          patchRole({ shadow: { ...activeRoleOpts.shadow, blurPt: val } })
                        }
                      />
                      <SliderRow
                        label="Distance"
                        valueDisplay={`${activeRoleOpts.shadow.distancePt} pt`}
                        min={0}
                        max={16}
                        step={1}
                        value={activeRoleOpts.shadow.distancePt}
                        onChange={(val) =>
                          patchRole({
                            shadow: { ...activeRoleOpts.shadow, distancePt: val },
                          })
                        }
                      />
                      <SliderRow
                        label="Angle"
                        valueDisplay={`${activeRoleOpts.shadow.angleDeg}°`}
                        min={0}
                        max={360}
                        step={15}
                        value={activeRoleOpts.shadow.angleDeg}
                        onChange={(val) =>
                          patchRole({
                            shadow: { ...activeRoleOpts.shadow, angleDeg: val },
                          })
                        }
                      />
                      <SliderRow
                        label="Transparency"
                        valueDisplay={`${activeRoleOpts.shadow.transparencyPct}%`}
                        min={0}
                        max={90}
                        step={2}
                        value={activeRoleOpts.shadow.transparencyPct}
                        onChange={(val) =>
                          patchRole({
                            shadow: { ...activeRoleOpts.shadow, transparencyPct: val },
                          })
                        }
                      />
                    </>
                  )}
                </div>

                {/* Text Glow */}
                <div className="rounded-xl bg-slate-50 p-3 space-y-2.5 dark:bg-slate-950">
                  <div className="flex items-center justify-between">
                    <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={activeRoleOpts.glow.enabled}
                        onChange={(e) =>
                          patchRole({
                            glow: { ...activeRoleOpts.glow, enabled: e.target.checked },
                          })
                        }
                        className="accent-indigo-600"
                      />
                      Text Glow
                    </label>
                    {activeRoleOpts.glow.enabled && (
                      <label className="flex items-center gap-1.5 text-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={activeRoleOpts.glow.autoTintFromPalette}
                          onChange={(e) =>
                            patchRole({
                              glow: {
                                ...activeRoleOpts.glow,
                                autoTintFromPalette: e.target.checked,
                              },
                            })
                          }
                          className="accent-indigo-600"
                        />
                        Auto-tint
                      </label>
                    )}
                  </div>
                  {activeRoleOpts.glow.enabled && (
                    <>
                      {!activeRoleOpts.glow.autoTintFromPalette && (
                        <div className="flex items-center justify-between">
                          <span className="text-xs">Glow Color</span>
                          <input
                            type="color"
                            value={activeRoleOpts.glow.color}
                            onChange={(e) =>
                              patchRole({
                                glow: {
                                  ...activeRoleOpts.glow,
                                  color: e.target.value.toUpperCase() as HexColor,
                                },
                              })
                            }
                            className="h-8 w-12 rounded"
                          />
                        </div>
                      )}
                      <SliderRow
                        label="Glow Size"
                        valueDisplay={`${activeRoleOpts.glow.sizePt} pt`}
                        min={2}
                        max={24}
                        step={1}
                        value={activeRoleOpts.glow.sizePt}
                        onChange={(val) =>
                          patchRole({ glow: { ...activeRoleOpts.glow, sizePt: val } })
                        }
                      />
                      <SliderRow
                        label="Glow Transparency"
                        valueDisplay={`${activeRoleOpts.glow.transparencyPct}%`}
                        min={0}
                        max={90}
                        step={2}
                        value={activeRoleOpts.glow.transparencyPct}
                        onChange={(val) =>
                          patchRole({
                            glow: { ...activeRoleOpts.glow, transparencyPct: val },
                          })
                        }
                      />
                    </>
                  )}
                </div>

                {/* Text Reflection */}
                <div className="rounded-xl bg-slate-50 p-3 space-y-2.5 dark:bg-slate-950">
                  <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={activeRoleOpts.reflection.enabled}
                      onChange={(e) =>
                        patchRole({
                          reflection: {
                            ...activeRoleOpts.reflection,
                            enabled: e.target.checked,
                          },
                        })
                      }
                      className="accent-indigo-600"
                    />
                    Mirror Reflection (Headings & OOXML)
                  </label>
                  {activeRoleOpts.reflection.enabled && (
                    <>
                      <SliderRow
                        label="Reflection Opacity"
                        valueDisplay={`${activeRoleOpts.reflection.startOpacityPct}%`}
                        min={10}
                        max={75}
                        step={5}
                        value={activeRoleOpts.reflection.startOpacityPct}
                        onChange={(val) =>
                          patchRole({
                            reflection: {
                              ...activeRoleOpts.reflection,
                              startOpacityPct: val,
                            },
                          })
                        }
                      />
                      <SliderRow
                        label="Reflection Size"
                        valueDisplay={`${activeRoleOpts.reflection.endPositionPct}%`}
                        min={15}
                        max={80}
                        step={5}
                        value={activeRoleOpts.reflection.endPositionPct}
                        onChange={(val) =>
                          patchRole({
                            reflection: {
                              ...activeRoleOpts.reflection,
                              endPositionPct: val,
                            },
                          })
                        }
                      />
                      <SliderRow
                        label="Reflection Blur"
                        valueDisplay={`${activeRoleOpts.reflection.blurPt} pt`}
                        min={0}
                        max={12}
                        step={1}
                        value={activeRoleOpts.reflection.blurPt}
                        onChange={(val) =>
                          patchRole({
                            reflection: {
                              ...activeRoleOpts.reflection,
                              blurPt: val,
                            },
                          })
                        }
                      />
                      <SliderRow
                        label="Reflection Distance"
                        valueDisplay={`${activeRoleOpts.reflection.distancePt} pt`}
                        min={0}
                        max={12}
                        step={1}
                        value={activeRoleOpts.reflection.distancePt}
                        onChange={(val) =>
                          patchRole({
                            reflection: {
                              ...activeRoleOpts.reflection,
                              distancePt: val,
                            },
                          })
                        }
                      />
                    </>
                  )}
                </div>
              </div>
            )}

            {textSubTab === 'textbox' && (
              <div className="space-y-4 border-t border-slate-200 pt-3 dark:border-slate-800">
                {/* Font Style Toggles */}
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      patchRole({
                        textBox: {
                          ...activeRoleOpts.textBox,
                          bold: !activeRoleOpts.textBox.bold,
                        },
                      })
                    }
                    className={`min-h-[42px] rounded-lg border text-xs font-bold ${
                      activeRoleOpts.textBox.bold
                        ? 'border-indigo-500 bg-indigo-600 text-white'
                        : 'border-slate-300 dark:border-slate-700'
                    }`}
                  >
                    Bold
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      patchRole({
                        textBox: {
                          ...activeRoleOpts.textBox,
                          italic: !activeRoleOpts.textBox.italic,
                        },
                      })
                    }
                    className={`min-h-[42px] rounded-lg border text-xs italic font-semibold ${
                      activeRoleOpts.textBox.italic
                        ? 'border-indigo-500 bg-indigo-600 text-white'
                        : 'border-slate-300 dark:border-slate-700'
                    }`}
                  >
                    Italic
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      patchRole({
                        textBox: {
                          ...activeRoleOpts.textBox,
                          allCaps: !activeRoleOpts.textBox.allCaps,
                        },
                      })
                    }
                    className={`min-h-[42px] rounded-lg border text-xs font-bold tracking-wider ${
                      activeRoleOpts.textBox.allCaps
                        ? 'border-indigo-500 bg-indigo-600 text-white'
                        : 'border-slate-300 dark:border-slate-700'
                    }`}
                  >
                    ALL CAPS
                  </button>
                </div>

                {/* Horizontal & Vertical Alignment */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Horizontal Align
                    </span>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          { id: 'left', icon: AlignLeft },
                          { id: 'center', icon: AlignCenter },
                          { id: 'right', icon: AlignRight },
                        ] as Array<{ id: TextHorizontalAlign; icon: typeof AlignCenter }>
                      ).map((al) => {
                        const Icon = al.icon;
                        return (
                          <button
                            key={al.id}
                            type="button"
                            aria-label={`Align ${al.id}`}
                            onClick={() =>
                              patchRole({
                                textBox: { ...activeRoleOpts.textBox, align: al.id },
                              })
                            }
                            className={`flex min-h-[40px] items-center justify-center rounded-lg border ${
                              activeRoleOpts.textBox.align === al.id
                                ? 'border-indigo-500 bg-indigo-600 text-white'
                                : 'border-slate-300 dark:border-slate-700'
                            }`}
                          >
                            <Icon className="h-4 w-4" aria-hidden="true" />
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Vertical Anchor
                    </span>
                    <div className="grid grid-cols-3 gap-1">
                      {(['top', 'middle', 'bottom'] as TextVerticalAlign[]).map((va) => (
                        <button
                          key={va}
                          type="button"
                          onClick={() =>
                            patchRole({
                              textBox: { ...activeRoleOpts.textBox, valign: va },
                            })
                          }
                          className={`min-h-[40px] rounded-lg border text-[11px] font-semibold capitalize ${
                            activeRoleOpts.textBox.valign === va
                              ? 'border-indigo-500 bg-indigo-600 text-white'
                              : 'border-slate-300 dark:border-slate-700'
                          }`}
                        >
                          {va}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <SliderRow
                  label="Letter Spacing"
                  valueDisplay={`${activeRoleOpts.textBox.letterSpacingPt.toFixed(1)} pt`}
                  min={-1}
                  max={10}
                  step={0.5}
                  value={activeRoleOpts.textBox.letterSpacingPt}
                  onChange={(val) =>
                    patchRole({
                      textBox: { ...activeRoleOpts.textBox, letterSpacingPt: val },
                    })
                  }
                />

                <SliderRow
                  label="Line Spacing"
                  valueDisplay={`${activeRoleOpts.textBox.lineSpacingMultiple.toFixed(2)}×`}
                  min={1.0}
                  max={1.8}
                  step={0.04}
                  value={activeRoleOpts.textBox.lineSpacingMultiple}
                  onChange={(val) =>
                    patchRole({
                      textBox: { ...activeRoleOpts.textBox, lineSpacingMultiple: val },
                    })
                  }
                />

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 border-t border-slate-200 pt-3 dark:border-slate-800">
                  <SliderRow
                    label="Left / Right Margin"
                    valueDisplay={`${activeRoleOpts.textBox.marginIn.left.toFixed(2)} in`}
                    min={0}
                    max={0.6}
                    step={0.02}
                    value={activeRoleOpts.textBox.marginIn.left}
                    onChange={(val) =>
                      patchRole({
                        textBox: {
                          ...activeRoleOpts.textBox,
                          marginIn: {
                            ...activeRoleOpts.textBox.marginIn,
                            left: val,
                            right: val,
                          },
                        },
                      })
                    }
                  />
                  <SliderRow
                    label="Top / Bottom Margin"
                    valueDisplay={`${activeRoleOpts.textBox.marginIn.top.toFixed(2)} in`}
                    min={0}
                    max={0.6}
                    step={0.02}
                    value={activeRoleOpts.textBox.marginIn.top}
                    onChange={(val) =>
                      patchRole({
                        textBox: {
                          ...activeRoleOpts.textBox,
                          marginIn: {
                            ...activeRoleOpts.textBox.marginIn,
                            top: val,
                            bottom: val,
                          },
                        },
                      })
                    }
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
