"""Placeholder art for Pipe Pour, drawn in the Cozy Café Flat style (styles/cozy-cafe-flat.md).
Temporary: real art (or sponsors' ads, for the AdForge sprites) replaces these files one for one.

    D:/AdForge/backend/.venv/Scripts/python tools/make-art.py

Writes assets/sprites/*.png and copies the AdForge sprites to adforge/sprites/ (same names)."""
import os
import shutil
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'assets', 'sprites')
AD = os.path.join(ROOT, 'adforge', 'sprites')
os.makedirs(OUT, exist_ok=True)
os.makedirs(AD, exist_ok=True)

CREAM, LATTE, WALNUT, WALNUT_D = '#FBF3E6', '#F1E0C5', '#6B4A33', '#4A3222'
TERRA, TERRA_D, GROOVE = '#E59A4B', '#B86E2A', '#7A4E2C'
WATER, WATER_L, SAGE, SAGE_D, GOLD, INK = '#4FB3D9', '#A6E3F7', '#8DB48E', '#5F8A61', '#F4C04E', '#3B2A1E'


def font(size):
    for f in ('ARLRDBD.TTF', 'arialbd.ttf', 'seguibl.ttf'):
        try:
            return ImageFont.truetype(f, size)
        except OSError:
            pass
    return ImageFont.load_default()


def chunky(d, box, fill, edge, radius, edge_h, shine=None):
    """Rounded block with a darker bottom edge and a soft top highlight (the style's object look)."""
    x0, y0, x1, y1 = box
    d.rounded_rectangle((x0, y0 + edge_h, x1, y1), radius=radius, fill=edge)
    d.rounded_rectangle((x0, y0, x1, y1 - edge_h), radius=radius, fill=fill)
    h = (y1 - edge_h - y0) * 0.42
    d.rounded_rectangle((x0 + radius * 0.4, y0 + edge_h * 0.6, x1 - radius * 0.4, y0 + h), radius=radius * 0.7,
                        fill=shine or fill)


def save(img, name, ad=False):
    p = os.path.join(OUT, name + '.png')
    img.save(p)
    if ad:
        shutil.copy(p, os.path.join(AD, name + '.png'))
    print(name, img.size)


def cup():
    im = Image.new('RGBA', (256, 256), (0, 0, 0, 0))
    d = ImageDraw.Draw(im, 'RGBA')
    d.ellipse((44, 206, 212, 238), fill=(74, 50, 34, 60))                      # shadow
    d.polygon([(60, 52), (196, 52), (182, 222), (74, 222)], fill=CREAM)        # glass body
    d.polygon([(70, 120), (186, 120), (180, 214), (76, 214)], fill=WATER)      # drink
    d.polygon([(70, 120), (186, 120), (184, 136), (72, 136)], fill=WATER_L)    # surface
    d.rounded_rectangle((52, 44, 204, 60), radius=8, fill=LATTE)               # rim
    d.line([(86, 70), (96, 200)], fill=(255, 255, 255, 150), width=10)        # glint
    d.ellipse((150, 86, 176, 112), fill=GOLD)                                  # lemon slice
    d.ellipse((156, 92, 170, 106), fill='#FFE58A')
    d.line([(150, 20), (132, 130)], fill=SAGE_D, width=10)                     # straw
    return im


def tap():
    im = Image.new('RGBA', (256, 256), (0, 0, 0, 0))
    d = ImageDraw.Draw(im, 'RGBA')
    d.rounded_rectangle((34, 22, 222, 72), radius=20, fill=WALNUT_D)          # wall plate
    d.rounded_rectangle((34, 16, 222, 64), radius=20, fill=WALNUT)
    d.rounded_rectangle((104, 60, 152, 150), radius=14, fill='#C99526')        # brass pipe
    d.rounded_rectangle((104, 56, 152, 142), radius=14, fill=GOLD)
    d.rounded_rectangle((92, 140, 164, 176), radius=12, fill='#C99526')        # spout
    d.rounded_rectangle((92, 134, 164, 168), radius=12, fill=GOLD)
    d.rounded_rectangle((116, 168, 140, 214), radius=10, fill='#C99526')
    d.rounded_rectangle((60, 30, 196, 52), radius=11, fill=SAGE)               # handle
    d.ellipse((116, 214, 140, 240), fill=WATER)                                # drip
    return im


