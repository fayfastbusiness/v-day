import math, random
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont, ImageFilter

S = '/tmp/claude-0/-home-user-v-day/73ca697a-2a8f-50fd-90b6-f2f85aeba9e5/scratchpad/'
OUT = '/home/user/v-day/happy_new_year_2027.png'
random.seed(7); np.random.seed(7)
W, H = 2340, 2860

# brand palette (from the midnight library logo)
PINK = (226, 160, 228)
PINK_D = (201, 112, 205)
LILAC = (216, 194, 226)
LILAC_D = (170, 140, 190)
LIME = (214, 236, 152)
LIME_D = (176, 204, 104)
GREEN = (108, 164, 112)
GREEN_D = (78, 132, 84)
WHITE = (255, 255, 255)

canvas = Image.new('RGBA', (W, H), (255, 255, 255, 255))

def paste(layer, xy):
    canvas.alpha_composite(layer, (int(xy[0]), int(xy[1])))

# ---------- fuzzy felt circles ----------
def fuzzy_circle(r, color, alpha=1.0):
    pad = 30
    n = 2 * r + 2 * pad
    m = np.zeros((n, n), np.float32)
    cv2.circle(m, (n // 2, n // 2), r, 1.0, -1, lineType=cv2.LINE_AA)
    m = cv2.GaussianBlur(m, (0, 0), 6)
    noise = cv2.GaussianBlur(np.random.rand(n, n).astype(np.float32), (0, 0), 1.2)
    a = np.clip((m - 0.5 + (noise - 0.5) * 0.9) * 6 + 0.5, 0, 1) * alpha
    tex = 1 - (np.random.rand(n, n) * 0.06)
    rgb = np.dstack([np.full((n, n), c, np.float32) for c in color]) * tex[..., None]
    return Image.fromarray(np.dstack([np.clip(rgb, 0, 255), a * 255]).astype(np.uint8))

circles = [  # (cx, cy, r, color)
    (1720, 70, 190, PINK), (150, 560, 230, LIME), (2280, 820, 170, PINK),
    (2120, 1080, 200, LIME), (60, 1800, 170, PINK), (330, 1980, 110, LILAC),
    (1560, 2800, 180, PINK), (2200, 2050, 150, LILAC),
    (720, 120, 120, LILAC),
]
for cx, cy, r, col in circles:
    c = fuzzy_circle(r, col, 0.85)
    paste(c, (cx - c.width // 2, cy - c.height // 2))

# ---------- hand-drawn helpers (draw at 2x, then downsample) ----------
SS = 2
def new_layer(w, h):
    im = Image.new('RGBA', (w * SS, h * SS), (0, 0, 0, 0))
    return im, ImageDraw.Draw(im)

def finish(im):
    return im.resize((im.width // SS, im.height // SS), Image.LANCZOS)

def wob(pts, amt=2.5):
    return [(x * SS + random.uniform(-amt, amt), y * SS + random.uniform(-amt, amt)) for x, y in pts]

def ellipse_pts(cx, cy, rx, ry, n=60, start=0, end=360):
    return [(cx + rx * math.cos(math.radians(a)), cy + ry * math.sin(math.radians(a)))
            for a in np.linspace(start, end, n)]

def shape(d, pts, fill, outline, w=5, amt=2.5):
    p = wob(pts, amt)
    d.polygon(p, fill=fill)
    d.line(p + [p[0]], fill=outline, width=w * SS, joint='curve')

def line(d, pts, color, w=5, amt=1.5):
    d.line(wob(pts, amt), fill=color, width=w * SS, joint='curve')

def dot(d, cx, cy, r, fill, outline=None, w=4):
    d.ellipse([(cx - r) * SS, (cy - r) * SS, (cx + r) * SS, (cy + r) * SS], fill=fill,
              outline=outline, width=w * SS if outline else 0)

# ---------- illustrated items ----------
def alarm_clock():
    im, d = new_layer(360, 380)
    # bells
    shape(d, ellipse_pts(95, 85, 55, 48, 40, 180, 360) + [(150, 95), (40, 95)], LIME, GREEN_D)
    shape(d, ellipse_pts(265, 85, 55, 48, 40, 180, 360) + [(320, 95), (210, 95)], LIME, GREEN_D)
    line(d, [(130, 40), (180, 22), (230, 40)], GREEN_D, 7)
    # legs
    line(d, [(110, 320), (75, 365)], GREEN_D, 10); line(d, [(250, 320), (285, 365)], GREEN_D, 10)
    # face
    shape(d, ellipse_pts(180, 210, 150, 145, 90), PINK, PINK_D, 7)
    shape(d, ellipse_pts(180, 210, 118, 114, 80), WHITE, PINK_D, 4)
    for i in range(12):
        a = math.radians(i * 30)
        r1, r2 = (92, 108) if i % 3 else (84, 108)
        line(d, [(180 + r1 * math.sin(a), 210 - r1 * math.cos(a)), (180 + r2 * math.sin(a), 210 - r2 * math.cos(a))],
             LILAC_D, 6 if i % 3 == 0 else 4, 0.5)
    line(d, [(180, 210), (180, 128)], GREEN_D, 9, 0.8)   # hands at midnight
    line(d, [(180, 210), (188, 150)], GREEN_D, 7, 0.8)
    dot(d, 180, 210, 11, PINK_D)
    return finish(im)

def party_hat():
    im, d = new_layer(320, 380)
    tri = [(160, 40), (285, 340), (35, 340)]
    shape(d, tri, LILAC, LILAC_D, 6)
    for t in (0.35, 0.6, 0.85):  # stripes
        y = 40 + t * 300
        hw = 125 * t
        line(d, [(160 - hw, y), (160 + hw, y - 18)], PINK, 14, 1)
    for x, y in [(150, 130), (185, 205), (120, 240), (200, 290), (100, 300)]:
        dot(d, x, y, 7, LIME)
    # pompom
    for k in range(14):
        a = k / 14 * math.tau
        line(d, [(160, 38), (160 + 34 * math.cos(a), 38 + 34 * math.sin(a))], LIME_D, 8, 2)
    dot(d, 160, 38, 18, LIME)
    # brim fringe
    line(d, [(25, 345), (295, 345)], PINK_D, 10, 2)
    return finish(im)

def champagne():
    im, d = new_layer(420, 400)
    def flute(cx, tilt):
        c, s = math.cos(math.radians(tilt)), math.sin(math.radians(tilt))
        R = lambda x, y: (cx + (x * c - y * s), 210 + (x * s + y * c))
        bowl = [R(-45, -170), R(45, -170), R(38, -20), R(0, 15), R(-38, -20)]
        liquid = [R(-41, -110), R(41, -110), R(38, -20), R(0, 15), R(-38, -20)]
        shape(d, bowl, (255, 255, 255, 255), LILAC_D, 5)
        shape(d, liquid, LIME, LIME_D, 3, 1)
        line(d, [R(0, 15), R(0, 130)], LILAC_D, 7)
        shape(d, ellipse_pts(*R(0, 135), 50, 12, 30), LILAC, LILAC_D, 4)
        for bx, by in [(-12, -50), (10, -75), (-5, -95), (15, -35)]:
            x, y = R(bx, by)
            dot(d, x, y, 5, WHITE, LIME_D, 2)
    flute(135, -14); flute(285, 14)
    # clink sparkle
    for a in range(0, 360, 45):
        r = 40 if a % 90 == 0 else 24
        line(d, [(210, 55), (210 + r * math.cos(math.radians(a)), 55 + r * math.sin(math.radians(a)))], PINK_D, 6, 0.8)
    return finish(im)

def gift_box():
    im, d = new_layer(360, 360)
    shape(d, [(40, 150), (320, 150), (310, 340), (50, 340)], PINK, PINK_D, 6)
    shape(d, [(25, 105), (335, 105), (335, 160), (25, 160)], LILAC, LILAC_D, 6)
    shape(d, [(160, 105), (200, 105), (200, 340), (160, 340)], GREEN, GREEN_D, 4)
    # bow
    shape(d, [(180, 100), (95, 40), (85, 100)], GREEN, GREEN_D, 5)
    shape(d, [(180, 100), (265, 40), (275, 100)], GREEN, GREEN_D, 5)
    dot(d, 180, 98, 18, LIME, GREEN_D, 4)
    for x, y in [(85, 220), (260, 280), (110, 300), (250, 200)]:
        dot(d, x, y, 8, LIME)
    return finish(im)

def balloons():
    im, d = new_layer(400, 520)
    font = ImageFont.truetype(S + 'fonts/Fredoka.ttf', 70 * SS)
    for (cx, cy, col, dark, txt) in [(120, 150, PINK, PINK_D, '2'), (285, 130, LIME, LIME_D, '7'), (205, 250, LILAC, LILAC_D, '')]:
        line(d, [(cx, cy + 105), (cx + 20, cy + 180), (200, 500)], LILAC_D, 4, 3)
        shape(d, ellipse_pts(cx, cy, 85, 105, 70), col, dark, 5, 1.5)
        shape(d, [(cx - 12, cy + 118), (cx + 12, cy + 118), (cx, cy + 102)], dark, dark, 3, 0.5)
        line(d, ellipse_pts(cx - 35, cy - 40, 30, 45, 12, 190, 250), WHITE, 9, 0.5)
        if txt:
            d.text((cx * SS, cy * SS), txt, font=font, fill=WHITE, anchor='mm')
    return finish(im)

def book_stack():
    im, d = new_layer(420, 360)
    books = [(40, 250, 380, 330, GREEN, GREEN_D), (70, 175, 360, 250, PINK, PINK_D), (55, 110, 350, 175, LILAC, LILAC_D)]
    for x0, y0, x1, y1, c, dk in books:
        shape(d, [(x0, y0), (x1, y0), (x1, y1), (x0, y1)], c, dk, 6)
        line(d, [(x0 + 30, y0 + 8), (x0 + 30, y1 - 8)], WHITE, 5, 1)
        line(d, [(x1 - 30, y0 + 8), (x1 - 30, y1 - 8)], WHITE, 5, 1)
        line(d, [(x0 + 70, (y0 + y1) / 2), (x1 - 70, (y0 + y1) / 2)], WHITE, 5, 1)
    # crescent moon on top
    m1 = ellipse_pts(205, 55, 50, 50, 60)
    shape(d, m1, LIME, LIME_D, 5)
    dot(d, 228, 40, 44, (255, 255, 255, 255))
    for sx, sy in [(310, 40), (120, 70)]:
        line(d, [(sx - 16, sy), (sx + 16, sy)], PINK_D, 5, 0.5); line(d, [(sx, sy - 16), (sx, sy + 16)], PINK_D, 5, 0.5)
    return finish(im)

def popper():
    im, d = new_layer(400, 400)
    shape(d, [(60, 360), (150, 200), (210, 260)], PINK, PINK_D, 6)
    for t in (0.35, 0.65):
        line(d, [(60 + 90 * t, 360 - 160 * t), (60 + 150 * t, 360 - 100 * t)], LIME, 12, 1)
    cols = [PINK_D, GREEN, LIME_D, LILAC_D, PINK]
    for k in range(26):
        a = math.radians(random.uniform(-80, 10)); r = random.uniform(70, 230)
        x, y = 185 + r * math.cos(a), 225 + r * math.sin(a)
        c = random.choice(cols)
        if k % 3 == 0:
            dot(d, x, y, random.uniform(6, 10), c)
        elif k % 3 == 1:
            ang = random.uniform(0, math.pi)
            line(d, [(x, y), (x + 22 * math.cos(ang), y + 22 * math.sin(ang))], c, 8, 0.5)
        else:
            line(d, [(x - 15, y), (x - 5, y - 10), (x + 5, y), (x + 15, y - 10)], c, 5, 0.5)
    return finish(im)

def star(size, color, w=10):
    im, d = new_layer(size, size)
    c = size / 2
    for a in range(0, 180, 45):
        r = size * (0.47 if a % 90 == 0 else 0.3)
        dx, dy = r * math.cos(math.radians(a + random.uniform(-6, 6))), r * math.sin(math.radians(a + random.uniform(-6, 6)))
        line(d, [(c - dx, c - dy), (c + dx, c + dy)], color, w if a % 90 == 0 else int(w * 0.8), 2)
    return finish(im)

# ---------- dogs (photo cutouts) with soft floor shadow ----------
def dog(name, height):
    im = Image.open(S + name + '_clean.png')
    k = height / im.height
    im = im.resize((int(im.width * k), height), Image.LANCZOS)
    sh = Image.new('RGBA', (im.width + 160, 140), (0, 0, 0, 0))
    ImageDraw.Draw(sh).ellipse([60, 40, sh.width - 60, 100], fill=(60, 40, 70, 70))
    sh = sh.filter(ImageFilter.GaussianBlur(22))
    lay = Image.new('RGBA', (sh.width, im.height + 70), (0, 0, 0, 0))
    lay.alpha_composite(sh, (0, im.height - 70))
    lay.alpha_composite(im, (80, 0))
    return lay

# ---------- labels ----------
LF = ImageFont.truetype(S + 'fonts/Archivo.ttf', 26)
dl = ImageDraw.Draw(canvas)
def label(x, y, text):
    for i, t in enumerate(text.split('\n')):
        dl.text((x, y + i * 32), t, font=LF, fill=GREEN_D)

# layout ------------------------------------------------------------
items = [
    (alarm_clock(), (150, 60), 0.95, (210, 450), 'MIDNIGHT\nALARM CLOCK'),
    (party_hat(), (880, 70), 0.9, (900, 440), 'LILAC\nPARTY HAT'),
    (champagne(), (1700, 110), 1.0, (1760, 520), 'CHEERS TO\n2027 FLUTES'),
    (gift_box(), (1820, 1250), 0.95, (1850, 1620), 'MIDNIGHT\nSURPRISE BOX'),
    (balloons(), (150, 2240), 1.0, (450, 2740), 'NEW YEAR\nBALLOONS'),
    (book_stack(), (900, 2370), 1.0, (960, 2760), 'MIDNIGHT\nREADING STACK'),
    (popper(), (1900, 2380), 0.85, (1960, 2730), 'CONFETTI\nPOPPER'),
]
for im, xy, sc, lxy, text in items:
    if sc != 1:
        im = im.resize((int(im.width * sc), int(im.height * sc)), Image.LANCZOS)
    paste(im, xy); label(*lxy, text)

pom = dog('pom', 760); paste(pom, (-80, 800))
label(110, 1650, 'PINK STRIPE\nPAJAMA SET')
dach = dog('dach', 620); paste(dach, (1660, 1700))
label(1790, 2340, 'SKY STAR\nPAJAMA SET')

for (x, y, s, c) in [(690, 560, 150, LIME_D), (1530, 700, 120, PINK), (640, 1380, 170, GREEN),
                     (1640, 1560, 140, LIME_D), (380, 2020, 140, PINK), (1450, 2440, 110, LILAC_D),
                     (1290, 300, 90, PINK), (2150, 1660, 90, GREEN)]:
    st = star(s, c); paste(st, (x - s // 2, y - s // 2))

# ---------- script headline ----------
def script(text, size, color, center, stroke=3):
    f = ImageFont.truetype(S + 'fonts/GreatVibes.ttf', size)
    lay = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(lay).text(center, text, font=f, fill=color, anchor='mm', stroke_width=stroke, stroke_fill=color)
    canvas.alpha_composite(lay)

script('Happy', 350, PINK_D, (1190, 800))
script('New Year', 350, PINK_D, (1220, 1200))
script('2027', 430, GREEN, (1170, 1680))

# ---------- brand logo ----------
logo = Image.open('/root/.claude/uploads/73ca697a-2a8f-50fd-90b6-f2f85aeba9e5/4ab2fc67-image.png').convert('RGB')
lg = np.array(logo.crop((236, 990, 985, 1365))).astype(np.float32)
a = np.clip(((255 - lg.min(axis=2)) - 8) / 22, 0, 1)
yy, xx = np.mgrid[990:1365, 236:985]
a[(xx - 603) ** 2 + (yy - 1172) ** 2 > 380 ** 2] = 0
lg = np.clip((lg - 255 * (1 - a[..., None])) / np.maximum(a[..., None], 1e-3), 0, 255)
lg_rgba = Image.fromarray(np.dstack([lg, a * 255]).astype(np.uint8))
lg_rgba = lg_rgba.crop(lg_rgba.getbbox())
lg_rgba = lg_rgba.resize((380, int(380 * lg_rgba.height / lg_rgba.width)), Image.LANCZOS)
paste(lg_rgba, (W // 2 - 190 - 10, 2010))

canvas.convert('RGB').save(OUT, quality=95)
canvas.convert('RGB').resize((W // 3, H // 3), Image.LANCZOS).save(S + 'poster_prev.jpg')
print('saved')
