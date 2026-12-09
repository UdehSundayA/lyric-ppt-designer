"""Builds a .pptx from immutable Slide models using native OOXML.

Key contract: inside every run's <a:rPr>, children MUST appear in schema order:
  ln, fill (solidFill/gradFill), effectLst (glow then outerShdw), latin/ea/cs.
python-pptx is used for the container; run-level formatting is written as raw
OOXMl to guarantee element order and avoid PowerPoint repair prompts.
"""

from __future__ import annotations

from dataclasses import replace
from io import BytesIO
from typing import Optional

from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.text import MSO_ANCHOR, MSO_AUTO_SIZE, PP_ALIGN
from pptx.enum.shapes import MSO_SHAPE, MSO_CONNECTOR
from pptx.util import Emu, Inches, Pt
from pptx.oxml.ns import qn
from lxml import etree

import config
from models import AccentLineStyle, BackgroundSpec, PanelStyle, Slide, TextRun
from backgrounds import compose_background, resolve_background
from styles import resolve_theme, legibility_warnings
from fonts import FontMeasurer


P_NS = "http://schemas.openxmlformats.org/presentationml/2006/main"
A_NS = "http://schemas.openxmlformats.org/drawingml/2006/main"
R_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"


def _el(tag: str) -> etree._Element:
    return etree.Element(qn(tag))


def _sub(parent: etree._Element, tag: str, attrib: Optional[dict] = None) -> etree._Element:
    el = etree.Element(qn(tag), attrib or {})
    parent.append(el)
    return el


def _set_run_font(run, family: str) -> None:
    """Set latin/ea/cs typeface on a run's rPr, placed after effectLst."""
    rPr = run._r.get_or_add_rPr()
    for tag in ("a:latin", "a:ea", "a:cs"):
        for el in rPr.findall(qn(tag)):
            rPr.remove(el)
    latin = _el("a:latin"); latin.set("typeface", family)
    ea = _el("a:ea"); ea.set("typeface", family)
    cs = _el("a:cs"); cs.set("typeface", family)
    effect = rPr.find(qn("a:effectLst"))
    if effect is not None:
        effect.addnext(latin); latin.addnext(ea); ea.addnext(cs)
    else:
        rPr.append(latin); rPr.append(ea); rPr.append(cs)


def _format_run(run, text_run, family: str) -> None:
    """Apply size, style and effects to a run with strict rPr child order."""
    rPr = run._r.get_or_add_rPr()
    style = text_run.style
    size_pt = text_run.size_pt

    # Attributes (order-independent).
    rPr.set("sz", str(int(round(size_pt * 100))))
    if style.bold:
        rPr.set("b", "1")
    if style.italic:
        rPr.set("i", "1")
    if style.all_caps:
        rPr.set("cap", "all")
    if style.letter_spacing_pt:
        rPr.set("spc", str(int(round(style.letter_spacing_pt * 100))))

    # Children in schema order: ln, fill, effectLst. Clear what we manage.
    for tag in ("a:ln", "a:solidFill", "a:gradFill", "a:pattFill", "a:effectLst"):
        for el in rPr.findall(qn(tag)):
            rPr.remove(el)

    # 1. ln (outline)
    if style.outline:
        w_pt = style.outline.get("width_pt", 1.0)
        ln = _el("a:ln")
        ln.set("w", str(int(round(w_pt * config.PT_TO_EMU))))
        ln.set("cap", "flat")
        sf = _sub(ln, "a:solidFill")
        clr = _sub(sf, "a:srgbClr")
        clr.set("val", str(style.outline.get("color", "000000")))
        rPr.insert(0, ln)

    # 2. fill
    if style.gradient:
        gf = _el("a:gradFill")
        gf.set("rotWithShape", "1")
        gs_lst = _sub(gf, "a:gsLst")
        g1 = _sub(gs_lst, "a:gs"); g1.set("pos", "0")
        c1 = _sub(g1, "a:srgbClr"); c1.set("val", str(style.gradient.get("color1", "FFFFFF")))
        g2 = _sub(gs_lst, "a:gs"); g2.set("pos", "100000")
        c2 = _sub(g2, "a:srgbClr"); c2.set("val", str(style.gradient.get("color2", "FFFFFF")))
        lin = _sub(gf, "a:lin")
        lin.set("ang", str(int(round(style.gradient.get("angle", 90) * 60000))))
        lin.set("scaled", "1")
        # insert fill after ln (or at start)
        insert_at = 1 if rPr.find(qn("a:ln")) is not None else 0
        rPr.insert(insert_at, gf)
    else:
        sf = _el("a:solidFill")
        clr = _sub(sf, "a:srgbClr")
        clr.set("val", str(style.fill_color or "FFFFFF"))
        insert_at = 1 if rPr.find(qn("a:ln")) is not None else 0
        rPr.insert(insert_at, sf)

    # 3. effectLst (glow then outerShdw)
    has_effect = style.glow or style.shadow
    if has_effect:
        elst = _el("a:effectLst")
        if style.glow:
            g = style.glow
            glow = _sub(elst, "a:glow")
            glow.set("rad", str(int(round(g.get("radius_pt", 8) * config.PT_TO_EMU))))
            gc = _sub(glow, "a:srgbClr")
            gc.set("val", str(g.get("color", "FFFFFF")))
            alpha = _sub(gc, "a:alpha")
            alpha.set("val", str(int(g.get("opacity", 60) * 1000)))
        if style.shadow:
            sh = style.shadow
            shdw = _sub(elst, "a:outerShdw")
            shdw.set("blurRad", str(int(round(sh.get("blur_pt", 6) * config.PT_TO_EMU))))
            shdw.set("dist", str(int(round(sh.get("distance_pt", 3) * config.PT_TO_EMU))))
            shdw.set("dir", str(int(round(sh.get("angle_deg", 45) * 60000))))
            shdw.set("algn", "ctr")
            shdw.set("rotWithShape", "0")
            sc = _sub(shdw, "a:srgbClr")
            sc.set("val", str(sh.get("color", "000000")))
            sa = _sub(sc, "a:alpha")
            sa.set("val", str(int(sh.get("opacity", 60) * 1000)))
        # insert effectLst after fill (after ln/solidFill/gradFill)
        after = rPr.find(qn("a:gradFill"))
        if after is None:
            after = rPr.find(qn("a:solidFill"))
        if after is None:
            after = rPr.find(qn("a:ln"))
        if after is not None:
            after.addnext(elst)
        else:
            rPr.insert(0, elst)

    # Font family last -> latin/ea/cs go after effectLst.
    run.text = text_run.text
    _set_run_font(run, family)


