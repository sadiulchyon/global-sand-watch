#!/usr/bin/env python3
"""Place the study sites of the research-layer papers (watches/literature) on the map.

Inputs:
  lenses/study-site-hints.json  {LIT id: [site, ...]}, read paper by paper from each record's own location, title and
                                summary. A site is a comma-separated place phrase, most specific part first; every part
                                appears in the record's text (scripts/check.mjs tests this). A last part that is a
                                country name says which country the site is in when the paper covers several.
  GEO/                          the same place lists as scripts/geo/match_places.py (geoBoundaries, Natural Earth towns)
  NE/                           Natural Earth 1:10m layers (public domain): ne_10m_admin_0_countries.geojson,
                                ne_10m_rivers_lake_centerlines.geojson (with _europe and _north_america), ne_10m_lakes.geojson,
                                ne_10m_geography_regions_polys.geojson (deltas) and ne_10m_geography_marine_polys.geojson
                                (bays), from github.com/nvkelso/natural-earth-vector
Output: lenses/study-sites.json  {gid: [[lat, lon, level, matched name], ...]}  and a report for review.

Usage: python3 -I scripts/geo/match_study_sites.py REPO GEO NE [--report FILE]

A town or admin unit is matched with the same rules as the press records (match_places.place), so a name that is not
found, or found in more than one place, gives no point. A lake, delta or bay named as such is placed at a point inside
the largest Natural Earth shape of that name (lakes: in the paper's country). Coordinates a
quoted paper gives for its site are used as they are (the middle of a stated range). A paper that names no place but up to four rivers (its `rivers` field, named in its location as the river studied, and not an
estuary, delta, coast or tributary) gets, for each, a point on the Natural
Earth river line near the middle of the stretch inside the paper's country (owner, 15 December 2026: a whole river
may stand at its approximate centre), labelled "river, approx. centre".
"""
import json, re, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from match_places import ADM1_COUNTIES, ISO3, LEVELS, km, load, norm, place   # noqa: E402

COUNTRY = {norm(k): k for k in ISO3}
COUNTRY.update({'vietnam': 'Viet Nam', 'laos': 'Lao PDR', 'usa': 'United States', 'uk': 'United Kingdom', 'the gambia': 'Gambia',
                'serbia': 'Republic of Serbia', "cote d'ivoire": 'Ivory Coast', 'cote divoire': 'Ivory Coast', 'korea': 'South Korea',
                'drc': 'DR Congo', 'democratic republic of the congo': 'DR Congo', 'timor-leste': 'East Timor', 'timor leste': 'East Timor'})
NOT_WHOLE_RIVER = re.compile(r'\b(estuary|estuaries|delta|plume|coast|beach|tributary|tributaries|townships|bay|creek|stream|torrent)\b')
SKIP_RIVERS = {'LIT-0313',   # possibly fabricated paper, left off the map
               'LIT-0002',   # La Puerta River of the Tafí Valley, not the Neuquén river of that name
               'LIT-0526', 'LIT-0688'}   # an upper Ganga stretch and the Kaveri delta: the river's centre is far from the site
NOT_THIS_RIVER = {'LIT-0237': 'Illinois'}   # the Ozark Illinois River, not the one in Illinois
SKIP_STATES = {'LIT-0022', 'LIT-0485'}   # Koh Kong left off by hand; an iron-ore report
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


def inside_poly(lon, lat, rings):
    hit = False
    for ring in rings:
        for (x0, y0), (x1, y1) in zip(ring, ring[1:] + ring[:1]):
            if (y0 > lat) != (y1 > lat) and lon < x0 + (lat - y0) * (x1 - x0) / (y1 - y0): hit = not hit
    return hit


