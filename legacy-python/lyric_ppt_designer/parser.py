"""Lyric parsing: normalization, cue detection, stanza-aware chunking.

Parser output is pure text structure (sections / stanzas / slide plans).
No font measurement happens here; layout.py consumes SlidePlan items and
produces the immutable Slide models.
"""

from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass, field
from typing import Optional

import config


_CUE_WORDS = (
    "intro", "outro", "chorus", "verse", "bridge", "pre-chorus", "prechorus",
    "vamp", "tag", "interlude", "ending", "repeat", "reprise",
)
_CUE_ALT = "|".join(_CUE_WORDS)
STANDALONE_CUE_RE = re.compile(
    r"^\s*[\(\\[\{]?\s*(" + _CUE_ALT + r")(?:\s+(\d+))?\s*[\)\}\]]?\s*:?\s*$",
    re.IGNORECASE,
)
INLINE_CUE_RE = re.compile(r"(\([^)]*\)|\[[^\]]*\])")

_SMART_QUOTES = {
    "\u2018": "'", "\u2019": "'", "\u201A": "'",
    "\u201C": '"', "\u201D": '"', "\u201E": '"',
    "\u2013": "-", "\u2014": "-", "\u2212": "-",
    "\u00D7": "x",
}


@dataclass(frozen=True)
class Stanza:
    """A group of lyric lines separated by blank lines."""

    lines: tuple[str, ...]


@dataclass(frozen=True)
class Section:
    """A section begun by a cue line."""

    cue: str
    stanzas: tuple[Stanza, ...]


@dataclass(frozen=True)
class SlidePlan:
    """One slide's worth of body text, produced by the parser."""

    cue: Optional[str]
    lines: tuple[str, ...]
    inline_cues: tuple[tuple[int, str], ...]


def normalize(text: str) -> str:
    """Normalize to NFC, convert smart quotes/dashes, trim, collapse blanks."""
    text = unicodedata.normalize("NFC", text)
    for src, dst in _SMART_QUOTES.items():
        text = text.replace(src, dst)
    text = text.replace("\t", " ")
    lines = [ln.strip() for ln in text.split("\n")]
    compact = []
    previous_blank = False
    for ln in lines:
        if ln == "":
            if previous_blank:
                continue
            previous_blank = True
            continue
        compact.append(ln)
        previous_blank = False
    return "\n".join(compact)


def _cue_label(match: re.Match[str]) -> str:
    word = match.group(1).lower()
    number = match.group(2)
    label = "pre-chorus" if word == "prechorus" else word
    if number:
        label = f"{word} {number}"
    return label.title()


def detect_standalone_cue(line: str) -> Optional[str]:
    m = STANDALONE_CUE_RE.match(line)
    if not m:
        return None
    return _cue_label(m)


def split_inline_cues(line: str) -> list[tuple[str, bool]]:
    segments: list[tuple[str, bool]] = []
    pos = 0
    for m in INLINE_CUE_RE.finditer(line):
        if m.start() > pos:
            segments.append((line[pos:m.start()], False))
        segments.append((m.group(0), True))
        pos = m.end()
    if pos < len(line):
        segments.append((line[pos:], False))
    if not segments:
        segments.append((line, False))
    return segments


def _chunk_stanza(lines: list[str], per_slide: int) -> list[tuple[str, ...]]:
    per_slide = max(1, int(per_slide))
    n = len(lines)
    if n == 0:
        return []
    if n <= per_slide:
        return [tuple(lines)]
    import math
    num_groups = max(1, math.ceil(n / per_slide))
    base = n // num_groups
    rem = n % num_groups
    sizes = [base + 1] * rem + [base] * (num_groups - rem)
    groups: list[tuple[str, ...]] = []
    idx = 0
    for size in sizes:
        groups.append(tuple(lines[idx:idx + size]))
        idx += size
    return groups


