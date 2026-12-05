"""Build watches/literature/archive.json (global-v1) and register its basins in public/watches.json.

Usage: python3 -I tools/literature/import_literature.py REPO WORKDIR
WORKDIR holds the intermediate files made by the other tools in this folder:
  rog/s1_rows.json, rog/resolved.json      review table rows and their Crossref matches (lit_resolve.py)
  lit/out_*.json                           agent-written summaries for those rows
  lit/web_*.json + lit/report_web_*.json   web-read candidates and their verify.py reports (optional)
  lit/new_items.json + lit/new_out_*.json  post-review studies from OpenAlex and their summaries (optional)
  lit/cited_items.json + lit/cited_out_*.json  other works cited in the review (lit_cited.py) and their summaries (optional)
Record ids are kept stable: a URL already in the archive keeps its id; new URLs get the next numbers. Sources listed in
watches/literature/removed.json (see tools/press/remove.py) are left out, and their ids are not reused.
"""
import sys, json, re, glob, html, datetime
from pathlib import Path
from urllib.parse import urlsplit
sys.path.insert(0, str(Path(__file__).parent))
import basins as B

repo = Path(sys.argv[1]); work = Path(sys.argv[2])
TODAY = datetime.date.today().isoformat()
reg_path = repo / 'public/watches.json'; arc_path = repo / 'watches/literature/archive.json'
reg = json.loads(reg_path.read_text())
ROG = 'Park et al. (2026), Reviews of Geophysics, doi:10.1029/2024RG000868'
clean = lambda s: re.sub(r'\s+', ' ', html.unescape(str(s or ''))).strip()
NA = lambda s: '' if clean(s).lower() in ('na', 'n/a', 'not stated', 'not specified', 'nil', '-', 'none') else clean(s)

def canon(u):
    u = (u or '').strip()
    m = re.search(r'10\.\d{4,9}/\S+', u)
    if 'doi.org/' in u and m: return 'doi:' + m.group(0).lower().rstrip('/')
    p = urlsplit(u)
    return (p.netloc.lower().replace('www.', '') + p.path.rstrip('/') + ('?' + p.query if p.query else '')).lower()

def materials(cell):
    c = cell.lower(); out = []
    for word, name in (('sand', 'Sand'), ('gravel', 'Gravel'), ('bajri', 'Gravel'), ('pebble', 'Gravel'), ('stone', 'Stone'), ('rock', 'Stone'), ('clay', 'Clay'), ('silt', 'Silt'), ('by-product', 'Industrial by-products')):
        if word in c and name not in out: out.append(name)
    return out or ['Sand']

def numbers_ok(summary, hay):
    hay = hay.replace(',', '').replace(' ', '').replace('\xa0', ' ')
    bad = []
    for tok in re.findall(r'\d+(?:[.,]\d+)*', summary):
        t = tok.replace(',', '').rstrip('.')
        if t not in hay: bad.append(tok)
    return bad

def authors(names):
    names = [fix_caps(n) for n in names if n]
    return ', '.join(names[:6]) + (' et al.' if len(names) > 6 else '') if names else 'Not stated'

SUP = str.maketrans('0123456789', '⁰¹²³⁴⁵⁶⁷⁸⁹')
def pretty(text):
    """Presentation only, applied after the number check: restore exponents that lost their superscript
    in the table or abstract (50x106 m3 -> 50 × 10⁶ m3) and expand the table's shorthand."""
    t = re.sub(r'(\d)\s?[x×]\s?10(\d{1,2})(?!\d)', lambda m: f"{m.group(1)} × 10{m.group(2).translate(SUP)}", str(text or ''))
    return t
def tidy(text):
    t = pretty(text)
    t = re.sub(r'\s+n\s+', ' and ', t); t = re.sub(r'\s*&\s*', ' and ', t)
    t = re.sub(r'^Lit R$', 'Literature review', t)
    return t
def fix_caps(name):
    return ' '.join(w.capitalize() if len(w) > 1 and w.isalpha() and w.isupper() else w for w in clean(name).split(' '))

