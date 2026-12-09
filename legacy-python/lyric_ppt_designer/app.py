"""Tkinter entry point and interactive GUI for Lyric PPT Designer."""

from __future__ import annotations

import argparse
import os
import queue
import sys
import tempfile
import threading
import tkinter as tk
import traceback
from dataclasses import replace
from tkinter import colorchooser, filedialog, messagebox, ttk
from typing import Optional

_HERE = os.path.dirname(os.path.abspath(__file__))
if _HERE not in sys.path:
    sys.path.insert(0, _HERE)

from PIL import Image, ImageTk

import config
import preview
from backgrounds import compose_background, resolve_background
from fonts import FontMeasurer, discover_fonts, is_font_installed
from layout import build_cover_slide, build_slides
from models import BackgroundSpec, CoverSlide, Setlist, Slide, Song, Theme
from parser import import_txt_files
from pptx_builder import build_deck
from storage import load_setlist, save_setlist
from styles import get_preset, legibility_warnings, preset_names, relative_luminance, resolve_theme


# ---------------------------------------------------------------------------
# Color Palette (Dark Church Media Booth)
# ---------------------------------------------------------------------------
BG_WINDOW = "#181B24"
BG_PANEL = "#222736"
BG_INPUT = "#2D3347"
BG_HOVER = "#38405A"
FG_TEXT = "#F1F5F9"
FG_MUTED = "#94A3B8"
ACCENT_GOLD = "#F5C542"
ACCENT_GOLD_DARK = "#D4A017"
STATUS_OK = "#4ADE80"
STATUS_WARN = "#FBBF24"


def _temp_selftest() -> int:
    setlist = Setlist(
        songs=(Song(title="Self Test", lyrics="Amazing grace\nHow sweet the sound"),)
    )
    path = os.path.join(tempfile.gettempdir(), "LyricPPTDesigner_selftest.pptx")
    try:
        build_deck(setlist, path)
        from pptx import Presentation

        Presentation(path)
        print("PASS")
        return 0
    except Exception as exc:
        print(f"FAIL: {exc}")
        return 1


def _default_font() -> str:
    if is_font_installed(config.DEFAULT_FONT_FAMILY):
        return config.DEFAULT_FONT_FAMILY
    return config.FALLBACK_FONT_FAMILY


def _match_preset_name(theme: Theme) -> str:
    target = theme.to_dict()
    for name in preset_names():
        if get_preset(name).to_dict() == target:
            return name
    return "Custom"


