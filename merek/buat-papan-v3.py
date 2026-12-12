#!/usr/bin/env python3
"""Papan logo RGJPROJECT v3 — datar, abstrak, bergrid. Tanpa gradasi/ikon klise."""
from PIL import Image, ImageDraw, ImageFont
import math, os

S = 3  # supersample
W, H = 1800, 2620
BG   = (9, 9, 11)
PANEL= (13, 13, 16)
LINE = (42, 42, 48)
INK  = (237, 234, 228)   # putih tulang
GOLD = (198, 161, 91)    # emas sampanye datar
MUTE = (138, 136, 130)
FAINT= (92, 90, 86)
F = "/usr/share/fonts/truetype/noto/"
def font(n, px): return ImageFont.truetype(F + n, int(px * S))
XB = "NotoSansDisplay-ExtraBold.ttf"; BL = "NotoSansDisplay-Black.ttf"
SB = "NotoSansDisplay-SemiBold.ttf";  MD = "NotoSansDisplay-Medium.ttf"
RG = "NotoSansDisplay-Regular.ttf";   SR = "NotoSerifDisplay-SemiBold.ttf"

img = Image.new("RGB", (W * S, H * S), BG)
d = ImageDraw.Draw(img)
def R(x0, y0, x1, y1, **k): d.rectangle([x0*S, y0*S, x1*S, y1*S], **k)
def P(pts, **k): d.polygon([(x*S, y*S) for x, y in pts], **k)
def L(pts, w=1, **k): d.line([(x*S, y*S) for x, y in pts], width=int(w*S), **k)
def E(x0, y0, x1, y1, **k): d.ellipse([x0*S, y0*S, x1*S, y1*S], **k)
def T(x, y, s, f, fill=INK, anchor="la", track=0):
    if not track:
        d.text((x*S, y*S), s, font=f, fill=fill, anchor=anchor); return
    widths = [d.textlength(c, font=f)/S for c in s]
    total = sum(widths) + track*(len(s)-1)
    cx = x - total/2 if anchor[0] == "m" else x - total if anchor[0] == "r" else x
    for c, w in zip(s, widths):
        d.text((cx*S, y*S), c, font=f, fill=fill, anchor="l"+anchor[1]); cx += w + track
def tw(s, f): return d.textlength(s, font=f)/S

# ---------- tanda: digambar dalam kotak satuan, cx/cy tengah, u = 1 satuan grid
def m01(cx, cy, u, ink=INK, gold=GOLD, bg=PANEL):  # wordmark RGJ tebal + titik kotak
    f = font(BL, 8.6*u); w = tw("RGJ", f)
    T(cx-w/2-0.4*u, cy, "RGJ", f, ink, "lm")
    R(cx+w/2+0.2*u, cy+2.2*u, cx+w/2+1.5*u, cy+3.5*u, fill=gold)
def m02(cx, cy, u, ink=INK, gold=GOLD, bg=PANEL):  # R negatif dalam blok
    R(cx-5*u, cy-5*u, cx+5*u, cy+5*u, fill=ink)
    f = font(BL, 10.5*u); T(cx-0.3*u, cy+0.2*u, "R", f, bg if bg != PANEL else BG, "mm")
    R(cx+3.4*u, cy+5*u, cx+5*u, cy+5*u, fill=gold)
    R(cx+5*u-1.6*u, cy+3.4*u, cx+5*u, cy+5*u, fill=gold)
def m03(cx, cy, u, ink=INK, gold=GOLD, bg=PANEL):  # R terkonstruksi
    t = 1.7*u; x = cx-4.2*u
    R(x, cy-5*u, x+t, cy+5*u, fill=ink)                       # batang
    d.pieslice([(x)*S, (cy-5*u)*S, (x+8.4*u)*S, (cy+0.6*u)*S], -90, 90, fill=ink)
    d.pieslice([(x+t)*S, (cy-5*u+t)*S, (x+8.4*u-t)*S, (cy+0.6*u-t)*S], -90, 90, fill=bg)
    R(x, cy-5*u, x+t, cy+5*u, fill=ink)
    P([(cx-0.6*u, cy+0.6*u), (cx+1.3*u, cy+0.6*u), (cx+4.6*u, cy+5*u), (cx+2.4*u, cy+5*u)], fill=gold)
