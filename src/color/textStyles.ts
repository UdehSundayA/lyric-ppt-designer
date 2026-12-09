import type { HexColor, Palette5, SmartTextColors, TextStyleId } from '@/types';

export interface ResolvedTextStyle {
  id: TextStyleId;
  label: string;
  lyricColorHex: HexColor;
  headingColorHex: HexColor;
  cueColorHex: HexColor;
  glow?: {
    colorHex: HexColor;
    blurPt: number;
    opacity: number;
  };
  outline?: {
    colorHex: HexColor;
    widthPt: number;
  };
  shadow?: {
    colorHex: HexColor;
    blurPt: number;
    distancePt: number;
    angleDeg: number;
    opacity: number;
  };
  boldLyrics: boolean;
}

/**
 * Resolves one of the 4 curated text styles ("Clean White", "Gold Glow",
 * "Neon Outline", "Soft Shadow") with glow/outline tinted from the active palette.
 */
export function resolveTextStyle(
  styleId: TextStyleId,
  textColors: SmartTextColors,
  palette: Palette5,
): ResolvedTextStyle {
  switch (styleId) {
    case 'clean-white':
      return {
        id: 'clean-white',
        label: 'Clean White',
        lyricColorHex: textColors.lyricHex,
        headingColorHex: textColors.headingHex,
        cueColorHex: textColors.cueHex,
        shadow: {
          colorHex: textColors.shadowHex,
          blurPt: 3,
          distancePt: 1,
          angleDeg: 45,
          opacity: 0.45,
        },
        boldLyrics: false,
      };

    case 'gold-glow':
      return {
        id: 'gold-glow',
        label: 'Gold Glow',
        lyricColorHex: textColors.lyricHex,
        headingColorHex: textColors.headingHex,
        cueColorHex: textColors.cueHex,
        glow: {
          colorHex: palette.accent.hex,
          blurPt: 10,
          opacity: 0.55,
        },
        shadow: {
          colorHex: textColors.shadowHex,
          blurPt: 6,
          distancePt: 2,
          angleDeg: 45,
          opacity: 0.65,
        },
        boldLyrics: true,
      };

    case 'neon-outline':
      return {
        id: 'neon-outline',
        label: 'Neon Outline',
        lyricColorHex: textColors.lyricHex,
        headingColorHex: textColors.headingHex,
        cueColorHex: textColors.cueHex,
        glow: {
          colorHex: palette.accent.hex,
          blurPt: 12,
          opacity: 0.72,
        },
        outline: {
          colorHex: palette.accent.hex,
          widthPt: 1.2,
        },
        shadow: {
          colorHex: textColors.shadowHex,
          blurPt: 5,
          distancePt: 2,
          angleDeg: 45,
          opacity: 0.75,
        },
        boldLyrics: true,
      };

    case 'soft-shadow':
    default:
      return {
        id: 'soft-shadow',
        label: 'Soft Shadow',
        lyricColorHex: textColors.lyricHex,
        headingColorHex: textColors.headingHex,
        cueColorHex: textColors.cueHex,
        shadow: {
          colorHex: textColors.shadowHex,
          blurPt: 8,
          distancePt: 3,
          angleDeg: 45,
          opacity: 0.78,
        },
        boldLyrics: false,
      };
  }
}
