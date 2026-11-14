"""Placeholder art for Pop Rush, in the Riso Party Print style card.

Draws the three AdForge sprites at their house sizes into assets/sprites/, copies them to
adforge/sprites/, and writes a contact sheet to production/qa/evidence/pop-rush/.
Deterministic (fixed seeds). Run from anywhere:
    D:/AdForge/backend/.venv/Scripts/python tools/make-art.py
"""
import math
import os
import random
import shutil

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SPR = os.path.join(ROOT, "assets", "sprites")
ADF = os.path.join(ROOT, "adforge", "sprites")
EVD = os.path.join(ROOT, "production", "qa", "evidence", "pop-rush")

# Palette (style card)
PAPER = (0xFB, 0xF4, 0xE4)
SKY = (0xBF, 0xE3, 0xE0)
TEAL = (0x00, 0x89, 0x7B)
TEAL_DEEP = (0x00, 0x5F, 0x56)
GRAPE = (0x5B, 0x3F, 0x8F)
TANGERINE = (0xFF, 0x7A, 0x33)
MINT = (0x86, 0xD6, 0xB9)
BRICK = (0xD9, 0x41, 0x2F)
GOLD = (0xF5, 0xB7, 0x00)
INK = (0x2A, 0x21, 0x40)

SS = 4  # supersampling for smooth edges


def font(size, serif=True):
    names = (["ROCKEB.TTF", "ROCK.TTF", "georgiab.ttf", "georgia.ttf"] if serif
             else ["trebucbd.ttf", "segoeuib.ttf", "arialbd.ttf"])
    for n in names:
        for d in ("C:/Windows/Fonts", "/usr/share/fonts/truetype/dejavu"):
            p = os.path.join(d, n)
            if os.path.exists(p):
                return ImageFont.truetype(p, size)
    return ImageFont.load_default()


def multiply_ink(base, mask, colour):
    """Print one spot ink through `mask` (L) onto RGB `base`, overlapping by multiply."""
    layer = Image.new("RGB", base.size, colour)
    mixed = ImageChops.multiply(base, layer)
    base.paste(mixed, (0, 0), mask)


def grain(size, density, seed):
    """1-bit grain mask (L), fixed seed."""
    rnd = random.Random(seed)
    m = Image.new("L", size, 0)
    px = m.load()
    w, h = size
    for _ in range(int(w * h * density)):
        px[rnd.randrange(w), rnd.randrange(h)] = 255
    return m


def balloon_mask(w, h, cx, cy, rx, ry):
    """Egg-shaped balloon silhouette: wider at the top, gently pointed toward the knot."""
    m = Image.new("L", (w * SS, h * SS), 0)
    pts = []
    for i in range(240):
        t = 2 * math.pi * i / 240
        x = math.sin(t)
        y = -math.cos(t)
        # narrow the lower half toward the knot
        k = 1.0 - 0.30 * max(0.0, y) ** 1.8
        pts.append(((cx + rx * x * k) * SS, (cy + ry * y) * SS))
    ImageDraw.Draw(m).polygon(pts, fill=255)
    return m.resize((w, h), Image.LANCZOS)


