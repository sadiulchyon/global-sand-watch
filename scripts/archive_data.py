"""Read the archive, which is kept in parts (see public/archive-parts.js).

    sys.path.insert(0, str(repo / 'scripts')); from archive_data import read_archive
Where there is no index (a scratch copy holding a few records), public/data/archive.json is read instead.
"""
import json
from pathlib import Path


def read_archive(repo):
    data = Path(repo) / 'public/data'
    if not (data / 'archive-index.json').exists():
        return json.loads((data / 'archive.json').read_text(encoding='utf-8'))
    index = json.loads((data / 'archive-index.json').read_text(encoding='utf-8'))
    records = [r for p in index.pop('parts') for r in json.loads((data / p['file']).read_text(encoding='utf-8'))]
    records.sort(key=lambda r: r['gid'])
    records.sort(key=lambda r: r['date'] or '', reverse=True)
    return {**index, 'records': records}
