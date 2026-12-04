"""Fetch post-review literature (2025-01-01 onward) on river sand and gravel mining from OpenAlex.
Usage: python3 -I lit_fetch_new.py OUTDIR
"""
import sys, json, re, time, urllib.request, urllib.parse
from pathlib import Path
out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
UA = {'User-Agent': 'global-sand-watch-research/1.0'}
F = ('title_and_abstract.search:("sand mining" OR "gravel mining" OR "sand extraction" OR "sand dredging" OR "sand harvesting" OR "aggregate mining" OR "instream mining" '
     'OR "riverbed mining" OR "sand and gravel mining" OR "sand mine" OR "sand quarrying" OR "sand excavation") AND (river OR riverbed OR delta OR estuary OR lake OR floodplain),from_publication_date:2025-01-01')
sel = 'id,doi,title,publication_date,type,language,primary_location,authorships,abstract_inverted_index,is_retracted,open_access'
works = []; cursor = '*'
while cursor:
    url = 'https://api.openalex.org/works?per-page=200&cursor=' + urllib.parse.quote(cursor) + '&select=' + sel + '&filter=' + urllib.parse.quote(F, safe=':,|()"')
    for attempt in range(6):
        try:
            d = json.loads(urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=90).read()); break
        except Exception as e:
            print('retry', e, flush=True); time.sleep(8 + 6 * attempt); d = None
    if not d: break
    works += d['results']; cursor = d['meta'].get('next_cursor') if d['results'] else None
    print(len(works), d['meta']['count'], flush=True); time.sleep(3)
def abstract(w):
    inv = w.get('abstract_inverted_index') or {}
    if not inv: return ''
    n = max(max(v) for v in inv.values()) + 1; words = [''] * n
    for wd, pos in inv.items():
        for p in pos: words[p] = wd
    return re.sub(r'^(abstract|summary)[:.\s]+', '', re.sub(r'\s+', ' ', ' '.join(words)).strip(), flags=re.I)
rows = []
for w in works:
    src = ((w.get('primary_location') or {}).get('source') or {})
    rows.append({'openalex': w['id'], 'doi': (w.get('doi') or '').replace('https://doi.org/', ''), 'title': re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', '', w.get('title') or '')).strip(),
                 'date': w.get('publication_date'), 'type': w.get('type'), 'language': w.get('language'), 'journal': src.get('display_name') or '', 'sourceType': src.get('type') or '',
                 'authors': [a['author']['display_name'] for a in w.get('authorships') or []][:12],
                 'authorCountries': sorted({c for a in w.get('authorships') or [] for c in a.get('countries') or []}),
                 'retracted': w.get('is_retracted'), 'oa': (w.get('open_access') or {}).get('is_oa'), 'abstract': abstract(w)})
(out / 'openalex_2025.json').write_text(json.dumps(rows, ensure_ascii=False, indent=1))
print('saved', len(rows))
