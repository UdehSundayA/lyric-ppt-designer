import PptxGenJS from 'pptxgenjs';
import type {
  OverlayImageItem,
  PptxExportResult,
  ReadabilityAssessment,
  ServiceSetlist,
  ShapeFormatOptions,
  Slide,
  SlideFormatProfile,
  SlideLayoutSettings,
  Song,
  TextRoleFormatOptions,
} from '@/types';
import {
  DEFAULT_FORMAT_PROFILE,
  assessSlideReadability,
  resolveEffectiveFormatProfile,
} from '@/color';
import { DEFAULT_TEXT_POSITIONING, renderProceduralBackgroundDataUrl } from '@/backgrounds';
import { parseLyricsToSlides } from '@/parser';
import { generateExportFileName } from '@/store/defaults';
import {
  applyAdvancedOoxmlFormatting,
  type ImageXmlPatch,
  type ShapeXmlPatch,
  type SlideFormatPatchSet,
  type TextXmlPatch,
} from './formatPostProcessor';
import { resolveSongVisual } from './resolveBackground';
import { injectThemeColorsIntoPptx, stripHash } from './themeInjector';
import type { PptxGeneratorInput } from './types';

const BUILTIN_SAFE_FONTS = new Set([
  'arial',
  'calibri',
  'cambria',
  'candara',
  'century gothic',
  'consolas',
  'corbel',
  'georgia',
  'helvetica',
  'segoe ui',
  'tahoma',
  'times new roman',
  'trebuchet ms',
  'verdana',
]);

function mapDashStyle(
  dash: ShapeFormatOptions['line']['dashStyle'],
): 'solid' | 'dash' | 'sysDot' | 'dashDot' {
  if (dash === 'dash') return 'dash';
  if (dash === 'dot') return 'sysDot';
  if (dash === 'dashDot') return 'dashDot';
  return 'solid';
}

function buildTextXmlPatch(
  objectName: string,
  role: TextRoleFormatOptions,
  readability: ReadabilityAssessment,
): TextXmlPatch | null {
  const needsGradient = role.fill.mode === 'gradient';
  const needsSolidAlpha =
    role.fill.mode === 'solid' && role.fill.transparencyPct > 0;
  const effectiveOutline =
    role.outline.enabled && role.outline.widthPt > 0
      ? role.outline
      : readability.needsTextOutline
        ? {
            enabled: true,
            color: readability.overlayColorHex,
            widthPt: 0.85,
            transparencyPct: 0,
          }
        : undefined;
  const effectiveShadow =
    role.shadow.enabled || readability.needsTextShadow ? role.shadow : undefined;
  const needsGlow = role.glow.enabled && role.glow.sizePt > 0;
  const needsReflection = role.reflection.enabled;

  if (
    !needsGradient &&
    !needsSolidAlpha &&
    !effectiveOutline &&
    !effectiveShadow &&
    !needsGlow &&
    !needsReflection
  ) {
    return null;
  }

  return {
    objectName,
    gradientFill: needsGradient ? role.fill.gradient : undefined,
    solidFillTransparencyPct: needsSolidAlpha
      ? role.fill.transparencyPct
      : undefined,
    outline: effectiveOutline,
    glow: needsGlow ? role.glow : undefined,
    shadow: effectiveShadow,
    reflection: role.reflection,
  };
}

function getCardHorizontalBounds(
  layout: SlideLayoutSettings,
  shapeOpts: ShapeFormatOptions,
  cardRendered: boolean,
): { textX: number; textW: number } {
  if (!cardRendered) {
    return {
      textX: layout.safeMarginIn,
      textW: Math.max(2, layout.slideWidthIn - layout.safeMarginIn * 2),
    };
  }
  const cardX = layout.safeMarginIn + shapeOpts.paddingIn.left;
  const cardW = Math.max(
    3,
    layout.slideWidthIn - (layout.safeMarginIn * 2 + shapeOpts.paddingIn.left + shapeOpts.paddingIn.right),
  );
  return {
    textX: cardX + 0.35,
    textW: Math.max(2.2, cardW - 0.7),
  };
}