def load_rivers(ne):
    """Natural Earth river lines by bare name, and country outlines by our country name."""
    lines = {}
    for name in ('ne_10m_rivers_lake_centerlines', 'ne_10m_rivers_europe', 'ne_10m_rivers_north_america'):
        f = ne / f'{name}.geojson'
        if not f.exists(): continue
        for ft in json.loads(f.read_text())['features']:
            p, g = ft['properties'], ft['geometry']
            if not g or p.get('featurecla', '').startswith('Lake'): continue
            parts = g['coordinates'] if g['type'] == 'MultiLineString' else [g['coordinates']]
            for nm in {p.get('name'), p.get('name_en'), p.get('name_alt')} - {None, ''}:
                lines.setdefault(river_key(nm), []).extend(parts)
    iso_name = {v: k for k, v in ISO3.items()}
    shapes = {}
    for ft in json.loads((ne / 'ne_10m_admin_0_countries.geojson').read_text())['features']:
        p, g = ft['properties'], ft['geometry']
        c = iso_name.get(p.get('ADM0_A3')) or iso_name.get(p.get('ISO_A3'))
        if not c: continue
        polys = g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]
        for poly in polys:
            xs, ys = [x for x, _ in poly[0]], [y for _, y in poly[0]]
            shapes.setdefault(c, []).append(((min(xs), min(ys), max(xs), max(ys)), [r for r in poly]))
    return lines, shapes


def river_key(name):
    n = norm(name)
    n = re.sub(r'\b(river|rivers|rio|rio de|sungai|sg|the|of)\b', ' ', n)
    return re.sub(r'\s+', ' ', n).strip()


def pick(parts, scope, mode, coast=None):
    """Keep the pieces of a river inside the scope; return a vertex near the middle of the river there, or for
    mode 'mouth' the end of the river nearest the coast. None where two rivers of the name lie apart."""
    def within(x, y):
        return any(b[0] <= x <= b[2] and b[1] <= y <= b[3] and inside_poly(x, y, rings) for b, rings in scope)
    inside = [[(x, y) for x, y, *_ in part if within(x, y)] for part in parts]
    inside = [q for q in inside if q]
    # Pieces of line that touch (ends within 60 km) form one river. Two rivers of the same name in the scope
    # ("Kings River" in Arkansas and in California): no point, unless one holds nearly all of the line.
    group = list(range(len(inside)))
    def root(a):
        while group[a] != a: a = group[a]
        return a
    for a in range(len(inside)):
        for b in range(a + 1, len(inside)):
            if min(km((p[1], p[0]), (q[1], q[0])) for p in (inside[a][0], inside[a][-1]) for q in (inside[b][0], inside[b][-1])) <= 60:
                group[root(a)] = root(b)
    sizes = {}
    for a, q in enumerate(inside): sizes[root(a)] = sizes.get(root(a), 0) + len(q)
    if not sizes: return None
    best = max(sizes, key=sizes.get)
    if sum(sizes.values()) - sizes[best] > .15 * sum(sizes.values()): return None
    inside = [q for a, q in enumerate(inside) if root(a) == best]
    pts = [pt for q in inside for pt in q]
    if len(pts) < 2: return None
    if mode == 'mouth' and coast is not None:
        from shapely.geometry import Point
        ends = [q[0] for q in inside] + [q[-1] for q in inside]
        x, y = min(ends, key=lambda e: coast.distance(Point(e)))
        if coast.distance(Point(x, y)) > .3: return None   # no end of the river near the coast (about 30 km)
        return round(y, 4), round(x, 4)
    cx, cy = sum(x for x, _ in pts) / len(pts), sum(y for _, y in pts) / len(pts)
    x, y = min(pts, key=lambda q: (q[0] - cx) ** 2 + (q[1] - cy) ** 2)
    return round(y, 4), round(x, 4)


def river_label(name):
    return name if re.search(r'\b(river|rio|sungai|creek|oya|torrent)\b', name, re.I) else name + ' River'


def river_variants(name):
    """"Hanjiang" is also "Han River"; "Songhuajiang" is "Songhua River"."""
    k = river_key(name)
    out = [k]
    m = re.match(r'^([a-z]{2,})(jiang|he|shui)$', k)
    if m: out.append(m.group(1))
    return out


