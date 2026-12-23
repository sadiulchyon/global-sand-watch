#!/usr/bin/env python3
"""Points for watch records that the place lists miss, from Overture Maps localities (23 December 2026).

Overture divisions (locality and localadmin; OpenStreetMap and other open sources, ODbL) hold many villages that
geoBoundaries and Natural Earth lack. A record gets a point only when one place it names matches a locality in the
record's country and that locality lies in a district or state the record also names (or, with no such context, is the
only locality of that name and its district or state appears in the record's text). Records naming several places,
districts or provinces in the plural, a stretch "between" or "from" places, or an EEZ get none.

    python3 -I scripts/geo/overture_places.py REPO GAZETTEER_CLEAN_DIR LOCALITIES.parquet
LOCALITIES.parquet: release 2026-12-16.0, theme=divisions/type=division, subtype in (locality, localadmin),
columns class, country, names, bbox, hierarchies, subtype (read with pyarrow from s3://overturemaps-us-west-2).
Writes lenses/place-overture.json and its report to stdout. Records already placed are skipped, so run it after
match_places.py and sync.mjs.
"""
import sys, json, gzip, csv, collections, math, re
from pathlib import Path
REPO, CLEAN, PARQUET = Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3]
sys.path.insert(0, str(REPO / 'scripts/geo'))
import match_places as M
import pyarrow.parquet as pq
EXCLUDE = {   # gid: reason, read by hand
    'india:IND-2384': 'North Goa clusters and two South Goa villages: several places',
    'cuba:CUB-010': 'beaches nationwide; Varadero is one example',
    'moldova:MDA-005': 'three separate stretches',
}
a = json.load(open(REPO / 'public/data/archive.json'))['records']
want = set()
for r in a:
    if r['layer'] == 'Watch records' and not r.get('place') and r.get('location'):
        for raw, p in M.split_parts(r['location']):
            q = ' '.join(M.ADMIN_RE.sub(' ', M.norm(raw)).split())
            if len(q) >= 3: want.add(q)
pf = pq.ParquetFile(PARQUET); ovidx = collections.defaultdict(list)
for b in pf.iter_batches(batch_size=200000, columns=['class','country','names','bbox','hierarchies','subtype']):
    for row in b.to_pylist():
        nm = {row['names']['primary']} | {c[1] for c in (row['names'].get('common') or []) if c[0] == 'en' or c[0].endswith('Latn')}
        ks = {M.norm(n) for n in nm} & want
        h = (row['hierarchies'] or [[]])[0]
        if not ks: continue
        bb = row['bbox']; hn = tuple(M.norm(x['name']) for x in h[1:-1])
        for k in ks: ovidx[(row['country'], k)].append((round((bb['ymin']+bb['ymax'])/2,5), round((bb['xmin']+bb['xmax'])/2,5), row['class'] or row['subtype'], hn, row['names']['primary']))
ov = dict(ovidx); del ovidx
i2 = {}
for r in csv.DictReader(gzip.open(CLEAN / 'populated_places.tsv.gz','rt'), delimiter='\t'):
    if r['iso_a2'] not in ('', '-99'): i2.setdefault(r['adm0_a3'], r['iso_a2'])
i2.update({'TWN':'TW','CHN':'CN','FRA':'FR','NOR':'NO'})
idx = dict(M.load(CLEAN))
def km(a,b):
    return 6371*2*math.asin(math.sqrt(math.sin(math.radians(b[0]-a[0])/2)**2+math.cos(math.radians(a[0]))*math.cos(math.radians(b[0]))*math.sin(math.radians(b[1]-a[1])/2)**2))
