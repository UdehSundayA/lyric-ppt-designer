# Lyric PPT Designer

**Lyric PPT Designer** turns pasted song lyrics into projector-ready, color-harmonized 16:9 PowerPoint (`.pptx`) presentations for youth church services. Designed for media volunteers working under time pressure—often on a phone right before service—it runs 100% client-side with offline IndexedDB persistence, a standalone OKLCH Color Harmony Engine, installable PWA support, and a shared-codebase Tauri v2 Windows desktop wrapper.

---

## Project Architecture

```text
├── public/
│   ├── favicon.svg              # Vector brand icon
│   └── icons/                   # Generated PWA icons (192, 512, maskable, Apple touch)
├── scripts/
│   └── generate-icons.mjs       # Zero-dependency PNG/ICO icon generator
├── src/
│   ├── types/                   # Domain models, export bundles, v2 extension interfaces
│   ├── db/                      # Dexie IndexedDB database (services, backgrounds, fonts, meta)
│   ├── parser/                  # Section-tag detector, 2/3-line chunker, orphan-word guard, auto-fit
│   ├── color/                   # Standalone OKLCH Color Harmony Engine (/src/color)
│   ├── backgrounds/             # Pure-TS PNG encoder, 6 procedural patterns, 16:9 cropper/compressor
│   ├── pptx/                    # PptxGenJS deck builder + JSZip OOXML theme palette injector
│   ├── store/                   # Zustand state + defaults + 300ms debounced IndexedDB autosave
│   ├── platform/                # Tauri native Save As dialog + Web Blob download fallback
│   ├── hooks/                   # Uploaded .ttf/.otf FontFace loader
│   └── components/              # Responsive 3-panel desktop & 4-tab mobile UI
├── src-tauri/                   # Tauri v2 Windows desktop wrapper (.msi / .exe NSIS)
├── legacy-python/               # Archived previous Python prototype
├── vite.config.ts               # Vite + Tailwind v4 + VitePWA offline Workbox config
└── vitest.config.ts             # Vitest unit test runner config
```

---

## Setup & Local Development

### Prerequisites
- **Node.js 20+** (verified on Node `v24.18.0` and `npm 11.17.0`)

### Install & Run
```bash
npm install
npm run dev
```
Open the URL printed by Vite (default `http://localhost:5173`).

### Tests, Typecheck & Production Build
```bash
npm test          # Runs all 41 Vitest unit tests (parser, Color Harmony Engine, PPTX/OOXML)
npm run typecheck # Strict TypeScript check (tsc -b --noEmit)
npm run build     # TypeScript + Vite production build + PWA Service Worker in dist/
npm run preview   # Serve the production PWA build locally
```

---

## Offline PWA Installation

Running `npm run build` outputs a complete Progressive Web App inside `dist/` with `manifest.webmanifest` and a Workbox Service Worker (`sw.js`) that precaches all JS, CSS, HTML, SVG, and PNG assets for full offline operation after the first visit.

- **Chrome / Edge (Desktop & Android):** Open the hosted/preview URL and click **Install app** in the address bar (or **Add to Home screen** in the browser menu).
- **Safari (iOS):** Tap **Share → Add to Home Screen**.
- **Media-team sharing offline:** Use **Export Setlist JSON** inside the Export dialog/tab to produce a self-contained `.json` bundle (including uploaded background images) and share it over WhatsApp. Another volunteer opens the app offline and taps **Import Setlist JSON**.

---

## Windows Desktop App (Tauri v2 `.msi` / `.exe`)

The exact same React + Vite web app wraps cleanly into an offline Windows desktop binary using Tauri v2 (`src-tauri/`), adding a native Windows **Save As** dialog so exports write directly to any chosen folder.

### Windows Build Prerequisites
1. **Rust toolchain** (`rustup`): https://rustup.rs/
2. **Microsoft Visual Studio C++ Build Tools** (Desktop development with C++ workload)
3. **WebView2 Runtime** (pre-installed on Windows 10/11)

### Build Commands
```bash
# Optional: regenerate PNG & ICO app icons
npm run icons:generate

# Run desktop app in hot-reload dev mode
npm run tauri:dev

# Build both Windows installers (.msi and NSIS setup .exe)
npm run tauri:build

# Or build a specific installer format:
npm run tauri:build:msi
npm run tauri:build:exe
```
Built installers are placed under `src-tauri/target/release/bundle/msi/` and `src-tauri/target/release/bundle/nsis/`.

> **Electron fallback note:** If a machine cannot install Rust/MSVC Build Tools, `dist/` can alternatively be wrapped with Electron (`BrowserWindow` loading `dist/index.html` + `dialog.showSaveDialog`), though Tauri v2 is configured as the primary lightweight target.

