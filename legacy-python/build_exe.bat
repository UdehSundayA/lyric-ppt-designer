@echo off
pyinstaller --onefile --windowed --name LyricPPTDesigner --collect-data pptx lyric_ppt_designer\app.py
