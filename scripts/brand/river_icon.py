"""River emblem: a meandering channel across a sandy floodplain, a gravel point bar on the upper bend and a sand
point bar on the lower one (gravel upstream, sand downstream, as rivers sort their bed)."""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import distance_transform_edt
from grains import pack, blob_path, SAND, GRAVEL

S = 512
AMP = 120

def centerline(n=600):
    pts = []
    for i in range(n + 1):
        t = i / n
        y = -60 + t * (S + 120)
        x = S / 2 + AMP * math.sin(2 * math.pi * (y - 45) / 420)
        pts.append((x, y))
    return pts

def build(bg='#ecdcbc', water='#2b6f6a', seed=4, width=76, bar=96, coarse=1.0, speckle=900):
    rng = random.Random(seed)
    pts = centerline()
    im = Image.new('L', (S, S), 0); ImageDraw.Draw(im).line(pts, fill=255, width=2)
    dist = distance_transform_edt(~(np.array(im) > 0))
    yy, xx = np.mgrid[0:S, 0:S]
    xs = np.array([p[0] for p in pts]); ys = np.array([p[1] for p in pts])
    cl_x = np.interp(np.arange(S), ys, xs)          # centreline x at each row
    apexes = [i for i in range(1, len(pts) - 1) if abs(xs[i] - S / 2) >= abs(xs[i - 1] - S / 2) and abs(xs[i] - S / 2) >= abs(xs[i + 1] - S / 2) and 100 < ys[i] < S - 100]
    bars = []
    L = 150
    for i in apexes:
        side = -math.copysign(1, xs[i] - S / 2)     # inside of the bend faces the tile centre
        dy = np.abs(yy - ys[i])
        taper = np.clip(np.cos(np.pi / 2 * dy / L), 0, None) ** 1.3
        inner = (xx - cl_x[np.clip(yy, 0, S - 1)]) * side > 0
        m = inner & (dist > width / 2 + 4) & (dist < width / 2 + 4 + bar * taper) & (dy < L)
        bars.append((ys[i], m))
    bars.sort(key=lambda b: b[0])
    out = [f'<rect width="{S}" height="{S}" fill="{bg}"/>']
    if speckle:
        for _ in range(speckle):
            out.append(f'<circle cx="{rng.uniform(0, S):.0f}" cy="{rng.uniform(0, S):.0f}" r="{rng.uniform(1.2, 2.4):.1f}" fill="{rng.choice(SAND[2:])}" fill-opacity=".22"/>')
    d = 'M' + 'L'.join(f'{x:.1f} {y:.1f}' for x, y in pts[::5])
    out.append(f'<path d="{d}" fill="none" stroke="{water}" stroke-width="{width}" stroke-linecap="round" stroke-linejoin="round"/>')
    for k, (_, m) in enumerate(bars):
        if k == 0:   # upstream: gravel
            pebbles = pack(m, lambda g: g.uniform(8 * coarse, 17 * coarse) if g.random() < .6 else g.uniform(5 * coarse, 8 * coarse), 900, rng, gap=1.4, inside=.75, sort_desc=True)
            v = m.copy()
            for x, y, r in pebbles: v &= (xx - x) ** 2 + (yy - y) ** 2 > (r + 1) ** 2
            for x, y, r in pack(v, lambda g: g.uniform(1.8, 2.8), 2500, rng, gap=.5, inside=.4):
                out.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r:.1f}" fill="{rng.choice(SAND[:4])}"/>')
            for x, y, r in pebbles:
                el, rot = rng.uniform(.65, .95), rng.uniform(0, math.pi)
                out.append(f'<path d="{blob_path(x, y, r, el, rot, rng)}" fill="{rng.choice(GRAVEL)}"/>')
                out.append(f'<ellipse cx="{x - r * .28:.1f}" cy="{y - r * .3 * el:.1f}" rx="{r * .42:.1f}" ry="{r * .26 * el:.1f}" fill="#fff" fill-opacity=".22"/>')
        else:        # downstream: sand
            for x, y, r in pack(m, lambda g: g.uniform(2.6 * coarse, 4.4 * coarse), 5000, rng, gap=.6, inside=.5):
                out.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r:.1f}" fill="{rng.choice(SAND)}"/>')
    clip = f'<clipPath id="rv-tile"><rect width="{S}" height="{S}" rx="{S * .22:.0f}"/></clipPath>'
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {S} {S}"><defs>{clip}</defs><g clip-path="url(#rv-tile)">{"".join(out)}</g></svg>'

if __name__ == '__main__':
    coarse = float(sys.argv[2]) if len(sys.argv) > 2 else 1.0
    open(sys.argv[1], 'w').write(build(coarse=coarse, speckle=int(900 / coarse ** 2)))
