"""Background generation and image processing.

Produces a 1920x1080 RGB PIL Image for every background mode. Auto backgrounds
are deterministic per song (seeded from a stable hash of the song id).
"""

from __future__ import annotations

import hashlib
import math
import os
import random
from typing import Optional

from PIL import Image, ImageDraw, ImageFilter, ImageOps

import config
from models import BackgroundSpec, Warning


def _seed_from_song(song_id: str, salt: str = "") -> int:
    key = f"{song_id}:{salt}" if salt else song_id
    digest = hashlib.sha256(key.encode("utf-8")).hexdigest()
    return int(digest[:16], 16)


def _palette(category: str, palette_name: Optional[str] = None) -> dict[str, str]:
    if palette_name and palette_name in config.WORSHIP_PALETTES:
        return config.WORSHIP_PALETTES[palette_name]
    return config.CATEGORY_PALETTES.get(category, config.CATEGORY_PALETTES["Praises"])


def _hex_to_rgb(hexstr: str) -> tuple[int, int, int]:
    h = hexstr.lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def _interpolate(c1: tuple[int, int, int], c2: tuple[int, int, int], t: float) -> tuple[int, int, int]:
    return tuple(int(c1[i] + (c2[i] - c1[i]) * t) for i in range(3))


def generate_auto_background(song_id: str, category: str,
                             palette_name: Optional[str] = None) -> Image.Image:
    """Deterministic 1920x1080 auto background: gradient + bokeh orbs + vignette."""
    rng = random.Random(_seed_from_song(song_id, palette_name or category))
    pal = _palette(category, palette_name)
    c1 = _hex_to_rgb(pal["color1"])
    c2 = _hex_to_rgb(pal["color2"])
    orb = _hex_to_rgb(pal["orb"])

    w, h = config.AUTO_BG_SIZE
    column = Image.new("RGB", (1, h))
    draw = ImageDraw.Draw(column)
    for y in range(h):
        t = y / max(1, h - 1)
        draw.line([(0, y), (0, y)], fill=_interpolate(c1, c2, t))
    img = column.resize((w, h), Image.Resampling.BILINEAR)

    orb_layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    odraw = ImageDraw.Draw(orb_layer)
    # Subtle top-center sanctuary glow
    odraw.ellipse([w * 0.25, -h * 0.25, w * 0.75, h * 0.45], fill=(*orb, 28))
    num_orbs = rng.randint(5, 9)
    for _ in range(num_orbs):
        ox = rng.uniform(0, w)
        oy = rng.uniform(0, h)
        radius = rng.uniform(90, 280)
        alpha = rng.randint(16, 42)
        odraw.ellipse([ox - radius, oy - radius, ox + radius, oy + radius],
                      fill=(*orb, alpha))
    orb_layer = orb_layer.filter(ImageFilter.GaussianBlur(radius=65))
    img = Image.alpha_composite(img.convert("RGBA"), orb_layer).convert("RGB")

    # Fast smooth vignette on low-res mask scaled up
    vw, vh = 160, 90
    vig_small = Image.new("L", (vw, vh), 0)
    cx, cy = vw / 2.0, vh / 2.0
    max_r = math.hypot(cx, cy)
    pix = vig_small.load()
    for y in range(vh):
        for x in range(vw):
            d = math.hypot(x - cx, y - cy) / max_r
            pix[x, y] = min(255, int(110 * d * d))
    vignette = vig_small.resize((w, h), Image.Resampling.BILINEAR).filter(
        ImageFilter.GaussianBlur(radius=40)
    )
    dark = Image.new("RGB", (w, h), (0, 0, 0))
    img = Image.composite(dark, img, vignette)
    return img


def _load_image(path: str) -> Optional[Image.Image]:
    try:
        img = Image.open(path)
        img = ImageOps.exif_transpose(img)
        img.load()
        return img
    except Exception:
        return None