BIG = re.compile(r'\b(district|districts|county|counties|province|provinces|state|states|region|regions|division|divisions|prefecture|governorate|oblast|regency|department)\b')
out, rep = {}, []
a = json.load(open(REPO / 'public/data/archive.json'))['records']
for r in a:
    if r['gid'] in EXCLUDE or r['layer'] != 'Watch records' or r.get('place') or not r.get('location') or not r.get('countries'): continue
    iso = M.ISO3.get(r['countries'][0]); c2 = i2.get(iso)
    if not c2 or iso not in idx: continue
    loc = r['location']
    if re.search(r'\b(eezs?|exclusive economic zones?)\b', M.norm(loc)): continue
    if any(M.SKIP_RE.search(M.norm(raw)) and re.search(r'\band\b', M.norm(raw)) for raw in re.split(r'[,;()]', loc)): continue
    if M.REGION_RE.search(M.norm(loc)) or re.search(r'\b(districts|counties|provinces|regencies|communes|municipalities|national|nationwide)\b', M.norm(loc)): continue
    text = M.norm(' '.join([r.get('title') or '', r.get('titleEn') or '', r.get('summary') or '', loc] + (r.get('counties') or [])))
    country = {M.norm(x) for x in r['countries']}
    parts = M.split_parts(loc)
    ctx = set()
    for raw, p in parts:
        q = ' '.join(M.ADMIN_RE.sub(' ', M.norm(raw)).split()); ctx.add(q); ctx.add(M.norm(raw))
    ctx |= {M.norm(x) for x in (r.get('counties') or [])}
    hits = []
    for raw, p in parts:
        nr = M.norm(raw)
        if M.SKIP_RE.search(nr) or BIG.search(nr): continue
        q = ' '.join(M.ADMIN_RE.sub(' ', nr).split())
        if len(q) < 4 or q in country: continue
        if re.search(r'\b(between|from|to)\b', nr): continue
        pos = M.norm(loc).find(q)
        if pos > 0 and re.search(r'\b(between|from)\b[^,;]*$', M.norm(loc)[:pos]): continue
        C = idx[iso]
        if any(e[0] in ('ADM1','ADM2') for e in C.units.get(q, [])): continue   # an admin area, not a village
        cands = ov.get((c2, q))
        if not cands: continue
        other = ctx - {q, nr}
        filt = [c for c in cands if set(c[3]) & other]
        if filt: cands, how = filt, 'context'
        else:
            if any(o in C.units for o in other if o): continue   # a named district or state that none of the candidates lies in
            how = 'unique'
        if max(km(cands[0][:2], c[:2]) for c in cands) > 15: continue
        if how == 'unique' and cands[0][2] not in ('city','town','village','hamlet','locality','localadmin'): continue
        if how == 'unique' and cands[0][2] != 'city' and not any(len(h) > 3 and h != q and re.search(r'\b' + re.escape(h) + r'\b', text) for c in cands for h in c[3]): continue
        hits.append((cands[0], how, p, q))
    pts = []
    for h in hits:
        if all(km(h[0][:2], x[0][:2]) > 5 for x in pts): pts.append(h)
    if len(pts) != 1: continue
    (lat, lon, cls, hn, oname), how, name, q = pts[0]
    # Every other place-like part must be the hit's own district or state, or a place near it; otherwise the record names several places.
    C, near, bad = idx[iso], set(hn), False
    for raw, p in parts:
        nr = M.norm(raw); oq = ' '.join(M.ADMIN_RE.sub(' ', nr).split())
        if cls == 'city' and (BIG.search(nr) or M.ADMIN_RE.search(nr)) and oq != q and oq not in near: bad = True; break
        if oq == q or not oq or M.SKIP_RE.search(nr) or oq in near or any(oq in h or h in oq for h in near if len(h) > 3): continue
        if re.search(r'\b(km|near|about|between|opposite|north|south|east|west|of)\b', nr) and len(oq.split()) > 2: continue
        oc = ov.get((c2, oq)) or []
        if any(km((lat, lon), c[:2]) <= 25 for c in oc): continue
        if any(e[0] in ('ADM1', 'ADM2') and km((lat, lon), (e[1], e[2])) <= 60 for e in C.units.get(oq, []) + C.exact.get(oq, [])): continue
        bad = True; break
    if bad: continue
    nm = oname if re.fullmatch(r"[A-Za-zÀ-ɏḀ-ỿ'’ .()-]+", oname) and M.norm(oname) == q else ' '.join(w[:1].upper() + w[1:] for w in name.split())
    out[r['gid']] = [lat, lon, 'village or town' if cls in ('village','hamlet') else 'town', nm]
    rep.append(f"{iso}\t{how}\t{cls}\t{loc[:110]}\t=> {out[r['gid']][3]} [{oname}] ({', '.join(hn[-2:])})")
about = 'Points for watch records from Overture Maps localities (divisions theme, release 2026-12-16.0; OpenStreetMap and other sources, ODbL), built by scripts/geo/overture_places.py.'
(REPO / 'lenses/place-overture.json').write_text(json.dumps({'about': about, 'records': dict(sorted(out.items()))}, ensure_ascii=False, separators=(',', ':')) + '\n')
print('\n'.join(rep)); print(len(out), 'records', file=sys.stderr)