def load_states(ne):
    """Natural Earth states and provinces: [(country, names, (bbox, rings) list, representative point, name)].
    Names are the unit's own name and English name only (alternate names hold parent regions and
    neighbours: "Piedmont" for each Piedmont province, "Washington" for the District of Columbia).
    Italian provinces are grouped into their regions, which is the level papers name."""
    from shapely.geometry import shape
    from shapely.ops import unary_union
    iso_name = {v: k for k, v in ISO3.items()}
    feats = [(iso_name.get(ft['properties'].get('adm0_a3')), ft['properties'], ft['geometry'])
             for ft in json.loads((ne / 'ne_10m_admin_1_states_provinces.geojson').read_text())['features']]
    own = {(c, norm(p['name'])) for c, p, g in feats if c and p.get('name')}
    countries = set(COUNTRY)
    groups = {}
    for c, p, g in feats:
        if not c or not g: continue
        if p.get('adm0_a3') == 'ITA' and p.get('region'):
            key, label = (c, p['region']), p['region']
            names = {norm(p['region']), REGION_EN.get(norm(p['region']), '')}
        else:
            key, label = (c, p.get('name'), id(p)), p.get('name')
            en = norm(p.get('name_en') or '')
            names = {norm(p.get('name') or '')} | ({en} if (c, en) not in own and en not in countries else set())
        loose = names | {norm(n) for n in [p.get('name_en'), *(p.get('name_alt') or '').split('|')] if n}
        ok = lambda n: len(n) >= 4 and n not in countries and not DIRECTION_ONLY.match(n)
        e = groups.setdefault(key, [c, set(), [], label, set()])
        e[1] |= {n for n in names if ok(n)}; e[2].append(shape(g)); e[4] |= {n for n in loose if ok(n)}
    out = []
    for c, names, geoms, label, loose in groups.values():
        if not loose: continue
        g = unary_union(geoms) if len(geoms) > 1 else geoms[0]
        parts = []
        for poly in getattr(g, 'geoms', [g]):
            ring = [list(xy) for xy in poly.exterior.coords]
            xs, ys = [x for x, _ in ring], [y for _, y in ring]
            parts.append(((min(xs), min(ys), max(xs), max(ys)), [ring]))
        rp = g.representative_point()
        out.append((c, names, parts, (round(rp.y, 4), round(rp.x, 4)), REGION_LABEL.get(label, label), loose))
    return out


REGION_EN = {'toscana': 'tuscany', 'piemonte': 'piedmont', 'lombardia': 'lombardy', 'sicilia': 'sicily',
             'sardegna': 'sardinia', 'puglia': 'apulia', 'valle d aosta': 'aosta valley', 'trentino alto adige': 'trentino'}
REGION_LABEL = {'Toscana': 'Tuscany', 'Piemonte': 'Piedmont', 'Lombardia': 'Lombardy', 'Sicilia': 'Sicily',
                'Sardegna': 'Sardinia', 'Puglia': 'Apulia'}


DIRECTION_ONLY = re.compile(r'^(north|south|east|west|central|northern|southern|eastern|western|centre|center|capital|coast|coastal|islands?)( ?(north|south|east|west|central|region|province))?$')


