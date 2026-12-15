import sys, random, math, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from grains import *
from glyph import glyph
INTER = '/usr/share/fonts/opentype/inter/InterDisplay-Black.otf'
_id = [0]
def uid(p): _id[0] += 1; return f'{p}{_id[0]}'

def voids_of(mask, pts, pad=.8):
    v = mask.copy(); h, w = mask.shape
    for x, y, r in pts:
        x0, x1, y0, y1 = int(max(0, x - r - 2)), int(min(w, x + r + 3)), int(max(0, y - r - 2)), int(min(h, y + r + 3))
        yy, xx = np.mgrid[y0:y1, x0:x1]
        v[y0:y1, x0:x1] &= ~((xx - x) ** 2 + (yy - y) ** 2 < (r + pad) ** 2)
    return v

def letter(ch, kind, rng, font=INTER, height=520, coarse=1.0):
    m, d = glyph(ch, font, height)
    cid = uid('c')
    defs = f'<clipPath id="{cid}"><path d="{d}"/></clipPath>'
    clip = lambda inner: f'<g clip-path="url(#{cid})">{inner}</g>'
    if kind == 'sand':
        body = f'<path d="{d}" fill="#dcb878"/>' + clip(sand_letter(m, rng, r=(2.1 * coarse, 3.6 * coarse), density=1.0))
    elif kind == 'gravel':
        pts = pack(m, lambda g: g.uniform(7 * coarse, 24 * coarse) if g.random() < .7 else g.uniform(7 * coarse, 11 * coarse),
                   int(m.sum() / (math.pi * (10 * coarse) ** 2) * 1.6), rng, gap=1.6 * coarse, inside=.8, sort_desc=True)
        peb = []
        for x, y, r in pts:
            el, rot = rng.uniform(.62, .95), rng.uniform(0, math.pi)
            peb.append(f'<path d="{blob_path(x, y, r, el, rot, rng)}" fill="{rng.choice(GRAVEL)}"/>')
            peb.append(f'<ellipse cx="{x - r * .28:.1f}" cy="{y - r * .3 * el:.1f}" rx="{r * .42:.1f}" ry="{r * .26 * el:.1f}" fill="#fff" fill-opacity=".2"/>')
        body = f'<path d="{d}" fill="#c9a874"/>' + clip(sand_letter(voids_of(m, pts), rng, r=(1.4 * coarse, 2.3 * coarse), density=.85)) + ''.join(peb)
    elif kind == 'water':
        body = f'<path d="{d}" fill="#2b6f6a"/>' + clip(water_lines(m.shape, rng))
    elif kind == 'graded':
        body = f'<path d="{d}" fill="#cfae78"/>' + graded_clip(m, rng, clip)
    elif kind == 'solid':
        body = f'<path d="{d}" fill="#2b6f6a"/>'
    elif kind == 'ink':
        body = f'<path d="{d}" fill="#2f2520"/>'
    elif kind == 'deep':
        body = f'<path d="{d}" fill="#1f5652"/>'
    return m.shape[1], m.shape[0], defs, body

def water_lines(shape, rng, spacing=26, amp=5, width=5):
    h, w = shape; out = []
    for i, y0 in enumerate(np.arange(spacing * .7, h + spacing, spacing)):
        ph, wl = rng.uniform(0, 6.3), rng.uniform(90, 120)
        pts = [(x, y0 + amp * math.sin(2 * math.pi * x / wl + ph)) for x in np.arange(-10, w + 12, 6)]
        out.append(f'<path d="M' + 'L'.join(f'{x:.0f} {y:.1f}' for x, y in pts) + f'" fill="none" stroke="#cfe3df" stroke-opacity="{.55 if i % 2 else .3}" stroke-width="{width}" stroke-linecap="round"/>')
    return ''.join(out)

def graded_clip(m, rng, clip, rmin=2.0, rmax=22, split=6.0):
    dist = distance_transform_edt(m); h, w = m.shape
    ys, xs = np.nonzero(m)
    cand = []
    for _ in range(40000):
        i = rng.randrange(len(xs)); x, y = xs[i] + rng.random() - .5, ys[i] + rng.random() - .5
        t = min(1, max(0, y / h))
        cand.append((rmin + (rmax - rmin) * t ** 2 * rng.uniform(.75, 1.1), x, y))
    cand.sort(reverse=True)
    cell = 2 * rmax + 2; grid = {}; placed = []
    for r, x, y in cand:
        if dist[int(min(h - 1, max(0, y))), int(min(w - 1, max(0, x)))] < r * (.8 if r > split else .3): continue
        gap = 1.4 if r > split else .5; gx, gy = int(x // cell), int(y // cell); ok = True
        for i in (-1, 0, 1):
            for j in (-1, 0, 1):
                if any((px - x) ** 2 + (py - y) ** 2 < (pr + r + gap) ** 2 for px, py, pr in grid.get((gx + i, gy + j), ())): ok = False; break
            if not ok: break
        if ok: grid.setdefault((gx, gy), []).append((x, y, r)); placed.append((x, y, r))
    fine = sand_letter(voids_of(m, placed), rng, r=(1.5, 2.4), density=.8)
    big, small = [], []
    for x, y, r in placed:
        if r > split:
            el, rot = rng.uniform(.62, .95), rng.uniform(0, math.pi)
            big.append(f'<path d="{blob_path(x, y, r, el, rot, rng)}" fill="{rng.choice(GRAVEL)}"/><ellipse cx="{x - r * .28:.1f}" cy="{y - r * .3 * el:.1f}" rx="{r * .42:.1f}" ry="{r * .26 * el:.1f}" fill="#fff" fill-opacity=".2"/>')
        else:
            small.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r:.2f}" fill="{rng.choice(SAND if r < 3.8 else SAND[:4] + GRAVEL[:4])}"/>')
    return clip(fine + ''.join(small)) + ''.join(big)

def word(spec, seed=11, gap=38, font=INTER, coarse=1.0):
    rng = random.Random(seed); x = 0; defs = body = ''; H = 0
    for ch, kind in spec:
        w, h, d, b = letter(ch, kind, rng, font=font, coarse=coarse)
        defs += d; body += f'<g transform="translate({x:.0f} 0)">{b}</g>'; x += w + gap; H = max(H, h)
    return x - gap, H, defs, body

def svg(w, h, defs, body, pad=24, bg=None):
    rect = f'<rect x="{-pad}" y="{-pad}" width="{w + 2 * pad:.0f}" height="{h + 2 * pad:.0f}" fill="{bg}"/>' if bg else ''
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{-pad} {-pad} {w + 2 * pad:.0f} {h + 2 * pad:.0f}"><defs>{defs}</defs>{rect}{body}</svg>'

if __name__ == '__main__':
    out = sys.argv[1]; os.makedirs(out, exist_ok=True)
    jobs = {
        'A-SGW': ([('S', 'sand'), ('G', 'gravel'), ('W', 'water')], {}),
        'B-SG': ([('S', 'sand'), ('G', 'gravel')], {}),
        'C-GSW-graded': ([('G', 'graded'), ('S', 'graded'), ('W', 'water')], {}),
        'D-S-graded': ([('S', 'graded')], {}),
        'icon-SG': ([('S', 'sand'), ('G', 'gravel')], {'coarse': 2.2, 'seed': 5}),
    }
    for name, (spec, kw) in jobs.items():
        w, h, defs, body = word(spec, **kw)
        open(f'{out}/{name}.svg', 'w').write(svg(w, h, defs, body))
        print(name, os.path.getsize(f'{out}/{name}.svg') // 1024, 'KB', flush=True)