SMALL = {'a', 'an', 'and', 'as', 'at', 'by', 'for', 'from', 'in', 'of', 'on', 'or', 'over', 'the', 'to', 'with'}
def fix_title(t):
    """Crossref holds some titles in capitals; show them in title case."""
    t = clean(t)
    if not t.isupper(): return t
    words = t.lower().split(' ')
    return ' '.join(w if i and w in SMALL and not words[i - 1].endswith(':') else re.sub(r"[a-zà-ÿ]", lambda m: m.group(0).upper(), w, count=1) for i, w in enumerate(words))

def lang(code): return {'en': 'English', 'fr': 'French', 'es': 'Spanish', 'pt': 'Portuguese', 'de': 'German', 'zh': 'Chinese', 'id': 'Indonesian', 'vi': 'Vietnamese', 'it': 'Italian', 'pl': 'Polish', 'tr': 'Turkish', 'ru': 'Russian', 'ja': 'Japanese', 'ko': 'Korean'}.get((code or 'en')[:2].lower(), 'English')

records = []; problems = []
basin_ids = {b['id'] for b in reg['basins']} | {b[0] for b in B.NEW_BASINS}

STAGE_COLS = (('Driver', 'Drivers'), ('Extent', 'Extent'), ('Impact', 'Impacts'), ('Management', 'Management'))
DOMAIN_COLS = (('Hydrogeomorphic', 'Hydrogeomorphic'), ('Ecological', 'Ecological'), ('Socio-economic', 'Socio-economic'))
STAGE_NAMES = [n for _, n in STAGE_COLS]; DOMAIN_NAMES = [n for _, n in DOMAIN_COLS]
flag_of = lambda row, k: clean(row[k]) not in ('', '0')

# ---- A. Review table rows matched in Crossref ----
rows = json.loads((work / 'rog/s1_rows.json').read_text()); res = {r['no']: r for r in json.loads((work / 'rog/resolved.json').read_text())}
row_by_no = {str(r['No.']): r for r in rows}
summ = {}
for f in sorted(glob.glob(str(work / 'lit/out_*.json'))):
    for o in json.loads(Path(f).read_text()): summ[str(o['no'])] = o
for row in rows:
    no = row['No.']; r = res[no]; s = summ.get(no)
    if not r['crossref'] or not s: continue
    hay = ' '.join(clean(v) for v in row.values()) + ' ' + r['abstract'] + ' ' + r['crTitle']
    bad = numbers_ok(s['summary'], hay)
    if bad: problems.append(('number', no, bad, s['summary'][:90]))
    flag = lambda k: clean(row[k]) not in ('', '0')
    stages = [n for k, n in (('Driver', 'Drivers'), ('Extent', 'Extent'), ('Impact', 'Impacts'), ('Management', 'Management')) if flag(k)]
    domains = [n for k, n in (('Hydrogeomorphic', 'Hydrogeomorphic'), ('Ecological', 'Ecological'), ('Socio-economic', 'Socio-economic')) if flag(k)]
    reported = {k: v for k, v in (('amount', NA(row['Amount of sand mined'])), ('method', NA(row['Method of estimating volume'])), ('area', NA(row['Size of mining area']))) if v}
    if reported.get('amount', '').lower().startswith(('no ', 'not ')): reported.pop('amount')
    other = NA(row['Other anthropogenic drivers'])
    based = 'the published abstract and the review\'s table entry' if r['abstract'] else 'the review\'s table entry alone (no abstract was available)'
    records.append({
        'title': fix_title(r['crTitle']), 'titleEn': fix_title(r['crTitle']), 'publisher': clean(r['journal']) or clean(row['Journal']), 'authors': authors(r['authors']), 'category': 'Research',
        'date': r['date'], 'dateKind': 'Published' if r['date'] else 'Publication date unverified', 'datePrecision': r['datePrecision'] or '',
        'dateEvidence': f"Crossref metadata ({r['dateField']})" if r['date'] else 'No publication date in Crossref metadata',
        'language': lang(r['language']), 'countries': B.countries_for(int(no), row['Country']), 'basins': B.ROW_BASINS[int(no)],
        'location': clean(s.get('location')) or clean(row['Study location']), 'rivers': [clean(x) for x in s.get('rivers') or [] if clean(x)],
        'materials': materials(row['Type of material']), 'topics': [clean(t).lower() for t in s.get('topics') or [] if clean(t)][:6],
        'summary': clean(s['summary']), 'hasLocalSummary': False,
        'limitations': (clean(s.get('limitations')) + f' This summary is based on {based}; the full text was not re-read.').strip(),
        'url': 'https://doi.org/' + r['doi'], 'doi': r['doi'],
        'stages': stages, 'domains': domains, 'frameworkSource': 'review table', **({'compoundDrivers': other} if other else {}), **({'reported': reported} if reported else {}),
        'evidenceBase': [f'RoG review table, entry {no}'],
        'review': 'Owner review pending',
        'reviewDetail': f"Listed in the literature table of {ROG} (authors' copy of Supplementary Table S1, 14 June 2025). DOI, title and date matched in Crossref; summary written by an AI agent and its figures checked against the abstract and table entry.",
        'collectedAt': TODAY,
    })

