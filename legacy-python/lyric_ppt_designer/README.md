# Lyric PPT Designer

Lyric PPT Designer turns pasted or imported song lyrics into a 16:9 PowerPoint.

## Run

```bat
python -m lyric_ppt_designer.app
```

Run a packaging-independent self-test:

```bat
python -m lyric_ppt_designer.app --selftest
```

## Notes

- Font embedding is controlled by PowerPoint and the font licence; `.pptx` files store font names, not files.
- Preview uses Pillow and is a close approximation, not pixel-identical to PowerPoint.
- Estimates and all layout numbers are centralized in `config.py`.
