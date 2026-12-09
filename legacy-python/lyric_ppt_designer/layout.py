"""Layout engine: measurement, word-wrap simulation, overflow handling.

Consumes parser SlidePlan objects and font measurement to produce the
immutable Slide models. Both preview.py and pptx_builder.py consume these
Slide models; no layout logic is duplicated elsewhere.
"""

from __future__ import annotations

from dataclasses import replace
from typing import Optional

import config
from fonts import FontMeasurer, missing_glyphs
from models import (
    AccentLineStyle,
    BackgroundSpec,
    CoverSlide,
    PanelStyle,
    Slide,
    TextBlock,
    TextRun,
    TextStyle,
    Theme,
    Warning,
)
from parser import SlidePlan, split_inline_cues


def _pt(value_in: float) -> float:
    return value_in * 72.0


def _in(value_pt: float) -> float:
    return value_pt / 72.0


def _run_width(measurer: FontMeasurer, text: str, size_pt: float, style: TextStyle) -> float:
    """Width of a run in points, including ALL CAPS and letter spacing."""
    display = text.upper() if style.all_caps else text
    width = measurer.measure_width(display, size_pt)
    if style.letter_spacing_pt and len(display) > 1:
        width += style.letter_spacing_pt * (len(display) - 1)
    return width


def _visual_line_height(sizes: list[float], measurer: FontMeasurer) -> float:
    """Real line height from the font's ascent+descent for the largest size."""
    return measurer.max_line_height(sizes) if sizes else 0.0


def _style_for(role: str, theme: Theme) -> TextStyle:
    return {"title": theme.title, "body": theme.body, "cue": theme.cue}.get(role, theme.body)


def _segment_line(line: str, body_style: TextStyle, cue_style: TextStyle,
                  body_size: float, cue_size: float) -> list[tuple[str, float, bool, TextStyle]]:
    """Split a logical line into runs: (text, size, is_cue, style)."""
    runs: list[tuple[str, float, bool, TextStyle]] = []
    for seg_text, is_cue in split_inline_cues(line):
        if is_cue:
            runs.append((seg_text, cue_size, True, cue_style))
        else:
            for word in seg_text.split(" "):
                if word == "":
                    continue
                runs.append((word, body_size, False, body_style))
    return runs


def wrap_line(runs: list[tuple[str, float, bool, TextStyle]], measurer: FontMeasurer,
              max_width_pt: float, space_width_pt: float) -> list[list[tuple[str, float, bool, TextStyle]]]:
    """Simulate PowerPoint word-wrap.

    Returns a list of visual lines; each visual line is a list of runs.
    Breaks at spaces; breaks inside an over-long word only as a last resort.
    """
    if not runs:
        return [[]]

    visual: list[list[tuple[str, float, bool, TextStyle]]] = [[]]
    cur_width = 0.0

    for run in runs:
        text, size, _is_cue, style = run
        w = _run_width(measurer, text, size, style)
        if not visual[-1]:
            # First run on the line: always fits (even if over-wide; flagged later).
            visual[-1].append(run)
            cur_width = w
            continue
        # Try adding with a space.
        trial = cur_width + space_width_pt + w
        if trial <= max_width_pt:
            visual[-1].append(run)
            cur_width = trial
        else:
            # Start a new visual line even if the word itself is wider than max_width_pt.
            visual.append([run])
            cur_width = w
    return visual


def _coalesce_visual_line_runs(
    runs: list[tuple[str, float, bool, TextStyle]],
) -> list[tuple[str, float, bool, TextStyle]]:
    """Re-insert single spaces between wrapped tokens and merge identical runs."""
    if len(runs) <= 1:
        return list(runs)
    merged: list[tuple[str, float, bool, TextStyle]] = []
    for text, size, is_cue, style in runs:
        if not merged:
            merged.append((text, size, is_cue, style))
            continue
        prev_text, prev_size, prev_cue, prev_style = merged[-1]
        if prev_size == size and prev_cue == is_cue and prev_style == style:
            merged[-1] = (f"{prev_text} {text}", prev_size, prev_cue, prev_style)
        else:
            if prev_cue and not is_cue:
                merged.append((f" {text}", size, is_cue, style))
            else:
                merged[-1] = (f"{prev_text} ", prev_size, prev_cue, prev_style)
                merged.append((text, size, is_cue, style))
    return merged


def _space_width(measurer: FontMeasurer, size_pt: float) -> float:
    return measurer.measure_width(" ", size_pt)


def _body_left_in() -> float:
    return (config.SLIDE_WIDTH_IN - config.BODY_BOX_WIDTH_IN) / 2.0


