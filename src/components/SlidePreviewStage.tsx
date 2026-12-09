import {
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Eye,
  Monitor,
  Move,
  Presentation,
  ShieldCheck,
} from 'lucide-react';
import type {
  BackgroundAsset,
  ColorBlindMode,
  HexColor,
  OverlayImageItem,
  ShapeFormatOptions,
  Slide,
  SlideFormatProfile,
  Song,
  TextRoleFormatOptions,
} from '@/types';
import {
  DEFAULT_FORMAT_PROFILE,
  assessSlideReadability,
  hexToRgb,
  resolveEffectiveFormatProfile,
  simulateColorBlindness,
  simulatePaletteColorBlindness,
} from '@/color';
import {
  type BoxResizeHandle,
  buildProceduralCssBackground,
  computeResizedBoxRect,
} from '@/backgrounds';
import {
  getActiveOverlaysForSlide,
  resolveBackdropCardBounds,
  resolveSlideRoleBounds,
  resolveSongVisual,
} from '@/pptx';
import { useAppStore } from '@/store';

export interface SlidePreviewStageProps {
  song: Song | null;
  songIndex: number;
  slide: Slide | null;
}

type DragTarget =
  | {
      kind: 'overlay-move';
      id: string;
      startClientX: number;
      startClientY: number;
      origX: number;
      origY: number;
      wIn: number;
      hIn: number;
    }
  | {
      kind: 'overlay-resize';
      id: string;
      name: string;
      handle: BoxResizeHandle;
      startClientX: number;
      startClientY: number;
      origX: number;
      origY: number;
      origW: number;
      origH: number;
      lockAspectRatio: boolean;
      aspectRatio: number;
    }
  | {
      kind: 'text-move';
      role: 'heading' | 'lyrics' | 'cue';
      startClientX: number;
      startClientY: number;
      origX: number;
      origY: number;
      wIn: number;
      hIn: number;
    }
  | {
      kind: 'text-resize';
      role: 'heading' | 'lyrics' | 'cue';
      handle: BoxResizeHandle;
      startClientX: number;
      startClientY: number;
      origX: number;
      origY: number;
      origW: number;
      origH: number;
    };

const RESIZE_HANDLES: Array<{
  handle: BoxResizeHandle;
  positionClass: string;
  cursorClass: string;
  label: string;
}> = [
  { handle: 'nw', positionClass: '-top-1.5 -left-1.5 h-3.5 w-3.5 rounded-full', cursorClass: 'cursor-nwse-resize', label: 'top-left' },
  { handle: 'n', positionClass: '-top-1.5 left-1/2 -translate-x-1/2 h-2.5 w-5 rounded-full', cursorClass: 'cursor-ns-resize', label: 'top' },
  { handle: 'ne', positionClass: '-top-1.5 -right-1.5 h-3.5 w-3.5 rounded-full', cursorClass: 'cursor-nesw-resize', label: 'top-right' },
  { handle: 'e', positionClass: 'top-1/2 -right-1.5 -translate-y-1/2 h-5 w-2.5 rounded-full', cursorClass: 'cursor-ew-resize', label: 'right' },
  { handle: 'se', positionClass: '-bottom-1.5 -right-1.5 h-3.5 w-3.5 rounded-full', cursorClass: 'cursor-nwse-resize', label: 'bottom-right' },
  { handle: 's', positionClass: '-bottom-1.5 left-1/2 -translate-x-1/2 h-2.5 w-5 rounded-full', cursorClass: 'cursor-ns-resize', label: 'bottom' },
  { handle: 'sw', positionClass: '-bottom-1.5 -left-1.5 h-3.5 w-3.5 rounded-full', cursorClass: 'cursor-nesw-resize', label: 'bottom-left' },
  { handle: 'w', positionClass: 'top-1/2 -left-1.5 -translate-y-1/2 h-5 w-2.5 rounded-full', cursorClass: 'cursor-ew-resize', label: 'left' },
];

