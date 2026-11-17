"""Placeholder art for Drive-In Convoy (style card: neon-drive-in-night).

Run:  $ADFORGE_PYTHON tools/make-art.py
Writes the ad sprites (car, popcorn, coin, poster) at their asset types' exact sizes into assets/sprites/
and adforge/sprites/, the game's own backdrop (never an ad) into assets/sprites/, a QA sheet, and icon.png.
Everything is drawn at 4x and scaled down for clean edges. No words, no glows inside ad sprites.
"""
import json
import math
import random
import shutil
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SPR = ROOT / "assets" / "sprites"
ADF = ROOT / "adforge" / "sprites"
QA = ROOT / "production" / "qa" / "evidence" / "drive-in-convoy"
for p in (SPR, ADF, QA):
    p.mkdir(parents=True, exist_ok=True)

TYPES = {k["key"]: k for k in json.load(open(ROOT / "tools" / "asset-types.json"))["kinds"]}

# --- palette (style card) ---------------------------------------------------------------------------
NIGHT = "#120B26"
SCREEN = "#2A1A55"
STALL = "#4A3A7A"
LIME = "#C6FF3D"
LIME_D = "#7FB000"
ROSE = "#FF3D81"
CYAN = "#35E6FF"
AMBER = "#FFB020"
VIOLET = "#9B6BFF"
MINT = "#F4FFF0"
CREAM = "#FFF4E0"
INK = "#140A2A"

S = 4  # supersample


def rgb(c, a=255):
    c = c.lstrip("#")
    return (int(c[0:2], 16), int(c[2:4], 16), int(c[4:6], 16), a)


def mix(c1, c2, t):
    a, b = rgb(c1), rgb(c2)
    return "#%02X%02X%02X" % tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def canvas(w, h, bg=None):
    im = Image.new("RGBA", (w * S, h * S), rgb(bg) if bg else (0, 0, 0, 0))
    return im, ImageDraw.Draw(im)


def finish(im, w, h):
    return im.resize((w, h), Image.LANCZOS)


def P(*xy):
    """Scale coordinates by the supersample factor."""
    return [v * S for v in xy]


def size_of(key):
    t = TYPES[key]
    return t["width"], t["height"]


# --- car: a 1950s finned cruiser, side view facing right ----------------------------------------------
def make_car():
    w, h = size_of("car")
    im, d = canvas(w, h)
    body = MINT
    shade = mix(MINT, VIOLET, 0.35)
    ol = 5 * S
    # body silhouette: long low hull with a tail fin at the back (left) and a rounded nose (right)
    hull = [(14, 150), (16, 128), (24, 116), (40, 112), (30, 92), (50, 96), (66, 110), (84, 108),
            (104, 84), (124, 78), (168, 78), (186, 84), (204, 106), (228, 112), (242, 124), (244, 146),
            (238, 166), (18, 166)]
    pts = [(x * S, y * S) for x, y in hull]
    d.polygon(pts, fill=rgb(body))
    # lower shade band and chrome side strip
    d.rectangle(P(16, 146, 242, 166), fill=rgb(shade))
    d.polygon([(x * S, y * S) for x, y in [(40, 132), (230, 130), (234, 136), (40, 138)]], fill=rgb(CYAN))
    # windows (greenhouse): screen-glow glass with a cyan glint
    d.polygon([(x * S, y * S) for x, y in [(96, 108), (110, 88), (140, 86), (140, 108)]], fill=rgb(SCREEN))
    d.polygon([(x * S, y * S) for x, y in [(148, 108), (148, 86), (176, 88), (194, 108)]], fill=rgb(SCREEN))
    d.polygon([(x * S, y * S) for x, y in [(114, 104), (122, 90), (128, 90), (120, 104)]], fill=rgb(CYAN, 200))
    d.polygon([(x * S, y * S) for x, y in [(156, 104), (156, 92), (162, 92), (162, 104)]], fill=rgb(CYAN, 160))
    d.line(P(144, 84, 144, 110), fill=rgb(INK), width=4 * S)
    # door seam and handle
    d.line(P(146, 112, 146, 160), fill=rgb(shade), width=3 * S)
    d.rounded_rectangle(P(126, 118, 140, 122), radius=2 * S, fill=rgb(INK))
    # outline
    d.line(pts + [pts[0]], fill=rgb(INK), width=ol, joint="curve")
    # rear (fin) light and headlight
    d.ellipse(P(24, 120, 36, 132), fill=rgb(ROSE), outline=rgb(INK), width=3 * S)
    d.ellipse(P(228, 118, 244, 134), fill=rgb(AMBER), outline=rgb(INK), width=3 * S)
    d.ellipse(P(233, 121, 238, 126), fill=rgb(CREAM))
    # bumpers
    d.rounded_rectangle(P(6, 154, 30, 166), radius=5 * S, fill=rgb(CREAM), outline=rgb(INK), width=3 * S)
    d.rounded_rectangle(P(226, 152, 250, 164), radius=5 * S, fill=rgb(CREAM), outline=rgb(INK), width=3 * S)
    # wheels with arches
    for cx in (68, 196):
        d.ellipse(P(cx - 28, 138, cx + 28, 194), fill=rgb(INK))
        d.ellipse(P(cx - 24, 142, cx + 24, 190), fill=rgb("#2B2140"))
        d.ellipse(P(cx - 13, 153, cx + 13, 179), fill=rgb(CREAM), outline=rgb(INK), width=3 * S)
        d.ellipse(P(cx - 5, 161, cx + 5, 171), fill=rgb(VIOLET))
    # top highlight along the roof
    d.line(P(112, 82, 166, 82), fill=rgb(CREAM), width=3 * S)
    return finish(im, w, h)


