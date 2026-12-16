import math, re
def oklch_to_srgb(L, C, h):
    a, b = C * math.cos(math.radians(h)), C * math.sin(math.radians(h))
    l_ = L + 0.3963377774 * a + 0.2158037573 * b
    m_ = L - 0.1055613458 * a - 0.0638541728 * b
    s_ = L - 0.0894841775 * a - 1.2914855480 * b
    l, m, s = l_ ** 3, m_ ** 3, s_ ** 3
    r = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s
    g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s
    bl = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
    return r, g, bl
def gamma(x):
    x = min(1, max(0, x))
    return 12.92 * x if x <= 0.0031308 else 1.055 * x ** (1 / 2.4) - 0.055
def in_gamut(L, C, h):
    return all(-1e-4 <= v <= 1 + 1e-4 for v in oklch_to_srgb(L, C, h))
def hexof(L, C, h):
    while C > 0 and not in_gamut(L, C, h): C -= 0.002   # reduce chroma until it fits sRGB
    return '#%02x%02x%02x' % tuple(round(gamma(v) * 255) for v in oklch_to_srgb(L, max(C, 0), h))
def rgb(hexs):
    hexs = hexs.lstrip('#')
    if len(hexs) == 3: hexs = ''.join(c * 2 for c in hexs)
    return tuple(int(hexs[i:i + 2], 16) / 255 for i in (0, 2, 4))
def lin(x): return x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4
def lum(hexs):
    r, g, b = (lin(v) for v in rgb(hexs))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
def contrast(a, b):
    la, lb = sorted((lum(a), lum(b)), reverse=True)
    return (la + 0.05) / (lb + 0.05)
def to_oklch(hexs):
    r, g, b = (lin(v) for v in rgb(hexs))
    l = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b
    m = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b
    s = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b
    l, m, s = l ** (1 / 3), m ** (1 / 3), s ** (1 / 3)
    L = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s
    a = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s
    bb = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s
    return L, math.hypot(a, bb), math.degrees(math.atan2(bb, a)) % 360
