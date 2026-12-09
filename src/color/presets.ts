import type {
  ColorThemePreset,
  HarmonyScheme,
  HexColor,
  Palette5,
  ProceduralPatternKind,
  SongCategory,
} from '@/types';
import { makeSwatch } from './oklch';

interface PresetSeed {
  id: string;
  name: string;
  category: SongCategory;
  scheme: HarmonyScheme;
  dominant: HexColor;
  secondary: HexColor;
  accent: HexColor;
  lightest: HexColor;
  darkest: HexColor;
  backgroundPattern: ProceduralPatternKind;
  rationale: string;
}

function buildPreset(seed: PresetSeed): ColorThemePreset {
  const palette: Palette5 = {
    dominant: makeSwatch('dominant', seed.dominant, 'Dominant'),
    secondary: makeSwatch('secondary', seed.secondary, 'Secondary'),
    accent: makeSwatch('accent', seed.accent, 'Accent'),
    lightest: makeSwatch('lightest', seed.lightest, 'Lightest'),
    darkest: makeSwatch('darkest', seed.darkest, 'Darkest'),
  };
  return {
    id: seed.id,
    name: seed.name,
    category: seed.category,
    scheme: seed.scheme,
    baseHex: seed.dominant,
    palette,
    // PLACEHOLDER SUGGESTION: Curated starter hexes — freely editable by the media team.
    isPlaceholderSuggestion: true,
    rationale: seed.rationale,
    backgroundPattern: seed.backgroundPattern,
  };
}

