"""Core unit tests for Lyric PPT Designer (headless, no tkinter)."""

import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

import pytest

import config
from fonts import FontMeasurer, discover_fonts, find_font_path, missing_glyphs, is_font_installed
from layout import build_slides
from models import Setlist, Song, Theme, BackgroundSpec, TextStyle
from parser import parse, detect_standalone_cue, split_inline_cues, normalize, _chunk_stanza
from styles import get_preset, preset_names, clamp_theme, legibility_warnings, resolve_theme
from backgrounds import generate_auto_background, compose_background, resolve_background
import pptx_builder
from pptx import Presentation
from pptx.oxml.ns import qn
import zipfile, re


# ---------------------------------------------------------------------------
# Parser
# ---------------------------------------------------------------------------

def test_cue_detection():
    assert detect_standalone_cue("[Chorus]") == "Chorus"
    assert detect_standalone_cue("Verse 2") == "Verse 2"
    assert detect_standalone_cue("(Bridge):") == "Bridge"
    assert detect_standalone_cue("Intro") == "Intro"
    assert detect_standalone_cue("Pre-Chorus") == "Pre-Chorus"
    assert detect_standalone_cue("Hallelujah") is None
    assert detect_standalone_cue("  repeat  ") == "Repeat"
    assert detect_standalone_cue("this is not a cue line") is None


def test_chunking_balanced():
    assert _chunk_stanza(["a", "b", "c", "d"], 2) == [("a", "b"), ("c", "d")]
    assert _chunk_stanza(["a", "b", "c", "d", "e"], 3) == [("a", "b", "c"), ("d", "e")]
    assert _chunk_stanza(list("abcdefg"), 3) == [("a", "b", "c"), ("d", "e"), ("f", "g")]
    assert _chunk_stanza(["a", "b"], 3) == [("a", "b")]
    assert _chunk_stanza(["a"], 3) == [("a",)]
    assert _chunk_stanza(["a", "b", "c", "d", "e"], 2) == [("a", "b"), ("c", "d"), ("e",)]


def test_inline_cues():
    segs = split_inline_cues("Hallelujah (All)")
    assert ("(All)", True) in segs
    segs = split_inline_cues("Shout [Echo] to the Lord")
    assert ("[Echo]", True) in segs


def test_parse_chunking_and_cue():
    _title, plans = parse("Verse 1\nL1\nL2\nL3\nL4\n\nChorus\nL5\nL6", 2)
    cues = [p.cue for p in plans]
    assert cues == ["Verse 1", "Verse 1", "Chorus"]
    sizes = [len(p.lines) for p in plans]
    assert sizes == [2, 2, 2]


def test_empty_lyrics():
    _title, plans = parse("", 2)
    assert plans == ()
    _title, plans = parse("   \n\n  ", 2)
    assert plans == ()


def test_normalize_smart_quotes():
    assert normalize("He\u2019s good\u2014nice") == "He's good-nice"
    assert normalize("a\n\n\n\nb") == "a\nb"


def test_special_chars_nfc():
    # Yoruba/Igbo marks
    text = "ọ ẹ ụ ṣ"
    assert unicodedata_is_nfc(text)


def unicodedata_is_nfc(text):
    import unicodedata
    return unicodedata.normalize("NFC", text) == text


# ---------------------------------------------------------------------------
# Layout
# ---------------------------------------------------------------------------

def _song(*args, lyrics=None, title="T", category="Praises"):
    if lyrics is not None:
        if args:
            title = args[0]
    elif args:
        lyrics = args[0]
    return Song(id="s1", title=title, category=category, lyrics=lyrics)


def test_normal_sizes_under_every_preset():
    fm = FontMeasurer("Arial")
    for pname in preset_names():
        theme = get_preset(pname)
        s = _song("L1\nL2\nL3\nL4")
        slides = build_slides(s, theme, fm, config.OVERFLOW_AUTO_SCALE, 2)
        title_slide = slides[0]
        # title run size
        title_runs = [r for b in title_slide.blocks if b.kind == "title" for r in b.runs]
        assert title_runs[0].size_pt == config.TITLE_SIZE_PT
        cue_runs = [r for b in slides[1].blocks if b.kind == "cue" for r in b.runs]
        assert cue_runs[0].size_pt == config.CUE_SIZE_PT
        body_runs = [r for b in slides[1].blocks if b.kind == "lyrics" for r in b.runs]
        assert all(r.size_pt == config.BODY_SIZE_PT for r in body_runs)


def test_long_title_auto_scale():
    fm = FontMeasurer("Arial")
    long_title = "A" * 200
    s = _song(long_title, lyrics="L1\nL2")
    slides = build_slides(s, get_preset("Classic"), fm, config.OVERFLOW_AUTO_SCALE, 2)
    title_runs = [r for b in slides[0].blocks if b.kind == "title" for r in b.runs]
    assert title_runs[0].size_pt <= config.TITLE_SIZE_PT
    assert any(w.code == "title_scaled" or w.code == "title_overflow" for w in slides[0].warnings)


