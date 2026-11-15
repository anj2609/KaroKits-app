"""Placeholder art for Popcorn Panic (style card: marquee-velvet-gloss).

Run: D:/AdForge/backend/.venv/Scripts/python tools/make-art.py
Draws every ad sprite at its asset type's exact size (tools/asset-types.json) on transparent,
copies each to adforge/sprites/, draws the game's own backdrop (never an ad slot) and a QA sheet.
No words, no auras inside sprites: the game draws those around them.
"""
import json
import math
import shutil
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SPRITES = ROOT / "assets" / "sprites"
BACKS = ROOT / "assets" / "backgrounds"
ADF = ROOT / "adforge" / "sprites"
QA = ROOT / "production" / "qa" / "evidence" / "popcorn-panic"
SS = 4  # supersampling factor

TYPES = {k["key"]: k for k in json.loads((ROOT / "tools" / "asset-types.json").read_text("utf-8"))["kinds"]}

VELVET = (0x4A, 0x0E, 0x1C)
VELVET_DEEP = (0x2A, 0x07, 0x11)
PLUM = (0x5E, 0x1F, 0x4A)
EMBER = (0x7A, 0x2A, 0x12)
HOT = (0xE8, 0x50, 0x1E)
GOLD = (0xFF, 0xC8, 0x3D)
BULB_OFF = (0x8A, 0x5A, 0x2B)
CREAM = (0xFF, 0xF1, 0xD6)
BUTTER = (0xF2, 0xC1, 0x4E)

KERNELS = {
    "red": ((0xE5, 0x24, 0x3B), (0xFF, 0x9A, 0xA5)),
    "gold": ((0xFF, 0xB0, 0x20), (0xFF, 0xE4, 0x9A)),
    "blue": ((0x2F, 0x7B, 0xFF), (0xA9, 0xCB, 0xFF)),
    "green": ((0x2F, 0xBF, 0x71), (0xB2, 0xF0, 0xCE)),
}


# ---------- helpers ----------
def mix(a, b, t):
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))


def shade(c, f):
    return mix(c, (0, 0, 0), 1 - f) if f < 1 else mix(c, (255, 255, 255), f - 1)


def new(w, h):
    return Image.new("RGBA", (w * SS, h * SS), (0, 0, 0, 0))


def mask(w, h):
    return Image.new("L", (w * SS, h * SS), 0)


def s(v):
    return v * SS


def box(*v):
    return [x * SS for x in v]


def vgrad(w, h, stops):
    """Vertical gradient (list of (t, rgb)) as an RGBA image at supersampled size."""
    img = Image.new("RGBA", (1, h * SS))
    px = img.load()
    for y in range(h * SS):
        t = y / max(1, h * SS - 1)
        for i in range(len(stops) - 1):
            t0, c0 = stops[i]
            t1, c1 = stops[i + 1]
            if t0 <= t <= t1:
                px[0, y] = mix(c0, c1, (t - t0) / max(1e-6, t1 - t0)) + (255,)
                break
    return img.resize((w * SS, h * SS))


def hgrad(w, h, stops):
    return vgrad(h, w, stops).rotate(90, expand=True).transpose(Image.FLIP_LEFT_RIGHT).resize((w * SS, h * SS))


def radial(w, h, cx, cy, r, inner, outer):
    """Radial gradient centred at (cx, cy) (unscaled px), radius r."""
    small = Image.new("RGBA", (w, h))
    px = small.load()
    for y in range(h):
        for x in range(w):
            t = min(1.0, math.hypot(x - cx, y - cy) / r)
            px[x, y] = mix(inner, outer, t) + (255,)
    return small.resize((w * SS, h * SS), Image.BICUBIC)


def fill(dst, src, m):
    """Paint src through mask m onto dst."""
    dst.alpha_composite(Image.composite(src, Image.new("RGBA", dst.size, (0, 0, 0, 0)), m))


def solid(size, rgb, a=255):
    return Image.new("RGBA", size, rgb + (a,))


def soft(m, r):
    return m.filter(ImageFilter.GaussianBlur(r * SS))


def scale_alpha(m, a):
    return m.point(lambda v: int(v * a))


def finish(img, w, h):
    return img.resize((w, h), Image.LANCZOS)


def ellipse_mask(w, h, bb):
    m = mask(w, h)
    ImageDraw.Draw(m).ellipse(box(*bb), fill=255)
    return m