// PLACEHOLDER SUGGESTION: All 12 curated themes below use placeholder suggested hexes
// calibrated in OKLCH for church projectors (glare-safe off-white/near-black, muted neons).
export const CURATED_THEMES: readonly ColorThemePreset[] = [
  // --- PRAISE (vibrant, warm, high energy) ---
  buildPreset({
    id: 'praise-sunset-revival',
    name: 'Sunset Revival',
    category: 'Praise',
    scheme: 'complementary',
    dominant: '#2D1645',
    secondary: '#6B245C',
    accent: '#F2AE38',
    lightest: '#FAF5EC',
    darkest: '#140B21',
    backgroundPattern: 'light-rays',
    rationale: 'Deep plum anchors warm amber-gold light rays, delivering celebratory energy without blinding white glare.',
  }),
  buildPreset({
    id: 'praise-electric-coral',
    name: 'Electric Coral',
    category: 'Praise',
    scheme: 'split-complementary',
    dominant: '#1B224C',
    secondary: '#452A6E',
    accent: '#F58C64',
    lightest: '#FBF4F0',
    darkest: '#0E122B',
    backgroundPattern: 'soft-bokeh',
    rationale: 'Cool cobalt-indigo pushes warm coral accents forward cleanly for upbeat youth praise choruses.',
  }),
  buildPreset({
    id: 'praise-magenta-fire',
    name: 'Magenta Fire',
    category: 'Praise',
    scheme: 'analogous',
    dominant: '#33123A',
    secondary: '#7B1E62',
    accent: '#F6BA52',
    lightest: '#FBF5F2',
    darkest: '#18081C',
    backgroundPattern: 'mesh-aura',
    rationale: 'Berry-violet warmth paired with muted honey gold creates stage-lit vibrancy that survives projector washout.',
  }),
  buildPreset({
    id: 'praise-harvest-amber',
    name: 'Harvest Amber',
    category: 'Praise',
    scheme: 'triadic',
    dominant: '#271E3D',
    secondary: '#4C3360',
    accent: '#E99B3D',
    lightest: '#FAF6EE',
    darkest: '#130E20',
    backgroundPattern: 'diagonal-wash',
    rationale: 'Aubergine shadow tones balance joyful marigold accents for fast-tempo anthem slides.',
  }),

  // --- WORSHIP (calm, deep, soft glow) ---
  buildPreset({
    id: 'worship-indigo-hush',
    name: 'Indigo Hush',
    category: 'Worship',
    scheme: 'complementary',
    dominant: '#171C42',
    secondary: '#2B3570',
    accent: '#E6AE4C',
    lightest: '#F5F4F0',
    darkest: '#0C1026',
    backgroundPattern: 'radial-glow',
    rationale: 'Classic twilight indigo with soft amber candle glow creates an intimate, distraction-free prayer atmosphere.',
  }),
  buildPreset({
    id: 'worship-still-waters',
    name: 'Still Waters',
    category: 'Worship',
    scheme: 'analogous',
    dominant: '#0E2936',
    secondary: '#1B495E',
    accent: '#78D2CE',
    lightest: '#F1F7F8',
    darkest: '#08171F',
    backgroundPattern: 'subtle-waves',
    rationale: 'Deep ocean slate and serene aqua-teal promote visual calm and effortless lyric reading.',
  }),
  buildPreset({
    id: 'worship-velvet-violet',
    name: 'Velvet Violet',
    category: 'Worship',
    scheme: 'split-complementary',
    dominant: '#21183D',
    secondary: '#3A2C68',
    accent: '#C7A9F4',
    lightest: '#F6F3FA',
    darkest: '#100C20',
    backgroundPattern: 'mesh-aura',
    rationale: 'Soft lavender highlights over rich royal violet evoke reverence without harsh chromatic edges.',
  }),
  buildPreset({
    id: 'worship-northern-mist',
    name: 'Northern Mist',
    category: 'Worship',
    scheme: 'analogous',
    dominant: '#122238',
    secondary: '#24455E',
    accent: '#8EC9E6',
    lightest: '#F2F6FA',
    darkest: '#0A1320',
    backgroundPattern: 'soft-bokeh',
    rationale: 'Midnight navy and misty sky-blue keep attention firmly on slow, reflective chorus lines.',
  }),

  // --- SPECIAL SONG (elegant, high contrast) ---
  buildPreset({
    id: 'special-obsidian-gold',
    name: 'Obsidian Gold',
    category: 'Special Song',
    scheme: 'complementary',
    dominant: '#18181D',
    secondary: '#2D2C34',
    accent: '#DFB65C',
    lightest: '#F6F4EF',
    darkest: '#0E0E12',
    backgroundPattern: 'radial-glow',
    rationale: 'Near-black obsidian paired with brushed champagne gold offers theatrical elegance and crisp legibility.',
  }),
  buildPreset({
    id: 'special-charcoal-silver',
    name: 'Charcoal Silver',
    category: 'Special Song',
    scheme: 'monochromatic',
    dominant: '#1B1E24',
    secondary: '#323742',
    accent: '#C4CCD9',
    lightest: '#F4F5F7',
    darkest: '#0F1115',
    backgroundPattern: 'diagonal-wash',
    rationale: 'Architectural slate and cool pewter silver keep acoustic solos understated and timeless.',
  }),
  buildPreset({
    id: 'special-espresso-copper',
    name: 'Espresso Copper',
    category: 'Special Song',
    scheme: 'analogous',
    dominant: '#221816',
    secondary: '#3E2B26',
    accent: '#E0996E',
    lightest: '#F8F4F1',
    darkest: '#120C0B',
    backgroundPattern: 'light-rays',
    rationale: 'Warm espresso charcoal with burnished copper highlights feels personal and acoustic-stage ready.',
  }),
  buildPreset({
    id: 'special-midnight-emerald',
    name: 'Midnight Emerald',
    category: 'Special Song',
    scheme: 'split-complementary',
    dominant: '#10231F',
    secondary: '#1D3E36',
    accent: '#E2C37D',
    lightest: '#F4F6F3',
    darkest: '#091411',
    backgroundPattern: 'subtle-waves',
    rationale: 'Deep forest charcoal paired with muted antique gold delivers rich, red-green-safe editorial contrast.',
  }),
] as const;

export function getPresetById(id: string): ColorThemePreset | undefined {
  return CURATED_THEMES.find((theme) => theme.id === id);
}

export function getPresetsByCategory(category: SongCategory): ColorThemePreset[] {
  return CURATED_THEMES.filter((theme) => theme.category === category);
}

/**
 * One-tap "Surprise me" picker that selects a tested preset, optionally scoped
 * by song category and excluding the currently active preset.
 */
export function pickSurprisePreset(
  category?: SongCategory,
  excludeId?: string,
  randomFn: () => number = Math.random,
): ColorThemePreset {
  const pool = category ? getPresetsByCategory(category) : [...CURATED_THEMES];
  const filtered = pool.filter((item) => item.id !== excludeId);
  const candidates = filtered.length > 0 ? filtered : pool;
  const idx = Math.floor(Math.min(0.999999, Math.max(0, randomFn())) * candidates.length);
  return candidates[idx];
}
