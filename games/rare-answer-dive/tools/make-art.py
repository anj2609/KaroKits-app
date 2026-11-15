"""Placeholder art for Rare Answer Dive (style card: abyss-porthole-glow).

Run: D:/AdForge/backend/.venv/Scripts/python tools/make-art.py
Draws every ad sprite at its asset type's exact size on transparent, copies them to adforge/sprites/,
draws the game's own art (backdrop, sub body) and a contact sheet for QA.
"""
import json
import math
import random
import shutil
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SPR = ROOT / "assets" / "sprites"
ADF = ROOT / "adforge" / "sprites"
QA = ROOT / "production" / "qa" / "evidence" / "rare-answer-dive"
SS = 4  # supersampling

SHALLOWS = (0x1B, 0x6F, 0xA8)
DEEP = (0x0A, 0x2A, 0x5E)
ABYSS = (0x04, 0x0B, 0x1F)
YELLOW = (0xFF, 0xD2, 0x3F)
SHADE = (0xC9, 0x8F, 0x00)
CYAN = (0x4F, 0xE3, 0xE0)
VIOLET = (0xB5, 0x8C, 0xFF)
CORAL = (0xFF, 0x6B, 0x5A)
MINT = (0x6E, 0xF2, 0xB0)
FOAM = (0xEA, 0xF6, 0xFF)
MIST = (0x8F, 0xB4, 0xD6)
INK = (0x06, 0x14, 0x2E)

TYPES = {k["key"]: k for k in json.loads((ROOT / "tools" / "asset-types.json").read_text("utf-8"))["kinds"]}


def rgba(c, a=255):
    return (c[0], c[1], c[2], a)


def mix(a, b, t):
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))


class Blend:
    """ImageDraw that alpha-blends each shape onto an RGBA image (plain ImageDraw replaces pixels)."""

    def __init__(self, img):
        self.img = img

    def __getattr__(self, name):
        def call(*a, **k):
            fill = k.get("fill")
            outline = k.get("outline")
            opaque = all(c is None or len(c) < 4 or c[3] == 255 for c in (fill, outline))
            if opaque:
                return getattr(ImageDraw.Draw(self.img), name)(*a, **k)
            layer = Image.new("RGBA", self.img.size, (0, 0, 0, 0))
            getattr(ImageDraw.Draw(layer), name)(*a, **k)
            self.img.alpha_composite(layer)
        return call


def canvas(w, h):
    return Image.new("RGBA", (w * SS, h * SS), (0, 0, 0, 0))


def finish(img, w, h):
    return img.resize((w, h), Image.LANCZOS)


def S(v):
    return v * SS


def radial(size, center, radius, inner, outer, power=1.0):
    """Radial gradient RGB image (size in big pixels)."""
    w, h = size
    img = Image.new("RGB", (w, h))
    px = img.load()
    cx, cy = center
    for y in range(h):
        for x in range(w):
            d = min(1.0, math.hypot(x - cx, y - cy) / radius) ** power
            px[x, y] = mix(inner, outer, d)
    return img


def paste_masked(base, fill, mask):
    layer = Image.new("RGBA", base.size, (0, 0, 0, 0))
    layer.paste(fill, (0, 0), mask)
    return Image.alpha_composite(base, layer)


def ellipse_mask(size, box):
    m = Image.new("L", size, 0)
    ImageDraw.Draw(m).ellipse(box, fill=255)
    return m


def overlay(base, draw_fn):
    layer = Image.new("RGBA", base.size, (0, 0, 0, 0))
    draw_fn(ImageDraw.Draw(layer))
    return Image.alpha_composite(base, layer)


def clip(layer, mask):
    a = layer.getchannel("A")
    from PIL import ImageChops
    layer.putalpha(ImageChops.multiply(a, mask))
    return layer