def _block(kind: str, runs: list[tuple[str, float, bool, TextStyle]], top_in: float,
           width_in: float, name: str, measurer: FontMeasurer,
           left_in: Optional[float] = None) -> TextBlock:
    if left_in is None:
        left_in = _body_left_in()
    if kind == "lyrics":
        runs = _coalesce_visual_line_runs(runs)
    model_runs = tuple(TextRun(text=t, size_pt=s, style=st) for t, s, _ic, st in runs)
    sizes = [s for _t, s, _ic, _st in runs]
    height_in = _in(_visual_line_height(sizes, measurer)) if sizes else 0.0
    return TextBlock(kind=kind, runs=model_runs, top_in=top_in, left_in=left_in,
                     width_in=width_in, height_in=height_in, align=config.BODY_ALIGN, name=name)


def build_lyric_slide(slide_plan: SlidePlan, song_id: str, theme: Theme,
                      measurer: FontMeasurer, overflow_mode: str) -> Slide:
    warnings: list[Warning] = []
    body_style = _style_for("body", theme)
    cue_style = _style_for("cue", theme)
    max_width_pt = config.BODY_BOX_WIDTH_PT
    budget_pt = config.VERTICAL_BUDGET_PT

    logical_lines = list(slide_plan.lines)
    body_size, visual_lines, total_height, overflowed = _scale_body_size(
        logical_lines, measurer, body_style, cue_style, max_width_pt, budget_pt,
        overflow_mode, config.BODY_SIZE_PT)

    if overflowed:
        warnings.append(Warning(
            code="overflow",
            message=f"Lyric body exceeds the {config.VERTICAL_BUDGET_PT:.0f}pt budget even at "
                    f"{config.BODY_MIN_PT}pt; content may be cut off in PowerPoint.",
            slide_id="", severity="warning"))

    space_w = _space_width(measurer, body_size)
    for vl in visual_lines:
        for text, size, _ic, style in vl:
            if _run_width(measurer, text, size, style) > max_width_pt:
                warnings.append(Warning(
                    code="long_word",
                    message=f"Text overrun at {size:.0f}pt exceeds the body box width; "
                            f"it will overflow the slide.",
                    slide_id="", severity="warning"))
                break

    blocks: list[TextBlock] = []
    available_h_in = (config.SLIDE_HEIGHT_IN - config.BODY_BOTTOM_MARGIN_IN) - config.BODY_TOP_IN
    group_h_in = sum(
        _in(_visual_line_height([r[1] for r in vl], measurer)) for vl in visual_lines
    ) + max(0, len(visual_lines) - 1) * (config.SPACE_AFTER_PT / 72.0)
    top = config.BODY_TOP_IN + max(0.0, (available_h_in - group_h_in) * 0.35)
    if slide_plan.cue:
        cue_runs = [(slide_plan.cue, config.CUE_SIZE_PT, True, cue_style)]
        _visual_line_height([config.CUE_SIZE_PT], measurer)
        blocks.append(_block("cue", cue_runs, config.CUE_TOP_IN, config.BODY_BOX_WIDTH_IN,
                             config.CUE_NAME, measurer))

    for vl in visual_lines:
        sizes = [r[1] for r in vl]
        line_h = _visual_line_height(sizes, measurer)
        blocks.append(_block("lyrics", vl, top, config.BODY_BOX_WIDTH_IN, config.BODY_NAME,
                             measurer))
        top += _in(line_h) + config.SPACE_AFTER_PT / 72.0

    body_bottom_in = top
    if body_bottom_in > config.SLIDE_HEIGHT_IN - config.BODY_BOTTOM_MARGIN_IN:
        warnings.append(Warning(
            code="vertical_overflow",
            message="Lyric body extends below the slide bottom margin.",
            slide_id="", severity="warning"))

    all_text = " ".join([slide_plan.cue or ""] + list(logical_lines))
    missing = missing_glyphs(measurer.path or "", all_text)
    if missing:
        pretty = ", ".join(sorted(missing))
        warnings.append(Warning(
            code="glyph", message=f"Selected font may be missing glyphs: {pretty}",
            slide_id="", severity="warning"))

    panel_rect, accent_rect = _decor_geometry(theme, blocks, has_cue=bool(slide_plan.cue))

    return Slide(song_id=song_id, kind="lyrics", blocks=tuple(blocks),
                 warnings=tuple(warnings), panel_rect=panel_rect,
                 accent_line_rect=accent_rect, background=None)



