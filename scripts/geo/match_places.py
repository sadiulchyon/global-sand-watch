#!/usr/bin/env python3
"""Place each watch record at the most specific named place in its `location` text.

Inputs (not in the repository; see scripts/geo/README.md):
  GEO/admin_points.tsv.gz      geoBoundaries admin units (CC BY 4.0): iso3, level, shapeName, shapeID, adm1_name,
                               adm2_name, lat, lon (a representative point inside each unit)
  GEO/populated_places.tsv.gz  Natural Earth populated places (public domain)
Output: lenses/places.json  {gid: [lat, lon, level, matched name]}  and a report for review.

Usage: python3 -I scripts/geo/match_places.py REPO GEO [--report FILE]

Rules, chosen to prefer no point over a wrong one:
- Only names in the record's own country are considered.
- The location text is split at commas and semicolons; each part is cleaned of admin words (village, district...).
- Parts are tried from the most specific (first) to the broadest. A name that occurs more than once in the country
  is used only if another part of the text names its province or district, or if all its occurrences lie within
  40 km of each other.
- Province-level (ADM1) matches are not kept: the country shape already shows that much.
"""
import gzip, json, math, re, sys, unicodedata
from collections import defaultdict
from pathlib import Path

ISO3 = {
 'Afghanistan':'AFG','Albania':'ALB','Algeria':'DZA','Angola':'AGO','Argentina':'ARG','Armenia':'ARM','Australia':'AUS',
 'Azerbaijan':'AZE','Bahrain':'BHR','Bangladesh':'BGD','Barbados':'BRB','Belgium':'BEL','Belize':'BLZ','Benin':'BEN',
 'Bhutan':'BTN','Bolivia':'BOL','Bosnia and Herzegovina':'BIH','Botswana':'BWA','Brazil':'BRA','Bulgaria':'BGR',
 'Burkina Faso':'BFA','Burundi':'BDI','Cambodia':'KHM','Cameroon':'CMR','Canada':'CAN','Cape Verde':'CPV',
 'Central African Republic':'CAF','Chad':'TCD','Chile':'CHL','China':'CHN','Colombia':'COL','Congo':'COG',
 'Costa Rica':'CRI','Croatia':'HRV','Cuba':'CUB','DR Congo':'COD','Djibouti':'DJI','Dominica':'DMA',
 'Dominican Republic':'DOM','East Timor':'TLS','Ecuador':'ECU','El Salvador':'SLV','Ethiopia':'ETH','Fiji':'FJI',
 'France':'FRA','Gabon':'GAB','Gambia':'GMB','Georgia':'GEO','Germany':'DEU','Ghana':'GHA','Greece':'GRC',
 'Grenada':'GRD','Guatemala':'GTM','Guinea':'GIN','Guyana':'GUY','Haiti':'HTI','Honduras':'HND','Hungary':'HUN',
 'India':'IND','Indonesia':'IDN','Iran':'IRN','Iraq':'IRQ','Italy':'ITA','Ivory Coast':'CIV','Jamaica':'JAM',
 'Japan':'JPN','Kazakhstan':'KAZ','Kenya':'KEN','Kiribati':'KIR','Kosovo':'XKX','Kuwait':'KWT','Kyrgyzstan':'KGZ',
 'Lao PDR':'LAO','Lebanon':'LBN','Lesotho':'LSO','Liberia':'LBR','Madagascar':'MDG','Malawi':'MWI','Malaysia':'MYS',
 'Maldives':'MDV','Mali':'MLI','Mauritania':'MRT','Mauritius':'MUS','Mexico':'MEX','Mongolia':'MNG','Montenegro':'MNE',
 'Morocco':'MAR','Mozambique':'MOZ','Myanmar':'MMR','Namibia':'NAM','Nepal':'NPL','Netherlands':'NLD',
 'New Zealand':'NZL','Niger':'NER','Nigeria':'NGA','North Korea':'PRK','North Macedonia':'MKD','Oman':'OMN',
 'Pakistan':'PAK','Panama':'PAN','Paraguay':'PRY','Peru':'PER','Philippines':'PHL','Poland':'POL','Portugal':'PRT',
 'Qatar':'QAT','Republic of Serbia':'SRB','Romania':'ROU','Russia':'RUS','Rwanda':'RWA','Saint Kitts and Nevis':'KNA',
 'Saint Lucia':'LCA','Saint Vincent and the Grenadines':'VCT','Samoa':'WSM','Saudi Arabia':'SAU','Senegal':'SEN',
 'Seychelles':'SYC','Sierra Leone':'SLE','Singapore':'SGP','Somaliland':'SOM','South Africa':'ZAF','South Korea':'KOR',
 'South Sudan':'SSD','Spain':'ESP','Sri Lanka':'LKA','Suriname':'SUR','Taiwan':'TWN','Tajikistan':'TJK',
 'Tanzania':'TZA','Thailand':'THA','Togo':'TGO','Trinidad and Tobago':'TTO','Turkey':'TUR','Tuvalu':'TUV',
 'Uganda':'UGA','Ukraine':'UKR','United Arab Emirates':'ARE','United Kingdom':'GBR','United States':'USA',
 'Uruguay':'URY','Uzbekistan':'UZB','Vanuatu':'VUT','Viet Nam':'VNM','Zambia':'ZMB','Zimbabwe':'ZWE'}
