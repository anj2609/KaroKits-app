"""Lantern Slash placeholder art, drawn in code (story-007 art pass).

Run from the project root:
    D:/AdForge/backend/.venv/Scripts/python tools/art/make_art.py

Writes every sprite to assets/sprites/, copies the 16 AdForge ad slots unchanged to
adforge/sprites/, and writes a QA contact sheet to production/qa/evidence/slice/.
Spec: design/assets/specs/lantern-slash-assets.md (ASSET-001..009, 013) and
design/art/art-bible.md sections 3, 4 and 8. Pillow only; deterministic (seeded rng).

Every object is drawn at SS x the target size and downscaled, so edges are smooth.
Coordinates in the object builders are in "units" of the 256 px sprite.
"""
from __future__ import annotations

import math
import random
import shutil
import sys
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont, ImageOps

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "assets" / "sprites"
AD_OUT = ROOT / "adforge" / "sprites"
SHEET = ROOT / "production" / "qa" / "evidence" / "slice" / "art-contact-sheet.png"

SS = 4  # supersampling factor for objects and the banner
SS_BG = 2  # the background is soft and large; 2x is enough

# Palette (art bible section 4, asset spec)
INK = (0x12, 0x0C, 0x24)
CREAM = (0xFF, 0xF3, 0xDC)
INDIGO = (0x1B, 0x16, 0x40)
PLUM = (0x4A, 0x23, 0x47)
EMBER = (0xFF, 0x7A, 0x1F)
FEST_GOLD = (0xFF, 0xD3, 0x4D)
DANGER = (0xE0, 0x20, 0x2A)
CHARCOAL = (0x1E, 0x1A, 0x1C)
CAP = (0x4A, 0x3A, 0x66)
CAP_DK = (0x22, 0x18, 0x36)

LANTERNS = {
    "red": ((0xFF, 0x6B, 0x5B), (0xC8, 0x42, 0x3A)),
    "teal": ((0x2E, 0xC4, 0xB6), (0x1B, 0x8C, 0x82)),
    "gold": ((0xF7, 0xB7, 0x33), (0xC9, 0x8A, 0x14)),
    "violet": ((0xA7, 0x7B, 0xFF), (0x7A, 0x4F, 0xD6)),
}
KOI = ((0xFF, 0xE3, 0x8A), (0xF7, 0xB7, 0x33))

OUTLINE = 6  # px at 256 (art bible section 1)
CONTENT_R = 116  # content inside a 232 px centred circle
AD_KEYS = (
    [f"lantern_{t}" for t in LANTERNS]
    + [f"lantern_{t}_{s}" for t in LANTERNS for s in ("left", "right")]
    + ["bonus_koi", "bg_festival", "best_banner"]
)


# ---------------------------------------------------------------- helpers
def hexs(c):
    return "#%02X%02X%02X" % c


def mix(a, b, t):
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))


def darken(c, f):
    return tuple(int(v * f) for v in c)


def blank(size):
    return Image.new("L", size, 0)


def scale_l(mask, a):
    return mask.point(lambda v: int(v * a + 0.5))


def paint(cv, color, mask, alpha=1.0):
    """Composite a flat colour onto cv through an L mask."""
    if alpha < 1.0:
        mask = scale_l(mask, alpha)
    layer = Image.new("RGBA", cv.size, color + (0,))
    layer.putalpha(mask)
    cv.alpha_composite(layer)


def paint_img(cv, rgb, mask):
    layer = rgb.convert("RGBA")
    layer.putalpha(mask)
    cv.alpha_composite(layer)


def ramp(lo, hi):
    return lambda v: 0 if v <= lo else (255 if v >= hi else int((v - lo) * 255 / (hi - lo)))


def erode(mask, px):
    """Round-ish erosion by px pixels: gaussian blur then a high threshold."""
    if px <= 0:
        return mask
    b = mask.filter(ImageFilter.GaussianBlur(px / 1.5))
    return b.point(ramp(228, 248))  # phi(1.5) = 0.933 -> ~238


def smooth(mask, px):
    """Round off corners and concave cusps (blur, threshold at the midpoint)."""
    return mask.filter(ImageFilter.GaussianBlur(px)).point(ramp(118, 138))


def radial(size, cx, cy, rx, ry, power=1.0):
    """L image: 255 at (cx, cy) falling to 0 at the ellipse (rx, ry)."""
    # Pillow's radial_gradient is distance * sqrt(2): 181 at the edge midpoints, 255 at the corners
    g = Image.radial_gradient("L").point(lambda v: int(255 * max(0.0, 1 - v / 181.0) ** power))
    g = g.resize((max(1, int(2 * rx)), max(1, int(2 * ry))), Image.BICUBIC)
    out = blank(size)
    out.paste(g, (int(cx - rx), int(cy - ry)))
    return out


def rot_ellipse(mask, cx, cy, rx, ry, deg):
    """Draw a filled ellipse rotated by deg (counter-clockwise) into mask."""
    pad = int(max(rx, ry)) + 4
    tmp = blank((2 * pad, 2 * pad))
    ImageDraw.Draw(tmp).ellipse([pad - rx, pad - ry, pad + rx, pad + ry], fill=255)
    tmp = tmp.rotate(deg, resample=Image.BICUBIC)
    box = (int(cx - pad), int(cy - pad))
    region = mask.crop((box[0], box[1], box[0] + 2 * pad, box[1] + 2 * pad))
    mask.paste(ImageChops.lighter(region, tmp), box)