def m04(cx, cy, u, ink=INK, gold=GOLD, bg=PANEL):  # G apertur
    r, t = 5*u, 1.8*u
    d.pieslice([(cx-r)*S,(cy-r)*S,(cx+r)*S,(cy+r)*S], 38, 322, fill=ink)
    E(cx-r+t, cy-r+t, cx+r-t, cy+r-t, fill=bg)
    R(cx+0.4*u, cy-0.9*u, cx+r, cy+0.9*u, fill=gold)
def m05(cx, cy, u, ink=INK, gold=GOLD, bg=PANEL):  # bingkai fokus + inti
    t, a, b = 0.85*u, 5*u, 2.2*u
    for sx, sy in ((-1,-1),(1,-1),(-1,1),(1,1)):
        x, y = cx+sx*a, cy+sy*a
        R(min(x, x-sx*b), min(y, y-sy*t), max(x, x-sx*b), max(y, y-sy*t), fill=ink)
        R(min(x, x-sx*t), min(y, y-sy*b), max(x, x-sx*t), max(y, y-sy*b), fill=ink)
    R(cx-1.5*u, cy-1.5*u, cx+1.5*u, cy+1.5*u, fill=gold)
def m06(cx, cy, u, ink=INK, gold=GOLD, bg=PANEL):  # strata data
    widths = [10, 7.4, 8.8, 5.2]; y = cy-4.6*u
    for i, w in enumerate(widths):
        R(cx-5*u, y, cx-5*u+w*u, y+1.5*u, fill=gold if i == 2 else ink); y += 2.55*u
def m07(cx, cy, u, ink=INK, gold=GOLD, bg=PANEL):  # sesi: lingkaran terbelah
    r = 5*u
    d.pieslice([(cx-r)*S,(cy-r)*S,(cx+r)*S,(cy+r)*S], 90, 270, fill=ink)
    d.arc([(cx-r)*S,(cy-r)*S,(cx+r)*S,(cy+r)*S], -90, 90, fill=gold, width=int(1.1*u*S))
    R(cx+2.6*u, cy-0.55*u, cx+3.7*u, cy+0.55*u, fill=gold)
def m08(cx, cy, u, ink=INK, gold=GOLD, bg=PANEL):  # RG tumpang huruf
    f = font(BL, 11*u)
    T(cx-2.6*u, cy, "R", f, ink, "mm")
    # celah potong lalu G emas
    T(cx+2.9*u, cy, "G", f, bg, "mm")
    img2 = None
    T(cx+3.3*u, cy, "G", f, gold, "mm")
def m09(cx, cy, u, ink=INK, gold=GOLD, bg=PANEL):  # tiga bidang miring
    for i, (h, c) in enumerate([(10, ink), (7, gold), (10, ink)]):
        x = cx-5*u + i*3.6*u; sk = 2.2*u
        y0 = cy+5*u-h*u
        P([(x+sk, y0), (x+sk+2*u, y0), (x+2*u, cy+5*u), (x, cy+5*u)], fill=c)
def m10(cx, cy, u, ink=INK, gold=GOLD, bg=PANEL):  # matriks 3x3 disiplin
    c, g = 2.5*u, 1.15*u; x0, y0 = cx-(3*c+2*g)/2, cy-(3*c+2*g)/2
    on = {(0,0),(1,0),(2,0),(0,1),(2,1),(0,2),(2,2)}
    for j in range(3):
        for i in range(3):
            if (i, j) in on:
                x, y = x0+i*(c+g), y0+j*(c+g)
                R(x, y, x+c, y+c, fill=gold if (i,j) == (2,1) else ink)
def m11(cx, cy, u, ink=INK, gold=GOLD, bg=PANEL):  # serif editorial + garis
    f = font(SR, 11.5*u); T(cx, cy-0.6*u, "R", f, ink, "mm")
    R(cx-4.4*u, cy+5.2*u, cx+4.4*u, cy+5.2*u+0.28*u, fill=gold)
def m12(cx, cy, u, ink=INK, gold=GOLD, bg=PANEL):  # kolom + palang
    R(cx-4.6*u, cy-5*u, cx-2.7*u, cy+5*u, fill=ink)
    R(cx+2.7*u, cy-5*u, cx+4.6*u, cy+5*u, fill=ink)
    P([(cx-2.7*u, cy+5*u), (cx+2.7*u, cy-5*u), (cx+2.7*u, cy-1.4*u), (cx-2.7*u, cy+5*u)], fill=gold)

