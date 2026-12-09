"""Text styles: built-in presets, resolution, clamping and legibility warnings.

Resolution order: song style_override > setlist theme > built-in Classic.
All clamping ranges live in config.py.
"""

from __future__ import annotations

from typing import Optional

import config
from models import (
    AccentLineStyle,
    PanelStyle,
    TextStyle,
    Theme,
    Warning,
)

# ---------------------------------------------------------------------------
# Built-in presets (editable defaults live conceptually in config.py)
# ---------------------------------------------------------------------------

def _glow(color: str, radius: float, opacity: int) -> dict:
    return {"color": color, "radius_pt": radius, "opacity": opacity}


def _shadow(color: str, blur: float, distance: float, angle: float, opacity: int) -> dict:
    return {"color": color, "blur_pt": blur, "distance_pt": distance,
            "angle_deg": angle, "opacity": opacity}


def _outline(color: str, width: float) -> dict:
    return {"color": color, "width_pt": width}


PRESETS: dict[str, Theme] = {}


def _register(name: str, theme: Theme) -> None:
    PRESETS[name] = theme


# Classic (DEFAULT): white body, gold cues, no effects, no panel.
_register("Classic", Theme(
    title=TextStyle(fill_color="FFFFFF", bold=True),
    body=TextStyle(fill_color="FFFFFF"),
    cue=TextStyle(fill_color="FFD700", italic=True),
    panel=PanelStyle(shape="none"),
    accent_line=AccentLineStyle(),
))

# Soft Glow: white body, glow #FFFFFF 8pt 60%.
_register("Soft Glow", Theme(
    title=TextStyle(fill_color="FFFFFF", bold=True),
    body=TextStyle(fill_color="FFFFFF", glow=_glow("FFFFFF", 8, 60)),
    cue=TextStyle(fill_color="FFD700", italic=True),
    panel=PanelStyle(shape="none"),
    accent_line=AccentLineStyle(),
))

# Gold Glow: title #FFD700 glow #FFB300 12pt 60%; body white glow 6pt 40%.
_register("Gold Glow", Theme(
    title=TextStyle(fill_color="FFD700", bold=True, glow=_glow("FFB300", 12, 60)),
    body=TextStyle(fill_color="FFFFFF", glow=_glow("FFFFFF", 6, 40)),
    cue=TextStyle(fill_color="FFD700", italic=True),
    panel=PanelStyle(shape="none"),
    accent_line=AccentLineStyle(),
))

# Neon: body #00E5FF glow #00E5FF 14pt 70%; title #FF4FD8 glow 16pt 70%.
_register("Neon", Theme(
    title=TextStyle(fill_color="FF4FD8", bold=True, glow=_glow("FF4FD8", 16, 70)),
    body=TextStyle(fill_color="00E5FF", glow=_glow("00E5FF", 14, 70)),
    cue=TextStyle(fill_color="FFD700", italic=True),
    panel=PanelStyle(shape="none"),
    accent_line=AccentLineStyle(),
))

# Clean Shadow: white text, shadow #000000 blur 6 distance 3 angle 45 opacity 60%.
_sh = _shadow("000000", 6, 3, 45, 60)
_register("Clean Shadow", Theme(
    title=TextStyle(fill_color="FFFFFF", bold=True, shadow=_sh),
    body=TextStyle(fill_color="FFFFFF", shadow=_sh),
    cue=TextStyle(fill_color="FFD700", italic=True, shadow=_sh),
    panel=PanelStyle(shape="none"),
    accent_line=AccentLineStyle(),
))

# Outlined: white fill, outline #000000 2pt.
_register("Outlined", Theme(
    title=TextStyle(fill_color="FFFFFF", bold=True, outline=_outline("000000", 2)),
    body=TextStyle(fill_color="FFFFFF", outline=_outline("000000", 2)),
    cue=TextStyle(fill_color="FFD700", italic=True, outline=_outline("000000", 2)),
    panel=PanelStyle(shape="none"),
    accent_line=AccentLineStyle(),
))