class U:
    """Maps 256-unit coordinates to hi-res pixels: origin (ox, oy), k px per unit."""

    def __init__(self, k, ox=0.0, oy=0.0):
        self.k, self.ox, self.oy = k, ox, oy

    def x(self, u):
        return self.ox + u * self.k

    def y(self, u):
        return self.oy + u * self.k

    def s(self, u):
        return u * self.k

    def p(self, x, y):
        return (self.x(x), self.y(y))

    def box(self, x0, y0, x1, y1):
        return [self.x(x0), self.y(y0), self.x(x1), self.y(y1)]


def shaded(cv, mask, base, edge, ol, glow=0.85, hl=0.45, ribs=None, rib_alpha=0.5,
           shadow=0.45, glow_off=(-0.08, -0.12), glow_size=0.46):
    """Paint one paper part: shape-aware shading, inner shadow, cream glow lit from
    the top-left, ribs, a soft highlight, and the ink outline (inside the mask)."""
    bb = mask.getbbox()
    if not bb:
        return
    x0, y0, x1, y1 = bb
    w, h = x1 - x0, y1 - y0
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    # body: darker towards the silhouette, base colour inside
    sh = mask.filter(ImageFilter.GaussianBlur(min(w, h) * 0.16))
    mx = sh.getextrema()[1] or 255
    sh = sh.point(lambda v: min(255, int(v * 255 / mx)))
    fill = ImageOps.colorize(sh, darken(edge, 0.92), base, blackpoint=118, whitepoint=225)
    paint_img(cv, fill, mask)
    # inner shadow on the bottom-right (light from the top-left)
    if shadow:
        shifted = ImageChops.offset(mask, int(-0.07 * w), int(-0.07 * h))
        sb = shifted.filter(ImageFilter.GaussianBlur(0.05 * min(w, h)))
        paint(cv, darken(edge, 0.7), ImageChops.multiply(mask, ImageOps.invert(sb)), shadow)
    # inner cream glow, centred slightly up-left
    if glow:
        g = radial(cv.size, cx + glow_off[0] * w, cy + glow_off[1] * h,
                   glow_size * w, glow_size * h, power=1.5)
        paint(cv, CREAM, ImageChops.multiply(g, mask), glow)
    inner = erode(mask, ol + 2)
    if ribs:
        rm = blank(cv.size)
        ribs(ImageDraw.Draw(rm))
        rm = ImageChops.multiply(rm, inner)
        paint(cv, darken(edge, 0.8), rm, rib_alpha)
    # soft specular highlight, top-left
    if hl:
        hm = blank(cv.size)
        ImageDraw.Draw(hm).ellipse([cx - 0.36 * w, cy - 0.40 * h, cx - 0.06 * w, cy - 0.22 * h], fill=255)
        hm = hm.filter(ImageFilter.GaussianBlur(0.035 * min(w, h)))
        paint(cv, (255, 255, 250), ImageChops.multiply(hm, inner), hl)
    # ink outline
    paint(cv, INK, ImageChops.subtract(mask, erode(mask, ol)))
    return inner


def cap(cv, u, x0, y0, x1, y1, ol, trim=True):
    m = blank(cv.size)
    r = u.s(min(y1 - y0, x1 - x0) * 0.35)
    ImageDraw.Draw(m).rounded_rectangle(u.box(x0, y0, x1, y1), radius=r, fill=255)
    inner = shaded(cv, m, CAP, CAP_DK, ol, glow=0, hl=0.35, shadow=0.35)
    if trim:  # thin gold trim across the cap
        t = blank(cv.size)
        ym = (y0 + y1) / 2
        ImageDraw.Draw(t).rectangle(u.box(x0, ym - 1.2, x1, ym + 1.2), fill=255)
        paint(cv, FEST_GOLD, ImageChops.multiply(t, inner), 0.85)


def tassel(cv, u, cx, y0, y1, ol):
    d = ImageDraw.Draw(cv)
    d.line([u.p(cx, y0 - 3), u.p(cx, y0 + 1)], fill=INK + (255,), width=int(u.s(3)))
    m = blank(cv.size)
    ImageDraw.Draw(m).rounded_rectangle(u.box(cx - 7, y0, cx + 7, y1), radius=u.s(5), fill=255)
    shaded(cv, m, FEST_GOLD, (0xC9, 0x8A, 0x14), ol, glow=0, hl=0, shadow=0.3,
           ribs=lambda dr: [dr.line([u.p(cx + dx, y0), u.p(cx + dx, y1)], fill=255, width=int(u.s(1.5)))
                            for dx in (-3, 0, 3)], rib_alpha=0.6)


def downsample(hi, size):
    return hi.resize(size, Image.LANCZOS)


# ---------------------------------------------------------------- lanterns
def lantern_red(cv, u, ol, ribs=True, details=True):
    base, edge = LANTERNS["red"]
    cx, cy, r = 128, 124, 95
    body = blank(cv.size)
    ImageDraw.Draw(body).ellipse(u.box(cx - r, cy - r, cx + r, cy + r), fill=255)

    def rib(d):
        w = int(u.s(3))
        d.line([u.p(cx, cy - r), u.p(cx, cy + r)], fill=255, width=w)
        for hw in (0.42 * r, 0.80 * r):
            d.ellipse(u.box(cx - hw, cy - r, cx + hw, cy + r), outline=255, width=w)

    inner = shaded(cv, body, base, edge, ol, ribs=rib if ribs else None)
    cap(cv, u, 104, 17, 152, 37, ol)
    cap(cv, u, 106, 212, 150, 229, ol)
    if details:
        tassel(cv, u, 128, 231, 242, max(3, ol * 0.6))
    return inner