def _add_textbox(slide, top_in, left_in, width_in, height_in, name):
    tb = slide.shapes.add_textbox(Inches(left_in), Inches(top_in),
                                  Inches(width_in), Inches(height_in))
    tb.name = name
    tf = tb.text_frame
    tf.word_wrap = True
    tf.auto_size = MSO_AUTO_SIZE.NONE
    tf.vertical_anchor = MSO_ANCHOR.TOP
    tf.margin_left = Inches(config.TEXT_INSET_LR_IN)
    tf.margin_right = Inches(config.TEXT_INSET_LR_IN)
    tf.margin_top = Inches(config.TEXT_INSET_TB_IN)
    tf.margin_bottom = Inches(config.TEXT_INSET_TB_IN)
    return tb, tf


def _fill_paragraph(tf, runs, family, space_after_pt, first=False):
    p = tf.paragraphs[0] if first and not tf.paragraphs[0].runs else tf.add_paragraph()
    p.alignment = PP_ALIGN.CENTER
    p.line_spacing = config.LINE_SPACING
    if space_after_pt:
        p.space_after = Pt(space_after_pt)
    for text, size_pt, style in runs:
        run = p.add_run()
        run.text = text
        tr = TextRun(text=text, size_pt=size_pt, style=style)
        _format_run(run, tr, family)
    return p


def _insert_native_background(slide, image_bytes: bytes, mode: str, color: str = "000000"):
    """Insert <p:bg> as FIRST child of <p:cSld> (before <p:spTree>)."""
    cSld = slide.element.find(qn("p:cSld"))
    if cSld is None:
        return
    bg = _el("p:bg")
    bgPr = _sub(bg, "p:bgPr")
    if mode == config.BG_MODE_SOLID:
        sf = _sub(bgPr, "a:solidFill")
        clr = _sub(sf, "a:srgbClr")
        clr.set("val", color)
    else:
        blip_fill = _sub(bgPr, "a:blipFill")
        blip_fill.set("dpi", "0")
        blip_fill.set("rotWithShape", "1")
        image_part, rId = slide.part.get_or_add_image_part(BytesIO(image_bytes))
        blip = _sub(blip_fill, "a:blip")
        blip.set(qn("r:embed"), rId)
        _sub(blip_fill, "a:srcRect")
        stretch = _sub(blip_fill, "a:stretch")
        _sub(stretch, "a:fillRect")
        _sub(bgPr, "a:effectLst")
    cSld.insert(0, bg)


