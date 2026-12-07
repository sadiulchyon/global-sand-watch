"""Validate policy/countries/*.json against policy/framework.json and docs/policy-schema.md.
Usage: python3 -I tools/policy/check.py [REPO]
"""
import sys, json, re
from pathlib import Path
repo = Path(sys.argv[1] if len(sys.argv) > 1 else '.')
fw = json.loads((repo / 'policy/framework.json').read_text())
dims = [d['id'] for d in fw['dimensions']]; statuses = set(fw['cellStatus'])
wj = json.loads((repo / 'public/watches.json').read_text())
watches = {w['id'] for w in (wj.get('watches', wj) if isinstance(wj, dict) else wj)}
# Native decimal digits (superscripts such as m³ are left alone) (Bengali, Devanagari, Thai, Khmer, Lao, Myanmar, Arabic-Indic...) compare as ASCII.
def ascii_digits(t): return ''.join(str(int(ch)) if ch.isdecimal() and not ch.isascii() else ch for ch in t)
errors = []; seen_sids = set()
def err(f, m): errors.append(f'{f.name}: {m}')
for f in sorted((repo / 'policy/countries').glob('*.json')):
    d = json.loads(f.read_text())
    if d.get('schemaVersion') != 1: err(f, 'schemaVersion must be 1')
    if d.get('watch') and d['watch'] not in watches: err(f, f"unknown watch {d['watch']}")
    sids = {}
    for r in d.get('retiredSids', []):
        if r.get('sid') in seen_sids: err(f, f"duplicate sid {r.get('sid')}")
        seen_sids.add(r.get('sid'))
    for s in d.get('sources', []):
        sid = s.get('sid', '')
        if not re.fullmatch(r'[A-Z]{3}-P\d{2,3}', sid): err(f, f'bad sid {sid!r}')
        if sid in seen_sids: err(f, f'duplicate sid {sid}')
        seen_sids.add(sid); sids[sid] = s
        for k in ('title', 'issuer', 'docType', 'url', 'status', 'language'):
            if not s.get(k): err(f, f'{sid}: missing {k}')
        if s.get('date') and not s.get('dateQuote'): err(f, f'{sid}: date without dateQuote')
        if s.get('date') and not re.fullmatch(r'\d{4}(-\d{2}){0,2}', s['date']): err(f, f'{sid}: bad date')
    cells = d.get('cells', {})
    for k in cells:
        if k not in dims: err(f, f'unknown dimension {k}')
    for k in dims:
        c = cells.get(k)
        if c is None: err(f, f'missing dimension {k}'); continue
        st = c.get('status')
        if st not in statuses: err(f, f'{k}: bad status {st!r}'); continue
        provs = c.get('provisions', [])
        if st == 'unknown':
            if c.get('summary', "I don't know.").strip() != "I don't know.": err(f, f"{k}: unknown cell summary must be \"I don't know.\"")
            continue
        if not c.get('summary'): err(f, f'{k}: missing summary')
        if st in ('documented', 'partial') and not provs: err(f, f'{k}: {st} needs provisions')
        quotes = ascii_digits(' '.join(p.get('quote', '') for p in provs))
        for n in re.findall(r'\d[\d,.]*\d|\d', c.get('summary', '')):
            n = n.rstrip('.,')
            if n not in quotes and n.replace(',', '') not in quotes.replace(',', ''):
                err(f, f'{k}: figure {n} in summary is in no quote')
        for p in provs:
            if p.get('sid') not in sids: err(f, f"{k}: provision cites unknown sid {p.get('sid')}")
            if not p.get('quote') or not p.get('point'): err(f, f'{k}: provision needs quote and point')
            if sids.get(p.get('sid'), {}).get('language', 'English') != 'English' and not p.get('translation'):
                err(f, f"{k}: {p.get('sid')} quote needs a translation")
print('\n'.join(errors) if errors else f'policy ok: {len(list((repo / "policy/countries").glob("*.json")))} countries')
sys.exit(1 if errors else 0)