function hexWithTransparency(
  hex: HexColor,
  transparencyPct: number,
  cbMode: ColorBlindMode,
): string {
  const sim = simulateColorBlindness(hex, cbMode);
  const rgb = hexToRgb(sim);
  const alpha = Math.min(1, Math.max(0, (100 - transparencyPct) / 100));
  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha.toFixed(3)})`;
}

function buildTextRoleStyles(
  role: TextRoleFormatOptions,
  ptScale: number,
  cbMode: ColorBlindMode,
  needsFallbackOutline: boolean,
  fallbackOutlineHex: HexColor,
): {
  wrapperStyle: CSSProperties;
  textStyle: CSSProperties;
  isGradient: boolean;
} {
  const shadows: string[] = [];
  if (role.shadow.enabled) {
    const rad = (role.shadow.angleDeg * Math.PI) / 180;
    const dist = Math.max(1, role.shadow.distancePt * ptScale);
    const dx = Math.cos(rad) * dist;
    const dy = Math.sin(rad) * dist;
    const blur = Math.max(2, role.shadow.blurPt * ptScale);
    shadows.push(
      `${dx.toFixed(1)}px ${dy.toFixed(1)}px ${blur.toFixed(1)}px ${hexWithTransparency(
        role.shadow.color,
        role.shadow.transparencyPct,
        cbMode,
      )}`,
    );
  }
  if (role.glow.enabled && role.glow.sizePt > 0) {
    const glowBlur = Math.max(3, role.glow.sizePt * ptScale * 1.35);
    shadows.push(
      `0 0 ${glowBlur.toFixed(1)}px ${hexWithTransparency(
        role.glow.color,
        role.glow.transparencyPct,
        cbMode,
      )}`,
    );
  }

  const isGradient = role.fill.mode === 'gradient';
  const outlineWidth = role.outline.enabled
    ? Math.max(0.5, role.outline.widthPt * ptScale)
    : needsFallbackOutline
      ? Math.max(0.5, 0.8 * ptScale)
      : 0;
  const outlineColor = role.outline.enabled
    ? hexWithTransparency(role.outline.color, role.outline.transparencyPct, cbMode)
    : simulateColorBlindness(fallbackOutlineHex, cbMode);

  const wrapperStyle: CSSProperties = {
    textAlign: role.textBox.align,
    filter:
      isGradient && shadows.length > 0
        ? shadows.map((s) => `drop-shadow(${s})`).join(' ')
        : undefined,
  };

  const textStyle: CSSProperties = {
    fontWeight: role.textBox.bold ? 700 : 400,
    fontStyle: role.textBox.italic ? 'italic' : 'normal',
    textTransform: role.textBox.allCaps ? 'uppercase' : 'none',
    letterSpacing: `${(role.textBox.letterSpacingPt * ptScale).toFixed(2)}px`,
    lineHeight: role.textBox.lineSpacingMultiple,
    WebkitTextStroke:
      outlineWidth > 0 ? `${outlineWidth.toFixed(2)}px ${outlineColor}` : undefined,
  };

  if (isGradient) {
    const c1 = hexWithTransparency(
      role.fill.gradient.color1,
      role.fill.gradient.transparency1Pct,
      cbMode,
    );
    const c2 = hexWithTransparency(
      role.fill.gradient.color2,
      role.fill.gradient.transparency2Pct,
      cbMode,
    );
    const cssAngle = (role.fill.gradient.angleDeg + 90) % 360;
    textStyle.backgroundImage = `linear-gradient(${cssAngle}deg, ${c1}, ${c2})`;
    textStyle.WebkitBackgroundClip = 'text';
    textStyle.backgroundClip = 'text';
    textStyle.color = 'transparent';
  } else {
    textStyle.color = hexWithTransparency(
      role.fill.color,
      role.fill.transparencyPct,
      cbMode,
    );
    if (shadows.length > 0) {
      textStyle.textShadow = shadows.join(', ');
    }
  }

  return { wrapperStyle, textStyle, isGradient };
}

function buildCardCss(
  shape: ShapeFormatOptions,
  ptScale: number,
  cbMode: ColorBlindMode,
): CSSProperties {
  const style: CSSProperties = {
    borderRadius:
      shape.shapeKind === 'pill'
        ? '9999px'
        : shape.shapeKind === 'rect'
          ? '0px'
          : `${Math.round(shape.cornerRadius * 72 * ptScale)}px`,
    backdropFilter:
      shape.backdropBlurPx > 0 ? `blur(${shape.backdropBlurPx}px)` : undefined,
    WebkitBackdropFilter:
      shape.backdropBlurPx > 0 ? `blur(${shape.backdropBlurPx}px)` : undefined,
  };

  if (shape.fill.mode === 'none') {
    style.background = 'transparent';
  } else if (shape.fill.mode === 'gradient') {
    const c1 = hexWithTransparency(
      shape.fill.gradient.color1,
      shape.fill.gradient.transparency1Pct,
      cbMode,
    );
    const c2 = hexWithTransparency(
      shape.fill.gradient.color2,
      shape.fill.gradient.transparency2Pct,
      cbMode,
    );
    const cssAngle = (shape.fill.gradient.angleDeg + 90) % 360;
    style.backgroundImage = `linear-gradient(${cssAngle}deg, ${c1}, ${c2})`;
  } else {
    style.backgroundColor = hexWithTransparency(
      shape.fill.color,
      shape.fill.transparencyPct,
      cbMode,
    );
  }

  if (shape.line.enabled && shape.line.widthPt > 0) {
    const borderCssStyle =
      shape.line.dashStyle === 'dash' || shape.line.dashStyle === 'dashDot'
        ? 'dashed'
        : shape.line.dashStyle === 'dot'
          ? 'dotted'
          : 'solid';
    style.border = `${Math.max(1, shape.line.widthPt * ptScale).toFixed(1)}px ${borderCssStyle} ${hexWithTransparency(
      shape.line.color,
      shape.line.transparencyPct,
      cbMode,
    )}`;
  }

  const boxShadows: string[] = [];
  if (shape.shadow.enabled) {
    const rad = (shape.shadow.angleDeg * Math.PI) / 180;
    const dist = Math.max(1, shape.shadow.distancePt * ptScale);
    const dx = Math.cos(rad) * dist;
    const dy = Math.sin(rad) * dist;
    const blur = Math.max(2, shape.shadow.blurPt * ptScale);
    boxShadows.push(
      `${dx.toFixed(1)}px ${dy.toFixed(1)}px ${blur.toFixed(1)}px ${hexWithTransparency(
        shape.shadow.color,
        shape.shadow.transparencyPct,
        cbMode,
      )}`,
    );
  }
  if (shape.glow.enabled && shape.glow.sizePt > 0) {
    const gBlur = Math.max(3, shape.glow.sizePt * ptScale * 1.4);
    boxShadows.push(
      `0 0 ${gBlur.toFixed(1)}px ${hexWithTransparency(
        shape.glow.color,
        shape.glow.transparencyPct,
        cbMode,
      )}`,
    );
  }
  if (boxShadows.length > 0) {
    style.boxShadow = boxShadows.join(', ');
  }

  if (shape.softEdgePt > 0) {
    const fadePct = Math.min(24, Math.max(4, Math.round(shape.softEdgePt * 1.2)));
    style.maskImage = `radial-gradient(ellipse at center, black ${100 - fadePct}%, transparent 100%)`;
    style.WebkitMaskImage = style.maskImage;
  }

  return style;
}

export function SlidePreviewStage({
  song,
  songIndex,
  slide,
}: SlidePreviewStageProps) {
  const service = useAppStore((s) => s.service);
  const backgrounds = useAppStore((s) => s.backgrounds);
  const selectedOverlayId = useAppStore((s) => s.selectedOverlayId);
  const moveModeEnabled = useAppStore((s) => s.moveModeEnabled);
  const selectOverlay = useAppStore((s) => s.selectOverlay);
  const setMoveModeEnabled = useAppStore((s) => s.setMoveModeEnabled);
  const updateOverlayImage = useAppStore((s) => s.updateOverlayImage);
  const updateTextPositioning = useAppStore((s) => s.updateTextPositioning);
  const setMasterPalette = useAppStore((s) => s.setMasterPalette);
  const selectSlide = useAppStore((s) => s.selectSlide);
  const selectSong = useAppStore((s) => s.selectSong);

  const [previewServiceTitle, setPreviewServiceTitle] = useState(false);
  const [stageWidthPx, setStageWidthPx] = useState(640);
  const [selectedTextRole, setSelectedTextRole] = useState<'heading' | 'lyrics' | 'cue' | null>(null);
  const [activeDragReadout, setActiveDragReadout] = useState<string | null>(null);
  const [snapGuideX, setSnapGuideX] = useState(false);
  const [snapGuideY, setSnapGuideY] = useState(false);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<DragTarget | null>(null);

  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const obs = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0) {
          setStageWidthPx(entry.contentRect.width);
        }
      }
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const backgroundsById = useMemo(() => {
    const map: Record<string, BackgroundAsset> = {};
    for (const bg of backgrounds) {
      map[bg.id] = bg;
    }
    return map;
  }, [backgrounds]);

  const cbMode = service.masterPalette.colorBlindPreview;
  const baseProfile: SlideFormatProfile =
    service.formatProfile ?? DEFAULT_FORMAT_PROFILE;

  const resolved = useMemo(() => {
    if (!song || previewServiceTitle) {
      const rawPalette = service.masterPalette.palette;
      const { assessment, textColors } = assessSlideReadability({
        backgroundHex: rawPalette.dominant.hex,
        brightZoneHex: rawPalette.secondary.hex,
        busyness: 0.08,
        palette: rawPalette,
        baseOverlayOpacity: service.layout.baseOverlayOpacity,
        projectorMode: service.masterPalette.projectorMode,
      });
      const format = resolveEffectiveFormatProfile(baseProfile, rawPalette, textColors);
      const simPalette = simulatePaletteColorBlindness(rawPalette, cbMode);
      return {
        palette: simPalette,
        pattern: 'radial-glow' as const,
        backgroundAsset: undefined as BackgroundAsset | undefined,
        readability: {
          ...assessment,
          overlayColorHex: simulateColorBlindness(assessment.overlayColorHex, cbMode),
        },
        format,
      };
    }

    const vis = resolveSongVisual({
      song,
      songIndex: Math.max(0, songIndex),
      service,
      backgroundsById,
      skipRasterize: true,
    });

    const overrideAsset = slide?.backgroundOverrideId
      ? backgroundsById[slide.backgroundOverrideId]
      : undefined;
    const activeAsset = overrideAsset ?? vis.backgroundAsset;
    const format = resolveEffectiveFormatProfile(
      baseProfile,
      vis.effectivePalette,
      vis.textColors,
    );
    const simPalette = simulatePaletteColorBlindness(vis.effectivePalette, cbMode);

    return {
      palette: simPalette,
      pattern: vis.variation.pattern,
      backgroundAsset: activeAsset,
      readability: {
        ...vis.readability,
        overlayColorHex: simulateColorBlindness(vis.readability.overlayColorHex, cbMode),
      },
      format,
    };
  }, [
    song,
    songIndex,
    slide,
    service,
    backgroundsById,
    previewServiceTitle,
    cbMode,
    baseProfile,
  ]);

  const { layout, typography } = service;
  const ptScale = stageWidthPx / (layout.slideWidthIn * 72);
  const inToPx = (inches: number) => (inches / layout.slideWidthIn) * stageWidthPx;
  const pxToIn = (px: number) => (px / Math.max(1, stageWidthPx)) * layout.slideWidthIn;

  const fontStack = `"${typography.fontFamily}", Inter, system-ui, sans-serif`;

  const gradeBadgeStyle =
    resolved.readability.grade === 'AAA'
      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
      : resolved.readability.grade === 'AA'
        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30'
        : 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30';

  const showTitleSlide = previewServiceTitle || !song || !slide;
  const { shape, heading, lyrics, cue } = resolved.format;
  const isLyricSlide = !showTitleSlide && slide?.type === 'lyric';

  const showBackdropCard =
    shape.shapeKind !== 'none' ||
    (isLyricSlide && resolved.readability.needsBlurZone && shape.autoEnableOnBusyBg);

  const cardBounds = resolveBackdropCardBounds(layout, shape, isLyricSlide);
  const headingBounds = resolveSlideRoleBounds('heading', layout, shape, showBackdropCard);
  const lyricBounds = resolveSlideRoleBounds('lyrics', layout, shape, showBackdropCard);
  const cueBounds = resolveSlideRoleBounds('cue', layout, shape, showBackdropCard);

  const slideKind = showTitleSlide
    ? 'service-title'
    : slide.type === 'song-heading'
      ? 'song-heading'
      : 'lyric';

  const activeOverlays = useMemo(
    () => getActiveOverlaysForSlide(service, slideKind, song?.id, slide?.id),
    [service, slideKind, song?.id, slide?.id],
  );
  const behindTextOverlays = activeOverlays.filter(
    (o) => o.layer === 'above-bg-behind-text',
  );
  const aboveTextOverlays = activeOverlays.filter((o) => o.layer === 'above-text');

  const headingStyles = buildTextRoleStyles(
    heading,
    ptScale,
    cbMode,
    resolved.readability.needsTextOutline,
    resolved.readability.overlayColorHex,
  );
  const lyricStyles = buildTextRoleStyles(
    lyrics,
    ptScale,
    cbMode,
    resolved.readability.needsTextOutline,
    resolved.readability.overlayColorHex,
  );
  const cueStyles = buildTextRoleStyles(
    cue,
    ptScale,
    cbMode,
    false,
    resolved.readability.overlayColorHex,
  );

  const valignJustify = (valign: TextRoleFormatOptions['textBox']['valign']) =>
    valign === 'middle'
      ? 'justify-center'
      : valign === 'bottom'
        ? 'justify-end'
        : 'justify-start';

  const applyMagneticSnap = (
    rawX: number,
    rawY: number,
    wIn: number,
    hIn: number,
  ) => {
    const centerSlideX = layout.slideWidthIn / 2;
    const centerSlideY = layout.slideHeightIn / 2;
    const boxCenterX = rawX + wIn / 2;
    const boxCenterY = rawY + hIn / 2;

    let xIn = rawX;
    let yIn = rawY;
    const snappedX = Math.abs(boxCenterX - centerSlideX) < 0.18;
    const snappedY = Math.abs(boxCenterY - centerSlideY) < 0.18;
    if (snappedX) xIn = centerSlideX - wIn / 2;
    if (snappedY) yIn = centerSlideY - hIn / 2;
    setSnapGuideX(snappedX);
    setSnapGuideY(snappedY);
    return { xIn: Number(xIn.toFixed(2)), yIn: Number(yIn.toFixed(2)) };
  };

  const handleStagePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const dxIn = pxToIn(e.clientX - drag.startClientX);
    const dyIn = pxToIn(e.clientY - drag.startClientY);

    if (drag.kind === 'overlay-move') {
      const snapped = applyMagneticSnap(
        drag.origX + dxIn,
        drag.origY + dyIn,
        drag.wIn,
        drag.hIn,
      );
      updateOverlayImage(drag.id, snapped);
      setActiveDragReadout(`${snapped.xIn}, ${snapped.yIn} in`);
    } else if (drag.kind === 'overlay-resize') {
      const next = computeResizedBoxRect(
        { xIn: drag.origX, yIn: drag.origY, wIn: drag.origW, hIn: drag.origH },
        drag.handle,
        dxIn,
        dyIn,
        {
          minW: 0.5,
          minH: 0.35,
          slideW: layout.slideWidthIn,
          slideH: layout.slideHeightIn,
          lockAspectRatio: drag.lockAspectRatio,
          aspectRatio: drag.aspectRatio,
        },
      );
      updateOverlayImage(drag.id, next);
      setActiveDragReadout(`${drag.name} · ${next.wIn} × ${next.hIn} in`);
    } else if (drag.kind === 'text-move') {
      const snapped = applyMagneticSnap(
        drag.origX + dxIn,
        drag.origY + dyIn,
        drag.wIn,
        drag.hIn,
      );
      updateTextPositioning(drag.role, {
        useCustom: true,
        xIn: snapped.xIn,
        yIn: snapped.yIn,
        wIn: drag.wIn,
        hIn: drag.hIn,
      });
      setActiveDragReadout(`${drag.role} · ${snapped.xIn}, ${snapped.yIn} in`);
    } else if (drag.kind === 'text-resize') {
      const next = computeResizedBoxRect(
        { xIn: drag.origX, yIn: drag.origY, wIn: drag.origW, hIn: drag.origH },
        drag.handle,
        dxIn,
        dyIn,
        {
          minW: 1.5,
          minH: drag.role === 'cue' ? 0.35 : 0.75,
          slideW: layout.slideWidthIn,
          slideH: layout.slideHeightIn,
        },
      );
      updateTextPositioning(drag.role, {
        useCustom: true,
        ...next,
      });
      setActiveDragReadout(`${drag.role} · ${next.wIn} × ${next.hIn} in`);
    }
  };

  const handleStagePointerUp = () => {
    dragRef.current = null;
    setActiveDragReadout(null);
    setSnapGuideX(false);
    setSnapGuideY(false);
  };

  const startTextDrag = (
    e: ReactPointerEvent<HTMLElement>,
    role: 'heading' | 'lyrics' | 'cue',
    bounds: { x: number; y: number; w: number; h: number },
  ) => {
    if (!moveModeEnabled) return;
    e.stopPropagation();
    setSelectedTextRole(role);
    selectOverlay(null);
    stageRef.current?.setPointerCapture?.(e.pointerId);
    dragRef.current = {
      kind: 'text-move',
      role,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: bounds.x,
      origY: bounds.y,
      wIn: bounds.w,
      hIn: bounds.h,
    };
  };

  const startTextResize = (
    e: ReactPointerEvent<HTMLElement>,
    role: 'heading' | 'lyrics' | 'cue',
    handle: BoxResizeHandle,
    bounds: { x: number; y: number; w: number; h: number },
  ) => {
    if (!moveModeEnabled) return;
    e.stopPropagation();
    setSelectedTextRole(role);
    selectOverlay(null);
    stageRef.current?.setPointerCapture?.(e.pointerId);
    dragRef.current = {
      kind: 'text-resize',
      role,
      handle,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: bounds.x,
      origY: bounds.y,
      origW: bounds.w,
      origH: bounds.h,
    };
  };

  const renderResizeHandles = (
    targetLabel: string,
    onStartHandle: (e: ReactPointerEvent<HTMLElement>, handle: BoxResizeHandle) => void,
  ) => (
    <>
      {RESIZE_HANDLES.map((spec) => (
        <div
          key={spec.handle}
          role="button"
          tabIndex={-1}
          aria-label={`Resize ${targetLabel} (${spec.label})`}
          onPointerDown={(e) => onStartHandle(e, spec.handle)}
          className={`absolute z-30 border-2 border-slate-950 bg-amber-400 shadow-sm touch-none hover:scale-110 transition-transform ${spec.positionClass} ${spec.cursorClass}`}
        />
      ))}
    </>
  );

  const renderOverlayItem = (item: OverlayImageItem) => {
    const isSelected = moveModeEnabled && selectedOverlayId === item.id;
    const radius =
      item.frame === 'circle'
        ? '9999px'
        : item.frame === 'rounded'
          ? `${Math.max(6, Math.round(14 * ptScale))}px`
          : '0px';
    const aspect = Math.max(0.1, item.naturalWidth / Math.max(1, item.naturalHeight));

    return (
      <div
        key={item.id}
        onPointerDown={(e) => {
          selectOverlay(item.id);
          setSelectedTextRole(null);
          if (!moveModeEnabled) return;
          e.stopPropagation();
          stageRef.current?.setPointerCapture?.(e.pointerId);
          dragRef.current = {
            kind: 'overlay-move',
            id: item.id,
            startClientX: e.clientX,
            startClientY: e.clientY,
            origX: item.xIn,
            origY: item.yIn,
            wIn: item.wIn,
            hIn: item.hIn,
          };
        }}
        className={`absolute overflow-visible ${
          moveModeEnabled ? 'cursor-move touch-none pointer-events-auto' : 'pointer-events-none'
        } ${isSelected ? 'ring-2 ring-amber-400 ring-offset-1 ring-offset-slate-900' : ''}`}
        style={{
          left: `${inToPx(item.xIn)}px`,
          top: `${inToPx(item.yIn)}px`,
          width: `${inToPx(item.wIn)}px`,
          height: `${inToPx(item.hIn)}px`,
          opacity: item.opacityPct / 100,
          transform: item.rotationDeg ? `rotate(${item.rotationDeg}deg)` : undefined,
          boxShadow: item.shadowEnabled
            ? `0 ${Math.max(2, 4 * ptScale)}px ${Math.max(4, 12 * ptScale)}px rgba(5,7,13,0.52)`
            : undefined,
        }}
      >
        <div
          className="h-full w-full"
          style={{
            borderRadius: radius,
            overflow: item.frame !== 'none' || item.borderEnabled ? 'hidden' : 'visible',
            border: item.borderEnabled
              ? `${Math.max(1, item.borderWidthPt * ptScale).toFixed(1)}px solid ${item.borderColor}`
              : undefined,
          }}
        >
          <img
            src={item.dataUrl}
            alt={item.name}
            draggable={false}
            className="h-full w-full object-fill select-none"
          />
        </div>
        {isSelected &&
          renderResizeHandles(item.name, (e, handle) => {
            e.stopPropagation();
            stageRef.current?.setPointerCapture?.(e.pointerId);
            dragRef.current = {
              kind: 'overlay-resize',
              id: item.id,
              name: item.name,
              handle,
              startClientX: e.clientX,
              startClientY: e.clientY,
              origX: item.xIn,
              origY: item.yIn,
              origW: item.wIn,
              origH: item.hIn,
              lockAspectRatio: item.lockAspectRatio,
              aspectRatio: aspect,
            };
          })}
      </div>
    );
  };

  return (
    <section aria-label="Live 16:9 Slide Preview" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${gradeBadgeStyle}`}
            data-help-title="Readability Score (WCAG)"
            data-help={`Live contrast check: Lyrics ${resolved.readability.lyricContrast}:1 (min 7:1), Heading ${resolved.readability.headingContrast}:1, Overlay ${Math.round(resolved.readability.recommendedOverlayOpacity * 100)}%.`}
          >
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {resolved.readability.grade} · {resolved.readability.lyricContrast}:1
            </span>
          </span>

          {slide?.autoFitWarning && !showTitleSlide && (
            <span
              className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/15 px-2.5 py-1 text-xs font-medium text-amber-700 dark:text-amber-300"
              title="Long text was automatically shrunk to stay inside the 16:9 safe margins."
            >
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Auto-fit {slide.effectiveFontSizePt} pt</span>
            </span>
          )}

          {cbMode !== 'none' && (
            <span className="inline-flex items-center gap-1 rounded-full border border-indigo-500/35 bg-indigo-500/15 px-2.5 py-1 text-xs font-medium text-indigo-700 dark:text-indigo-300 capitalize">
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              {cbMode} preview
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              setMasterPalette({
                ...service.masterPalette,
                projectorMode: !service.masterPalette.projectorMode,
              })
            }
            aria-pressed={service.masterPalette.projectorMode}
            data-help-title="Projector Mode"
            data-help="Boosts contrast and tones down oversaturated colors so lyrics stay crisp on bright church projectors."
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
              service.masterPalette.projectorMode
                ? 'border-indigo-500 bg-indigo-600 text-white shadow-sm'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Projector</span>
          </button>

          <button
            type="button"
            onClick={() => setMoveModeEnabled(!moveModeEnabled)}
            aria-pressed={moveModeEnabled}
            data-help-title="Move & Resize on Canvas"
            data-help="Toggle drag mode to move text boxes or inserted pictures and resize them from all 8 corner/side handles."
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
              moveModeEnabled
                ? 'border-amber-500 bg-amber-500 text-slate-950 shadow-sm'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <Move className="h-3.5 w-3.5" aria-hidden="true" />
            {moveModeEnabled ? 'Done Moving' : 'Move & Position'}
          </button>

          <button
            type="button"
            onClick={() => setPreviewServiceTitle((v) => !v)}
            data-help="Switch between previewing the active song slide and the opening Service Title Slide."
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Presentation className="h-3.5 w-3.5" aria-hidden="true" />
            {previewServiceTitle ? 'Song Slide' : 'Title Slide'}
          </button>
        </div>
      </div>

      {moveModeEnabled && (
        <p className="rounded-lg bg-amber-500/10 border border-amber-500/30 px-3 py-1.5 text-[11px] font-medium text-amber-800 dark:text-amber-200">
          Drag any text box or picture to move it. Click one and drag any of the 8 corner/side handles to resize freely.
        </p>
      )}

      {/* 16:9 Slide Canvas */}
      <div
        ref={stageRef}
        onPointerMove={handleStagePointerMove}
        onPointerUp={handleStagePointerUp}
        onPointerCancel={handleStagePointerUp}
        className="relative aspect-video w-full overflow-hidden rounded-2xl border border-slate-300 shadow-xl select-none dark:border-slate-700/80"
        style={{
          background: resolved.backgroundAsset
            ? resolved.palette.darkest.hex
            : buildProceduralCssBackground(resolved.palette, resolved.pattern),
        }}
      >
        {resolved.backgroundAsset && (
          <img
            src={resolved.backgroundAsset.dataUrl}
            alt={resolved.backgroundAsset.name}
            className="absolute inset-0 h-full w-full object-cover"
            style={{
              objectPosition: `${Math.round(resolved.backgroundAsset.focusPoint.x * 100)}% ${Math.round(resolved.backgroundAsset.focusPoint.y * 100)}%`,
            }}
          />
        )}

        {/* Dark overlay layer */}
        <div
          className="absolute inset-0 transition-opacity duration-200"
          style={{
            backgroundColor: resolved.readability.overlayColorHex,
            opacity: resolved.readability.recommendedOverlayOpacity,
          }}
        />

        {/* Shape Options Backdrop Card */}
        {showBackdropCard && (
          <div
            className="absolute transition-all duration-150"
            style={{
              left: `${inToPx(cardBounds.x)}px`,
              top: `${inToPx(cardBounds.y)}px`,
              width: `${inToPx(cardBounds.w)}px`,
              height: `${inToPx(cardBounds.h)}px`,
              ...buildCardCss(shape, ptScale, cbMode),
            }}
          />
        )}

        {/* Foreground Pictures: Above Background, Behind Text */}
        <div className="absolute inset-0 z-[5] pointer-events-none">
          {behindTextOverlays.map(renderOverlayItem)}
        </div>

        {/* Slide Text Content */}
        {showTitleSlide ? (
          <div className="relative z-10 h-full w-full" style={{ fontFamily: fontStack }}>
            <div
              onPointerDown={(e) => startTextDrag(e, 'heading', headingBounds)}
              className={`absolute flex flex-col justify-center ${
                moveModeEnabled
                  ? `cursor-move touch-none rounded-lg border border-dashed ${
                      selectedTextRole === 'heading'
                        ? 'border-amber-400 ring-1 ring-amber-400/60'
                        : 'border-amber-400/55'
                    }`
                  : ''
              }`}
              style={{
                left: `${inToPx(headingBounds.x)}px`,
                top: `${inToPx(Math.max(0.25, headingBounds.y - 0.65))}px`,
                width: `${inToPx(headingBounds.w)}px`,
                height: `${inToPx(Math.min(5.2, headingBounds.h + 1.5))}px`,
              }}
            >
              {moveModeEnabled &&
                selectedTextRole === 'heading' &&
                renderResizeHandles('Title heading box', (e, handle) =>
                  startTextResize(e, 'heading', handle, headingBounds),
                )}
              {service.label?.trim() && (
                <p
                  className="font-semibold uppercase tracking-[0.2em] mb-2 w-full"
                  style={{
                    fontSize: `${Math.max(10, (typography.cueSizePt - 2) * ptScale)}px`,
                    ...cueStyles.wrapperStyle,
                    ...cueStyles.textStyle,
                    color: cueStyles.isGradient ? 'transparent' : cueStyles.textStyle.color,
                  }}
                >
                  {service.label.trim()}
                </p>
              )}
              <div className="w-full" style={headingStyles.wrapperStyle}>
                <h2
                  className="leading-tight max-w-full break-words"
                  style={{
                    fontSize: `${Math.max(18, Math.min(72, typography.headingSizePt) * ptScale)}px`,
                    ...headingStyles.textStyle,
                  }}
                >
                  {service.title.trim() || 'Sunday Youth Service'}
                </h2>
                {heading.reflection.enabled && (
                  <p
                    aria-hidden="true"
                    className="leading-tight max-w-full break-words pointer-events-none select-none"
                    style={{
                      fontSize: `${Math.max(18, Math.min(72, typography.headingSizePt) * ptScale)}px`,
                      ...headingStyles.textStyle,
                      transform: `scaleY(-1) translateY(-${Math.max(1, heading.reflection.distancePt * ptScale)}px)`,
                      opacity: Math.min(0.45, heading.reflection.startOpacityPct / 100),
                      filter: `blur(${Math.max(0.5, heading.reflection.blurPt * ptScale * 0.6)}px)`,
                      maskImage:
                        'linear-gradient(to top, rgba(0,0,0,0.9) 0%, transparent 65%)',
                      WebkitMaskImage:
                        'linear-gradient(to top, rgba(0,0,0,0.9) 0%, transparent 65%)',
                      height: `${Math.max(10, 26 * ptScale)}px`,
                      overflow: 'hidden',
                    }}
                  >
                    {service.title.trim() || 'Sunday Youth Service'}
                  </p>
                )}
              </div>
              <div
                className="my-3 rounded-full mx-auto"
                style={{
                  width: `${inToPx(2.4)}px`,
                  height: `${Math.max(2, inToPx(0.05))}px`,
                  backgroundColor: resolved.palette.accent.hex,
                }}
              />
              <p
                className="font-medium w-full"
                style={{
                  fontSize: `${Math.max(10, typography.cueSizePt * ptScale)}px`,
                  ...lyricStyles.wrapperStyle,
                  color: hexWithTransparency(
                    lyrics.fill.color,
                    lyrics.fill.transparencyPct,
                    cbMode,
                  ),
                }}
              >
                {service.date}
              </p>
            </div>
          </div>
        ) : slide.type === 'song-heading' ? (
          <div className="relative z-10 h-full w-full" style={{ fontFamily: fontStack }}>
            <div
              onPointerDown={(e) => startTextDrag(e, 'heading', headingBounds)}
              className={`absolute flex flex-col ${valignJustify(heading.textBox.valign)} ${
                moveModeEnabled
                  ? `cursor-move touch-none rounded-lg border border-dashed ${
                      selectedTextRole === 'heading'
                        ? 'border-amber-400 ring-1 ring-amber-400/60'
                        : 'border-amber-400/55'
                    }`
                  : ''
              }`}
              style={{
                left: `${inToPx(headingBounds.x)}px`,
                top: `${inToPx(headingBounds.y)}px`,
                width: `${inToPx(headingBounds.w)}px`,
                height: `${inToPx(headingBounds.h)}px`,
              }}
            >
              {moveModeEnabled &&
                selectedTextRole === 'heading' &&
                renderResizeHandles('Heading text box', (e, handle) =>
                  startTextResize(e, 'heading', handle, headingBounds),
                )}
              <p
                className="font-semibold uppercase tracking-[0.2em] mb-1 w-full"
                style={{
                  fontSize: `${Math.max(9, (typography.cueSizePt - 4) * ptScale)}px`,
                  ...cueStyles.wrapperStyle,
                  ...cueStyles.textStyle,
                }}
              >
                {song.category}
              </p>
              <div className="w-full" style={headingStyles.wrapperStyle}>
                <h2
                  className="leading-[1.12] max-w-full break-words"
                  style={{
                    fontSize: `${Math.max(16, (slide.effectiveFontSizePt || typography.headingSizePt) * ptScale)}px`,
                    ...headingStyles.textStyle,
                  }}
                >
                  {slide.lines[0] || song.title}
                </h2>
                {heading.reflection.enabled && (
                  <p
                    aria-hidden="true"
                    className="leading-[1.12] max-w-full break-words pointer-events-none select-none"
                    style={{
                      fontSize: `${Math.max(16, (slide.effectiveFontSizePt || typography.headingSizePt) * ptScale)}px`,
                      ...headingStyles.textStyle,
                      transform: `scaleY(-1) translateY(-${Math.max(1, heading.reflection.distancePt * ptScale)}px)`,
                      opacity: Math.min(0.45, heading.reflection.startOpacityPct / 100),
                      filter: `blur(${Math.max(0.5, heading.reflection.blurPt * ptScale * 0.6)}px)`,
                      maskImage:
                        'linear-gradient(to top, rgba(0,0,0,0.9) 0%, transparent 65%)',
                      WebkitMaskImage:
                        'linear-gradient(to top, rgba(0,0,0,0.9) 0%, transparent 65%)',
                      height: `${Math.max(12, 34 * ptScale)}px`,
                      overflow: 'hidden',
                    }}
                  >
                    {slide.lines[0] || song.title}
                  </p>
                )}
              </div>
              {(slide.lines[1] || song.artist) && (
                <p
                  className="mt-2 italic w-full"
                  style={{
                    fontSize: `${Math.max(10, typography.cueSizePt * ptScale)}px`,
                    textAlign: heading.textBox.align,
                    color: hexWithTransparency(
                      lyrics.fill.color,
                      lyrics.fill.transparencyPct,
                      cbMode,
                    ),
                  }}
                >
                  {slide.lines[1] || song.artist}
                </p>
              )}
            </div>
          </div>
        ) : (
          <div className="relative z-10 h-full w-full" style={{ fontFamily: fontStack }}>
            {slide.cueLabel && (
              <div
                onPointerDown={(e) => startTextDrag(e, 'cue', cueBounds)}
                className={`absolute ${
                  moveModeEnabled
                    ? `cursor-move touch-none rounded border border-dashed ${
                        selectedTextRole === 'cue'
                          ? 'border-amber-300 ring-1 ring-amber-300/60'
                          : 'border-amber-300/55'
                      }`
                    : 'truncate'
                }`}
                style={{
                  left: `${inToPx(cueBounds.x)}px`,
                  top: `${inToPx(cueBounds.y)}px`,
                  width: `${inToPx(cueBounds.w)}px`,
                  height: `${inToPx(cueBounds.h)}px`,
                  ...cueStyles.wrapperStyle,
                }}
              >
                {moveModeEnabled &&
                  selectedTextRole === 'cue' &&
                  renderResizeHandles('Cue label box', (e, handle) =>
                    startTextResize(e, 'cue', handle, cueBounds),
                  )}
                <p
                  className="truncate m-0"
                  style={{
                    fontSize: `${Math.max(9, typography.cueSizePt * ptScale)}px`,
                    ...cueStyles.textStyle,
                  }}
                >
                  {slide.cueLabel}
                </p>
              </div>
            )}
            <div
              onPointerDown={(e) => startTextDrag(e, 'lyrics', lyricBounds)}
              className={`absolute flex flex-col ${valignJustify(lyrics.textBox.valign)} ${
                moveModeEnabled
                  ? `cursor-move touch-none rounded-lg border border-dashed ${
                      selectedTextRole === 'lyrics'
                        ? 'border-amber-400 ring-1 ring-amber-400/60'
                        : 'border-amber-400/55'
                    }`
                  : ''
              }`}
              style={{
                left: `${inToPx(lyricBounds.x)}px`,
                top: `${inToPx(lyricBounds.y)}px`,
                width: `${inToPx(lyricBounds.w)}px`,
                height: `${inToPx(lyricBounds.h)}px`,
                padding: `${inToPx(lyrics.textBox.marginIn.top)}px ${inToPx(lyrics.textBox.marginIn.right)}px ${inToPx(lyrics.textBox.marginIn.bottom)}px ${inToPx(lyrics.textBox.marginIn.left)}px`,
              }}
            >
              {moveModeEnabled &&
                selectedTextRole === 'lyrics' &&
                renderResizeHandles('Lyrics text box', (e, handle) =>
                  startTextResize(e, 'lyrics', handle, lyricBounds),
                )}
              <div className="w-full" style={lyricStyles.wrapperStyle}>
                <div
                  style={{
                    fontSize: `${Math.max(12, (slide.effectiveFontSizePt || typography.lyricSizePt) * ptScale)}px`,
                    ...lyricStyles.textStyle,
                  }}
                >
                  {slide.lines.map((line, i) => (
                    <p key={i} className="m-0 break-words">
                      {line}
                    </p>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Foreground Pictures: Above Text */}
        <div className="absolute inset-0 z-20 pointer-events-none">
          {aboveTextOverlays.map(renderOverlayItem)}
        </div>

        {/* Magnetic Center Snap Guides & Live Dimension Badge during Drag */}
        {snapGuideX && (
          <div className="pointer-events-none absolute inset-y-0 left-1/2 z-30 w-px border-l border-dashed border-amber-400" />
        )}
        {snapGuideY && (
          <div className="pointer-events-none absolute inset-x-0 top-1/2 z-30 h-px border-t border-dashed border-amber-400" />
        )}
        {activeDragReadout && (
          <div className="pointer-events-none absolute left-2 top-2 z-30 rounded-full bg-slate-950/85 px-2.5 py-0.5 text-[10px] font-bold text-amber-300 shadow">
            {activeDragReadout}
          </div>
        )}
      </div>

      {/* Slide Transport Bar */}
      {(() => {
        const slides = song?.slides ?? [];
        const activeSlideIdx = slide
          ? slides.findIndex((sl) => sl.id === slide.id)
          : -1;
        const canPrevSlide = !showTitleSlide && activeSlideIdx > 0;
        const canNextSlide =
          !showTitleSlide &&
          activeSlideIdx >= 0 &&
          activeSlideIdx < slides.length - 1;
        const songPos = song
          ? service.songs.findIndex((s) => s.id === song.id)
          : -1;
        const canPrevSong = songPos > 0;
        const canNextSong = songPos >= 0 && songPos < service.songs.length - 1;

        const transportLabel = showTitleSlide
          ? 'Opening Service Title Slide'
          : !song || slides.length === 0
            ? 'No active slide'
            : slide?.type === 'song-heading'
              ? `Slide ${activeSlideIdx + 1} / ${slides.length} · Song Heading`
              : `Slide ${activeSlideIdx + 1} / ${slides.length}${
                  slide?.cueLabel ? ` · ${slide.cueLabel}` : ''
                }`;

        return (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/90 px-2.5 py-1.5 dark:border-slate-800 dark:bg-slate-950/70">
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={!canPrevSlide}
                onClick={() => {
                  if (canPrevSlide) selectSlide(slides[activeSlideIdx - 1].id);
                }}
                aria-label="Previous slide"
                className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-35 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                <span>Prev</span>
              </button>
              <button
                type="button"
                disabled={!canNextSlide}
                onClick={() => {
                  if (canNextSlide) selectSlide(slides[activeSlideIdx + 1].id);
                }}
                aria-label="Next slide"
                className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-35 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <span>Next</span>
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <span className="truncate text-[11px] font-bold text-slate-600 dark:text-slate-300">
              {transportLabel}
            </span>

            {service.songs.length > 1 && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={!canPrevSong}
                  onClick={() => {
                    if (canPrevSong) {
                      setPreviewServiceTitle(false);
                      selectSong(service.songs[songPos - 1].id);
                    }
                  }}
                  aria-label="Previous song"
                  className="min-h-[34px] rounded-lg border border-slate-300 bg-white px-2 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-35 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                >
                  ← Song
                </button>
                <button
                  type="button"
                  disabled={!canNextSong}
                  onClick={() => {
                    if (canNextSong) {
                      setPreviewServiceTitle(false);
                      selectSong(service.songs[songPos + 1].id);
                    }
                  }}
                  aria-label="Next song"
                  className="min-h-[34px] rounded-lg border border-slate-300 bg-white px-2 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-35 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                >
                  Song →
                </button>
              </div>
            )}
          </div>
        );
      })()}
    </section>
  );
}
