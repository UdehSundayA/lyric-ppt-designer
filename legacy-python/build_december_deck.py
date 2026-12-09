"""Build the upgraded December 2026 worship deck & JSON setlist using Lyric Creator."""

from __future__ import annotations

import os
import sys

ROOT = os.path.dirname(os.path.abspath(__file__))
PKG = os.path.join(ROOT, "lyric_ppt_designer")
if PKG not in sys.path:
    sys.path.insert(0, PKG)

import config
from backgrounds import compose_background, resolve_background
from fonts import FontMeasurer
from layout import build_cover_slide, build_slides
from models import (
    AccentLineStyle,
    BackgroundSpec,
    CoverSlide,
    PanelStyle,
    Setlist,
    Song,
    TextStyle,
    Theme,
)
from pptx_builder import build_deck
from storage import save_setlist
from styles import legibility_warnings, relative_luminance, resolve_theme


def create_december_setlist() -> Setlist:
    """Construct the clean, upgraded December 2026 church worship Setlist."""
    body_shadow = {"color": "000000", "blur_pt": 8, "distance_pt": 3, "angle_deg": 45, "opacity": 75}
    title_shadow = {"color": "000000", "blur_pt": 8, "distance_pt": 3, "angle_deg": 45, "opacity": 70}
    cue_shadow = {"color": "000000", "blur_pt": 5, "distance_pt": 2, "angle_deg": 45, "opacity": 65}

    worship_theme = Theme(
        title=TextStyle(
            fill_color="FFF3B0",
            bold=True,
            gradient={"color1": "FFF3B0", "color2": "FFB300", "angle": 90},
            shadow=title_shadow,
        ),
        body=TextStyle(
            fill_color="FFFFFF",
            shadow=body_shadow,
        ),
        cue=TextStyle(
            fill_color="FFD700",
            italic=True,
            shadow=cue_shadow,
        ),
        panel=PanelStyle(shape="none"),
        accent_line=AccentLineStyle(
            enabled=True,
            color="FFD700",
            width_pt=2.5,
            length_in=2.4,
            under="title",
        ),
    )

    cover = CoverSlide(
        header="HOUSE ON THE ROCK: THE REFUGE • ABUJA | EDGE & SALT CHURCH (the teen arm)",
        kicker="DECEMBER 2026 • THEME OF THE MONTH",
        title_lines=(
            "JESUS CHRIST",
            "OUR KING & HOPE",
            "FOR THE FUTURE",
        ),
        scripture_label="SCRIPTURAL TEXT",
        scripture_lines=(
            "ISAIAH 9:6 | MATTHEW 1:23",
            "LUKE 2:10-11 | HEBREWS 13:8",
        ),
        footer="BOOK OF THE MONTH: The Grumbler's Guide to Giving Thanks - Dustin Crowe",
        background=BackgroundSpec(mode="auto", palette="royal_night", dim_pct=15),
    )

    def bg(palette: str) -> BackgroundSpec:
        return BackgroundSpec(mode="auto", palette=palette, dim_pct=30)

    songs = (
        Song(
            id="dec2026-01",
            title="Lord, I Lift Your Name on High",
            category="Praises",
            background=bg("crimson_cross"),
            lines_per_slide=2,
            lyrics=(
                "[Verse]\n"
                "Lord, I lift Your name on high\n\n"
                "Lord, I love to sing Your praises\n\n"
                "I'm so glad You're in my life\n\n"
                "I'm so glad You came to save us\n\n"
                "[Chorus]\n"
                "You came from heaven to earth\n"
                "To show the way\n\n"
                "From the earth to the cross\n"
                "My debt to pay\n\n"
                "From the cross to the grave\n"
                "From the grave to the sky\n\n"
                "Lord, I lift Your name on high"
            ),
        ),
        Song(
            id="dec2026-02",
            title="Adonai",
            category="Worship",
            background=bg("festive_gold"),
            lines_per_slide=2,
            lyrics=(
                "[Chorus]\n"
                "Casting crowns\n"
                "Lifting hands\n\n"
                "Bowing hearts\n"
                "Is all we've come to do\n\n"
                "Adonai, Adonai, Adonai\n"
                "You reign on high\n\n"
                "We will rise, in Your name\n"
                "Adonai, You reign on high"
            ),
        ),
        Song(
            id="dec2026-03",
            title="Excess Love",
            category="Praises",
            background=bg("royal_violet"),
            lines_per_slide=2,
            lyrics=(
                "[Chorus]\n"
                "Jesus, You love me too much, oh\n\n"
                "Too much, oh, too much, oh, excess love, oh\n\n"
                "Jesus, You love me too much, oh\n\n"
                "Too much, oh, too much, oh, excess love, oh\n\n"
                "Jesus, You love me too much, oh\n\n"
                "Too much, oh, too much, oh, excess love, oh\n\n"
                "Jesus, You love me too much, oh\n\n"
                "Too much, oh, too much, oh, excess love, oh"
            ),
        ),
        Song(
            id="dec2026-04",
            title="Hallelujah (You Have Won the Victory)",
            category="Praises",
            background=bg("ocean_glory"),
            lines_per_slide=2,
            lyrics=(
                "[Chorus]\n"
                "Hallelujah\n"
                "You have won the victory\n\n"
                "Hallelujah\n"
                "You have won it all for me\n\n"
                "Death could not hold You down\n"
                "You are the risen King\n\n"
                "Seated in majesty\n"
                "You are the risen King"
            ),
        ),
        Song(
            id="dec2026-05",
            title="You Are Everything",
            category="Worship",
            background=bg("festive_gold"),
            lines_per_slide=3,
            lyrics=(
                "[Reprise]\n"
                "You are the first, the last, beginning and the end\n\n"
                "In You I live and move and have my being\n\n"
                "You hold my life, my world, my future all in Your hands\n\n"
                "And You knew my name before time began\n\n"
                "There is absolutely nothing You can't do\n\n"
                "Absolutely nothing compares to You\n\n"
                "I just want to be more like You\n\n"
                "I surrender all, make me more like You\n\n"
                "You make all things new, Your love pure and true\n\n"
                "Nothing else will do, I'm in love with You\n\n"
                "[Chorus]\n"
                "You are everything (You are everything)\n\n"
                "Everything is You (Everything is You)\n\n"
                "You are everything (You are everything)\n\n"
                "Everything is You (Everything is You)\n\n"
                "[Vamp]\n"
                "Everybody, shout now!\n"
                "Oh, oh, oh, oh, oh-oh\n"
                "Oh, oh, oh, oh-oh\n\n"
                "Oh, oh, oh, oh-oh\n"
                "Oh, oh, oh, oh, oh"
            ),
        ),
        Song(
            id="dec2026-06",
            title="Judah",
            category="Praises",
            background=bg("ocean_glory"),
            lines_per_slide=2,
            lyrics=(
                "[Intro]\n"
                "Judah, Judah, Judah\n"
                "Hey\n\n"
                "Judah, Judah, Judah\n"
                "Hey\n\n"
                "Judah, Judah, Judah\n"
                "Hey\n\n"
                "[Verse]\n"
                "I won't have to fight\n"
                "I won't lift a sword\n\n"
                "The battle formation is the mystery of praise\n\n"
                "[Chorus]\n"
                "I go with my Judah\n"
                "I will never look back\n\n"
                "The battle is the Lord's\n"
                "The victory is mine\n\n"
                "I go with my Judah\n"
                "I will never look back\n\n"
                "The battle is the Lord's\n"
                "The victory is mine"
            ),
        ),
        Song(
            id="dec2026-07",
            title="Amioluwa / I Am Not Alone",
            category="Praises",
            background=bg("ocean_glory"),
            lines_per_slide=2,
            lyrics=(
                "[Chorus]\n"
                "Amioluwa, o mbe lori mi o\n"
                "(The mark of God is upon my head)\n\n"
                "Amioluwa, o mbe lara mi\n"
                "(The mark of God is on my body) (Repeat)\n\n"
                "I am not alone, I am not alone!\n\n"
                "God is with me, God is for me (Repeat)"
            ),
        ),
        Song(
            id="dec2026-08",
            title="Eje Jesu (Blood of Jesus)",
            category="Praises",
            background=bg("crimson_cross"),
            lines_per_slide=2,
            lyrics=(
                "[Chorus]\n"
                "Eje Jesu! Eje Jesu!\n"
                "(Blood of Jesus! The blood of Jesus!)\n\n"
                "Eje Jesu! Eje Jesu!\n"
                "(Blood of Jesus! The blood of Jesus!)\n\n"
                "Amioluwa\n"
                "(The mark of God)\n\n"
                "O mbe lara mi\n"
                "(Is on my body) (Repeat)"
            ),
        ),
        Song(
            id="dec2026-09",
            title="Hosanna in the Highest",
            category="Worship",
            background=bg("warm_amber"),
            lines_per_slide=2,
            lyrics=(
                "[Chorus]\n"
                "Hosanna in the highest\n"
                "Let our King be lifted up, hosanna\n\n"
                "Hosanna in the highest\n"
                "Let our King be lifted up, hosanna\n\n"
                "Jesus, You be lifted higher, higher\n\n"
                "Jesus, You be lifted higher, higher"
            ),
        ),
        Song(
            id="dec2026-10",
            title="What a Beautiful Name",
            category="Worship",
            background=bg("crimson_cross"),
            lines_per_slide=3,
            lyrics=(
                "[Bridge]\n"
                "Death could not hold You\n"
                "The veil tore before You\n\n"
                "You silence the boast of sin and grave\n\n"
                "The heavens are roaring\n"
                "The praise of Your glory\n"
                "For You are raised to life again\n\n"
                "You have no rival\n"
                "You have no equal\n"
                "Now and forever, God, You reign\n\n"
                "Yours is the kingdom\n"
                "Yours is the glory\n\n"
                "Yours is the Name above all names"
            ),
        ),
        Song(
            id="dec2026-11",
            title="We Lift You High (Yahweh)",
            category="Worship",
            background=bg("royal_violet"),
            lines_per_slide=2,
            lyrics=(
                "[Chorus]\n"
                "We lift You high\n"
                "Yahweh, Yahweh\n\n"
                "We lift You high\n"
                "Yahweh, Yahweh"
            ),
        ),
        Song(
            id="dec2026-12",
            title="Yahweh, Rapha, Elohim",
            category="Worship",
            background=bg("warm_amber"),
            lines_per_slide=3,
            lyrics=(
                "[Chorus]\n"
                "Yahweh, Rapha, Elohim\n"
                "Shaddai, Jireh, Adonai\n"
                "We glorify Your name\n\n"
                "Yahweh, Rapha, Elohim\n"
                "Shaddai, Jireh, Adonai\n"
                "We glorify Your name"
            ),
        ),
    )

    return Setlist(
        schema_version=config.SCHEMA_VERSION,
        service_date="December 2026",
        font="Aloevera",
        theme=worship_theme,
        lines_per_slide=2,
        overflow_mode=config.OVERFLOW_AUTO_SCALE,
        songs=songs,
        cover=cover,
        show_title_slides=True,
    )