# ---------------------------------------------------------------- balloon (answer bubble)
def draw_balloon():
    w, h = 256, 256
    img = canvas(w, h)
    big = img.size
    r = S(122)
    c = (S(128), S(128))
    box = (c[0] - r, c[1] - r, c[0] + r, c[1] + r)
    mask = ellipse_mask(big, box)
    # body: deep teal centre glowing out to bright cyan rim, like a lit bubble
    small = radial((128, 128), (64, 70), 61, mix(DEEP, CYAN, 0.28), mix(CYAN, FOAM, 0.15), power=2.2)
    body = small.resize(big, Image.BICUBIC)
    img = paste_masked(img, body, mask)
    # inner rim line
    img = overlay(img, lambda d: d.ellipse((box[0] + S(6), box[1] + S(6), box[2] - S(6), box[3] - S(6)),
                                           outline=rgba(FOAM, 90), width=S(3)))
    # highlight arc top-left (white 30%) + small dot shine
    hl = Image.new("RGBA", big, (255, 255, 255, 0))
    d = ImageDraw.Draw(hl)
    d.arc((box[0] + S(22), box[1] + S(22), box[2] - S(22), box[3] - S(22)), 200, 262, fill=(255, 255, 255, 150), width=S(14))
    d.ellipse((S(70), S(56), S(92), S(78)), fill=(255, 255, 255, 190))
    hl = hl.filter(ImageFilter.GaussianBlur(S(1)))
    img = Image.alpha_composite(img, clip(hl, mask))
    # lower-right reflected light
    rl = Image.new("RGBA", big, rgba(MINT, 0))
    ImageDraw.Draw(rl).arc((box[0] + S(18), box[1] + S(18), box[2] - S(18), box[3] - S(18)), 20, 70,
                           fill=rgba(MINT, 120), width=S(6))
    img = Image.alpha_composite(img, clip(rl.filter(ImageFilter.GaussianBlur(S(2))), mask))
    return finish(img, w, h)


# ---------------------------------------------------------------- gem (treasure)
def draw_gem():
    w, h = 256, 256
    img = canvas(w, h)
    P = lambda x, y: (S(x), S(y))
    # brilliant cut, front view
    top_l, top_r = (78, 62), (178, 62)
    gl, gr = (24, 106), (232, 106)
    tip = (128, 228)
    crown_l, crown_r = (54, 80), (202, 80)
    outline = [P(*top_l), P(*top_r), P(*crown_r), P(*gr), P(*tip), P(*gl), P(*crown_l)]
    d = Blend(img)
    d.polygon(outline, fill=rgba(VIOLET))
    light, mid, dark = mix(VIOLET, FOAM, 0.55), VIOLET, mix(VIOLET, DEEP, 0.45)
    cy = mix(CYAN, FOAM, 0.2)
    facets = [
        ([top_l, top_r, (150, 106), (106, 106)], mix(VIOLET, FOAM, 0.35)),  # table
        ([top_l, (106, 106), gl, crown_l], light),
        ([crown_l, gl, top_l], mix(light, FOAM, 0.3)),
        ([top_r, crown_r, gr, (150, 106)], mid),
        ([crown_r, gr, top_r], mix(mid, DEEP, 0.15)),
        ([gl, (106, 106), tip], mix(VIOLET, CYAN, 0.45)),
        ([(106, 106), (150, 106), tip], cy),
        ([(150, 106), gr, tip], dark),
    ]
    for pts, col in facets:
        d.polygon([P(*p) for p in pts], fill=rgba(col))
    # facet lines
    for a, b in [(gl, gr), (top_l, (106, 106)), (top_r, (150, 106)), ((106, 106), tip), ((150, 106), tip),
                 (crown_l, top_l), (crown_r, top_r)]:
        d.line([P(*a), P(*b)], fill=rgba(FOAM, 110), width=S(2))
    d.line(outline + [outline[0]], fill=rgba(mix(VIOLET, INK, 0.55)), width=S(3), joint="curve")
    # sparkle shine on the table
    d.polygon([P(96, 70), P(124, 70), P(112, 96), P(90, 96)], fill=(255, 255, 255, 120))
    d.ellipse((S(62), S(84), S(72), S(94)), fill=(255, 255, 255, 220))
    return finish(img, w, h)