def states_named(location, countries, states, rivers=None):
    """States the location names. With rivers given (for a state-centre point): own names only, and not where
    the name is the river's ("Mississippi River", "Paraiba do Sul"). Without (to narrow a river search):
    alternate names too ("Thessaly", "Piedmont")."""
    loc = ' ' + norm(location) + ' '
    for v in rivers or ():
        loc = loc.replace(' ' + norm(v) + ' ', ' | ')
    i = 1 if rivers is not None else 5
    return [s for s in states if s[0] in countries and any(f' {n} ' in loc for n in s[i])]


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
    ABOUT = ('Approximate points for the study sites of the research papers, matched by name from the places each paper names (lenses/study-site-hints.json) to geoBoundaries admin units (CC BY 4.0), Natural Earth populated places, lakes and deltas (public domain) by scripts/geo/match_study_sites.py. A point marks the named place or unit, not the exact site. Level "river, approx. centre": the paper names only the river, so the point sits near the middle of its line (Natural Earth, or Overture Maps / OpenStreetMap, ODbL) in the paper\'s state or country. "river mouth, approx.": the end of that line nearest the coast, for an estuary, delta or coast. "state or province, approx. centre": the paper names nothing smaller.')
    n = sum(len(v) for v in out.values())
    print(f'{len(out)} of {len(recs)} papers placed, {n} points; {missed} of {sum(len(s) for s in hints.values())} named sites not found')
    # Papers that name no place but whole rivers: a point near the middle of each river inside the paper's state (when
    # the location names one) or country, or at the river's mouth for an estuary, delta or coast. Rivers missing from
    # Natural Earth are looked up in Overture Maps (OpenStreetMap) when --overture is given.
    rivers, shapes = load_rivers(ne)
    states = load_states(ne)
    from shapely.geometry import shape
    from shapely.ops import unary_union
    coast = unary_union([shape(f['geometry']) for f in json.loads((ne / 'ne_10m_coastline.geojson').read_text())['features']])
    over = None
    if '--overture' in sys.argv:
        from overture_rivers import Overture
        over = Overture(sys.argv[sys.argv.index('--overture') + 1], river_key)
    by_river = by_state = 0
    for lid, r in sorted(recs.items()):
        gid = f'literature:{lid}'
        if gid in out or not r['countries'] or lid in SKIP_RIVERS: continue
        location = r.get('location') or ''
        loc = norm(location)
        named_states = [] if lid in SKIP_STATES else states_named(location, r['countries'], states, r['rivers'])
        scope_states = states_named(location, r['countries'], states)
        got = []
        if r['rivers'] and not re.search(r'\b(townships?|national|nationwide|across)\b', loc):
            mode = 'mouth' if re.search(r'\b(estuary|estuaries|mouths?|plume|delta|coast)\b', loc) else 'centre'
            head = norm(re.split(r'[,;(]', location)[0] + ' ' + ' '.join(re.findall(r'\(([^)]*)\)', location)))
            named = [v for v in r['rivers'] if river_key(v) and river_key(v) in head and not re.search(r'\b(lake|bay|estuary)\b', v, re.I)]
            if not named and not scope_states and 'tributar' not in loc: named = [v for v in r['rivers'] if not re.search(r'\b(lake|bay|estuary)\b', v, re.I)]
            whole = [b for c in r['countries'] for b in shapes.get(c, [])]
            scope = [part for st in scope_states for part in st[2]] or whole
            named = [v for v in named if NOT_THIS_RIVER.get(lid) != v]
            for v in named:
                pt, src = None, ''
                for area in ([scope, whole] if scope is not whole else [whole]):   # the named state, then the country
                    for k in river_variants(v):
                        if rivers.get(k): pt = pick(rivers[k], area, mode, coast)
                        if pt: src = 'Natural Earth'; break
                    if pt: break
                if not pt and over and scope:
                    xs = [b[0][0] for b in scope] + [b[0][2] for b in scope]; ys = [b[0][1] for b in scope] + [b[0][3] for b in scope]
                    box = (min(xs), min(ys), max(xs), max(ys))
                    if (box[2] - box[0]) * (box[3] - box[1]) <= 1200:   # a state or a country up to about India's size
                        for k in river_variants(v):
                            parts = over.lines(k if k != river_key(v) else v, box)
                            pt = pick(parts, scope, mode, coast) if parts else None
                            if pt: src = 'Overture Maps'; break
                lines.append(f"{lid}\triver {v} ({mode})\t=> {src or '-'}")
                if pt and all(abs(pt[0] - g[0]) + abs(pt[1] - g[1]) > 1e-3 for g in got):
                    got.append([pt[0], pt[1], 'river mouth, approx.' if mode == 'mouth' else 'river, approx. centre', river_label(v)])
            if got: by_river += 1
        if not got and named_states and not re.search(r'\b(national|nationwide|across|townships?)\b', loc) or (not got and named_states and 'townships' in loc):
            # The paper names a state or province and nothing smaller: its centre (owner, 15 December 2026).
            got = [[st[3][0], st[3][1], 'state or province, approx. centre', st[4]] for st in named_states]
            lines.append(f"{lid}\tstates {', '.join(st[4] for st in named_states)}\t=> state centre")
            by_state += 1
        if got: out[gid] = got
    (repo / 'lenses/study-sites.json').write_text(json.dumps({'about': ABOUT, 'records': dict(sorted(out.items()))}, ensure_ascii=False, separators=(',', ':')) + '\n')
    print(f'{by_river} more papers placed on a named river, {by_state} at a state centre; {len(out)} of {len(recs)} papers placed, {sum(len(v) for v in out.values())} points')
    if report: report.write_text('\n'.join(lines) + '\n')


if __name__ == '__main__':
    main()
