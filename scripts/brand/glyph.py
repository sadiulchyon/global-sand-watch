import numpy as np
from PIL import Image, ImageDraw
from fontTools.ttLib import TTFont
from fontTools.pens.basePen import BasePen

class Collect(BasePen):
    def __init__(self, gs):
        super().__init__(gs); self.contours = []; self.cur = []; self.d = []
    def _moveTo(self, p):
        self.cur = [p]; self.d.append(('M', [p]))
    def _lineTo(self, p):
        self.cur.append(p); self.d.append(('L', [p]))
    def _curveToOne(self, p1, p2, p3):
        p0 = self.cur[-1]
        for t in np.linspace(0, 1, 12)[1:]:
            u = 1 - t
            self.cur.append((u**3*p0[0]+3*u*u*t*p1[0]+3*u*t*t*p2[0]+t**3*p3[0], u**3*p0[1]+3*u*u*t*p1[1]+3*u*t*t*p2[1]+t**3*p3[1]))
        self.d.append(('C', [p1, p2, p3]))
    def _qCurveToOne(self, p1, p2):
        p0 = self.cur[-1]
        for t in np.linspace(0, 1, 10)[1:]:
            u = 1 - t
            self.cur.append((u*u*p0[0]+2*u*t*p1[0]+t*t*p2[0], u*u*p0[1]+2*u*t*p1[1]+t*t*p2[1]))
        self.d.append(('Q', [p1, p2]))
    def _closePath(self):
        self.contours.append(self.cur); self.d.append(('Z', []))
    _endPath = _closePath

_fonts = {}
def glyph(ch, path, height=520):
    """Return (mask, svg_path_d) for one character, cap height = height px, top-left origin."""
    f = _fonts.setdefault(path, TTFont(path))
    gs = f.getGlyphSet(); cmap = f.getBestCmap()
    name = cmap[ord(ch)]
    pen = Collect(gs); gs[name].draw(pen)
    cap = getattr(f['OS/2'], 'sCapHeight', 0) or f['head'].unitsPerEm * .7
    pts = np.array([p for c in pen.contours for p in c])
    xmin, ymin, xmax, ymax = pts[:, 0].min(), pts[:, 1].min(), pts[:, 0].max(), pts[:, 1].max()
    s = height / cap
    tx = lambda p: ((p[0] - xmin) * s, (ymax - p[1]) * s)
    W, H = int(np.ceil((xmax - xmin) * s)) + 1, int(np.ceil((ymax - ymin) * s)) + 1
    acc = np.zeros((H, W), bool)
    for c in pen.contours:
        im = Image.new('1', (W, H), 0); ImageDraw.Draw(im).polygon([tx(p) for p in c], fill=1)
        acc ^= np.array(im)
    d = ''
    for op, ps in pen.d:
        d += op + ' '.join(f'{tx(p)[0]:.1f} {tx(p)[1]:.1f}' for p in ps)
    return acc, d
