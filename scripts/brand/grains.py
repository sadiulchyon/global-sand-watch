"""Letters filled with sand and gravel grains, written as SVG."""
import math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import distance_transform_edt

SAND = ['#e4c48a', '#d6ad69', '#c99550', '#b97a2a', '#efd9ad', '#a8692a']
GRAVEL = ['#8b7d70', '#a69886', '#6e625a', '#c0b19c', '#5a4f48', '#9a8a73', '#7b6a5c', '#b5a690']
TEAL = ['#2b6f6a', '#3f8a83', '#1f5652', '#5c9f97', '#9cc3bc']

def mask_for(ch, font_path, height=520):
    font = ImageFont.truetype(font_path, int(height * 1.38))
    img = Image.new('L', (int(height * 2.4), int(height * 2)), 0)
    d = ImageDraw.Draw(img)
    d.text((height * .2, height * .1), ch, font=font, fill=255)
    a = np.array(img) > 127
    ys, xs = np.nonzero(a)
    a = a[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    return a

def blob_path(cx, cy, r, elong, rot, rng, n=9, jitter=.13):
    pts = []
    for i in range(n):
        t = 2 * math.pi * i / n
        rr = r * (1 + rng.uniform(-jitter, jitter))
        x, y = rr * math.cos(t), rr * math.sin(t) * elong
        c, s = math.cos(rot), math.sin(rot)
        pts.append((cx + x * c - y * s, cy + x * s + y * c))
    # closed Catmull-Rom to cubic Bezier
    d = f'M{pts[0][0]:.1f} {pts[0][1]:.1f}'
    for i in range(n):
        p0, p1, p2, p3 = pts[i - 1], pts[i], pts[(i + 1) % n], pts[(i + 2) % n]
        c1 = (p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)
        c2 = (p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)
        d += f'C{c1[0]:.1f} {c1[1]:.1f} {c2[0]:.1f} {c2[1]:.1f} {p2[0]:.1f} {p2[1]:.1f}'
    return d + 'Z'

def pack(mask, radii_fn, count, rng, gap=1.0, inside=.92, sort_desc=False):
    dist = distance_transform_edt(mask)
    h, w = mask.shape
    radii = [radii_fn(rng) for _ in range(count)]
    if sort_desc: radii.sort(reverse=True)
    maxr = max(radii)
    cell = 2 * maxr + gap
    grid = {}
    placed = []
    ys, xs = np.nonzero(dist > 0)
    for r in radii:
        ok_idx = np.nonzero(dist[ys, xs] >= r * inside)[0]
        if not len(ok_idx): continue
        for _ in range(60):
            k = ok_idx[rng.randrange(len(ok_idx))]
            x, y = xs[k] + rng.random() - .5, ys[k] + rng.random() - .5
            gx, gy = int(x // cell), int(y // cell)
            clash = False
            for i in (-1, 0, 1):
                for j in (-1, 0, 1):
                    for (px, py, pr) in grid.get((gx + i, gy + j), ()):
                        if (px - x) ** 2 + (py - y) ** 2 < (pr + r + gap) ** 2:
                            clash = True; break
                    if clash: break
                if clash: break
            if not clash:
                grid.setdefault((gx, gy), []).append((x, y, r))
                placed.append((x, y, r)); break
    return placed

def sand_letter(mask, rng, r=(2.1, 3.6), palette=SAND, density=.9, ox=0, oy=0, s=1):
    area = mask.sum()
    mean_r = sum(r) / 2
    n = int(area / (math.pi * mean_r ** 2) * density)
    pts = pack(mask, lambda g: g.uniform(*r), n, rng, gap=.5, inside=.6)
    out = []
    for x, y, rr in pts:
        out.append(f'<circle cx="{ox + x * s:.1f}" cy="{oy + y * s:.1f}" r="{rr * s:.2f}" fill="{rng.choice(palette)}"/>')
    return ''.join(out)

def gravel_letter(mask, rng, r=(7, 24), palette=GRAVEL, ox=0, oy=0, s=1, fill_sand=False):
    area = mask.sum()
    n = int(area / (math.pi * 10 ** 2) * 1.6)
    pts = pack(mask, lambda g: g.uniform(*r) if g.random() < .7 else g.uniform(r[0], r[0] * 1.5), n, rng, gap=1.6, inside=.8, sort_desc=True)
    out = []
    for x, y, rr in pts:
        el, rot = rng.uniform(.62, .95), rng.uniform(0, math.pi)
        cx, cy, R = ox + x * s, oy + y * s, rr * s
        out.append(f'<path d="{blob_path(cx, cy, R, el, rot, rng)}" fill="{rng.choice(palette)}"/>')
        if R > 6:
            out.append(f'<ellipse cx="{cx - R * .28:.1f}" cy="{cy - R * .3 * el:.1f}" rx="{R * .42:.1f}" ry="{R * .26 * el:.1f}" transform="rotate({math.degrees(rot) * .2:.0f} {cx:.1f} {cy:.1f})" fill="#fff" fill-opacity=".18"/>')
    if fill_sand:
        # sand in the voids between pebbles
        voids = mask.copy()
        yy, xx = np.mgrid[0:mask.shape[0], 0:mask.shape[1]]
        for x, y, rr in pts:
            x0, x1, y0, y1 = int(max(0, x - rr - 2)), int(min(mask.shape[1], x + rr + 3)), int(max(0, y - rr - 2)), int(min(mask.shape[0], y + rr + 3))
            sub = (xx[y0:y1, x0:x1] - x) ** 2 + (yy[y0:y1, x0:x1] - y) ** 2 < (rr + .8) ** 2
            voids[y0:y1, x0:x1] &= ~sub
        out.insert(0, sand_letter(voids, rng, r=(1.4, 2.2), density=.75, ox=ox, oy=oy, s=s))
    return ''.join(out)

def graded_letter(mask, rng, ox=0, oy=0, s=1, direction='down'):
    """Grains fine at the top, coarse at the bottom: a graded bed."""
    h = mask.shape[0]
    out = []
    bands = 5
    for b in range(bands):
        m = np.zeros_like(mask)
        y0, y1 = int(h * b / bands), int(h * (b + 1) / bands)
        m[y0:y1] = mask[y0:y1]
        t = b / (bands - 1) if direction == 'down' else 1 - b / (bands - 1)
        if t < .45:
            out.append(sand_letter(m, rng, r=(1.9 + 2.5 * t, 3.2 + 3 * t), palette=SAND if t < .3 else SAND[:4] + GRAVEL[1:3], ox=ox, oy=oy, s=s))
        else:
            out.append(gravel_letter(m, rng, r=(4 + 9 * t, 7 + 16 * t), ox=ox, oy=oy, s=s, fill_sand=True))
    return ''.join(out)

def water_letter(mask, rng, ox=0, oy=0, s=1, spacing=15, amp=4.5, width=7.5, palette=('#2b6f6a', '#3f8a83', '#1f5652')):
    """Horizontal wavy lines clipped to the letter: water."""
    h, w = mask.shape
    out = []
    k = 0
    for y0 in np.arange(spacing / 2, h, spacing):
        phase = rng.uniform(0, 6.3); wl = rng.uniform(70, 95)
        seg = []
        def flush():
            if len(seg) > 1:
                d = 'M' + 'L'.join(f'{ox + px * s:.1f} {oy + py * s:.1f}' for px, py in seg)
                out.append(f'<path d="{d}" fill="none" stroke="{palette[k % len(palette)]}" stroke-width="{width * s:.1f}" stroke-linecap="round"/>')
        for x in np.arange(0, w, 3):
            y = y0 + amp * math.sin(2 * math.pi * x / wl + phase)
            yi, xi = int(round(y)), int(x)
            inside = 0 <= yi < h and mask[max(0, yi - 3):yi + 4, xi].all() if 0 <= yi < h else False
            if inside: seg.append((x, y))
            else:
                flush(); seg = []
        flush(); k += 1
    return ''.join(out)

def graded2(mask, rng, ox=0, oy=0, s=1, rmin=2.0, rmax=22, split=6.0, top_fine=True):
    """Continuous graded bed: grain size grows smoothly from top to bottom."""
    dist = distance_transform_edt(mask)
    h, w = mask.shape
    ys, xs = np.nonzero(mask)
    n = 30000
    idx = [rng.randrange(len(xs)) for _ in range(n)]
    cand = []
    for i in idx:
        x, y = xs[i] + rng.random() - .5, ys[i] + rng.random() - .5
        t = min(1, max(0, y / h if top_fine else 1 - y / h))
        r = rmin + (rmax - rmin) * (t ** 2.2) * rng.uniform(.7, 1.15)
        cand.append((r, x, y))
    cand.sort(reverse=True)
    cell = 2 * rmax + 2
    grid, placed = {}, []
    for r, x, y in cand:
        yi, xi = int(min(h - 1, max(0, y))), int(min(w - 1, max(0, x)))
        if dist[yi, xi] < r * (.8 if r > split else .6): continue
        gap = 1.4 if r > split else .5
        gx, gy = int(x // cell), int(y // cell)
        ok = True
        for i in (-1, 0, 1):
            for j in (-1, 0, 1):
                for (px, py, pr) in grid.get((gx + i, gy + j), ()):
                    if (px - x) ** 2 + (py - y) ** 2 < (pr + r + gap) ** 2: ok = False; break
                if not ok: break
            if not ok: break
        if ok:
            grid.setdefault((gx, gy), []).append((x, y, r)); placed.append((x, y, r))
    out = []
    for x, y, r in placed:
        cx, cy, R = ox + x * s, oy + y * s, r * s
        if r > split:
            el, rot = rng.uniform(.62, .95), rng.uniform(0, math.pi)
            out.append(f'<path d="{blob_path(cx, cy, R, el, rot, rng)}" fill="{rng.choice(GRAVEL)}"/>')
            out.append(f'<ellipse cx="{cx - R * .28:.1f}" cy="{cy - R * .3 * el:.1f}" rx="{R * .42:.1f}" ry="{R * .26 * el:.1f}" fill="#fff" fill-opacity=".18"/>')
        else:
            pal = SAND if r < 4 else SAND[:4] + GRAVEL[:4]
            out.append(f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="{R:.2f}" fill="{rng.choice(pal)}"/>')
    return ''.join(out)