MARKS = [
 (m01, "WORDMARK", "huruf saja, berani seperti Bloomberg"),
 (m02, "BLOK R", "satu blok, R terpotong keluar"),
 (m03, "R TERKONSTRUKSI", "batang, busur, kaki emas"),
 (m04, "G APERTUR", "cincin terbuka, palang emas"),
 (m05, "FOKUS", "bingkai pandang, inti emas"),
 (m06, "STRATA", "lapisan data, satu yang emas"),
 (m07, "SESI", "hari pasar terbelah dua"),
 (m08, "RG MENYATU", "dua huruf satu tanda"),
 (m09, "BIDANG", "tiga bidang miring tegas"),
 (m10, "MATRIKS", "sembilan sel, satu menyala"),
 (m11, "EDITORIAL", "serif bank swasta, garis rambut"),
 (m12, "KOLOM", "dua tiang, satu diagonal"),
]

# ---------- kepala papan
T(90, 84, "RGJPROJECT", font(SB, 30), MUTE, "la", track=10)
T(88, 140, "Identitas, putaran ketiga.", font(XB, 72), INK)
T(90, 238, "Datar. Abstrak. Dua warna. Tanpa candle, tanpa panah, tanpa kilau.", font(RG, 29), MUTE)
T(1710, 92, "12 TANDA", font(SB, 24), GOLD, "ra", track=6)
T(1710, 132, "pilih nomormu", font(RG, 24), FAINT, "ra")
L([(90, 310), (1710, 310)], 1.5, fill=LINE)

# ---------- grid 3 x 4
GX, GY, CW, CH = 90, 310, 540, 430
for i, (fn, name, note) in enumerate(MARKS):
    col, row = i % 3, i // 3
    x, y = GX + col*CW, GY + row*CH
    if col: L([(x, y), (x, y+CH)], 1.5, fill=LINE)
    L([(x, y+CH), (x+CW, y+CH)], 1.5, fill=LINE)
    T(x+34, y+30, f"{i+1:02d}", font(SB, 25), GOLD, "la", track=3)
    fn(x+CW/2, y+178, 15.5)
    T(x+CW/2, y+318, "RGJPROJECT", font(SB, 27), INK, "ma", track=7)
    T(x+CW/2, y+362, name, font(SB, 19), MUTE, "ma", track=5)
    T(x+CW/2, y+392, note, font(RG, 19), FAINT, "ma")

# ---------- mockup yang terkuat
MY = GY + 4*CH + 56
T(90, MY, "DIUJI DI TEMPAT ASLINYA", font(SB, 22), GOLD, "la", track=7)
T(1710, MY, "02 · 03 · 05", font(RG, 22), FAINT, "ra", track=3)
strong = [(1, m02), (2, m03), (4, m05)]
for k, (idx, fn) in enumerate(strong):
    x = 90 + k*560; y = MY + 52
    # kepala website
    R(x, y, x+500, y+96, fill=PANEL); L([(x, y+96), (x+500, y+96)], 1.5, fill=LINE)
    fn(x+58, y+48, 5.2, bg=PANEL)
    T(x+112, y+30, "RGJPROJECT", font(SB, 24), INK, "la", track=5)
    T(x+113, y+62, "TERMINAL PASAR", font(RG, 13), FAINT, "la", track=4)
    T(x+476, y+48, "3.731,11", font(SB, 25), GOLD, "rm")
    # ikon HP + favikon
    iy = y + 128
    d.rounded_rectangle([x*S, iy*S, (x+132)*S, (iy+132)*S], radius=30*S, fill=(16,16,20), outline=LINE, width=int(1.5*S))
    fn(x+66, iy+66, 8.6, bg=(16,16,20))
    d.rounded_rectangle([(x+160)*S, (iy+34)*S, (x+224)*S, (iy+98)*S], radius=15*S, fill=(16,16,20), outline=LINE, width=int(1.5*S))
    fn(x+192, iy+66, 4.2, bg=(16,16,20))
    fn(x+268, iy+66, 2.2, bg=BG)
    T(x+310, iy+44, f"{idx+1:02d}", font(XB, 34), INK)
    T(x+310, iy+88, "ikon HP · favikon", font(RG, 18), FAINT)

T(90, H-58, "OBSIDIAN · PUTIH TULANG · EMAS SAMPANYE DATAR", font(RG, 18), FAINT, "la", track=5)
T(1710, H-58, "V3", font(SB, 18), GOLD, "ra", track=5)

out = os.path.dirname(os.path.abspath(__file__))
img = img.resize((W, H), Image.LANCZOS)
img.save(f"{out}/papan-merek-v3.png")
img.save(f"{out}/papan-merek-v3.jpg", quality=90)
print("selesai", img.size, os.path.getsize(f"{out}/papan-merek-v3.jpg")//1024, "KB")