def poly_mask(w, h, pts):
    m = mask(w, h)
    ImageDraw.Draw(m).polygon([(x * SS, y * SS) for x, y in pts], fill=255)
    return m


# ---------- sprites ----------
def kernel_pts(cx, cy, rw, rh, n=160):
    """A candy kernel: an oval that narrows a little to a soft point at the bottom."""
    pts = []
    for i in range(n):
        a = 2 * math.pi * i / n
        x, y = math.cos(a), math.sin(a)
        k = 1 - 0.05 * max(0.0, y) ** 2  # a touch fuller at the top, like a candy-coated kernel
        pts.append((cx + rw * x * k, cy + rh * y))
    return pts


def draw_kernel(body, glint):
    W = H = 256
    img = new(W, H)
    cx, cy, rh = 128, 124, 116
    rw = rh * 0.85
    outer = poly_mask(W, H, kernel_pts(cx, cy, rw, rh))
    inner = poly_mask(W, H, kernel_pts(cx, cy - 2, rw - 6, rh - 6))
    # dark rim then glossy body
    fill(img, solid(img.size, shade(body, 0.45)), outer)
    fill(img, radial(W, H, 100, 86, 190, shade(body, 1.22), shade(body, 0.8)), inner)
    # soft darker lower half
    low = ImageChops.multiply(inner, soft(ellipse_mask(W, H, (10, 150, 246, 300)), 16))
    fill(img, solid(img.size, shade(body, 0.6)), scale_alpha(low, 0.4))
    # warm bounce light at the very bottom edge
    bounce = ImageChops.multiply(inner, soft(ellipse_mask(W, H, (70, 214, 186, 250)), 8))
    fill(img, solid(img.size, glint), scale_alpha(bounce, 0.35))
    # specular: big ellipse upper left (35%), small hot spot
    spec = ellipse_mask(W, H, (52, 30, 128, 118))
    spec = ImageChops.subtract(spec, ellipse_mask(W, H, (66, 44, 140, 132)))  # crescent glint
    spec = soft(spec.rotate(24, center=(s(90), s(74)), resample=Image.BICUBIC), 1.5)
    fill(img, solid(img.size, (255, 255, 255)), scale_alpha(ImageChops.multiply(spec, inner), 0.85))
    wide = soft(ellipse_mask(W, H, (56, 34, 132, 120)).rotate(24, center=(s(94), s(77)), resample=Image.BICUBIC), 6)
    fill(img, solid(img.size, (255, 255, 255)), scale_alpha(ImageChops.multiply(wide, inner), 0.35))
    # thin rim light on the right
    rim = ImageChops.subtract(inner, poly_mask(W, H, kernel_pts(cx - 5, cy - 2, rw - 8, rh - 8)))
    fill(img, solid(img.size, glint), scale_alpha(soft(rim, 1), 0.45))
    return finish(img, W, H)


def puff(d, cx, cy, r):
    d.ellipse(box(cx - r, cy - r, cx + r, cy + r), fill=255)


def popcorn_cluster(W, H, blobs):
    """Fluffy popcorn: cream circles, warm butter shading on the lower side of each blob."""
    layer = new(W, H)
    for (cx, cy, r) in blobs:
        m = mask(W, H)
        d = ImageDraw.Draw(m)
        for (dx, dy, rr) in ((0, 0, 1.0), (-0.55, 0.25, 0.7), (0.55, 0.2, 0.72), (0.05, -0.5, 0.65)):
            puff(d, cx + dx * r, cy + dy * r, r * rr)
        fill(layer, solid(layer.size, shade(BUTTER, 0.78)), m)
        core = mask(W, H)
        dc = ImageDraw.Draw(core)
        for (dx, dy, rr) in ((0, -0.04, 0.94), (-0.55, 0.2, 0.62), (0.55, 0.15, 0.64), (0.05, -0.54, 0.58)):
            puff(dc, cx + dx * r, cy + dy * r, r * rr)
        fill(layer, solid(layer.size, BUTTER), core)
        top = mask(W, H)
        dt = ImageDraw.Draw(top)
        for (dx, dy, rr) in ((-0.08, -0.16, 0.78), (-0.6, 0.08, 0.5), (0.45, 0.0, 0.52), (-0.02, -0.62, 0.5)):
            puff(dt, cx + dx * r, cy + dy * r, r * rr)
        fill(layer, solid(layer.size, CREAM), soft(top, 1.2))
        hi = ellipse_mask(W, H, (cx - r * 0.55, cy - r * 0.75, cx - r * 0.1, cy - r * 0.4))
        fill(layer, solid(layer.size, (255, 255, 255)), scale_alpha(soft(hi, 1.5), 0.8))
    return layer