def _wrap_logical_lines(logical_lines: list[str], measurer: FontMeasurer,
                        body_style: TextStyle, cue_style: TextStyle,
                        body_size: float, max_width_pt: float):
    """Wrap every logical line into visual lines.

    Returns (visual_lines, total_height_pt) where each visual line is a list of runs.
    Paragraph (logical line) spacing is applied between logical lines.
    """
    space_w = _space_width(measurer, body_size)
    visual_lines: list[list[tuple[str, float, bool, TextStyle]]] = []
    total_height = 0.0
    for i, line in enumerate(logical_lines):
        runs = _segment_line(line, body_style, cue_style, body_size, config.CUE_SIZE_PT)
        wrapped = wrap_line(runs, measurer, max_width_pt, space_w)
        para_height = 0.0
        for vl in wrapped:
            sizes = [r[1] for r in vl]
            para_height += _visual_line_height(sizes, measurer)
        total_height += para_height
        if i < len(logical_lines) - 1:
            total_height += config.SPACE_AFTER_PT
        visual_lines.extend(wrapped)
    return visual_lines, total_height


def _scale_body_size(logical_lines: list[str], measurer: FontMeasurer,
                     body_style: TextStyle, cue_style: TextStyle,
                     max_width_pt: float, budget_pt: float, overflow_mode: str,
                     start_size: float):
    """Pick a body size that fits the budget per overflow mode.

    Returns (chosen_size, visual_lines, total_height, overflowed_flag).
    """
    candidate_sizes: list[float] = []
    if overflow_mode == config.OVERFLOW_AUTO_SCALE:
        s = start_size
        while s >= config.BODY_MIN_PT:
            candidate_sizes.append(s)
            s -= config.BODY_STEP_PT
    else:
        candidate_sizes = [start_size]

    chosen_size = start_size
    visual_lines: list = []
    total_height = 0.0
    overflowed = False
    for size in candidate_sizes:
        vl, h = _wrap_logical_lines(logical_lines, measurer, body_style, cue_style,
                                    size, max_width_pt)
        chosen_size = size
        visual_lines = vl
        total_height = h
        if h <= budget_pt:
            return chosen_size, visual_lines, total_height, False
    overflowed = True
    return chosen_size, visual_lines, total_height, overflowed

def build_title_slide(song, theme: Theme, measurer: FontMeasurer) -> Slide:
    """Build the title slide for a song: category label + title."""
    warnings: list[Warning] = []
    cue_style = _style_for("cue", theme)
    title_style = _style_for("title", theme)
    max_width_pt = config.BODY_BOX_WIDTH_PT

    cat_text = config.category_label(song.category)
    cat_h = _visual_line_height([config.CATEGORY_LABEL_SIZE_PT], measurer)
    blocks: list[TextBlock] = [
        _block("category", [(cat_text, config.CATEGORY_LABEL_SIZE_PT, False, cue_style)],
               config.CATEGORY_LABEL_TOP_IN, config.BODY_BOX_WIDTH_IN, config.CATEGORY_LABEL_NAME, measurer),
    ]

    title_text = song.title.upper() if title_style.all_caps else song.title
    title_size = float(config.TITLE_SIZE_PT)
    title_w = _run_width(measurer, title_text, title_size, title_style)
    scaled = False
    if title_w > max_width_pt:
        s = title_size
        while s - config.TITLE_STEP_PT >= config.TITLE_MIN_PT:
            s -= config.TITLE_STEP_PT
            if _run_width(measurer, title_text, s, title_style) <= max_width_pt:
                title_size = float(s)
                scaled = True
                break

    if title_w > max_width_pt and not scaled:
        # Wrap multi-word titles cleanly onto multiple centered lines at TITLE_MIN_PT.
        title_size = float(config.TITLE_MIN_PT)
        words = [w for w in title_text.split(" ") if w]
        runs = [(w, title_size, False, title_style) for w in words]
        wrapped_title = wrap_line(runs, measurer, max_width_pt, _space_width(measurer, title_size))
        coalesced = [_coalesce_visual_line_runs(vl) for vl in wrapped_title]
        overwide = any(
            _run_width(measurer, r[0], r[1], r[3]) > max_width_pt
            for vl in coalesced for r in vl
        )
        t_top = config.TITLE_TOP_IN
        for idx, vl in enumerate(coalesced):
            blk = _block("title", vl, t_top, config.BODY_BOX_WIDTH_IN,
                         config.TITLE_NAME if idx == 0 else f"{config.TITLE_NAME}_{idx + 1}", measurer)
            blocks.append(blk)
            t_top = blk.top_in + blk.height_in + (config.SPACE_AFTER_PT / 72.0)
        if overwide or t_top > config.SLIDE_HEIGHT_IN - config.BODY_BOTTOM_MARGIN_IN:
            warnings.append(Warning(
                code="title_overflow",
                message="Title is too wide even at the minimum size; it may overflow.",
                slide_id="", severity="warning"))
        else:
            warnings.append(Warning(
                code="title_scaled",
                message=f"Title wrapped and scaled to {title_size:.0f}pt to fit.",
                slide_id="", severity="info"))
    else:
        if scaled:
            warnings.append(Warning(
                code="title_scaled",
                message=f"Title auto-scaled from {config.TITLE_SIZE_PT}pt to {title_size:.0f}pt to fit.",
                slide_id="", severity="info"))
        blocks.append(_block("title", [(title_text, title_size, False, title_style)],
                             config.TITLE_TOP_IN, config.BODY_BOX_WIDTH_IN, config.TITLE_NAME, measurer))

    cat_bottom = config.CATEGORY_LABEL_TOP_IN + _in(cat_h)
    if config.TITLE_TOP_IN < cat_bottom:
        warnings.append(Warning(
            code="overlap",
            message="Title overlaps the category label.",
            slide_id="", severity="warning"))

    panel_rect, accent_rect = _decor_geometry(theme, blocks, has_cue=False)

    missing = missing_glyphs(measurer.path or "", song.title + " " + cat_text)
    if missing:
        pretty = ", ".join(sorted(missing))
        warnings.append(Warning(
            code="glyph", message=f"Selected font may be missing glyphs: {pretty}",
            slide_id="", severity="warning"))

    return Slide(song_id=song.id, kind="title", blocks=tuple(blocks),
                 warnings=tuple(warnings), panel_rect=panel_rect,
                 accent_line_rect=accent_rect, background=None)