---

## Assumptions & Placeholder Defaults

Where specifications allowed flexibility, the following defaults were chosen and flagged with `// PLACEHOLDER DEFAULT` or `// PLACEHOLDER SUGGESTION` in code:

1. **Slide Geometry (`src/store/defaults.ts`):**
   - 16:9 widescreen (`13.333 in × 7.5 in`), `0.5 in` safe margins on all sides.
   - Lyrics block starts at `1.8 in` from the top (adjustable `0.8–3.5 in`).
   - Base dark overlay opacity starts at `0.45` (45%), automatically raised up to `0.88` whenever background luminance/busyness threatens the `7:1` lyric or `4.5:1` heading contrast target.
2. **Typography & Auto-Fit (`src/store/defaults.ts`, `src/parser/autoFit.ts`):**
   - Default font: `Aloevera`; Lyrics `60 pt`, Song Headings `100 pt` (capped at `72 pt` on the opening Service Title slide), Section Cues `28 pt`.
   - Auto-fit shrinks long lines in `4 pt` steps down to a `40 pt` floor and flags the slide with an amber warning badge.
3. **Chunking & Orphan-Word Guard (`src/parser/parseLyrics.ts`, `src/parser/sectionTags.ts`):**
   - Global default is `2` lines per slide (toggleable globally or overridden per song to `2` or `3`).
   - In 3-line mode, a `3n + 1` stanza rebalances `[3, 1]` → `[2, 2]`. In 2-line mode, a trailing single-word line merges onto the previous slide (`[2, 1]` → `[3]`), and multi-word lines bind their final two words with `\u00A0` so a lone orphan word is never stranded.
   - Standalone lines matching `Intro`, `Verse`, `Chorus`, `Bridge`, `Repeat`, `Tag`, or `Outro` (case-insensitive, with optional brackets, colons, numbers, Roman numerals, or `2x` repeat counts) become cues; full sentences starting with those words (e.g. `"Repeat the sounding joy"`) remain lyrics.
4. **Placeholder Curated Theme Palette Hexes (`src/color/presets.ts`):**
   All 12 starter themes are flagged `isPlaceholderSuggestion: true` and are freely editable via the Colors tab:

   | Category | Theme Name | Scheme | Dominant | Secondary | Accent | Lightest | Darkest |
   | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
   | **Praise** | Sunset Revival | Complementary | `#2D1645` | `#6B245C` | `#F2AE38` | `#FAF5EC` | `#140B21` |
   | **Praise** | Electric Coral | Split-Comp. | `#1B224C` | `#452A6E` | `#F58C64` | `#FBF4F0` | `#0E122B` |
   | **Praise** | Magenta Fire | Analogous | `#33123A` | `#7B1E62` | `#F6BA52` | `#FBF5F2` | `#18081C` |
   | **Praise** | Harvest Amber | Triadic | `#271E3D` | `#4C3360` | `#E99B3D` | `#FAF6EE` | `#130E20` |
   | **Worship** | Indigo Hush *(Default)* | Complementary | `#171C42` | `#2B3570` | `#E6AE4C` | `#F5F4F0` | `#0C1026` |
   | **Worship** | Still Waters | Analogous | `#0E2936` | `#1B495E` | `#78D2CE` | `#F1F7F8` | `#08171F` |
   | **Worship** | Velvet Violet | Split-Comp. | `#21183D` | `#3A2C68` | `#C7A9F4` | `#F6F3FA` | `#100C20` |
   | **Worship** | Northern Mist | Analogous | `#122238` | `#24455E` | `#8EC9E6` | `#F2F6FA` | `#0A1320` |
   | **Special Song** | Obsidian Gold | Complementary | `#18181D` | `#2D2C34` | `#DFB65C` | `#F6F4EF` | `#0E0E12` |
   | **Special Song** | Charcoal Silver | Monochromatic | `#1B1E24` | `#323742` | `#C4CCD9` | `#F4F5F7` | `#0F1115` |
   | **Special Song** | Espresso Copper | Analogous | `#221816` | `#3E2B26` | `#E0996E` | `#F8F4F1` | `#120C0B` |
   | **Special Song** | Midnight Emerald | Split-Comp. | `#10231F` | `#1D3E36` | `#E2C37D` | `#F4F6F3` | `#091411` |

5. **Image Compression & Focus Crop (`src/backgrounds/imageProcessor.ts`):**
   - Uploaded JPG/PNG/WebP images are cropped to 16:9 around the user's focus point, downscaled to a max width of `1920 px`, and stored as JPEG (`0.84` quality) for fast IndexedDB storage and universal PowerPoint/LibreOffice compatibility.

---

## Known Limitations & v2 Extension Points

