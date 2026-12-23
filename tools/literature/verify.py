"""Verify candidate records: fetch each evidence URL, extract text, check dateQuote and figureQuotes verbatim.
Usage: python3 -I verify.py candidates.json [more.json ...] --pages DIR --out report.json
Each candidate is checked against c['evidenceUrl'] (or c['url']). Statuses: ok | quote | unbacked | thin | fetch | paywall | robots.
robots: the publisher's robots.txt disallows the page (or the address it redirects to) for Claude-User, so it is
not read and is left out (see tools/press/robots.py, which also names the two public APIs the owner has exempted).
paywall: the page's own metadata says the article is not free to read (schema.org isAccessibleForFree: false),
so it is left out even when the text is present in the page source.
"""
import sys, json, re, html, gzip, hashlib, subprocess, unicodedata, urllib.request, urllib.parse, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'press'))
import robots as R
args = sys.argv[1:]
pages = Path(args[args.index('--pages') + 1]); out = Path(args[args.index('--out') + 1]); pages.mkdir(parents=True, exist_ok=True)
skip = {args[args.index('--pages') + 1], args[args.index('--out') + 1]}
files = [a for a in args if a.endswith('.json') and a not in skip]
SWIFT = str(Path(__file__).with_name('pdftext.swift'))
UA = R.UA   # Claude-User, the agent whose robots.txt rules apply
LAST = {}   # host -> time of the last request, for 1-second pacing

def pace(url):
    h = urllib.parse.urlsplit(url).netloc.lower()
    wait = LAST.get(h, 0) + 1.0 - time.time()
    if wait > 0: time.sleep(wait)
    LAST[h] = time.time()

def norm(s):
    s = unicodedata.normalize('NFKC', html.unescape(s or ''))
    for a, b in (('’', "'"), ('‘', "'"), ('“', '"'), ('”', '"'), ('–', '-'), ('—', '-'), ('‐', '-'), ('‑', '-'), ('\xa0', ' '), ('​', '')): s = s.replace(a, b)
    s = re.sub(r'(\w)-\s*\n\s*(\w)', r'\1\2', s)
    s = re.sub(r'\s+', ' ', s)
    s = re.sub(r'\s+([.,;:!?)])', r'\1', s)
    return s.replace('-', '').strip().lower()

def json_text(raw):
    chunks = re.findall(r'(?is)<script[^>]*>(.*?)</script>', raw)
    t = ' '.join(chunks)
    t = re.sub(r'\\u([0-9a-fA-F]{4})', lambda m: chr(int(m.group(1), 16)), t)
    t = t.encode('utf-16', 'surrogatepass').decode('utf-16', 'replace')   # join escaped surrogate pairs; drop unpaired ones
    t = t.replace('\\n', ' ').replace('\\"', '"').replace('\\/', '/').replace('\\t', ' ')
    return re.sub(r'(?s)<[^>]+>', ' ', t)

def html_text(raw):
    extra = json_text(raw)
    body = re.sub(r'(?is)<(script|style|noscript)[^>]*>.*?</\1>', ' ', raw)
    meta = ' '.join(re.findall(r'(?i)<meta[^>]+content="([^"]*)"', raw))
    times = ' '.join(re.findall(r'(?i)datetime="([^"]*)"', raw))
    return re.sub(r'(?s)<[^>]+>', ' ', body) + ' ' + meta + ' ' + times + ' ' + extra

def api_text(raw):
    # Crossref / OpenAlex JSON: flatten strings, rebuild OpenAlex inverted abstracts, expose date-parts as ISO strings.
    try: d = json.loads(raw)
    except Exception: return raw
    parts = []
    def walk(x, key=''):
        if isinstance(x, dict):
            if key == 'abstract_inverted_index' and x:
                n = max(max(v) for v in x.values()) + 1; w = [''] * n
                for wd, pos in x.items():
                    for p in pos: w[p] = wd
                parts.append(' '.join(w)); return
            if 'date-parts' in x:
                try:
                    p = [str(v) for v in x['date-parts'][0] if v]; parts.append('-'.join([p[0]] + [v.zfill(2) for v in p[1:]]))
                except Exception: pass
            for k, v in x.items(): walk(v, k)
        elif isinstance(x, list):
            for v in x: walk(v, key)
        elif x is not None: parts.append(re.sub(r'(?s)<[^>]+>', ' ', str(x)))
    walk(d); return ' '.join(parts)

def cache_key(url): return hashlib.sha256(url.encode()).hexdigest()[:16]

def decode(data, ctype):
    """UTF-8 first; otherwise the charset the server or page declares (GBK, Big5, Thai, Greek and Latin pages)."""
    try: return data.decode('utf-8')
    except UnicodeDecodeError: pass
    m = re.search(r'charset=["\']?\s*([\w-]+)', ctype, re.I) or re.search(r'charset=["\']?\s*([\w-]+)', data[:5000].decode('ascii', 'ignore'), re.I)
    name = m.group(1).lower() if m else 'cp1252'   # undeclared and not UTF-8: browsers assume windows-1252 (planalto.gov.br)
    name = {'gb2312': 'gb18030', 'gbk': 'gb18030', 'big5': 'cp950', 'tis-620': 'cp874', 'windows-874': 'cp874', 'iso-8859-1': 'cp1252'}.get(name, name)
    try: return data.decode(name, 'ignore')
    except LookupError: return data.decode('utf-8', 'ignore')

