"""List the addresses already collected, removed or proposed, so research agents do not read them again.

Usage: python3 -I tools/press/known_urls.py REPO WORKDIR      (writes WORKDIR/press/existing-urls.txt)
"""
import sys, json
from pathlib import Path
repo, work = Path(sys.argv[1]), Path(sys.argv[2])
sys.path.insert(0, str(repo / 'scripts'))
from archive_data import read_archive
urls = {r.get('url') for r in read_archive(repo)['records']}
for f in repo.glob('watches/*/removed.json'): urls |= {x['url'] for x in json.loads(f.read_text())}
for f in list((work / 'press').glob('*.json')) + list((work / 'press/held').glob('*.json')):
    d = json.loads(f.read_text())
    if isinstance(d, list): urls |= {c.get('url') for c in d if isinstance(c, dict)}
out = work / 'press/existing-urls.txt'; out.parent.mkdir(parents=True, exist_ok=True)
out.write_text('\n'.join(sorted(u for u in urls if u)) + '\n')
print(len([u for u in urls if u]), 'addresses written to', out)
