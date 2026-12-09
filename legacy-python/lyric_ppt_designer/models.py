"""Immutable, serializable data models for Lyric PPT Designer.

All models are frozen dataclasses. Serialization helpers (to_dict/from_dict)
keep the JSON setlist human-readable and robust to schema drift.
"""

from __future__ import annotations

from dataclasses import dataclass, field, fields
from typing import Any, Optional
import uuid


def _new_id() -> str:
    return uuid.uuid4().hex


def _to_dict_value(value: Any) -> Any:
    if isinstance(value, list):
        return [_to_dict_value(v) for v in value]
    if isinstance(value, tuple):
        return [_to_dict_value(v) for v in value]
    if isinstance(value, dict):
        return {str(k): _to_dict_value(v) for k, v in value.items()}
    if hasattr(value, "to_dict"):
        return value.to_dict()
    return value


def _from_dict_value(cls: Any, value: Any) -> Any:
    if hasattr(cls, "from_dict"):
        return cls.from_dict(value)
    return value


@dataclass(frozen=True)
class Warning:
    """A single validation/legibility warning attached to a slide.

    One Warning model and one badge system are used for every warning kind
    (font, glyph, overflow, image, contrast). No parallel mechanisms.
    """

    code: str
    message: str
    slide_id: str
    severity: str = "warning"  # warning | info

    def to_dict(self) -> dict[str, Any]:
        return {
            "code": self.code,
            "message": self.message,
            "slide_id": self.slide_id,
            "severity": self.severity,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "Warning":
        return cls(
            code=str(data.get("code", "")),
            message=str(data.get("message", "")),
            slide_id=str(data.get("slide_id", "")),
            severity=str(data.get("severity", "warning")),
        )


@dataclass(frozen=True)
class TextStyle:
    """Appearance of a run of text. Effects never alter layout metrics."""

    fill_color: str = "FFFFFF"
    gradient: Optional[dict[str, Any]] = None  # {color1, color2, angle}
    outline: Optional[dict[str, Any]] = None  # {color, width_pt}
    glow: Optional[dict[str, Any]] = None  # {color, radius_pt, opacity}
    shadow: Optional[dict[str, Any]] = None  # {color, blur_pt, distance_pt, angle_deg, opacity}
    bold: bool = False
    italic: bool = False
    all_caps: bool = False
    letter_spacing_pt: float = 0.0

    def to_dict(self) -> dict[str, Any]:
        return {
            "fill_color": self.fill_color,
            "gradient": self.gradient,
            "outline": self.outline,
            "glow": self.glow,
            "shadow": self.shadow,
            "bold": self.bold,
            "italic": self.italic,
            "all_caps": self.all_caps,
            "letter_spacing_pt": self.letter_spacing_pt,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "TextStyle":
        return cls(
            fill_color=str(data.get("fill_color", "FFFFFF")),
            gradient=data.get("gradient"),
            outline=data.get("outline"),
            glow=data.get("glow"),
            shadow=data.get("shadow"),
            bold=bool(data.get("bold", False)),
            italic=bool(data.get("italic", False)),
            all_caps=bool(data.get("all_caps", False)),
            letter_spacing_pt=float(data.get("letter_spacing_pt", 0.0)),
        )


@dataclass(frozen=True)
class PanelStyle:
    """Backing panel behind text boxes. Not part of overlap checks."""

    shape: str = "none"  # none | rect | rounded
    fill_color: str = "000000"
    opacity: int = 45
    border: Optional[dict[str, Any]] = None  # {color, width_pt}
    corner_radius: float = 0.12  # inches
    padding_in: float = 0.3

    def to_dict(self) -> dict[str, Any]:
        return {
            "shape": self.shape,
            "fill_color": self.fill_color,
            "opacity": self.opacity,
            "border": self.border,
            "corner_radius": self.corner_radius,
            "padding_in": self.padding_in,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "PanelStyle":
        return cls(
            shape=str(data.get("shape", "none")),
            fill_color=str(data.get("fill_color", "000000")),
            opacity=int(data.get("opacity", 45)),
            border=data.get("border"),
            corner_radius=float(data.get("corner_radius", 0.12)),
            padding_in=float(data.get("padding_in", 0.3)),
        )


@dataclass(frozen=True)
class AccentLineStyle:
    """Decorative accent line under a title or cue."""

    enabled: bool = False
    color: str = "FFD700"
    width_pt: float = 3.0
    length_in: float = 2.0
    under: str = "title"  # title | cue

    def to_dict(self) -> dict[str, Any]:
        return {
            "enabled": self.enabled,
            "color": self.color,
            "width_pt": self.width_pt,
            "length_in": self.length_in,
            "under": self.under,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "AccentLineStyle":
        return cls(
            enabled=bool(data.get("enabled", False)),
            color=str(data.get("color", "FFD700")),
            width_pt=float(data.get("width_pt", 3.0)),
            length_in=float(data.get("length_in", 2.0)),
            under=str(data.get("under", "title")),
        )


@dataclass(frozen=True)
class Theme:
    """Complete text style theme: title, body, cue, panel, accent line."""

    title: TextStyle = field(default_factory=lambda: TextStyle(fill_color="FFFFFF", bold=True))
    body: TextStyle = field(default_factory=lambda: TextStyle(fill_color="FFFFFF"))
    cue: TextStyle = field(default_factory=lambda: TextStyle(fill_color="FFD700", italic=True))
    panel: PanelStyle = field(default_factory=PanelStyle)
    accent_line: AccentLineStyle = field(default_factory=AccentLineStyle)

    def to_dict(self) -> dict[str, Any]:
        return {
            "title": self.title.to_dict(),
            "body": self.body.to_dict(),
            "cue": self.cue.to_dict(),
            "panel": self.panel.to_dict(),
            "accent_line": self.accent_line.to_dict(),
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "Theme":
        return cls(
            title=TextStyle.from_dict(data.get("title", {})),
            body=TextStyle.from_dict(data.get("body", {})),
            cue=TextStyle.from_dict(data.get("cue", {})),
            panel=PanelStyle.from_dict(data.get("panel", {})),
            accent_line=AccentLineStyle.from_dict(data.get("accent_line", {})),
        )


@dataclass(frozen=True)
class TextRun:
    """A single run of text with its own size and style override."""

    text: str
    style: TextStyle = field(default_factory=TextStyle)
    size_pt: float = 60.0

    def to_dict(self) -> dict[str, Any]:
        return {
            "text": self.text,
            "style": self.style.to_dict(),
            "size_pt": self.size_pt,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "TextRun":
        return cls(
            text=str(data.get("text", "")),
            style=TextStyle.from_dict(data.get("style", {})),
            size_pt=float(data.get("size_pt", 60.0)),
        )


@dataclass(frozen=True)
class TextBlock:
    """One paragraph / text box on a slide.

    Runs share the box; body runs are 60pt, inline cue runs 28pt.
    Positions are in inches on the 13.333 x 7.5in canvas.
    """

    kind: str  # category | title | cue | lyrics
    runs: tuple[TextRun, ...] = field(default_factory=tuple)
    top_in: float = 0.0
    left_in: float = 0.0
    width_in: float = 0.0
    height_in: float = 0.0  # filled in by layout
    align: str = "center"
    name: str = ""

    def to_dict(self) -> dict[str, Any]:
        return {
            "kind": self.kind,
            "runs": [r.to_dict() for r in self.runs],
            "top_in": self.top_in,
            "left_in": self.left_in,
            "width_in": self.width_in,
            "height_in": self.height_in,
            "align": self.align,
            "name": self.name,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "TextBlock":
        return cls(
            kind=str(data.get("kind", "")),
            runs=tuple(TextRun.from_dict(r) for r in data.get("runs", [])),
            top_in=float(data.get("top_in", 0.0)),
            left_in=float(data.get("left_in", 0.0)),
            width_in=float(data.get("width_in", 0.0)),
            height_in=float(data.get("height_in", 0.0)),
            align=str(data.get("align", "center")),
            name=str(data.get("name", "")),
        )


@dataclass(frozen=True)
class Slide:
    """One rendered slide. Consumed identically by preview and pptx_builder."""

    id: str = field(default_factory=_new_id)
    song_id: str = ""
    kind: str = "lyrics"  # title | lyrics
    blocks: tuple[TextBlock, ...] = field(default_factory=tuple)
    background: Any = None  # BackgroundSpec (resolved)
    warnings: tuple[Warning, ...] = field(default_factory=tuple)
    panel_rect: Optional[tuple[float, float, float, float]] = None  # (l,t,w,h) in
    accent_line_rect: Optional[tuple[float, float, float, float]] = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "song_id": self.song_id,
            "kind": self.kind,
            "blocks": [b.to_dict() for b in self.blocks],
            "warnings": [w.to_dict() for w in self.warnings],
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "Slide":
        return cls(
            id=str(data.get("id", _new_id())),
            song_id=str(data.get("song_id", "")),
            kind=str(data.get("kind", "lyrics")),
            blocks=tuple(TextBlock.from_dict(b) for b in data.get("blocks", [])),
            warnings=tuple(Warning.from_dict(w) for w in data.get("warnings", [])),
        )


@dataclass(frozen=True)
class BackgroundSpec:
    """Per-song background. Resolution: song > category default > Auto."""

    mode: str = "auto"  # auto | custom | solid
    path: Optional[str] = None
    fit: str = "fill"  # fill | fit | stretch
    dim_pct: int = 40
    color: str = "000000"
    palette: Optional[str] = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "mode": self.mode,
            "path": self.path,
            "fit": self.fit,
            "dim_pct": self.dim_pct,
            "color": self.color,
            "palette": self.palette,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "BackgroundSpec":
        return cls(
            mode=str(data.get("mode", "auto")),
            path=data.get("path"),
            fit=str(data.get("fit", "fill")),
            dim_pct=int(data.get("dim_pct", 40)),
            color=str(data.get("color", "000000")),
            palette=data.get("palette"),
        )


@dataclass(frozen=True)
class CoverSlide:
    """Optional monthly theme / service cover slide."""

    header: str = ""
    kicker: str = ""
    title_lines: tuple[str, ...] = ()
    scripture_label: str = ""
    scripture_lines: tuple[str, ...] = ()
    footer: str = ""
    background: BackgroundSpec = field(
        default_factory=lambda: BackgroundSpec(mode="auto", palette="royal_night", dim_pct=15)
    )

    def to_dict(self) -> dict[str, Any]:
        return {
            "header": self.header,
            "kicker": self.kicker,
            "title_lines": list(self.title_lines),
            "scripture_label": self.scripture_label,
            "scripture_lines": list(self.scripture_lines),
            "footer": self.footer,
            "background": self.background.to_dict(),
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "CoverSlide":
        bg_data = data.get("background")
        bg = (
            BackgroundSpec.from_dict(bg_data)
            if bg_data is not None
            else BackgroundSpec(mode="auto", palette="royal_night", dim_pct=15)
        )
        return cls(
            header=str(data.get("header", "")),
            kicker=str(data.get("kicker", "")),
            title_lines=tuple(str(x) for x in data.get("title_lines", ())),
            scripture_label=str(data.get("scripture_label", "")),
            scripture_lines=tuple(str(x) for x in data.get("scripture_lines", ())),
            footer=str(data.get("footer", "")),
            background=bg,
        )


@dataclass(frozen=True)
class Song:
    """One song, identified by internal id (never by title)."""

    id: str = field(default_factory=_new_id)
    title: str = ""
    category: str = "Praises"
    lyrics: str = ""
    font_override: Optional[str] = None  # None = use setlist font
    background: BackgroundSpec = field(default_factory=BackgroundSpec)
    style_override: Optional[Theme] = None  # None = use setlist theme
    lines_per_slide: Optional[int] = None
    overflow_mode: Optional[str] = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "title": self.title,
            "category": self.category,
            "lyrics": self.lyrics,
            "font_override": self.font_override,
            "background": self.background.to_dict(),
            "style_override": self.style_override.to_dict() if self.style_override else None,
            "lines_per_slide": self.lines_per_slide,
            "overflow_mode": self.overflow_mode,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "Song":
        lps = data.get("lines_per_slide")
        om = data.get("overflow_mode")
        return cls(
            id=str(data.get("id", _new_id())),
            title=str(data.get("title", "")),
            category=str(data.get("category", "Praises")),
            lyrics=str(data.get("lyrics", "")),
            font_override=data.get("font_override"),
            background=BackgroundSpec.from_dict(data.get("background", {})),
            style_override=Theme.from_dict(data.get("style_override")) if data.get("style_override") else None,
            lines_per_slide=int(lps) if lps is not None else None,
            overflow_mode=str(om) if om is not None else None,
        )


@dataclass(frozen=True)
class Setlist:
    """Top-level document: songs plus setlist-wide font/theme/backgrounds."""

    schema_version: int = 1
    service_date: str = ""
    font: str = "Aloevera"
    theme: Theme = field(default_factory=Theme)
    lines_per_slide: int = 2
    overflow_mode: str = "auto_scale"
    songs: tuple[Song, ...] = field(default_factory=tuple)
    category_backgrounds: dict[str, BackgroundSpec] = field(default_factory=dict)
    cover: Optional[CoverSlide] = None
    show_title_slides: bool = True

    def to_dict(self) -> dict[str, Any]:
        return {
            "schema_version": self.schema_version,
            "service_date": self.service_date,
            "font": self.font,
            "theme": self.theme.to_dict(),
            "lines_per_slide": self.lines_per_slide,
            "overflow_mode": self.overflow_mode,
            "songs": [s.to_dict() for s in self.songs],
            "category_backgrounds": {k: v.to_dict() for k, v in self.category_backgrounds.items()},
            "cover": self.cover.to_dict() if self.cover else None,
            "show_title_slides": self.show_title_slides,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "Setlist":
        cover_data = data.get("cover")
        return cls(
            schema_version=int(data.get("schema_version", 1)),
            service_date=str(data.get("service_date", "")),
            font=str(data.get("font", "Aloevera")),
            theme=Theme.from_dict(data.get("theme", {})),
            lines_per_slide=int(data.get("lines_per_slide", 2)),
            overflow_mode=str(data.get("overflow_mode", "auto_scale")),
            songs=tuple(Song.from_dict(s) for s in data.get("songs", [])),
            category_backgrounds={
                str(k): BackgroundSpec.from_dict(v)
                for k, v in data.get("category_backgrounds", {}).items()
            },
            cover=CoverSlide.from_dict(cover_data) if cover_data else None,
            show_title_slides=bool(data.get("show_title_slides", True)),
        )