# Gold Gradient Title: title gradient #FFF3B0 to #FFB300 angle 90; body white with shadow.
_register("Gold Gradient Title", Theme(
    title=TextStyle(fill_color="FFF3B0", bold=True, gradient={"color1": "FFF3B0", "color2": "FFB300", "angle": 90}),
    body=TextStyle(fill_color="FFFFFF", shadow=_shadow("000000", 5, 2, 45, 50)),
    cue=TextStyle(fill_color="FFD700", italic=True),
    panel=PanelStyle(shape="none"),
    accent_line=AccentLineStyle(),
))

# Readable Panel: Classic text over rounded panel #000000 opacity 45%, padding 0.3in.
_register("Readable Panel", Theme(
    title=TextStyle(fill_color="FFFFFF", bold=True),
    body=TextStyle(fill_color="FFFFFF"),
    cue=TextStyle(fill_color="FFD700", italic=True),
    panel=PanelStyle(shape="rounded", fill_color="000000", opacity=45,
                     corner_radius=0.12, padding_in=0.3),
    accent_line=AccentLineStyle(),
))

# Sanctuary Gold: Gold gradient title, crisp shadowed body/cues, gold accent line.
_register("Sanctuary Gold", Theme(
    title=TextStyle(
        fill_color="FFF3B0",
        bold=True,
        gradient={"color1": "FFF3B0", "color2": "FFB300", "angle": 90},
        shadow=_shadow("000000", 8, 3, 45, 70),
    ),
    body=TextStyle(
        fill_color="FFFFFF",
        shadow=_shadow("000000", 8, 3, 45, 75),
    ),
    cue=TextStyle(
        fill_color="FFD700",
        italic=True,
        shadow=_shadow("000000", 5, 2, 45, 65),
    ),
    panel=PanelStyle(shape="none"),
    accent_line=AccentLineStyle(
        enabled=True,
        color="FFD700",
        width_pt=2.5,
        length_in=2.4,
        under="title",
    ),
))


def get_preset(name: str) -> Theme:
    return PRESETS.get(name, PRESETS["Classic"])


def preset_names() -> list[str]:
    return ["Classic"] + [n for n in PRESETS if n != "Classic"]


# ---------------------------------------------------------------------------
# Clamping
# ---------------------------------------------------------------------------

def clamp_text_style(style: TextStyle) -> TextStyle:
    """Clamp every effect parameter into its allowed range."""
    glow = style.glow
    if glow is not None:
        glow = dict(glow)
        glow["radius_pt"] = config.clamp(glow.get("radius_pt", 0), config.GLOW_RADIUS_MIN, config.GLOW_RADIUS_MAX)
        glow["opacity"] = config.clamp(glow.get("opacity", 0), config.OPACITY_MIN, config.OPACITY_MAX)
    outline = style.outline
    if outline is not None:
        outline = dict(outline)
        outline["width_pt"] = config.clamp(outline.get("width_pt", 0), config.OUTLINE_WIDTH_MIN, config.OUTLINE_WIDTH_MAX)
    shadow = style.shadow
    if shadow is not None:
        shadow = dict(shadow)
        shadow["blur_pt"] = config.clamp(shadow.get("blur_pt", 0), config.SHADOW_BLUR_MIN, config.SHADOW_BLUR_MAX)
        shadow["distance_pt"] = config.clamp(shadow.get("distance_pt", 0), config.SHADOW_DISTANCE_MIN, config.SHADOW_DISTANCE_MAX)
        shadow["angle_deg"] = config.clamp(shadow.get("angle_deg", 0), config.SHADOW_ANGLE_MIN, config.SHADOW_ANGLE_MAX)
        shadow["opacity"] = config.clamp(shadow.get("opacity", 0), config.OPACITY_MIN, config.OPACITY_MAX)
    ls = config.clamp(style.letter_spacing_pt, config.LETTER_SPACING_MIN, config.LETTER_SPACING_MAX)
    return TextStyle(fill_color=style.fill_color, gradient=style.gradient, outline=outline,
                     glow=glow, shadow=shadow, bold=style.bold, italic=style.italic,
                     all_caps=style.all_caps, letter_spacing_pt=ls)