def lantern_teal(cv, u, ol):
    base, edge = LANTERNS["teal"]
    x0, y0, x1, y1 = 62, 32, 194, 224
    body = blank(cv.size)
    ImageDraw.Draw(body).rounded_rectangle(u.box(x0, y0, x1, y1), radius=u.s(60), fill=255)

    def rib(d):
        w = int(u.s(3))
        for y in (66, 97, 128, 159, 190):
            d.arc(u.box(x0, y - 7, x1, y + 7), 0, 180, fill=255, width=w)

    inner = shaded(cv, body, base, edge, ol, ribs=rib)
    cap(cv, u, 98, 20, 158, 40, ol)
    cap(cv, u, 100, 216, 156, 236, ol)
    return inner


def rounded_poly(mask, pts, r, u):
    """Minkowski sum of an inset polygon with a circle of radius r (units)."""
    d = ImageDraw.Draw(mask)
    pp = [u.p(*p) for p in pts]
    d.polygon(pp, fill=255)
    rr = u.s(r)
    for i in range(len(pp)):
        a, b = pp[i], pp[(i + 1) % len(pp)]
        d.line([a, b], fill=255, width=int(2 * rr))
        d.ellipse([a[0] - rr, a[1] - rr, a[0] + rr, a[1] + rr], fill=255)


def lantern_gold(cv, u, ol):
    base, edge = LANTERNS["gold"]
    cx, cy, rad = 128, 128, 28  # outer half-height 104, half-width 88
    body = blank(cv.size)
    rounded_poly(body, [(cx, cy - 76), (cx + 60, cy), (cx, cy + 76), (cx - 60, cy)], rad, u)

    def rib(d):
        w = int(u.s(3))
        d.line([u.p(cx, cy - 104), u.p(cx, cy + 104)], fill=255, width=w)
        d.line([u.p(cx - 88, cy), u.p(cx + 88, cy)], fill=255, width=w)
        d.ellipse(u.box(cx - 52, cy - 62, cx + 52, cy + 62), outline=255, width=w)

    inner = shaded(cv, body, base, edge, ol, ribs=rib)
    cap(cv, u, 112, 16, 144, 34, ol)
    cap(cv, u, 112, 222, 144, 240, ol)
    return inner


def lantern_violet(cv, u, ol):
    base, edge = LANTERNS["violet"]
    cx, cy = 128, 134
    body = blank(cv.size)
    d = ImageDraw.Draw(body)
    d.ellipse(u.box(cx - 66, cy - 66, cx + 66, cy + 66), fill=255)
    lobes = []
    for i in range(5):
        a = math.radians(-90 + 72 * i)
        lx, ly = cx + 62 * math.cos(a), cy + 62 * math.sin(a)
        lobes.append((lx, ly))
        d.ellipse(u.box(lx - 41, ly - 41, lx + 41, ly + 41), fill=255)
    body = smooth(body, u.s(9))  # every valley rounded: no points anywhere

    def rib(dr):
        w = int(u.s(3))
        for i in range(5):
            a = math.radians(-90 + 36 + 72 * i)
            dr.line([u.p(cx + 24 * math.cos(a), cy + 24 * math.sin(a)),
                     u.p(cx + 70 * math.cos(a), cy + 70 * math.sin(a))], fill=255, width=w)
        dr.ellipse(u.box(cx - 24, cy - 24, cx + 24, cy + 24), outline=255, width=w)

    inner = shaded(cv, body, base, edge, ol, ribs=rib)
    cap(cv, u, 112, 22, 144, 40, ol)
    return inner


