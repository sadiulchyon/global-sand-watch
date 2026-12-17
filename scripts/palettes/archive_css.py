"""The archive page's chrome (header, filters, side panel, record list) through the palette roles.

Reads public/atlas.css (the Teal archive styles) and returns every declaration that carries a fixed
colour, rewritten to the roles set in palettes.css and scoped to :root[data-site-colors], so that it
outranks both atlas.css and atlas-alluvium.css. The map itself (sea, land, country shading, outlines,
dots and rings) keeps its own Teal or Sand colours: those rules are left out.
"""
import os, re
from color import to_oklch

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, '..', '..', 'public', 'atlas.css')
MAP = re.compile(r'\.cmap|\.lands|\.worldmap|graticule|\.legend i|\.zero-fill|\.site\b|\.sites|\.noplace|\.basin-mark|\.mk-|\bpath\b|map-stage|\.labels|\.river-recs|\.rrec|\.pin\b|\si(?=[\s,:.\[]|$)')
HEX = re.compile(r'#[0-9a-fA-F]{3,8}\b')
# Lightness of the roles in atlas.css, from light to dark.
ANCH = [('paper', .994), ('page', .968), ('wash', .925), ('rule', .80), ('dim-t', .49), ('copy', .44), ('ink', .29)]

def neutral(L):
    if L >= ANCH[0][1]: return 'var(--paper)'
    if L <= ANCH[-1][1]: return 'var(--ink)'
    for (a, la), (b, lb) in zip(ANCH, ANCH[1:]):
        if lb <= L <= la:
            p = round((L - lb) / (la - lb) * 100)
            if p >= 93: return f'var(--{a})'
            if p <= 7: return f'var(--{b})'
            return f'color-mix(in oklab, var(--{a}) {p}%, var(--{b}))'

def token(hex6):
    L, C, h = to_oklch(hex6)
    if C > .05 and L < .62:          # teal or rust ink, buttons and bars: the palette's accent
        if L < .40: return f'color-mix(in oklab, var(--accent) {round((L - .25) / .15 * 100)}%, var(--ink))'
        return 'var(--accent)'
    if C > .05 and L < .85:          # mid tints
        return f'color-mix(in oklab, var(--accent) {round((.95 - L) / .5 * 100)}%, var(--paper))'
    return neutral(L)

def colour(raw, shadow):
    h = raw[1:].lower()
    if len(h) in (3, 4): h = ''.join(c * 2 for c in h)
    base = 'var(--shadow)' if shadow else token('#' + h[:6])
    alpha = int(h[6:8], 16) / 255 if len(h) == 8 else 1
    return base if alpha == 1 else f'color-mix(in srgb, {base} {round(alpha * 100)}%, transparent)'

def split(sel):
    parts, depth, cur = [], 0, ''
    for ch in sel:
        depth += (ch == '(') - (ch == ')')
        if ch == ',' and depth == 0: parts.append(cur); cur = ''
        else: cur += ch
    return parts + [cur]

def scope(sel):
    out = []
    for s in split(sel):
        s = s.strip()
        if s.startswith('html:has('): out.append(':root[data-site-colors]' + s[4:])
        else: out.append(':root[data-site-colors] ' + s)
    return ', '.join(out)

def rule(sel, body):
    if MAP.search(sel) or sel.startswith('html:has(.archive)'): return ''
    decls = []
    for d in body.split(';'):
        if ':' not in d: continue
        prop, val = (x.strip() for x in d.split(':', 1))
        if prop.startswith('--') or not (HEX.search(val) or re.search(r'\bwhite\b', val)): continue
        if prop == 'white-space': continue
        val = HEX.sub(lambda m: colour(m.group(0), 'shadow' in prop), val)
        val = re.sub(r'\bwhite\b', 'var(--paper)', val)
        decls.append(f'{prop}: {val}')
    return f'{scope(sel)} {{ {"; ".join(decls)}; }}\n' if decls else ''

def build():
    css = re.sub(r'/\*.*?\*/', '', open(SRC).read(), flags=re.S)
    out, i = [], 0
    for m in re.finditer(r'(@media[^{]*)\{((?:[^{}]*\{[^{}]*\})*)\s*\}|([^{}@]+)\{([^{}]*)\}', css):
        if m.group(1):
            inner = ''.join(rule(s.strip(), b) for s, b in re.findall(r'([^{}]+)\{([^{}]*)\}', m.group(2)))
            if inner: out.append(f'{m.group(1).strip()} {{\n{inner}}}\n')
        else:
            out.append(rule(m.group(3).strip(), m.group(4)))
    return ''.join(out)
