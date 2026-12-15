"""GSGW acronym as plain glyph outlines in one colour (owner, 15 December 2026: keep the acronym's colour restrained)."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from glyph import glyph

FONT = '/usr/share/fonts/opentype/inter/InterDisplay-Bold.otf'

def wordmark(text='GSGW', color='#1f5652', height=100, tracking=.06, font=FONT):
    x, parts, H = 0.0, [], 0
    for ch in text:
        m, d = glyph(ch, font, height)
        parts.append(f'<path transform="translate({x:.1f} 0)" d="{d}"/>')
        x += m.shape[1] + height * tracking
        H = max(H, m.shape[0])
    w = x - height * tracking
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:.0f} {H}"><g fill="{color}">{"".join(parts)}</g></svg>'

if __name__ == '__main__':
    out = sys.argv[1]
    color = sys.argv[2] if len(sys.argv) > 2 else '#1f5652'
    open(out, 'w').write(wordmark(color=color))