class Disallowed(Exception): pass

ROBOTS = {}
def robots_for(url):
    origin, path = R.split(url)
    if origin not in ROBOTS: ROBOTS[origin] = R.fetch(origin)[1]
    g = ROBOTS[origin]
    return g, path

def closed(url):
    """Raise Disallowed if robots.txt closes the page to Claude-User; return True if robots.txt could not be read."""
    if R.exempt(url): return False
    g, path = robots_for(url)
    rule = R.user_rule(g, path) if g else None
    if rule: raise Disallowed(f'robots.txt "{rule}" group disallows {url}')
    return g is None

def fetch(url):
    key = cache_key(url)
    for ext in ('.txt',):
        c = pages / (key + ext)
        if c.exists(): return c.read_text(errors='ignore')
    last = None
    if R.exempt(url): time.sleep(0.5)   # stay well inside the APIs' request limits
    for attempt in range(2):
        pace(url)
        try:
            req = urllib.request.Request(url if url.isascii() else urllib.parse.quote(url, safe=":/?&=#%+,;@!$'()*[]~"), headers={'User-Agent': UA, 'Accept': 'text/html,application/pdf,application/json;q=0.9,*/*;q=0.8', 'Accept-Language': 'en'})
            with urllib.request.urlopen(req, timeout=90) as r:
                if r.geturl() != req.full_url: closed(r.geturl())
                data = r.read(); ctype = r.headers.get('Content-Type', '')
            break
        except Disallowed: raise
        except Exception as e:
            last = e; time.sleep(3)
    else:
        raise last
    if data[:2] == b'\x1f\x8b': data = gzip.decompress(data)   # some servers compress without being asked
    if data[:5] == b'%PDF-' or 'pdf' in ctype.lower():
        f = pages / (key + '.pdf'); f.write_bytes(data)
        text = subprocess.run(['swift', SWIFT, str(f)], capture_output=True, timeout=300).stdout.decode('utf8', 'ignore')
    else:
        raw = decode(data, ctype)
        # JSON APIs: keep the raw text too, so a quote copied from the raw response still matches.
        text = api_text(raw) + ' ' + raw if ('json' in ctype.lower() or raw.lstrip()[:1] in '{[') else html_text(raw)
        free = re.search(r'isAccessibleForFree["\']?\s*[:=]\s*["\']?(false|true)', raw, re.I)
        if free and free.group(1).lower() == 'false': (pages / (key + '.paywall')).write_text(url)
    (pages / (key + '.txt')).write_text(text)
    return text

report = []; counts = {}
for f in files:
    for c in json.loads(Path(f).read_text()):
        ev = c.get('evidenceUrl') or c['url']
        entry = {'url': c['url'], 'evidenceUrl': ev, 'file': f}
        try:
            if any([closed(u) for u in dict.fromkeys([c['url'], ev])]): entry['robotsUnknown'] = True
            t = norm(fetch(ev))
            tight = re.sub(r'\s', '', t)   # raw JSON may be spaced differently from the quote
            missing = [q for q in ([c.get('dateQuote')] if c.get('date') else []) + list(c.get('figureQuotes') or []) if q and norm(q) not in t and not ('":' in q and re.sub(r'\s', '', norm(q)) in tight)]
            nums = set(re.findall(r'\d[\d,.]*\d|\d', c.get('summary', '')))
            quoted = ' '.join(list(c.get('figureQuotes') or []) + [c.get('dateQuote') or '', c.get('title') or '', c.get('originalTitle') or ''])
            quoted = ''.join(str(int(ch)) if ch.isdecimal() else ch for ch in quoted)   # Bengali, Devanagari and other local digits
            unbacked = sorted(n for n in nums if n.rstrip('.,') not in quoted and n.replace(',', '') not in quoted.replace(',', ''))
            if (pages / (cache_key(ev) + '.paywall')).exists(): entry['status'] = 'paywall'
            elif len(t) < 400: entry.update(status='thin', chars=len(t))
            elif missing: entry.update(status='quote', missing=missing[:4])
            elif unbacked: entry.update(status='unbacked', numbers=unbacked[:8])
            else: entry['status'] = 'ok'
        except Disallowed as e:
            entry.update(status='robots', rule=str(e)[:200])
        except Exception as e:
            entry.update(status='fetch', error=str(e)[:160])
        counts[entry['status']] = counts.get(entry['status'], 0) + 1
        report.append(entry)
        print(f"{entry['status']:9s}", c['url'][:110], flush=True)
out.write_text(json.dumps(report, ensure_ascii=False, indent=1))
print(counts)
