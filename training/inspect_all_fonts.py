import os, glob, json
from PIL import Image, ImageDraw, ImageFont
from fontTools.ttLib import TTFont

BASE = '/data/user/0/ai.antigem/files/home/projects/ChakmaOCR/fonts'
UNI_FONTS = [
    os.path.join(BASE, 'Chakma Unicode/RibengUni.ttf'),
    os.path.join(BASE, 'Chakma Unicode/NotoSansChakma-Regular.ttf'),
    os.path.join(BASE, 'Chakma Unicode/Chakma Unicode.ttf'),
    os.path.join(BASE, 'RiKal.ttf'),
]

def render_glyph(font_path, ch, size=48):
    img = Image.new('L', (96, 96), 255)
    draw = ImageDraw.Draw(img)
    try:
        f = ImageFont.truetype(font_path, size)
        draw.text((20, 20), ch, font=f, fill=0)
    except Exception:
        return None
    # Invert so ink is non-zero for getbbox
    from PIL import ImageOps
    inv = ImageOps.invert(img)
    bbox = inv.getbbox()
    if not bbox:
        return None
    crop = img.crop(bbox).resize((20, 20))
    return list(crop.getdata())

# Build Unicode reference bank (singletons + key conjuncts/vowels)
uni_chars = [chr(cp) for cp in range(0x11100, 0x11148)]
uni_bank = {}
for uf in UNI_FONTS:
    tt = TTFont(uf)
    cmap = tt.getBestCmap() or {}
    for ch in uni_chars:
        if ord(ch) in cmap:
            vec = render_glyph(uf, ch)
            if vec:
                uni_bank.setdefault(ch, []).append(vec)

print(f"Built Unicode reference vectors for {len(uni_bank)} Chakma codepoints")

# Also load ccpConverter.js mappings for Arjyban, Sujoyan, Alaam
with open('/data/user/0/ai.antigem/files/usr/tmp/languagetools/ccpConverter.js') as f:
    js = f.read()

# Compare each ASCII font's printable ASCII + Latin-1 chars against Arjyban/Sujoyan/Alaam
# Specifically test which of the 19 ASCII fonts match Arjyban, Sujoyan, Alaam, or have unique maps
ascii_fonts = sorted(glob.glob(os.path.join(BASE, 'ASCII Font/*.[tT][tT][fF]')))
ref_paths = {
    'Arjyban': os.path.join(BASE, 'ASCII Font/ArjyabanCN.TTF'),
    'Sujoyan': os.path.join(BASE, 'ASCII Font/Chakma(SuJoyan).ttf'),
    'Alaam': os.path.join(BASE, 'ASCII Font/Alaam.ttf'),
}

def vec_dist(a, b):
    return sum(abs(x - y) for x, y in zip(a, b)) / len(a)

for fp in ascii_fonts:
    name = os.path.basename(fp)
    tt = TTFont(fp)
    cmap = tt.getBestCmap() or {}
    # Count how many keys match Arjyban vs Sujoyan vs Alaam visually (dist < 35)
    matches = {r: 0 for r in ref_paths}
    total_nonempty = 0
    for cp in range(0x21, 0x7f):
        if cp not in cmap: continue
        v = render_glyph(fp, chr(cp))
        if not v: continue
        total_nonempty += 1
        for rname, rp in ref_paths.items():
            rv = render_glyph(rp, chr(cp))
            if rv and vec_dist(v, rv) < 42:
                matches[rname] += 1
    best = max(matches, key=matches.get)
    print(f"{name:24s} | chars={total_nonempty:2d} | matches={matches} | family={best}")