# --- popcorn: a striped tub heaped with popcorn ----------------------------------------------------------
def make_popcorn():
    w, h = size_of("popcorn")
    im, d = canvas(w, h)
    rnd = random.Random(7)
    top_y, bot_y = 104, 240
    lt, rt, lb, rb = 50, 206, 78, 178
    # popcorn heap first (behind the tub's rim)
    puffs = []
    for i in range(34):
        a = rnd.uniform(math.pi * 1.02, math.pi * 1.98)
        r = rnd.uniform(0.15, 1.0)
        x = 128 + math.cos(a) * 74 * r
        y = 108 + math.sin(a) * 82 * r
        puffs.append((x, y, rnd.uniform(13, 19)))
    puffs.sort(key=lambda p: p[1])
    for x, y, r in puffs:
        d.ellipse(P(x - r - 2.5, y - r - 2.5, x + r + 2.5, y + r + 2.5), fill=rgb(INK))
    for x, y, r in puffs:
        d.ellipse(P(x - r, y - r, x + r, y + r), fill=rgb(CREAM))
        d.ellipse(P(x - r * 0.2, y - r * 0.1, x + r * 0.7, y + r * 0.7), fill=rgb(mix(CREAM, AMBER, 0.45)))
        d.ellipse(P(x - r * 0.6, y - r * 0.6, x - r * 0.1, y - r * 0.15), fill=rgb("#FFFFFF"))
    # tub: tapered, red/cream vertical stripes
    tub = Image.new("RGBA", im.size, (0, 0, 0, 0))
    td = ImageDraw.Draw(tub)
    n = 7
    for i in range(n):
        t0, t1 = i / n, (i + 1) / n
        q = [((lt + (rt - lt) * t0) * S, top_y * S), ((lt + (rt - lt) * t1) * S, top_y * S),
             ((lb + (rb - lb) * t1) * S, bot_y * S), ((lb + (rb - lb) * t0) * S, bot_y * S)]
        td.polygon(q, fill=rgb(ROSE if i % 2 == 0 else CREAM))
    # side shading for roundness
    td.polygon([(lt * S, top_y * S), ((lt + 18) * S, top_y * S), ((lb + 12) * S, bot_y * S), (lb * S, bot_y * S)],
               fill=rgb(INK, 60))
    im.alpha_composite(tub)
    outline = [(lt * S, top_y * S), (rt * S, top_y * S), (rb * S, bot_y * S), (lb * S, bot_y * S)]
    d.line(outline + [outline[0]], fill=rgb(INK), width=5 * S, joint="curve")
    # rim band
    d.rounded_rectangle(P(lt - 6, top_y - 6, rt + 6, top_y + 12), radius=6 * S, fill=rgb(AMBER), outline=rgb(INK), width=4 * S)
    # a blank label oval (where a brand logo would go; no words)
    d.ellipse(P(96, 150, 160, 204), fill=rgb(SCREEN), outline=rgb(INK), width=4 * S)
    star(d, 128, 177, 18, 8, AMBER)
    return finish(im, w, h)


