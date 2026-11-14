"""Placeholder art for Bounce Court (style card: styles/street-court-hivis.md).

Draws the five AdForge sprites at their house sizes into assets/sprites/<key>.png and copies
each to adforge/sprites/<key>.png, then writes a contact sheet to
production/qa/evidence/bounce-court/00-sprites-contact.png.

Flat poster graphics only: no gradients, no blue, hard corners (0-4 px), asphalt outlines.
Run with: D:/AdForge/backend/.venv/Scripts/python tools/make-art.py
"""
import os
import random
import shutil

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SPRITES = os.path.join(ROOT, "assets", "sprites")
AD_SPRITES = os.path.join(ROOT, "adforge", "sprites")
EVIDENCE = os.path.join(ROOT, "production", "qa", "evidence", "bounce-court")

# Palette (style card)
ASPHALT = (17, 17, 17, 255)        # #111111
NIGHT = (38, 38, 36, 255)          # #262624
CONC_MID = (94, 93, 88, 255)       # #5E5D58
CHALK = (242, 240, 232, 255)       # #F2F0E8
YELLOW = (255, 232, 20, 255)       # #FFE814
YELLOW_DEEP = (201, 180, 0, 255)   # #C9B400
ORANGE = (242, 90, 29, 255)        # #F25A1D
STENCIL = (58, 57, 54, 255)        # #3A3936

SS = 4  # supersampling factor for clean edges
IMPACT = "C:/Windows/Fonts/impact.ttf"


def font(px):
    """Impact if present, else Pillow's default (scalable in Pillow >= 10.1)."""
    if os.path.exists(IMPACT):
        return ImageFont.truetype(IMPACT, px)
    try:
        return ImageFont.load_default(px)
    except TypeError:
        return ImageFont.load_default()


def canvas(w, h, fill=(0, 0, 0, 0)):
    img = Image.new("RGBA", (w * SS, h * SS), fill)
    return img, ImageDraw.Draw(img)


def finish(img, w, h):
    return img.resize((w, h), Image.LANCZOS)


def S(v):
    return int(round(v * SS))


def text_center(d, cx, cy, s, f, fill, stroke=0, stroke_fill=None, shadow=None):
    box = d.textbbox((0, 0), s, font=f, stroke_width=stroke)
    tw, th = box[2] - box[0], box[3] - box[1]
    x, y = cx - tw / 2 - box[0], cy - th / 2 - box[1]
    if shadow:
        dx, dy, col = shadow
        d.text((x + dx, y + dy), s, font=f, fill=col, stroke_width=stroke, stroke_fill=col)
    d.text((x, y), s, font=f, fill=fill, stroke_width=stroke, stroke_fill=stroke_fill)


def slash(d, x, y, w, h, skew, fill):
    """Parallelogram slash, skewed right by `skew` px over its height."""
    d.polygon([(x + skew, y), (x + w + skew, y), (x + w, y + h), (x, y + h)], fill=fill)


