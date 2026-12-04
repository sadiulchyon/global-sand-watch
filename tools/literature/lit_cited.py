"""Find works cited in the review paper that are not yet in the archive, and prepare them for summarising.

The published review prints two reference lists: its own, and "References From the Supporting Information"
(the works in its literature table). DOIs are read from both, looked up in Crossref, and given abstracts from
Crossref or OpenAlex. Works already in a hosted archive are skipped.

Usage: python3 -I lit_cited.py REPO WORKDIR     (WORKDIR/rog/article_rog.txt is the paper's extracted text)
Writes WORKDIR/lit/cited_items.json, cited_in_*.json (agent input) and cited_noabstract.json.
"""
import sys, json, re, html, time, urllib.request, urllib.parse, urllib.error
from pathlib import Path
repo = Path(sys.argv[1]); work = Path(sys.argv[2]); cache = work / 'rog/cache'; cache.mkdir(parents=True, exist_ok=True)
UA = 'global-sand-watch-research/1.0 (literature metadata lookup)'

def get(url, tries=4):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA}), timeout=40) as r: return json.loads(r.read().decode('utf8'))
        except urllib.error.HTTPError as e:
            if e.code == 404: return None
            time.sleep(6 + 6 * i)
        except Exception: time.sleep(3 + 3 * i)
    return None

def crossref(doi):
    f = cache / ('cr_' + re.sub(r'[^A-Za-z0-9]+', '_', doi)[:150] + '.json')
    if f.exists(): return json.loads(f.read_text())
    d = get('https://api.crossref.org/works/' + urllib.parse.quote(doi, safe='/'))
    m = d['message'] if d and 'message' in d else {}
    f.write_text(json.dumps(m)); time.sleep(0.12); return m

def date_of(m):
    full = []
    for k in ('published-online', 'published-print', 'published', 'issued'):
        p = [x for x in ((m.get(k) or {}).get('date-parts') or [[]])[0] if x]
        if len(p) == 3: full.append((p, k))
    if full: p, k = min(full); return '%04d-%02d-%02d' % tuple(p), 'day', k
    p = [x for x in ((m.get('issued') or {}).get('date-parts') or [[]])[0] if x]
    if not p: return None, None, None
    return '%04d-%02d-%02d' % tuple(p + [1] * (3 - len(p))), {1: 'year', 2: 'month'}[len(p)], 'issued'

def strip(a):
    a = re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', html.unescape(a or ''))).strip()
    return re.sub(r'^(abstract|summary)[:.\s]+', '', a, flags=re.I)

lines = (work / 'rog/article_rog.txt').read_text().replace('‐', '-').replace('‑', '-').split('\n')
a = next(i for i, l in enumerate(lines) if l.strip() == 'References')
b = next(i for i, l in enumerate(lines) if l.strip() == 'References From the Supporting Information')
def dois(block):
    out = []
    for i, l in enumerate(block):
        for m in re.finditer(r'10\.\d{4,9}/[^\s"]+', l):
            d = m.group(0).rstrip('.,;)').lower()
            # a DOI cut by a line break continues on the next line
            nxt = block[i + 1].split(' ')[0].rstrip('.,;)').lower() if m.end() == len(l.rstrip()) and i + 1 < len(block) else ''
            out.append((d, d + nxt if nxt and not re.match(r'^[a-z]+,', nxt) else ''))
    return out
have = set()
for w in json.loads((repo / 'public/watches.json').read_text())['watches']:
    if w.get('archivePath'):
        for r in json.loads((repo / w['archivePath']).read_text())['records']:
            if r.get('doi'): have.add(r['doi'].lower())
items = []; seen = set(); unresolved = []
for source, block in (('supporting', lines[b + 1:]), ('main', lines[a + 1:b])):
    for d, joined in dois(block):
        if d in have or d in seen or joined in have or joined in seen or d == '10.1029/2024rg000868': continue
        m = crossref(d)
        if not m.get('title') and joined and joined not in have and joined not in seen:
            m2 = crossref(joined)
            if m2.get('title'): d, m = joined, m2
        if d in have or d in seen: continue
        seen.add(d)
        if not m.get('title'): unresolved.append(d); continue
        date, prec, field = date_of(m)
        items.append({'doi': (m.get('DOI') or d).lower(), 'title': strip(m['title'][0]), 'journal': strip((m.get('container-title') or [m.get('publisher') or ''])[0]),
                      'authors': [' '.join(x for x in (p.get('given'), p.get('family')) if x) or p.get('name', '') for p in m.get('author') or []],
                      'date': date, 'datePrecision': prec, 'dateEvidence': f'Crossref metadata ({field})' if date else '', 'language': m.get('language') or 'en',
                      'type': m.get('type'), 'abstract': strip(m.get('abstract')), 'listed': source})
