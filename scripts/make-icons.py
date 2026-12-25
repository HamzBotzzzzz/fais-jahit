#!/usr/bin/env python3
"""Generate launcher icon + splash FAIS JAHIT (putih dominan, near black + electric blue, motif jarum+benang)."""
import math, os
from PIL import Image, ImageDraw, ImageFont

WHITE = (255, 255, 255)
BLACK = (23, 23, 23)
BLUE = (56, 103, 255)
GRAY = (115, 115, 115)
LINE = (229, 229, 229)

def font(size, bold=False):
    candidates = [
        "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf" if bold else "/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    ]
    for c in candidates:
        if os.path.exists(c):
            return ImageFont.truetype(c, size)
    return ImageFont.load_default()

def draw_mark(d, cx, cy, scale, fg=BLACK, accent=BLUE):
    """Jarum miring + benang putus-putus (jahitan) + inisial FJ."""
    # benang: kurva sinus putus-putus
    pts = []
    for i in range(101):
        t = i / 100
        x = cx - 0.34 * scale + 0.62 * scale * t
        y = cy + 0.30 * scale + math.sin(t * math.pi * 2.2) * 0.07 * scale - t * 0.34 * scale
        pts.append((x, y))
    for i in range(0, len(pts) - 4, 8):
        d.line([pts[i], pts[i + 4]], fill=accent, width=max(2, int(scale * 0.016)))
    # jarum
    ang = math.radians(-38)
    L = 0.36 * scale
    x0, y0 = cx + 0.06 * scale, cy + 0.02 * scale
    x1, y1 = x0 + L * math.cos(ang), y0 + L * math.sin(ang)
    d.line([(x0, y0), (x1, y1)], fill=fg, width=max(3, int(scale * 0.028)))
    d.ellipse([x1 - scale*0.045, y1 - scale*0.045, x1 + scale*0.045, y1 + scale*0.045], outline=fg, width=max(2, int(scale*0.018)))
    # inisial
    f = font(int(scale * 0.34), bold=True)
    d.text((cx - 0.26 * scale, cy - 0.40 * scale), "FJ", font=f, fill=fg, anchor="la")

def icon(size):
    img = Image.new("RGB", (size, size), WHITE)
    d = ImageDraw.Draw(img)
    # bingkai jahitan putus-putus
    m = int(size * 0.07)
    dash, gap = int(size * 0.045), int(size * 0.03)
    x = m
    while x < size - m:
        d.line([(x, m), (min(x + dash, size - m), m)], fill=BLUE, width=max(2, size // 128))
        d.line([(x, size - m), (min(x + dash, size - m), size - m)], fill=BLUE, width=max(2, size // 128))
        x += dash + gap
    y = m
    while y < size - m:
        d.line([(m, y), (m, min(y + dash, size - m))], fill=BLUE, width=max(2, size // 128))
        d.line([(size - m, y), (size - m, min(y + dash, size - m))], fill=BLUE, width=max(2, size // 128))
        y += dash + gap
    draw_mark(d, size / 2, size / 2, size * 0.92)
    return img

def splash(w, h):
    img = Image.new("RGB", (w, h), WHITE)
    d = ImageDraw.Draw(img)
    cx, cy = w // 2, h // 2
    draw_mark(d, cx, cy - int(h * 0.10), min(w, h) * 0.62)
    f1 = font(int(min(w, h) * 0.085), bold=True)
    d.text((cx, cy + int(h * 0.10)), "FAIS JAHIT", font=f1, fill=BLACK, anchor="ma")
    f2 = font(int(min(w, h) * 0.032))
    d.text((cx, cy + int(h * 0.10) + int(min(w, h) * 0.11)),
           "A L T E R A T I O N  &  R E P A I R  S T U D I O", font=f2, fill=GRAY, anchor="ma")
    return img

os.makedirs("assets", exist_ok=True)
icon(1024).save("assets/icon.png")
icon(512).save("public/icon-512.png")
splash(1242, 2208).save("assets/splash.png")
print("icons written")

# --- pasang ke res/ Android (mipmap + splash semua densitas) ---
from PIL import Image as _Im
_res = "android/app/src/main/res"
if os.path.isdir(_res):
    _icon = _Im.open("assets/icon.png")
    for _dens, _size in [("mdpi",48),("hdpi",72),("xhdpi",96),("xxhdpi",144),("xxxhdpi",192)]:
        for _name in ("ic_launcher.png","ic_launcher_round.png","ic_launcher_foreground.png"):
            _icon.resize((_size,_size), _Im.LANCZOS).save(f"{_res}/mipmap-{_dens}/{_name}")
    _splash = _Im.open("assets/splash.png")
    for _dens, _w, _h in [("mdpi",320,480),("hdpi",480,800),("xhdpi",720,1280),("xxhdpi",960,1600),("xxxhdpi",1280,1920)]:
        _splash.resize((_w,_h), _Im.LANCZOS).save(f"{_res}/drawable-port-{_dens}/splash.png")
        _splash.resize((_h,_w), _Im.LANCZOS).save(f"{_res}/drawable-land-{_dens}/splash.png")
    _splash.resize((720,1280), _Im.LANCZOS).save(f"{_res}/drawable/splash.png")
    print("android res icons/splash installed")