def _bg_wcag_luminance(img: Image.Image) -> float:
    raw = img.convert("RGB").resize((64, 36)).tobytes()
    count = max(1, len(raw) // 3)
    total = sum(
        relative_luminance((raw[i], raw[i + 1], raw[i + 2]))
        for i in range(0, len(raw), 3)
    )
    return total / count


def _sample_setlist() -> Setlist:
    font = _default_font()
    return Setlist(
        service_date="",
        font=font,
        theme=get_preset("Sanctuary Gold"),
        lines_per_slide=2,
        overflow_mode=config.OVERFLOW_AUTO_SCALE,
        songs=(
            Song(
                title="Amazing Grace",
                category="Worship",
                background=BackgroundSpec(mode="auto", palette="royal_night", dim_pct=30),
                lines_per_slide=2,
                lyrics=(
                    "[Verse 1]\n"
                    "Amazing grace, how sweet the sound\n"
                    "That saved a wretch like me\n\n"
                    "I once was lost, but now am found\n"
                    "Was blind, but now I see\n\n"
                    "[Chorus]\n"
                    "My chains are gone, I've been set free\n"
                    "My God, my Savior has ransomed me"
                ),
            ),
        ),
        show_title_slides=True,
    )


def _find_startup_setlist() -> Optional[str]:
    candidates = [os.path.join(os.getcwd(), "December_2026_Worship_Setlist.json")]
    candidates.append(os.path.join(os.path.dirname(_HERE), "December_2026_Worship_Setlist.json"))
    if getattr(sys, "frozen", False):
        exe_dir = os.path.dirname(sys.executable)
        candidates.append(os.path.join(exe_dir, "December_2026_Worship_Setlist.json"))
        candidates.append(os.path.join(os.path.dirname(exe_dir), "December_2026_Worship_Setlist.json"))
    for p in candidates:
        if os.path.isfile(p):
            return p
    return None


class CoverSlideDialog(tk.Toplevel):
    """Modal editor for the optional opening Cover / Theme slide."""

    def __init__(self, parent: "LyricPPTDesigner", cover: Optional[CoverSlide]) -> None:
        super().__init__(parent)
        self.title("Cover / Theme Slide")
        self.configure(bg=BG_WINDOW)
        self.resizable(False, False)
        self.transient(parent)
        self.grab_set()

        self.result: Optional[CoverSlide] = cover
        self.accepted = False

        src = cover or CoverSlide(
            header="HOUSE ON THE ROCK: THE REFUGE • ABUJA",
            kicker="THEME OF THE MONTH",
            title_lines=("JESUS CHRIST", "OUR KING & HOPE", "FOR THE FUTURE"),
            scripture_label="SCRIPTURAL TEXT",
            scripture_lines=("ISAIAH 9:6 | MATTHEW 1:23",),
            footer="BOOK OF THE MONTH",
            background=BackgroundSpec(mode="auto", palette="royal_night", dim_pct=25),
        )

        self.enabled_var = tk.BooleanVar(value=cover is not None)
        self.header_var = tk.StringVar(value=src.header)
        self.kicker_var = tk.StringVar(value=src.kicker)
        self.scripture_label_var = tk.StringVar(value=src.scripture_label)
        self.footer_var = tk.StringVar(value=src.footer)
        self.palette_var = tk.StringVar(value=src.background.palette or "royal_night")
        self.dim_var = tk.IntVar(value=src.background.dim_pct)

        frame = ttk.Frame(self, padding=14)
        frame.pack(fill="both", expand=True)

        ttk.Checkbutton(
            frame, text="Include Cover Slide at Start of Deck", variable=self.enabled_var
        ).grid(row=0, column=0, columnspan=2, sticky="w", pady=(0, 10))

        row = 1
        for label, var in (
            ("Church / Ministry Header:", self.header_var),
            ("Kicker (Month / Theme):", self.kicker_var),
        ):
            ttk.Label(frame, text=label).grid(row=row, column=0, sticky="w", pady=3, padx=(0, 8))
            ttk.Entry(frame, textvariable=var, width=54).grid(row=row, column=1, sticky="ew", pady=3)
            row += 1

        ttk.Label(frame, text="Title Lines (one per line):").grid(
            row=row, column=0, sticky="nw", pady=3, padx=(0, 8)
        )
        self.title_text = tk.Text(
            frame, width=52, height=3, bg=BG_INPUT, fg=FG_TEXT,
            insertbackground=ACCENT_GOLD, relief="flat", padx=6, pady=4,
        )
        self.title_text.insert("1.0", "\n".join(src.title_lines))
        self.title_text.grid(row=row, column=1, sticky="ew", pady=3)
        row += 1

        ttk.Label(frame, text="Scripture Label:").grid(row=row, column=0, sticky="w", pady=3, padx=(0, 8))
        ttk.Entry(frame, textvariable=self.scripture_label_var, width=54).grid(
            row=row, column=1, sticky="ew", pady=3
        )
        row += 1

        ttk.Label(frame, text="Scripture Lines (one per line):").grid(
            row=row, column=0, sticky="nw", pady=3, padx=(0, 8)
        )
        self.scripture_text = tk.Text(
            frame, width=52, height=2, bg=BG_INPUT, fg=FG_TEXT,
            insertbackground=ACCENT_GOLD, relief="flat", padx=6, pady=4,
        )
        self.scripture_text.insert("1.0", "\n".join(src.scripture_lines))
        self.scripture_text.grid(row=row, column=1, sticky="ew", pady=3)
        row += 1

        ttk.Label(frame, text="Footer (Book / Notes):").grid(
            row=row, column=0, sticky="w", pady=3, padx=(0, 8)
        )
        ttk.Entry(frame, textvariable=self.footer_var, width=54).grid(
            row=row, column=1, sticky="ew", pady=3
        )
        row += 1

        bg_row = ttk.Frame(frame)
        bg_row.grid(row=row, column=1, sticky="ew", pady=4)
        ttk.Label(frame, text="Background Palette:").grid(row=row, column=0, sticky="w", pady=4, padx=(0, 8))
        palettes = list(config.WORSHIP_PALETTES.keys())
        ttk.Combobox(
            bg_row, textvariable=self.palette_var, values=palettes, state="readonly", width=18
        ).pack(side="left")
        ttk.Label(bg_row, text="  Dim %:").pack(side="left", padx=(10, 4))
        ttk.Spinbox(bg_row, from_=0, to=80, textvariable=self.dim_var, width=6).pack(side="left")
        row += 1

        btns = ttk.Frame(frame)
        btns.grid(row=row, column=0, columnspan=2, sticky="e", pady=(12, 0))
        ttk.Button(btns, text="Cancel", command=self.destroy).pack(side="right", padx=(6, 0))
        ttk.Button(btns, text="Apply Cover Slide", style="Accent.TButton", command=self._apply).pack(
            side="right"
        )

    def _apply(self) -> None:
        if not self.enabled_var.get():
            self.result = None
        else:
            t_lines = tuple(
                ln.strip() for ln in self.title_text.get("1.0", "end").splitlines() if ln.strip()
            )
            s_lines = tuple(
                ln.strip() for ln in self.scripture_text.get("1.0", "end").splitlines() if ln.strip()
            )
            dim = int(config.clamp(self.dim_var.get(), config.DIM_MIN_PCT, config.DIM_MAX_PCT))
            self.result = CoverSlide(
                header=self.header_var.get().strip(),
                kicker=self.kicker_var.get().strip(),
                title_lines=t_lines,
                scripture_label=self.scripture_label_var.get().strip(),
                scripture_lines=s_lines,
                footer=self.footer_var.get().strip(),
                background=BackgroundSpec(
                    mode="auto",
                    palette=self.palette_var.get() or "royal_night",
                    dim_pct=dim,
                ),
            )
        self.accepted = True
        self.destroy()


class LyricPPTDesigner(tk.Tk):
    """Main interactive application window for designing song lyric presentations."""

    def __init__(self, load_path: Optional[str] = None, auto_load: bool = True) -> None:
        super().__init__()
        self.title("Lyric PPT Designer")
        self.geometry(config.WINDOW_DEFAULT_SIZE)
        self.minsize(1040, 660)
        self.configure(bg=BG_WINDOW)

        self.setlist = _sample_setlist()
        self.current_setlist_path: Optional[str] = None
        self.dirty = False

        self._selected_kind = "song"  # "cover" | "song"
        self._selected_song_idx = 0
        self._current_slide_idx = 0
        self._current_slides: list[Slide] = []

        self._populating = False
        self._debounce_id: Optional[str] = None
        self._resize_id: Optional[str] = None
        self._preview_photo: Optional[ImageTk.PhotoImage] = None
        self._bg_cache: dict[tuple, tuple[Image.Image, list]] = {}
        self._measurer_cache: dict[str, FontMeasurer] = {}
        self.queue: queue.Queue[tuple[str, object]] = queue.Queue()

        self._configure_styles()
        self._build_ui()
        self._bind_shortcuts()

        target_path = load_path or (_find_startup_setlist() if auto_load else None)
        if target_path and os.path.isfile(target_path):
            try:
                self.load_setlist_path(target_path)
            except Exception:
                self._refresh_all(select_first=True)
        else:
            self._refresh_all(select_first=True)

    # ------------------------------------------------------------------
    # Theme & UI Construction
    # ------------------------------------------------------------------
    def _configure_styles(self) -> None:
        style = ttk.Style(self)
        try:
            style.theme_use("clam")
        except tk.TclError:
            pass

        style.configure(".", background=BG_WINDOW, foreground=FG_TEXT, font=("Segoe UI", 9))
        style.configure("TFrame", background=BG_WINDOW)
        style.configure("Panel.TFrame", background=BG_PANEL)
        style.configure("TLabel", background=BG_WINDOW, foreground=FG_TEXT)
        style.configure("Panel.TLabel", background=BG_PANEL, foreground=FG_TEXT)
        style.configure("Muted.TLabel", background=BG_PANEL, foreground=FG_MUTED, font=("Segoe UI", 8))
        style.configure("Heading.TLabel", background=BG_PANEL, foreground=ACCENT_GOLD, font=("Segoe UI", 10, "bold"))
        style.configure("TCheckbutton", background=BG_WINDOW, foreground=FG_TEXT)
        style.map("TCheckbutton", background=[("active", BG_WINDOW)])

        style.configure(
            "TButton",
            background=BG_INPUT,
            foreground=FG_TEXT,
            borderwidth=0,
            padding=(9, 5),
        )
        style.map("TButton", background=[("active", BG_HOVER), ("disabled", BG_PANEL)],
                  foreground=[("disabled", FG_MUTED)])

        style.configure(
            "Accent.TButton",
            background=ACCENT_GOLD,
            foreground="#111827",
            font=("Segoe UI", 9, "bold"),
            borderwidth=0,
            padding=(12, 5),
        )
        style.map("Accent.TButton", background=[("active", ACCENT_GOLD_DARK), ("disabled", BG_INPUT)],
                  foreground=[("disabled", FG_MUTED)])

        style.configure(
            "Small.TButton",
            background=BG_INPUT,
            foreground=FG_TEXT,
            borderwidth=0,
            padding=(6, 3),
            font=("Segoe UI", 8),
        )
        style.map("Small.TButton", background=[("active", BG_HOVER)])

        style.configure("TEntry", fieldbackground=BG_INPUT, foreground=FG_TEXT, insertcolor=ACCENT_GOLD)
        style.configure(
            "TCombobox",
            fieldbackground=BG_INPUT,
            background=BG_INPUT,
            foreground=FG_TEXT,
            arrowcolor=ACCENT_GOLD,
        )
        style.map(
            "TCombobox",
            fieldbackground=[("readonly", BG_INPUT)],
            selectbackground=[("readonly", BG_HOVER)],
            selectforeground=[("readonly", FG_TEXT)],
        )
        style.configure("TPanedwindow", background=BG_WINDOW)
        style.configure("Horizontal.TScale", background=BG_PANEL, troughcolor=BG_INPUT)

    def _build_ui(self) -> None:
        # Top Toolbar
        toolbar = ttk.Frame(self, padding=(10, 8))
        toolbar.pack(fill="x")

        ttk.Button(toolbar, text="New", command=self.new_setlist).pack(side="left", padx=(0, 4))
        ttk.Button(toolbar, text="Load Setlist", command=self.load_setlist_dialog).pack(side="left", padx=4)
        ttk.Button(toolbar, text="Save Setlist", command=self.save_setlist_dialog).pack(side="left", padx=4)
        ttk.Button(toolbar, text="Import .txt", command=self.import_txt_dialog).pack(side="left", padx=4)
        ttk.Button(toolbar, text="Cover Slide...", command=self.edit_cover_slide).pack(side="left", padx=(4, 12))

        ttk.Label(toolbar, text="Font:").pack(side="left", padx=(4, 4))
        fonts = [f.family for f in discover_fonts()] or [config.FALLBACK_FONT_FAMILY]
        self.font_var = tk.StringVar(value=self.setlist.font)
        self.font_combo = ttk.Combobox(toolbar, textvariable=self.font_var, values=fonts, width=20, state="readonly")
        self.font_combo.pack(side="left", padx=(0, 8))
        self.font_combo.bind("<<ComboboxSelected>>", self._on_setlist_style_changed)

        ttk.Label(toolbar, text="Style:").pack(side="left", padx=(4, 4))
        self.style_var = tk.StringVar(value=_match_preset_name(self.setlist.theme))
        self.style_combo = ttk.Combobox(
            toolbar, textvariable=self.style_var, values=preset_names(), width=17, state="readonly"
        )
        self.style_combo.pack(side="left", padx=(0, 10))
        self.style_combo.bind("<<ComboboxSelected>>", self._on_setlist_style_changed)

        self.show_titles_var = tk.BooleanVar(value=self.setlist.show_title_slides)
        ttk.Checkbutton(
            toolbar,
            text="Title Slides",
            variable=self.show_titles_var,
            command=self._on_show_titles_toggled,
        ).pack(side="left", padx=4)

        self.export_btn = ttk.Button(
            toolbar, text="Export PPTX", style="Accent.TButton", command=self.export_full
        )
        self.export_btn.pack(side="right")

        # Main Three-Pane Body
        body = ttk.Panedwindow(self, orient="horizontal")
        body.pack(fill="both", expand=True, padx=10, pady=(0, 6))

        left = ttk.Frame(body, style="Panel.TFrame", padding=8)
        center = ttk.Frame(body, style="Panel.TFrame", padding=8)
        right = ttk.Frame(body, style="Panel.TFrame", padding=8)
        body.add(left, weight=1)
        body.add(center, weight=3)
        body.add(right, weight=3)

        # --- Left Pane: Setlist ---
        ttk.Label(left, text="SETLIST", style="Heading.TLabel").pack(anchor="w", pady=(0, 6))
        list_wrap = ttk.Frame(left, style="Panel.TFrame")
        list_wrap.pack(fill="both", expand=True)
        self.song_list = tk.Listbox(
            list_wrap,
            bg=BG_INPUT,
            fg=FG_TEXT,
            selectbackground=ACCENT_GOLD,
            selectforeground="#111827",
            activestyle="none",
            borderwidth=0,
            highlightthickness=0,
            font=("Segoe UI", 10),
            exportselection=False,
        )
        list_scroll = ttk.Scrollbar(list_wrap, orient="vertical", command=self.song_list.yview)
        self.song_list.configure(yscrollcommand=list_scroll.set)
        self.song_list.pack(side="left", fill="both", expand=True)
        list_scroll.pack(side="right", fill="y")
        self.song_list.bind("<<ListboxSelect>>", self._on_listbox_select)

        btn_row1 = ttk.Frame(left, style="Panel.TFrame")
        btn_row1.pack(fill="x", pady=(8, 3))
        ttk.Button(btn_row1, text="+ Add", style="Small.TButton", command=self.add_song).pack(
            side="left", fill="x", expand=True, padx=(0, 3)
        )
        ttk.Button(btn_row1, text="Duplicate", style="Small.TButton", command=self.duplicate_song).pack(
            side="left", fill="x", expand=True, padx=3
        )
        ttk.Button(btn_row1, text="Remove", style="Small.TButton", command=self.remove_song).pack(
            side="left", fill="x", expand=True, padx=(3, 0)
        )

        btn_row2 = ttk.Frame(left, style="Panel.TFrame")
        btn_row2.pack(fill="x")
        ttk.Button(btn_row2, text="▲ Move Up", style="Small.TButton", command=lambda: self.move_song(-1)).pack(
            side="left", fill="x", expand=True, padx=(0, 3)
        )
        ttk.Button(btn_row2, text="▼ Move Down", style="Small.TButton", command=lambda: self.move_song(1)).pack(
            side="left", fill="x", expand=True, padx=(3, 0)
        )

        # --- Center Pane: Song & Slide Editor ---
        ttk.Label(center, text="SONG & SLIDE EDITOR", style="Heading.TLabel").pack(anchor="w", pady=(0, 6))

        meta_row = ttk.Frame(center, style="Panel.TFrame")
        meta_row.pack(fill="x", pady=(0, 6))
        ttk.Label(meta_row, text="Title:", style="Panel.TLabel").pack(side="left", padx=(0, 4))
        self.title_var = tk.StringVar()
        self.title_entry = ttk.Entry(meta_row, textvariable=self.title_var, width=26)
        self.title_entry.pack(side="left", fill="x", expand=True, padx=(0, 8))
        self.title_entry.bind("<KeyRelease>", self._schedule_editor_sync)

        ttk.Label(meta_row, text="Category:", style="Panel.TLabel").pack(side="left", padx=(0, 4))
        self.cat_var = tk.StringVar()
        self.cat_combo = ttk.Combobox(
            meta_row, textvariable=self.cat_var, values=list(config.CATEGORIES), width=12, state="readonly"
        )
        self.cat_combo.pack(side="left", padx=(0, 8))
        self.cat_combo.bind("<<ComboboxSelected>>", self._on_editor_control_changed)

        ttk.Label(meta_row, text="Lines:", style="Panel.TLabel").pack(side="left", padx=(0, 4))
        self.lines_var = tk.StringVar()
        self.lines_combo = ttk.Combobox(
            meta_row,
            textvariable=self.lines_var,
            values=[str(x) for x in config.LINES_PER_SLIDE_CHOICES],
            width=3,
            state="readonly",
        )
        self.lines_combo.pack(side="left", padx=(0, 8))
        self.lines_combo.bind("<<ComboboxSelected>>", self._on_editor_control_changed)

        ttk.Label(meta_row, text="Fit:", style="Panel.TLabel").pack(side="left", padx=(0, 4))
        self.overflow_var = tk.StringVar()
        self.overflow_combo = ttk.Combobox(
            meta_row,
            textvariable=self.overflow_var,
            values=[config.OVERFLOW_AUTO_SCALE, config.OVERFLOW_WARN],
            width=10,
            state="readonly",
        )
        self.overflow_combo.pack(side="left")
        self.overflow_combo.bind("<<ComboboxSelected>>", self._on_editor_control_changed)

        # Row 2: Background Controls
        bg_row = ttk.Frame(center, style="Panel.TFrame")
        bg_row.pack(fill="x", pady=(0, 6))
        ttk.Label(bg_row, text="Background:", style="Panel.TLabel").pack(side="left", padx=(0, 4))
        self.bg_mode_var = tk.StringVar()
        self.bg_mode_combo = ttk.Combobox(
            bg_row, textvariable=self.bg_mode_var, values=list(config.BG_MODES), width=8, state="readonly"
        )
        self.bg_mode_combo.pack(side="left", padx=(0, 6))
        self.bg_mode_combo.bind("<<ComboboxSelected>>", self._on_editor_control_changed)

        self.palette_choices = ["(Category Default)"] + list(config.WORSHIP_PALETTES.keys())
        self.bg_palette_var = tk.StringVar()
        self.bg_palette_combo = ttk.Combobox(
            bg_row, textvariable=self.bg_palette_var, values=self.palette_choices, width=17, state="readonly"
        )
        self.bg_palette_combo.pack(side="left", padx=(0, 6))
        self.bg_palette_combo.bind("<<ComboboxSelected>>", self._on_editor_control_changed)

        self.bg_image_btn = ttk.Button(bg_row, text="Image...", style="Small.TButton", command=self._pick_bg_image)
        self.bg_image_btn.pack(side="left", padx=(0, 4))

        self.bg_fit_var = tk.StringVar(value=config.DEFAULT_FIT_MODE)
        self.bg_fit_combo = ttk.Combobox(
            bg_row, textvariable=self.bg_fit_var, values=list(config.FIT_MODES), width=7, state="readonly"
        )
        self.bg_fit_combo.pack(side="left", padx=(0, 6))
        self.bg_fit_combo.bind("<<ComboboxSelected>>", self._on_editor_control_changed)

        self.bg_color_btn = ttk.Button(bg_row, text="Color...", style="Small.TButton", command=self._pick_bg_color)
        self.bg_color_btn.pack(side="left", padx=(0, 8))

        ttk.Label(bg_row, text="Dim:", style="Panel.TLabel").pack(side="left")
        self.dim_var = tk.IntVar(value=30)
        self.dim_scale = ttk.Scale(
            bg_row, from_=config.DIM_MIN_PCT, to=config.DIM_MAX_PCT,
            variable=self.dim_var, orient="horizontal", length=80,
            command=self._on_dim_changed,
        )
        self.dim_scale.pack(side="left", padx=4)
        self.dim_label = ttk.Label(bg_row, text="30%", style="Panel.TLabel", width=4)
        self.dim_label.pack(side="left")

        # Row 3: Quick Cue Strip
        cue_row = ttk.Frame(center, style="Panel.TFrame")
        cue_row.pack(fill="x", pady=(0, 6))
        ttk.Label(cue_row, text="Insert Cue:", style="Muted.TLabel").pack(side="left", padx=(0, 6))
        for cue_text in ("[Verse]", "[Chorus]", "[Bridge]", "[Pre-Chorus]", "[Reprise]", "[Vamp]", "[Intro]", "(Repeat)"):
            ttk.Button(
                cue_row,
                text=cue_text,
                style="Small.TButton",
                command=lambda c=cue_text: self._insert_cue(c),
            ).pack(side="left", padx=2)

        ttk.Label(
            center,
            text="Separate slides with a blank line. Put translations or echoes in (parentheses).",
            style="Muted.TLabel",
        ).pack(anchor="w", pady=(0, 4))

        # Lyrics Text Box
        lyrics_wrap = ttk.Frame(center, style="Panel.TFrame")
        lyrics_wrap.pack(fill="both", expand=True)
        self.lyrics_text = tk.Text(
            lyrics_wrap,
            wrap="word",
            undo=True,
            bg=BG_INPUT,
            fg=FG_TEXT,
            insertbackground=ACCENT_GOLD,
            selectbackground=ACCENT_GOLD,
            selectforeground="#111827",
            relief="flat",
            padx=10,
            pady=8,
            font=("Consolas", 11),
        )
        lyrics_scroll = ttk.Scrollbar(lyrics_wrap, orient="vertical", command=self.lyrics_text.yview)
        self.lyrics_text.configure(yscrollcommand=lyrics_scroll.set)
        self.lyrics_text.pack(side="left", fill="both", expand=True)
        lyrics_scroll.pack(side="right", fill="y")
        self.lyrics_text.bind("<KeyRelease>", self._schedule_editor_sync)

        # --- Right Pane: Live 16:9 Slide Preview & Warnings ---
        ttk.Label(right, text="LIVE 16:9 SLIDE PREVIEW", style="Heading.TLabel").pack(anchor="w", pady=(0, 6))

        nav_row = ttk.Frame(right, style="Panel.TFrame")
        nav_row.pack(fill="x", pady=(0, 8))
        self.prev_btn = ttk.Button(nav_row, text="◀ Prev", style="Small.TButton", command=lambda: self._step_slide(-1))
        self.prev_btn.pack(side="left")
        self.slide_info_label = ttk.Label(nav_row, text="Slide 0 / 0", style="Panel.TLabel")
        self.slide_info_label.pack(side="left", padx=10)
        self.next_btn = ttk.Button(nav_row, text="Next ▶", style="Small.TButton", command=lambda: self._step_slide(1))
        self.next_btn.pack(side="left")

        self.slide_jump_var = tk.StringVar()
        self.slide_jump_combo = ttk.Combobox(
            nav_row, textvariable=self.slide_jump_var, width=22, state="readonly"
        )
        self.slide_jump_combo.pack(side="right")
        self.slide_jump_combo.bind("<<ComboboxSelected>>", self._on_slide_jump)

        self.preview_container = ttk.Frame(right, style="Panel.TFrame")
        self.preview_container.pack(fill="both", expand=True)
        self.preview_container.bind("<Configure>", self._on_preview_resize)

        self.preview_label = tk.Label(
            self.preview_container,
            bg="#0D1017",
            fg=FG_MUTED,
            text="No slide selected",
            anchor="center",
        )
        self.preview_label.place(relx=0.5, rely=0.5, anchor="center")

        self.warnings_label = tk.Label(
            right,
            text="✓ Ready for projection",
            bg=BG_PANEL,
            fg=STATUS_OK,
            anchor="w",
            justify="left",
            wraplength=420,
            font=("Segoe UI", 8),
            pady=6,
        )
        self.warnings_label.pack(fill="x", side="bottom")

        # Bottom Status Bar
        self.status_var = tk.StringVar(value="Ready")
        status_bar = ttk.Label(self, textvariable=self.status_var, padding=(10, 4), foreground=FG_MUTED)
        status_bar.pack(fill="x", side="bottom")

    def _bind_shortcuts(self) -> None:
        self.bind("<Control-s>", lambda _e: self.save_setlist_dialog())
        self.bind("<Control-S>", lambda _e: self.save_setlist_dialog())
        self.bind("<Alt-Left>", lambda _e: self._step_slide(-1))
        self.bind("<Alt-Right>", lambda _e: self._step_slide(1))

    # ------------------------------------------------------------------
    # State & Selection Helpers
    # ------------------------------------------------------------------
    def _set_status(self, message: str) -> None:
        self.status_var.set(message)

    def _mark_dirty(self, is_dirty: bool = True) -> None:
        self.dirty = is_dirty
        name = os.path.basename(self.current_setlist_path) if self.current_setlist_path else "Untitled Setlist"
        mark = " *" if self.dirty else ""
        self.title(f"Lyric PPT Designer — {name}{mark}")

    def _measurer(self, family: str) -> FontMeasurer:
        key = family.lower()
        if key not in self._measurer_cache:
            self._measurer_cache[key] = FontMeasurer(family)
        return self._measurer_cache[key]

    def _listbox_index_for(self, kind: str, song_idx: int) -> int:
        has_cover = self.setlist.cover is not None
        if kind == "cover" and has_cover:
            return 0
        return song_idx + (1 if has_cover else 0)

    def _refresh_song_list(self) -> None:
        self.song_list.delete(0, "end")
        if self.setlist.cover is not None:
            self.song_list.insert("end", "★ [Cover Slide]")
        for idx, song in enumerate(self.setlist.songs, 1):
            label = f"{idx}. {song.title or 'Untitled'} ({song.category})"
            self.song_list.insert("end", label)

        target_lb_idx = self._listbox_index_for(self._selected_kind, self._selected_song_idx)
        if self.song_list.size() > 0:
            target_lb_idx = max(0, min(target_lb_idx, self.song_list.size() - 1))
            self.song_list.selection_clear(0, "end")
            self.song_list.selection_set(target_lb_idx)
            self.song_list.see(target_lb_idx)

    def _refresh_all(self, select_first: bool = False) -> None:
        self.font_var.set(self.setlist.font)
        self.style_var.set(_match_preset_name(self.setlist.theme))
        self.show_titles_var.set(self.setlist.show_title_slides)

        if select_first:
            if self.setlist.cover is not None:
                self._selected_kind = "cover"
                self._selected_song_idx = 0
            elif self.setlist.songs:
                self._selected_kind = "song"
                self._selected_song_idx = 0
            self._current_slide_idx = 0

        self._refresh_song_list()
        self._load_selection_into_editor()
        self._rebuild_preview_slides(reset_index=select_first)
        self._mark_dirty(self.dirty)

    def _current_song(self) -> Optional[Song]:
        if 0 <= self._selected_song_idx < len(self.setlist.songs):
            return self.setlist.songs[self._selected_song_idx]
        return None

    def _set_editor_state(self, enabled: bool) -> None:
        state = "normal" if enabled else "disabled"
        ro_state = "readonly" if enabled else "disabled"
        self.title_entry.configure(state=state)
        self.cat_combo.configure(state=ro_state)
        self.lines_combo.configure(state=ro_state)
        self.overflow_combo.configure(state=ro_state)
        self.bg_mode_combo.configure(state=ro_state)
        self.bg_palette_combo.configure(state=ro_state)
        self.bg_fit_combo.configure(state=ro_state)
        self.bg_image_btn.configure(state=state)
        self.bg_color_btn.configure(state=state)
        self.lyrics_text.configure(state=state)

    def _load_selection_into_editor(self) -> None:
        self._populating = True
        try:
            if self._selected_kind == "cover" and self.setlist.cover is not None:
                self._set_editor_state(False)
                self.title_var.set("[Cover / Theme Slide — click 'Cover Slide...' above to edit]")
                self.lyrics_text.configure(state="normal")
                self.lyrics_text.delete("1.0", "end")
                cov = self.setlist.cover
                summary = (
                    f"Header: {cov.header}\n"
                    f"Kicker: {cov.kicker}\n\n"
                    + "\n".join(cov.title_lines)
                    + f"\n\n{cov.scripture_label}\n"
                    + "\n".join(cov.scripture_lines)
                    + f"\n\n{cov.footer}"
                )
                self.lyrics_text.insert("1.0", summary)
                self.lyrics_text.configure(state="disabled")
                return

            song = self._current_song()
            if song is None:
                self._set_editor_state(False)
                self.title_var.set("")
                self.lyrics_text.configure(state="normal")
                self.lyrics_text.delete("1.0", "end")
                self.lyrics_text.configure(state="disabled")
                return

            self._set_editor_state(True)
            self.title_var.set(song.title)
            self.cat_var.set(song.category if song.category in config.CATEGORIES else config.DEFAULT_CATEGORY)
            lps = song.lines_per_slide if song.lines_per_slide is not None else self.setlist.lines_per_slide
            self.lines_var.set(str(lps))
            om = song.overflow_mode if song.overflow_mode is not None else self.setlist.overflow_mode
            self.overflow_var.set(om if om in (config.OVERFLOW_AUTO_SCALE, config.OVERFLOW_WARN) else config.OVERFLOW_AUTO_SCALE)

            bg = song.background
            self.bg_mode_var.set(bg.mode)
            self.bg_palette_var.set(bg.palette if bg.palette in config.WORSHIP_PALETTES else "(Category Default)")
            self.bg_fit_var.set(bg.fit)
            self.dim_var.set(int(bg.dim_pct))
            self.dim_label.configure(text=f"{int(bg.dim_pct)}%")
            self._update_bg_control_visibility(bg.mode)

            self.lyrics_text.delete("1.0", "end")
            self.lyrics_text.insert("1.0", song.lyrics)
            self.lyrics_text.edit_reset()
        finally:
            self._populating = False

    def _update_bg_control_visibility(self, mode: str) -> None:
        self.bg_palette_combo.configure(state="readonly" if mode == config.BG_MODE_AUTO else "disabled")
        self.bg_image_btn.configure(state="normal" if mode == config.BG_MODE_CUSTOM else "disabled")
        self.bg_fit_combo.configure(state="readonly" if mode == config.BG_MODE_CUSTOM else "disabled")
        self.bg_color_btn.configure(state="normal" if mode == config.BG_MODE_SOLID else "disabled")

    # ------------------------------------------------------------------
    # Editor Sync & Mutations
    # ------------------------------------------------------------------
    def _on_listbox_select(self, _event=None) -> None:
        if self._populating:
            return
        sel = self.song_list.curselection()
        if not sel:
            return
        self._flush_editor_sync()
        idx = sel[0]
        has_cover = self.setlist.cover is not None
        if has_cover and idx == 0:
            self._selected_kind = "cover"
        else:
            self._selected_kind = "song"
            self._selected_song_idx = idx - (1 if has_cover else 0)
        self._current_slide_idx = 0
        self._load_selection_into_editor()
        self._rebuild_preview_slides(reset_index=True)

    def _schedule_editor_sync(self, _event=None) -> None:
        if self._populating or self._selected_kind != "song":
            return
        if self._debounce_id is not None:
            self.after_cancel(self._debounce_id)
        self._debounce_id = self.after(config.DEBOUNCE_MS, self._sync_editor_to_song)

    def _flush_editor_sync(self) -> None:
        if self._debounce_id is not None:
            self.after_cancel(self._debounce_id)
            self._debounce_id = None
            self._sync_editor_to_song()

    def _on_editor_control_changed(self, _event=None) -> None:
        if self._populating or self._selected_kind != "song":
            return
        self._update_bg_control_visibility(self.bg_mode_var.get())
        self._sync_editor_to_song()

    def _on_dim_changed(self, value: str) -> None:
        pct = int(round(float(value)))
        self.dim_label.configure(text=f"{pct}%")
        if self._populating or self._selected_kind != "song":
            return
        self._schedule_editor_sync()

    def _sync_editor_to_song(self) -> None:
        self._debounce_id = None
        if self._selected_kind != "song":
            return
        song = self._current_song()
        if song is None:
            return

        pal = self.bg_palette_var.get()
        palette_val = None if pal == "(Category Default)" or not pal else pal
        new_bg = BackgroundSpec(
            mode=self.bg_mode_var.get() or config.BG_MODE_AUTO,
            path=song.background.path,
            fit=self.bg_fit_var.get() or config.DEFAULT_FIT_MODE,
            dim_pct=int(config.clamp(self.dim_var.get(), config.DIM_MIN_PCT, config.DIM_MAX_PCT)),
            color=song.background.color,
            palette=palette_val,
        )
        new_lyrics = self.lyrics_text.get("1.0", "end-1c")
        new_song = replace(
            song,
            title=self.title_var.get().strip(),
            category=self.cat_var.get() or config.DEFAULT_CATEGORY,
            lines_per_slide=int(self.lines_var.get() or 2),
            overflow_mode=self.overflow_var.get() or config.OVERFLOW_AUTO_SCALE,
            background=new_bg,
            lyrics=new_lyrics,
        )
        if new_song == song:
            return

        songs = list(self.setlist.songs)
        songs[self._selected_song_idx] = new_song
        self.setlist = replace(self.setlist, songs=tuple(songs))
        self._refresh_song_list()
        self._rebuild_preview_slides(reset_index=False)
        self._mark_dirty(True)

    def _insert_cue(self, cue_text: str) -> None:
        if self._selected_kind != "song" or self._current_song() is None:
            return
        if cue_text.startswith("["):
            insert_str = f"\n{cue_text}\n"
        else:
            insert_str = f" {cue_text}"
        self.lyrics_text.insert("insert", insert_str)
        self.lyrics_text.focus_set()
        self._sync_editor_to_song()

    def _pick_bg_image(self) -> None:
        song = self._current_song()
        if song is None or self._selected_kind != "song":
            return
        path = filedialog.askopenfilename(
            title="Select Background Image",
            filetypes=[("Images", "*.png;*.jpg;*.jpeg;*.webp;*.bmp"), ("All Files", "*.*")],
        )
        if not path:
            return
        new_bg = replace(song.background, mode=config.BG_MODE_CUSTOM, path=path)
        songs = list(self.setlist.songs)
        songs[self._selected_song_idx] = replace(song, background=new_bg)
        self.setlist = replace(self.setlist, songs=tuple(songs))
        self._load_selection_into_editor()
        self._rebuild_preview_slides(reset_index=False)
        self._mark_dirty(True)
        self._set_status(f"Background image set: {os.path.basename(path)}")

    def _pick_bg_color(self) -> None:
        song = self._current_song()
        if song is None or self._selected_kind != "song":
            return
        initial = "#" + (song.background.color or "000000")
        rgb, hex_color = colorchooser.askcolor(color=initial, title="Pick Solid Background Color")
        if not hex_color:
            return
        clean_hex = hex_color.lstrip("#").upper()
        new_bg = replace(song.background, mode=config.BG_MODE_SOLID, color=clean_hex)
        songs = list(self.setlist.songs)
        songs[self._selected_song_idx] = replace(song, background=new_bg)
        self.setlist = replace(self.setlist, songs=tuple(songs))
        self._load_selection_into_editor()
        self._rebuild_preview_slides(reset_index=False)
        self._mark_dirty(True)

    # ------------------------------------------------------------------
    # Setlist & Toolbar Actions
    # ------------------------------------------------------------------
    def _on_setlist_style_changed(self, _event=None) -> None:
        self._flush_editor_sync()
        font = self.font_var.get() or _default_font()
        preset_name = self.style_var.get()
        theme = get_preset(preset_name) if preset_name in preset_names() else self.setlist.theme
        self.setlist = replace(self.setlist, font=font, theme=theme)
        self._rebuild_preview_slides(reset_index=False)
        self._mark_dirty(True)

    def _on_show_titles_toggled(self) -> None:
        self._flush_editor_sync()
        self.setlist = replace(self.setlist, show_title_slides=bool(self.show_titles_var.get()))
        self._rebuild_preview_slides(reset_index=True)
        self._mark_dirty(True)

    def add_song(self) -> None:
        self._flush_editor_sync()
        palettes = list(config.WORSHIP_PALETTES.keys())
        palette = palettes[len(self.setlist.songs) % len(palettes)]
        new_song = Song(
            title=f"New Song {len(self.setlist.songs) + 1}",
            category="Praises",
            background=BackgroundSpec(mode="auto", palette=palette, dim_pct=30),
            lines_per_slide=2,
            lyrics="[Chorus]\nSing hallelujah to the Lord\nFor He is good",
        )
        songs = list(self.setlist.songs) + [new_song]
        self.setlist = replace(self.setlist, songs=tuple(songs))
        self._selected_kind = "song"
        self._selected_song_idx = len(songs) - 1
        self._current_slide_idx = 0
        self._refresh_all(select_first=False)
        self._mark_dirty(True)
        self.title_entry.focus_set()

    def duplicate_song(self) -> None:
        song = self._current_song()
        if song is None or self._selected_kind != "song":
            return
        self._flush_editor_sync()
        song = self._current_song()
        if song is None:
            return
        from models import _new_id
        copy_song = replace(song, id=_new_id(), title=f"{song.title} (Copy)")
        songs = list(self.setlist.songs)
        songs.insert(self._selected_song_idx + 1, copy_song)
        self.setlist = replace(self.setlist, songs=tuple(songs))
        self._selected_song_idx += 1
        self._current_slide_idx = 0
        self._refresh_all(select_first=False)
        self._mark_dirty(True)

    def remove_song(self) -> None:
        if self._selected_kind != "song" or self._current_song() is None:
            return
        songs = list(self.setlist.songs)
        songs.pop(self._selected_song_idx)
        self.setlist = replace(self.setlist, songs=tuple(songs))
        if not songs:
            self._selected_song_idx = 0
            if self.setlist.cover is not None:
                self._selected_kind = "cover"
        else:
            self._selected_song_idx = min(self._selected_song_idx, len(songs) - 1)
        self._current_slide_idx = 0
        self._refresh_all(select_first=False)
        self._mark_dirty(True)

    def move_song(self, delta: int) -> None:
        if self._selected_kind != "song" or len(self.setlist.songs) < 2:
            return
        self._flush_editor_sync()
        idx = self._selected_song_idx
        target = idx + delta
        if not (0 <= target < len(self.setlist.songs)):
            return
        songs = list(self.setlist.songs)
        songs[idx], songs[target] = songs[target], songs[idx]
        self.setlist = replace(self.setlist, songs=tuple(songs))
        self._selected_song_idx = target
        self._refresh_song_list()
        self._mark_dirty(True)

    def edit_cover_slide(self) -> None:
        self._flush_editor_sync()
        dlg = CoverSlideDialog(self, self.setlist.cover)
        self.wait_window(dlg)
        if not dlg.accepted:
            return
        self.setlist = replace(self.setlist, cover=dlg.result)
        self._bg_cache.clear()
        if dlg.result is not None:
            self._selected_kind = "cover"
        elif self.setlist.songs:
            self._selected_kind = "song"
            self._selected_song_idx = 0
        self._current_slide_idx = 0
        self._refresh_all(select_first=False)
        self._mark_dirty(True)

    def new_setlist(self) -> None:
        if self.dirty and not messagebox.askyesno("New Setlist", "Discard unsaved changes?"):
            return
        self.setlist = _sample_setlist()
        self.current_setlist_path = None
        self._bg_cache.clear()
        self._refresh_all(select_first=True)
        self._mark_dirty(False)
        self._set_status("Started a new setlist")

    def load_setlist_path(self, path: str) -> None:
        loaded = load_setlist(path)
        self.setlist = loaded
        self.current_setlist_path = path
        self._bg_cache.clear()
        self._refresh_all(select_first=True)
        self._mark_dirty(False)
        self._set_status(f"Loaded {os.path.basename(path)} ({len(loaded.songs)} songs)")

    def load_setlist_dialog(self) -> None:
        path = filedialog.askopenfilename(
            title="Load Setlist JSON",
            filetypes=[("Setlist JSON", "*.json"), ("All Files", "*.*")],
        )
        if not path:
            return
        try:
            self.load_setlist_path(path)
        except Exception as exc:
            messagebox.showerror("Load Failed", str(exc))

    def save_setlist_dialog(self) -> None:
        self._flush_editor_sync()
        path = self.current_setlist_path
        if not path:
            path = filedialog.asksaveasfilename(
                title="Save Setlist JSON",
                defaultextension=".json",
                filetypes=[("Setlist JSON", "*.json")],
                initialfile="Worship_Setlist.json",
            )
        if not path:
            return
        try:
            save_setlist(path, self.setlist)
            self.current_setlist_path = path
            self._mark_dirty(False)
            self._set_status(f"Saved {os.path.basename(path)}")
        except Exception as exc:
            messagebox.showerror("Save Failed", str(exc))

    def import_txt_dialog(self) -> None:
        self._flush_editor_sync()
        paths = filedialog.askopenfilenames(
            title="Import Lyric Text Files",
            filetypes=[("Text Files", "*.txt"), ("All Files", "*.*")],
        )
        if not paths:
            return
        imported, skipped = import_txt_files(list(paths), config.DEFAULT_CATEGORY)
        if not imported:
            messagebox.showinfo("Import", "No songs found in the selected text file(s).")
            return
        palettes = list(config.WORSHIP_PALETTES.keys())
        songs = list(self.setlist.songs)
        start_idx = len(songs)
        for item in imported:
            palette = palettes[len(songs) % len(palettes)]
            songs.append(
                Song(
                    title=item["title"],
                    category=item["category"],
                    lyrics=item["lyrics"],
                    background=BackgroundSpec(mode="auto", palette=palette, dim_pct=30),
                    lines_per_slide=2,
                )
            )
        self.setlist = replace(self.setlist, songs=tuple(songs))
        self._selected_kind = "song"
        self._selected_song_idx = start_idx
        self._current_slide_idx = 0
        self._refresh_all(select_first=False)
        self._mark_dirty(True)
        self._set_status(f"Imported {len(imported)} song(s)" + (f" ({skipped} skipped)" if skipped else ""))

    # ------------------------------------------------------------------
    # Live Preview & Warnings
    # ------------------------------------------------------------------
    def _compose_bg_cached(self, spec: BackgroundSpec, song_id: str, category: str) -> tuple[Image.Image, list]:
        key = (spec, song_id, category)
        if key not in self._bg_cache:
            if len(self._bg_cache) > 48:
                self._bg_cache.clear()
            self._bg_cache[key] = compose_background(spec, song_id, category)
        return self._bg_cache[key]

    def _rebuild_preview_slides(self, reset_index: bool = False) -> None:
        if reset_index:
            self._current_slide_idx = 0

        if self._selected_kind == "cover" and self.setlist.cover is not None:
            fm = self._measurer(self.setlist.font)
            cov_slide = build_cover_slide(self.setlist.cover, self.setlist.theme, fm)
            self._current_slides = [cov_slide]
        else:
            song = self._current_song()
            if song is None:
                self._current_slides = []
            else:
                theme = resolve_theme(song, self.setlist.theme)
                family = song.font_override or self.setlist.font
                fm = self._measurer(family)
                lps = song.lines_per_slide if song.lines_per_slide is not None else self.setlist.lines_per_slide
                om = song.overflow_mode if song.overflow_mode is not None else self.setlist.overflow_mode
                self._current_slides = build_slides(
                    song, theme, fm, om, lps, include_title=self.setlist.show_title_slides
                )

        if self._current_slides:
            self._current_slide_idx = max(0, min(self._current_slide_idx, len(self._current_slides) - 1))
        else:
            self._current_slide_idx = 0

        self._update_slide_nav()
        self.render_current_preview()

    def _update_slide_nav(self) -> None:
        total = len(self._current_slides)
        if total == 0:
            self.slide_info_label.configure(text="Slide 0 / 0")
            self.slide_jump_combo.configure(values=[])
            self.slide_jump_var.set("")
            self.prev_btn.configure(state="disabled")
            self.next_btn.configure(state="disabled")
            return

        idx = self._current_slide_idx
        cur = self._current_slides[idx]
        kind_label = "Cover" if cur.song_id == "__cover__" else cur.kind.title()
        self.slide_info_label.configure(text=f"Slide {idx + 1} / {total} ({kind_label})")
        self.prev_btn.configure(state="normal" if idx > 0 else "disabled")
        self.next_btn.configure(state="normal" if idx < total - 1 else "disabled")

        jump_items = []
        for i, sl in enumerate(self._current_slides, 1):
            snippet = "".join(r.text for b in sl.blocks for r in b.runs).strip().replace("\n", " ")
            if len(snippet) > 24:
                snippet = snippet[:21] + "..."
            lbl = "Cover" if sl.song_id == "__cover__" else sl.kind.title()
            jump_items.append(f"{i}. {lbl}: {snippet}")
        self.slide_jump_combo.configure(values=jump_items)
        self.slide_jump_var.set(jump_items[idx])

    def _step_slide(self, delta: int) -> None:
        if not self._current_slides:
            return
        new_idx = max(0, min(len(self._current_slides) - 1, self._current_slide_idx + delta))
        if new_idx != self._current_slide_idx:
            self._current_slide_idx = new_idx
            self._update_slide_nav()
            self.render_current_preview()

    def _on_slide_jump(self, _event=None) -> None:
        idx = self.slide_jump_combo.current()
        if 0 <= idx < len(self._current_slides):
            self._current_slide_idx = idx
            self._update_slide_nav()
            self.render_current_preview()

    def _on_preview_resize(self, _event=None) -> None:
        if self._resize_id is not None:
            self.after_cancel(self._resize_id)
        self._resize_id = self.after(80, self.render_current_preview)

    def _preview_dimensions(self) -> tuple[int, int]:
        cw = max(320, self.preview_container.winfo_width() - 8)
        ch = max(180, self.preview_container.winfo_height() - 8)
        if cw <= 320 and ch <= 180:
            return 560, 315
        w = min(960, cw, int(ch * 16 / 9))
        h = max(180, int(w * 9 / 16))
        return max(320, w), h

    def render_current_preview(self) -> None:
        self._resize_id = None
        if not self._current_slides:
            self.preview_label.configure(image="", text="Add lyrics to preview slides")
            self._preview_photo = None
            self.warnings_label.configure(text="No slides to preview", fg=FG_MUTED)
            return

        slide = self._current_slides[self._current_slide_idx]
        if self._selected_kind == "cover" and self.setlist.cover is not None:
            bg_spec = self.setlist.cover.background
            song_id = "__cover__"
            category = "Worship"
            family = self.setlist.font
            theme = self.setlist.theme
        else:
            song = self._current_song()
            if song is None:
                return
            bg_spec = resolve_background(song, self.setlist.category_backgrounds)
            song_id = song.id
            category = song.category
            family = song.font_override or self.setlist.font
            theme = resolve_theme(song, self.setlist.theme)

        bg_img, bg_warns = self._compose_bg_cached(bg_spec, song_id, category)
        w, h = self._preview_dimensions()
        rendered = preview.render_slide(slide, w, h, self._measurer(family), bg_img)
        self._preview_photo = ImageTk.PhotoImage(rendered)
        self.preview_label.configure(image=self._preview_photo, text="")

        # Aggregate warnings for the current slide
        msgs = [f"• {wrn.message}" for wrn in slide.warnings]
        msgs.extend(f"• {wrn.message}" for wrn in bg_warns)
        lum = _bg_wcag_luminance(bg_img)
        for wrn in legibility_warnings(theme, lum, theme.panel.shape != "none"):
            msgs.append(f"• {wrn.message}")

        if msgs:
            self.warnings_label.configure(text="\n".join(msgs[:3]), fg=STATUS_WARN)
        else:
            self.warnings_label.configure(text="✓ Ready for projection", fg=STATUS_OK)

    # ------------------------------------------------------------------
    # Export PPTX
    # ------------------------------------------------------------------
    def export_full(self) -> None:
        self._flush_editor_sync()
        if not self.setlist.songs and self.setlist.cover is None:
            messagebox.showwarning("Nothing to Export", "Add at least one song before exporting.")
            return
        default_name = f"{config.DEFAULT_EXPORT_NAME_PREFIX}.pptx"
        if self.current_setlist_path:
            stem = os.path.splitext(os.path.basename(self.current_setlist_path))[0]
            default_name = f"{stem}.pptx"
        path = filedialog.asksaveasfilename(
            title="Export PowerPoint Deck",
            defaultextension=".pptx",
            filetypes=[("PowerPoint", "*.pptx")],
            initialfile=default_name,
        )
        if not path:
            return

        self.export_btn.configure(state="disabled")
        self._set_status(f"Exporting {os.path.basename(path)}...")
        snapshot = self.setlist

        def worker() -> None:
            try:
                prs = build_deck(snapshot, path)
                self.queue.put(("done", (path, len(prs.slides))))
            except Exception as exc:
                self.queue.put(("error", str(exc)))

        threading.Thread(target=worker, daemon=True).start()
        self.after(100, self._poll_queue)

    def _poll_queue(self) -> None:
        try:
            kind, value = self.queue.get_nowait()
        except queue.Empty:
            self.after(100, self._poll_queue)
            return

        self.export_btn.configure(state="normal")
        if kind == "done":
            path, slide_count = value  # type: ignore[misc]
            self._set_status(f"Exported {slide_count} slides to {os.path.basename(str(path))}")
            if messagebox.askyesno(
                "Export Complete",
                f"Exported {slide_count} slides to:\n{path}\n\nOpen the PowerPoint file now?",
            ):
                os.startfile(str(path))
        elif kind == "error":
            self._set_status("Export failed")
            messagebox.showerror("Export Failed", str(value))


def main() -> int:
    parser = argparse.ArgumentParser(description="Lyric PPT Designer")
    parser.add_argument("--selftest", action="store_true")
    parser.add_argument("--load", type=str, default=None, help="Path to setlist JSON to open")
    args = parser.parse_args()
    if args.selftest:
        return _temp_selftest()
    try:
        app = LyricPPTDesigner(load_path=args.load)
        app.mainloop()
        return 0
    except Exception as exc:
        log_path = os.path.join(tempfile.gettempdir(), "LyricPPTDesigner_startup.log")
        with open(log_path, "w", encoding="utf-8") as handle:
            handle.write(traceback.format_exc())
        try:
            root = tk.Tk()
            root.withdraw()
            messagebox.showerror(
                "Lyric PPT Designer could not start",
                f"{exc}\n\nDetails: {log_path}",
            )
            root.destroy()
        except Exception:
            pass
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
