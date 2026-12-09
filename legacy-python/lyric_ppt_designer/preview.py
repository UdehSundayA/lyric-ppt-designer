"""Pillow preview renderer for Slide models."""

from __future__ import annotations

from PIL import Image, ImageDraw, ImageFilter, ImageFont

import config
from fonts import FontMeasurer
from models import Slide


def _load_font(font_path: str | None, size_px: int) -> ImageFont.FreeTypeFont:
    try:
        return ImageFont.truetype(font_path or "arial.ttf", max(8, size_px))
    except Exception:
        return ImageFont.load_default()


def _hex_rgb(hexstr: str) -> tuple[int, int, int]:
    h = (hexstr or "FFFFFF").lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def render_slide(slide: Slide, width: int, height: int, measurer: FontMeasurer,
                 background=None) -> Image.Image:
    """Render a Slide model at an arbitrary target size."""
    target = Image.new("RGBA", (width, height), (20, 20, 25, 255))
    if background is not None:
        target = background.copy().resize((width, height), Image.Resampling.BILINEAR).convert("RGBA")
    sx = width / config.SLIDE_WIDTH_IN
    sy = height / config.SLIDE_HEIGHT_IN

    if slide.panel_rect:
        l, t, w, h = slide.panel_rect
        overlay = Image.new("RGBA", (width, height), (0, 0, 0, 0))
        odraw = ImageDraw.Draw(overlay)
        odraw.rounded_rectangle(
            (int(l * sx), int(t * sy), int((l + w) * sx), int((t + h) * sy)),
            radius=max(2, int(0.12 * sx)),
            fill=(0, 0, 0, 115),
        )
        target = Image.alpha_composite(target, overlay)

    draw = ImageDraw.Draw(target)

    if slide.accent_line_rect:
        l, t, w, h = slide.accent_line_rect
        line_h = max(2, int(round(h * sy)))
        draw.rectangle(
            (int(l * sx), int(t * sy), int((l + w) * sx), int(t * sy) + line_h),
            fill=(255, 215, 0, 255),
        )

    font_path = measurer.path
    for block in slide.blocks:
        if not block.runs:
            continue
        prepared: list[tuple[str, ImageFont.FreeTypeFont, float, float, object]] = []
        total_w = 0.0
        max_ascent = 0.0
        for run in block.runs:
            text = run.text.upper() if run.style.all_caps else run.text
            if not text:
                continue
            size_px = max(8, int(round(run.size_pt * sy / 72.0)))
            font = _load_font(font_path, size_px)
            w = float(font.getlength(text))
            ascent, _descent = font.getmetrics()
            max_ascent = max(max_ascent, float(ascent))
            prepared.append((text, font, w, float(ascent), run.style))
            total_w += w
        if not prepared:
            continue

        x = (block.left_in + block.width_in / 2.0) * sx - total_w / 2.0
        y_top = block.top_in * sy
        for text, font, w, ascent, style in prepared:
            y = y_top + (max_ascent - ascent)
            fill = (*_hex_rgb(style.fill_color), 255)
            if style.shadow:
                off = max(1, int(round(style.shadow.get("distance_pt", 3) * sy / 72.0)))
                draw.text((x + off, y + off), text, font=font, fill=(0, 0, 0, 180))
            draw.text((x, y), text, font=font, fill=fill)
            x += w
    return target.convert("RGB")