def star(d, cx, cy, ro, ri, fill, n=5, outline=None, rot=-90):
    pts = []
    for i in range(n * 2):
        r = ro if i % 2 == 0 else ri
        a = math.radians(rot + i * 180 / n)
        pts.append(((cx + math.cos(a) * r) * S, (cy + math.sin(a) * r) * S))
    d.polygon(pts, fill=rgb(fill), outline=rgb(outline) if outline else None)


# --- coin: an amber drive-in token, film reel embossed ------------------------------------------------------
def make_coin():
    w, h = size_of("coin")
    im, d = canvas(w, h)
    c, R = 128, 124
    edge = mix(AMBER, "#7A3A00", 0.45)
    d.ellipse(P(c - R, c - R, c + R, c + R), fill=rgb(INK))
    d.ellipse(P(c - R + 5, c - R + 5, c + R - 5, c + R - 5), fill=rgb(edge))
    d.ellipse(P(c - R + 14, c - R + 14, c + R - 14, c + R - 22), fill=rgb(AMBER))
    # rim of notches
    for i in range(36):
        a = math.radians(i * 10)
        x0, y0 = c + math.cos(a) * (R - 10), c + math.sin(a) * (R - 10)
        d.ellipse(P(x0 - 2.5, y0 - 2.5, x0 + 2.5, y0 + 2.5), fill=rgb(mix(AMBER, CREAM, 0.5)))
    # inner face
    r2 = 86
    d.ellipse(P(c - r2, c - r2 - 4, c + r2, c + r2 - 4), fill=rgb(mix(AMBER, "#FFD77A", 0.5)), outline=rgb(edge), width=5 * S)
    # film reel emboss
    rr = 54
    cy = c - 4
    d.ellipse(P(c - rr, cy - rr, c + rr, cy + rr), fill=rgb(edge))
    d.ellipse(P(c - rr + 6, cy - rr + 6, c + rr - 6, cy + rr - 6), fill=rgb(AMBER))
    for i in range(5):
        a = math.radians(-90 + i * 72)
        x, y = c + math.cos(a) * 30, cy + math.sin(a) * 30
        d.ellipse(P(x - 13, y - 13, x + 13, y + 13), fill=rgb(edge))
    d.ellipse(P(c - 8, cy - 8, c + 8, cy + 8), fill=rgb(edge))
    # shine
    d.arc(P(c - R + 26, c - R + 26, c + R - 26, c + R - 26), 200, 250, fill=rgb(CREAM), width=7 * S)
    return finish(im, w, h)