# ---- B. Web-read candidates (review-table works without a DOI match; UNEP report references) ----
for f in sorted(glob.glob(str(work / 'lit/web_*.json'))):
    rep_file = Path(f.replace('web_', 'report_web_'))
    status = {x['url']: x['status'] for x in json.loads(rep_file.read_text())} if rep_file.exists() else {}
    for c in json.loads(Path(f).read_text()):
        if status.get(c['url']) != 'ok': problems.append(('unverified', c.get('source'), c['url'][:90], status.get(c['url']))); continue
        bs = [b for b in c.get('basins') or [] if b in basin_ids]
        if not bs:
            # The agent found no fitting basin: file a single-country study under that country's group.
            where = [B.map_name(str(c['noBasin']).split(':')[0])] if c.get('noBasin') else [B.map_name(x) for x in c.get('countries') or []]
            nb = {B.NO_BASIN.get(x) for x in where}
            if len(nb) == 1 and None not in nb: bs = list(nb)
            else: problems.append(('no-basin', c.get('source'), c['title'][:70], where))
        bs = bs or ['global']
        date = c.get('date') if re.match(r'^\d{4}-\d{2}-\d{2}$', str(c.get('date'))) else None
        cat = (c.get('category') or 'Context').split()[0]
        ev = c.get('evidenceUrl') or c['url']
        src = c.get('source') or ''
        row = row_by_no.get(str(c.get('no'))) if src.startswith('RoG Table') else None
        if row:
            base, listed = f"RoG review table, entry {c['no']}", 'Listed in the literature table of ' + ROG
            frame = {'stages': [n for k, n in STAGE_COLS if flag_of(row, k)], 'domains': [n for k, n in DOMAIN_COLS if flag_of(row, k)], 'frameworkSource': 'review table'}
            reported = {k: v for k, v in (('amount', NA(row['Amount of sand mined'])), ('method', NA(row['Method of estimating volume'])), ('area', NA(row['Size of mining area']))) if v}
            if reported.get('amount', '').lower().startswith(('no ', 'not ')): reported.pop('amount')
            if reported: frame['reported'] = reported
            if NA(row['Other anthropogenic drivers']): frame['compoundDrivers'] = NA(row['Other anthropogenic drivers'])
        else:
            if src.startswith('RoG'): base, listed = 'RoG review, supporting-information reference list', 'Cited in ' + ROG
            else: base, listed = src, 'Cited in ' + src.replace('bibliography', 'report bibliography').replace('references', 'report reference list')
            st = [x for x in c.get('stages') or [] if x in STAGE_NAMES]; dm = [x for x in c.get('domains') or [] if x in DOMAIN_NAMES]
            frame = {'stages': st, 'domains': dm, 'frameworkSource': 'AI agent coding of the source'} if st or dm else {}
        records.append({
            'title': clean(c.get('originalTitle') or c['title']), 'titleEn': clean(c['title']), 'publisher': clean(c.get('publisher')), 'authors': clean(c.get('authors')) or 'Not stated',
            'category': cat if cat in ('Research', 'Official', 'Context', 'News', 'Opinion', 'Project') else 'Context',
            'date': date, 'dateKind': 'Published' if date else 'Publication date unverified', 'datePrecision': (c.get('datePrecision') or 'day') if date else '',
            'dateEvidence': f"Source page: {clean(c.get('dateQuote'))}" if date else 'No publication date found on the source page',
            'language': c.get('language') or 'English', 'countries': [B.map_name(x) for x in c.get('countries') or []], 'basins': bs,
            'location': clean(c.get('location')), 'rivers': [clean(x) for x in c.get('rivers') or [] if clean(x)],
            'materials': [clean(x) for x in c.get('materials') or ['Sand']], 'topics': [clean(t).lower() for t in c.get('topics') or []][:6],
            'summary': clean(c['summary']), 'hasLocalSummary': False, 'limitations': clean(c.get('limitations')),
            'url': c['url'], 'doi': clean(c.get('doi')), 'evidenceUrl': ev if ev != c['url'] else '', **frame,
            'evidenceBase': [base],
            'review': 'Owner review pending',
            'reviewDetail': listed + '. An AI research agent read the source; the page was re-downloaded and the quoted date and every quoted figure matched verbatim before import.',
            'collectedAt': TODAY, 'figureQuotes': c.get('figureQuotes') or [],
        })

