"""Citation counts for the research papers, from OpenAlex (api.openalex.org).

Usage: python3 -I tools/literature/citations.py REPO
Reads watches/literature/archive.json and writes lenses/citations.json.
Google Scholar has no public API and its robots.txt closes it to automated use, so
OpenAlex's cited_by_count is used instead. Standard library only.
"""
import datetime
import json
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

API = 'https://api.openalex.org/works'
UA = 'global-sand-watch-research/1.0'
BATCH = 40


def fetch(dois):
    query = urllib.parse.urlencode({
        'filter': 'doi:' + '|'.join(dois),
        'per-page': 50,
        'select': 'doi,cited_by_count,id,display_name,publication_year',
    }, safe=':|/')
    req = urllib.request.Request(f'{API}?{query}', headers={'User-Agent': UA})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=60) as res:
                return json.load(res)['results']
        except Exception as err:  # retry network errors with backoff
            if attempt == 3:
                raise
            print('retry', err, file=sys.stderr)
            time.sleep(2 ** attempt)


def main(repo):
    repo = Path(repo)
    data = json.loads((repo / 'watches/literature/archive.json').read_text())
    records = data if isinstance(data, list) else data['records']
    wanted = {}
    for r in records:
        doi = (r.get('doi') or '').strip().lower()
        if doi.startswith('https://doi.org/'):
            doi = doi[16:]
        if doi:
            wanted.setdefault(doi, []).append(r['id'])
    found = {}
    dois = sorted(wanted)
    for i in range(0, len(dois), BATCH):
        for w in fetch(dois[i:i + BATCH]):
            key = (w.get('doi') or '').lower().replace('https://doi.org/', '')
            found[key] = w
        time.sleep(0.2)
    counts, missing = {}, []
    for doi, ids in wanted.items():
        w = found.get(doi)
        for rid in ids:
            if not w:
                missing.append(rid)
                continue
            counts[rid] = {'doi': doi, 'openalex': w['id'], 'citedBy': w['cited_by_count'], 'title': w['display_name'], 'year': w.get('publication_year')}
    out = {
        'source': 'OpenAlex (api.openalex.org), cited_by_count',
        'retrieved': datetime.date.today().isoformat(),
        'counts': dict(sorted(counts.items())),
        'missing': sorted(missing),
    }
    (repo / 'lenses/citations.json').write_text(json.dumps(out, indent=1, ensure_ascii=False) + '\n')
    print(f'{len(wanted)} DOIs, {len(counts)} records matched, {len(missing)} missing')


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else '.')
