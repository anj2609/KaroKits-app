"""Placeholder art + app icon for Stripe Bottle Sand Art (style card: seaside-stall-glass).
Run: $ADFORGE_PYTHON tools/make-art.py"""
import json
import math
import shutil
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
from icon_kit import Icon  # noqa: E402

GAME_ID = "stripe-bottle-sand-art"
SPR = ROOT / "assets" / "sprites"
AF = ROOT / "adforge" / "sprites"
EV = ROOT / "production" / "qa" / "evidence" / GAME_ID
for p in (SPR, AF, EV):
    p.mkdir(parents=True, exist_ok=True)

SEA, DEEP, SKY, WHITE = "#1F5FA8", "#143F73", "#CFEFF3", "#FFFFFF"
SUN, WOOD, WOODD, INK, CORAL = "#FFC83D", "#B7A58F", "#7C6B58", "#1B2A3A", "#EF5B45"
SANDS = ["#E8452F", "#F5A524", "#F4E04D", "#58B368", "#2FA8C9", "#7A5BC4"]
SS = 4  # supersample

types = {k["key"]: (k["width"], k["height"]) for k in json.loads((ROOT / "tools/asset-types.json").read_text())["kinds"]}


def canvas(key):
    w, h = types[key]
    return Image.new("RGBA", (w * SS, h * SS), (0, 0, 0, 0)), w, h


def fin(im, w, h):
    return im.resize((w, h), Image.LANCZOS)


def S(v):
    return [int(round(x * SS)) for x in v]


def poly(pts):
    return [(x * SS, y * SS) for x, y in pts]


def mask_of(im):
    return im.getchannel("A")


def paste_clipped(base, layer, mask):
    layer = layer.copy()
    a = layer.getchannel("A")
    from PIL import ImageChops
    layer.putalpha(ImageChops.multiply(a, mask))
    base.alpha_composite(layer)


# ---------------------------------------------------------------- drink bottle
def bottle_profile():
    pts_r = []
    y = 40.0
    while y <= 241:
        if y < 52:
            hw = 25
        elif y < 60:
            hw = 25 - (y - 52) * 0.8
        elif y < 86:
            hw = 19
        elif y < 138:
            t = (y - 86) / 52
            hw = 19 + (63 - 19) * (1 - math.cos(t * math.pi / 2)) ** 0.8 if t < 1 else 63
            hw = 19 + (63 - 19) * math.sin(t * math.pi / 2) ** 2
        elif y < 214:
            hw = 63
        else:
            t = (y - 214) / 27
            hw = 63 - 63 * (1 - math.sqrt(max(0, 1 - t * t))) ** 1.0 * 0.45 - 0
            hw = 63 * math.sqrt(max(0.0, 1 - t ** 3)) * 0.0 + 63 - (63 - 44) * t ** 2.5 - (44 * max(0, (t - 0.8) / 0.2) ** 2)
        pts_r.append((128 + hw, y))
        y += 1
    pts_l = [(256 - x, yy) for x, yy in reversed(pts_r)]
    return pts_r + pts_l