# ---- C. Studies summarised from abstracts: OpenAlex search results and other works cited in the review ----
ABSTRACT_ROUTES = (
    ('new', lambda it: 'OpenAlex search, studies published since January 2025',
     'Found by an OpenAlex title-and-abstract search for river sand and gravel mining studies published after the review\'s January 2025 cut-off.'),
    ('cited', lambda it: 'RoG review, supporting-information reference list' if it.get('listed') == 'supporting' else 'RoG review, reference list',
     'Cited in ' + ROG + '; read from the reference lists of the published paper.'))
for prefix, base_of, found in ABSTRACT_ROUTES:
    item_file = work / f'lit/{prefix}_items.json'
    if not item_file.exists(): continue
    items = {x['key']: x for x in json.loads(item_file.read_text())}
    for f in sorted(glob.glob(str(work / f'lit/{prefix}_out_*.json'))):
        for o in json.loads(Path(f).read_text()):
            it = items.get(str(o.get('key')))
            if not it or o.get('relevant') is False: continue
            bad = numbers_ok(o['summary'], it['abstract'] + ' ' + it['title'])
            if bad: problems.append(('number-' + prefix, it['key'], bad, o['summary'][:90])); continue
            bs = [b for b in o.get('basins') or [] if b in basin_ids]
            if not bs and o.get('noBasin'):
                nb = B.NO_BASIN.get(B.map_name(str(o['noBasin']).split(':')[0]))
                if nb: bs = [nb]
                else: problems.append(('no-basin', it['key'], o['noBasin']))
            bs = bs or ['global']
            st = [x for x in o.get('stages') or [] if x in STAGE_NAMES]
            dm = [x for x in o.get('domains') or [] if x in DOMAIN_NAMES]
            squash = lambda t: re.sub(r'\s+', '', str(t))
            amount = clean((o.get('reported') or {}).get('amount'))
            if amount and squash(amount) not in squash(it['abstract']): problems.append(('amount-not-verbatim', it['key'], amount)); amount = ''
            records.append({
                'title': fix_title(it['title']), 'titleEn': fix_title(o.get('titleEn')) or fix_title(it['title']), 'publisher': clean(it['journal']), 'authors': authors(it['authors']), 'category': 'Research',
                'date': it['date'], 'dateKind': 'Published', 'datePrecision': it['datePrecision'], 'dateEvidence': it['dateEvidence'],
                'language': lang(it.get('language')), 'countries': [B.map_name(x) for x in o.get('countries') or []], 'basins': bs,
                'location': clean(o.get('location')), 'rivers': [clean(x) for x in o.get('rivers') or [] if clean(x)],
                'materials': [clean(x) for x in o.get('materials') or ['Sand']] or ['Sand'], 'topics': [clean(t).lower() for t in o.get('topics') or []][:6],
                'summary': clean(o['summary']), 'hasLocalSummary': False,
                'limitations': (clean(o.get('limitations')) + ' This summary is based on the published abstract; the full text was not re-read.').strip(),
                'url': 'https://doi.org/' + it['doi'], 'doi': it['doi'],
                'stages': st, 'domains': dm, 'frameworkSource': 'AI agent coding of the abstract', **({'reported': {'amount': amount}} if amount else {}),
                'evidenceBase': [base_of(it)],
                'review': 'Owner review pending',
                'reviewDetail': found + ' Date from Crossref or OpenAlex metadata; summary written by an AI agent from the abstract and its figures checked against it.',
                'collectedAt': TODAY,
            })