# ---------------------------------------------------------------- koi
def bonus_koi(cv, u, ol):
    base, edge = KOI
    gold_dk = (0xC9, 0x8A, 0x14)

    def spine(t):
        x = 74 + 112 * t
        y = 132 - 15 * math.sin(2 * math.pi * (t - 0.12))
        if t < 0.62:
            r = 9 + 39 * math.sin(math.pi / 2 * t / 0.62) ** 0.9
        else:
            r = 48 - 16 * ((t - 0.62) / 0.38) ** 1.5
        return x, y, r

    tx, ty, _ = spine(0)
    # hanging loop and string (behind everything)
    d = ImageDraw.Draw(cv)
    d.ellipse(u.box(126, 48, 138, 60), outline=INK + (255,), width=int(u.s(3)))
    # tail fan
    tail = blank(cv.size)
    rot_ellipse(tail, u.x(48), u.y(ty - 24), u.s(29), u.s(17), 38)
    rot_ellipse(tail, u.x(48), u.y(ty + 22), u.s(29), u.s(17), -38)
    td = ImageDraw.Draw(tail)
    td.ellipse(u.box(tx - 18, ty - 13, tx + 8, ty + 13), fill=255)
    td.pieslice(u.box(tx - 52, ty - 52, tx + 52, ty + 52), 148, 212, fill=255)  # fills the fan centre
    tail = smooth(tail, u.s(3))

    def fan(dr):
        for ang in (-58, -38, -18, 18, 38, 58):
            a = math.radians(180 + ang)
            dr.line([u.p(tx + 16 * math.cos(a), ty + 16 * math.sin(a)),
                     u.p(tx + 70 * math.cos(a), ty + 70 * math.sin(a))],
                    fill=255, width=int(u.s(2.5)))

    shaded(cv, tail, base, edge, ol, glow=0.5, hl=0, ribs=fan, rib_alpha=0.45)
    # fins behind the body
    fins = blank(cv.size)
    rot_ellipse(fins, u.x(118), u.y(90), u.s(28), u.s(15), 8)
    rot_ellipse(fins, u.x(150), u.y(176), u.s(19), u.s(10), -32)
    shaded(cv, smooth(fins, u.s(2)), base, edge, ol, glow=0.3, hl=0, shadow=0.3)
    # body: union of circles along an S-curved spine
    body = blank(cv.size)
    bd = ImageDraw.Draw(body)
    for i in range(81):
        x, y, r = spine(i / 80)
        bd.ellipse(u.box(x - r, y - r, x + r, y + r), fill=255)
    body = smooth(body, u.s(3))

    def scales(dr):
        w = int(u.s(2.2))
        for col, x in enumerate(range(96, 168, 13)):
            off = 6 if col % 2 else 0
            for y in range(84 + off, 186, 13):
                dr.arc(u.box(x - 9, y - 9, x + 9, y + 9), 110, 250, fill=255, width=w)
        # gill line
        dr.arc(u.box(150, 104, 196, 168), 140, 220, fill=255, width=int(u.s(3)))

    inner = shaded(cv, body, base, edge, ol, ribs=scales, rib_alpha=0.42, glow=0.8)
    # eye and mouth
    ex, ey = 194, 134
    d = ImageDraw.Draw(cv)
    d.ellipse(u.box(ex - 8, ey - 8, ex + 8, ey + 8), fill=INK + (255,))
    d.ellipse(u.box(ex - 5, ey - 5, ex - 1, ey - 1), fill=CREAM + (255,))
    d.arc(u.box(204, 140, 214, 152), 100, 200, fill=INK + (255,), width=int(u.s(2.5)))
    cap(cv, u, 118, 64, 146, 82, ol)
    return inner


# ---------------------------------------------------------------- firecracker
def hazard_firecracker(cv, u, ol):
    d = ImageDraw.Draw(cv)
    cyl = [(60, 70, 106, 214), (150, 66, 196, 212), (104, 54, 152, 222)]  # back, back, front
    hi = (0x3C, 0x34, 0x38)
    for (x0, y0, x1, y1) in cyl:
        # cylindrical shading as vertical strips, hard rectangular edges
        n = 24
        for i in range(n):
            t = (i + 0.5) / n
            k = math.cos((t - 0.3) * math.pi * 0.9)  # brightest at 30 % from the left
            col = mix(darken(CHARCOAL, 0.55), hi, max(0.0, k) ** 1.5)
            xa = x0 + (x1 - x0) * i / n
            xb = x0 + (x1 - x0) * (i + 1) / n
            d.rectangle(u.box(xa, y0, xb + 0.5, y1), fill=col + (255,))
        # flat top end
        d.rectangle(u.box(x0, y0, x1, y0 + 9), fill=(0x34, 0x2C, 0x30, 255))
        d.rectangle(u.box(x0 + 14, y0 + 2, x1 - 14, y0 + 7), fill=(0x16, 0x12, 0x14, 255))
        # danger red wrap bands with a darker lower edge
        for (b0, b1) in ((98, 116), (166, 184)):  # one binding across the whole bundle
            d.rectangle(u.box(x0, b0, x1, b1), fill=DANGER + (255,))
            d.rectangle(u.box(x0, b1 - 5, x1, b1), fill=(0x8E, 0x10, 0x18, 255))
            d.rectangle(u.box(x0 + 6, b0 + 3, x0 + 16, b1 - 7), fill=(0xFF, 0x5A, 0x5A, 255))
        d.rectangle(u.box(x0, y0, x1, y1), outline=INK + (255,), width=int(ol))
    # curled fuse from the front cylinder, ending in a spark
    pts = [(128, 56), (127, 47), (130, 39), (137, 35), (144, 38), (144, 44), (139, 45), (136, 40),
           (139, 34), (145, 31)]
    d.line([u.p(*p) for p in pts], fill=INK + (255,), width=int(u.s(8)), joint="curve")
    d.line([u.p(*p) for p in pts], fill=(0xB8, 0x9A, 0x70, 255), width=int(u.s(3)), joint="curve")
    sx, sy = 146, 30
    glow = blank(cv.size)
    ImageDraw.Draw(glow).ellipse(u.box(sx - 9, sy - 9, sx + 9, sy + 9), fill=255)
    paint(cv, EMBER, glow.filter(ImageFilter.GaussianBlur(u.s(2.5))), 0.8)
    star = []
    for i in range(16):
        r = 12 if i % 2 == 0 else 4.5
        a = math.radians(i * 22.5 - 90)
        star.append(u.p(sx + r * math.cos(a), sy + r * math.sin(a)))
    d.polygon(star, fill=FEST_GOLD + (255,))
    d.ellipse(u.box(sx - 4, sy - 4, sx + 4, sy + 4), fill=(255, 255, 240, 255))