def bottle_sprite(sand=None):
    im, w, h = canvas("drink_bottle")
    prof = poly(bottle_profile())
    body = Image.new("L", im.size, 0)
    ImageDraw.Draw(body).polygon(prof, fill=255)
    # glass fill: sky wash, fairly solid so it reads on any backdrop
    glass = Image.new("RGBA", im.size, (207, 239, 243, 235))
    gd = ImageDraw.Draw(glass)
    # soft lower tint for depth
    gd.rectangle(S([0, 150, 256, 256]), fill=(170, 220, 232, 240))
    if sand:
        for i, c in enumerate(sand):
            y0 = 218 - (i + 1) * 22
            y1 = 218 - i * 22
            gd.rectangle(S([0, y0, 256, y1 + (30 if i == 0 else 0)]), fill=c)
            gd.rectangle(S([0, y0, 256, y0 + 2]), fill=tuple(max(0, int(int(c[j:j+2], 16) * 0.75)) for j in (1, 3, 5)) + (255,))
    paste_clipped(im, glass, body)
    d = ImageDraw.Draw(im)
    # rim stroke (left white, rest ink-ish blue)
    d.line(prof + [prof[0]], fill=(27, 42, 58, 255), width=3 * SS, joint="curve")
    # label paper
    d.rounded_rectangle(S([76, 118, 180, 192]), radius=6 * SS, fill=WHITE, outline=INK, width=3 * SS)
    d.rectangle(S([82, 126, 174, 134]), fill=SEA)
    d.rectangle(S([82, 176, 174, 184]), fill=SUN)
    d.ellipse(S([116, 143, 140, 167]), fill=SUN, outline=INK, width=2 * SS)
    for k in range(5):
        a = k * 2 * math.pi / 5 - math.pi / 2
        d.line(S([128, 155, 128 + 14 * math.cos(a), 155 + 14 * math.sin(a)]), fill=INK, width=2 * SS)
    # highlights
    hl = Image.new("RGBA", im.size, (0, 0, 0, 0))
    hd = ImageDraw.Draw(hl)
    hd.rounded_rectangle(S([72, 100, 78, 205]), radius=3 * SS, fill=(255, 255, 255, 140))
    hd.rounded_rectangle(S([116 - 24 + 24, 62, 120, 84]), radius=2 * SS, fill=(255, 255, 255, 140))
    hd.rounded_rectangle(S([176, 196, 182, 218]), radius=3 * SS, fill=(255, 255, 255, 120))
    paste_clipped(im, hl, body)
    # lip ring and cork
    d = ImageDraw.Draw(im)
    d.rounded_rectangle(S([101, 40, 155, 50]), radius=4 * SS, outline=INK, width=3 * SS, fill=(255, 255, 255, 90))
    d.rounded_rectangle(S([108, 12, 148, 46]), radius=7 * SS, fill=WOOD, outline=INK, width=3 * SS)
    for yy in (22, 31, 39):
        d.line(S([113, yy, 143, yy + 1]), fill=WOODD, width=2 * SS)
    d.line(S([113, 17, 143, 17]), fill=(255, 255, 255, 150), width=2 * SS)
    return fin(im, w, h)


# ---------------------------------------------------------------- gift box
def gift_sprite():
    im, w, h = canvas("gift_box")
    d = ImageDraw.Draw(im)
    # bow loops behind
    for sx in (-1, 1):
        pts = [(128, 62), (128 + sx * 20, 28), (128 + sx * 56, 24), (128 + sx * 62, 48), (128 + sx * 34, 66)]
        d.polygon(poly(pts), fill=SUN, outline=INK)
        d.line(poly(pts + [pts[0]]), fill=INK, width=3 * SS, joint="curve")
        d.line(poly([(128 + sx * 22, 58), (128 + sx * 44, 38)]), fill="#E0A21F", width=3 * SS)
    # body
    d.rounded_rectangle(S([42, 104, 214, 236]), radius=10 * SS, fill=SEA, outline=INK, width=4 * SS)
    d.rectangle(S([46, 218, 210, 232]), fill=DEEP)
    # white stripes pattern (awning)
    for x in range(54, 210, 28):
        d.rectangle(S([x, 138, x + 12, 214]), fill=(255, 255, 255, 70))
    # lid
    d.rounded_rectangle(S([30, 78, 226, 124]), radius=9 * SS, fill="#2C78C8", outline=INK, width=4 * SS)
    d.rectangle(S([36, 82, 220, 90]), fill=(255, 255, 255, 90))
    # ribbon
    d.rectangle(S([112, 78, 144, 124]), fill=SUN, outline=INK, width=3 * SS)
    d.rectangle(S([112, 124, 144, 232]), fill=SUN)
    d.line(S([112, 124, 112, 233]), fill=INK, width=3 * SS)
    d.line(S([144, 124, 144, 233]), fill=INK, width=3 * SS)
    d.rectangle(S([115, 128, 120, 214]), fill=(255, 255, 255, 120))
    # knot
    d.ellipse(S([112, 56, 144, 88]), fill=SUN, outline=INK, width=3 * SS)
    d.arc(S([118, 61, 134, 77]), 200, 300, fill=WHITE, width=2 * SS)
    # redraw ink at bottom edge of body over ribbon
    d.rounded_rectangle(S([42, 104, 214, 236]), radius=10 * SS, outline=INK, width=4 * SS)
    return fin(im, w, h)