def draw_popcorn():
    W = H = 256
    img = new(W, H)
    # bucket: tapered, scalloped top rim, red and cream stripes
    top_y, bot_y = 104, 246
    tl, tr, bl, br = 44, 212, 72, 184
    body = poly_mask(W, H, [(tl, top_y), (tr, top_y), (br, bot_y), (bl, bot_y)])
    d = ImageDraw.Draw(body)
    d.ellipse(box(bl, bot_y - 7, br, bot_y + 7), fill=255)
    stripes = new(W, H)
    ds = ImageDraw.Draw(stripes)
    n = 7
    for i in range(n):
        c = (0xE5, 0x24, 0x3B) if i % 2 == 0 else CREAM
        x0t = tl + (tr - tl) * i / n
        x1t = tl + (tr - tl) * (i + 1) / n
        x0b = bl + (br - bl) * i / n
        x1b = bl + (br - bl) * (i + 1) / n
        ds.polygon([(s(x0t), s(top_y)), (s(x1t), s(top_y)), (s(x1b), s(bot_y + 8)), (s(x0b), s(bot_y + 8))], fill=c + (255,))
    fill(img, stripes, body)
    # cylinder shading: dark at both sides, light streak left of centre
    sh = hgrad(W, H, [(0, (0, 0, 0)), (0.2, (0, 0, 0)), (0.42, (255, 255, 255)), (0.6, (0, 0, 0)), (1, (0, 0, 0))])
    side_dark = hgrad(W, H, [(0, (255,) * 3), (0.22, (0,) * 3), (0.7, (0,) * 3), (0.82, (255,) * 3), (1, (255,) * 3)]).convert("L")
    fill(img, solid(img.size, VELVET_DEEP), scale_alpha(ImageChops.multiply(body, side_dark), 0.42))
    fill(img, solid(img.size, (255, 255, 255)), scale_alpha(ImageChops.multiply(body, sh.convert("L")), 0.22))
    # base shadow
    base = ImageChops.multiply(body, soft(ellipse_mask(W, H, (40, 222, 216, 280)), 8))
    fill(img, solid(img.size, VELVET_DEEP), scale_alpha(base, 0.4))
    # popcorn heaped over the top (drawn before the rim so the rim sits in front)
    blobs = [(70, 92, 24), (186, 92, 24), (104, 74, 27), (152, 72, 27), (128, 50, 28),
             (88, 44, 20), (170, 42, 21), (128, 92, 22), (56, 106, 15), (200, 106, 15)]
    img.alpha_composite(popcorn_cluster(W, H, blobs))
    # scalloped gold rim band
    rim = mask(W, H)
    dr = ImageDraw.Draw(rim)
    dr.rounded_rectangle(box(38, 100, 218, 120), radius=s(6), fill=255)
    for i in range(9):
        x = 38 + 180 * (i + 0.5) / 9
        dr.ellipse(box(x - 10, 110, x + 10, 128), fill=255)
    fill(img, solid(img.size, shade(GOLD, 0.62)), rim)
    rim_in = mask(W, H)
    dri = ImageDraw.Draw(rim_in)
    dri.rounded_rectangle(box(40, 101, 216, 116), radius=s(5), fill=255)
    for i in range(9):
        x = 38 + 180 * (i + 0.5) / 9
        dri.ellipse(box(x - 8, 109, x + 8, 124), fill=255)
    fill(img, vgrad(W, H, [(0, GOLD), (0.42, (0xFF, 0xE4, 0x9A)), (0.5, GOLD), (1, BULB_OFF)]), rim_in)
    fill(img, solid(img.size, (255, 255, 255)), scale_alpha(soft(poly_mask(W, H, [(48, 103), (208, 103), (208, 106), (48, 106)]), 0.8), 0.6))
    return finish(img, W, H)


