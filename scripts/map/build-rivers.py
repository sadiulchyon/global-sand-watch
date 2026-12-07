"""Build the river lines for the map from Natural Earth 1:50m rivers and lake centerlines v5.1.2 (public domain).

Usage: python3 -I scripts/map/build-rivers.py /path/to/ne_50m_rivers_lake_centerlines.geojson
Source: https://github.com/nvkelso/natural-earth-vector/tree/v5.1.2/geojson
Same projection as scripts/map/build-world.py. Lines are simplified (Douglas-Peucker) to keep the file small.
Each entry is [scalerank, name, path]; scalerank 1 is the largest rivers, 6 the smallest in this file.
These are reference geography: river lines, not basin boundaries or mining sites.
"""
import hashlib, json, sys
from pathlib import Path

payload = Path(sys.argv[1]).read_bytes()
assert hashlib.sha256(payload).hexdigest() == 'f286e0ce978fde999ca2d7a78c764be08542e19b63cded52b05c12d5173ccc51'
K, LAT0, TOL = 2.5, 84, 0.15

def simplify(pts):
    if len(pts) < 3:
        return pts
    (x0, y0), (x1, y1) = pts[0], pts[-1]
    dx, dy = x1 - x0, y1 - y0
    norm = (dx * dx + dy * dy) ** .5 or 1e-9
    far, idx = 0, 0
    for i, (x, y) in enumerate(pts[1:-1], 1):
        d = abs(dy * x - dx * y + x1 * y0 - y1 * x0) / norm if (dx or dy) else ((x - x0) ** 2 + (y - y0) ** 2) ** .5
        if d > far:
            far, idx = d, i
    if far <= TOL:
        return [pts[0], pts[-1]]
    return simplify(pts[:idx + 1])[:-1] + simplify(pts[idx:])

merged = {}
for f in json.loads(payload)['features']:
    p = f['properties']
    g = f['geometry']
    if not g:
        continue
    lines = [g['coordinates']] if g['type'] == 'LineString' else g['coordinates']
    parts = []
    for line in lines:
        pts = [((lon + 180) * K, (LAT0 - lat) * K) for lon, lat in line if lat > -58]
        pts = simplify(pts)
        pts = [(round(x, 1), round(y, 1)) for x, y in pts]
        pts = [q for i, q in enumerate(pts) if i == 0 or q != pts[i - 1]]
        if len(pts) > 1:
            parts.append('M' + 'L'.join(f'{x:g},{y:g}' for x, y in pts))
    if parts:
        key = (int(p['scalerank']), p.get('name') or '')
        merged[key] = merged.get(key, '') + ''.join(parts)
out = [[r, n, d] for (r, n), d in sorted(merged.items())]
Path('public/world-rivers.js').write_text(
    '// Natural Earth 1:50m rivers and lake centerlines v5.1.2, public domain. Built by scripts/map/build-rivers.py.\n'
    'export const rivers = ' + json.dumps(out, ensure_ascii=False, separators=(',', ':')) + ';\n')
print(len(out), 'rivers', Path('public/world-rivers.js').stat().st_size, 'bytes')
