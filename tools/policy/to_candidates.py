"""Turn every provision of a policy country file into a candidate for tools/literature/verify.py.
Usage: python3 -I tools/policy/to_candidates.py policy/countries/X.json OUT.json
One candidate per source: its quotes become figureQuotes, its dateQuote is checked, and the point
texts become the summary, so every figure in a point must be in that source's quotes. Quotes in native
digits (Bengali, Devanagari, Thai...) are also given to the checker in ASCII digits, inside originalTitle,
so a point can state the figure in ASCII; the quotes themselves are checked against the page unchanged.
"""
import sys, json
from pathlib import Path
d = json.loads(Path(sys.argv[1]).read_text())
by = {s['sid']: dict(s, quotes=[], points=[]) for s in d['sources']}
for dim, c in d['cells'].items():
    for p in c.get('provisions', []):
        s = by[p['sid']]; s['quotes'].append(p['quote']); s['points'].append(p['point'])
def ascii_digits(t): return ''.join(str(int(ch)) if ch.isdecimal() and not ch.isascii() else ch for ch in t)
out = []
for s in by.values():
    if not s['quotes'] and not s.get('date'): continue
    out.append({'sid': s['sid'], 'url': s['url'], **({'evidenceUrl': s['evidenceUrl']} if s.get('evidenceUrl') else {}),
                'title': s['title'], 'originalTitle': (s.get('originalTitle', '') + ' ' + ascii_digits(' '.join(s['quotes']))).strip(), 'date': s.get('date'),
                'dateQuote': s.get('dateQuote', ''), 'figureQuotes': s['quotes'], 'summary': ' '.join(s['points'])})
Path(sys.argv[2]).parent.mkdir(parents=True, exist_ok=True)
Path(sys.argv[2]).write_text(json.dumps(out, ensure_ascii=False, indent=1))
print(f"{len(out)} sources, {sum(len(c['figureQuotes']) for c in out)} quotes -> {sys.argv[2]}")