def test_long_lyric_line_auto_scale():
    fm = FontMeasurer("Arial")
    long_line = "X " * 200
    s = _song(long_line)
    slides = build_slides(s, get_preset("Classic"), fm, config.OVERFLOW_AUTO_SCALE, 2)
    ly = slides[1]
    body_sizes = {r.size_pt for b in ly.blocks if b.kind == "lyrics" for r in b.runs}
    assert min(body_sizes) <= config.BODY_SIZE_PT


def test_warn_only_keeps_60():
    fm = FontMeasurer("Arial")
    long_line = "X " * 300
    s = _song(long_line)
    slides = build_slides(s, get_preset("Classic"), fm, config.OVERFLOW_WARN, 2)
    ly = slides[1]
    body_sizes = {r.size_pt for b in ly.blocks if b.kind == "lyrics" for r in b.runs}
    assert body_sizes == {config.BODY_SIZE_PT}
    assert any(w.code in ("overflow", "vertical_overflow") for w in ly.warnings)


def test_letter_spacing_and_caps_change_width():
    fm = FontMeasurer("Arial")
    base = fm.measure_width("HELLO", 60)
    caps_style = TextStyle(all_caps=True, letter_spacing_pt=10)
    from layout import _run_width
    wide = _run_width(fm, "HELLO", 60, caps_style)
    assert wide > base


def test_reprise_cue_detection():
    assert detect_standalone_cue("[Reprise]") == "Reprise"
    assert detect_standalone_cue("Reprise") == "Reprise"


def test_lyric_runs_preserve_spaces():
    fm = FontMeasurer("Arial")
    s = _song("Amazing Grace", lyrics="Verse 1\nAmazing grace how sweet the sound\nYou are everything (You are everything)")
    slides = build_slides(s, get_preset("Classic"), fm, config.OVERFLOW_AUTO_SCALE, 2)
    ly = slides[1]
    body_lines = ["".join(r.text for r in b.runs) for b in ly.blocks if b.kind == "lyrics"]
    joined = " | ".join(body_lines)
    assert "Amazing grace" in joined
    assert "Amazinggrace" not in joined
    assert "You are everything (You are everything)" in joined


def test_cover_slide_roundtrip_and_deck_build(tmp_path):
    from models import CoverSlide, PanelStyle
    from layout import build_cover_slide
    from storage import save_setlist, load_setlist
    import preview

    cover = CoverSlide(
        header="CHURCH HEADER",
        kicker="DECEMBER 2026",
        title_lines=("JESUS CHRIST", "OUR KING"),
        scripture_label="SCRIPTURAL TEXT",
        scripture_lines=("ISAIAH 9:6",),
        footer="BOOK OF THE MONTH",
        background=BackgroundSpec(mode="auto", palette="royal_night", dim_pct=15),
    )
    panel_theme = Theme(panel=PanelStyle(shape="rounded", fill_color="000000", opacity=45,
                                         border={"color": "FFD700", "width_pt": 2.0}))
    setlist = Setlist(
        service_date="Dec 2026",
        font="Arial",
        theme=panel_theme,
        cover=cover,
        songs=(_song("Song One", lyrics="[Chorus]\nHoly holy holy"),),
    )
    json_path = tmp_path / "setlist.json"
    save_setlist(str(json_path), setlist)
    loaded = load_setlist(str(json_path))
    assert loaded.cover == cover

    pptx_path = tmp_path / "deck.pptx"
    prs = pptx_builder.build_deck(loaded, str(pptx_path))
    assert len(prs.slides) == 3  # cover + title + 1 lyric slide

    # Verify panel border preserved in XML (no noFill override)
    with zipfile.ZipFile(pptx_path) as zf:
        slide2_xml = zf.read("ppt/slides/slide2.xml").decode("utf-8")
        assert 'val="FFD700"' in slide2_xml

    # Verify preview renders cleanly without errors
    cov_slide = build_cover_slide(cover, panel_theme, FontMeasurer("Arial"))
    bg_img, _ = compose_background(cover.background, "__cover__", "Worship")
    rendered = preview.render_slide(cov_slide, 640, 360, FontMeasurer("Arial"), bg_img)
    assert rendered.size == (640, 360)
    assert rendered.getbbox() is not None


def test_sanctuary_gold_preset():
    assert "Sanctuary Gold" in preset_names()
    t = get_preset("Sanctuary Gold")
    assert t.title.gradient is not None
    assert t.body.shadow is not None
    assert t.accent_line.enabled is True


def test_gui_smoke_loads_december_setlist():
    import tkinter as tk
    pkg_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "lyric_ppt_designer"))
    if pkg_dir not in sys.path:
        sys.path.insert(0, pkg_dir)
    from app import LyricPPTDesigner

    setlist_path = os.path.abspath(
        os.path.join(os.path.dirname(__file__), "..", "December_2026_Worship_Setlist.json")
    )
    try:
        win = LyricPPTDesigner(auto_load=False)
    except tk.TclError:
        pytest.skip("Tk display unavailable")
        return
    try:
        win.withdraw()
        win.load_setlist_path(setlist_path)
        assert len(win.setlist.songs) == 12
        assert win.song_list.size() == 13  # Cover + 12 songs
        win.render_current_preview()
        assert win._preview_photo is not None
    finally:
        win.destroy()