# ---------------------------------------------------------------- render helpers
def render_object(builder, size=256, ol=OUTLINE):
    k = SS * size / 256
    cv = Image.new("RGBA", (size * SS, size * SS), (0, 0, 0, 0))
    inner = builder(cv, U(k), ol * k)
    img = downsample(cv, (size, size))
    inner_lo = downsample(inner.convert("L"), (size, size)) if inner is not None else None
    return img, inner_lo


def halves(img, inner):
    """ASSET-005: cut at x = 128, other side transparent, 4 px cream cut face at 70 %."""
    w, h = img.size
    out = {}
    for side in ("left", "right"):
        half = img.copy()
        keep = blank((w, h))
        band = blank((w, h))
        dk, db = ImageDraw.Draw(keep), ImageDraw.Draw(band)
        if side == "left":
            dk.rectangle([0, 0, 127, h - 1], fill=255)
            db.rectangle([124, 0, 127, h - 1], fill=255)
        else:
            dk.rectangle([128, 0, w - 1, h - 1], fill=255)
            db.rectangle([128, 0, 131, h - 1], fill=255)
        bandm = ImageChops.multiply(band, inner.point(ramp(60, 200)))
        paint(half, CREAM, bandm, 0.7)
        half.putalpha(ImageChops.multiply(half.getchannel("A"), keep))
        clear = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        out[side] = Image.composite(half, clear, half.getchannel("A").point(lambda v: 255 if v else 0))
    return out


def best_banner():
    W, H = 1024, 256
    k = SS
    u = U(k)
    cv = Image.new("RGBA", (W * k, H * k), (0, 0, 0, 0))
    x0, y0, x1, y1 = 78, 46, 946, 210
    rad = (y1 - y0) * 0.25
    pill = blank(cv.size)
    ImageDraw.Draw(pill).rounded_rectangle(u.box(x0, y0, x1, y1), radius=u.s(rad), fill=255)
    paint(cv, EMBER, pill)
    # ember band shading: darker at the bottom
    lg = Image.linear_gradient("L").resize(cv.size)
    paint(cv, (0xB4, 0x47, 0x1A), ImageChops.multiply(pill, lg.point(ramp(120, 255))), 0.6)
    inner = blank(cv.size)
    ImageDraw.Draw(inner).rounded_rectangle(u.box(x0 + 15, y0 + 15, x1 - 15, y1 - 15),
                                            radius=u.s(rad - 12), fill=255)
    top = (0xFF, 0xE8, 0x96)
    bot = (0xF4, 0xB8, 0x2E)
    grad = ImageOps.colorize(Image.linear_gradient("L").resize(cv.size), top, bot,
                             mid=FEST_GOLD, blackpoint=int(255 * 0.2), whitepoint=int(255 * 0.8))
    paint_img(cv, grad, inner)
    # glossy top highlight
    gl = blank(cv.size)
    ImageDraw.Draw(gl).rounded_rectangle(u.box(x0 + 40, y0 + 22, x1 - 40, y0 + 52), radius=u.s(15), fill=255)
    paint(cv, (255, 252, 235), gl.filter(ImageFilter.GaussianBlur(u.s(4))), 0.55)
    # small cream sparkles in the ribbon
    d = ImageDraw.Draw(cv)
    rng = random.Random(11)
    for _ in range(14):
        sx = rng.uniform(x0 + 120, x1 - 120)
        sy = rng.choice([rng.uniform(y0 + 26, y0 + 40), rng.uniform(y1 - 40, y1 - 26)])
        r = rng.uniform(1.8, 3.2)
        d.ellipse(u.box(sx - r, sy - r, sx + r, sy + r), fill=CREAM + (200,))
    # ink outline
    paint(cv, INK, ImageChops.subtract(pill, erode(pill, u.s(OUTLINE))))
    paint(cv, darken(EMBER, 0.6), ImageChops.subtract(inner, erode(inner, u.s(2.5))), 0.7)
    # text
    font = None
    for f in ("C:/Windows/Fonts/ARLRDBD.TTF", "C:/Windows/Fonts/seguibl.ttf", "C:/Windows/Fonts/arialbd.ttf"):
        if Path(f).exists():
            font = ImageFont.truetype(f, int(u.s(104)))
            break
    if font is None:
        sys.exit("no bold TTF found for the banner")
    stroke = int(u.s(5))  # thickens the rounded face (round joins) -> heavy rounded caps
    tx, ty = u.x(512), u.y(130)
    shadow = Image.new("RGBA", cv.size, (0, 0, 0, 0))
    ImageDraw.Draw(shadow).text((tx, ty + u.s(6)), "NEW BEST!", font=font, anchor="mm",
                                fill=(0xB4, 0x47, 0x1A, 140), stroke_width=stroke,
                                stroke_fill=(0xB4, 0x47, 0x1A, 140))
    cv.alpha_composite(shadow)
    ImageDraw.Draw(cv).text((tx, ty), "NEW BEST!", font=font, anchor="mm", fill=INK + (255,),
                            stroke_width=stroke, stroke_fill=INK + (255,))
    # two small lanterns as end caps
    sc = 0.74
    for cxl in (82, 942):
        lu = U(k * sc, ox=u.x(cxl - 128 * sc), oy=u.y(128 - 126 * sc))
        lantern_red(cv, lu, OUTLINE * k)
    return downsample(cv, (W, H))