# ---------------------------------------------------------------- coin
def coin_sprite():
    im, w, h = canvas("coin")
    d = ImageDraw.Draw(im)
    d.ellipse(S([8, 8, 248, 248]), fill=INK)
    d.ellipse(S([13, 13, 243, 243]), fill=SUN)
    d.ellipse(S([13, 13, 243, 243]), outline="#E0A21F", width=5 * SS)
    d.ellipse(S([34, 34, 222, 222]), fill="#FFD66B", outline=INK, width=3 * SS)
    # reeded edge ticks
    for k in range(48):
        a = k * math.pi / 24
        d.line(S([128 + 112 * math.cos(a), 128 + 112 * math.sin(a), 128 + 119 * math.cos(a), 128 + 119 * math.sin(a)]), fill="#E0A21F", width=2 * SS)
    # embossed starfish
    pts = []
    for k in range(10):
        r = 62 if k % 2 == 0 else 26
        a = k * math.pi / 5 - math.pi / 2
        pts.append((128 + r * math.cos(a), 132 + r * math.sin(a)))
    d.polygon(poly([(x + 3, y + 3) for x, y in pts]), fill="#E0A21F")
    d.polygon(poly(pts), fill=SUN, outline=INK)
    d.line(poly(pts + [pts[0]]), fill=INK, width=3 * SS, joint="curve")
    d.ellipse(S([122, 126, 134, 138]), fill="#E0A21F")
    # glint arc
    d.arc(S([22, 22, 234, 234]), 200, 262, fill=WHITE, width=6 * SS)
    return fin(im, w, h)


# ---------------------------------------------------------------- sign plate
def sign_sprite():
    im, w, h = canvas("sign_plate")
    d = ImageDraw.Draw(im)
    cut = 12
    outer = [(cut, 0), (512, 0), (512, 128 - cut), (512 - cut, 128), (0, 128), (0, cut)]
    d.polygon(poly(outer), fill=INK)
    inner = [(cut + 3, 4), (508, 4), (508, 128 - cut - 3), (512 - cut - 3, 124), (4, 124), (4, cut + 3)]
    d.polygon(poly(inner), fill=SKY)
    mk = Image.new("L", im.size, 0)
    ImageDraw.Draw(mk).polygon(poly(inner), fill=255)
    layer = Image.new("RGBA", im.size, (0, 0, 0, 0))
    ld = ImageDraw.Draw(layer)
    ld.rectangle(S([0, 4, 512, 34]), fill=DEEP)
    ld.rectangle(S([0, 34, 512, 37]), fill=SEA)
    # awning stripes along the band
    for x in range(0, 512, 32):
        ld.rectangle(S([x, 4, x + 16, 34]), fill=SEA)
    ld.rectangle(S([0, 96, 512, 124]), fill=(255, 255, 255, 110))
    ld.rectangle(S([0, 94, 512, 96]), fill=(143, 200, 214, 255))
    paste_clipped(im, layer, mk)
    d = ImageDraw.Draw(im)
    for x, y in ((20, 20), (492, 20), (20, 108), (492, 108)):
        d.ellipse(S([x - 6, y - 6, x + 6, y + 6]), fill=WOOD, outline=INK, width=2 * SS)
        d.ellipse(S([x - 3, y - 3, x, y]), fill=WHITE)
    return fin(im, w, h)


