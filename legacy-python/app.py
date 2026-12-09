"""Root launcher for Lyric PPT Designer."""

import os
import sys

_PKG = os.path.join(os.path.dirname(os.path.abspath(__file__)), "lyric_ppt_designer")
if _PKG not in sys.path:
    sys.path.insert(0, _PKG)

from app import LyricPPTDesigner, main  # noqa: E402


if __name__ == "__main__":
    raise SystemExit(main())