def _prepare_custom_image(path: str) -> tuple[Optional[Image.Image], list[Warning]]:
    warnings: list[Warning] = []
    img = _load_image(path)
    if img is None:
        warnings.append(Warning(
            code="image_corrupt",
            message=f"Background image could not be read: {path}. Falling back to Auto.",
            slide_id="", severity="warning"))
        return None, warnings

    ow, oh = img.size
    if oh < config.MIN_BG_WARN_SIZE[1] or ow < config.MIN_BG_WARN_SIZE[0]:
        warnings.append(Warning(
            code="image_small",
            message=f"Background image {os.path.basename(path)} is smaller than "
                    f"{config.MIN_BG_WARN_SIZE[0]}x{config.MIN_BG_WARN_SIZE[1]}; "
                    f"it may look blurry when projected.",
            slide_id="", severity="warning"))

    if ow > config.AUTO_BG_SIZE[0] or oh > config.AUTO_BG_SIZE[1]:
        img.thumbnail(config.AUTO_BG_SIZE, Image.Resampling.LANCZOS)

    if img.mode != "RGB":
        img = img.convert("RGB")
    return img, warnings


def _fit_image(img: Image.Image, fit_mode: str, base_color: tuple[int, int, int]) -> Image.Image:
    w, h = config.AUTO_BG_SIZE
    iw, ih = img.size
    if fit_mode == config.FIT_STRETCH:
        return img.resize((w, h), Image.Resampling.LANCZOS)
    if fit_mode == config.FIT_FILL:
        scale = max(w / iw, h / ih)
        nw, nh = int(round(iw * scale)), int(round(ih * scale))
        resized = img.resize((nw, nh), Image.Resampling.LANCZOS)
        left = (nw - w) // 2
        top = (nh - h) // 2
        return resized.crop((left, top, left + w, top + h))
    scale = min(w / iw, h / ih)
    nw, nh = int(round(iw * scale)), int(round(ih * scale))
    resized = img.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas = Image.new("RGB", (w, h), base_color)
    canvas.paste(resized, ((w - nw) // 2, (h - nh) // 2))
    return canvas


def _apply_dim(img: Image.Image, dim_pct: int) -> Image.Image:
    if dim_pct <= 0:
        return img
    factor = 1.0 - dim_pct / 100.0
    return img.point(lambda p: int(p * factor))


def _average_luminance(img: Image.Image) -> float:
    small = img.convert("L").resize((64, 36), Image.Resampling.BILINEAR)
    raw = small.tobytes()
    return sum(raw) / max(1, len(raw))


def compose_background(spec: BackgroundSpec, song_id: str, category: str) -> tuple[Image.Image, list[Warning]]:
    warnings: list[Warning] = []
    base = _hex_to_rgb(_palette(category, spec.palette)["color2"])

    if spec.mode == config.BG_MODE_CUSTOM and spec.path:
        img, img_warnings = _prepare_custom_image(spec.path)
        warnings.extend(img_warnings)
        if img is None:
            img = generate_auto_background(song_id, category, spec.palette)
            warnings.append(Warning(
                code="image_fallback_auto",
                message="Custom background unavailable; using Auto background.",
                slide_id="", severity="warning"))
        else:
            img = _fit_image(img, spec.fit, base)
    elif spec.mode == config.BG_MODE_SOLID:
        img = Image.new("RGB", config.AUTO_BG_SIZE, _hex_to_rgb(spec.color or "000000"))
    else:
        img = generate_auto_background(song_id, category, spec.palette)

    img = _apply_dim(img, spec.dim_pct)
    lum = _average_luminance(img)
    if lum > 200:
        warnings.append(Warning(
            code="background_bright",
            message=f"Background is bright (luminance {lum:.0f}/255); white text may be hard to read. "
                    f"Increase dimming.",
            slide_id="", severity="warning"))
    return img, warnings


def resolve_background(song, category_backgrounds: dict[str, BackgroundSpec]) -> BackgroundSpec:
    if song.background.mode != config.BG_MODE_AUTO or song.background.path or song.background.palette:
        return song.background
    cat = category_backgrounds.get(song.category)
    if cat is not None and (cat.mode != config.BG_MODE_AUTO or cat.path or cat.palette):
        return cat
    return song.background