def drips(d, rng, x0, x1, y, n, colour, wmin, wmax, lmin, lmax):
    """Spray drips: thin rects with round ends hanging from y."""
    for _ in range(n):
        w = rng.randint(wmin, wmax)
        x = rng.randint(x0, x1 - w)
        ln = rng.randint(lmin, lmax)
        d.rounded_rectangle([x, y - w, x + w, y + ln], radius=w // 2, fill=colour)


def halftone(d, x0, y0, x1, y1, step, rmax, colour, direction=1):
    """Halftone dot field whose dot size steps across x (flat dots, no blur)."""
    cols = max(1, int((x1 - x0) / step))
    for i in range(cols + 1):
        t = i / cols
        r = rmax * (t if direction > 0 else 1 - t)
        if r < SS * 0.6:
            continue
        cx = x0 + i * step
        j = 0
        y = y0 + (step / 2 if i % 2 else 0)
        while y <= y1:
            d.ellipse([cx - r, y - r, cx + r, y + r], fill=colour)
            y += step
            j += 1


# ---------------------------------------------------------------- sprites

def make_ball():
    w = h = 256
    img, d = canvas(w, h)
    c = S(128)
    R = S(118)                     # outer edge incl. outline
    d.ellipse([c - R, c - R, c + R, c + R], fill=ASPHALT)
    r = R - S(8)                   # 8 px asphalt outline
    d.ellipse([c - r, c - r, c + r, c + r], fill=ORANGE)
    # flat shade crescent (stencil-style, no gradient): darker orange lower-right
    shade = (196, 70, 22, 255)
    mask = Image.new("L", img.size, 0)
    md = ImageDraw.Draw(mask)
    md.ellipse([c - r, c - r, c + r, c + r], fill=255)
    md.ellipse([c - r - S(22), c - r - S(22), c + r - S(22), c + r - S(22)], fill=0)
    img.paste(Image.new("RGBA", img.size, shade), (0, 0), mask)
    # seams and highlight on their own layer, clipped to the ball face (never past the outline)
    seam = Image.new("RGBA", img.size, (0, 0, 0, 0))
    sd = ImageDraw.Draw(seam)
    sw = S(7)
    sd.line([(c - r, c), (c + r, c)], fill=ASPHALT, width=sw)
    sd.line([(c, c - r), (c, c + r)], fill=ASPHALT, width=sw)
    k = S(150)
    sd.arc([c - r - k, c - r, c - r + S(70), c + r], start=-62, end=62, fill=ASPHALT, width=sw)
    sd.arc([c + r - S(70), c - r, c + r + k, c + r], start=118, end=242, fill=ASPHALT, width=sw)
    sd.polygon([(c - S(62), c - S(78)), (c - S(40), c - S(88)), (c - S(70), c - S(40)),
                (c - S(84), c - S(46))], fill=(255, 140, 90, 255))
    face = Image.new("L", img.size, 0)
    ImageDraw.Draw(face).ellipse([c - r, c - r, c + r, c + r], fill=255)
    clipped = Image.new("RGBA", img.size, (0, 0, 0, 0))
    clipped.paste(seam, (0, 0), Image.composite(seam.getchannel("A"), Image.new("L", img.size, 0), face))
    img.alpha_composite(clipped)
    out = finish(img, w, h)
    # re-mask so corners are exactly transparent
    return out


def make_hoop_sign():
    w, h = 512, 128
    img, d = canvas(w, h, ASPHALT)
    # hazard slashes on both ends
    for i in range(4):
        slash(d, S(10 + i * 22), S(14), S(10), S(100), S(-20), YELLOW_DEEP if i % 2 else YELLOW)
        slash(d, S(w - 92 + i * 22), S(14), S(10), S(100), S(-20), YELLOW_DEEP if i % 2 else YELLOW)
    # stencil wordmark with block shadow
    f = font(S(66))
    text_center(d, S(w / 2 - 6), S(h / 2 + 1), "BOUNCE CT", f, YELLOW, shadow=(S(5), S(5), STENCIL))
    # thin chalk rules top/bottom
    d.rectangle([S(110), S(10), S(w - 110), S(13)], fill=CHALK)
    d.rectangle([S(110), S(h - 13), S(w - 110), S(h - 10)], fill=CHALK)
    return finish(img, w, h)


def make_mural_wall():
    w, h = 768, 512
    rng = random.Random(7)
    img, d = canvas(w, h, NIGHT)
    # concrete wall blocks (mortar lines)
    bw, bh = 128, 64
    for row in range(h // bh + 1):
        off = (bw // 2) if row % 2 else 0
        for col in range(-1, w // bw + 2):
            x = col * bw + off
            y = row * bh
            d.rectangle([S(x + 3), S(y + 3), S(x + bw - 3), S(y + bh - 3)], fill=(46, 46, 43, 255))
    # big hard mural shapes
    d.polygon([(S(40), S(470)), (S(300), S(60)), (S(470), S(60)), (S(210), S(470))], fill=YELLOW)
    d.polygon([(S(330), S(470)), (S(560), S(110)), (S(700), S(110)), (S(470), S(470))], fill=CONC_MID)
    d.polygon([(S(520), S(470)), (S(650), S(270)), (S(740), S(270)), (S(610), S(470))], fill=YELLOW_DEEP)
    # stencil circle (ball motif), concrete with yellow ring
    d.ellipse([S(560), S(40), S(720), S(200)], fill=ASPHALT)
    d.ellipse([S(572), S(52), S(708), S(188)], fill=YELLOW)
    d.ellipse([S(590), S(70), S(690), S(170)], fill=ASPHALT)
    # asphalt stencil bars across the yellow slash
    for i in range(3):
        slash(d, S(110 + i * 34), S(300 + i * 40), S(150), S(16), S(20), ASPHALT)
    # halftone fields
    halftone(d, S(30), S(30), S(260), S(220), S(18), S(7), STENCIL, direction=-1)
    halftone(d, S(430), S(330), S(740), S(490), S(18), S(7), ASPHALT, direction=1)
    # drips off the yellow and concrete shapes
    drips(d, rng, S(320), S(460), S(64), 4, YELLOW, S(5), S(8), S(30), S(90))
    drips(d, rng, S(570), S(690), S(112), 3, CONC_MID, S(5), S(8), S(30), S(80))
    drips(d, rng, S(20), S(740), S(472), 5, STENCIL, S(4), S(7), S(10), S(30))
    # tag-like stencil block lettering placeholder (no brands)
    f = font(S(92))
    text_center(d, S(395), S(400), "COURT", f, CHALK, stroke=S(6), stroke_fill=ASPHALT,
                shadow=(S(7), S(7), ASPHALT))
    return finish(img, w, h)


def make_court_logo():
    w, h = 1024, 256
    rng = random.Random(11)
    img, d = canvas(w, h, NIGHT)
    # floor wear speckle (flat, stencil colour)
    for _ in range(900):
        x, y = rng.randint(0, w), rng.randint(0, h)
        s = rng.randint(1, 3)
        d.rectangle([S(x), S(y), S(x + s), S(y + s)], fill=STENCIL)
    # side slash bands
    for i in range(5):
        col = YELLOW if i % 2 == 0 else CHALK
        slash(d, S(40 + i * 40), S(48), S(22), S(160), S(-34), col)
        slash(d, S(w - 230 + i * 40), S(48), S(22), S(160), S(-34), col)
    # monogram panel: skewed yellow slash with asphalt "BC"
    slash(d, S(372), S(40), S(260), S(176), S(30), ASPHALT)
    slash(d, S(364), S(32), S(260), S(176), S(30), YELLOW)
    f = font(S(150))
    text_center(d, S(510), S(122), "BC", f, ASPHALT)
    # stencil bridges through the monogram
    d.rectangle([S(380), S(118), S(640), S(124)], fill=YELLOW)
    # chalk rules
    d.rectangle([S(260), S(28), S(330), S(34)], fill=CHALK)
    d.rectangle([S(690), S(222), S(760), S(228)], fill=CHALK)
    # paint wear: knock a few flat concrete specks out of the paint
    for _ in range(260):
        x, y = rng.randint(30, w - 30), rng.randint(30, h - 30)
        s = rng.randint(1, 3)
        px = img.getpixel((S(x), S(y)))
        if px in (YELLOW, CHALK, ASPHALT):
            d.rectangle([S(x), S(y), S(x + s), S(y + s)], fill=NIGHT)
    return finish(img, w, h)


def make_court_bg():
    w, h = 1080, 1920
    rng = random.Random(3)
    # low brightness: darker than the surface colour so the game's scrim stays calm
    wall = (30, 30, 28, 255)
    img, d = canvas(w, h, wall)
    floor_top = 1540
    # concrete wall panels with vertical seams
    for x in range(0, w + 1, 270):
        d.rectangle([S(x - 3), 0, S(x + 3), S(floor_top)], fill=(22, 22, 21, 255))
    for y in (420, 900):
        d.rectangle([0, S(y - 2), S(w), S(y + 2)], fill=(22, 22, 21, 255))
    # floodlight cone: two flat stepped polygons (no gradient)
    lx = 540
    d.polygon([(S(lx - 70), S(150)), (S(lx + 70), S(150)), (S(lx + 470), S(floor_top)),
               (S(lx - 470), S(floor_top))], fill=(40, 40, 37, 255))
    d.polygon([(S(lx - 40), S(150)), (S(lx + 40), S(150)), (S(lx + 250), S(floor_top)),
               (S(lx - 250), S(floor_top))], fill=(48, 48, 44, 255))
    # chain-link fence: diagonal diamond lattice over the wall
    fence = (64, 63, 59, 255)
    step = 54
    top, bot = 260, floor_top
    for k in range(-h, w + h, step):
        d.line([(S(k), S(top)), (S(k + (bot - top)), S(bot))], fill=fence, width=S(2))
        d.line([(S(k), S(bot)), (S(k + (bot - top)), S(top))], fill=fence, width=S(2))
    # fence posts and top rail
    d.rectangle([0, S(top - 10), S(w), S(top)], fill=CONC_MID)
    for x in (30, 380, 700, 1050):
        d.rectangle([S(x - 7), S(top - 10), S(x + 7), S(floor_top)], fill=(70, 69, 65, 255))
    # floodlight fixture on a pole arm
    d.rectangle([S(lx - 4), 0, S(lx + 4), S(110)], fill=CONC_MID)
    d.polygon([(S(lx - 90), S(110)), (S(lx + 90), S(110)), (S(lx + 70), S(150)),
               (S(lx - 70), S(150))], fill=ASPHALT)
    d.rectangle([S(lx - 62), S(136), S(lx + 62), S(148)], fill=CHALK)
    # a few spray drips on the wall base
    drips(d, rng, S(60), S(1020), S(floor_top - 140), 5, STENCIL, S(5), S(8), S(30), S(100))
    # asphalt floor at the bottom with a kerb line and flat wear specks
    d.rectangle([0, S(floor_top), S(w), S(h)], fill=ASPHALT)
    d.rectangle([0, S(floor_top), S(w), S(floor_top + 10)], fill=(46, 46, 43, 255))
    d.polygon([(S(lx - 470), S(floor_top + 10)), (S(lx + 470), S(floor_top + 10)),
               (S(lx + 560), S(h)), (S(lx - 560), S(h))], fill=(26, 26, 25, 255))
    for _ in range(700):
        x, y = rng.randint(0, w), rng.randint(floor_top + 14, h)
        s = rng.randint(1, 3)
        d.rectangle([S(x), S(y), S(x + s), S(y + s)], fill=(34, 34, 32, 255))
    return finish(img, w, h).convert("RGB").convert("RGBA")


SPEC = [
    ("ball", (256, 256), make_ball),
    ("hoop_sign", (512, 128), make_hoop_sign),
    ("mural_wall", (768, 512), make_mural_wall),
    ("court_logo", (1024, 256), make_court_logo),
    ("court_bg", (1080, 1920), make_court_bg),
]


def contact_sheet(images):
    """All five on mid-grey, each labelled with key and size."""
    grey = (128, 128, 128, 255)
    pad = 40
    lab = 44
    # layout: left column ball / hoop_sign / mural_wall / court_logo; right column court_bg at 50%
    left_w = 1024
    bg = images["court_bg"].resize((540, 960), Image.LANCZOS)
    left_h = sum(images[k].size[1] + lab + pad for k in ("ball", "hoop_sign", "mural_wall", "court_logo"))
    W = pad + left_w + pad + bg.size[0] + pad
    H = max(left_h + pad, bg.size[1] + lab + 2 * pad)
    sheet = Image.new("RGBA", (W, H), grey)
    d = ImageDraw.Draw(sheet)
    f = font(32)
    y = pad
    for k in ("ball", "hoop_sign", "mural_wall", "court_logo"):
        im = images[k]
        d.text((pad, y), f"{k}  {im.size[0]}x{im.size[1]}", font=f, fill=ASPHALT)
        y += lab
        sheet.alpha_composite(im, (pad, y))
        y += im.size[1] + pad
    x = pad + left_w + pad
    d.text((x, pad), "court_bg  1080x1920 (shown 50%)", font=f, fill=ASPHALT)
    sheet.alpha_composite(bg, (x, pad + lab))
    return sheet.convert("RGB")


def main():
    os.makedirs(SPRITES, exist_ok=True)
    os.makedirs(AD_SPRITES, exist_ok=True)
    os.makedirs(EVIDENCE, exist_ok=True)
    images = {}
    for key, size, fn in SPEC:
        im = fn()
        assert im.size == size, (key, im.size, size)
        path = os.path.join(SPRITES, key + ".png")
        im.save(path, optimize=True)
        shutil.copyfile(path, os.path.join(AD_SPRITES, key + ".png"))
        images[key] = im
        print(f"{key}: {size[0]}x{size[1]} -> assets/sprites/{key}.png (+ adforge/sprites)")
    for stale in (os.path.join(SPRITES, "demo_target.png"), os.path.join(AD_SPRITES, "demo_target.png")):
        if os.path.exists(stale):
            os.remove(stale)
            print("removed", os.path.relpath(stale, ROOT))
    sheet = contact_sheet(images)
    out = os.path.join(EVIDENCE, "00-sprites-contact.png")
    sheet.save(out)
    print("contact sheet:", os.path.relpath(out, ROOT))


if __name__ == "__main__":
    main()
