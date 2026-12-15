#!/usr/bin/env python3
"""Place the study sites of the research-layer papers (watches/literature) on the map.

Inputs:
  lenses/study-site-hints.json  {LIT id: [site, ...]}, read paper by paper from each record's own location, title and
                                summary. A site is a comma-separated place phrase, most specific part first; every part
                                appears in the record's text (scripts/check.mjs tests this). A last part that is a
                                country name says which country the site is in when the paper covers several.
  GEO/                          the same place lists as scripts/geo/match_places.py (geoBoundaries, Natural Earth towns)
  NE/                           Natural Earth 1:10m physical layers (public domain): ne_10m_lakes.geojson,
                                ne_10m_geography_regions_polys.geojson (deltas) and ne_10m_geography_marine_polys.geojson
                                (bays), from github.com/nvkelso/natural-earth-vector
Output: lenses/study-sites.json  {gid: [[lat, lon, level, matched name], ...]}  and a report for review.

Usage: python3 -I scripts/geo/match_study_sites.py REPO GEO NE [--report FILE]

A town or admin unit is matched with the same rules as the press records (match_places.place), so a name that is not
found, or found in more than one place, gives no point. A lake, delta or bay named as such is placed at a point inside
the largest Natural Earth shape of that name (lakes: in the paper's country). Coordinates a
quoted paper gives for its site are used as they are (the middle of a stated range). A river named without a place gets no point: the map draws
the river line for it instead.
"""
import json, re, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from match_places import ADM1_COUNTIES, ISO3, LEVELS, load, norm, place   # noqa: E402

COUNTRY = {norm(k): k for k in ISO3}
COUNTRY.update({'vietnam': 'Viet Nam', 'laos': 'Lao PDR', 'usa': 'United States', 'uk': 'United Kingdom', 'the gambia': 'Gambia',
                'serbia': 'Republic of Serbia', "cote d'ivoire": 'Ivory Coast', 'cote divoire': 'Ivory Coast', 'korea': 'South Korea',
                'drc': 'DR Congo', 'democratic republic of the congo': 'DR Congo', 'timor-leste': 'East Timor', 'timor leste': 'East Timor'})
FEATURE_RE = re.compile(r'\b(lake|lago|lac|lough|hu|delta|reservoir|lagoon|bay)\b')
LAKE_WORDS = re.compile(r'\b(lake|lago|lac|lough|hu|reservoir|represa|lagoon|bay)\b')
SAME = {'taihu': 'tai', 'irrawaddy': 'ayeyarwady'}   # one feature, two spellings (Lake Taihu = Tai Hu)


def interior_point(geom):
    """A point inside the largest ring of a (multi)polygon: the middle of the widest horizontal run through its centre."""
    polys = geom['coordinates'] if geom['type'] == 'MultiPolygon' else [geom['coordinates']]
    ring = max((p[0] for p in polys), key=len)
    ys = sorted(y for _, y in ring)
    best = None
    for q in (.5, .4, .6, .3, .7):
        y = ys[int(len(ys) * q)] + 1e-7
        xs = sorted(x0 + (y - y0) * (x1 - x0) / (y1 - y0) for (x0, y0), (x1, y1) in zip(ring, ring[1:] + ring[:1]) if (y0 > y) != (y1 > y))
        for a, b in zip(xs[::2], xs[1::2]):
            if not best or b - a > best[0]: best = (b - a, (a + b) / 2, y)
    return (best[2], best[1], len(ring)) if best else None


def load_features(ne):
    feats = []   # (normalised bare name, kind, admin country, lat, lon, name)
    lakes = json.loads((ne / 'ne_10m_lakes.geojson').read_text())['features']
    for f in lakes:
        p = f['properties']
        for nm in {p.get('name'), p.get('name_en'), p.get('name_alt')} - {None, ''}:
            pt = interior_point(f['geometry'])
            if pt: feats.append((bare(nm), 'lake', p.get('admin') or '', pt[0], pt[1], p.get('name_en') or p['name'], pt[2]))
    for f in json.loads((ne / 'ne_10m_geography_regions_polys.geojson').read_text())['features']:
        p = f['properties']
        if p['FEATURECLA'] != 'Delta': continue
        pt = interior_point(f['geometry'])
        for nm in {p['NAME'], p.get('NAME_EN')} - {None, ''}:
            feats.append((bare(nm), 'delta', '', pt[0], pt[1], p['NAME'], pt[2]))
    for f in json.loads((ne / 'ne_10m_geography_marine_polys.geojson').read_text())['features']:
        p = f['properties']
        if not p.get('name') or not re.search(r'\bbay\b', p['name'], re.I): continue
        pt = interior_point(f['geometry'])
        if pt: feats.append((bare(p['name']), 'bay', '', pt[0], pt[1], p['name'], pt[2]))
    return feats


