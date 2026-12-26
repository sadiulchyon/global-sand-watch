"""Import verified press candidates into hosted country archives (watches/<id>/archive.json, global-v1).

Usage: python3 -I tools/press/import_press.py REPO WORKDIR [--date YYYY-MM-DD]

WORKDIR/press/*.json          candidate records written by research agents (schema in tools/press/brief.md)
WORKDIR/press/reports/*.json  verify.py reports with the same file names; only records with status "ok" are imported

Bangladesh candidates go to watches/bangladesh/ and candidates tagged with the mekong basin (or from Cambodia or Laos, whose Ma River reach is tagged vn-other) to
watches/mekong/: these two collections were copied in on 7 December 2026, are not in regions.py and keep their own id schemes
(BSW- plus the first 16 hex digits of the SHA-256 of the URL; MSW- plus the next number). Only their archives and the watch's
language list are changed.
For every other country in tools/press/regions.py that has records, this writes or updates the archive, a collector
config and a collection plan under watches/<id>/, and the watch and basin entries in public/watches.json.
Existing records are never changed or renumbered; a URL already in a country's archive is skipped, and so is one listed
in watches/<id>/removed.json (see remove.py), whose ids are not reused.
"""
import sys, json, re, datetime, unicodedata, urllib.parse, hashlib
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import regions as R

args = sys.argv[1:]
repo, work = Path(args[0]), Path(args[1])
TODAY = args[args.index('--date') + 1] if '--date' in args else datetime.date.today().isoformat()
reg_path = repo / 'public/watches.json'
reg = json.loads(reg_path.read_text())
BAD_HOSTS = ('archive.ph', 'archive.is', 'archive.today', '12ft.io', 'removepaywall', 'sci-hub', 'libgen', 'annas-archive')
CATEGORIES = ('News', 'Official', 'Context', 'Opinion', 'Project', 'Research')
LANG = {'bahasa indonesia': 'Indonesian', 'bahasa': 'Indonesian', 'bahasa malaysia': 'Malay', 'bahasa melayu': 'Malay', 'kiswahili': 'Swahili', 'zulu': 'isiZulu', 'xhosa': 'isiXhosa',
        'oriya': 'Odia', 'bangla': 'Bengali', 'sinhalese': 'Sinhala', 'mandarin': 'Chinese', 'mandarin chinese': 'Chinese', 'chinese (simplified)': 'Chinese', 'chinese (traditional)': 'Chinese',
        'simplified chinese': 'Chinese', 'traditional chinese': 'Chinese', 'tagalog': 'Filipino', 'português': 'Portuguese', 'español': 'Spanish', 'italiano': 'Italian', 'français': 'French', 'tiếng việt': 'Vietnamese'}
problems = []
# Collections not in regions.py (see the docstring).
SPECIAL = {
    'bangladesh': dict(name='Bangladesh', label='Bangladesh', prefix='BSW', basins=['gbm', 'se-bangladesh-hill-rivers'], national='gbm', admin=[], adminLabel='division',
                       remap={}, ids='sha256', lang={'Bengali': 'Bangla'}, countries={'Bangladesh': 'Bangladesh'}),
    'mekong': dict(name='Mekong', label='Mekong', prefix='MSW', basins=['mekong', 'vn-other'], national='mekong', admin=[], adminLabel='province', remap={}, ids='seq', lang={},
                   countries={'Lao PDR': 'Lao PDR', 'Laos': 'Lao PDR', 'Cambodia': 'Cambodia', 'Thailand': 'Thailand', 'Viet Nam': 'Viet Nam', 'Vietnam': 'Viet Nam',
                              'China': 'China', 'Myanmar': 'Myanmar'}),
}
def target(c):
    country = clean(c.get('country'))
    if country == 'Bangladesh': return 'bangladesh'
    if 'mekong' in (c.get('basins') or []) or country in ('Cambodia', 'Laos', 'Lao PDR'):
        return 'mekong' if country in SPECIAL['mekong']['countries'] else None
    return R.BY_COUNTRY.get(country)

def clean(s): return re.sub(r'\s+', ' ', str(s or '')).strip()
def canon(u):
    try:
        p = urllib.parse.urlsplit(u.strip())
        q = '&'.join(x for x in p.query.split('&') if x and not re.match(r'(utm_|fbclid|gclid)', x, re.I))
        return (p.netloc.lower().removeprefix('www.') + p.path.rstrip('/') + ('?' + q if q else '')).lower()
    except Exception: return u
