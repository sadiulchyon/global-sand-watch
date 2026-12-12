"""robots.txt rules for source pages.

A page may be collected only if the rule that applies to Claude-User allows it (user_rule): the robots.txt group
naming Claude-User, or the "*" group when there is none. verify.py enforces this. The only exceptions are the
two public APIs listed in EXEMPT. Run as a script for a report.

Usage: python3 -I tools/press/robots.py OUT.json FILE.json [FILE.json ...]
FILE is a candidate list (agent output) or a watch archive. For every record URL the report says whether Claude-User
is disallowed (userRule: the group that does it), which named Claude agents are disallowed by a group naming them,
and whether the general "*" group disallows it.
Matching follows RFC 9309: the longest matching rule wins, and allow wins a tie. A robots.txt that cannot be
read is reported as unknown.
"""
import sys, json, re, urllib.request, urllib.parse, gzip
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

AGENTS = ('claude-user', 'claudebot', 'claude-searchbot', 'claude-web', 'anthropic-ai')
# Identify honestly as the agent whose robots.txt rules we follow (owner decision, 12 December 2026).
UA = 'Mozilla/5.0 (compatible; Claude-User/1.0)'

# Approved by the owner on 2026-12-05: two APIs that their operators publish for programmatic use, although the
# host's robots.txt closes them to crawlers. Only these exact endpoints; nothing else on either host is exempt.
# NCBI asks for no more than three requests a second without an API key.
def exempt(url):
    """True for the PubMed abstract endpoint of NCBI E-utilities and for the HAL search API."""
    p = urllib.parse.urlsplit(url)
    if p.scheme != 'https': return False
    if p.netloc == 'eutils.ncbi.nlm.nih.gov': return p.path == '/entrez/eutils/efetch.fcgi' and urllib.parse.parse_qs(p.query).get('db') == ['pubmed']
    return p.netloc == 'api.archives-ouvertes.fr' and p.path == '/search/'

def parse(text):
    groups, agents, rules, in_rules = {}, [], [], False
    for line in text.lstrip('\ufeff').splitlines():
        line = line.split('#', 1)[0].strip()
        if ':' not in line: continue
        key, value = (x.strip() for x in line.split(':', 1)); key = key.lower()
        if key == 'user-agent':
            if in_rules: agents, rules, in_rules = [], [], False
            agents.append(value.lower()); groups.setdefault(value.lower(), [])
        elif key in ('allow', 'disallow') and agents:
            in_rules = True
            if value:
                for a in agents: groups[a].append((key == 'allow', value))
    return groups

def blocked(rules, path):
    best = (-1, True)
    for allow, pattern in rules:
        rx = re.escape(pattern).replace(r'\*', '.*')
        if rx.endswith(r'\$'): rx = rx[:-2] + '$'
        if re.match(rx, path):
            if len(pattern) > best[0] or (len(pattern) == best[0] and allow): best = (len(pattern), allow)
    return not best[1]

def user_rule(groups, path):
    """Name of the group that disallows this path to Claude-User ("claude-user", or "*" when no group names it), else None."""
    name = 'claude-user' if 'claude-user' in groups else '*'
    return name if blocked(groups.get(name, []), path) else None

def split(url):
    p = urllib.parse.urlsplit(url)
    return f'{p.scheme}://{p.netloc}', (p.path or '/') + ('?' + p.query if p.query else '')

def fetch(origin):
    try:
        with urllib.request.urlopen(urllib.request.Request(origin + '/robots.txt', headers={'User-Agent': UA}), timeout=20) as r:
            data = r.read(600000)
        if data[:2] == b'\x1f\x8b': data = gzip.decompress(data)
        text = data.decode('utf-8', 'ignore')
        return origin, None if text.lstrip()[:1] == '<' else parse(text)
    except urllib.error.HTTPError as e:
        return origin, {} if e.code in (404, 410) else None
    except Exception:
        return origin, None

def records(path):
    d = json.loads(Path(path).read_text())
    return d['records'] if isinstance(d, dict) else d

if __name__ == '__main__':
    out, files = sys.argv[1], sys.argv[2:]
    items = [(f, r) for f in files for r in records(f)]
    def target(r): return r.get('evidenceUrl') or r['url']
    def origin(u): p = urllib.parse.urlsplit(u); return f'{p.scheme}://{p.netloc}'
    with ThreadPoolExecutor(16) as pool: robots = dict(pool.map(fetch, sorted({origin(target(r)) for _, r in items})))
    report = []
    for f, r in items:
        u = target(r); p = urllib.parse.urlsplit(u); path = (p.path or '/') + ('?' + p.query if p.query else '')
        g = robots[origin(u)]
        entry = {'file': f, 'url': r['url'], 'host': p.netloc.lower().removeprefix('www.'), 'unknown': g is None, 'userRule': None, 'agents': [], 'general': False}
        if exempt(u): entry['exempt'] = True
        if g:
            entry['userRule'] = None if exempt(u) else user_rule(g, path)
            entry['agents'] = [a for a in AGENTS if a in g and blocked(g[a], path)]
            entry['general'] = blocked(g.get('*', []), path)
        report.append(entry)
    Path(out).write_text(json.dumps(report, ensure_ascii=False, indent=1))
    closed = [e for e in report if e['userRule']]
    print(f"{len(report)} pages; closed to Claude-User (to be left out): {len(closed)}, of which through the \"*\" group: {sum(e['userRule'] == '*' for e in closed)}")
    for e in closed: print(f"  {e['userRule']:11s} {e['url']}")
    hit = [e for e in report if e['agents']]
    print(f"{len(report)} pages, {len({e['host'] for e in report})} publishers; disallowed for a named Claude agent: {len(hit)} pages from {len({e['host'] for e in hit})} publishers")
    print(f"of which disallowed for claude-user: {sum('claude-user' in e['agents'] for e in hit)}; disallowed by the general group only: {sum(e['general'] and not e['agents'] for e in report)}; robots.txt unreadable: {sum(e['unknown'] for e in report)}")
