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
  40 km of each other. When the text names a province or district, every candidate must lie inside it.
- Province-level (ADM1) matches are kept only where provinces are small (Mekong countries and a few others).
- A name that is also a district means the district. A record naming places more than 60 km apart gets no point.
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

ADMIN_WORDS = r"""village|villages|union|unions|upazila|upazilas|district|districts|division|divisions|province|provinces|
 commune|communes|ward|wards|county|counties|sub-county|subcounty|sub county|sub-counties|constituency|tehsil|tehsils|taluka|taluk|
 mandal|block|blocks|municipality|municipalities|region|regions|state|sector|sectors|cell|cells|zone|locality|prefecture|regency|
 kabupaten|kecamatan|desa|barangay|moo|mouza|thana|police station|gram|panchayat|parish|department|departement|governorate|wilaya|
 oblast|rayon|raion|subdistrict|sub-district|quarter|neighbourhood|neighborhood|settlement|hamlet|lga|local government area|
 area|areas|tinh|huyen|xa|thanh pho|phuong|amphoe|tambon|khet|srok|khum|lga|arrondissement|comuna|municipio|freguesia|concelho"""
ADMIN_RE = re.compile(r'\b(' + '|'.join(w.strip() for w in ADMIN_WORDS.split('|') if w.strip()) + r')\b')
# Words that turn a gazetteer name into a different unit than the bare name: "Kitui Rural", "Netrokona Sadar", "Batangas City".
SUFFIX_RE = re.compile(r'\b(sadar|rural|urban|city|town|municipal|municipality|m corp|corp|metropolitan|cb|np|nn|np|m|ct|og|tp)\b')
SKIP_RE = re.compile(r'\b(national|nationwide|countrywide|various|several|unspecified|not named|not stated|offshore|coasts?|coastline|beach(es)?|bridges?|rivers?|delta|deltas|lakes?|seas?|islands?|islets?|basins?|channels?|estuar(y|ies)|bay|bays|gulf|mines?|quarr(y|ies)|plants?|pits?|ghats?|roads?|highways?|expressways?|ports?|dams?|reservoirs?|forests?|parks?|reserves?|wetlands?|marsh(es)?|waters|watershed|sanctuary|creek|canal|stream|tributar(y|ies)|floodplain|legislature|assembly|ministry|office|court|headquarters)\b')
# Unit names in these geoBoundaries layers do not match their shapes (checked against Natural Earth towns), so they are not used.
BAD_LAYERS = {('BFA', 'ADM3'), ('COG', 'ADM2'), ('NAM', 'ADM2'), ('MDG', 'ADM4')}
# Countries whose first-level units are small enough to stand for a place (provinces of the Mekong countries).
ADM1_OK = {'VNM', 'KHM', 'LAO', 'THA', 'RWA', 'BDI', 'SLV', 'LKA'}
FAR_KM, HOMONYM_KM = 60, 40
# Points found wrong when samples of a run were read by hand (run 3, 8 December 2026). Add to this list, never edit points.
REVIEWED_WRONG = {'india:IND-582', 'mekong:MSW-934', 'bangladesh:BSW-a46fd83725401c48', 'india:IND-649', 'jamaica:JAM-009',
                  'bangladesh:BSW-bdb198762c8e0ec6', 'mekong:MSW-190', 'liberia:LBR-014'}
DIRECTION_ONLY = re.compile(r'^(north|south|east|west|northern|southern|eastern|western|central|upper|lower|n|s|e|w)( ?(east|west))?$')

def norm(s):
    s = unicodedata.normalize('NFKD', s.replace('đ', 'd').replace('Đ', 'D'))
    s = ''.join(c for c in s if not unicodedata.combining(c)).lower()
    s = re.sub(r"[^a-z0-9' -]", ' ', s).replace("'", '')
    return re.sub(r'\s+', ' ', s).strip()

def clean(part):
    n = norm(part)
    n = re.sub(r'^((near|in front of|around|outside|opposite|behind|beside|along|at|in|of|the|upper|lower|greater|north|south|east|west|northern|southern|eastern|western|central|municipality of|district of|province of|city of|town of|county of)\s+)+', '', n)
    n = ADMIN_RE.sub(' ', n)
    n = re.sub(r'\b\d+\b', ' ', n)
    return re.sub(r'\s+', ' ', n).strip(' -')

def skel(n):
    """Spelling-tolerant key: Goainghat = Gowainghat, Borhanuddin = Burhanuddin, Banaripara = Banari Para."""
    n = n.replace(' ', '').replace('-', '')
    for a, b in (('ow', 'o'), ('w', ''), ('u', 'o'), ('y', 'i'), ('ee', 'i'), ('oo', 'o'), ('ph', 'f'), ('v', 'b'), ('kh', 'k'), ('gh', 'g'), ('th', 't'), ('dh', 'd'), ('bh', 'b'), ('sh', 's'), ('ch', 'c'), ('z', 'j')):
        n = n.replace(a, b)
    return re.sub(r'(.)\1+', r'\1', n)