def clamp_panel(panel: PanelStyle) -> PanelStyle:
    return PanelStyle(shape=panel.shape, fill_color=panel.fill_color,
                      opacity=config.clamp(panel.opacity, config.PANEL_OPACITY_MIN, config.PANEL_OPACITY_MAX),
                      border=panel.border,
                      corner_radius=config.clamp(panel.corner_radius, config.CORNER_RADIUS_MIN, config.CORNER_RADIUS_MAX),
                      padding_in=max(0.0, panel.padding_in))


def clamp_accent(accent: AccentLineStyle) -> AccentLineStyle:
    return AccentLineStyle(enabled=accent.enabled, color=accent.color,
                           width_pt=config.clamp(accent.width_pt, config.OUTLINE_WIDTH_MIN, config.OUTLINE_WIDTH_MAX),
                           length_in=max(0.0, accent.length_in), under=accent.under)


def clamp_theme(theme: Theme) -> Theme:
    return Theme(title=clamp_text_style(theme.title), body=clamp_text_style(theme.body),
                 cue=clamp_text_style(theme.cue), panel=clamp_panel(theme.panel),
                 accent_line=clamp_accent(theme.accent_line))


# ---------------------------------------------------------------------------
# Resolution
# ---------------------------------------------------------------------------

def resolve_theme(song, setlist_theme: Theme) -> Theme:
    """song style_override > setlist theme > built-in Classic."""
    if song.style_override is not None:
        return clamp_theme(song.style_override)
    return clamp_theme(setlist_theme)


# ---------------------------------------------------------------------------
# Legibility / contrast
# ---------------------------------------------------------------------------

def _linearize(channel: int) -> float:
    c = channel / 255.0
    return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4


def relative_luminance(rgb: tuple[int, int, int]) -> float:
    r, g, b = (_linearize(c) for c in rgb)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def contrast_ratio(l1: float, l2: float) -> float:
    hi, lo = max(l1, l2), min(l1, l2)
    return (hi + 0.05) / (lo + 0.05)


def _hex_rgb(hexstr: str) -> tuple[int, int, int]:
    h = hexstr.lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def legibility_warnings(theme: Theme, bg_luminance: float, has_panel: bool,
                        panel_fill_rgb: Optional[tuple[int, int, int]] = None) -> list[Warning]:
    """WCAG-style contrast + invisible-glow checks. Returns warnings."""
    warnings: list[Warning] = []
    eff_bg_lum = (
        relative_luminance(panel_fill_rgb)
        if (has_panel and panel_fill_rgb is not None)
        else bg_luminance
    )

    for role, style, label in (("title", theme.title, "title"), ("body", theme.body, "body"),
                               ("cue", theme.cue, "cue")):
        fg_lum = relative_luminance(_hex_rgb(style.fill_color))
        ratio = contrast_ratio(fg_lum, eff_bg_lum)
        if ratio < config.CONTRAST_THRESHOLD:
            warnings.append(Warning(
                code="low_contrast",
                message=f"{label} text contrast {ratio:.2f}:1 is below {config.CONTRAST_THRESHOLD}:1 "
                        f"against the background; may be hard to read.",
                slide_id="", severity="warning"))

    # Invisible glow: glow color nearly identical to the effective background.
    for role, style, label in (("title", theme.title, "title"), ("body", theme.body, "body"),
                               ("cue", theme.cue, "cue")):
        glow = style.glow
        if glow:
            glow_lum = relative_luminance(_hex_rgb(glow["color"]))
            if abs(glow_lum - eff_bg_lum) < 0.05:
                warnings.append(Warning(
                    code="invisible_glow",
                    message=f"{label} glow color is nearly identical to the background (invisible glow).",
                    slide_id="", severity="warning"))

    return warnings


def _bg_from_luminance(lum: float) -> tuple[int, int, int]:
    g = int(max(0, min(255, lum * 255)))
    return (g, g, g)