def make_balloon():
    W = H = 256
    cx, cy, rx, ry = 122, 118, 108, 114  # leaves room for the +10/+7 misprint
    body = balloon_mask(W, H, cx, cy, rx, ry)
    # misprint: tangerine copy nudged right/down (10/7 sprite px = 6/4 px at the 144 px display size)
    mis = ImageChops.offset(body, 10, 7)
    rgb = Image.new("RGB", (W, H), PAPER)
    multiply_ink(rgb, mis, TANGERINE)
    # main body: paper-white printed over it (opaque ink layer)
    rgb.paste(PAPER, (0, 0), body)
    # halftone shading in grape, denser toward lower right, clear around the highlight
    ht = Image.new("L", (W * SS, H * SS), 0)
    d = ImageDraw.Draw(ht)
    step = 9
    hx, hy = cx - 42, cy - 50
    for gy in range(0, H, step):
        for gx in range(0, W, step):
            ox = gx + (step / 2 if (gy // step) % 2 else 0)
            dx, dy = (ox - cx) / rx, (gy - cy) / ry
            shade = (dx * 0.55 + dy * 0.75 - 0.05)
            dh = math.hypot(ox - hx, gy - hy)
            if dh < 46:
                shade = -1
            r = max(0.0, min(1.0, shade * 1.4)) * step * 0.42
            if r > 0.6:
                d.ellipse([(ox - r) * SS, (gy - r) * SS, (ox + r) * SS, (gy + r) * SS], fill=255)
    ht = ht.resize((W, H), Image.LANCZOS)
    ht = ImageChops.multiply(ht, body)
    multiply_ink(rgb, ht, GRAPE)
    # highlight: small solid sky-ink dot pair top-left (a print has no white, so the dot is ink)
    hl = Image.new("L", (W * SS, H * SS), 0)
    hd = ImageDraw.Draw(hl)
    hd.ellipse([(hx - 15) * SS, (hy - 22) * SS, (hx + 11) * SS, (hy + 14) * SS], fill=255)
    hd.ellipse([(hx + 16) * SS, (hy - 30) * SS, (hx + 26) * SS, (hy - 20) * SS], fill=255)
    hl = hl.resize((W, H), Image.LANCZOS)
    multiply_ink(rgb, hl, MINT)
    # grain over the inks, clipped to the shape
    g = ImageChops.multiply(grain((W, H), 0.05, 11), body)
    multiply_ink(rgb, g.point(lambda v: v // 3), INK)
    alpha = ImageChops.lighter(body, mis)
    out = rgb.convert("RGBA")
    out.putalpha(alpha)
    return out


def text_misprint(img, xy, txt, fnt, face, offset_col, off, anchor="mm"):
    m = Image.new("L", img.size, 0)
    ImageDraw.Draw(m).text((xy[0] + off[0], xy[1] + off[1]), txt, font=fnt, fill=255, anchor=anchor)
    multiply_ink(img, m, offset_col)
    ImageDraw.Draw(img).text(xy, txt, font=fnt, fill=face, anchor=anchor)


def make_banner():
    W, H = 1024, 256
    img = Image.new("RGB", (W, H), PAPER)
    # bunting string + flags across the top
    inks = [TEAL, GRAPE, TANGERINE, MINT, GOLD, BRICK]
    flag_w, n = 64, 15
    gap = (W - n * flag_w) / (n + 1)
    string_y = lambda x: 18 + 10 * math.sin(math.pi * x / W)
    d = ImageDraw.Draw(img)
    d.line([(x, string_y(x)) for x in range(0, W + 1, 8)], fill=INK, width=3)
    for i in range(n):
        x0 = gap + i * (flag_w + gap)
        y0 = string_y(x0 + flag_w / 2)
        tri = [(x0, y0), (x0 + flag_w, y0), (x0 + flag_w / 2, y0 + 56)]
        mk = Image.new("L", (W, H), 0)
        ImageDraw.Draw(mk).polygon([(px + 6, py + 4) for px, py in tri], fill=255)
        multiply_ink(img, mk, inks[(i + 2) % len(inks)])  # misprint in the next ink
        mk2 = Image.new("L", (W, H), 0)
        ImageDraw.Draw(mk2).polygon(tri, fill=255)
        img.paste(inks[i % len(inks)], (0, 0), mk2)  # main ink face printed opaque over its misprint
    # title + sponsor line
    text_misprint(img, (W / 2, 132), "Pop Rush", font(92), TEAL, TEAL_DEEP, (8, 6))
    text_misprint(img, (W / 2, 210), "Party sponsor here", font(38), GRAPE, TANGERINE, (5, 4))
    # confetti scraps at the sides
    rnd = random.Random(5)
    for side in (0, 1):
        for _ in range(9):
            x = rnd.uniform(30, 190) if side == 0 else rnd.uniform(W - 190, W - 30)
            y = rnd.uniform(110, 236)
            a = rnd.uniform(0, math.pi)
            L = rnd.uniform(9, 16)
            pts = [(x + L * math.cos(a) * s2 - 4 * math.sin(a) * s1, y + L * math.sin(a) * s2 + 4 * math.cos(a) * s1)
                   for s1, s2 in ((1, 1), (-1, 1), (-1, -1), (1, -1))]
            mk = Image.new("L", (W, H), 0)
            ImageDraw.Draw(mk).polygon(pts, fill=255)
            multiply_ink(img, mk, rnd.choice([TANGERINE, TEAL, GRAPE, GOLD]))
    multiply_ink(img, grain((W, H), 0.06, 21).point(lambda v: v // 4), INK)
    return img.convert("RGBA")


def cloud_mask(size, cx, cy, s, seed):
    rnd = random.Random(seed)
    m = Image.new("L", size, 0)
    d = ImageDraw.Draw(m)
    w = 220 * s
    d.rounded_rectangle([cx - w, cy - 10 * s, cx + w, cy + 40 * s], radius=int(25 * s), fill=255)
    for i in range(5):
        bx = cx - w * 0.75 + i * w * 0.38 + rnd.uniform(-10, 10) * s
        br = (50 + rnd.uniform(0, 45)) * s * (1.25 if i == 2 else 1)
        d.ellipse([bx - br, cy + 15 * s - br * 1.4, bx + br, cy + 15 * s + br * 0.6], fill=255)
    return m


def make_sky():
    W, H = 1080, 1920
    img = Image.new("RGB", (W, H), PAPER)
    # sky ink as a halftone screen: solid at the top, dots shrinking to paper near the bottom
    m = Image.new("L", (W * 2, H * 2), 0)
    d = ImageDraw.Draw(m)
    step = 14
    for gy in range(-step, H + step, step):
        t = gy / H
        cover = 1.0 if t < 0.55 else max(0.0, 1.0 - (t - 0.55) / 0.42)
        r = cover * step * 0.78
        if r < 0.8:
            continue
        for gx in range(-step, W + step, step):
            ox = gx + (step / 2 if (gy // step) % 2 else 0)
            d.ellipse([(ox - r) * 2, (gy - r) * 2, (ox + r) * 2, (gy + r) * 2], fill=255)
    m = m.resize((W, H), Image.LANCZOS)
    multiply_ink(img, m, SKY)
    # clouds only in the top and bottom bands; the middle stays calm for balloons
    clouds = [(250, 300, 1.0, 1), (860, 520, 0.8, 2), (120, 760, 0.55, 3),
              (820, 1500, 0.9, 4), (260, 1720, 0.75, 5)]
    for cx, cy, s, seed in clouds:
        cm = cloud_mask((W, H), cx, cy, s, seed)
        multiply_ink(img, ImageChops.offset(cm, 10, 7), MINT)  # mint shadow layer (misprint)
        img.paste(PAPER, (0, 0), cm)
    # a few far-off ink balloons as decor? no: keep the field free of balloon look-alikes.
    multiply_ink(img, grain((W, H), 0.06, 31).point(lambda v: v // 5), INK)
    return img.convert("RGBA")


def contact_sheet(balloon, banner, sky):
    W, H = 2000, 1500
    sheet = Image.new("RGB", (W, H), PAPER)
    d = ImageDraw.Draw(sheet)
    lab = font(30, serif=False)
    text_misprint(sheet, (40, 50), "Pop Rush: placeholder sprites (Riso Party Print)", font(52), TEAL, TEAL_DEEP,
                  (5, 4), anchor="lm")
    # sky at half size
    sk = sky.resize((540, 960), Image.LANCZOS)
    sheet.paste(sk, (40, 130), sk)
    d.rectangle([40, 130, 580, 1090], outline=INK, width=4)
    d.text((40, 1105), "sky_backdrop 1080x1920 (shown 50%)", font=lab, fill=INK)
    # balloon raw on a checker
    bx, by = 640, 130
    for yy in range(0, 256, 16):
        for xx in range(0, 256, 16):
            c = (225, 220, 210) if (xx // 16 + yy // 16) % 2 else (245, 242, 235)
            d.rectangle([bx + xx, by + yy, bx + xx + 15, by + yy + 15], fill=c)
    sheet.paste(balloon, (bx, by), balloon)
    d.rectangle([bx, by, bx + 256, by + 256], outline=INK, width=2)
    d.text((bx, by + 270), "balloon 256x256", font=lab, fill=INK)
    # banner
    sheet.paste(banner, (940, 130), banner)
    d.rectangle([940, 130, 1964, 386], outline=INK, width=4)
    d.text((940, 400), "top_banner 1024x256", font=lab, fill=INK)

    # in-game framing previews: crop of sky at full res, balloon at 144 with the game's ring
    def preview(x0, y0, sprite, title):
        crop = sky.crop((300, 700, 300 + 560, 700 + 560)).convert("RGB")
        cx, cy = 280, 250
        cd = ImageDraw.Draw(crop, "RGBA")
        # string + knot (game draws them, preview only)
        cd.polygon([(cx - 10, cy + 122), (cx + 10, cy + 122), (cx, cy + 108)], fill=INK)
        cd.line([(cx + 6 * math.sin(i / 9), cy + 122 + i) for i in range(0, 170, 4)], fill=INK, width=4)
        b = sprite.resize((144, 144), Image.LANCZOS)
        crop.paste(b, (cx - 72, cy - 72), b)
        hi = Image.new("L", (560 * SS, 560 * SS), 0)
        ImageDraw.Draw(hi).ellipse([(cx - 116) * SS, (cy - 116) * SS, (cx + 116) * SS, (cy + 116) * SS],
                                   outline=255, width=12 * SS)
        ring = hi.resize((560, 560), Image.LANCZOS)
        crop.paste(TEAL, (0, 0), ring)
        sheet.paste(crop, (x0, y0))
        d.rectangle([x0, y0, x0 + 560, y0 + 560], outline=INK, width=4)
        d.text((x0, y0 + 575), title, font=lab, fill=INK)

    preview(640, 520, balloon, "in game: 144 px + teal ring r110 w12")
    test_ad = Image.new("RGBA", (256, 256), (120, 120, 120, 255))
    ImageDraw.Draw(test_ad).text((128, 128), "AD", font=font(90, serif=False), fill=(240, 240, 240), anchor="mm")
    preview(1300, 520, test_ad, "square opaque test ad in the same ring")
    os.makedirs(EVD, exist_ok=True)
    sheet.save(os.path.join(EVD, "contact-sheet.png"))


def main():
    os.makedirs(SPR, exist_ok=True)
    os.makedirs(ADF, exist_ok=True)
    art = {"balloon": make_balloon(), "top_banner": make_banner(), "sky_backdrop": make_sky()}
    sizes = {"balloon": (256, 256), "top_banner": (1024, 256), "sky_backdrop": (1080, 1920)}
    for key, im in art.items():
        assert im.size == sizes[key], (key, im.size)
        p = os.path.join(SPR, key + ".png")
        im.save(p, optimize=True)
        shutil.copyfile(p, os.path.join(ADF, key + ".png"))
        print("wrote", key, im.size)
    contact_sheet(art["balloon"], art["top_banner"], art["sky_backdrop"])
    print("wrote contact sheet")


if __name__ == "__main__":
    main()