def _decor_geometry(theme: Theme, blocks: list[TextBlock], has_cue: bool):
    panel_rect = None
    accent_rect = None
    if theme.panel.shape != "none" and blocks:
        text_blocks = [b for b in blocks if b.kind in ("lyrics", "title")]
        if text_blocks:
            l = min(b.left_in for b in text_blocks) - theme.panel.padding_in
            t = min(b.top_in for b in text_blocks) - theme.panel.padding_in
            r = max(b.left_in + b.width_in for b in text_blocks) + theme.panel.padding_in
            btm = max(b.top_in + b.height_in for b in text_blocks) + theme.panel.padding_in
            l = max(0.0, l); t = max(0.0, t)
            r = min(config.SLIDE_WIDTH_IN, r); btm = min(config.SLIDE_HEIGHT_IN, btm)
            panel_rect = (l, t, r - l, btm - t)
    if theme.accent_line.enabled and blocks:
        target_kind = "cue" if (has_cue and theme.accent_line.under == "cue") else "title"
        ref = [b for b in blocks if b.kind == target_kind]
        target = ref or blocks[:1]
        if target:
            b = target[-1]
            x = _body_left_in()
            length = theme.accent_line.length_in
            l = x + (config.BODY_BOX_WIDTH_IN - length) / 2.0
            l = max(0.0, min(l, config.SLIDE_WIDTH_IN - length))
            t = b.top_in + b.height_in + 0.1
            t = min(t, config.SLIDE_HEIGHT_IN - 0.05)
            accent_rect = (l, t, length, theme.accent_line.width_pt / 72.0)
    return panel_rect, accent_rect


def _fit_single_line_size(measurer: FontMeasurer, text: str, start_pt: float,
                          min_pt: float, style: TextStyle, max_width_pt: float) -> float:
    size = start_pt
    while size > min_pt and _run_width(measurer, text, size, style) > max_width_pt:
        size -= 1.0
    return max(min_pt, size)


