"""Screen OpenAlex results for relevance, confirm dates in Crossref, and write agent input chunks.
Usage: python3 -I lit_select_new.py WORKDIR
"""
import sys, json, re, time, collections, urllib.request, urllib.parse, unicodedata
from pathlib import Path
work = Path(sys.argv[1]); cache = work / 'rog/cache'
w = json.loads((work / 'lit/new/openalex_2025.json').read_text())
known = set(); known_titles = set()
nt = lambda s: re.sub(r'[^a-z0-9]+', ' ', unicodedata.normalize('NFKD', s or '').lower()).strip()
for line in (work / 'lit/known_sources.tsv').read_text().splitlines():
    p = line.split('\t')
    if p[0].strip(): known.add(p[0].strip().lower())
    if len(p) > 2: known_titles.add(nt(p[2])[:80])
MAT = r'(sand|gravel|aggregate|sediment|riverbed|river bed|instream|in-stream|bajri|pasir|arena|sable|areia)'
ACT = r'(min(e|es|ed|ing)\b|extract|dredg|harvest|quarr|excavat|winning|mining)'
RIV = r'(river|riverbed|delta|estuar|lake|floodplain|stream|channel|basin|fluvial|alluvial|wetland|lagoon)'
BAD = r'(oil sand|tar sand|sand production|sand control|tailings|heavy mineral|ilmenite|rutile|zircon|placer gold|gold min|silica sand|frac sand|coal|lithium|uranium|bitumen|sandstone reservoir|hydraulic fractur|proppant|foundry|shale gas|copper|iron ore|nickel|deep[- ]sea|seabed mining|monazite|black sand)'
sel = []; why = collections.Counter(); seen = set()
for x in w:
    t = x['title'] or ''; a = x['abstract'] or ''; tl = t.lower(); al = a.lower()
    if not x['doi']: why['no doi'] += 1; continue
    if x['doi'].lower() in known or nt(t)[:80] in known_titles: why['known'] += 1; continue
    if nt(t) in seen: why['duplicate title'] += 1; continue
    if x['retracted']: why['retracted'] += 1; continue
    if x['type'] not in ('article', 'review', 'book-chapter', 'dissertation', 'report'): why['type ' + str(x['type'])] += 1; continue
    if re.search(r'^10\.(5281|6084|17632|2139|20944|21203|22541|31223|1101|48550)/', x['doi']): why['repository or preprint doi'] += 1; continue
    if len(a) < 400: why['no or short abstract'] += 1; continue
    if re.search(BAD, tl): why['other mineral (title)'] += 1; continue
    core = len(re.findall(r'(sand|gravel|aggregate|sediment|riverbed)[ -](and gravel )?(min|extract|dredg|harvest|quarr|excavat)', al)) + len(re.findall(r'(mining|extraction|dredging|harvesting) of (river )?(sand|gravel|aggregate)', al))
    title_hit = bool(re.search(MAT, tl) and re.search(ACT, tl))
    if not (title_hit or core >= 2): why['weak relevance'] += 1; continue
    if not re.search(RIV, tl + ' ' + al): why['no river term'] += 1; continue
    if re.search(BAD, al) and not title_hit: why['other mineral (abstract)'] += 1; continue
    seen.add(nt(t)); sel.append(x)
print(why.most_common()); print('selected', len(sel))

def crossref(doi):
    f = cache / ('cr_' + re.sub(r'[^A-Za-z0-9]+', '_', doi)[:150] + '.json')
    if f.exists(): return json.loads(f.read_text())
    try:
        d = json.loads(urllib.request.urlopen(urllib.request.Request('https://api.crossref.org/works/' + urllib.parse.quote(doi, safe='/'), headers={'User-Agent': 'global-sand-watch-research/1.0'}), timeout=40).read())['message']
    except Exception: d = {}
    f.write_text(json.dumps(d)); time.sleep(0.12); return d
items = []
for i, x in enumerate(sel):
    m = crossref(x['doi']); best = None
    for k in ('published-online', 'published-print', 'published', 'issued'):
        p = [v for v in ((m.get(k) or {}).get('date-parts') or [[]])[0] if v]
        if len(p) == 3 and (best is None or p < best[0]): best = (p, k)
    if best: date = '%04d-%02d-%02d' % tuple(best[0]); prec = 'day'; ev = f'Crossref metadata ({best[1]})'
    else:
        p = [v for v in ((m.get('issued') or {}).get('date-parts') or [[]])[0] if v]
        if len(p) == 2: date = '%04d-%02d-01' % tuple(p); prec = 'month'; ev = 'Crossref metadata (issued)'
        else: date = x['date']; prec = 'day' if not x['date'].endswith('-01-01') else 'year'; ev = 'OpenAlex metadata (publication_date)'
    if date < '2025-01-01': continue
    items.append({'key': f'N{i + 1:03d}', 'doi': x['doi'], 'title': x['title'], 'journal': x['journal'] or (m.get('container-title') or [''])[0], 'authors': x['authors'],
                  'date': date, 'datePrecision': prec, 'dateEvidence': ev, 'language': x['language'], 'type': x['type'], 'abstract': x['abstract']})
print('items', len(items), collections.Counter(i['datePrecision'] for i in items))
(work / 'lit/new_items.json').write_text(json.dumps(items, ensure_ascii=False, indent=1))
n = max(1, -(-len(items) // 55)); size = -(-len(items) // n)
for k in range(n):
    chunk = [{kk: v for kk, v in it.items() if kk in ('key', 'title', 'journal', 'date', 'language', 'abstract')} for it in items[k * size:(k + 1) * size]]
    (work / f'lit/new_in_{k + 1}.json').write_text(json.dumps(chunk, ensure_ascii=False, indent=1)); print('chunk', k + 1, len(chunk))
