"""Stack Tower placeholder art, drawn in code (Pillow). Run:
    D:/AdForge/backend/.venv/Scripts/python tools/art/make_art.py
Writes assets/sprites/*.png at the AdForge house sizes and copies each to adforge/sprites/.
One style for everything: flat colour, soft top highlight, darker bottom edge, rounded corners,
deep-navy ink (#1b1f3a) for outlines and text. Drawn at 2x and downscaled for clean edges.
"""
import os
import shutil
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "assets", "sprites")
AD = os.path.join(ROOT, "adforge", "sprites")
FONT = "C:/Windows/Fonts/seguibl.ttf"
INK = (27, 31, 58)
CREAM = (255, 246, 229)
SS = 2  # supersample


def font(px):
    return ImageFont.truetype(FONT, px * SS)


def rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def mix(a, b, t):
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))


def canvas(w, h, bg=(0, 0, 0, 0)):
    return Image.new("RGBA", (w * SS, h * SS), bg)


def save(img, name):
    w, h = img.size[0] // SS, img.size[1] // SS
    img = img.resize((w, h), Image.LANCZOS)
    p = os.path.join(OUT, name)
    img.save(p, optimize=True)
    shutil.copyfile(p, os.path.join(AD, name))
    print(name, img.size)


def rr(d, box, r, fill):
    d.rounded_rectangle([v * SS for v in box], radius=r * SS, fill=fill)


def star(cx, cy, r_out, r_in, n=5):
    import math
    pts = []
    for i in range(n * 2):
        r = r_out if i % 2 == 0 else r_in
        a = -math.pi / 2 + i * math.pi / n
        pts.append(((cx + r * math.cos(a)) * SS, (cy + r * math.sin(a)) * SS))
    return pts


def text_c(d, cx, cy, s, px, fill, stroke=0, stroke_fill=None):
    f = font(px)
    d.text((cx * SS, cy * SS), s, font=f, fill=fill, anchor="mm",
           stroke_width=stroke * SS, stroke_fill=stroke_fill)


# ---- blocks: 512 x 128, the brand area is the middle of the face --------------------------------
def block(name, base, glyph, word):
    W, H = 512, 128
    c = rgb(base)
    img = canvas(W, H)
    d = ImageDraw.Draw(img)
    rr(d, (0, 0, W, H), 18, mix(c, INK, 0.35) + (255,))          # dark edge
    rr(d, (0, 0, W, H - 10), 18, c + (255,))                       # face
    rr(d, (10, 8, W - 10, 44), 14, mix(c, (255, 255, 255), 0.28) + (255,))  # top highlight
    # soft diagonal stripes, kept to the ends so a centred crop keeps the brand clean
    stripe = mix(c, (255, 255, 255), 0.12) + (255,)
    for x0 in list(range(-40, 120, 36)) + list(range(392, 560, 36)):
        d.polygon([((x0) * SS, 112 * SS), ((x0 + 16) * SS, 112 * SS), ((x0 + 56) * SS, 52 * SS), ((x0 + 40) * SS, 52 * SS)], fill=stripe)
    # brand plate
    rr(d, (148, 26, 364, 100), 37, CREAM + (255,))
    cx, cy = 186, 63
    d.ellipse([(cx - 28) * SS, (cy - 28) * SS, (cx + 28) * SS, (cy + 28) * SS], fill=c + (255,))
    if glyph == "star":
        d.polygon(star(cx, cy + 1, 19, 8), fill=CREAM)
    elif glyph == "bolt":
        d.polygon([((cx + 4) * SS, (cy - 20) * SS), ((cx - 12) * SS, (cy + 3) * SS), ((cx - 1) * SS, (cy + 3) * SS),
                   ((cx - 5) * SS, (cy + 20) * SS), ((cx + 12) * SS, (cy - 4) * SS), ((cx + 1) * SS, (cy - 4) * SS)], fill=CREAM)
    else:  # drop / leaf
        d.ellipse([(cx - 13) * SS, (cy - 8) * SS, (cx + 13) * SS, (cy + 18) * SS], fill=CREAM)
        d.polygon([(cx * SS, (cy - 21) * SS), ((cx - 12) * SS, (cy + 2) * SS), ((cx + 12) * SS, (cy + 2) * SS)], fill=CREAM)
    text_c(d, 286, 61, word, 34, INK)
    save(img, name)