def build_cover_slide(cover: CoverSlide, theme: Theme, measurer: FontMeasurer) -> Slide:
    """Build the opening cover / theme slide for a service deck."""
    warnings: list[Warning] = []
    max_width_pt = config.BODY_BOX_WIDTH_PT
    blocks: list[TextBlock] = []

    shadow = {"color": "000000", "blur_pt": 8, "distance_pt": 3, "angle_deg": 45, "opacity": 75}
    header_style = TextStyle(fill_color="E8ECF5", bold=True, shadow=shadow)
    kicker_style = TextStyle(fill_color="FFD700", bold=True, shadow=shadow)
    title_gold_style = TextStyle(
        fill_color="FFF3B0",
        bold=True,
        gradient={"color1": "FFF3B0", "color2": "FFB300", "angle": 90},
        shadow=shadow,
    )
    title_white_style = TextStyle(fill_color="FFFFFF", bold=True, shadow=shadow)
    scripture_label_style = TextStyle(fill_color="FFD700", bold=True, shadow=shadow)
    scripture_style = TextStyle(fill_color="FFFFFF", bold=True, shadow=shadow)
    footer_style = TextStyle(fill_color="E6D5A7", italic=True, shadow=shadow)

    if cover.header:
        hdr_sz = _fit_single_line_size(measurer, cover.header, 20.0, 14.0, header_style, max_width_pt)
        blocks.append(_block(
            "category", [(cover.header, hdr_sz, False, header_style)],
            0.55, config.BODY_BOX_WIDTH_IN, "CoverHeader", measurer,
        ))

    if cover.kicker:
        kck_sz = _fit_single_line_size(measurer, cover.kicker, 24.0, 16.0, kicker_style, max_width_pt)
        blocks.append(_block(
            "cue", [(cover.kicker, kck_sz, False, kicker_style)],
            1.15, config.BODY_BOX_WIDTH_IN, "CoverKicker", measurer,
        ))

    title_size = 68.0
    if cover.title_lines:
        while title_size > 48.0:
            if all(_run_width(measurer, ln, title_size, title_white_style) <= max_width_pt
                   for ln in cover.title_lines):
                break
            title_size -= 2.0

    t_top = 1.85
    title_bottom = t_top
    for idx, line in enumerate(cover.title_lines):
        st = title_gold_style if idx == 0 else title_white_style
        blk = _block(
            "title", [(line, title_size, False, st)],
            t_top, config.BODY_BOX_WIDTH_IN, f"CoverTitle{idx + 1}", measurer,
        )
        blocks.append(blk)
        title_bottom = blk.top_in + blk.height_in
        t_top = title_bottom + 0.06

    accent_length = 3.2
    accent_left = _body_left_in() + (config.BODY_BOX_WIDTH_IN - accent_length) / 2.0
    accent_top = min(title_bottom + 0.12, 4.98)
    accent_rect = (accent_left, accent_top, accent_length, 3.0 / 72.0)

    if cover.scripture_label:
        blocks.append(_block(
            "cue", [(cover.scripture_label, 20.0, False, scripture_label_style)],
            5.15, config.BODY_BOX_WIDTH_IN, "CoverScriptureLabel", measurer,
        ))

    s_top = 5.50
    for idx, line in enumerate(cover.scripture_lines):
        s_sz = _fit_single_line_size(measurer, line, 24.0, 16.0, scripture_style, max_width_pt)
        blk = _block(
            "category", [(line, s_sz, False, scripture_style)],
            s_top, config.BODY_BOX_WIDTH_IN, f"CoverScripture{idx + 1}", measurer,
        )
        blocks.append(blk)
        s_top = blk.top_in + blk.height_in + 0.05

    if cover.footer:
        ftr_sz = _fit_single_line_size(measurer, cover.footer, 17.0, 12.0, footer_style, max_width_pt)
        blocks.append(_block(
            "category", [(cover.footer, ftr_sz, False, footer_style)],
            6.55, config.BODY_BOX_WIDTH_IN, "CoverFooter", measurer,
        ))

    all_text = " ".join(
        [cover.header, cover.kicker, *cover.title_lines,
         cover.scripture_label, *cover.scripture_lines, cover.footer]
    )
    missing = missing_glyphs(measurer.path or "", all_text)
    if missing:
        pretty = ", ".join(sorted(missing))
        warnings.append(Warning(
            code="glyph", message=f"Selected font may be missing glyphs: {pretty}",
            slide_id="", severity="warning"))

    return Slide(
        song_id="__cover__",
        kind="title",
        blocks=tuple(blocks),
        warnings=tuple(warnings),
        panel_rect=None,
        accent_line_rect=accent_rect,
        background=cover.background,
    )


def build_slides(song, theme: Theme, measurer: FontMeasurer,
                 overflow_mode: str, lines_per_slide: int,
                 include_title: bool = True) -> list[Slide]:
    """Pure pipeline: parser -> slide plans -> Slide models (single source of truth)."""
    from parser import parse
    _title, plans = parse(song.lyrics, lines_per_slide)
    slides: list[Slide] = []
    if plans:
        if include_title:
            slides.append(build_title_slide(song, theme, measurer))
        for plan in plans:
            slides.append(build_lyric_slide(plan, song.id, theme, measurer, overflow_mode))
    return slides