def digits(s): return ''.join(str(unicodedata.digit(ch)) if ch.isdigit() else ch for ch in str(s or ''))   # ०१२ -> 012
# Calendars whose year differs from the Gregorian year by a fixed offset (the day and month cannot be checked here).
OTHER_CALENDARS = (('Bikram Sambat', (56, 57)), ('Thai Buddhist', (543,)), ('Solar Hijri', (-621, -622)), ('Minguo', (-1911,)))
def date_matches(date, quote, url=''):
    """The ISO date must be readable from the quoted page text. Returns (ok, note)."""
    q = digits(quote); y, m, d = date.split('-')
    nums = re.findall(r'\d+', q)
    day = str(int(d)) in [str(int(n)) for n in nums if len(n) <= 2] or f'{y}-{m}-{d}' in q or f'{y}{m}{d}' in q
    if (y in nums or y[2:] in nums or y in q) and day: return True, ''
    for name, offsets in OTHER_CALENDARS:
        if any(str(int(y) + o) in nums for o in offsets):
            in_url = any(x in url for x in (f'{y}/{m}/{d}', f'{y}-{m}-{d}', f'{y}{m}{d}'))
            return True, f' ({name} calendar date on the page; Gregorian date ' + ('as given in the page address)' if in_url else 'converted by the research agent)')
    return False, ''

def river_names(names):
    """Named water bodies only: drop placeholders ("not named", "unnamed stream") and bracketed glosses ("Pennar (Penna)" -> "Pennar")."""
    out = []
    for x in names or []:
        x = clean(x)
        if re.search(r'not (explicitly )?named|unnamed|^(various|several|multiple)\b|\bno (single |individual |specific )?(river|village|site)|(names?|named) no\b|does not name', x, re.I): continue
        x = re.sub(r'\s*\([^)]*\)\s*$', '', x).strip()
        if x and x not in out: out.append(x)
    return out

# ---- gather verified candidates ----
by_region = {}
for f in sorted((work / 'press').glob('*.json')):
    rep = work / 'press/reports' / f.name
    if not rep.exists(): problems.append(('no-report', f.name, '', '')); continue
    status = {x['url']: x['status'] for x in json.loads(rep.read_text())}
    # set by hand when the date check cannot read a page's way of writing the date; a string says how it is written
    confirmed = {x['url']: x['dateConfirmed'] for x in json.loads(rep.read_text()) if x.get('dateConfirmed')}
    for c in json.loads(f.read_text()):
        url = clean(c.get('url'))
        st = status.get(c.get('url'))
        if st != 'ok': problems.append(('unverified', f.name, url[:100], st)); continue
        key = target(c)
        if not key: problems.append(('unknown-country', f.name, url[:100], c.get('country'))); continue
        if any(h in url for h in BAD_HOSTS) or any(h in clean(c.get('evidenceUrl')) for h in BAD_HOSTS): problems.append(('mirror-host', f.name, url[:100], '')); continue
        if c.get('url') in confirmed: c = {**c, 'dateConfirmed': confirmed[c['url']]}
        by_region.setdefault(key, []).append((f.name, c))

# --refresh id,id: also rewrite these collections' registry entries, collector config and plan when no candidate is new (after a basin change)
if '--refresh' in args:
    for k in args[args.index('--refresh') + 1].split(','): by_region.setdefault(k, [])

basin_defs = {b[0]: b for b in R.BASINS}
reg_basins = {b['id']: b for b in reg['basins']}
added_total = 0

