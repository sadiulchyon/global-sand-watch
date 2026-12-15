# Logo (GSGW)

Global Sand and Gravel Watch (name chosen by J. Best, passed on by the owner, 15 December 2026).

- `public/assets/mark.svg`: river emblem, shown first in the header and used as the favicon (owner asked for a river shape in alluvium and gravel colours). A meandering channel across a sandy floodplain, with a gravel point bar on the upper bend and a sand bar on the lower one. Drawn by `river_icon.py` (`python3 -I scripts/brand/river_icon.py public/assets/mark.svg 1.5`; the last number coarsens the grains for small sizes). Hidden under 380 px wide so the menu fits.
- `public/assets/logo-gsgw.svg`: the acronym, GSGW in Inter Display Bold in one plain colour (owner: do not overdo the acronym's colour). Drawn by `python3 -I scripts/brand/wordmark.py public/assets/logo-gsgw.svg`.
- `compose.py`, `grains.py`: the grain-letter marks (S in sand, G in gravel, W in water) used for a few hours on 15 December 2026 as "Sand & Gravel Watch". Kept as design options only: `python3 -I scripts/brand/compose.py /tmp/marks`.

These scripts need `numpy`, `scipy`, `pillow` and `fonttools`; the site itself needs nothing. `glyph.py` turns a font's letter into an SVG path and a pixel mask, so every mark is plain SVG. Seeds fix the grain layout.