# --- poster: a retro night-movie poster (no words) --------------------------------------------------------
def make_poster():
    w, h = size_of("poster")
    im, d = canvas(w, h, NIGHT)
    # sky gradient
    for y in range(h * S):
        t = y / (h * S)
        d.line([(0, y), (w * S, y)], fill=rgb(mix("#3B1E6E", "#FF3D81", max(0, t - 0.35) * 1.1) if t > 0.35 else mix("#1A0E3A", "#3B1E6E", t / 0.35)))
    rnd = random.Random(3)
    for _ in range(60):
        x, y = rnd.uniform(0, w), rnd.uniform(0, h * 0.45)
        r = rnd.choice((1, 1, 1.5, 2))
        d.ellipse(P(x - r, y - r, x + r, y + r), fill=rgb(CREAM, 220))
    # big setting sun with stripes
    sx, sy, sr = 384, 300, 150
    sun = Image.new("RGBA", im.size, (0, 0, 0, 0))
    sd = ImageDraw.Draw(sun)
    for y in range(int((sy - sr) * S), int((sy + sr) * S)):
        t = (y / S - (sy - sr)) / (2 * sr)
        sd.line([(0, y), (w * S, y)], fill=rgb(mix(AMBER, ROSE, t)))
    mask = Image.new("L", im.size, 0)
    md = ImageDraw.Draw(mask)
    md.ellipse(P(sx - sr, sy - sr, sx + sr, sy + sr), fill=255)
    for i, yy in enumerate(range(250, 320, 16)):
        md.rectangle(P(0, yy, w, yy + 4 + i * 1.5), fill=0)
    im.paste(sun, (0, 0), mask)
    # mountains
    d.polygon([(x * S, y * S) for x, y in [(0, 360), (90, 280), (170, 340), (260, 300), (330, 350), (0, 400)]], fill=rgb("#2A1250"))
    d.polygon([(x * S, y * S) for x, y in [(420, 350), (520, 270), (600, 330), (680, 290), (768, 340), (768, 400), (420, 400)]], fill=rgb("#2A1250"))
    # ground and road perspective in neon lines
    d.rectangle(P(0, 360, w, h), fill=rgb(NIGHT))
    for i in range(1, 9):
        y = 360 + (i / 8) ** 2 * 152
        d.line(P(0, y, w, y), fill=rgb(VIOLET, 150), width=2 * S)
    for i in range(-8, 9):
        d.line(P(384 + i * 12, 360, 384 + i * 110, h), fill=rgb(VIOLET, 150), width=2 * S)
    d.polygon([(x * S, y * S) for x, y in [(360, 360), (408, 360), (560, 512), (208, 512)]], fill=rgb(SCREEN))
    for y0 in (372, 400, 446):
        k = (y0 - 360) / 152
        d.rectangle(P(384 - 2 - k * 4, y0, 384 + 2 + k * 4, y0 + 8 + k * 26), fill=rgb(LIME))
    # palm silhouettes
    for px, flip in ((70, 1), (700, -1)):
        d.line(P(px, 512, px + 14 * flip, 330), fill=rgb(INK), width=12 * S)
        for a in (-160, -120, -60, -20, -90):
            ang = math.radians(a)
            x2 = px + 14 * flip + math.cos(ang) * 90
            y2 = 330 + math.sin(ang) * 40 + 30
            d.line(P(px + 14 * flip, 330, x2, y2), fill=rgb(INK), width=10 * S)
    # a heart-shaped couple-in-a-car silhouette: the hero car on the road, tiny
    car = make_car().resize((150, 150), Image.LANCZOS)
    im_small = finish(im, w, h)
    im_small.alpha_composite(car, (int(384 - 75 + 40), 340))
    # neon frame line inside the poster edges (picture content, not an effect)
    fd = ImageDraw.Draw(im_small)
    fd.rectangle((10, 10, w - 11, h - 11), outline=rgb(CYAN), width=3)
    return im_small


# --- the game's own backdrop (never an ad) ------------------------------------------------------------
def make_backdrop():
    w, h = 720, 1280
    im = Image.new("RGBA", (w, h), rgb(NIGHT))
    d = ImageDraw.Draw(im)
    for y in range(0, 360):
        d.line([(0, y), (w, y)], fill=rgb(mix("#1E1240", NIGHT, y / 360)))
    rnd = random.Random(11)
    for _ in range(90):
        x, y = rnd.uniform(0, w), rnd.uniform(0, 340)
        r = rnd.choice((1, 1, 1.5))
        d.ellipse((x - r, y - r, x + r, y + r), fill=rgb(CREAM, rnd.randint(110, 230)))
    # distant tree line
    pts = [(0, 330)]
    for x in range(0, w + 30, 30):
        pts.append((x, 318 - rnd.uniform(0, 26)))
    pts += [(w, 360), (0, 360)]
    d.polygon(pts, fill=rgb("#0C0720"))
    # asphalt speckle (subtle, no grain overlay)
    for _ in range(2200):
        x, y = rnd.uniform(0, w), rnd.uniform(360, h)
        d.point((x, y), fill=rgb(mix(NIGHT, STALL, rnd.uniform(0.15, 0.4))))
    return im


