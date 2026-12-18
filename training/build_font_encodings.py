import os, glob, json, subprocess
from PIL import Image, ImageDraw, ImageFont, ImageOps
from fontTools.ttLib import TTFont

BASE_FONTS = '/data/user/0/ai.antigem/files/home/projects/ChakmaOCR/fonts'
OUT_JSON = '/data/user/0/ai.antigem/files/home/projects/ChakmaOCR/data/font_encodings.json'

# 1. Extract exact private_use_map_combined from ccpConverter.js via Node
node_script = r"""
const fs = require('fs');
const vm = require('vm');
const base = fs.readFileSync('/data/user/0/ai.antigem/files/usr/tmp/languagetools/baseConverter.js', 'utf8').replace(/let langConverterClass/g, 'var langConverterClass');
const ccp = fs.readFileSync('/data/user/0/ai.antigem/files/usr/tmp/languagetools/ccpConverter.js', 'utf8').replace(/const langConverter/g, 'var langConverter');
const ctx = { Map, Object, Array, RegExp, console };
vm.createContext(ctx);
vm.runInContext(base + '\n' + ccp, ctx);
const out = {};
for (const [k, v] of ctx.langConverter.one2oneMap.entries()) {
  out[k] = v;
}
console.log(JSON.stringify(out));
"""
raw_map = json.loads(subprocess.check_output(['node', '-e', node_script], text=True))

# Fix known typo: Alaam is index 2, Sujoyan is index 1, Arjyban is index 0
arjyban_map = {k: v[0] for k, v in raw_map.items() if len(v) > 0 and v[0] not in (None, '\u0000')}
sujoyan_map = {k: v[1] for k, v in raw_map.items() if len(v) > 1 and v[1] not in (None, '\u0000')}
alaam_map   = {k: v[2] for k, v in raw_map.items() if len(v) > 2 and v[2] not in (None, '\u0000')}

def render_vec(font_path, text, size=44):
    img = Image.new('L', (96, 96), 255)
    draw = ImageDraw.Draw(img)
    try:
        f = ImageFont.truetype(font_path, size)
        draw.text((20, 20), text, font=f, fill=0)
    except Exception:
        return None
    inv = ImageOps.invert(img)
    bbox = inv.getbbox()
    if not bbox:
        return None
    w, h = bbox[2] - bbox[0], bbox[3] - bbox[1]
    if w == 0 or h == 0:
        return None
    # Aspect-aware padding to 24x24
    crop = img.crop(bbox)
    scale = 20.0 / max(w, h)
    nw, nh = max(1, int(round(w * scale))), max(1, int(round(h * scale)))
    resized = crop.resize((nw, nh), Image.Resampling.BILINEAR)
    canvas = Image.new('L', (24, 24), 255)
    canvas.paste(resized, ((24 - nw) // 2, (24 - nh) // 2))
    return list(canvas.getdata())

def dist(a, b):
    return sum(abs(x - y) for x, y in zip(a, b)) / len(a)

# Build reference glyph bank: (unicode_str, vec)
ref_bank = []
ref_fonts = [
    ('Arjyban', os.path.join(BASE_FONTS, 'ASCII Font/ArjyabanCN.TTF'), arjyban_map),
    ('Sujoyan', os.path.join(BASE_FONTS, 'ASCII Font/Chakma(SuJoyan).ttf'), sujoyan_map),
    ('Alaam',   os.path.join(BASE_FONTS, 'ASCII Font/Alaam.ttf'), alaam_map),
]
for rname, rpath, rmap in ref_fonts:
    tt = TTFont(rpath)
    cmap = tt.getBestCmap() or {}
    for ch, uni in rmap.items():
        if not uni or uni.strip() == '':
            continue
        if ord(ch) in cmap:
            v = render_vec(rpath, ch)
            if v:
                ref_bank.append((uni, v, rname))

# Also add direct Unicode Chakma glyphs from RibengUni and NotoSansChakma
uni_candidates = [chr(cp) for cp in range(0x11100, 0x11148)]
# Add virama conjuncts & common combinations
for c in range(0x11107, 0x11127):
    uni_candidates.append('\U00011133' + chr(c))
for uf in [os.path.join(BASE_FONTS, 'Chakma Unicode/RibengUni.ttf'),
           os.path.join(BASE_FONTS, 'Chakma Unicode/NotoSansChakma-Regular.ttf')]:
    for ustr in uni_candidates:
        v = render_vec(uf, ustr)
        if v:
            ref_bank.append((ustr, v, 'Unicode'))

print(f"Reference glyph bank size: {len(ref_bank)}")

all_font_maps = {
    'Arjyban': {'family': 'Arjyban', 'file': 'ArjyabanCN.TTF', 'map': arjyban_map},
    'Sujoyan': {'family': 'Sujoyan', 'file': 'Chakma(SuJoyan).ttf', 'map': sujoyan_map},
    'Alaam':   {'family': 'Alaam',   'file': 'Alaam.ttf', 'map': alaam_map},
}

# Now infer maps for every other ASCII font
ascii_files = sorted(glob.glob(os.path.join(BASE_FONTS, 'ASCII Font/*.[tT][tT][fF]')))
for fp in ascii_files:
    fname = os.path.basename(fp)
    if fname in ('ArjyabanCN.TTF', 'Chakma(SuJoyan).ttf', 'Alaam.ttf'):
        continue
    tt = TTFont(fp)
    cmap = tt.getBestCmap() or {}
    # Find closest base family first
    family_scores = {'Arjyban': 0, 'Sujoyan': 0, 'Alaam': 0}
    inferred = {' ': ' '}
    cps = sorted([cp for cp in cmap.keys() if 0x21 <= cp <= 0xff or cp in (0x2013,0x2014,0x2018,0x2019,0x201a,0x201c,0x201d,0x201e,0x2020,0x2021,0x2022,0x2026,0x2030,0x2039,0x203a,0x20ac,0x2122,0x0152,0x0153,0x0160,0x0178,0x017d,0x017e,0x0192,0x02c6)])
    for cp in cps:
        ch = chr(cp)
        v = render_vec(fp, ch)
        if not v:
            continue
        # Preserve ASCII digits if identical to ASCII digits? No, Chakma fonts encode Chakma digits 0-9!
        best_d = 9999
        best_u = ch
        best_src = None
        for uni, rv, src in ref_bank:
            d = dist(v, rv)
            if d < best_d:
                best_d = d
                best_u = uni
                best_src = src
        if best_d < 48:
            inferred[ch] = best_u
            if best_src in family_scores:
                family_scores[best_src] += 1
        else:
            # fallback to dominant family if char exists there
            inferred[ch] = ch
    dom_family = max(family_scores, key=family_scores.get)
    key_name = os.path.splitext(fname)[0]
    all_font_maps[key_name] = {
        'family': dom_family,
        'file': fname,
        'matched_glyphs': len(inferred) - 1,
        'map': inferred
    }
    print(f"Mapped {key_name:22s} | glyphs={len(inferred)-1:3d} | dom={dom_family} {family_scores}")

os.makedirs(os.path.dirname(OUT_JSON), exist_ok=True)
with open(OUT_JSON, 'w', encoding='utf-8') as f:
    json.dump(all_font_maps, f, ensure_ascii=False, indent=2)
print("Saved", OUT_JSON)