# ---------------------------------------------------------------- mascot (sub pilot: octopus captain)
def draw_mascot():
    w, h = 256, 256
    img = canvas(w, h)
    d = Blend(img)
    P = lambda x, y: (S(x), S(y))
    body = CORAL
    body_dark = mix(CORAL, DEEP, 0.3)
    body_light = mix(CORAL, FOAM, 0.35)
    # tentacles (behind first, darker)
    def tentacle(x0, y0, dx, curl, width, col):
        pts = []
        for i in range(24):
            t = i / 23
            x = x0 + dx * t + math.sin(t * math.pi * 1.2) * curl
            y = y0 + 70 * t - (t ** 3) * 18
            pts.append((x, y, width * (1 - 0.7 * t)))
        for x, y, r in pts:
            d.ellipse((S(x - r), S(y - r), S(x + r), S(y + r)), fill=rgba(col))
    tentacle(96, 168, -54, -10, 14, body_dark)
    tentacle(150, 170, 58, 12, 14, body_dark)
    tentacle(112, 172, -30, 8, 15, body)
    tentacle(136, 172, 34, -6, 15, body)
    tentacle(124, 174, 4, 14, 15, body)
    # suckers on front tentacles
    for x, y in [(104, 200), (100, 214), (142, 204), (148, 218), (132, 212)]:
        d.ellipse((S(x - 3.5), S(y - 3.5), S(x + 3.5), S(y + 3.5)), fill=rgba(body_light))
    # head/mantle
    mask = ellipse_mask(img.size, (S(62), S(54), S(194), S(186)))
    shade = radial((132, 132), (82, 50), 110, body_light, body_dark, power=1.3).resize((S(132), S(132)))
    full = Image.new("RGB", img.size)
    full.paste(shade, (S(62), S(54)))
    img = paste_masked(img, full, mask)
    d = Blend(img)
    # cheek spots
    d.ellipse(P(160, 130) + P(176, 142), fill=rgba(mix(CORAL, (255, 160, 170), 0.6), 200))
    # goggle eye facing right (large) + small far eye
    d.ellipse(P(130, 92) + P(184, 146), fill=rgba(YELLOW))
    d.ellipse(P(136, 98) + P(178, 140), fill=rgba(mix(CYAN, FOAM, 0.6)))
    d.ellipse(P(154, 108) + P(174, 130), fill=rgba(INK))
    d.ellipse(P(160, 111) + P(167, 118), fill=rgba(FOAM))
    d.line([P(130, 116), P(96, 108)], fill=rgba(INK), width=S(5))  # goggle strap
    d.ellipse(P(108, 104) + P(126, 128), fill=rgba(INK))
    d.ellipse(P(112, 108) + P(117, 113), fill=rgba(FOAM))
    # smile
    d.arc(P(146, 140) + P(178, 164), 20, 120, fill=rgba(INK), width=S(4))
    # captain cap
    d.chord(P(70, 30) + P(178, 110), 180, 360, fill=rgba(DEEP))
    d.rounded_rectangle(P(66, 64) + P(182, 78), radius=S(7), fill=rgba(mix(DEEP, INK, 0.4)))
    d.polygon([P(170, 66), P(214, 72), P(206, 80), P(172, 78)], fill=rgba(INK))  # visor to the right
    d.ellipse(P(116, 40) + P(136, 60), fill=rgba(YELLOW))  # badge
    d.ellipse(P(121, 45) + P(131, 55), fill=rgba(SHADE))
    d.arc(P(80, 36) + P(150, 90), 200, 250, fill=rgba(MIST, 150), width=S(4))  # cap shine
    # mantle shine
    d.arc(P(76, 90) + P(150, 170), 160, 210, fill=(255, 255, 255, 110), width=S(6))
    return finish(img, w, h)


# ---------------------------------------------------------------- lantern (sub lamp)
def draw_lantern():
    w, h = 256, 256
    img = canvas(w, h)
    d = Blend(img)
    P = lambda x, y: (S(x), S(y))
    # hanging ring + top cap
    d.ellipse(P(112, 6) + P(144, 38), outline=rgba(SHADE), width=S(8))
    d.polygon([P(96, 58), P(160, 58), P(146, 34), P(110, 34)], fill=rgba(SHADE))
    d.rounded_rectangle(P(76, 52) + P(180, 74), radius=S(10), fill=rgba(YELLOW))
    d.line([P(86, 58), P(170, 58)], fill=(255, 255, 255, 120), width=S(3))
    # glass globe (lit)
    gmask = ellipse_mask(img.size, (S(70), S(66), S(186), S(210)))
    glass = radial((116, 144), (58, 76), 80, (255, 255, 240), mix(CYAN, DEEP, 0.15), power=1.5).resize((S(116), S(144)))
    full = Image.new("RGB", img.size)
    full.paste(glass, (S(70), S(66)))
    img = paste_masked(img, full, gmask)
    d = Blend(img)
    # cage bars
    for x0 in (98, 128, 158):
        d.line([P(x0, 70), P(x0 + (x0 - 128) * 0.25, 138), P(x0, 206)], fill=rgba(SHADE), width=S(6), joint="curve")
    d.ellipse(P(70, 66) + P(186, 210), outline=rgba(SHADE), width=S(6))
    d.rounded_rectangle(P(68, 132) + P(188, 144), radius=S(6), fill=rgba(YELLOW))
    # filament glow
    d.ellipse(P(116, 104) + P(140, 128), fill=rgba(YELLOW, 230))
    d.ellipse(P(122, 110) + P(134, 122), fill=(255, 255, 255, 255))
    # glass shine
    d.arc(P(80, 78) + P(176, 200), 200, 250, fill=(255, 255, 255, 170), width=S(6))
    # bottom cap
    d.rounded_rectangle(P(84, 200) + P(172, 222), radius=S(10), fill=rgba(YELLOW))
    d.polygon([P(100, 220), P(156, 220), P(142, 244), P(114, 244)], fill=rgba(SHADE))
    d.ellipse(P(120, 238) + P(136, 252), fill=rgba(SHADE))
    return finish(img, w, h)