- **Font Installation on Presenting PC:** `.ttf`/`.otf` fonts uploaded into the app render accurately in the browser's live preview (`FontFace` API), while PowerPoint stores the font family name in OOXML. Ensure non-system fonts like `Aloevera` are installed on the presenting Windows PC.
- **Tauri Native Compilation:** The `src-tauri/` Rust project and Windows bundle configuration are complete, but `cargo` / `rustc` were not installed in the build environment used to create this repo, so `.msi`/`.exe` installer compilation must be run on a Windows machine with Rust + MSVC Build Tools installed.
- **Out-of-Scope in v1 (clean interfaces in `src/types/extensions.ts`):** Undo/redo, full-screen preview, live projection mode, shared cloud song bank, PNG/PDF export, and user accounts.

---

## UX Rationale per Screen

- **Setlist / Songs Screen (`SetlistPanel.tsx`):** Volunteers setting up before service think in terms of the worship order first, so the left column (and `Songs` tab on phones) keeps service title, date, and the numbered song list together with large 44 px tap targets for moving songs up/down without fragile drag-and-drop on small screens. A collapsible **Saved** drawer lets a team member resume last week's autosaved service or start a new one without cluttering the main list.
- **Paste-First & Lyrics Editor (`PasteFirstEmpty.tsx`, `LyricsEditorPanel.tsx`):** Under time pressure, volunteers copy lyrics from WhatsApp, Planning Center, or browsers before thinking about backgrounds or colours. Starting on a clean paste area gets a fully styled 16:9 deck in two taps, while the active song editor provides one-tap section tag pills and per-song 2/3-line toggles right above the text box.
- **Dedicated Colors Tab (`ColorsPanel.tsx`, `HarmonyWheel.tsx`):** Colour theory can overwhelm non-designers, so safe defaults are surfaced visually through 12 live miniature slide previews and a one-tap **Surprise me** button, while curious volunteers can explore the OKLCH wheel, contrast bars, colour-blind simulator, and a manual picker guarded by a plain-language **Fix it** warning if an accent clashes.
- **Backgrounds & Layout Tabs (`BackgroundsPanel.tsx`, `LayoutPanel.tsx`):** Because backgrounds are optional, the panel frames Auto Harmony as the zero-effort default and separates photo upload (Gallery, Camera, Drag-and-Drop) with a visual tap-to-focus 16:9 cropper and reusable library actions (single song, category, all songs, shared pool). Typography and framing sliders sit cleanly in Layout with an explicit warning when selecting non-system fonts like `Aloevera`.
- **Live 16:9 Preview & Slide Strip (`SlidePreviewStage.tsx`, `SlideStrip.tsx`):** Scaling typography proportionally via `ResizeObserver` ensures volunteers see true line wrapping, safe margins, blur zones, and readability contrast scores (`AAA 7:1+`) before exporting. Putting Edit, Split, Merge, Move, and Delete directly above the horizontal slide strip keeps one-off chorus fixes fast without altering the raw pasted lyrics.
- **Export & Mobile Navigation (`ExportPanel.tsx`, `MobileBottomNav.tsx`):** On phones, a persistent four-tab bottom bar (`Songs`, `Edit`, `Preview`, `Export`) keeps everything within thumb reach for one-handed edits in the sound booth, while the Export screen surfaces a pre-flight summary (song/slide counts, font reminder, auto-fit warnings) alongside one-tap `.pptx` download and WhatsApp-friendly JSON bundle sharing.

---

## Colour-Theory Rationale for the Presets

- **Praise (Sunset Revival, Electric Coral, Magenta Fire, Harvest Amber):** Pairs deep plum, cobalt, or berry-violet backgrounds (`L ≈ 0.19–0.24`) with warm complementary or split-complementary gold, coral, and amber accents (`L ≈ 0.75–0.82`) computed in perceptually uniform OKLCH, delivering celebratory energy without blinding white glare or oversaturated neon clipping on projectors.
- **Worship (Indigo Hush, Still Waters, Velvet Violet, Northern Mist):** Uses analogous and soft complementary deep blues, teals, and violets with restrained chroma (`C ≤ 0.14`) and warm off-white lyrics (`#F1F7F8`–`#F6F3FA`, never harsh `#FFFFFF` on `#000000`) to keep eyes relaxed during slower, contemplative singing.
- **Special Song (Obsidian Gold, Charcoal Silver, Espresso Copper, Midnight Emerald):** Anchors lyrics on rich near-neutral obsidian, slate, espresso, or deep forest-charcoal (`L ≈ 0.13–0.20`) paired with a single muted metallic accent (champagne gold, pewter silver, burnished copper, or antique gold) for understated, high-contrast editorial focus.