def _add_panel(slide, panel: PanelStyle, rect: tuple[float, float, float, float]):
    l, t, w, h = rect
    if w <= 0 or h <= 0:
        return
    shape_type = MSO_SHAPE.ROUNDED_RECTANGLE if panel.shape == "rounded" else MSO_SHAPE.RECTANGLE
    sp = slide.shapes.add_shape(shape_type, Inches(l), Inches(t), Inches(w), Inches(h))
    sp.name = "Panel"
    sp.shadow.inherit = False
    # Fill with alpha (clear any default fill/line first).
    spPr = sp._element.spPr
    for tag in ("a:noFill", "a:solidFill", "a:gradFill", "a:pattFill", "a:ln"):
        for el in spPr.findall(qn(tag)):
            spPr.remove(el)
    solidFill = _sub(spPr, "a:solidFill")
    clr = _sub(solidFill, "a:srgbClr")
    clr.set("val", panel.fill_color)
    alpha = _sub(clr, "a:alpha")
    alpha.set("val", str(int(panel.opacity * 1000)))
    # Border (or explicit noFill line so theme default border is suppressed).
    ln = _sub(spPr, "a:ln")
    if panel.border:
        ln.set("w", str(int(round(panel.border.get("width_pt", 1.0) * config.PT_TO_EMU))))
        ln.set("cap", "flat")
        sf = _sub(ln, "a:solidFill")
        c = _sub(sf, "a:srgbClr")
        c.set("val", str(panel.border.get("color", "000000")))
    else:
        _sub(ln, "a:noFill")
    # Corner radius adjustment for rounded rect.
    if panel.shape == "rounded" and panel.corner_radius:
        try:
            adj = max(0.0, min(1.0, panel.corner_radius / 0.25))
            sp.adjustments[0] = adj
        except Exception:
            pass


def _add_accent_line(slide, accent: AccentLineStyle, rect: tuple[float, float, float, float]):
    if not accent.enabled:
        return
    l, t, w, _h = rect
    conn = slide.shapes.add_connector(MSO_CONNECTOR.STRAIGHT, Inches(l), Inches(t),
                                      Inches(l + w), Inches(t))
    conn.name = "AccentLine"
    conn.line.color.rgb = RGBColor.from_string(accent.color)
    conn.line.width = Pt(accent.width_pt)
    conn.shadow.inherit = False


def _build_slide(prs, blank, slide_model: Slide, theme, family: str,
                 category: str = "Praises",
                 bg_cache: Optional[dict] = None) -> None:
    s = prs.slides.add_slide(blank)
    bg = slide_model.background
    if bg is not None:
        key = (bg, slide_model.song_id, category)
        if bg_cache is not None and key in bg_cache:
            png_bytes = bg_cache[key]
        else:
            img, _ = compose_background(bg, slide_model.song_id, category)
            buf = BytesIO()
            img.save(buf, format="PNG")
            png_bytes = buf.getvalue()
            if bg_cache is not None:
                bg_cache[key] = png_bytes
        mode = bg.mode if isinstance(bg, BackgroundSpec) else config.BG_MODE_AUTO
        color = getattr(bg, "color", "000000")
        _insert_native_background(s, png_bytes, mode, color)
    # Panel first (behind), then accent line, then text boxes (z-order).
    if slide_model.panel_rect:
        _add_panel(s, theme.panel, slide_model.panel_rect)
    if slide_model.accent_line_rect:
        accent = theme.accent_line
        if slide_model.song_id == "__cover__" and not accent.enabled:
            accent = AccentLineStyle(enabled=True, color="FFD700", width_pt=3.0, length_in=3.2)
        _add_accent_line(s, accent, slide_model.accent_line_rect)
    for i, block in enumerate(slide_model.blocks):
        tb, tf = _add_textbox(s, block.top_in, block.left_in, block.width_in, block.height_in, block.name)
        runs = [(run.text, run.size_pt, run.style) for run in block.runs]
        _fill_paragraph(tf, runs, family, config.SPACE_AFTER_PT, first=(i == 0))


def build_deck(setlist, output_path: Optional[str] = None):
    """Build the full .pptx from a Setlist. Returns the Presentation."""
    from layout import build_cover_slide, build_slides
    prs = Presentation()
    prs.slide_width = Emu(config.SLIDE_WIDTH_EMU)
    prs.slide_height = Emu(config.SLIDE_HEIGHT_EMU)
    blank = prs.slide_layouts[6]
    bg_cache: dict = {}

    if getattr(setlist, "cover", None) is not None:
        cover_theme = resolve_theme(
            type("_CoverStub", (), {"style_override": None})(),
            setlist.theme,
        )
        cover_slide = build_cover_slide(setlist.cover, cover_theme, FontMeasurer(setlist.font))
        _build_slide(prs, blank, cover_slide, cover_theme, setlist.font,
                     category="Worship", bg_cache=bg_cache)

    show_titles = getattr(setlist, "show_title_slides", True)
    for song in setlist.songs:
        theme = resolve_theme(song, setlist.theme)
        family = song.font_override or setlist.font
        bg_spec = resolve_background(song, setlist.category_backgrounds)
        lines_per_slide = song.lines_per_slide if song.lines_per_slide is not None else setlist.lines_per_slide
        overflow_mode = song.overflow_mode if song.overflow_mode is not None else setlist.overflow_mode
        slide_models = build_slides(song, theme, FontMeasurer(family),
                                    overflow_mode, lines_per_slide,
                                    include_title=show_titles)
        for sm in slide_models:
            sm = replace(sm, background=bg_spec)
            _build_slide(prs, blank, sm, theme, family,
                         category=song.category, bg_cache=bg_cache)
    if output_path:
        prs.save(output_path)
    return prs



