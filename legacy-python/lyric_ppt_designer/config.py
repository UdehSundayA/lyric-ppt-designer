"""Central configuration for Lyric PPT Designer.

Every number lives here. Styles never change sizes or positions.
Values marked (est.) are engineering estimates, easy to change.
"""

from __future__ import annotations

# ---------------------------------------------------------------------------
# Slide canvas (16:9, blank layout)
# ---------------------------------------------------------------------------
SLIDE_WIDTH_IN = 13.333
SLIDE_HEIGHT_IN = 7.5
SLIDE_WIDTH_EMU = int(round(SLIDE_WIDTH_IN * 914400))
SLIDE_HEIGHT_EMU = int(round(SLIDE_HEIGHT_IN * 914400))
IN_TO_EMU = 914400
PT_TO_EMU = 12700
PT_TO_IN = 1.0 / 72.0

# ---------------------------------------------------------------------------
# Title slide geometry (styles never change sizes or positions)
# ---------------------------------------------------------------------------
CATEGORY_LABEL_TOP_IN = 1.4
CATEGORY_LABEL_SIZE_PT = 28
CATEGORY_LABEL_COLOR = "FFD700"  # gold
CATEGORY_LABEL_NAME = "CategoryLabel"

TITLE_TOP_IN = 2.2
TITLE_SIZE_PT = 100
TITLE_COLOR = "FFFFFF"
TITLE_NAME = "Title"

# ---------------------------------------------------------------------------
# Lyric slide geometry
# ---------------------------------------------------------------------------
CUE_TOP_IN = 1.4
CUE_SIZE_PT = 28
CUE_COLOR = "FFD700"  # gold
CUE_ITALIC = True
CUE_NAME = "Cue"

BODY_TOP_IN = 2.1
BODY_SIZE_PT = 60
BODY_COLOR = "FFFFFF"
BODY_BOX_WIDTH_IN = 12.333  # ~0.5in side margins on 13.333in slide
BODY_BOTTOM_MARGIN_IN = 0.4
BODY_NAME = "Lyrics"
BODY_ALIGN = "center"

# ---------------------------------------------------------------------------
# Text box defaults (apply to every text element)
# ---------------------------------------------------------------------------
TEXT_INSET_LR_IN = 0.1
TEXT_INSET_TB_IN = 0.0
LINE_SPACING = 1.0
ANCHOR = "top"
WRAP = True
AUTOFIT = False
SPACE_AFTER_PT = 6.0

# ---------------------------------------------------------------------------
# Measurement budget (points). 1pt = 1/72in. No DPI conversion.
# ---------------------------------------------------------------------------
BODY_BOX_WIDTH_PT = (BODY_BOX_WIDTH_IN - 2 * TEXT_INSET_LR_IN) * 72.0  # 873.6pt
VERTICAL_BUDGET_PT = (SLIDE_HEIGHT_IN - BODY_TOP_IN - BODY_BOTTOM_MARGIN_IN) * 72.0  # 360pt

# ---------------------------------------------------------------------------
# Overflow Auto-Scale font steps (est.)
# ---------------------------------------------------------------------------
BODY_MAX_PT = 60
BODY_MIN_PT = 44
BODY_STEP_PT = 6  # 60 -> 54 -> 48 -> 44
TITLE_MAX_PT = 100
TITLE_MIN_PT = 72
TITLE_STEP_PT = 4

# ---------------------------------------------------------------------------
# Fonts
# ---------------------------------------------------------------------------
DEFAULT_FONT_FAMILY = "Aloevera"
FALLBACK_FONT_FAMILY = "Arial"
FONT_DIRS = [
    r"C:\Windows\Fonts",
    r"%LOCALAPPDATA%\Microsoft\Windows\Fonts",
]
FONT_EXTENSIONS = (".ttf", ".otf", ".ttc")

# ---------------------------------------------------------------------------
# Overflow modes
# ---------------------------------------------------------------------------
OVERFLOW_AUTO_SCALE = "auto_scale"
OVERFLOW_SPLIT = "auto_split"
OVERFLOW_WARN = "warn_only"
OVERFLOW_MODES = (OVERFLOW_AUTO_SCALE, OVERFLOW_SPLIT, OVERFLOW_WARN)
DEFAULT_OVERFLOW_MODE = OVERFLOW_AUTO_SCALE

# ---------------------------------------------------------------------------
# Lines per slide
# ---------------------------------------------------------------------------
LINES_PER_SLIDE_CHOICES = (1, 2, 3)
DEFAULT_LINES_PER_SLIDE = 2