def bare(name):
    n = ' '.join(SAME.get(w, w) for w in LAKE_WORDS.sub(' ', norm(name)).split())
    return re.sub(r'^(of|the)\s+', '', n)


def feature(site, country, feats):
    first = norm(re.sub(r'\([^)]*\)', ' ', site.split(',')[0]))   # "Ayeyarwady (Irrawaddy) Delta"
    m = FEATURE_RE.search(first)
    if not m: return None
    kind = {'delta': 'delta', 'bay': 'bay'}.get(m.group(1), 'lake')
    key = bare(re.sub(r'\b(river|delta)\b', ' ', first)) if kind == 'delta' else bare(first)
    key = re.sub(r'^(north|south|east|west|northern|southern|eastern|western|upper|lower)\s+', '', key)
    hits = [f for f in feats if f[1] == kind and (f[0] == key or (kind == 'delta' and f[0] == key + ' delta'.strip()) or (kind == 'delta' and f[0].replace(' delta', '') == key))]
    if kind == 'lake' and country:
        own = [f for f in hits if norm(f[2]) == norm(country) or COUNTRY.get(norm(f[2])) == country]
        hits = own or [f for f in hits if not f[2]]
    if not hits: return None   # every hit carries the same name; a feature drawn in several pieces: take the largest
    f = max(hits, key=lambda f: f[6])
    return [round(f[3], 4), round(f[4], 4), kind, re.sub(r'\s+', ' ', site.split(',')[0]).strip()]   # named as the paper names it


def main():
    repo, geo, ne = Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3])
    report = Path(sys.argv[sys.argv.index('--report') + 1]) if '--report' in sys.argv else None
    recs = {r['id']: r for r in json.loads((repo / 'watches/literature/archive.json').read_text())['records']}
    hints = json.loads((repo / 'lenses/study-site-hints.json').read_text())['records']
    idx, feats = load(geo), load_features(ne)
    out, lines, missed = {}, [], 0
    for lid, sites in sorted(hints.items()):
        r = recs[lid]
        got = []
        for site in sites:
            if isinstance(site, dict):   # read from the abstract or full text; the quote is kept in the hints
                if 'lat' in site:   # coordinates the paper itself gives (the middle of a stated range)
                    hit = [site['lat'], site['lon'], 'coordinates', site['site']]
                    if all(abs(hit[0] - g[0]) + abs(hit[1] - g[1]) > 1e-3 for g in got): got.append(hit)
                    lines.append(f"{lid}\t{site['site']}\t=> coordinates given in the paper"); continue
                site = site['site']
            parts = [p.strip() for p in site.split(',')]
            country = COUNTRY.get(norm(parts[-1]))
            if country and len(parts) > 1: parts = parts[:-1]
            options = [country] if country else (r['countries'] or [])
            hit = None
            for c in options:
                hit = feature(', '.join(parts), c, feats)
                if hit: break
                iso = ISO3.get(c)
                if not iso or iso not in idx: continue
                m = place(', '.join(parts), idx[iso], iso)
                if m:
                    if hit: hit = None; break   # found in two of the paper's countries: no point
                    level = 'county' if m[0] == 'ADM1' and iso in ADM1_COUNTIES else LEVELS[m[0]]
                    name = re.sub(r'\s*\([^)]*\)', '', m[5]).strip()   # "Imphal (MCI + OG) (Major part)", "Paravur (M)"
                    hit = [round(m[1], 4), round(m[2], 4), level, name.title() if name.isupper() else name]
            if hit and all(abs(hit[0] - g[0]) + abs(hit[1] - g[1]) > 1e-3 for g in got): got.append(hit)
            lines.append(f"{lid}\t{site}\t=> {hit[3] + ' (' + hit[2] + ')' if hit else '-'}")
            missed += not hit
        if got: out[f'literature:{lid}'] = got
    (repo / 'lenses/study-sites.json').write_text(json.dumps({'about': 'Approximate points for the study sites of the research papers, matched by name from the places each paper names (lenses/study-site-hints.json) to geoBoundaries admin units (CC BY 4.0), Natural Earth populated places, lakes and deltas (public domain) by scripts/geo/match_study_sites.py. A point marks the named place or unit, not the exact site.', 'records': out}, ensure_ascii=False, separators=(',', ':')) + '\n')
    n = sum(len(v) for v in out.values())
    print(f'{len(out)} of {len(recs)} papers placed, {n} points; {missed} of {sum(len(s) for s in hints.values())} named sites not found')
    if report: report.write_text('\n'.join(lines) + '\n')


if __name__ == '__main__':
    main()
