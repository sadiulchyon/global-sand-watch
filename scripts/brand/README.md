# Logo (SGW)

The Sand & Gravel Watch mark (owner's choice, 15 December 2026, from J. Best's suggestion): S drawn in sand grains, G in pebbles with sand between them, W as river water. Every grain is packed inside the glyph outlines of Inter Display Black, so the files are plain SVG.

- `public/assets/logo-sgw.svg`: header mark (coarser grains, smaller file).
- `public/assets/mark.svg`: favicon, SG on a dark tile.

To redraw, with `numpy`, `scipy`, `pillow` and `fonttools` installed (only these scripts need them):

```sh
python3 -I scripts/brand/compose.py /tmp/sgw
```

It writes the full-size marks (A-SGW, B-SG, C-GSW-graded, D-S-graded, icon-SG). The font path is set in `compose.py`. The seed fixes the grain layout, so the same seed gives the same file.
