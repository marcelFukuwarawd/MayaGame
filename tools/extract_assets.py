"""Recorta os sprites das artes originais e remove o fundo.
Uso: python3 tools/extract_assets.py <pasta_com_artes_originais>
Espera os arquivos: jaguar.png, warrior.png, hunter.png, skeleton.png, background.png, tileset.png
"""
import sys, os
from collections import deque
from PIL import Image

SRC = sys.argv[1]
OUT = os.path.join(os.path.dirname(__file__), '..', 'app', 'src', 'main', 'assets', 'www', 'img')
os.makedirs(OUT, exist_ok=True)

def near(c, ref, tol):
    return abs(c[0]-ref[0]) <= tol and abs(c[1]-ref[1]) <= tol and abs(c[2]-ref[2]) <= tol

def remove_bg(im, tol, refs=None):
    im = im.convert('RGBA')
    w, h = im.size
    px = im.load()
    if refs is None:
        refs = [px[0, 0][:3]]
    seen = bytearray(w*h)
    q = deque()
    for x in range(w):
        q.append((x, 0)); q.append((x, h-1))
    for y in range(h):
        q.append((0, y)); q.append((w-1, y))
    while q:
        x, y = q.popleft()
        if x < 0 or y < 0 or x >= w or y >= h: continue
        i = y*w+x
        if seen[i]: continue
        seen[i] = 1
        c = px[x, y]
        if c[3] == 0 or any(near(c, r, tol) for r in refs):
            px[x, y] = (0, 0, 0, 0)
            q.extend(((x+1, y), (x-1, y), (x, y+1), (x, y-1)))
    return im

def erase_grid(im, beige):
    """Apaga as linhas finas da grade do tileset (viram fundo bege)."""
    im = im.convert('RGB'); px = im.load(); w, h = im.size
    isb = lambda c: any(near(c, r, 24) for r in beige)
    isg = lambda c: 150 <= c[0] <= 200 and 135 <= c[1] <= 185 and 120 <= c[2] <= 170 and c[0] > c[2] + 15
    marks = []
    for y in range(h):
        for x in range(w):
            c = px[x, y]
            if not isg(c): continue
            v = 0 <= y-3 and y+3 < h and isb(px[x, y-3]) and isb(px[x, y+3])
            hz = 0 <= x-3 and x+3 < w and isb(px[x-3, y]) and isb(px[x+3, y])
            if v or hz: marks.append((x, y))
    for m in marks: px[m] = beige[0]
    return im

def kill_thin_lines(im, minlen=12):
    """Apaga traços retos de até 3px de espessura (restos da grade)."""
    for transpose in (False, True):
        if transpose: im = im.transpose(Image.Transpose.TRANSPOSE)
        px = im.load(); w, h = im.size
        op = lambda x, y: 0 <= x < w and 0 <= y < h and px[x, y][3] > 0
        def thick(x, y):
            t = 1; d = 1
            while op(x, y-d) and t < 5: t += 1; d += 1
            d = 1
            while op(x, y+d) and t < 5: t += 1; d += 1
            return t
        kill = []
        for y in range(h):
            x = 0
            while x < w:
                if not op(x, y): x += 1; continue
                x0 = x
                while x < w and op(x, y): x += 1
                if x - x0 < minlen: continue
                thin = sum(1 for xx in range(x0, x) if thick(xx, y) <= 3)
                if thin >= 0.8 * (x - x0):
                    kill += [(xx, y) for xx in range(x0, x)]
        for k in kill: px[k] = (0, 0, 0, 0)
        if transpose: im = im.transpose(Image.Transpose.TRANSPOSE)
    return im

def key_color(im, refs, tol):
    px = im.load(); w, h = im.size
    for y in range(h):
        for x in range(w):
            c = px[x, y]
            if c[3] and any(near(c, r, tol) for r in refs): px[x, y] = (0, 0, 0, 0)
    return im

def remove_white(im, tol=12):
    px = im.load(); w, h = im.size
    for y in range(h):
        for x in range(w):
            c = px[x, y]
            if c[3] and c[0] > 255-tol and c[1] > 255-tol and c[2] > 255-tol:
                px[x, y] = (0, 0, 0, 0)
    return im

def downscale(im, height):
    w = max(1, round(im.width * height / im.height))
    return im.resize((w, height), Image.BOX)

def trim(im):
    bb = im.getbbox()
    return im.crop(bb) if bb else im