def draw_can():
    W = H = 256
    img = new(W, H)
    x0, x1, y0, y1 = 70, 186, 26, 236
    out = mask(W, H)
    d = ImageDraw.Draw(out)
    d.rounded_rectangle(box(x0, y0 + 12, x1, y1 - 10), radius=s(14), fill=255)
    d.polygon([(s(x0 + 2), s(y0 + 26)), (s(x0 + 14), s(y0 + 6)), (s(x1 - 14), s(y0 + 6)), (s(x1 - 2), s(y0 + 26))], fill=255)
    d.polygon([(s(x0 + 2), s(y1 - 22)), (s(x0 + 12), s(y1 - 4)), (s(x1 - 12), s(y1 - 4)), (s(x1 - 2), s(y1 - 22))], fill=255)
    d.ellipse(box(x0 + 12, y0, x1 - 12, y0 + 14), fill=255)
    d.ellipse(box(x0 + 12, y1 - 10, x1 - 12, y1 + 2), fill=255)
    metal = hgrad(W, H, [(0, (0x6E, 0x66, 0x6A)), (0.3, (0x9A, 0x92, 0x96)), (0.38, (0xF4, 0xF0, 0xEE)),
                         (0.5, (0xB8, 0xB0, 0xB4)), (0.75, (0x86, 0x7E, 0x82)), (1, (0x4C, 0x46, 0x4A))])
    fill(img, metal, out)
    # painted body: velvet red with a gold band and cream wave
    paint = mask(W, H)
    ImageDraw.Draw(paint).rectangle(box(x0, y0 + 30, x1, y1 - 24), fill=255)
    paint = ImageChops.multiply(paint, out)
    fill(img, solid(img.size, (0xC8, 0x1E, 0x34)), paint)
    band = mask(W, H)
    db = ImageDraw.Draw(band)
    pts = [(x0, 150)] + [(x0 + t, 140 + 10 * math.sin(t / 116 * 2 * math.pi)) for t in range(0, 117, 4)] + [(x1, 150)]
    pts2 = [(x0 + t, 172 + 10 * math.sin(t / 116 * 2 * math.pi + 0.6)) for t in range(116, -1, -4)]
    db.polygon([(s(x), s(y)) for x, y in pts + pts2], fill=255)
    fill(img, solid(img.size, GOLD), ImageChops.multiply(band, paint))
    wave = mask(W, H)
    pts3 = [(x0 + t, 176 + 8 * math.sin(t / 116 * 2 * math.pi + 0.6)) for t in range(0, 117, 4)]
    pts4 = [(x0 + t, 186 + 8 * math.sin(t / 116 * 2 * math.pi + 1.0)) for t in range(116, -1, -4)]
    ImageDraw.Draw(wave).polygon([(s(x), s(y)) for x, y in pts3 + pts4], fill=255)
    fill(img, solid(img.size, CREAM), ImageChops.multiply(wave, paint))
    # emblem: a cream star badge (no words)
    cx, cy = 128, 98
    star = [(cx + (30 if i % 2 == 0 else 13) * math.cos(-math.pi / 2 + i * math.pi / 5),
             cy + (30 if i % 2 == 0 else 13) * math.sin(-math.pi / 2 + i * math.pi / 5)) for i in range(10)]
    fill(img, solid(img.size, VELVET_DEEP), ellipse_mask(W, H, (cx - 38, cy - 38, cx + 38, cy + 38)))
    fill(img, solid(img.size, GOLD), poly_mask(W, H, star))
    # cylinder shading over the paint
    shade_l = hgrad(W, H, [(0, (200,) * 3), (0.28, (0,) * 3), (0.62, (0,) * 3), (1, (230,) * 3)]).convert("L")
    fill(img, solid(img.size, VELVET_DEEP), scale_alpha(ImageChops.multiply(paint, shade_l), 0.6))
    streak = hgrad(W, H, [(0, (0,) * 3), (0.33, (0,) * 3), (0.39, (255,) * 3), (0.46, (0,) * 3), (1, (0,) * 3)]).convert("L")
    fill(img, solid(img.size, (255, 255, 255)), scale_alpha(ImageChops.multiply(out, streak), 0.45))
    # lid: rim ellipse, recessed top, tab
    fill(img, solid(img.size, (0xD8, 0xD2, 0xD4)), ellipse_mask(W, H, (x0 + 14, y0 + 1, x1 - 14, y0 + 13)))
    fill(img, solid(img.size, (0x8C, 0x84, 0x88)), ellipse_mask(W, H, (x0 + 20, y0 + 3, x1 - 20, y0 + 11)))
    fill(img, solid(img.size, (0xC4, 0xBE, 0xC0)), ellipse_mask(W, H, (118, y0 + 3, 142, y0 + 9)))
    return finish(img, W, H)


