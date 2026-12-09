import JSZip from 'jszip';
import type {
  GlowEffectSpec,
  GradientFillSpec,
  HexColor,
  ReflectionEffectSpec,
  ShadowEffectSpec,
} from '@/types';
import { stripHash } from './themeInjector';

const EMU_PER_PT = 12700;
const ANG_PER_DEG = 60000;

export interface ShapeXmlPatch {
  objectName: string;
  gradientFill?: GradientFillSpec;
  noLine?: boolean;
  lineTransparencyPct?: number;
  glow?: GlowEffectSpec;
  shadow?: ShadowEffectSpec;
  softEdgePt?: number;
}

export interface TextXmlPatch {
  objectName: string;
  gradientFill?: GradientFillSpec;
  solidFillTransparencyPct?: number;
  outline?: {
    enabled: boolean;
    color: HexColor;
    widthPt: number;
    transparencyPct: number;
  };
  glow?: GlowEffectSpec;
  shadow?: ShadowEffectSpec;
  reflection?: ReflectionEffectSpec;
}

export interface ImageXmlPatch {
  altText: string;
  roundedRect?: boolean;
  border?: {
    enabled: boolean;
    color: HexColor;
    widthPt: number;
  };
}

export interface SlideFormatPatchSet {
  slideNumber: number;
  shapePatches: ShapeXmlPatch[];
  textPatches: TextXmlPatch[];
  imagePatches?: ImageXmlPatch[];
}

function pctToAlphaVal(transparencyPct: number): number {
  const opacity = Math.min(100, Math.max(0, 100 - transparencyPct));
  return Math.round(opacity * 1000);
}

function ptToEmu(pt: number): number {
  return Math.max(0, Math.round(pt * EMU_PER_PT));
}

function degToOoxmlAng(deg: number): number {
  const norm = ((deg % 360) + 360) % 360;
  return Math.round(norm * ANG_PER_DEG);
}

function buildSrgbColorXml(hex: HexColor, transparencyPct = 0): string {
  const val = stripHash(hex);
  const alpha = pctToAlphaVal(transparencyPct);
  if (alpha >= 100000) {
    return `<a:srgbClr val="${val}"/>`;
  }
  return `<a:srgbClr val="${val}"><a:alpha val="${alpha}"/></a:srgbClr>`;
}

export function buildGradFillXml(spec: GradientFillSpec): string {
  return [
    `<a:gradFill>`,
    `<a:gsLst>`,
    `<a:gs pos="0">${buildSrgbColorXml(spec.color1, spec.transparency1Pct)}</a:gs>`,
    `<a:gs pos="100000">${buildSrgbColorXml(spec.color2, spec.transparency2Pct)}</a:gs>`,
    `</a:gsLst>`,
    `<a:lin ang="${degToOoxmlAng(spec.angleDeg)}" scaled="1"/>`,
    `</a:gradFill>`,
  ].join('');
}

/**
 * Builds an ECMA-376 compliant <a:effectLst> element in strict schema sequence:
 * <a:glow> -> <a:outerShdw> -> <a:reflection> -> <a:softEdge>
 */
export function buildEffectLstXml(opts: {
  glow?: GlowEffectSpec;
  shadow?: ShadowEffectSpec;
  reflection?: ReflectionEffectSpec;
  softEdgePt?: number;
}): string {
  const parts: string[] = [];

  if (opts.glow?.enabled && opts.glow.sizePt > 0) {
    parts.push(
      `<a:glow rad="${ptToEmu(opts.glow.sizePt)}">${buildSrgbColorXml(
        opts.glow.color,
        opts.glow.transparencyPct,
      )}</a:glow>`,
    );
  }

  if (opts.shadow?.enabled) {
    parts.push(
      `<a:outerShdw blurRad="${ptToEmu(opts.shadow.blurPt)}" dist="${ptToEmu(
        opts.shadow.distancePt,
      )}" dir="${degToOoxmlAng(opts.shadow.angleDeg)}" algn="ctr" rotWithShape="0">${buildSrgbColorXml(
        opts.shadow.color,
        opts.shadow.transparencyPct,
      )}</a:outerShdw>`,
    );
  }

  if (opts.reflection?.enabled) {
    const startA = Math.min(100000, Math.max(1000, Math.round(opts.reflection.startOpacityPct * 1000)));
    const endPos = Math.min(100000, Math.max(5000, Math.round(opts.reflection.endPositionPct * 1000)));
    parts.push(
      `<a:reflection blurRad="${ptToEmu(opts.reflection.blurPt)}" stA="${startA}" endPos="${endPos}" dist="${ptToEmu(
        opts.reflection.distancePt,
      )}" dir="5400000" sy="-100000" algn="bl" rotWithShape="0"/>`,
    );
  }

  if (typeof opts.softEdgePt === 'number' && opts.softEdgePt > 0) {
    parts.push(`<a:softEdge rad="${ptToEmu(opts.softEdgePt)}"/>`);
  }

  if (parts.length === 0) {
    return '';
  }
  return `<a:effectLst>${parts.join('')}</a:effectLst>`;
}