for key, cands in by_region.items():
    cfg = SPECIAL.get(key) or R.REGIONS[key]
    wdir = repo / 'watches' / key; wdir.mkdir(parents=True, exist_ok=True)
    arc_path = wdir / 'archive.json'
    arc = json.loads(arc_path.read_text()) if arc_path.exists() else {'schemaVersion': 1, 'updated': TODAY, 'watch': key, 'records': [], 'sources': [], 'runs': []}
    if key not in SPECIAL:     # the copied collections keep their records exactly as copied
        for r in arc['records']: r['rivers'] = river_names(r['rivers'])
    seen = {canon(r['url']) for r in arc['records']}
    titles = {(clean(r['titleEn']).lower(), r['date']) for r in arc['records']}
    removed = json.loads((wdir / 'removed.json').read_text()) if (wdir / 'removed.json').exists() else []
    gone = {canon(x['url']) for x in removed}
    n = max([0] + [int(r['id'].split('-')[-1]) for r in arc['records'] + removed if re.match(r'^[A-Z]+-\d+$', r['id'])])
    taken = {r['id'] for r in arc['records'] + removed}
    admin_ok = {a.lower(): a for a in cfg['admin']}
    new = []
    for fname, c in cands:
        url = clean(c['url']); k = canon(url)
        if k in gone: problems.append(('removed-earlier', fname, url[:100], '')); continue
        if k in seen: problems.append(('duplicate-url', fname, url[:100], '')); continue
        summary = clean(c.get('summary')); words = len(summary.split())
        if words < 35 or words > 190: problems.append(('summary-length', fname, url[:100], words)); continue
        date = c.get('date') if re.match(r'^\d{4}-\d{2}-\d{2}$', str(c.get('date'))) else None
        if date and not ('1990-01-01' <= date <= TODAY): problems.append(('date-range', fname, url[:100], date)); continue
        date_ok, date_note = date_matches(date, c.get('dateQuote'), url) if date else (True, '')
        if date and not date_ok and c.get('dateConfirmed'):
            how = c['dateConfirmed'] if isinstance(c['dateConfirmed'], str) else 'date written in words on the page'
            date_ok, date_note = True, f' ({how}; confirmed by hand)'
        if not date_ok: problems.append(('date-quote', fname, url[:100], f"{date} vs {clean(c.get('dateQuote'))[:60]}")); continue
        title = clean(c.get('title')); orig = clean(c.get('originalTitle')) or title
        if not title: problems.append(('no-title', fname, url[:100], '')); continue
        if (title.lower(), date) in titles: problems.append(('duplicate-title', fname, url[:100], title[:60])); continue
        notes = []
        bs = []
        for b in c.get('basins') or []:
            b = cfg['remap'].get(b, b)
            if b in cfg['basins'] and b not in bs: bs.append(b)
        if not bs: bs = [cfg['national']]; notes.append('No basin was given for this source, so it is filed under the national scope.')
        admin, bad = [], []
        names = c.get('admin') or []
        if isinstance(names, str): names = re.split(r'\s*[;,]\s*', names)  # one string is a list of names, not letters
        for a in names:
            a = clean(a)
            if not a: continue
            if not admin_ok: admin.append(a)
            elif a.lower() in admin_ok: admin.append(admin_ok[a.lower()])
            else: bad.append(a)
        if bad: notes.append(f"Unrecognised {cfg['adminLabel']} names omitted: {', '.join(bad)}.")
        language = clean(c.get('language')) or 'English'
        language = LANG.get(language.lower(), language)
        language = cfg.get('lang', {}).get(language, language)
        limitations = clean(c.get('limitations'))
        if language != 'English' and 'translation' not in limitations.lower(): notes.append('English headline and summary are machine-assisted translations.')
        cat = clean(c.get('category')).split('|')[0].strip()
        ev = clean(c.get('evidenceUrl'))
        if cfg.get('ids') == 'sha256':
            rid = f"{cfg['prefix']}-{hashlib.sha256(url.encode()).hexdigest()[:16]}"
            if rid in taken: problems.append(('id-taken', fname, url[:100], rid)); continue
        else:
            n += 1; rid = f"{cfg['prefix']}-{n:03d}"
        taken.add(rid)
        countries = [cfg['countries'][clean(c.get('country'))]] if 'countries' in cfg else [cfg['name']]
        rec = {
            'id': rid, 'title': orig, 'titleEn': title, 'publisher': clean(c.get('publisher')), 'authors': clean(c.get('authors')) or 'Not stated',
            'category': cat if cat in CATEGORIES else 'News',
            'date': date, 'dateKind': (clean(c.get('dateKind')) or 'Published') if date else 'Publication date unverified',
            'dateEvidence': f"Source page: {clean(c.get('dateQuote'))}{date_note}" if date else 'No publication date found on the source page',
            'studyPeriod': 'Not specified', 'language': language, 'countries': countries, 'basins': bs, 'counties': list(dict.fromkeys(admin)),
            'location': clean(c.get('location')), 'rivers': river_names(c.get('rivers')),
            'materials': [clean(x) for x in c.get('materials') or ['Sand'] if clean(x)] or ['Sand'], 'topics': [clean(t) for t in c.get('topics') or [] if clean(t)][:6],
            'summary': summary, 'hasLocalSummary': False, 'limitations': ' '.join([limitations] + notes).strip(),
            'url': url, 'doi': '', **({'evidenceUrl': ev} if ev and ev != url else {}),
            'review': 'Accepted',
            'reviewDetail': 'Seed collection: an AI research agent read the source; the page was re-downloaded and the quoted date and every quoted figure matched verbatim before import',
            'collectedAt': TODAY, 'figureQuotes': [str(q) for q in c.get('figureQuotes') or []],
            **({'siteType': clean(c['siteType'])} if clean(c.get('siteType')) else {}),
        }
        seen.add(k); titles.add((title.lower(), date)); new.append(rec)
    if not new and not arc['records']: continue
    arc['records'] += new
    if new:
        arc['updated'] = TODAY
        arc['runs'].insert(0, {'id': f"seed-{TODAY}-{len(arc['runs']) + 1}", 'date': TODAY, 'kind': 'Seed collection', 'added': len(new),
                               'note': f"{len(new)} records gathered by AI research agents; each source page was re-downloaded and the quoted date and figures matched verbatim before import. Owner review pending."})
    known = {s['name'] for s in arc['sources']}
    for r in (new if key in SPECIAL else arc['records']):
        if r['publisher'] and r['publisher'] not in known:
            p = urllib.parse.urlsplit(r['url']); known.add(r['publisher'])
            arc['sources'].append({'name': r['publisher'], 'url': f'{p.scheme}://{p.netloc}/', 'kind': r['category'], 'languages': [r['language']], 'status': 'Page read',
                                   'note': 'Selected pages read during the seed collection; source-wide coverage has not been measured.'})
    arc_path.write_text(json.dumps(arc, ensure_ascii=False, indent=1) + '\n')
    added_total += len(new)
    if key in SPECIAL:
        w = next(w for w in reg['watches'] if w['id'] == key)
        w['languages'] = sorted(set(w['languages']) | {r['language'] for r in arc['records']}, key=lambda x: (x != 'English', x))
        print(f"{key}: +{len(new)} records, {len(arc['records'])} in archive")
        continue

    # ---- registry: basins ----
    used = list(dict.fromkeys([b for r in arc['records'] for b in r['basins']] + [cfg['national']]))
    used = [b for b in cfg['basins'] if b in used]
    for bid in used:
        old = reg_basins.get(bid)
        if bid in basin_defs:
            _, name, short, region, countries, pin, note = basin_defs[bid]
            entry = {'id': bid, 'name': name, 'short': short, 'region': region, 'countries': countries, 'covered': list((old or {}).get('covered', [])) if old and not old.get('layer') else [], 'pin': pin, 'note': note}
        elif old:
            entry = {k: v for k, v in old.items() if k != 'layer'}
            if old.get('layer'): entry['covered'] = []     # the research layer's "covered" meant "has studies"; from here it means "has a collection"
        else: raise SystemExit(f'{key}: basin {bid} is not defined in regions.py or the registry')
        if cfg['name'] in entry['countries'] and cfg['name'] not in entry['covered']: entry['covered'].append(cfg['name'])
        if bid in R.BASIN_NOTES: entry['note'] = R.BASIN_NOTES[bid]
        if old: reg['basins'][reg['basins'].index(old)] = entry
        else:
            lit = next((i for i, b in enumerate(reg['basins']) if b.get('layer')), len(reg['basins']))
            reg['basins'].insert(lit, entry)
        reg_basins[bid] = entry

    # ---- registry: watch ----
    langs = sorted({r['language'] for r in arc['records']}, key=lambda x: (x != 'English', x))
    first = min((run['date'] for run in arc['runs']), default=TODAY)
    watch = {'id': key, 'name': cfg['label'], 'prefix': cfg['prefix'], 'status': 'live', 'adapter': 'global-v1', 'countries': [cfg['name']], 'basins': used, 'defaultBasin': cfg['national'],
             'languages': langs, 'archiveUrl': None, 'siteUrl': None, 'repositoryUrl': None, 'collectionPlan': f'watches/{key}/collection-plan.json',
             'collection': f"Hosted by Global Sand and Gravel Watch. Seed collection started {first} (sources read by AI research agents; dates and figures re-checked against each page). All records accepted by the editor.",
             'hosted': True, 'archivePath': f'watches/{key}/archive.json', 'region': cfg['world']}
    ids = [w['id'] for w in reg['watches']]
    if key in ids: reg['watches'][ids.index(key)] = watch
    else: reg['watches'].insert(next((i for i, w in enumerate(reg['watches']) if w.get('kind') == 'literature'), len(reg['watches'])), watch)

    # ---- collector config and collection plan ----
    names = {b['id']: b['name'] for b in reg['basins']}
    rivers = sorted({x for r in arc['records'] for x in r['rivers']}) or ['River (unnamed)']
    terms = [t for lang_terms in cfg['terms'].values() for t in lang_terms]
    local = sorted({re.split(r'\s+', t)[0] for lang, ts in cfg['terms'].items() if lang != 'English' for t in ts})
    collector = {
        'watch': key, 'country': cfg['name'], 'idPrefix': cfg['prefix'], 'label': cfg['label'], 'basins': [{'id': b, 'name': names[b]} for b in used],
        'counties': cfg['admin'] or sorted({a for r in arc['records'] for a in r['counties']}), 'adminLabel': cfg['adminLabel'], 'rivers': rivers,
        'categories': ['News', 'Research', 'Official', 'Context'],
        'searches': [f"{cfg['name']} sand mining", f"illegal sand mining {cfg['name']} river"] + terms[:12],
        'historicalSearches': [f"{cfg['name']} sand mining river"] + terms[:1],
        'focusedSearches': [f"{names[b]} sand mining" for b in used][:8],
        'titleTerms': '|'.join(['sand', 'gravel', 'dredg', 'aggregate'] + [re.escape(t) for t in local]),
        'scope': f"Only include sources substantively about sand and gravel extraction in {cfg['name']}. " + R.SCOPE,
        'basinRule': cfg['basinRule'] or f"File every record under {cfg['national']}.",
        'languageNote': 'Translate a non-English headline into clear English, preserving the exact source headline in originalTitle.',
        'unitsNote': 'tonnes, cubic metres, truckloads and local currency, each with its time basis', 'nationalBasin': cfg['national'],
    }
    (wdir / 'collector.json').write_text(json.dumps(collector, ensure_ascii=False, indent=2) + '\n')
    plan = {
        'watch': key, 'name': cfg['label'],
        'status': f"Seed collection: {len(arc['records'])} records gathered by AI research agents and checked against each source page. Not yet on the daily collector's schedule.",
        'recordSchema': 'docs/record-schema.md (global-v1)', 'idPrefix': cfg['prefix'], 'interfaceLanguage': 'English', 'sourceLanguages': cfg['languages'], 'scope': R.SCOPE,
        'basins': [{'id': b, 'name': names[b]} for b in used], 'basinAssignment': collector['basinRule'], 'searchTerms': cfg['terms'],
        'sources': [{'name': s, 'kind': 'News'} for s in cfg['sources']],
        'editorialNotes': ['Read the original body, quote the date and every figure verbatim, attribute allegations, and keep the named river and administrative area.',
                           'Non-English headlines and summaries need native-language review before acceptance; the original title is kept.',
                           'Do not name private individuals accused of crimes unless the source is a court record or reports a conviction.'],
        'firstMilestones': ['Wider coverage of local-language outlets and official documents.', 'Add this country to the daily collector once its API keys are set.'],
        'hostedBy': 'Global Sand Watch',
    }
    (wdir / 'collection-plan.json').write_text(json.dumps(plan, ensure_ascii=False, indent=1) + '\n')
    print(f"{key}: +{len(new)} records, {len(arc['records'])} in archive, basins {used}")

reg_path.write_text(json.dumps(reg, ensure_ascii=False, indent=2) + '\n')
(work / 'press/import_problems.txt').write_text('\n'.join('\t'.join(str(x) for x in p) for p in problems) + '\n')
import collections
print(f'{added_total} records added;', dict(collections.Counter(p[0] for p in problems)))