def poster():
    im = Image.new('RGBA', (768, 512), WALNUT)
    d = ImageDraw.Draw(im, 'RGBA')
    d.rounded_rectangle((18, 18, 750, 494), radius=26, fill=CREAM)
    d.rounded_rectangle((40, 40, 728, 472), radius=20, fill=LATTE)
    d.ellipse((460, 120, 700, 360), fill=TERRA)                               # sun disc
    g = cup().resize((300, 300))
    im.alpha_composite(g, (420, 120))
    d.text((80, 150), 'FRESH', font=font(96), fill=WALNUT)
    d.text((80, 250), 'POUR', font=font(96), fill=TERRA_D)
    d.text((84, 370), 'every day at the café', font=font(30), fill=INK)
    return im


def win_banner():
    im = Image.new('RGBA', (1024, 256), (0, 0, 0, 0))
    d = ImageDraw.Draw(im, 'RGBA')
    d.polygon([(0, 70), (150, 70), (150, 210), (0, 210), (50, 140)], fill=TERRA_D)       # tails
    d.polygon([(1024, 70), (874, 70), (874, 210), (1024, 210), (974, 140)], fill=TERRA_D)
    chunky(d, (90, 30, 934, 200), TERRA, TERRA_D, 34, 14, shine='#EDAF6E')
    d.text((512, 108), 'DELICIOUS!', font=font(96), fill=CREAM, anchor='mm', stroke_width=5, stroke_fill=TERRA_D)
    return im


def cafe_bg():
    im = Image.new('RGBA', (1080, 1920), CREAM)
    d = ImageDraw.Draw(im, 'RGBA')
    for y in range(0, 1300, 90):                                               # soft wall stripes
        d.rectangle((0, y, 1080, y + 44), fill=(241, 224, 197, 120))
    d.rounded_rectangle((140, 120, 940, 620), radius=40, fill='#DCEFF2')       # window
    d.rounded_rectangle((140, 120, 940, 620), radius=40, outline=WALNUT, width=26)
    d.line([(540, 130), (540, 610)], fill=WALNUT, width=20)
    d.line([(150, 370), (930, 370)], fill=WALNUT, width=20)
    for x, h in ((220, 120), (330, 90), (760, 140)):                          # plants on sill
        d.ellipse((x - 70, 600 - h - 60, x + 70, 600 - h + 60), fill=SAGE)
        d.rounded_rectangle((x - 40, 600 - 40, x + 40, 640), radius=14, fill=TERRA)
    d.rectangle((0, 640, 1080, 668), fill=WALNUT)                              # sill
    d.rectangle((0, 1300, 1080, 1920), fill=WALNUT)                            # wainscot
    for x in range(0, 1080, 135):
        d.line([(x, 1300), (x, 1920)], fill=WALNUT_D, width=6)
    d.rectangle((0, 1280, 1080, 1316), fill=WALNUT_D)
    for x in range(60, 1080, 170):                                             # jars on a shelf
        d.rounded_rectangle((x, 1150, x + 100, 1280), radius=20, fill=(255, 255, 255, 120))
        d.rounded_rectangle((x + 10, 1210, x + 90, 1276), radius=14, fill=(229, 154, 75, 150))
    d.rectangle((0, 1276, 1080, 1290), fill=WALNUT)
    return im.filter(ImageFilter.GaussianBlur(1))


if __name__ == '__main__':
    save(cup(), 'cup', ad=True)
    save(tap(), 'tap', ad=True)
    save(poster(), 'poster', ad=True)
    save(win_banner(), 'win_banner', ad=True)
    save(cafe_bg(), 'cafe_bg', ad=True)