def ui_life():
    # 96 px icon: the red lantern, simplified (3 ribs), heavier outline for its size
    size = 96
    k = SS * size / 256
    cv = Image.new("RGBA", (size * SS, size * SS), (0, 0, 0, 0))
    u = U(k)
    base, edge = LANTERNS["red"]
    cx, cy, r = 128, 128, 100
    body = blank(cv.size)
    ImageDraw.Draw(body).ellipse(u.box(cx - r, cy - r + 6, cx + r, cy + r), fill=255)

    def rib(d):
        w = int(u.s(6))
        d.line([u.p(cx, cy - r), u.p(cx, cy + r)], fill=255, width=w)
        d.ellipse(u.box(cx - 0.6 * r, cy - r, cx + 0.6 * r, cy + r), outline=255, width=w)

    ol = 14 * k  # ~3.5 px at 96
    shaded(cv, body, base, edge, ol, ribs=rib, rib_alpha=0.45)
    cap(cv, u, 96, 12, 160, 44, ol, trim=False)
    cap(cv, u, 100, 214, 156, 244, ol, trim=False)
    return downsample(cv, (size, size))


# ---------------------------------------------------------------- background
def bg_festival():
    W, H = 1080, 1920
    s = SS_BG
    Wh, Hh = W * s, H * s
    rng = random.Random(2026)

    def Y(f):
        return f * Hh

    # sky: indigo at the top to plum at the horizon (0.86 H)
    t = Image.linear_gradient("L").resize((Wh, Hh), Image.BICUBIC)
    t = t.point(lambda v: min(255, int(255 * (min(1.0, v / 255 / 0.86)) ** 1.35)))
    img = ImageOps.colorize(t, INDIGO, PLUM).convert("RGBA")
    # warm haze over the horizon, very soft
    haze = radial((Wh, Hh), Wh / 2, Y(0.80), Wh * 0.85, Y(0.16), power=1.2)
    paint(img, (0x7A, 0x34, 0x5E), haze, 0.35)

    glow = Image.new("RGBA", (Wh, Hh), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    d = ImageDraw.Draw(img)

    # stars: none in the calm title band 0.30-0.45 H
    for lo, hi_, n in ((0.015, 0.28, 64), (0.47, 0.64, 24)):
        for _ in range(n):
            x, y = rng.uniform(0, Wh), rng.uniform(Y(lo), Y(hi_))
            r = rng.choice([1.2, 1.5, 1.8, 2.2, 2.8]) * s
            a = int(rng.uniform(90, 200) * (1 - 0.5 * (y / Hh)))
            d.ellipse([x - r, y - r, x + r, y + r], fill=CREAM + (a,))
            if r > 2.0 * s:
                gd.ellipse([x - 4 * r, y - 4 * r, x + 4 * r, y + 4 * r], fill=CREAM + (40,))

    pins = []  # warm pin-light positions (for reflections)

    def pin(x, y, r, col, a=230, reflect=True):
        gd.ellipse([x - r * 5, y - r * 5, x + r * 5, y + r * 5], fill=col + (90,))
        pins.append((x, y, r, col, a, reflect))

    # distant sky lanterns drifting below the calm band
    for _ in range(9):
        pin(rng.uniform(60, Wh - 60), rng.uniform(Y(0.50), Y(0.66)), rng.uniform(2.0, 3.2) * s,
            rng.choice([EMBER, FEST_GOLD, (0xFF, 0x9A, 0x5A)]), a=200, reflect=False)

    far = (0x3C, 0x1F, 0x44)
    near = (0x2C, 0x16, 0x35)
    bridge_c = (0x25, 0x12, 0x2E)
    lay = Image.new("RGBA", (Wh, Hh), (0, 0, 0, 0))
    ld = ImageDraw.Draw(lay)
    # far roofline: rounded houses, tops 0.70-0.75 H
    x = -40 * s
    while x < Wh:
        w = rng.uniform(90, 170) * s
        top = Y(rng.uniform(0.703, 0.745))
        ld.rounded_rectangle([x, top, x + w, Y(0.87)], radius=w * 0.42, fill=far + (255,))
        x += w * rng.uniform(0.7, 0.95)
    img.alpha_composite(lay)
    lay = Image.new("RGBA", (Wh, Hh), (0, 0, 0, 0))
    ld = ImageDraw.Draw(lay)
    # near roofline, tops 0.76-0.80 H, with dim warm windows
    x = -60 * s
    windows = []
    while x < Wh:
        w = rng.uniform(120, 210) * s
        top = Y(rng.uniform(0.765, 0.80))
        ld.rounded_rectangle([x, top, x + w, Y(0.87)], radius=w * 0.38, fill=near + (255,))
        if rng.random() < 0.6:
            wx = x + w * rng.uniform(0.3, 0.6)
            wy = top + rng.uniform(0.25, 0.45) * (Y(0.86) - top)
            windows.append((wx, wy))
        x += w * rng.uniform(0.75, 0.95)
    # gentle arched bridge, 0.745 H at the crown down to the river
    bx0, bx1 = 220 * s, 860 * s
    by_top = Y(0.745)
    ry_out = Y(0.86) - by_top
    deck = blank((Wh, Hh))
    dd = ImageDraw.Draw(deck)
    dd.ellipse([bx0, by_top, bx1, by_top + 2 * ry_out], fill=255)
    ry_in = Y(0.86) - Y(0.79)
    dd.ellipse([bx0 + 90 * s, Y(0.79), bx1 - 90 * s, Y(0.79) + 2 * ry_in], fill=0)
    dd.rectangle([0, Y(0.862), Wh, Hh], fill=0)
    img.alpha_composite(lay)
    wd = ImageDraw.Draw(img)
    for (wx, wy) in windows:  # dim warm windows, behind the bridge
        wd.rounded_rectangle([wx - 7 * s, wy - 10 * s, wx + 7 * s, wy + 10 * s], radius=5 * s,
                             fill=(0xC8, 0x8A, 0x3C, 120))
        gd.ellipse([wx - 22 * s, wy - 22 * s, wx + 22 * s, wy + 22 * s], fill=(0xFF, 0xA0, 0x40, 30))
    paint(img, bridge_c, deck)
    # rounded railing posts and a rail following the arch
    cxb, a_ = (bx0 + bx1) / 2, (bx1 - bx0) / 2
    rail = []
    for i in range(41):
        xx = bx0 + 30 * s + (bx1 - bx0 - 60 * s) * i / 40
        yy = Y(0.86) - ry_out * math.sqrt(max(0.0, 1 - ((xx - cxb) / a_) ** 2)) - 16 * s
        rail.append((xx, yy))
    d = ImageDraw.Draw(img)
    d.line(rail, fill=bridge_c + (255,), width=int(5 * s), joint="curve")
    for i in range(0, 41, 5):
        xx, yy = rail[i]
        d.rounded_rectangle([xx - 4 * s, yy - 4 * s, xx + 4 * s, yy + 18 * s], radius=4 * s,
                            fill=bridge_c + (255,))
        if 0 < i < 40:
            pin(xx, yy - 10 * s, 3.4 * s, rng.choice([EMBER, FEST_GOLD]))
    # lantern strings between the far roofs
    for (xa, xb, yb, sag) in ((-20, 330, 0.712, 0.018), (700, 1100, 0.708, 0.02)):
        xa, xb = xa * s, xb * s
        pts = []
        for i in range(31):
            f = i / 30
            pts.append((xa + (xb - xa) * f, Y(yb) + Y(sag) * 4 * f * (1 - f)))
        d.line(pts, fill=(0x22, 0x10, 0x2A, 255), width=int(2 * s))
        for i in range(3, 30, 4):
            pin(pts[i][0], pts[i][1] + 5 * s, 3.0 * s, rng.choice([EMBER, FEST_GOLD, (0xFF, 0x6B, 0x5B)]))

    # river 0.86-1.0: dark, faintly lighter at the shore
    river = Image.linear_gradient("L").resize((Wh, int(Y(0.14)) + 2), Image.BICUBIC)
    river = ImageOps.colorize(river, (0x26, 0x16, 0x3A), (0x12, 0x0C, 0x26)).convert("RGBA")
    img.alpha_composite(river, (0, int(Y(0.86))))
    d = ImageDraw.Draw(img)
    d.line([(0, Y(0.86)), (Wh, Y(0.86))], fill=(0x52, 0x2C, 0x52, 255), width=int(2 * s))
    # warm reflection streaks below the shore-side lights (kept faint below 0.88 H)
    refl = Image.new("RGBA", (Wh, Hh), (0, 0, 0, 0))
    rd = ImageDraw.Draw(refl)
    for (x, y, r, col, a, reflect) in pins:
        if not reflect:
            continue
        yy = Y(0.864) + rng.uniform(0, 9) * s
        for j in range(rng.randint(5, 8)):
            ww = rng.uniform(14, 34) * s * (1 - j * 0.06)
            hh = 2.2 * s
            al = int(150 * (0.72 ** j))
            ox = rng.uniform(-6, 6) * s
            rd.rounded_rectangle([x + ox - ww / 2, yy, x + ox + ww / 2, yy + hh], radius=hh / 2,
                                 fill=col + (al,))
            yy += rng.uniform(11, 17) * s
    refl = refl.filter(ImageFilter.GaussianBlur(1.2 * s))
    img.alpha_composite(refl)
    # a few long, faint ripple lines
    for _ in range(14):
        yy = rng.uniform(Y(0.875), Y(0.99))
        xx = rng.uniform(0, Wh)
        ww = rng.uniform(80, 260) * s
        d.rounded_rectangle([xx, yy, xx + ww, yy + 2 * s], radius=s, fill=(0x3A, 0x24, 0x52, 110))

    img.alpha_composite(glow.filter(ImageFilter.GaussianBlur(6 * s)))
    d = ImageDraw.Draw(img)
    for (x, y, r, col, a, reflect) in pins:
        d.ellipse([x - r, y - r, x + r, y + r], fill=mix(col, CREAM, 0.45) + (a,))
    return downsample(img, (W, H)).convert("RGB")


# ---------------------------------------------------------------- checks, sheet
def content_radius(img):
    """Largest distance from the centre of any pixel with alpha > 8."""
    a = img.getchannel("A")
    w, h = img.size
    cx, cy = w / 2, h / 2
    best = 0.0
    px = a.load()
    for y in range(h):
        for x in range(w):
            if px[x, y] > 8:
                dd = math.hypot(x + 0.5 - cx, y + 0.5 - cy)
                if dd > best:
                    best = dd
    return best


def contact_sheet(files):
    tile = 290
    cols = 6
    font = ImageFont.truetype("C:/Windows/Fonts/arial.ttf", 15)
    objs = [k for k in files if k not in ("bg_festival", "best_banner")]
    pairs = list(LANTERNS)
    rows = math.ceil((len(objs) + len(pairs)) / cols)
    Wd = cols * tile
    Hd = rows * tile + 300 + 520
    sheet = Image.new("RGB", (Wd, Hd), (0x14, 0x11, 0x22))
    d = ImageDraw.Draw(sheet)

    def tile_bg(x, y, w, h, label):
        d.rectangle([x + 4, y + 4, x + w - 4, y + h - 4], fill=(0x24, 0x1F, 0x38))
        for gx in range(x + 4, x + w - 4, 16):  # faint grid
            d.line([(gx, y + 4), (gx, y + h - 5)], fill=(0x29, 0x24, 0x3E))
        for gy in range(y + 4, y + h - 4, 16):
            d.line([(x + 4, gy), (x + w - 5, gy)], fill=(0x29, 0x24, 0x3E))
        d.text((x + 10, y + h - 22), label, font=font, fill=(0xD8, 0xD0, 0xE8))

    items = [(k, files[k]) for k in objs]
    for t in pairs:  # recombined halves, pulled 10 px apart, to check the cut
        L_, R_ = files[f"lantern_{t}_left"], files[f"lantern_{t}_right"]
        comb = Image.new("RGBA", (276, 256), (0, 0, 0, 0))
        comb.alpha_composite(L_, (0, 0))
        comb.alpha_composite(R_, (20, 0))
        items.append((f"{t} L|R +20px", comb))
    for i, (k, im) in enumerate(items):
        x, y = (i % cols) * tile, (i // cols) * tile
        tile_bg(x, y, tile, tile, f"{k} {files[k].size[0]}x{files[k].size[1]}" if k in files else k)
        if im.size == (256, 256):  # 232 px content guide
            d.ellipse([x + 17 + 12, y + 8 + 12, x + 17 + 244, y + 8 + 244], outline=(0x3A, 0x34, 0x58))
        sheet.paste(im, (x + (tile - im.size[0]) // 2, y + 8 + (256 - im.size[1]) // 2), im)
    y = rows * tile
    tile_bg(0, y, Wd, 300, "best_banner 1024x256")
    b = files["best_banner"]
    sheet.paste(b, ((Wd - 1024) // 2, y + 18), b)
    y += 300
    tile_bg(0, y, Wd, 520, "bg_festival 1080x1920 (shown at 1/4; right: with the play 35% #0B0820 overlay)")
    bg = files["bg_festival"].resize((270, 480), Image.LANCZOS)
    sheet.paste(bg, (40, y + 12))
    dim = Image.blend(bg, Image.new("RGB", bg.size, (0x0B, 0x08, 0x20)), 0.35)
    sheet.paste(dim, (340, y + 12))
    for f in (0.30, 0.45, 0.70, 0.86, 0.88):  # calm-band and scenery guides
        yy = y + 12 + int(480 * f)
        d.line([(640, yy), (700, yy)], fill=(0x90, 0x88, 0xB0))
        d.text((706, yy - 8), f"{f:.2f} H", font=font, fill=(0xD8, 0xD0, 0xE8))
    big = files["bg_festival"].crop((0, 1300, 1080, 1920)).resize((540, 310), Image.LANCZOS)
    sheet.paste(big, (800, y + 12))
    d.text((800, y + 330), "bg 0.68-1.0 H crop at 1/2", font=font, fill=(0xD8, 0xD0, 0xE8))
    SHEET.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(SHEET, optimize=True)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    AD_OUT.mkdir(parents=True, exist_ok=True)
    files = {}
    for t, fn in (("red", lantern_red), ("teal", lantern_teal), ("gold", lantern_gold),
                  ("violet", lantern_violet)):
        img, inner = render_object(fn)
        files[f"lantern_{t}"] = img
        hv = halves(img, inner)
        files[f"lantern_{t}_left"] = hv["left"]
        files[f"lantern_{t}_right"] = hv["right"]
    files["bonus_koi"], _ = render_object(bonus_koi)
    files["hazard_firecracker"], _ = render_object(hazard_firecracker)
    files["ui_life"] = ui_life()
    files["best_banner"] = best_banner()
    files["bg_festival"] = bg_festival()

    for key, im in files.items():
        im.save(OUT / f"{key}.png", optimize=True)
    for key in AD_KEYS:
        shutil.copyfile(OUT / f"{key}.png", AD_OUT / f"{key}.png")

    print("file                         size        KB   content-r")
    for key in files:
        p = OUT / f"{key}.png"
        with Image.open(p) as im:
            size, mode = im.size, im.mode
            r = content_radius(im) if size == (256, 256) else 0
        flag = "  OVER 116" if r > CONTENT_R else ""
        print(f"{key:28} {size[0]}x{size[1]:<6} {mode:5} {p.stat().st_size / 1024:7.1f}  "
              f"{r:6.1f}{flag}")
    contact_sheet(files)
    print("contact sheet:", SHEET.relative_to(ROOT))


if __name__ == "__main__":
    main()
