import sys
sys.path.insert(0, 'lyric_ppt_designer')
import zipfile, re
from pptx import Presentation

path = r'c:\Users\hp\Desktop\Lyric Creator\test_deck.pptx'
prs = Presentation(path)
print("slide_w in:", prs.slide_width / 914400, "slide_h in:", prs.slide_height / 914400)
z = zipfile.ZipFile(path)
order_ok = True
font_ok = True
glow_ok = True
bg_count = 0
pic_count = 0
for n in z.namelist():
    if re.match(r'ppt/slides/slide\d+\.xml$', n):
        xml = z.read(n).decode('utf-8')
        if '<p:bg>' in xml:
            bg_count += 1
        if '<p:pic>' in xml:
            pic_count += 1
        for m in re.finditer(r'<a:rPr([^>]*)>(.*?)</a:rPr>', xml, re.S):
            inner = m.group(2)
            tags = re.findall(r'<a:(\w+)', inner)
            def pos(tag):
                return tags.index(tag) if tag in tags else -1
            seq = [(t, pos(t)) for t in ['ln', 'solidFill', 'gradFill', 'effectLst', 'latin', 'ea', 'cs'] if pos(t) >= 0]
            ords = [p for _, p in seq]
            if ords != sorted(ords):
                order_ok = False
                print('BAD ORDER in', n, tags)
            if 'latin' in tags:
                mm = re.search(r'<a:latin[^>]*>', inner)
                if mm and 'typeface' not in mm.group(0):
                    font_ok = False
            if 'glow' in tags:
                gm = re.search(r'<a:glow rad="(\d+)"', inner)
                am = re.search(r'<a:alpha val="(\d+)"', inner)
                if gm and am:
                    rad = int(gm.group(1)); al = int(am.group(1))
                    if rad % 12700 != 0 or al % 1000 != 0:
                        glow_ok = False
                        print('BAD glow values', rad, al)
print("slides with native bg:", bg_count)
print("picture shapes:", pic_count)
print("rPr order OK:", order_ok)
print("fonts on latin/ea/cs OK:", font_ok)
print("glow rad/alpha units OK:", glow_ok)