def km(a, b):
    dlat, dlon = math.radians(b[0] - a[0]), math.radians(b[1] - a[1])
    h = math.sin(dlat / 2) ** 2 + math.cos(math.radians(a[0])) * math.cos(math.radians(b[0])) * math.sin(dlon / 2) ** 2
    return 12742 * math.asin(math.sqrt(h))

LEVELS = {'ADM5': 'village', 'ADM4': 'local unit', 'ADM3': 'sub-district', 'town': 'town', 'ADM2': 'district', 'ADM1': 'province'}
RANK = {'ADM5': 5, 'ADM4': 4, 'ADM3': 3, 'town': 3, 'ADM2': 2, 'ADM1': 1}

class Country:
    def __init__(self):
        self.exact, self.loose, self.sk, self.units = defaultdict(list), defaultdict(list), defaultdict(list), defaultdict(list)
    def add(self, e, name):
        n = norm(re.sub(r'\([^)]*\)', ' ', name))
        if not n: return
        self.exact[n].append(e)
        bare = re.sub(r'\s+', ' ', SUFFIX_RE.sub(' ', n)).strip()
        if bare and bare != n: self.loose[bare].append(e)
        self.sk[skel(n)].append(e)
        if e[0] in ('ADM1', 'ADM2'): self.units[n].append(e); self.units[skel(n)].append(e)

def load(geo):
    idx = defaultdict(Country)
    with gzip.open(geo / 'admin_points.tsv.gz', 'rt', encoding='utf-8') as f:
        head = f.readline().rstrip('\n').split('\t'); col = {k: i for i, k in enumerate(head)}
        for line in f:
            v = line.rstrip('\n').split('\t')
            if len(v) < len(head) or (v[col['iso3']], v[col['level']]) in BAD_LAYERS: continue
            try: lat, lon = float(v[col['lat']]), float(v[col['lon']])
            except ValueError: continue
            e = (v[col['level']], lat, lon, norm(v[col['adm1_name']]), norm(v[col['adm2_name']]), v[col['shapeName']])
            idx[v[col['iso3']]].add(e, v[col['shapeName']])
    towns = geo / 'populated_places.tsv.gz'
    if towns.exists():
        with gzip.open(towns, 'rt', encoding='utf-8') as f:
            head = f.readline().rstrip('\n').split('\t'); col = {k: i for i, k in enumerate(head)}
            for line in f:
                v = line.rstrip('\n').split('\t')
                try: lat, lon = float(v[col['latitude']]), float(v[col['longitude']])
                except (ValueError, IndexError): continue
                names = {v[col[k]] for k in ('name', 'nameascii') if k in col} | set(v[col['namealt']].split('|') if 'namealt' in col else [])
                for nm in names:
                    if nm.strip(): idx[v[col['adm0_a3']]].add(('town', lat, lon, norm(v[col['adm1name']]) if 'adm1name' in col else '', '', nm), nm)
    return idx

def similar(a, b):
    return a == b or skel(a) == skel(b) or (len(a) >= 6 and len(b) >= 6 and (a.startswith(b) or b.startswith(a)))

def split_parts(location):
    text = location.replace('(', ',').replace(')', ',')
    out = []
    for raw in re.split(r'[,;/]|\band\b|&|\bincluding\b|\balso\b', text):
        r = norm(raw)
        if r and not DIRECTION_ONLY.match(r): out.append((r, clean(raw)))
    return out

DISTRICT_WORD = re.compile(r'\b(district|districts|county|counties|province|provinces|division|divisions|zila|zilla|state|states|region|regions|regency|prefecture|governorate|wilaya|department|departement|oblast|tinh)\b')
SUBDISTRICT_WORD = re.compile(r'\b(upazila|upazilas|tehsil|tehsils|taluka|taluk|block|blocks|mandal|sub-county|subcounty|commune|communes|huyen|amphoe|srok|municipality|municipio|thana)\b')

PROVINCE_WORD = re.compile(r'\b(province|provinces|tinh|state|states|region|regions|division|divisions|governorate|wilaya|oblast)\b')
ADM1_COUNTIES = {'KEN', 'LBR'}   # counties are first-level units there
REGION_RE = re.compile(r'\b(delta|multiple|several|various|nationwide|across|countrywide|basin-wide|other provinces|other districts)\b')

def fuzzy(keys, p, cut=.88):
    import difflib
    sp = skel(p)
    return [k for k in keys if k[:1] == p[:1] and abs(len(k) - len(p)) <= 3 and difflib.SequenceMatcher(None, skel(k), sp).ratio() >= cut]

def wanted_level(raw, iso):
    if PROVINCE_WORD.search(raw) or (iso in ADM1_COUNTIES and re.search(r'\bcounty\b', raw)): return 'ADM1'
    if DISTRICT_WORD.search(raw): return 'ADM2'
    return None

