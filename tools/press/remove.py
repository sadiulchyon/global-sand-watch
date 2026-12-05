"""Remove records from hosted archives and remember them, so that no importer or collector adds them again.

Usage: python3 -I tools/press/remove.py REPO LIST.json "reason" [--date YYYY-MM-DD]

LIST.json is [{"watch": "uganda", "id": "UGA-001"}, ...]. For each watch the records leave watches/<watch>/archive.json;
id, URL, date and reason go to watches/<watch>/removed.json (ids are never reused); source-registry entries of publishers
with no record left are dropped; and the run history notes the removal. Run scripts/sync.mjs afterwards.
"""
import sys, json, datetime, collections
from pathlib import Path

repo, wanted, reason = Path(sys.argv[1]), json.loads(Path(sys.argv[2]).read_text()), sys.argv[3]
day = sys.argv[sys.argv.index('--date') + 1] if '--date' in sys.argv else datetime.date.today().isoformat()
by_watch = collections.defaultdict(set)
for x in wanted: by_watch[x['watch']].add(x['id'])
for watch, ids in sorted(by_watch.items()):
    wdir = repo / 'watches' / watch
    path = wdir / 'archive.json'; text = path.read_text(); arc = json.loads(text)
    out = [r for r in arc['records'] if r['id'] in ids]
    missing = ids - {r['id'] for r in out}
    if missing: raise SystemExit(f'{watch}: no such record {sorted(missing)}')
    arc['records'] = [r for r in arc['records'] if r['id'] not in ids]
    left = {r['publisher'] for r in arc['records']}
    arc['sources'] = [s for s in arc['sources'] if s['name'] not in {r['publisher'] for r in out} - left]
    arc['runs'].insert(0, {'id': f"removal-{day}-{len(arc['runs']) + 1}", 'date': day, 'kind': 'Removal', 'added': 0, 'removed': len(out), 'note': f'{len(out)} records removed: {reason}'})
    arc['updated'] = day
    path.write_text(json.dumps(arc, ensure_ascii=False, indent=1 if text.startswith('{\n "') else 2) + '\n')
    log = wdir / 'removed.json'
    old = json.loads(log.read_text()) if log.exists() else []
    log.write_text(json.dumps(old + [{'id': r['id'], 'url': r['url'], 'date': day, 'reason': reason} for r in out], ensure_ascii=False, indent=1) + '\n')
    print(f"{watch}: removed {len(out)}, {len(arc['records'])} left")