# ---- de-duplicate, keep stable ids ----
hosted_urls = set()
for w in reg['watches']:
    if w.get('archivePath') and w['id'] != 'literature':
        for r in json.loads((repo / w['archivePath']).read_text())['records']:
            hosted_urls.add(canon(r['url']));
            if r.get('doi'): hosted_urls.add('doi:' + r['doi'].lower())
prev = json.loads(arc_path.read_text()) if arc_path.exists() else {'records': []}
prev_by = {canon(r['url']): r for r in prev['records']}
removed = json.loads((arc_path.parent / 'removed.json').read_text()) if (arc_path.parent / 'removed.json').exists() else []
gone = {canon(x['url']) for x in removed}
seen = {}; out = []
tkey = lambda r: 'title:' + re.sub(r'[^a-z0-9]+', ' ', r['titleEn'].lower()).strip()[:90] + '|' + (r['date'] or '')[:4]
for r in records:
    k = canon(r['url']); kd = 'doi:' + r['doi'].lower() if r.get('doi') else k
    # the two UNEP reports often cite the same work at different addresses: same title and year is the same source
    if tkey(r) in seen and k not in seen and kd not in seen: seen[k] = seen[kd] = seen[tkey(r)]
    if k in gone or kd in gone or canon(r.get('evidenceUrl')) in gone: problems.append(('removed-earlier', r['url'])); continue
    if k in hosted_urls or kd in hosted_urls: problems.append(('in-hosted-watch', r['url'])); continue
    if kd in seen or k in seen:
        first = seen.get(kd) or seen.get(k)
        if r.get('frameworkSource') == 'review table' and first.get('frameworkSource') != 'review table':
            # the same work is also a coded entry of the review's table: keep the review's coding
            for f in ('stages', 'domains', 'frameworkSource', 'reported', 'compoundDrivers'):
                if f in r: first[f] = r[f]
                else: first.pop(f, None)
            first['evidenceBase'] = r['evidenceBase'] + [e for e in first['evidenceBase'] if e not in r['evidenceBase']]
            if r['category'] == 'Research': first['category'] = 'Research'
        for e in r['evidenceBase']:
            if e not in first['evidenceBase']: first['evidenceBase'].append(e)
        continue
    seen[kd] = seen[k] = seen[tkey(r)] = r; out.append(r)
for r in out:
    moved = B.refile(r['basins'], r['rivers'], r['countries'])
    if all(b in basin_ids for b in moved): r['basins'] = moved   # press basins exist only once a country has press records
    r['summary'] = pretty(r['summary'])
    # Agents wrote "the table" for the review's literature table; say which table.
    if r.get('frameworkSource') == 'review table': r['summary'] = re.sub(r"\b([Tt])he table\b", r"\1he review's table", r['summary'])
    if r.get('reported'): r['reported'] = {k: tidy(v) for k, v in r['reported'].items()}
    if r.get('compoundDrivers'): r['compoundDrivers'] = tidy(r['compoundDrivers'])
n = max([0] + [int(r['id'].split('-')[1]) for r in prev['records'] + removed])
for r in out:
    old = prev_by.get(canon(r['url']))
    if old: r['collectedAt'] = old.get('collectedAt', TODAY); rid = old['id']
    else: n += 1; rid = f'LIT-{n:04d}'
    r['id'] = rid