function patchShapeXml(spXml: string, patch: ShapeXmlPatch): string {
  return spXml.replace(/<p:spPr>([\s\S]*?)<\/p:spPr>/, (_full, inner: string) => {
    let updated = inner;

    if (patch.gradientFill) {
      const gradXml = buildGradFillXml(patch.gradientFill);
      if (/<a:solidFill>[\s\S]*?<\/a:solidFill>|<a:noFill\/>|<a:gradFill>[\s\S]*?<\/a:gradFill>/.test(updated)) {
        updated = updated.replace(
          /<a:solidFill>[\s\S]*?<\/a:solidFill>|<a:noFill\/>|<a:gradFill>[\s\S]*?<\/a:gradFill>/,
          gradXml,
        );
      } else {
        updated = `${updated}${gradXml}`;
      }
    }

    if (patch.noLine) {
      updated = updated.replace(
        /<a:ln\b[^>]*>[\s\S]*?<\/a:ln>|<a:ln\/>/,
        '<a:ln><a:noFill/></a:ln>',
      );
    } else if (
      typeof patch.lineTransparencyPct === 'number' &&
      patch.lineTransparencyPct > 0
    ) {
      const alpha = pctToAlphaVal(patch.lineTransparencyPct);
      updated = updated.replace(
        /(<a:ln\b[^>]*>[\s\S]*?<a:solidFill>)<a:srgbClr val="([0-9A-Fa-f]{6})"[^>]*?(?:\/>|>[\s\S]*?<\/a:srgbClr>)(<\/a:solidFill>)/,
        `$1<a:srgbClr val="$2"><a:alpha val="${alpha}"/></a:srgbClr>$3`,
      );
    }

    const effectXml = buildEffectLstXml({
      glow: patch.glow,
      shadow: patch.shadow,
      softEdgePt: patch.softEdgePt,
    });
    if (effectXml) {
      if (/<a:effectLst>[\s\S]*?<\/a:effectLst>/.test(updated)) {
        updated = updated.replace(/<a:effectLst>[\s\S]*?<\/a:effectLst>/, effectXml);
      } else {
        updated = `${updated}${effectXml}`;
      }
    }

    return `<p:spPr>${updated}</p:spPr>`;
  });
}

function patchTextRunProperties(rPrXml: string, patch: TextXmlPatch): string {
  // Split into <a:rPr attrs> + inner content
  const match = rPrXml.match(/^<a:rPr([^>]*)>([\s\S]*?)<\/a:rPr>$/);
  if (!match) return rPrXml;

  const attrs = match[1];
  let inner = match[2];

  // 1. Outline (<a:ln>) with transparency support
  if (patch.outline) {
    inner = inner.replace(/<a:ln\b[^>]*>[\s\S]*?<\/a:ln>/g, '');
    if (patch.outline.enabled && patch.outline.widthPt > 0) {
      const lnXml = `<a:ln w="${ptToEmu(patch.outline.widthPt)}"><a:solidFill>${buildSrgbColorXml(
        patch.outline.color,
        patch.outline.transparencyPct,
      )}</a:solidFill></a:ln>`;
      inner = `${lnXml}${inner}`;
    }
  }

  // 2. Text Fill (Gradient or Solid with Transparency)
  if (patch.gradientFill) {
    const gradXml = buildGradFillXml(patch.gradientFill);
    if (/<a:solidFill>[\s\S]*?<\/a:solidFill>|<a:gradFill>[\s\S]*?<\/a:gradFill>/.test(inner)) {
      inner = inner.replace(
        /<a:solidFill>[\s\S]*?<\/a:solidFill>|<a:gradFill>[\s\S]*?<\/a:gradFill>/,
        gradXml,
      );
    } else {
      inner = `${inner}${gradXml}`;
    }
  } else if (
    typeof patch.solidFillTransparencyPct === 'number' &&
    patch.solidFillTransparencyPct > 0
  ) {
    const alpha = pctToAlphaVal(patch.solidFillTransparencyPct);
    inner = inner.replace(
      /(<a:solidFill>)<a:srgbClr val="([0-9A-Fa-f]{6})"[^>]*?(?:\/>|>[\s\S]*?<\/a:srgbClr>)(<\/a:solidFill>)/,
      `$1<a:srgbClr val="$2"><a:alpha val="${alpha}"/></a:srgbClr>$3`,
    );
  }

  // 3. Text Effects (<a:effectLst>)
  const effectXml = buildEffectLstXml({
    glow: patch.glow,
    shadow: patch.shadow,
    reflection: patch.reflection,
  });
  if (effectXml) {
    if (/<a:effectLst>[\s\S]*?<\/a:effectLst>/.test(inner)) {
      inner = inner.replace(/<a:effectLst>[\s\S]*?<\/a:effectLst>/, effectXml);
    } else {
      // Insert before <a:latin .../> if present to respect CT_TextCharacterProperties order
      if (/<a:(?:latin|ea|cs|sym|hlinkClick|uLnTx|uFillTx)\b/.test(inner)) {
        inner = inner.replace(
          /(<a:(?:latin|ea|cs|sym|hlinkClick|uLnTx|uFillTx)\b)/,
          `${effectXml}$1`,
        );
      } else {
        inner = `${inner}${effectXml}`;
      }
    }
  }

  return `<a:rPr${attrs}>${inner}</a:rPr>`;
}