def draw_ticket():
    W = H = 256
    tw, th = 224, 128
    t = Image.new("RGBA", (s(tw), s(th)), (0, 0, 0, 0))
    m = Image.new("L", t.size, 0)
    d = ImageDraw.Draw(m)
    d.rounded_rectangle([0, 0, s(tw) - 1, s(th) - 1], radius=s(10), fill=255)
    for y in (0, th):  # corner notches top/bottom at the perforation
        d.ellipse([s(160 - 10), s(y - 10), s(160 + 10), s(y + 10)], fill=0)
    for x in (0, tw):  # scallops left and right
        d.ellipse([s(x - 16), s(th / 2 - 16), s(x + 16), s(th / 2 + 16)], fill=0)
    body = Image.new("RGBA", t.size)
    body.alpha_composite(vgrad(tw, th, [(0, (0xFF, 0xD8, 0x66)), (1, (0xF2, 0xA8, 0x22))]))
    stub = Image.new("L", t.size, 0)
    ImageDraw.Draw(stub).rectangle([s(160), 0, s(tw), s(th)], fill=255)
    body.alpha_composite(Image.composite(vgrad(tw, th, [(0, (0xE5, 0x24, 0x3B)), (1, (0x9E, 0x14, 0x2A))]),
                                         Image.new("RGBA", t.size, (0, 0, 0, 0)), stub))
    db = ImageDraw.Draw(body)
    # inner deco border on the main part
    db.rounded_rectangle([s(14), s(14), s(148), s(th - 14)], radius=s(6), outline=shade(GOLD, 0.55) + (255,), width=s(3))
    # deco sunburst emblem
    cx, cy = 81, th / 2
    for i in range(12):
        a = i * math.pi / 6
        db.polygon([(s(cx), s(cy)), (s(cx + 44 * math.cos(a - 0.12)), s(cy + 44 * math.sin(a - 0.12))),
                    (s(cx + 44 * math.cos(a + 0.12)), s(cy + 44 * math.sin(a + 0.12)))], fill=(0xFF, 0xE4, 0x9A, 255))
    db.ellipse([s(cx - 24), s(cy - 24), s(cx + 24), s(cy + 24)], fill=VELVET + (255,))
    star = [(cx + (17 if i % 2 == 0 else 7.5) * math.cos(-math.pi / 2 + i * math.pi / 5),
             cy + (17 if i % 2 == 0 else 7.5) * math.sin(-math.pi / 2 + i * math.pi / 5)) for i in range(10)]
    db.polygon([(s(x), s(y)) for x, y in star], fill=GOLD + (255,))
    # stub: three cream bars like a barcode-ish deco
    for i, yy in enumerate(range(30, 100, 14)):
        db.rounded_rectangle([s(176), s(yy), s(210), s(yy + 6)], radius=s(3), fill=CREAM + (255 if i % 2 == 0 else 150,))
    # perforation
    for yy in range(14, th - 10, 10):
        db.ellipse([s(158), s(yy), s(162), s(yy + 4)], fill=VELVET_DEEP + (255,))
    # gloss
    gl = Image.new("L", t.size, 0)
    ImageDraw.Draw(gl).rounded_rectangle([s(6), s(6), s(tw - 6), s(34)], radius=s(8), fill=255)
    gl = gl.filter(ImageFilter.GaussianBlur(s(4)))
    body.alpha_composite(Image.composite(Image.new("RGBA", t.size, (255, 255, 255, 90)), Image.new("RGBA", t.size, (0, 0, 0, 0)), gl))
    t = Image.composite(body, t, m)
    t = t.rotate(-14, expand=True, resample=Image.BICUBIC)
    img = new(W, H)
    img.alpha_composite(t, (s(128) - t.width // 2, s(128) - t.height // 2))
    return finish(img, W, H)


def draw_coin():
    W = H = 256
    img = new(W, H)
    c = 128
    fill(img, solid(img.size, (0xB0, 0x6A, 0x10)), ellipse_mask(W, H, (8, 8, 248, 248)))
    fill(img, radial(W, H, 96, 84, 180, (0xFF, 0xE4, 0x9A), (0xE0, 0x90, 0x18)), ellipse_mask(W, H, (14, 14, 242, 242)))
    # milled ring
    ring = new(W, H)
    dr = ImageDraw.Draw(ring)
    for i in range(48):
        a = i * 2 * math.pi / 48
        dr.line([(s(c + 106 * math.cos(a)), s(c + 106 * math.sin(a))), (s(c + 116 * math.cos(a)), s(c + 116 * math.sin(a)))],
                fill=(0xB0, 0x6A, 0x10, 170), width=s(3))
    img.alpha_composite(ring)
    # recessed face
    fill(img, solid(img.size, (0xC8, 0x7C, 0x14)), ellipse_mask(W, H, (34, 34, 222, 222)))
    fill(img, radial(W, H, 150, 160, 170, (0xFF, 0xD0, 0x50), (0xF0, 0xA8, 0x28)), ellipse_mask(W, H, (40, 40, 216, 216)))
    # embossed popcorn-puff emblem: three bumps over a striped cup
    emb = mask(W, H)
    de = ImageDraw.Draw(emb)
    for (x, y, r) in ((104, 100, 22), (152, 100, 22), (128, 84, 26)):
        de.ellipse(box(x - r, y - r, x + r, y + r), fill=255)
    de.polygon([(s(90), s(112)), (s(166), s(112)), (s(154), s(178)), (s(102), s(178))], fill=255)
    sh = emb.transform(emb.size, Image.AFFINE, (1, 0, -s(4), 0, 1, -s(4)))
    fill(img, solid(img.size, (0xA8, 0x60, 0x0C)), soft(sh, 1))
    fill(img, vgrad(W, H, [(0, (0xFF, 0xF1, 0xC0)), (1, (0xFF, 0xB8, 0x30))]), emb)
    cut = mask(W, H)
    dc = ImageDraw.Draw(cut)
    for x in (113, 128, 143):
        dc.line([(s(x), s(118)), (s(x + (x - 128) * 0.2), s(172))], fill=255, width=s(4))
    fill(img, solid(img.size, (0xD0, 0x88, 0x18)), cut)
    # specular
    fill(img, solid(img.size, (255, 255, 255)), scale_alpha(soft(ellipse_mask(W, H, (46, 30, 120, 70)), 4), 0.45))
    return finish(img, W, H)


def draw_star():
    W = H = 256
    img = new(W, H)
    c = (128, 136)
    R, r = 122, 52

    def pts(R, r, cx=c[0], cy=c[1]):
        return [(cx + (R if i % 2 == 0 else r) * math.cos(-math.pi / 2 + i * math.pi / 5),
                 cy + (R if i % 2 == 0 else r) * math.sin(-math.pi / 2 + i * math.pi / 5)) for i in range(10)]

    outer = pts(R, r)
    fill(img, solid(img.size, (0xB0, 0x6A, 0x10)), poly_mask(W, H, outer))
    inner = pts(R - 9, r - 4)
    # bevelled facets: each arm split into a light and a dark half
    for i in range(10):
        a, b = inner[i], inner[(i + 1) % 10]
        light = 0.5 + 0.5 * math.cos(-math.pi / 2 + (i + 0.5) * math.pi / 5 + 2.3)
        col = mix((0xE8, 0x96, 0x14), (0xFF, 0xE4, 0x9A), light)
        fill(img, solid(img.size, col), poly_mask(W, H, [c, a, b]))
    # centre glow and specular
    fill(img, solid(img.size, (255, 255, 255)), scale_alpha(soft(poly_mask(W, H, [(110, 50), (124, 30), (126, 70)]), 2), 0.7))
    return finish(img, W, H)


def draw_backdrop(W=720, H=1584):
    """The game's own backdrop (never an ad slot): velvet curtains, bulb marquee, plum carpet."""
    S = 2
    img = Image.new("RGBA", (W * S, H * S), VELVET + (255,))
    d = ImageDraw.Draw(img)
    # curtain folds
    n = 18
    for i in range(n):
        x0 = i * W * S / n
        g = Image.new("RGBA", (int(W * S / n) + 2, 1))
        px = g.load()
        for x in range(g.width):
            t = x / g.width
            px[x, 0] = mix(VELVET_DEEP, shade(VELVET, 1.12), math.sin(t * math.pi) ** 1.5) + (255,)
        img.alpha_composite(g.resize((g.width, H * S)), (int(x0), 0))
    # velvet deep vignette in the middle (where the pan sits)
    v = Image.new("L", (W, H), 0)
    ImageDraw.Draw(v).ellipse([80, 260, W - 80, H - 300], fill=255)
    v = v.filter(ImageFilter.GaussianBlur(90)).resize(img.size)
    img.alpha_composite(Image.composite(Image.new("RGBA", img.size, VELVET_DEEP + (190,)), Image.new("RGBA", img.size, (0, 0, 0, 0)), v))
    # top valance with scallops and bulbs
    d.rectangle([0, 0, W * S, 96 * S], fill=VELVET_DEEP + (255,))
    for i in range(13):
        x = (i + 0.5) * W * S / 13
        d.ellipse([x - 30 * S, 70 * S, x + 30 * S, 120 * S], fill=VELVET_DEEP + (255,))
    d.rectangle([0, 92 * S, W * S, 96 * S], fill=BULB_OFF + (255,))
    for i in range(30):
        x = (i + 0.5) * W * S / 30
        col = GOLD if i % 3 else BULB_OFF
        d.ellipse([x - 5 * S, 40 * S, x + 5 * S, 50 * S], fill=col + (255,))
    # carpet band at the bottom
    fy = H - 220
    d.rectangle([0, fy * S, W * S, H * S], fill=PLUM + (255,))
    for i in range(-2, 40):
        x = i * 40 * S
        d.polygon([(x, fy * S), (x + 20 * S, (fy + 20) * S), (x, (fy + 40) * S), (x - 20 * S, (fy + 20) * S)],
                  fill=shade(PLUM, 0.8) + (255,))
    d.rectangle([0, (fy - 6) * S, W * S, fy * S], fill=GOLD + (255,))
    fg = Image.new("RGBA", (1, 220 * S))
    for y in range(220 * S):
        fg.putpixel((0, y), VELVET_DEEP + (int(150 * y / (220 * S)),))
    img.alpha_composite(fg.resize((W * S, 220 * S)), (0, fy * S))
    # ember warmth rising from below the pan
    e = Image.new("L", (W, H), 0)
    ImageDraw.Draw(e).ellipse([120, H - 520, W - 120, H - 240], fill=255)
    e = e.filter(ImageFilter.GaussianBlur(80)).resize(img.size)
    img.alpha_composite(Image.composite(Image.new("RGBA", img.size, EMBER + (120,)), Image.new("RGBA", img.size, (0, 0, 0, 0)), e))
    return img.resize((W, H), Image.LANCZOS).convert("RGB")


# ---------- run ----------
def main():
    sprites = {f"kernel_{k}": ("candy", (lambda b=b, g=g: draw_kernel(b, g))) for k, (b, g) in KERNELS.items()}
    sprites.update({
        "popcorn": ("popcorn", draw_popcorn),
        "drink_can": ("drink_can", draw_can),
        "ticket": ("ticket", draw_ticket),
        "coin": ("coin", draw_coin),
        "star": ("star", draw_star),
    })
    for p in (SPRITES, ADF, BACKS, QA):
        p.mkdir(parents=True, exist_ok=True)
    made = []
    for key, (atype, fn) in sprites.items():
        t = TYPES[atype]
        img = fn()
        assert img.size == (t["width"], t["height"]), (key, img.size)
        out = SPRITES / f"{key}.png"
        img.save(out)
        shutil.copyfile(out, ADF / f"{key}.png")
        made.append((key, img))
        print(f"{key}: {atype} {img.size[0]}x{img.size[1]}")
    draw_backdrop().save(BACKS / "lobby.png")
    print("backdrop: assets/backgrounds/lobby.png 720x1584")
    # QA sheet: sprites at half size on velvet and on a light check, so edges show
    cell = 140
    sheet = Image.new("RGBA", (cell * len(made), cell * 2), VELVET + (255,))
    chk = Image.new("RGBA", (cell * len(made), cell), (200, 200, 200, 255))
    dc = ImageDraw.Draw(chk)
    for y in range(0, cell, 10):
        for x in range(0, chk.width, 10):
            if (x // 10 + y // 10) % 2:
                dc.rectangle([x, y, x + 9, y + 9], fill=(235, 235, 235, 255))
    sheet.alpha_composite(chk, (0, cell))
    for i, (key, img) in enumerate(made):
        th = img.resize((128, 128), Image.LANCZOS)
        sheet.alpha_composite(th, (i * cell + 6, 6))
        sheet.alpha_composite(th, (i * cell + 6, cell + 6))
    sheet.convert("RGB").save(QA / "sprites-sheet.png")
    print("sheet:", QA / "sprites-sheet.png")


if __name__ == "__main__":
    main()