def place(location, C, iso):
    parts = split_parts(location)
    # Scopes: parts that name a province or district of this country. Candidates must lie inside one of them.
    scopes = []
    for raw, p in parts:
        if not p: continue
        units = C.units.get(p, []) or C.units.get(skel(p), [])
        if not units and DISTRICT_WORD.search(raw) and len(p) >= 5:   # "Jagatsinghpur district" = Jagatsinghapur
            units = [e for k in fuzzy([k for k in C.units if ' ' in k or len(k) > 4], p) for e in C.units[k]]
        want = wanted_level(raw, iso)
        if want and any(e[0] == want for e in units): units = [e for e in units if e[0] == want]
        if units and len({(round(e[1]), round(e[2])) for e in units}) <= 2: scopes += [(p, e) for e in units]
        elif want and len(p) >= 4: return None   # "Montgomery County", "Raigad district": a named district we cannot pin down
    scope_names = {p for p, _ in scopes}
    def in_scope(c, own):
        others = [(p, e) for p, e in scopes if p != own]
        if not others: return True
        for p, e in others:
            if c is e or similar(c[3], p) or similar(c[4], p) or similar(c[3], norm(e[5])) or similar(c[4], norm(e[5])): return True
            if not c[3] and not c[4] and km(c[1:3], e[1:3]) <= 50: return True
        return False
    found, pending = [], []
    for raw, p in parts:
        if not p: continue
        if SKIP_RE.search(raw) and p not in C.exact:
            # "Alipingal ghat": the name before a feature word counts only inside a named district.
            q = re.sub(r'\s+', ' ', SKIP_RE.sub(' ', p)).strip()
            if not (scopes and q and q in C.exact and any(in_scope(c, q) for c in C.exact[q])): continue
            p = q
        if DISTRICT_WORD.search(raw) and p in scope_names:   # a district named as such stands for the district
            cands = [e for q, e in scopes if q == p]
            if not cands: continue
        else:
            cands = C.exact.get(p) or C.loose.get(p) or C.sk.get(skel(p)) or []
            if not cands and scopes and len(p) >= 5:   # a spelling variant inside a named district
                cands = [c for k in fuzzy(C.exact.keys(), p) for c in C.exact[k] if in_scope(c, p)]
        cands = [c for c in cands if c[0] != 'ADM1' or iso in ADM1_OK]
        if p in scope_names:   # a name that is also a district means the district, not a town of that name
            units = [c for c in cands if c[0] in ('ADM1', 'ADM2')]
            if units: cands = units
        if SUBDISTRICT_WORD.search(raw):
            sub = [c for c in cands if c[0] in ('ADM3', 'ADM4')]
            if sub: cands = sub
        scoped = [c for c in cands if in_scope(c, p)]
        if scope_names - {p} and not scoped: continue
        pool = scoped or cands
        if not pool: continue
        if any(km(pool[0][1:3], c[1:3]) > HOMONYM_KM for c in pool): pending.append((p, pool)); continue
        if not scopes and all(c[0] in ('ADM4', 'ADM5') for c in pool): continue   # a village name with no district named: too risky
        found.append((p, max(pool, key=lambda c: RANK[c[0]])))
    # Same name in several places: keep the one that lies near another place the text names.
    for p, pool in pending:
        near = [c for c in pool if any(km(c[1:3], f[1:3]) <= 30 for _, f in found if RANK[f[0]] >= 3)]
        if len(near) == 1: found.append((p, near[0]))
    found = [(p, c) for p, c in found if c[0] != 'ADM1' or iso in ADM1_OK]
    if not found: return None
    top = max(found, key=lambda m: RANK[m[1][0]])
    if REGION_RE.search(norm(location)) and not scopes: return None   # "Mekong Delta and Ha Noi", "multiple provinces"
    for p, c in found:   # another named place far away: a record about several places gets no point
        if c is top[1] or similar(top[1][3], p) or similar(top[1][4], p): continue
        if km(top[1][1:3], c[1:3]) > FAR_KM: return None
    return top[1]

def main():
    repo, geo = Path(sys.argv[1]), Path(sys.argv[2])
    report = Path(sys.argv[sys.argv.index('--report') + 1]) if '--report' in sys.argv else None
    archive = json.loads((repo / 'public/data/archive.json').read_text())
    idx = load(geo)
    out, stats, lines = {}, defaultdict(lambda: [0, 0]), []
    for r in archive['records']:
        if r['layer'] != 'Watch records' or not (r.get('location') or '').strip() or not r['countries'] or r['gid'] in REVIEWED_WRONG: continue
        iso = ISO3.get(r['countries'][0])
        if not iso: continue
        stats[iso][0] += 1
        hit = place(r['location'], idx[iso], iso) if iso in idx else None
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