# ---- background: 1080 x 1920, the street-level scene at the foot of the tower ------------------
def background():
    W, H = 1080, 1920
    img = canvas(W, H)
    d = ImageDraw.Draw(img)
    top, mid, low = rgb("#7fd3ff"), rgb("#bfeaff"), rgb("#ffe7c2")
    for y in range(H * SS):
        t = y / (H * SS)
        col = mix(top, mid, t / 0.6) if t < 0.6 else mix(mid, low, (t - 0.6) / 0.4)
        d.line([(0, y), (W * SS, y)], fill=col + (255,))
    # sun
    d.ellipse([780 * SS, 980 * SS, 960 * SS, 1160 * SS], fill=(255, 241, 196, 255))
    # clouds
    for (x, y, s) in [(160, 420, 1.0), (760, 640, 0.8), (380, 860, 0.7), (900, 300, 0.6)]:
        for (dx, dy, r) in [(-60, 10, 46), (0, -10, 62), (64, 6, 50), (20, 24, 44)]:
            rr_ = r * s
            d.ellipse([(x + dx * s - rr_) * SS, (y + dy * s - rr_) * SS, (x + dx * s + rr_) * SS, (y + dy * s + rr_) * SS], fill=(255, 255, 255, 235))
    # far skyline
    far = rgb("#9cc3e6")
    x = 0
    heights = [260, 340, 220, 420, 300, 380, 240, 460, 320, 280, 400, 230, 350]
    widths = [90, 110, 80, 120, 95, 100, 85, 130, 105, 90, 115, 80, 120]
    i = 0
    while x < W:
        h, w = heights[i % len(heights)], widths[i % len(widths)]
        d.rectangle([x * SS, (1640 - h) * SS, (x + w) * SS, 1700 * SS], fill=far + (255,))
        x += w + 6
        i += 1
    # near skyline
    near = rgb("#6f8fc4")
    x = -30
    heights = [180, 240, 150, 280, 200, 170, 260, 190]
    widths = [140, 120, 160, 130, 150, 120, 140, 170]
    i = 0
    while x < W:
        h, w = heights[i % len(heights)], widths[i % len(widths)]
        rr(d, (x, 1700 - h, x + w, 1760), 10, near + (255,))
        for wy in range(1700 - h + 24, 1730, 40):
            for wx in range(x + 18, x + w - 24, 34):
                d.rectangle([wx * SS, wy * SS, (wx + 14) * SS, (wy + 18) * SS], fill=mix(near, (255, 255, 255), 0.35) + (255,))
        x += w + 10
        i += 1
    # ground: park strip and street
    d.rectangle([0, 1750 * SS, W * SS, 1800 * SS], fill=rgb("#7ccf7a") + (255,))
    d.rectangle([0, 1800 * SS, W * SS, H * SS], fill=rgb("#4a4f6e") + (255,))
    for x in range(20, W, 140):
        d.rectangle([x * SS, 1856 * SS, (x + 70) * SS, 1866 * SS], fill=(255, 230, 160, 255))
    save(img, "background.png")


# ---- billboard: 768 x 512, a poster on the building beside the tower ----------------------------
def billboard():
    W, H = 768, 512
    img = canvas(W, H)
    d = ImageDraw.Draw(img)
    rr(d, (0, 0, W, H), 28, INK + (255,))
    rr(d, (16, 16, W - 16, H - 16), 18, rgb("#ff6b5b") + (255,))
    rr(d, (16, 16, W - 16, 200), 18, rgb("#ff8a6b") + (255,))
    # little tower icon
    cols = [rgb("#ffc23d"), rgb("#2ec4b6"), rgb("#ff6b5b"), rgb("#ffc23d"), rgb("#2ec4b6")]
    for i, (w, off) in enumerate([(200, 0), (180, 8), (164, -6), (150, 4), (136, 0)]):
        y = 420 - i * 52
        x0 = 140 - w // 2 + off
        rr(d, (x0 - 4, y - 4, x0 + w + 4, y + 48), 12, CREAM + (255,))
        rr(d, (x0, y, x0 + w, y + 44), 10, cols[i] + (255,))
    text_c(d, 500, 170, "REACH", 86, CREAM, 6, INK)
    text_c(d, 500, 270, "THE SKY", 86, CREAM, 6, INK)
    rr(d, (330, 350, 670, 430), 40, CREAM + (255,))
    text_c(d, 500, 389, "STACK TOWER", 40, INK)
    save(img, "billboard.png")


# ---- best banner: 1024 x 256 -------------------------------------------------------------------
def best_banner():
    W, H = 1024, 256
    img = canvas(W, H)
    d = ImageDraw.Draw(img)
    gold, dark = rgb("#ffc23d"), rgb("#d48a12")
    # ribbon tails
    d.polygon([(10 * SS, 80 * SS), (150 * SS, 80 * SS), (150 * SS, 220 * SS), (10 * SS, 220 * SS), (60 * SS, 150 * SS)], fill=dark + (255,))
    d.polygon([((W - 10) * SS, 80 * SS), ((W - 150) * SS, 80 * SS), ((W - 150) * SS, 220 * SS), ((W - 10) * SS, 220 * SS), ((W - 60) * SS, 150 * SS)], fill=dark + (255,))
    rr(d, (100, 24, W - 100, 210), 40, INK + (255,))
    rr(d, (112, 34, W - 112, 196), 32, gold + (255,))
    rr(d, (128, 44, W - 128, 104), 26, mix(gold, (255, 255, 255), 0.35) + (255,))
    for sx in (190, W - 190):
        d.polygon(star(sx, 117, 36, 15), fill=CREAM)
    text_c(d, W // 2, 116, "NEW BEST!", 92, CREAM, 7, INK)
    save(img, "best_banner.png")


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    os.makedirs(AD, exist_ok=True)
    block("block_a.png", "#ff6b5b", "star", "STACK")
    block("block_b.png", "#2ec4b6", "bolt", "TOWER")
    block("block_c.png", "#ffc23d", "drop", "BRAND")
    background()
    billboard()
    best_banner()
