# Logo (SGW)

The Sand & Gravel Watch mark (owner's choice, 15 December 2026, from J. Best's suggestion): S drawn in sand grains, G in pebbles with sand between them, W as river water. Every grain is packed inside the glyph outlines of Inter Display Black, so the files are plain SVG.

- `public/assets/logo-sgw.svg`: header mark (coarser grains, smaller file).
- `public/assets/mark.svg`: river emblem, shown in the header before the letters and used as the favicon (owner asked for a river shape in alluvium and gravel colors, 15 December 2026). A meandering channel across a sandy floodplain, with a gravel point bar on the upper bend and a sand bar on the lower one. Drawn by `river_icon.py` (`python3 -I scripts/brand/river_icon.py public/assets/mark.svg 1.5`; the last number coarsens the grains for small sizes). It is hidden under 380 px wide so the menu fits.

To redraw, with `numpy`, `scipy`, `pillow` and `fonttools` installed (only these scripts need them):

```sh
python3 -I scripts/brand/compose.py /tmp/sgw
```

It writes the full-size marks (A-SGW, B-SG, C-GSW-graded, D-S-graded, icon-SG). The font path is set in `compose.py`. The seed fixes the grain layout, so the same seed gives the same file.