# ---------------------------------------------------------------- run
sprites = {
    "drink_bottle": bottle_sprite(),
    "gift_box": gift_sprite(),
    "coin": coin_sprite(),
    "sign_plate": sign_sprite(),
}
for k, im in sprites.items():
    assert im.size == types[k], (k, im.size)
    im.save(SPR / f"{k}.png")
    shutil.copy(SPR / f"{k}.png", AF / f"{k}.png")

# sheet
sheet = Image.new("RGBA", (900, 460), (232, 244, 247, 255))
sd = ImageDraw.Draw(sheet)
for y in range(0, 460, 24):
    for x in range((y // 24 % 2) * 24, 900, 48):
        sd.rectangle([x, y, x + 23, y + 23], fill=(210, 232, 238, 255))
x = 20
for k in ("drink_bottle", "gift_box", "coin"):
    sheet.alpha_composite(sprites[k], (x, 20))
    x += 280
sheet.alpha_composite(sprites["sign_plate"], (20, 300))
sheet.convert("RGB").save(EV / "sprites-sheet.png")

# ---------------------------------------------------------------- icon
ic = Icon(top="#CFEFF3", bottom="#4F9AD0")
ic.glow("#FFFFFF", center=(0.5, 0.46), radius=0.5, strength=0.8)
ic.rays("#FFFFFF", n=14, strength=0.10, center=(0.5, 0.46))


def counter(d, s):
    d.rectangle([0, 860, 1024, 1024], fill=WOOD)
    d.rectangle([0, 860, 1024, 876], fill="#D2C3AE")
    d.rectangle([0, 990, 1024, 1024], fill=WOODD)
    for y in (910, 950):
        d.line([0, y, 1024, y + 4], fill=WOODD, width=3)
    # awning scallops at top
    for i in range(0, 1024, 128):
        d.rectangle([i, 0, i + 64, 56], fill=SEA)
        d.rectangle([i + 64, 0, i + 128, 56], fill=WHITE)
    for i in range(0, 1024, 128):
        d.pieslice([i, 16, i + 128, 96], 0, 180, fill=SEA if (i // 128) % 2 == 0 else WHITE)
    for i in range(0, 1024, 128):
        d.pieslice([i, 16, i + 64, 96], 0, 180, fill=SEA)
        d.pieslice([i + 64, 16, i + 128, 96], 0, 180, fill=WHITE)


ic.draw(counter)
hero = bottle_sprite(sand=[SANDS[0], SANDS[1], SANDS[2], SANDS[4]])
ic.add(hero, center=(0.5, 0.55), height=0.70, angle=-4)
ic.add(SPR / "gift_box.png", center=(0.82, 0.80), height=0.24, angle=8)
ic.add(SPR / "coin.png", center=(0.19, 0.80), height=0.20, angle=-10)
ic.sparkles("#FFC83D", n=5)
ic.save(ROOT, GAME_ID)

# ---------------------------------------------------------------- manifest + provenance
meta = [
    ("drink_bottle", "Souvenir bottle", "Pieces"),
    ("gift_box", "Gift box", "Rewards"),
    ("coin", "Coin", "Rewards"),
    ("sign_plate", "Stall sign", "Signs"),
]
man = {
    "name": "Stripe Bottle Sand Art",
    "engine": "phaser",
    "themes": ["beach", "summer", "craft"],
    "sprites": [
        {"key": k, "label": l, "group": g, "file": f"sprites/{k}.png", "asset_type": k} for k, l, g in meta
    ],
}
(ROOT / "adforge" / "adforge-game.json").write_text(json.dumps(man, indent=2) + "\n")
for old in (SPR / "demo_target.png", AF / "demo_target.png"):
    old.unlink(missing_ok=True)
prov = ["# Where each file in assets/ came from (all script-drawn placeholders).\n"]
for p in [f"assets/sprites/{k}.png" for k, _, _ in meta] + ["icon.png"]:
    prov.append(f"- path: {p}\n  origin: code\n  tool: tools/make-art.py\n  date: 2026-11-17\n  ships: true\n  placeholder: true\n")
(ROOT / "assets" / "provenance.yaml").write_text("".join(prov))
print("ok")
