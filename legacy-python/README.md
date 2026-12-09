# Lyric PPT Designer

Turn pasted or imported song lyrics into a 16:9 PowerPoint presentation.

## Run

```bat
python -m lyric_ppt_designer.app
python -m lyric_ppt_designer.app --selftest
```

For a one-directory PyInstaller build, use:

```bat
pyinstaller --onedir --windowed --name LyricPPTDesigner --collect-data pptx lyric_ppt_designer\app.py
```

The font embedding setting is controlled in PowerPoint. The exported file stores the selected font name, not the font file. The preview is a close approximation of PowerPoint, not pixel-identical.