function patchNamedShapeBlock(
  slideXml: string,
  objectName: string,
  transform: (spXml: string) => string,
): string {
  const escaped = objectName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const spRegex = new RegExp(
    `<p:sp><p:nvSpPr><p:cNvPr[^>]*name="${escaped}"[^>]*>[\\s\\S]*?<\\/p:sp>`,
  );
  return slideXml.replace(spRegex, (spXml) => transform(spXml));
}

function patchPicXml(picXml: string, patch: ImageXmlPatch): string {
  let updated = picXml;
  if (patch.roundedRect) {
    updated = updated.replace(
      /<a:prstGeom prst="rect">(?:<a:avLst\/>|<a:avLst><\/a:avLst>)<\/a:prstGeom>/,
      '<a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val 12000"/></a:avLst></a:prstGeom>',
    );
  }
  if (patch.border?.enabled && patch.border.widthPt > 0) {
    const lnXml = `<a:ln w="${ptToEmu(patch.border.widthPt)}"><a:solidFill><a:srgbClr val="${stripHash(
      patch.border.color,
    )}"/></a:solidFill></a:ln>`;
    updated = updated.replace(/<p:spPr>([\s\S]*?)<\/p:spPr>/, (_full, inner: string) => {
      const cleaned = inner.replace(/<a:ln\b[^>]*>[\s\S]*?<\/a:ln>|<a:ln\/>/g, '');
      if (/<a:effectLst>/.test(cleaned)) {
        return `<p:spPr>${cleaned.replace('<a:effectLst>', `${lnXml}<a:effectLst>`)}</p:spPr>`;
      }
      return `<p:spPr>${cleaned}${lnXml}</p:spPr>`;
    });
  }
  return updated;
}

function patchNamedPicBlock(
  slideXml: string,
  altText: string,
  transform: (picXml: string) => string,
): string {
  const escaped = altText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const picRegex = new RegExp(
    `<p:pic>\\s*<p:nvPicPr><p:cNvPr[^>]*descr="${escaped}"[^>]*>[\\s\\S]*?<\\/p:pic>`,
  );
  return slideXml.replace(picRegex, (picXml) => transform(picXml));
}

/**
 * Post-processes generated PPTX slides via JSZip to inject advanced ECMA-376
 * PowerPoint formatting that PptxGenJS does not natively serialize
 * (shape/text 2-stop gradients, soft edges, reflections, line/fill alpha, and image borders/frames).
 */
export async function applyAdvancedOoxmlFormatting(
  pptxBytes: Uint8Array,
  slidePatches: SlideFormatPatchSet[],
): Promise<Uint8Array> {
  const activePatches = slidePatches.filter(
    (s) =>
      s.shapePatches.length > 0 ||
      s.textPatches.length > 0 ||
      (s.imagePatches && s.imagePatches.length > 0),
  );
  if (activePatches.length === 0) {
    return pptxBytes;
  }

  const zip = await JSZip.loadAsync(pptxBytes);

  for (const patchSet of activePatches) {
    const slidePath = `ppt/slides/slide${patchSet.slideNumber}.xml`;
    const file = zip.file(slidePath);
    if (!file) continue;

    let xml = await file.async('string');

    for (const spPatch of patchSet.shapePatches) {
      xml = patchNamedShapeBlock(xml, spPatch.objectName, (spXml) =>
        patchShapeXml(spXml, spPatch),
      );
    }

    for (const txtPatch of patchSet.textPatches) {
      xml = patchNamedShapeBlock(xml, txtPatch.objectName, (spXml) => {
        // Strip any shape-level <a:effectLst> inside <p:spPr> so text shadows/glows
        // live strictly on the text runs (<a:rPr>) and never double-render.
        const withoutSpPrEffects = spXml.replace(
          /<p:spPr>([\s\S]*?)<\/p:spPr>/,
          (_full, inner: string) =>
            `<p:spPr>${inner.replace(/<a:effectLst>[\s\S]*?<\/a:effectLst>/g, '')}</p:spPr>`,
        );
        return withoutSpPrEffects.replace(/<a:rPr\b[^>]*>[\s\S]*?<\/a:rPr>/g, (rPrXml) =>
          patchTextRunProperties(rPrXml, txtPatch),
        );
      });
    }

    for (const imgPatch of patchSet.imagePatches ?? []) {
      xml = patchNamedPicBlock(xml, imgPatch.altText, (picXml) =>
        patchPicXml(picXml, imgPatch),
      );
    }

    zip.file(slidePath, xml);
  }

  return zip.generateAsync({
    type: 'uint8array',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
}
