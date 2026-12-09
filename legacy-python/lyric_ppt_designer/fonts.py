"""Font discovery, measurement and glyph-coverage checking.

Discovers installed fonts by reading each file's FAMILY NAME (fontTools /
Pillow), never by guessing from filenames. Provides a measurer that loads a
font at a point size and reports widths / line heights in points (1pt = 1px
at 72dpi, so no DPI conversion is needed).
"""

from __future__ import annotations

import os
from dataclasses import dataclass
from functools import lru_cache
from typing import Optional

from PIL import ImageFont

from config import DEFAULT_FONT_FAMILY, FALLBACK_FONT_FAMILY, FONT_DIRS, FONT_EXTENSIONS

_USER_FONT_FAMILIES: dict[str, str] = {}


def register_user_font(path: str) -> Optional[str]:
    """Register a user-selected font file for preview and measurement only."""
    if not os.path.isfile(path):
        return None
    family = _family_name(path)
    if family:
        _USER_FONT_FAMILIES[family.lower()] = os.path.abspath(path)
        find_font_path.cache_clear()
    return family


@dataclass(frozen=True)
class FontInfo:
    family: str
    path: str
    is_regular: bool


def _expand_font_dirs() -> list[str]:
    dirs = []
    for d in FONT_DIRS:
        d = os.path.expandvars(d)
        if os.path.isdir(d):
            dirs.append(d)
    return dirs


@lru_cache(maxsize=None)
def _ttfont(path: str):
    from fontTools.ttLib import TTFont
    return TTFont(path, fontNumber=0, lazy=True)


def _family_name(path: str) -> Optional[str]:
    try:
        tt = _ttfont(path)
        name = tt.get("name")
        if name is None:
            return None
        for nid in (1, 16, 3):
            try:
                nm = name.getName(nid, 3, 1, 0x409) or name.getName(nid, 1, 0, 0)
            except Exception:
                nm = None
            if nm is not None:
                try:
                    val = nm.toUnicode()
                except Exception:
                    val = nm.string.decode("utf-16", "ignore") if nm.string else ""
                if val:
                    return val.split(",")[0].strip()
    except Exception:
        return None
    return None


def _subfamily(path: str) -> str:
    try:
        tt = _ttfont(path)
        name = tt.get("name")
        if name is None:
            return ""
        nm = name.getName(2, 3, 1, 0x409) or name.getName(2, 1, 0, 0)
        if nm is not None:
            try:
                return nm.toUnicode()
            except Exception:
                return nm.string.decode("utf-16", "ignore") if nm.string else ""
    except Exception:
        pass
    return ""


def _is_regular(subfamily: str) -> bool:
    sf = subfamily.strip().lower()
    if not sf:
        return True
    if sf in ("regular", "normal", "roman"):
        return True
    if "italic" in sf or "oblique" in sf:
        return False
    if "bold" in sf and "italic" not in sf:
        return False
    return True


def discover_fonts() -> list[FontInfo]:
    seen: dict[str, FontInfo] = {}
    for d in _expand_font_dirs():
        for root, _dirs, files in os.walk(d):
            for fn in files:
                if not fn.lower().endswith(FONT_EXTENSIONS):
                    continue
                path = os.path.join(root, fn)
                try:
                    family = _family_name(path)
                except Exception:
                    family = None
                if not family:
                    continue
                sub = _subfamily(path)
                regular = _is_regular(sub)
                key = family.lower()
                existing = seen.get(key)
                if existing is None:
                    seen[key] = FontInfo(family, path, regular)
                elif regular and not existing.is_regular:
                    seen[key] = FontInfo(family, path, True)
    return sorted(seen.values(), key=lambda f: f.family.lower())


@lru_cache(maxsize=None)
def find_font_path(family: str) -> Optional[str]:
    registered = _USER_FONT_FAMILIES.get(family.lower())
    if registered:
        return registered
    for f in discover_fonts():
        if f.family.lower() == family.lower():
            return f.path
    return None


@lru_cache(maxsize=None)
def load_user_font(path: str) -> Optional[str]:
    return _family_name(path)


def is_font_installed(family: str) -> bool:
    return find_font_path(family) is not None


class FontMeasurer:
    """Measures text width and line height for a font at given point sizes."""

    def __init__(self, family: str = DEFAULT_FONT_FAMILY):
        self.family = family
        self.path: Optional[str] = find_font_path(family)
        self._fonts: dict[tuple[str, int], ImageFont.FreeTypeFont] = {}
        self._metrics: dict[int, float] = {}

    def _font_at(self, size_pt: int) -> ImageFont.FreeTypeFont:
        size = max(1, int(round(size_pt)))
        key = (self.path or "", size)
        if key not in self._fonts:
            p = self.path
            if p is None or not os.path.exists(p):
                p = find_font_path(FALLBACK_FONT_FAMILY)
            try:
                self._fonts[key] = ImageFont.truetype(p or "arial.ttf", size)
            except Exception:
                self._fonts[key] = ImageFont.load_default()
        return self._fonts[key]

    def measure_width(self, text: str, size_pt: float) -> float:
        if not text:
            return 0.0
        font = self._font_at(int(round(size_pt)))
        return float(font.getlength(text))

    def line_height(self, size_pt: float) -> float:
        size = max(1, int(round(size_pt)))
        if size not in self._metrics:
            font = self._font_at(size)
            ascent, descent = font.getmetrics()
            self._metrics[size] = float(ascent) + float(descent)
        return self._metrics[size]

    def max_line_height(self, sizes: list[float]) -> float:
        if not sizes:
            return 0.0
        return max(self.line_height(s) for s in sizes)


@lru_cache(maxsize=None)
def _cmap(path: str) -> dict[int, None]:
    from fontTools.ttLib import TTFont
    tt = TTFont(path, lazy=True)
    cmap: dict[int, None] = {}
    for table in tt["cmap"].tables:
        try:
            cmap.update(table.cmap)
        except Exception:
            continue
    return cmap


def missing_glyphs(path: str, text: str) -> set[str]:
    if not path or not os.path.exists(path):
        return set(text)
    cmap = _cmap(path)
    missing: set[str] = set()
    for ch in text:
        if ord(ch) not in cmap:
            missing.add(ch)
    return missing