def split_columns(im, n):
    """Separa as n figuras (frente/lado/costas) por colunas vazias."""
    w, h = im.size
    a = im.split()[3].load()
    cols = [any(a[x, y] > 0 for y in range(0, h, 2)) for x in range(w)]
    segs, start = [], None
    for x, c in enumerate(cols + [False]):
        if c and start is None: start = x
        if not c and start is not None:
            segs.append((start, x)); start = None
    segs = [s for s in segs if s[1]-s[0] > 20]
    # junta segmentos próximos até ficar com n
    while len(segs) > n:
        gaps = [segs[i+1][0]-segs[i][1] for i in range(len(segs)-1)]
        i = gaps.index(min(gaps))
        segs[i] = (segs[i][0], segs[i+1][1]); del segs[i+1]
    return [trim(im.crop((s[0], 0, s[1], h))) for s in segs]

def drop_shadow(im):
    """Remove a sombra marrom-clara no chão das folhas de personagem."""
    px = im.load(); w, h = im.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a and r > 150 and 120 < g < 190 and 100 < b < 170 and r - b > 35 and r - b < 75 and abs(r-g) < 50 and y > h*0.85:
                px[x, y] = (0, 0, 0, 0)
    return im

HEIGHTS = {'jaguar': 40, 'warrior': 50, 'hunter': 46, 'skeleton': 48}
chars = {'jaguar': 'jaguar', 'warrior': 'warrior', 'hunter': 'hunter', 'skeleton': 'skeleton'}
for name in chars:
    im = Image.open(os.path.join(SRC, name + '.png')).convert('RGB')
    im = remove_white(remove_bg(im, 40, [(254, 254, 254), (250, 250, 250)]), 14)
    views = split_columns(im, 3)
    for v, tag in zip(views, ['front', 'side', 'back']):
        v = trim(remove_bg(v, 60, [(150, 120, 110), (205, 180, 160)])) if name in ('hunter', 'warrior') else v
        v = downscale(v, HEIGHTS[name])
        # alfa binário para manter o visual pixel art
        a = v.split()[3].point(lambda t: 255 if t > 110 else 0); v.putalpha(a)
        v.save(os.path.join(OUT, f'{name}_{tag}.png'))
        print(name, tag, v.size)

bg = Image.open(os.path.join(SRC, 'background.png')).convert('RGB')
bg.save(os.path.join(OUT, 'background.jpg'), quality=90)

ts = Image.open(os.path.join(SRC, 'tileset.png')).convert('RGB')
BEIGE = [(217, 204, 185), (210, 196, 176), (200, 186, 165)]
sprites = {
    'pyramid': (782, 35, 1068, 228), 'arch': (1128, 88, 1254, 234),
    'bridge': (1288, 38, 1702, 152), 'stairs': (1704, 38, 1836, 152),
    'palm1': (1668, 300, 1728, 384), 'palm2': (1730, 210, 1798, 384),
    'palm3': (1796, 256, 1878, 384), 'palm4': (1878, 206, 1984, 384),
    'totem1': (778, 398, 854, 514), 'totem2': (858, 398, 944, 514),
    'totem3': (946, 398, 1004, 514), 'totem4': (1016, 398, 1070, 514),
    'statue': (1098, 412, 1154, 514), 'rock1': (1154, 422, 1234, 514),
    'rock2': (1232, 444, 1334, 514), 'rock3': (1334, 452, 1396, 514),
    'pebble': (1404, 480, 1446, 514), 'rock4': (1472, 466, 1522, 514),
    'flower': (1508, 446, 1552, 514), 'plant1': (1552, 440, 1652, 514),
    'plant2': (1654, 450, 1734, 514), 'plant3': (1734, 418, 1824, 514),
    'flower2': (1846, 452, 1910, 514), 'plant4': (1910, 408, 1984, 514),
}
for n, box in sprites.items():
    s = remove_bg(erase_grid(ts.crop(box), BEIGE), 22, BEIGE)
    if not n.startswith(('pyramid', 'arch', 'stairs', 'statue', 'rock', 'pebble', 'totem')):
        s = key_color(s, BEIGE, 12)
    s = trim(kill_thin_lines(s))
    s.save(os.path.join(OUT, f'{n}.png')); print(n, s.size)

# texturas de tiles (usadas em visão lateral)
ts.crop((520, 40, 678, 146)).save(os.path.join(OUT, 'tex_brick.png'))
ts.crop((187, 40, 236, 200)).save(os.path.join(OUT, 'tex_dirt.png'))
ts.crop((20, 40, 66, 86)).save(os.path.join(OUT, 'tex_grass.png'))
ts.crop((20, 462, 236, 512)).save(os.path.join(OUT, 'tex_water.png'))
ts.crop((502, 300, 650, 400)).save(os.path.join(OUT, 'tex_slab.png'))