export function getActiveOverlaysForSlide(
  service: ServiceSetlist,
  slideKind: 'service-title' | 'song-heading' | 'lyric',
  songId?: string,
  slideId?: string,
): OverlayImageItem[] {
  const all = service.overlayImages ?? [];
  return all.filter((item) => {
    if (item.scope === 'all-slides') return true;
    if (item.scope === 'title-and-headings') {
      return slideKind === 'service-title' || slideKind === 'song-heading';
    }
    if (item.scope === 'lyrics-only') {
      return slideKind === 'lyric';
    }
    if (item.scope === 'song') {
      return Boolean(songId && item.songId === songId);
    }
    if (item.scope === 'slide') {
      return Boolean(slideId && item.slideId === slideId);
    }
    return false;
  });
}

export interface RoleBounds {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function resolveSlideRoleBounds(
  role: 'heading' | 'lyrics' | 'cue',
  layout: SlideLayoutSettings,
  shapeOpts: ShapeFormatOptions,
  cardRendered: boolean,
): RoleBounds {
  const pos = layout.textPositioning ?? DEFAULT_TEXT_POSITIONING;
  const custom = pos[role];
  if (custom?.useCustom) {
    return {
      x: custom.xIn,
      y: custom.yIn,
      w: custom.wIn,
      h: custom.hIn,
    };
  }

  const { textX, textW } = getCardHorizontalBounds(layout, shapeOpts, cardRendered);
  if (role === 'heading') {
    return { x: textX, y: 2.1, w: textW, h: 2.6 };
  }
  if (role === 'cue') {
    return {
      x: textX,
      y: Math.max(layout.safeMarginIn, layout.lyricsTopIn - 0.62),
      w: textW,
      h: 0.52,
    };
  }
  return {
    x: textX,
    y: layout.lyricsTopIn,
    w: textW,
    h: Math.max(2.0, layout.slideHeightIn - layout.lyricsTopIn - layout.safeMarginIn),
  };
}

export function resolveBackdropCardBounds(
  layout: SlideLayoutSettings,
  shapeOpts: ShapeFormatOptions,
  isLyricSlide: boolean,
): RoleBounds {
  const pos = layout.textPositioning ?? DEFAULT_TEXT_POSITIONING;
  const primaryRole = isLyricSlide ? pos.lyrics : pos.heading;
  if (primaryRole?.useCustom) {
    const padX = Math.max(0.2, shapeOpts.paddingIn.left * 0.6);
    const padTop = isLyricSlide ? 0.68 : 0.45;
    const padBottom = 0.3;
    const x = Math.max(0.15, primaryRole.xIn - padX);
    const y = Math.max(0.15, primaryRole.yIn - padTop);
    const w = Math.min(layout.slideWidthIn - x - 0.15, primaryRole.wIn + padX * 2);
    const h = Math.min(layout.slideHeightIn - y - 0.15, primaryRole.hIn + padTop + padBottom);
    return { x, y, w, h };
  }

  const zoneX = layout.safeMarginIn + shapeOpts.paddingIn.left;
  const zoneY = isLyricSlide
    ? Math.max(layout.safeMarginIn, layout.lyricsTopIn - 0.65 - shapeOpts.paddingIn.top * 0.25)
    : Math.max(layout.safeMarginIn, 1.35);
  const zoneW = Math.max(
    3,
    layout.slideWidthIn -
      (layout.safeMarginIn * 2 + shapeOpts.paddingIn.left + shapeOpts.paddingIn.right),
  );
  const zoneH = isLyricSlide
    ? Math.max(2.4, layout.slideHeightIn - zoneY - Math.max(0.35, layout.safeMarginIn * 0.7))
    : Math.max(3.4, layout.slideHeightIn - zoneY * 2);
  return { x: zoneX, y: zoneY, w: zoneW, h: zoneH };
}

function renderOverlayImages(
  pptSlide: PptxGenJS.Slide,
  items: OverlayImageItem[],
  imagePatchesOut: ImageXmlPatch[],
): void {
  for (const item of items) {
    const altText = `LPD_PIC:${item.id}`;
    pptSlide.addImage({
      data: item.dataUrl,
      x: item.xIn,
      y: item.yIn,
      w: item.wIn,
      h: item.hIn,
      rotate: item.rotationDeg || undefined,
      transparency: Math.round(Math.min(90, Math.max(0, 100 - item.opacityPct))),
      rounding: item.frame === 'circle',
      altText,
      shadow: item.shadowEnabled
        ? {
            type: 'outer',
            color: '05070D',
            blur: 8,
            offset: 3,
            angle: 45,
            opacity: 0.48,
          }
        : undefined,
    });

    if (item.frame === 'rounded' || (item.borderEnabled && item.borderWidthPt > 0)) {
      imagePatchesOut.push({
        altText,
        roundedRect: item.frame === 'rounded',
        border: item.borderEnabled
          ? {
              enabled: true,
              color: item.borderColor,
              widthPt: item.borderWidthPt,
            }
          : undefined,
      });
    }
  }
}

function addBackgroundAndCardShapes(
  pptx: PptxGenJS,
  slide: PptxGenJS.Slide,
  backgroundDataUrl: string,
  readability: ReadabilityAssessment,
  shapeOpts: ShapeFormatOptions,
  layout: SlideLayoutSettings,
  isLyricSlide: boolean,
  shapePatchesOut: ShapeXmlPatch[],
): boolean {
  slide.background = { data: backgroundDataUrl };

  const overlayColor = stripHash(readability.overlayColorHex);
  const overlayTransparency = Math.round(
    Math.min(95, Math.max(5, (1 - readability.recommendedOverlayOpacity) * 100)),
  );

  // Full-bleed dark overlay shape ("No line" in PowerPoint)
  slide.addShape(pptx.ShapeType.rect, {
    objectName: 'LPD_DarkOverlay',
    x: 0,
    y: 0,
    w: layout.slideWidthIn,
    h: layout.slideHeightIn,
    fill: { color: overlayColor, transparency: overlayTransparency },
    line: { color: overlayColor, transparency: 100, width: 0 },
  });
  shapePatchesOut.push({ objectName: 'LPD_DarkOverlay', noLine: true });

  const shouldRenderCard =
    shapeOpts.shapeKind !== 'none' ||
    (isLyricSlide && readability.needsBlurZone && shapeOpts.autoEnableOnBusyBg);

  if (!shouldRenderCard) return false;

  const cardBounds = resolveBackdropCardBounds(layout, shapeOpts, isLyricSlide);
  const zoneX = cardBounds.x;
  const zoneY = cardBounds.y;
  const zoneW = cardBounds.w;
  const zoneH = cardBounds.h;

  const shapeType =
    shapeOpts.shapeKind === 'rect'
      ? pptx.ShapeType.rect
      : pptx.ShapeType.roundRect;
  const rectRadius =
    shapeOpts.shapeKind === 'pill'
      ? 0.48
      : shapeOpts.shapeKind === 'rect'
        ? 0
        : shapeOpts.cornerRadius;

  const cardFill: PptxGenJS.ShapeFillProps | undefined =
    shapeOpts.fill.mode === 'none'
      ? { type: 'none' }
      : {
          color: stripHash(
            shapeOpts.fill.mode === 'gradient'
              ? shapeOpts.fill.gradient.color1
              : shapeOpts.fill.color,
          ),
          transparency: Math.round(
            Math.min(
              98,
              Math.max(
                0,
                shapeOpts.fill.mode === 'gradient'
                  ? shapeOpts.fill.gradient.transparency1Pct
                  : shapeOpts.fill.transparencyPct,
              ),
            ),
          ),
        };

  const cardLine: PptxGenJS.ShapeLineProps = shapeOpts.line.enabled
    ? {
        color: stripHash(shapeOpts.line.color),
        width: shapeOpts.line.widthPt,
        dashType: mapDashStyle(shapeOpts.line.dashStyle),
        transparency: Math.round(Math.min(98, Math.max(0, shapeOpts.line.transparencyPct))),
      }
    : { color: overlayColor, width: 0, transparency: 100 };

  const cardShadow: PptxGenJS.ShadowProps | undefined = shapeOpts.shadow.enabled
    ? {
        type: 'outer',
        color: stripHash(shapeOpts.shadow.color),
        blur: shapeOpts.shadow.blurPt,
        offset: shapeOpts.shadow.distancePt,
        angle: shapeOpts.shadow.angleDeg,
        opacity: Math.min(1, Math.max(0, (100 - shapeOpts.shadow.transparencyPct) / 100)),
      }
    : undefined;

  slide.addShape(shapeType, {
    objectName: 'LPD_BackdropCard',
    x: zoneX,
    y: zoneY,
    w: zoneW,
    h: zoneH,
    rectRadius,
    fill: cardFill,
    line: cardLine,
    shadow: cardShadow,
  });

  if (
    !shapeOpts.line.enabled ||
    shapeOpts.fill.mode === 'gradient' ||
    shapeOpts.glow.enabled ||
    shapeOpts.softEdgePt > 0 ||
    (shapeOpts.line.enabled && shapeOpts.line.transparencyPct > 0)
  ) {
    shapePatchesOut.push({
      objectName: 'LPD_BackdropCard',
      gradientFill:
        shapeOpts.fill.mode === 'gradient' ? shapeOpts.fill.gradient : undefined,
      noLine: !shapeOpts.line.enabled,
      lineTransparencyPct: shapeOpts.line.enabled
        ? shapeOpts.line.transparencyPct
        : undefined,
      glow: shapeOpts.glow,
      shadow: shapeOpts.shadow,
      softEdgePt: shapeOpts.softEdgePt,
    });
  }

  return true;
}

function resolveSongSlides(song: Song, input: PptxGeneratorInput): Slide[] {
  if (song.slides.length > 0) {
    return song.slides;
  }
  if (!song.rawLyrics.trim()) {
    return [];
  }
  const { service } = input;
  return parseLyricsToSlides({
    songId: song.id,
    songTitle: song.title,
    artist: song.artist,
    rawLyrics: song.rawLyrics,
    linesPerSlide: song.linesPerSlideOverride ?? service.defaultLinesPerSlide,
    lyricSizePt: service.typography.lyricSizePt,
    headingSizePt: service.typography.headingSizePt,
    minAutoFitSizePt: service.typography.minAutoFitSizePt,
    autoFitStepPt: service.typography.autoFitStepPt,
    slideWidthIn: service.layout.slideWidthIn,
    slideHeightIn: service.layout.slideHeightIn,
    safeMarginIn: service.layout.safeMarginIn,
    lyricsTopIn: service.layout.lyricsTopIn,
  }).slides;
}

function applyAllCaps(text: string, enabled: boolean): string {
  return enabled ? text.toUpperCase() : text;
}

function toMarginArray(m: TextRoleFormatOptions['textBox']['marginIn']): [number, number, number, number] {
  // PptxGenJS expects points and maps [left, right, bottom, top] to lIns/rIns/bIns/tIns
  return [m.left * 72, m.right * 72, m.bottom * 72, m.top * 72];
}

/**
 * Generates an OOXML-compliant 16:9 PowerPoint presentation (.pptx) with
 * PowerPoint-grade Shape Options (fills, gradients, borders, shadows, glows, soft edges)
 * and Text Options (text fills/gradients, outlines, shadows, glows, reflections, text-box layout).
 */
export async function generateSetlistPptx(
  input: PptxGeneratorInput,
): Promise<PptxExportResult> {
  const {
    service,
    backgroundsById,
    options,
    renderWidth = 1920,
    renderHeight = 1080,
  } = input;

  const includeServiceTitleSlide = options?.includeServiceTitleSlide ?? true;
  const embedThemePalette = options?.embedThemePalette ?? true;
  const fileName =
    options?.fileName?.trim() || generateExportFileName(service.date, service.label);

  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE';
  pptx.title = service.title || 'Youth Service Lyrics';
  pptx.subject = service.label || 'Youth Service';
  pptx.author = 'Lyric PPT Designer';

  const masterDarkBg = stripHash(service.masterPalette.palette.darkest.hex);

  pptx.defineSlideMaster({
    title: 'LYRIC_SERVICE_TITLE',
    background: { color: masterDarkBg },
  });
  pptx.defineSlideMaster({
    title: 'LYRIC_SONG_HEADING',
    background: { color: masterDarkBg },
  });
  pptx.defineSlideMaster({
    title: 'LYRIC_CONTENT',
    background: { color: masterDarkBg },
  });

  const { layout, typography } = service;
  const baseFormatProfile: SlideFormatProfile =
    service.formatProfile ?? DEFAULT_FORMAT_PROFILE;

  let slideCount = 0;
  let autoFitSlideCount = 0;
  const warnings: string[] = [];
  const slidePatches: SlideFormatPatchSet[] = [];

  if (!BUILTIN_SAFE_FONTS.has(typography.fontFamily.trim().toLowerCase())) {
    warnings.push(
      `Font "${typography.fontFamily}" is not a standard built-in Windows font — verify it is installed on the presenting PC.`,
    );
  }

  // 1. Service Title Slide
  if (includeServiceTitleSlide) {
    const titleSlide = pptx.addSlide({ masterName: 'LYRIC_SERVICE_TITLE' });
    slideCount += 1;
    const shapePatches: ShapeXmlPatch[] = [];
    const textPatches: TextXmlPatch[] = [];
    const imagePatches: ImageXmlPatch[] = [];

    const titleBgUrl = renderProceduralBackgroundDataUrl({
      width: renderWidth,
      height: renderHeight,
      palette: service.masterPalette.palette,
      pattern: 'radial-glow',
      projectorMode: service.masterPalette.projectorMode,
    });

    const { assessment, textColors } = assessSlideReadability({
      backgroundHex: service.masterPalette.palette.dominant.hex,
      brightZoneHex: service.masterPalette.palette.secondary.hex,
      busyness: 0.08,
      palette: service.masterPalette.palette,
      baseOverlayOpacity: layout.baseOverlayOpacity,
      projectorMode: service.masterPalette.projectorMode,
    });

    const effProfile = resolveEffectiveFormatProfile(
      baseFormatProfile,
      service.masterPalette.palette,
      textColors,
    );

    const titleCardRendered = addBackgroundAndCardShapes(
      pptx,
      titleSlide,
      titleBgUrl,
      assessment,
      effProfile.shape,
      layout,
      false,
      shapePatches,
    );
    const titleOverlays = getActiveOverlaysForSlide(service, 'service-title');
    renderOverlayImages(
      titleSlide,
      titleOverlays.filter((o) => o.layer === 'above-bg-behind-text'),
      imagePatches,
    );

    const headingBounds = resolveSlideRoleBounds(
      'heading',
      layout,
      effProfile.shape,
      titleCardRendered,
    );
    const titleTextX = headingBounds.x;
    const titleTextW = headingBounds.w;

    if (service.label?.trim()) {
      titleSlide.addText(service.label.trim().toUpperCase(), {
        objectName: 'LPD_ServiceLabelText',
        x: titleTextX,
        y: Math.max(layout.safeMarginIn, headingBounds.y - 0.65),
        w: titleTextW,
        h: 0.55,
        fontFace: typography.fontFamily,
        fontSize: Math.max(20, typography.cueSizePt - 2),
        bold: true,
        align: effProfile.cue.textBox.align,
        color: stripHash(effProfile.cue.fill.color),
        charSpacing: Math.max(3, effProfile.cue.textBox.letterSpacingPt),
      });
    }

    const titleText = applyAllCaps(
      service.title.trim() || 'Youth Service',
      effProfile.heading.textBox.allCaps,
    );
    titleSlide.addText(titleText, {
      objectName: 'LPD_ServiceTitleText',
      x: titleTextX,
      y: headingBounds.y,
      w: titleTextW,
      h: Math.min(2.2, headingBounds.h),
      fontFace: typography.fontFamily,
      fontSize: Math.min(72, typography.headingSizePt),
      bold: effProfile.heading.textBox.bold,
      italic: effProfile.heading.textBox.italic,
      charSpacing: effProfile.heading.textBox.letterSpacingPt || undefined,
      align: effProfile.heading.textBox.align,
      valign: effProfile.heading.textBox.valign,
      margin: toMarginArray(effProfile.heading.textBox.marginIn),
      color: stripHash(
        effProfile.heading.fill.mode === 'gradient'
          ? effProfile.heading.fill.gradient.color1
          : effProfile.heading.fill.color,
      ),
    });

    const titleTxtPatch = buildTextXmlPatch(
      'LPD_ServiceTitleText',
      effProfile.heading,
      assessment,
    );
    if (titleTxtPatch) textPatches.push(titleTxtPatch);

    titleSlide.addShape(pptx.ShapeType.rect, {
      objectName: 'LPD_ServiceDivider',
      x: titleTextX + titleTextW / 2 - 1.2,
      y: headingBounds.y + Math.min(2.2, headingBounds.h) + 0.15,
      w: 2.4,
      h: 0.05,
      fill: { color: stripHash(service.masterPalette.palette.accent.hex) },
      line: { color: stripHash(service.masterPalette.palette.accent.hex), transparency: 100 },
    });
    shapePatches.push({ objectName: 'LPD_ServiceDivider', noLine: true });

    if (service.date.trim()) {
      titleSlide.addText(service.date.trim(), {
        objectName: 'LPD_ServiceDateText',
        x: titleTextX,
        y: headingBounds.y + Math.min(2.2, headingBounds.h) + 0.42,
        w: titleTextW,
        h: 0.65,
        fontFace: typography.fontFamily,
        fontSize: typography.cueSizePt,
        align: effProfile.lyrics.textBox.align,
        color: stripHash(effProfile.lyrics.fill.color),
      });
    }

    renderOverlayImages(
      titleSlide,
      titleOverlays.filter((o) => o.layer === 'above-text'),
      imagePatches,
    );

    slidePatches.push({
      slideNumber: slideCount,
      shapePatches,
      textPatches,
      imagePatches,
    });
  }

  // 2. Song Slides
  for (let songIdx = 0; songIdx < service.songs.length; songIdx += 1) {
    const song = service.songs[songIdx];
    const visual = resolveSongVisual({
      song,
      songIndex: songIdx,
      service,
      backgroundsById,
      renderWidth,
      renderHeight,
    });

    const effProfile = resolveEffectiveFormatProfile(
      baseFormatProfile,
      visual.effectivePalette,
      visual.textColors,
    );

    const songSlides = resolveSongSlides(song, input);

    for (const slideModel of songSlides) {
      if (slideModel.autoFitWarning) {
        autoFitSlideCount += 1;
      }

      const slideOverrideAsset = slideModel.backgroundOverrideId
        ? backgroundsById[slideModel.backgroundOverrideId]
        : undefined;
      const slideBgUrl = slideOverrideAsset?.dataUrl ?? visual.backgroundDataUrl;

      const shapePatches: ShapeXmlPatch[] = [];
      const textPatches: TextXmlPatch[] = [];
      const imagePatches: ImageXmlPatch[] = [];

      if (slideModel.type === 'song-heading') {
        const pptSlide = pptx.addSlide({ masterName: 'LYRIC_SONG_HEADING' });
        slideCount += 1;

        const headingCardRendered = addBackgroundAndCardShapes(
          pptx,
          pptSlide,
          slideBgUrl,
          visual.readability,
          effProfile.shape,
          layout,
          false,
          shapePatches,
        );
        const slideOverlays = getActiveOverlaysForSlide(
          service,
          'song-heading',
          song.id,
          slideModel.id,
        );
        renderOverlayImages(
          pptSlide,
          slideOverlays.filter((o) => o.layer === 'above-bg-behind-text'),
          imagePatches,
        );

        const headingBounds = resolveSlideRoleBounds(
          'heading',
          layout,
          effProfile.shape,
          headingCardRendered,
        );

        pptSlide.addText(song.category.toUpperCase(), {
          objectName: 'LPD_CategoryLabelText',
          x: headingBounds.x,
          y: Math.max(layout.safeMarginIn, headingBounds.y - 0.65),
          w: headingBounds.w,
          h: 0.5,
          fontFace: typography.fontFamily,
          fontSize: Math.max(18, typography.cueSizePt - 4),
          bold: true,
          align: effProfile.cue.textBox.align,
          color: stripHash(effProfile.cue.fill.color),
          charSpacing: Math.max(3, effProfile.cue.textBox.letterSpacingPt),
        });

        const headingTitle = applyAllCaps(
          slideModel.lines[0] || song.title || 'Untitled Song',
          effProfile.heading.textBox.allCaps,
        );
        pptSlide.addText(headingTitle, {
          objectName: 'LPD_HeadingText',
          x: headingBounds.x,
          y: headingBounds.y,
          w: headingBounds.w,
          h: headingBounds.h,
          fontFace: typography.fontFamily,
          fontSize: slideModel.effectiveFontSizePt || typography.headingSizePt,
          bold: effProfile.heading.textBox.bold,
          italic: effProfile.heading.textBox.italic,
          charSpacing: effProfile.heading.textBox.letterSpacingPt || undefined,
          align: effProfile.heading.textBox.align,
          valign: effProfile.heading.textBox.valign,
          margin: toMarginArray(effProfile.heading.textBox.marginIn),
          color: stripHash(
            effProfile.heading.fill.mode === 'gradient'
              ? effProfile.heading.fill.gradient.color1
              : effProfile.heading.fill.color,
          ),
        });

        const hPatch = buildTextXmlPatch(
          'LPD_HeadingText',
          effProfile.heading,
          visual.readability,
        );
        if (hPatch) textPatches.push(hPatch);

        const artistLine = slideModel.lines[1] || song.artist?.trim();
        if (artistLine) {
          pptSlide.addText(artistLine, {
            objectName: 'LPD_ArtistText',
            x: headingBounds.x,
            y: Math.min(layout.slideHeightIn - 0.85, headingBounds.y + headingBounds.h + 0.2),
            w: headingBounds.w,
            h: 0.65,
            fontFace: typography.fontFamily,
            fontSize: typography.cueSizePt,
            italic: true,
            align: effProfile.heading.textBox.align,
            color: stripHash(effProfile.lyrics.fill.color),
          });
        }

        renderOverlayImages(
          pptSlide,
          slideOverlays.filter((o) => o.layer === 'above-text'),
          imagePatches,
        );

        slidePatches.push({
          slideNumber: slideCount,
          shapePatches,
          textPatches,
          imagePatches,
        });
        continue;
      }

      // Lyric slide
      const pptSlide = pptx.addSlide({ masterName: 'LYRIC_CONTENT' });
      slideCount += 1;

      const lyricCardRendered = addBackgroundAndCardShapes(
        pptx,
        pptSlide,
        slideBgUrl,
        visual.readability,
        effProfile.shape,
        layout,
        true,
        shapePatches,
      );
      const lyricOverlays = getActiveOverlaysForSlide(
        service,
        'lyric',
        song.id,
        slideModel.id,
      );
      renderOverlayImages(
        pptSlide,
        lyricOverlays.filter((o) => o.layer === 'above-bg-behind-text'),
        imagePatches,
      );

      const cueBounds = resolveSlideRoleBounds(
        'cue',
        layout,
        effProfile.shape,
        lyricCardRendered,
      );
      const lyricBounds = resolveSlideRoleBounds(
        'lyrics',
        layout,
        effProfile.shape,
        lyricCardRendered,
      );

      if (slideModel.cueLabel?.trim()) {
        const cueText = applyAllCaps(
          slideModel.cueLabel.trim(),
          effProfile.cue.textBox.allCaps,
        );
        pptSlide.addText(cueText, {
          objectName: 'LPD_CueText',
          x: cueBounds.x,
          y: cueBounds.y,
          w: cueBounds.w,
          h: cueBounds.h,
          fontFace: typography.fontFamily,
          fontSize: typography.cueSizePt,
          bold: effProfile.cue.textBox.bold,
          italic: effProfile.cue.textBox.italic,
          charSpacing: effProfile.cue.textBox.letterSpacingPt || undefined,
          align: effProfile.cue.textBox.align,
          valign: effProfile.cue.textBox.valign,
          margin: toMarginArray(effProfile.cue.textBox.marginIn),
          color: stripHash(
            effProfile.cue.fill.mode === 'gradient'
              ? effProfile.cue.fill.gradient.color1
              : effProfile.cue.fill.color,
          ),
        });
        const cPatch = buildTextXmlPatch(
          'LPD_CueText',
          effProfile.cue,
          visual.readability,
        );
        if (cPatch) textPatches.push(cPatch);
      }

      const lyricLines = slideModel.lines.length > 0 ? slideModel.lines : [' '];
      const textRuns: PptxGenJS.TextProps[] = lyricLines.map((line, i) => ({
        text: applyAllCaps(line, effProfile.lyrics.textBox.allCaps),
        options: {
          breakLine: i < lyricLines.length - 1,
        },
      }));

      pptSlide.addText(textRuns, {
        objectName: 'LPD_LyricText',
        x: lyricBounds.x,
        y: lyricBounds.y,
        w: lyricBounds.w,
        h: lyricBounds.h,
        fontFace: typography.fontFamily,
        fontSize: slideModel.effectiveFontSizePt || typography.lyricSizePt,
        bold: effProfile.lyrics.textBox.bold,
        italic: effProfile.lyrics.textBox.italic,
        charSpacing: effProfile.lyrics.textBox.letterSpacingPt || undefined,
        align: effProfile.lyrics.textBox.align,
        valign: effProfile.lyrics.textBox.valign,
        margin: toMarginArray(effProfile.lyrics.textBox.marginIn),
        lineSpacingMultiple: effProfile.lyrics.textBox.lineSpacingMultiple,
        color: stripHash(
          effProfile.lyrics.fill.mode === 'gradient'
            ? effProfile.lyrics.fill.gradient.color1
            : effProfile.lyrics.fill.color,
        ),
      });

      const lPatch = buildTextXmlPatch(
        'LPD_LyricText',
        effProfile.lyrics,
        visual.readability,
      );
      if (lPatch) textPatches.push(lPatch);

      renderOverlayImages(
        pptSlide,
        lyricOverlays.filter((o) => o.layer === 'above-text'),
        imagePatches,
      );

      slidePatches.push({
        slideNumber: slideCount,
        shapePatches,
        textPatches,
        imagePatches,
      });
    }
  }

  if (autoFitSlideCount > 0) {
    warnings.push(
      `${autoFitSlideCount} slide${autoFitSlideCount === 1 ? ' was' : 's were'} auto-shrunk to prevent edge overflow.`,
    );
  }

  const rawBytes = (await pptx.write({ outputType: 'uint8array' })) as Uint8Array;
  const themedBytes = embedThemePalette
    ? await injectThemeColorsIntoPptx(
        rawBytes,
        service.masterPalette.palette,
        `LyricPPT - ${service.title || 'Youth Service'}`,
      )
    : rawBytes;

  const finalBytes = await applyAdvancedOoxmlFormatting(themedBytes, slidePatches);

  const blobBuffer = new ArrayBuffer(finalBytes.byteLength);
  new Uint8Array(blobBuffer).set(finalBytes);
  const blob = new Blob([blobBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  });

  return {
    fileName,
    blob,
    slideCount,
    songCount: service.songs.length,
    warnings,
  };
}
