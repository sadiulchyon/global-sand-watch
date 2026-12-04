"""Resolve RoG Table S1 rows to DOIs and publisher metadata (Crossref), plus abstracts (Crossref / Semantic Scholar).
Usage: python3 -I lit_resolve.py OUTDIR   (reads OUTDIR/s1_rows.json and OUTDIR/s_refs.json; writes OUTDIR/resolved.json)
"""
import sys, json, re, html, time, unicodedata, urllib.request, urllib.parse, urllib.error
from pathlib import Path
out = Path(sys.argv[1]); cache = out / 'cache'; cache.mkdir(exist_ok=True)
rows = json.loads((out / 's1_rows.json').read_text()); refs = json.loads((out / 's_refs.json').read_text())[1:]
UA = 'global-sand-watch-research/1.0 (literature metadata lookup)'

def get(url, data=None, headers=None, tries=3):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, data=data, headers={'User-Agent': UA, **(headers or {})})
            with urllib.request.urlopen(req, timeout=40) as r: return json.loads(r.read().decode('utf8'))
        except urllib.error.HTTPError as e:
            if e.code == 404: return None
            time.sleep(3 + 4 * i)
        except Exception:
            time.sleep(2 + 3 * i)
    return None

def norm(s):
    s = unicodedata.normalize('NFKD', html.unescape(s or '')); s = ''.join(c for c in s if not unicodedata.combining(c))
    return re.sub(r'[^a-z0-9]+', ' ', re.sub(r'<[^>]+>', ' ', s).lower()).strip()

def sim(a, b):
    A, B = set(norm(a).split()), set(norm(b).split())
    return len(A & B) / max(1, len(A | B))

def crossref_doi(doi):
    f = cache / ('cr_' + re.sub(r'[^A-Za-z0-9]+', '_', doi)[:150] + '.json')
    if f.exists(): return json.loads(f.read_text())
    d = get('https://api.crossref.org/works/' + urllib.parse.quote(doi, safe='/'))
    m = d['message'] if d and 'message' in d else {}
    f.write_text(json.dumps(m)); time.sleep(0.12); return m

def crossref_search(title, year):
    f = cache / ('crs_' + re.sub(r'[^a-z0-9]+', '_', norm(title))[:150] + '.json')
    if f.exists(): return json.loads(f.read_text())
    d = get('https://api.crossref.org/works?rows=3&query.bibliographic=' + urllib.parse.quote(title))
    items = d['message']['items'] if d else []
    f.write_text(json.dumps(items)); time.sleep(0.15); return items

def date_of(m):
    best = None
    for k in ('published-online', 'published-print', 'published', 'issued'):
        p = (m.get(k) or {}).get('date-parts') or [[]]
        p = [x for x in p[0] if x]
        if p and (best is None or len(p) > len(best[0]) ): best = (p, k)
    # prefer the earliest full date among online/print when both are full
    full = []
    for k in ('published-online', 'published-print', 'published'):
        p = [x for x in ((m.get(k) or {}).get('date-parts') or [[]])[0] if x]
        if len(p) == 3: full.append((p, k))
    if full: best = min(full)
    if not best: return None, None, None
    p, k = best
    prec = {1: 'year', 2: 'month', 3: 'day'}[len(p)]
    p = p + [1] * (3 - len(p))
    return '%04d-%02d-%02d' % tuple(p), prec, k

def abstract_of(m):
    a = m.get('abstract') or ''
    a = re.sub(r'<[^>]+>', ' ', html.unescape(a)); a = re.sub(r'\s+', ' ', a).strip()
    return re.sub(r'^(abstract|summary)[:.\s]+', '', a, flags=re.I)

res = []
for i, row in enumerate(rows):
    ref = refs[i] if i < len(refs) else ''
    first = norm(row['Reference']).split()[0] if norm(row['Reference']) else ''
    paired = bool(first) and first in norm(ref)
    doi = None
    if paired:
        mm = re.search(r'10\.\d{4,9}/[^\s"<>]+', ref)
        if mm: doi = mm.group(0).rstrip('.,;)')
    m = {}; how = ''
    if doi:
        m = crossref_doi(doi); how = 'reference-list DOI'
    if not m:
        for it in crossref_search(row['Title'], row['Year']):
            t = (it.get('title') or [''])[0]
            if sim(t, row['Title']) >= 0.8: m = it; doi = it.get('DOI'); how = 'Crossref title match'; break
    t = (m.get('title') or [''])[0] if m else ''
    date, prec, dk = date_of(m) if m else (None, None, None)
    res.append({
        'no': row['No.'], 'ref': ref if paired else '', 'paired': paired, 'doi': doi if m else (doi or ''), 'crossref': bool(m), 'how': how,
        'crTitle': re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', '', html.unescape(t))).strip(), 'titleSim': round(sim(t, row['Title']), 2) if t else 0,
        'date': date, 'datePrecision': prec, 'dateField': dk,
        'journal': (m.get('container-title') or [''])[0] if m else '', 'publisher': m.get('publisher', '') if m else '',
        'type': m.get('type', '') if m else '', 'language': m.get('language', '') if m else '',
        'authors': [' '.join(x for x in [a.get('given'), a.get('family')] if x) or a.get('name', '') for a in (m.get('author') or [])] if m else [],
        'abstract': abstract_of(m) if m else '', 'abstractSource': 'Crossref' if m and m.get('abstract') else '',
    })
    if i % 25 == 0: print(i, row['Reference'], '|', doi, '|', date, flush=True)

# Semantic Scholar batch for missing abstracts
need = [r for r in res if r['doi'] and r['crossref'] and not r['abstract']]
print('need abstracts', len(need), flush=True)
for k in range(0, len(need), 80):
    chunk = need[k:k + 80]
    f = cache / f's2_{k}.json'
    if f.exists(): d = json.loads(f.read_text())
    else:
        d = get('https://api.semanticscholar.org/graph/v1/paper/batch?fields=title,abstract,externalIds', data=json.dumps({'ids': ['DOI:' + r['doi'] for r in chunk]}).encode(), headers={'Content-Type': 'application/json'}, tries=5)
        if d is not None: f.write_text(json.dumps(d))
        time.sleep(4)
    for r, p in zip(chunk, d or []):
        if p and p.get('abstract') and sim(p.get('title') or '', r['crTitle']) >= 0.7:
            r['abstract'] = re.sub(r'\s+', ' ', p['abstract']).strip(); r['abstractSource'] = 'Semantic Scholar'
(out / 'resolved.json').write_text(json.dumps(res, ensure_ascii=False, indent=1))
print('rows', len(res), 'paired', sum(r['paired'] for r in res), 'crossref', sum(r['crossref'] for r in res), 'abstract', sum(bool(r['abstract']) for r in res),
      'lowsim', sum(1 for r in res if r['crossref'] and r['titleSim'] < 0.6))