def parse(lyrics: str, lines_per_slide: int = 2) -> tuple[str, tuple[SlidePlan, ...]]:
    text = unicodedata.normalize("NFC", lyrics)
    for src, dst in _SMART_QUOTES.items():
        text = text.replace(src, dst)
    text = text.replace("\t", " ")
    raw_lines = [ln.strip() for ln in text.split("\n")]
    text = "\n".join(raw_lines).strip()
    if not text:
        return "", ()

    raw_lines = text.split("\n")
    sections: list[Section] = []
    current_cue: Optional[str] = None
    current_stanzas: list[Stanza] = []
    current_stanza_lines: list[str] = []

    def flush_stanza() -> None:
        nonlocal current_stanza_lines
        if current_stanza_lines:
            current_stanzas.append(Stanza(tuple(current_stanza_lines)))
            current_stanza_lines = []

    def flush_section() -> None:
        nonlocal current_cue, current_stanzas
        flush_stanza()
        if current_stanzas:
            sections.append(Section(cue=current_cue or "", stanzas=tuple(current_stanzas)))
        current_cue = None
        current_stanzas = []

    for line in raw_lines:
        cue = detect_standalone_cue(line)
        if cue is not None:
            flush_stanza()
            flush_section()
            current_cue = cue
            continue
        if line == "":
            flush_stanza()
            continue
        current_stanza_lines.append(line)

    flush_stanza()
    flush_section()

    plans: list[SlidePlan] = []
    fallback_cue = "Verse 1"
    for section in sections:
        for stanza in section.stanzas:
            groups = _chunk_stanza(list(stanza.lines), lines_per_slide)
            for group in groups:
                inline: list[tuple[int, str]] = []
                for i, ln in enumerate(group):
                    for seg_text, is_cue in split_inline_cues(ln):
                        if is_cue:
                            inline.append((i, seg_text))
                plans.append(SlidePlan(cue=section.cue or fallback_cue, lines=group, inline_cues=tuple(inline)))

    return "", tuple(plans)


_HEADER_RE = re.compile(r"^\s*Title\s*:\s*(.*)\s*$", re.IGNORECASE)
_CATEGORY_RE = re.compile(r"^\s*Category\s*:\s*(.*)\s*$", re.IGNORECASE)
_MULTI_SONG_RE = re.compile(r"^\s*(={3,}|-{3,})\s*$")


def _derive_title_from_filename(filename: str) -> str:
    import os
    name = os.path.splitext(os.path.basename(filename))[0]
    name = re.sub(r"^\d+[\s\-_]+", "", name)
    name = name.replace("_", " ").replace("-", " ")
    name = re.sub(r"\s+", " ", name).strip()
    return name.title() or "Untitled Song"


def parse_import_text(text: str, default_category: str) -> list[dict]:
    text = normalize(text)
    if not text.strip():
        return []
    raw_lines = text.split("\n")
    songs: list[dict] = []
    current_title: str | None = None
    current_category = default_category
    current_lines: list[str] = []

    def flush() -> None:
        nonlocal current_title, current_category, current_lines
        lyrics = "\n".join(current_lines).strip()
        title = current_title or "Untitled Song"
        if lyrics or title != "Untitled Song":
            songs.append({"title": title, "category": current_category, "lyrics": lyrics})
        current_title = None
        current_category = default_category
        current_lines = []

    for line in raw_lines:
        h = _HEADER_RE.match(line)
        if h:
            if current_title is None and not current_lines:
                current_title = h.group(1).strip() or None
                continue
            current_lines.append(line)
            continue
        c = _CATEGORY_RE.match(line)
        if c:
            if current_title is None and not current_lines:
                current_category = c.group(1).strip() or default_category
                continue
            current_lines.append(line)
            continue
        if _MULTI_SONG_RE.match(line):
            flush()
            continue
        current_lines.append(line)
    flush()
    return songs


def read_import_text(path: str) -> str:
    """Read a batch-import text file with UTF-8, cp1252 and latin-1 fallbacks."""
    for encoding in ("utf-8-sig", "cp1252", "latin-1"):
        try:
            with open(path, "r", encoding=encoding) as handle:
                return handle.read()
        except (UnicodeDecodeError, UnicodeError):
            continue
        except OSError:
            raise
    return ""


def import_txt_files(paths: list[str], default_category: str) -> tuple[list[dict], int]:
    """Import multiple text files and return (songs, skipped_count)."""
    songs: list[dict] = []
    skipped = 0
    for path in paths:
        try:
            text = read_import_text(path)
            parsed = parse_import_text(text, default_category)
            if not parsed:
                skipped += 1
                continue
            if "Title:" not in text and "title:" not in text:
                derived = _derive_title_from_filename(path)
                for item in parsed:
                    if item["title"] == "Untitled Song":
                        item["title"] = derived
            songs.extend(parsed)
        except (OSError, UnicodeError):
            skipped += 1
    return songs, skipped