def _bg_wcag_luminance(img) -> float:
    raw = img.convert("RGB").resize((64, 36)).tobytes()
    triples = ((raw[i], raw[i + 1], raw[i + 2]) for i in range(0, len(raw), 3))
    count = len(raw) // 3
    return sum(relative_luminance(rgb) for rgb in triples) / max(1, count)


def collect_warnings(setlist: Setlist) -> list[tuple[str, str, str]]:
    """Run layout + background + contrast checks across every slide in the setlist."""
    all_warnings: list[tuple[str, str, str]] = []
    measurer = FontMeasurer(setlist.font)

    if setlist.cover is not None:
        cov_slide = build_cover_slide(setlist.cover, setlist.theme, measurer)
        for w in cov_slide.warnings:
            all_warnings.append(("Cover", w.code, w.message))
        bg_img, bg_warns = compose_background(setlist.cover.background, "__cover__", "Worship")
        for w in bg_warns:
            all_warnings.append(("Cover", w.code, w.message))
        lum = _bg_wcag_luminance(bg_img)
        for w in legibility_warnings(setlist.theme, lum, False):
            all_warnings.append(("Cover", w.code, w.message))

    for song in setlist.songs:
        theme = resolve_theme(song, setlist.theme)
        fm = FontMeasurer(song.font_override or setlist.font)
        lps = song.lines_per_slide if song.lines_per_slide is not None else setlist.lines_per_slide
        om = song.overflow_mode if song.overflow_mode is not None else setlist.overflow_mode
        slides = build_slides(song, theme, fm, om, lps, include_title=setlist.show_title_slides)
        bg_spec = resolve_background(song, setlist.category_backgrounds)
        bg_img, bg_warns = compose_background(bg_spec, song.id, song.category)
        for w in bg_warns:
            all_warnings.append((song.title, w.code, w.message))
        lum = _bg_wcag_luminance(bg_img)
        for w in legibility_warnings(theme, lum, theme.panel.shape != "none"):
            all_warnings.append((song.title, w.code, w.message))
        for idx, sl in enumerate(slides, 1):
            for w in sl.warnings:
                all_warnings.append((f"{song.title} [slide {idx}]", w.code, w.message))
    return all_warnings


def main() -> int:
    setlist = create_december_setlist()
    json_path = os.path.join(ROOT, "December_2026_Worship_Setlist.json")
    pptx_path = os.path.join(ROOT, "December_2026_Worship_Lyrics.pptx")

    save_setlist(json_path, setlist)
    prs = build_deck(setlist, pptx_path)
    warnings = collect_warnings(setlist)

    print(f"Saved setlist JSON: {json_path}")
    print(f"Saved PowerPoint:   {pptx_path} ({os.path.getsize(pptx_path) / 1024:.1f} KB)")
    print(f"Total songs:        {len(setlist.songs)}")
    print(f"Total slides:       {len(prs.slides)}")
    print(f"Warnings:           {len(warnings)}")
    for src, code, msg in warnings:
        print(f"  [{code}] {src}: {msg}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