print('cited works not in the archive:', len(items), '| DOIs Crossref does not know:', len(unresolved))

# abstracts from OpenAlex for those Crossref has none for (filter by DOI, 40 per call, no contact details sent)
need = [x for x in items if len(x['abstract']) < 300]
for i in range(0, len(need), 40):
    chunk = need[i:i + 40]
    f = cache / ('oa_cited_%03d.json' % (i // 40))
    if f.exists(): d = json.loads(f.read_text())
    else:
        d = get('https://api.openalex.org/works?per-page=50&select=doi,abstract_inverted_index&filter=doi:' + '|'.join(urllib.parse.quote(x['doi'], safe='/') for x in chunk)) or {}
        if d.get('results') is not None: f.write_text(json.dumps(d))
        else: print('OpenAlex gave no answer for batch', i // 40)
        time.sleep(8)
    for r in d.get('results') or []:
        inv = r.get('abstract_inverted_index') or {}
        words = sorted((p, w) for w, ps in inv.items() for p in ps)
        text = strip(' '.join(w for _, w in words))
        doi = (r.get('doi') or '').lower().replace('https://doi.org/', '')
        for x in chunk:
            if x['doi'] == doi and len(text) > len(x['abstract']): x['abstract'] = text

# Semantic Scholar for what is still missing (one batch call, cached)
need = [x for x in items if len(x['abstract']) < 300]
f = cache / 's2_cited.json'
if need and not f.exists():
    for attempt in range(4):
        try:
            req = urllib.request.Request('https://api.semanticscholar.org/graph/v1/paper/batch?fields=abstract', data=json.dumps({'ids': ['DOI:' + x['doi'] for x in need]}).encode(), headers={'Content-Type': 'application/json', 'User-Agent': UA})
            got = json.loads(urllib.request.urlopen(req, timeout=60).read())
            f.write_text(json.dumps({x['doi']: (p or {}).get('abstract') or '' for x, p in zip(need, got)})); break
        except Exception: time.sleep(20)
s2 = json.loads(f.read_text()) if f.exists() else {}
for x in need:
    if len(strip(s2.get(x['doi']))) > len(x['abstract']): x['abstract'] = strip(s2[x['doi']])

# The table's works are all in scope. Works from the paper's own list are screened by title first.
TOPIC = r'(sand|gravel|aggregate|dredg|quarr|sediment (min|extract)|river ?bed (min|extract)|instream min|in-stream min)'
ready, thin, off = [], [], []
for x in items:
    if x['listed'] == 'main' and not re.search(TOPIC, x['title'].lower()): off.append(x); continue
    (ready if len(x['abstract']) >= 300 and x['date'] else thin).append(x)
for i, x in enumerate(ready): x['key'] = f'C{i + 1:03d}'
print('ready for summarising:', len(ready), '| no usable abstract or date:', len(thin), '| off-topic titles in the paper\'s own list:', len(off))
(work / 'lit/cited_items.json').write_text(json.dumps(ready, ensure_ascii=False, indent=1))
(work / 'lit/cited_noabstract.json').write_text(json.dumps([{k: x[k] for k in ('doi', 'title', 'journal', 'date', 'listed')} for x in thin], ensure_ascii=False, indent=1))
n = max(1, -(-len(ready) // 50)); size = -(-len(ready) // n) if ready else 0
for k in range(n if ready else 0):
    chunk = [{kk: v for kk, v in it.items() if kk in ('key', 'title', 'journal', 'date', 'language', 'abstract')} for it in ready[k * size:(k + 1) * size]]
    (work / f'lit/cited_in_{k + 1}.json').write_text(json.dumps(chunk, ensure_ascii=False, indent=1)); print('chunk', k + 1, len(chunk))
