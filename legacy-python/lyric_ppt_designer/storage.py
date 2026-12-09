"""Setlist settings and atomic JSON persistence."""

from __future__ import annotations

import json
import os
import tempfile
from typing import Any

from models import Setlist


def atomic_write_json(path: str, data: dict[str, Any]) -> None:
    """Write JSON atomically so interrupted writes cannot corrupt the target."""
    directory = os.path.dirname(os.path.abspath(path))
    os.makedirs(directory, exist_ok=True)
    fd, tmp = tempfile.mkstemp(prefix=".lyric_ppt_", suffix=".json", dir=directory)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as handle:
            json.dump(data, handle, ensure_ascii=False, indent=2)
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(tmp, path)
    except Exception:
        try:
            os.unlink(tmp)
        except FileNotFoundError:
            pass
        raise


def save_setlist(path: str, setlist: Setlist) -> None:
    atomic_write_json(path, setlist.to_dict())


def load_setlist(path: str) -> Setlist:
    with open(path, "r", encoding="utf-8-sig") as handle:
        data = json.load(handle)
    if not isinstance(data, dict):
        raise ValueError("Setlist JSON must contain a top-level object.")
    if "schema_version" not in data:
        raise ValueError("Setlist JSON is missing schema_version.")
    return Setlist.from_dict(data)