# ---------------------------------------------------------------- game's own art
def draw_sub():
    w, h = 512, 256
    img = canvas(w, h)
    d = Blend(img)
    P = lambda x, y: (S(x), S(y))
    # tail fins + propeller (left)
    d.polygon([P(70, 128), P(28, 70), P(52, 70), P(104, 118)], fill=rgba(SHADE))
    d.polygon([P(70, 140), P(28, 200), P(52, 200), P(104, 150)], fill=rgba(SHADE))
    d.rounded_rectangle(P(30, 120) + P(70, 148), radius=S(8), fill=rgba(mix(SHADE, INK, 0.3)))
    d.ellipse(P(10, 96) + P(34, 172), fill=rgba(MIST))
    d.ellipse(P(16, 104) + P(28, 164), fill=rgba(FOAM))
    # hull
    mask = ellipse_mask(img.size, (S(60), S(70), S(470), S(226)))
    hull = Image.new("RGB", img.size)
    hd = ImageDraw.Draw(hull)
    for y in range(S(70), S(226)):
        t = (y - S(70)) / S(156)
        col = mix(mix(YELLOW, FOAM, 0.25), YELLOW, min(1, t / 0.35)) if t < 0.35 else mix(YELLOW, SHADE, (t - 0.35) / 0.65 * 0.9)
        hd.line([(0, y), (img.size[0], y)], fill=col)
    img = paste_masked(img, hull, mask)
    d = Blend(img)
    # hatch tower where the pilot sits (open porthole ring)
    d.rounded_rectangle(P(196, 34) + P(316, 96), radius=S(26), fill=rgba(YELLOW))
    d.rounded_rectangle(P(196, 76) + P(316, 96), radius=S(8), fill=rgba(SHADE))
    d.line([P(212, 46), P(300, 46)], fill=(255, 255, 255, 140), width=S(4))
    # rivet band
    d.arc(P(60, 70) + P(470, 226), 200, 340, fill=rgba(SHADE, 130), width=S(3))
    for x in range(110, 440, 34):
        d.ellipse(P(x - 3, 182) + P(x + 3, 188), fill=rgba(SHADE))
    # portholes
    for cx in (300, 370):
        d.ellipse(P(cx - 24, 116) + P(cx + 24, 164), fill=rgba(SHADE))
        d.ellipse(P(cx - 18, 122) + P(cx + 18, 158), fill=rgba(DEEP))
        d.ellipse(P(cx - 18, 122) + P(cx + 18, 158), outline=rgba(CYAN, 150), width=S(2))
        d.arc(P(cx - 13, 127) + P(cx + 13, 153), 200, 260, fill=rgba(FOAM, 200), width=S(4))
    # nose cap (lamp mount on the right) + top shine
    d.rounded_rectangle(P(456, 136) + P(500, 152), radius=S(7), fill=rgba(SHADE))
    d.arc(P(84, 82) + P(450, 200), 205, 300, fill=(255, 255, 255, 120), width=S(6))
    return finish(img, w, h)


