# Logo (GSGW)

Global Sand and Gravel Watch (name chosen by J. Best, passed on by the owner, 15 December 2026).

- `public/assets/mark.svg`: river emblem, shown first in the header and used as the favicon (owner asked for a river shape in alluvium and gravel colours). A meandering channel across a sandy floodplain, with a gravel point bar on the upper bend and a sand bar on the lower one. Drawn by `river_icon.py` (`python3 -I scripts/brand/river_icon.py public/assets/mark.svg 1.5`; the last number coarsens the grains for small sizes). Hidden under 380 px wide so the menu fits.
- `public/assets/logo-gsgw.svg`: the acronym GSGW (owner, 15 December 2026): G and W plain deep river teal, S in sand grains, the second G in pebbles with sand between. Drawn by `compose.py` with kinds `deep`, `sand`, `gravel`, `deep`, seed 11, coarse 2 (see the options in the project files `design/logo/gsgw-options/`). `wordmark.py` draws a plain one-colour version.
- `compose.py`, `grains.py`: grain-letter drawing; `python3 -I scripts/brand/compose.py /tmp/marks` writes the earlier SGW options.

These scripts need `numpy`, `scipy`, `pillow` and `fonttools`; the site itself needs nothing. `glyph.py` turns a font's letter into an SVG path and a pixel mask, so every mark is plain SVG. Seeds fix the grain layout.