# --- write everything -----------------------------------------------------------------------------------
AD = {"car": make_car, "popcorn": make_popcorn, "coin": make_coin, "poster": make_poster}
made = {}
for key, fn in AD.items():
    img = fn()
    assert img.size == size_of(key), (key, img.size)
    img.save(SPR / f"{key}.png")
    shutil.copy(SPR / f"{key}.png", ADF / f"{key}.png")
    made[key] = img
make_backdrop().save(SPR / "backdrop.png")

# QA sheet: every ad sprite on the night lot, on a Screen glow disc like the game shows them
sheet = Image.new("RGBA", (1180, 560), rgb(NIGHT))
sd = ImageDraw.Draw(sheet)
x = 20
for key in ("car", "popcorn", "coin"):
    sd.rounded_rectangle((x - 6, 134, x + 262, 402), radius=24, fill=rgb(SCREEN))
    sheet.alpha_composite(made[key], (x, 140))
    x += 290
sheet.alpha_composite(made["poster"].resize((300, 200), Image.LANCZOS), (x - 10, 40))
sheet.alpha_composite(made["car"].resize((96, 96), Image.LANCZOS).rotate(90, expand=True), (x + 20, 300))
sheet.alpha_composite(made["popcorn"].resize((96, 96), Image.LANCZOS), (x + 130, 300))
sheet.alpha_composite(made["coin"].resize((96, 96), Image.LANCZOS), (x + 130, 420))
sheet.convert("RGB").save(QA / "sprites-sheet.png")

# --- app icon ---------------------------------------------------------------------------------------------
sys.path.insert(0, str(ROOT / "tools"))
from icon_kit import Icon  # noqa: E402

ic = Icon(top="#3A1F78", bottom=NIGHT)
ic.backdrop(SPR / "backdrop.png", dim=0.2, focus=(0.5, 0.3))


def lot(d, s):
    # the glowing big screen up top and painted bays under the car
    d.rounded_rectangle((150, 70, 874, 380), radius=36, fill=rgb(SCREEN), outline=rgb(CYAN), width=14)
    d.rounded_rectangle((150, 70, 874, 380), radius=36, outline=rgb(CYAN, 70), width=40)
    for i, x in enumerate((60, 380, 644, 964)):
        d.line((x, 560, x, 1024), fill=rgb(STALL), width=16)
    # neon bay plate (lime ring) under the hero, as the game draws it
    d.rounded_rectangle((170, 470, 854, 930), radius=60, outline=rgb(LIME, 80), width=46)
    d.rounded_rectangle((170, 470, 854, 930), radius=60, outline=rgb(LIME), width=16)
    # roof arrow chevron on the front edge (right)
    d.line([(890, 610), (960, 700), (890, 790)], fill=rgb(CREAM), width=26, joint="curve")


ic.draw(lot)
ic.add(made["poster"], center=(0.5, 0.22), height=0.26, shadow=False)
ic.glow(ROSE, center=(0.5, 0.68), radius=0.36, strength=0.35)
ic.add(SPR / "car.png", center=(0.5, 0.64), height=0.82, angle=4)
ic.add(SPR / "popcorn.png", center=(0.16, 0.86), height=0.24, angle=10)
ic.sparkles(AMBER, n=5, keep_clear=(0.5, 0.62, 0.34))
ic.save(ROOT, "drive-in-convoy")
print("art written:", ", ".join(f"{k} {v.size[0]}x{v.size[1]}" for k, v in made.items()), "+ backdrop 720x1280 + icon.png")