out = [{'id': r.pop('id'), **r} for r in out]
out.sort(key=lambda r: r['id'])

# ---- registry: watch entry and basins ----
existing = {b['id'] for b in reg['basins'] if not b.get('layer')}
reg['basins'] = [b for b in reg['basins'] if not b.get('layer')]
used = {b for r in out for b in r['basins']}
for bid, name, short, region, countries, pin, note in B.NEW_BASINS:
    if bid in existing or bid not in used: continue
    rc = {c for r in out if bid in r['basins'] for c in r['countries']}
    reg['basins'].append({'id': bid, 'name': name, 'short': short, 'region': region, 'countries': countries, 'covered': [c for c in countries if c in rc], 'pin': pin, 'layer': 'literature', 'note': note})
watch = {
    'id': 'literature', 'name': 'Research literature', 'prefix': 'LIT', 'status': 'live', 'adapter': 'global-v1', 'kind': 'literature',
    'countries': sorted({c for r in out for c in r['countries']}), 'basins': sorted(used), 'defaultBasin': 'global', 'languages': sorted({r['language'] for r in out}),
    'archiveUrl': None, 'siteUrl': None, 'repositoryUrl': None, 'hosted': True, 'archivePath': 'watches/literature/archive.json',
    'collection': 'Hosted by Global Sand Watch. Peer-reviewed studies and reports from three sources: the literature table and reference lists of the 2026 Reviews of Geophysics review of river sand and gravel mining, the reference lists of the 2019 and 2022 UNEP Sand and Sustainability reports, and an OpenAlex search for studies published since January 2025. Bibliographic details come from Crossref; summaries were written by AI agents from abstracts or source pages and number-checked. All records await owner review.'
}
reg['watches'] = [w for w in reg['watches'] if w['id'] != 'literature'] + [watch]
reg_path.write_text(json.dumps(reg, ensure_ascii=False, indent=2) + '\n')
arc_path.parent.mkdir(parents=True, exist_ok=True)
arc = {'schemaVersion': 1, 'updated': TODAY, 'watch': 'literature',
       'sources': [
           {'id': 'rog-review', 'name': 'River Sand and Gravel Mining: Global Drivers, Impacts, and Pathways for Sustainable Management (Park et al., 2026, Reviews of Geophysics)', 'url': 'https://doi.org/10.1029/2024RG000868', 'licence': 'CC BY 4.0', 'use': 'Literature table (authors\' copy of Supplementary Table S1, 14 June 2025): study list, framework coding and reported extraction figures. Reference lists of the published paper: further cited studies.'},
           {'id': 'unep-2022', 'name': 'Sand and Sustainability: 10 strategic recommendations to avert a crisis (UNEP, 2022)', 'url': 'https://unepgrid.ch/en/resource/2022SAND', 'use': 'Bibliography screened for works about sand, gravel and aggregates.'},
           {'id': 'unep-2019', 'name': 'Sand and sustainability: Finding new solutions for environmental governance of global sand resources (UNEP, 2019)', 'url': 'https://unepgrid.ch/en/resource/2AD54533', 'use': 'Reference list screened for works about sand, gravel and aggregates.'},
           {'id': 'openalex', 'name': 'OpenAlex', 'url': 'https://openalex.org/', 'licence': 'CC0', 'use': 'Search for studies published since January 2025; abstracts.'},
           {'id': 'crossref', 'name': 'Crossref', 'url': 'https://www.crossref.org/', 'use': 'DOIs, titles, journals, authors and publication dates.'}],
       'records': out, 'runs': prev.get('runs', []) + [{'date': TODAY, 'records': len(out), 'added': len(out) - sum(1 for r in out if canon(r['url']) in prev_by)}]}
arc_path.write_text(json.dumps(arc, ensure_ascii=False, indent=2) + '\n')
print(len(out), 'records;', len(reg['basins']), 'basins in registry')
import collections
print(collections.Counter(p[0] for p in problems))
(work / 'lit/import_problems.json').write_text(json.dumps(problems, ensure_ascii=False, indent=1))