# ---------------------------------------------------------------------------
# Backgrounds
# ---------------------------------------------------------------------------
BG_MODE_AUTO = "auto"
BG_MODE_CUSTOM = "custom"
BG_MODE_SOLID = "solid"
BG_MODES = (BG_MODE_AUTO, BG_MODE_CUSTOM, BG_MODE_SOLID)
DEFAULT_BG_MODE = BG_MODE_AUTO

AUTO_BG_SIZE = (1920, 1080)
MIN_BG_WARN_SIZE = (1280, 720)

FIT_FILL = "fill"
FIT_FIT = "fit"
FIT_STRETCH = "stretch"
FIT_MODES = (FIT_FILL, FIT_FIT, FIT_STRETCH)
DEFAULT_FIT_MODE = FIT_FILL

DEFAULT_DIM_PCT = 40
DIM_MIN_PCT = 0
DIM_MAX_PCT = 80

# Auto background palettes per category (base gradient + orb tint)
CATEGORY_PALETTES = {
    "Praises": {
        "color1": "8B4513",
        "color2": "3B1F0F",
        "orb": "FFD700",
    },
    "Worship": {
        "color1": "6A0DAD",
        "color2": "191970",
        "orb": "E6E6FA",
    },
    "Special Song": {
        "color1": "008B8B",
        "color2": "2F4F4F",
        "orb": "00FA9A",
    },
}

# Sanctuary-friendly worship palettes for auto backgrounds
WORSHIP_PALETTES = {
    "royal_night": {
        "color1": "10194A",
        "color2": "06091F",
        "orb": "F5C542",
    },
    "crimson_cross": {
        "color1": "4E101E",
        "color2": "16050A",
        "orb": "E89B3C",
    },
    "festive_gold": {
        "color1": "0D3324",
        "color2": "06150F",
        "orb": "F6C945",
    },
    "warm_amber": {
        "color1": "52280D",
        "color2": "1A0B04",
        "orb": "FFD166",
    },
    "royal_violet": {
        "color1": "361259",
        "color2": "110724",
        "orb": "D8B4FE",
    },
    "ocean_glory": {
        "color1": "0C2D5E",
        "color2": "051126",
        "orb": "67E8F9",
    },
}

# ---------------------------------------------------------------------------
# Categories
# ---------------------------------------------------------------------------
CATEGORIES = ("Praises", "Worship", "Special Song")
DEFAULT_CATEGORY = "Praises"

CATEGORY_LABELS = {
    "Praises": "• PRAISES •",
    "Worship": "• WORSHIP •",
    "Special Song": "• SPECIAL SONG •",
}

# ---------------------------------------------------------------------------
# Style clamping ranges
# ---------------------------------------------------------------------------
GLOW_RADIUS_MIN = 0
GLOW_RADIUS_MAX = 50
OPACITY_MIN = 0
OPACITY_MAX = 100
OUTLINE_WIDTH_MIN = 0
OUTLINE_WIDTH_MAX = 6
SHADOW_BLUR_MIN = 0
SHADOW_BLUR_MAX = 30
SHADOW_DISTANCE_MIN = 0
SHADOW_DISTANCE_MAX = 30
SHADOW_ANGLE_MIN = 0
SHADOW_ANGLE_MAX = 359
LETTER_SPACING_MIN = -5
LETTER_SPACING_MAX = 20
PANEL_OPACITY_MIN = 0
PANEL_OPACITY_MAX = 100
CORNER_RADIUS_MIN = 0.0
CORNER_RADIUS_MAX = 0.5

# ---------------------------------------------------------------------------
# Legibility
# ---------------------------------------------------------------------------
CONTRAST_THRESHOLD = 4.5

# ---------------------------------------------------------------------------
# UI defaults
# ---------------------------------------------------------------------------
WINDOW_DEFAULT_SIZE = "1280x760"
DEBOUNCE_MS = 300
AUTOSAVE_INTERVAL_S = 30

# ---------------------------------------------------------------------------
# Persistence
# ---------------------------------------------------------------------------
SCHEMA_VERSION = 1
APPDATA_DIR_NAME = "LyricPPTDesigner"
AUTOSAVE_FILENAME = "autosave.json"
SETTINGS_FILENAME = "settings.json"
DEFAULT_EXPORT_NAME_PREFIX = "Service_Songs"

# ---------------------------------------------------------------------------
# Preview approximation note (also in README)
# ---------------------------------------------------------------------------
PREVIEW_NOTE = (
    "Preview is a close approximation of PowerPoint, not pixel-identical. "
    "PowerPoint's glow/outline rendering differs from Pillow."
)


def category_label(category: str) -> str:
    """Return the category label text for a category."""
    return CATEGORY_LABELS.get(category, f"• {category.upper()} •")


def clamp(value: float, lo: float, hi: float) -> float:
    """Clamp value into [lo, hi]."""
    return max(lo, min(hi, value))