# Natural Earth uses ISO2-like adm0 codes in some builds; we key towns by ISO3 too (column adm0_a3 / iso_a3).

ADMIN_WORDS = r'''village|villages|union|unions|upazila|upazilas|sadar|district|districts|division|province|provinces|
 commune|communes|ward|wards|county|counties|sub-county|subcounty|sub county|constituency|tehsil|taluka|taluk|mandal|
 block|municipality|municipal|city|town|township|area|areas|region|state|sector|cell|zone|locality|prefecture|
 regency|kabupaten|kecamatan|desa|barangay|moo|ban|mouza|thana|police station|ps|gram|panchayat|parish|department|
 departement|governorate|wilaya|oblast|rayon|raion|subdistrict|sub-district|quarter|neighbourhood|neighborhood|
 settlement|hamlet|metropolitan|urban|rural|lga|local government area|ward no|no'''
ADMIN_RE = re.compile(r'\b(' + '|'.join(w.strip() for w in ADMIN_WORDS.split('|') if w.strip()) + r')\b')
SKIP_RE = re.compile(r'\b(national|nationwide|countrywide|various|several|unspecified|not named|not stated|offshore|coast|beach|bridge|river|rivers|delta|lake|sea|island|islands|basin|channel|estuary|bay|gulf|mine|quarry|plant|pit|ghat|road|highway|expressway|port|dam|reservoir|forest|park|reserve|wetland|marsh)\b')

def norm(s):
    s = unicodedata.normalize('NFKD', s.replace('đ', 'd').replace('Đ', 'D'))
    s = ''.join(c for c in s if not unicodedata.combining(c)).lower()
    s = re.sub(r'\([^)]*\)', ' ', s)
    s = re.sub(r"[^a-z0-9' -]", ' ', s).replace("'", '')
    return re.sub(r'\s+', ' ', s).strip()

def clean(part):
    n = norm(part)
    n = re.sub(r'^(near|in front of|around|outside|opposite|behind|beside|along|at|in|of|the|upper|lower|north|south|east|west|northern|southern|eastern|western|central)\s+', '', n)
    n = ADMIN_RE.sub(' ', n)
    n = re.sub(r'\b\d+\b', ' ', n)
    return re.sub(r'\s+', ' ', n).strip(' -')

def km(a, b):
    dlat, dlon = math.radians(b[0] - a[0]), math.radians(b[1] - a[1])
    h = math.sin(dlat / 2) ** 2 + math.cos(math.radians(a[0])) * math.cos(math.radians(b[0])) * math.sin(dlon / 2) ** 2
    return 12742 * math.asin(math.sqrt(h))

LEVELS = {'ADM5': 'village', 'ADM4': 'local unit', 'ADM3': 'sub-district', 'town': 'town', 'ADM2': 'district', 'ADM1': 'province'}
RANK = {'ADM5': 5, 'ADM4': 4, 'ADM3': 3, 'town': 3, 'ADM2': 2, 'ADM1': 1}