def draw_backdrop():
    w, h = 720, 1600
    img = Image.new("RGBA", (w, h))
    d = Blend(img)
    for y in range(h):
        t = y / (h - 1)
        col = mix(SHALLOWS, DEEP, t / 0.5) if t < 0.5 else mix(DEEP, ABYSS, (t - 0.5) / 0.5)
        d.line([(0, y), (w, y)], fill=rgba(col))
    # light shafts
    shafts = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shafts)
    for x, wd in [(120, 70), (300, 110), (520, 80), (640, 50)]:
        sd.polygon([(x, 0), (x + wd, 0), (x + wd * 2.4 - 140, 1100), (x - 140, 1100)], fill=rgba(FOAM, 14))
    img = Image.alpha_composite(img, shafts.filter(ImageFilter.GaussianBlur(18)))
    # side rock walls (soft rounded silhouettes, darker than water)
    rocks = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    rd = ImageDraw.Draw(rocks)
    rng = random.Random(7)
    for side in (0, 1):
        y = 300
        while y < h + 100:
            r = rng.randint(70, 140)
            x = (-r * 0.45 if side == 0 else w + r * 0.45) + rng.randint(-20, 20)
            t = min(1, y / h)
            rd.ellipse((x - r, y - r, x + r, y + r), fill=rgba(mix(DEEP, ABYSS, 0.3 + 0.6 * t), 230))
            y += rng.randint(70, 130)
    # seabed
    for i in range(9):
        cx = i * 95 + rng.randint(-20, 20)
        r = rng.randint(80, 130)
        rd.ellipse((cx - r, h - 60 - r * 0.4, cx + r, h + r), fill=rgba(mix(ABYSS, DEEP, 0.25)))
    img = Image.alpha_composite(img, rocks.filter(ImageFilter.GaussianBlur(2)))
    # plankton specks
    sp = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    spd = ImageDraw.Draw(sp)
    for _ in range(160):
        x, y = rng.uniform(0, w), rng.uniform(0, h)
        r = rng.uniform(1, 3.2)
        col = CYAN if rng.random() < 0.8 else VIOLET
        spd.ellipse((x - r, y - r, x + r, y + r), fill=rgba(col, rng.randint(50, 150)))
    img = Image.alpha_composite(img, sp)
    return img.convert("RGB")


AD = [
    ("balloon", "balloon", draw_balloon),
    ("gem", "gem", draw_gem),
    ("mascot", "mascot", draw_mascot),
    ("lantern", "lantern", draw_lantern),
]
OWN = [("sub", draw_sub), ("backdrop", draw_backdrop)]


def main():
    SPR.mkdir(parents=True, exist_ok=True)
    ADF.mkdir(parents=True, exist_ok=True)
    QA.mkdir(parents=True, exist_ok=True)
    made = []
    for key, t, fn in AD:
        im = fn()
        tw, th = TYPES[t]["width"], TYPES[t]["height"]
        assert im.size == (tw, th), (key, im.size, (tw, th))
        p = SPR / f"{key}.png"
        im.save(p)
        shutil.copy(p, ADF / p.name)
        made.append((key, im))
    for key, fn in OWN:
        im = fn()
        im.save(SPR / f"{key}.png")
        made.append((key, im))
    # contact sheet: ad sprites on abyss + checker strip, then own art
    cell = 200
    sheet = Image.new("RGBA", (cell * 4 + 50, cell * 2 + 140), rgba(ABYSS))
    for i, (key, im) in enumerate(made[:4]):
        x = 10 + i * (cell + 10)
        sheet.alpha_composite(im.resize((cell, cell), Image.LANCZOS), (x, 10))
        chk = Image.new("RGBA", (cell, cell), (200, 200, 200, 255))
        cd = ImageDraw.Draw(chk)
        for yy in range(0, cell, 20):
            for xx in range(0, cell, 20):
                if (xx + yy) // 20 % 2:
                    cd.rectangle((xx, yy, xx + 19, yy + 19), fill=(150, 150, 150, 255))
        chk.alpha_composite(im.resize((cell, cell), Image.LANCZOS))
        sheet.alpha_composite(chk.resize((cell // 2, cell // 2)), (x + cell // 4, cell + 20))
    sub = made[4][1].resize((400, 200), Image.LANCZOS)
    sheet.alpha_composite(sub, (120, cell + 130))
    bd = made[5][1].convert("RGBA").resize((90, 200), Image.LANCZOS)
    sheet.alpha_composite(bd, (660, cell + 130))
    sheet.save(QA / "sprites-sheet.png")
    print("ok", [(k, im.size) for k, im in made])


if __name__ == "__main__":
    main()
