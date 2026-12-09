import JSZip from 'jszip';
import type { HexColor, Palette5 } from '@/types';
import { hexToOklch, normalizeHue, oklchToHex } from '@/color';

export function stripHash(hex: HexColor | string): string {
  return hex.replace(/^#/, '').toUpperCase().slice(0, 6).padEnd(6, '0');
}

function escapeXmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Builds an ECMA-376 <a:clrScheme> element embedding the service master palette
 * inside the PPTX theme so media volunteers can recolor elements directly in PowerPoint.
 */
export function buildClrSchemeXml(
  palette: Palette5,
  schemeName = 'LyricPPTDesigner',
): string {
  const accentOk = hexToOklch(palette.accent.hex);
  const accentHue = accentOk.h ?? 75;

  const warmAccent = oklchToHex({
    l: accentOk.l,
    c: Math.min(accentOk.c, 0.16),
    h: normalizeHue(accentHue + 24),
  });
  const coolAccent = oklchToHex({
    l: accentOk.l,
    c: Math.min(accentOk.c, 0.16),
    h: normalizeHue(accentHue - 24),
  });
  const softCue = oklchToHex({
    l: Math.min(0.88, accentOk.l + 0.08),
    c: accentOk.c * 0.65,
    h: accentHue,
  });

  const dk1 = stripHash(palette.darkest.hex);
  const lt1 = stripHash(palette.lightest.hex);
  const dk2 = stripHash(palette.dominant.hex);
  const lt2 = stripHash(palette.secondary.hex);
  const acc1 = stripHash(palette.accent.hex);
  const acc2 = stripHash(palette.secondary.hex);
  const acc3 = stripHash(warmAccent);
  const acc4 = stripHash(coolAccent);
  const acc5 = stripHash(softCue);
  const acc6 = stripHash(palette.dominant.hex);

  return [
    `<a:clrScheme name="${escapeXmlAttr(schemeName)}">`,
    `<a:dk1><a:srgbClr val="${dk1}"/></a:dk1>`,
    `<a:lt1><a:srgbClr val="${lt1}"/></a:lt1>`,
    `<a:dk2><a:srgbClr val="${dk2}"/></a:dk2>`,
    `<a:lt2><a:srgbClr val="${lt2}"/></a:lt2>`,
    `<a:accent1><a:srgbClr val="${acc1}"/></a:accent1>`,
    `<a:accent2><a:srgbClr val="${acc2}"/></a:accent2>`,
    `<a:accent3><a:srgbClr val="${acc3}"/></a:accent3>`,
    `<a:accent4><a:srgbClr val="${acc4}"/></a:accent4>`,
    `<a:accent5><a:srgbClr val="${acc5}"/></a:accent5>`,
    `<a:accent6><a:srgbClr val="${acc6}"/></a:accent6>`,
    `<a:hlink><a:srgbClr val="${acc1}"/></a:hlink>`,
    `<a:folHlink><a:srgbClr val="${acc2}"/></a:folHlink>`,
    `</a:clrScheme>`,
  ].join('');
}

/**
 * Patches ppt/theme/theme1.xml inside the generated .pptx archive with the
 * service's OKLCH master palette so PowerPoint shows it under Design -> Colors.
 */
export async function injectThemeColorsIntoPptx(
  pptxBytes: Uint8Array,
  palette: Palette5,
  schemeName = 'LyricPPTDesigner',
): Promise<Uint8Array> {
  const zip = await JSZip.loadAsync(pptxBytes);
  const themeFile = zip.file('ppt/theme/theme1.xml');
  if (!themeFile) {
    return pptxBytes;
  }

  const themeXml = await themeFile.async('string');
  const replacement = buildClrSchemeXml(palette, schemeName);
  const updatedXml = themeXml.replace(
    /<a:clrScheme\b[^>]*>[\s\S]*?<\/a:clrScheme>/,
    replacement,
  );

  zip.file('ppt/theme/theme1.xml', updatedXml);
  return zip.generateAsync({
    type: 'uint8array',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
}