def load(geo):
    idx = defaultdict(lambda: defaultdict(list))
    with gzip.open(geo / 'admin_points.tsv.gz', 'rt', encoding='utf-8') as f:
        head = f.readline().rstrip('\n').split('\t'); col = {k: i for i, k in enumerate(head)}
        for line in f:
            v = line.rstrip('\n').split('\t')
            try: lat, lon = float(v[col['lat']]), float(v[col['lon']])
            except ValueError: continue
            e = (v[col['level']], lat, lon, norm(v[col['adm1_name']]), norm(v[col['adm2_name']]), v[col['shapeName']])
            n = clean(v[col['shapeName']]) or norm(v[col['shapeName']])
            if n: idx[v[col['iso3']]][n].append(e)
    towns = geo / 'populated_places.tsv.gz'
    if towns.exists():
        with gzip.open(towns, 'rt', encoding='utf-8') as f:
            head = f.readline().rstrip('\n').split('\t'); col = {k: i for i, k in enumerate(head)}
            iso = next((k for k in ('adm0_a3', 'iso_a3', 'ADM0_A3', 'ISO_A3', 'iso3') if k in col), None)
            name_cols = [k for k in ('name', 'NAME', 'nameascii', 'NAMEASCII', 'namealt', 'NAMEALT', 'name_alt') if k in col]
            lat_k = next(k for k in ('latitude', 'LATITUDE', 'lat') if k in col); lon_k = next(k for k in ('longitude', 'LONGITUDE', 'lon') if k in col)
            adm1_k = next((k for k in ('adm1name', 'ADM1NAME', 'adm1') if k in col), None)
            for line in f:
                v = line.rstrip('\n').split('\t')
                try: lat, lon = float(v[col[lat_k]]), float(v[col[lon_k]])
                except ValueError: continue
                for k in name_cols:
                    for nm in v[col[k]].split('|'):
                        n = norm(nm)
                        if n: idx[v[col[iso]]][n].append(('town', lat, lon, norm(v[col[adm1_k]]) if adm1_k else '', '', nm))
    return idx

def close(a, b):
    return a == b or (len(a) >= 5 and len(b) >= 5 and (a.startswith(b) or b.startswith(a)))

def place(location, names):
    parts = [clean(p) for p in re.split(r'[,;/]| and | & ', location)]
    raw = [norm(p) for p in re.split(r'[,;/]| and | & ', location)]
    parts = [p for p, r in zip(parts, raw) if p and not (SKIP_RE.search(r) and not names.get(p))]
    best = None
    for i, p in enumerate(parts):
        cands = names.get(p) or []
        if not cands: continue
        others = [q for j, q in enumerate(parts) if j != i]
        scoped = [c for c in cands if any(close(c[3], q) or close(c[4], q) for q in others if q)]
        pool = scoped or cands
        if len(pool) > 1 and not scoped:
            top = max(RANK[c[0]] for c in pool)
            pool2 = [c for c in pool if RANK[c[0]] == top]
            if all(km(pool2[0][1:3], c[1:3]) <= 40 for c in pool2): pool = pool2
            else: continue
        pool.sort(key=lambda c: -RANK[c[0]])
        c = pool[0]
        if c[0] == 'ADM1': continue
        if best is None or RANK[c[0]] > RANK[best[0]]: best = c
        if RANK[best[0]] >= 3: break
    return best

def main():
    repo, geo = Path(sys.argv[1]), Path(sys.argv[2])
    report = Path(sys.argv[sys.argv.index('--report') + 1]) if '--report' in sys.argv else None
    archive = json.loads((repo / 'public/data/archive.json').read_text())
    idx = load(geo)
    out, stats, lines = {}, defaultdict(lambda: [0, 0]), []
    for r in archive['records']:
        if r['layer'] != 'Watch records' or not (r.get('location') or '').strip() or not r['countries']: continue
        iso = ISO3.get(r['countries'][0])
        if not iso: continue
        stats[iso][0] += 1
        hit = place(r['location'], idx.get(iso, {}))
        if hit:
            stats[iso][1] += 1
            out[r['gid']] = [round(hit[1], 4), round(hit[2], 4), LEVELS[hit[0]], hit[5]]
            lines.append(f"{iso}\t{LEVELS[hit[0]]}\t{r['location'][:90]}\t=> {hit[5]} ({hit[4] or '-'}, {hit[3] or '-'})")
    (repo / 'lenses').mkdir(exist_ok=True)
    (repo / 'lenses/places.json').write_text(json.dumps({'about': 'Approximate point for each watch record, matched by name from its location text to geoBoundaries admin units (CC BY 4.0) and Natural Earth populated places (public domain) by scripts/geo/match_places.py. A point marks the named unit, not the exact site.', 'records': dict(sorted(out.items()))}, ensure_ascii=False, separators=(',', ':')) + '\n')
    lv = defaultdict(int)
    for v in out.values(): lv[v[2]] += 1
    summary = [f"placed {len(out)} of {sum(s[0] for s in stats.values())} records with location text", 'by level: ' + ', '.join(f'{k} {v}' for k, v in sorted(lv.items(), key=lambda x: -x[1]))]
    summary += [f"{k}\t{s[1]}/{s[0]}" for k, s in sorted(stats.items(), key=lambda x: -x[1][0])]
    print('\n'.join(summary[:40]))
    if report: report.write_text('\n'.join(summary) + '\n\n' + '\n'.join(lines) + '\n')

if __name__ == '__main__':
    main()
