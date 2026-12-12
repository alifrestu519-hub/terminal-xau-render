# RAK 22b — logo orca garis tegas pilihan Restu (11 Des 2026 malam).
# Sumber: media-generation-orca-tegas-putus-0-*.webp (1920x1280, garis sian
# di latar ~#090909). Latar dibuat tembus pandang dengan unmultiply dari
# hitam (alpha = kanal terkuat, warna garis dipertahankan persis), dipotong
# rapi 1732x1169. Ikon kecil garisnya ditebalkan bertingkat karena garis
# mesh asli <1px di 32/64 (uji /tmp/orca-uji-kecil.jpg): 32px k=21,
# 64px k=11, 180/192 k=5, logo kepala 280 k=13 (tampil 56-76px),
# 512 + login 560 + watermark apa adanya.
from PIL import Image, ImageFilter
import numpy as np, os
D = os.path.dirname(os.path.abspath(__file__))
S = os.path.join(D, 'media-generation-orca-tegas-putus-0-b565d25b-580a-4c0e-955b-1f73a3876862.webp')
a = np.asarray(Image.open(S).convert('RGB')).astype(float)
x = np.clip(a - 9, 0, None)
alpha = np.clip(x.max(axis=2) / 246, 0, 1); alpha[alpha < 0.04] = 0
col = np.zeros_like(x); m = alpha > 0
for c in range(3): col[:, :, c][m] = np.clip(x[:, :, c][m] / alpha[m], 0, 255)
im = Image.fromarray(np.dstack([col, alpha * 255]).astype('uint8'), 'RGBA')
b = im.getchannel('A').getbbox(); p = 16
im = im.crop((max(0,b[0]-p), max(0,b[1]-p), min(im.width,b[2]+p), min(im.height,b[3]+p)))
im.save(os.path.join(D, 'logo-orca.png'))  # sumber transparan penuh, tidak disajikan

def tebal(img, k):
    if k <= 1: return img
    al = img.getchannel('A').filter(ImageFilter.MaxFilter(k))
    base = Image.merge('RGBA', (*Image.new('RGB', img.size, (0,240,238)).split(), al))
    base.alpha_composite(img); return base

def lebar(img, w): return img.resize((w, round(w*img.height/img.width)), Image.LANCZOS)

def ikon(img, size, frac=.92):  # hitam OLED murni #000
    c = Image.new('RGBA', (size, size), (0,0,0,255))
    w = int(size*frac); h = round(w*img.height/img.width)
    if h > size*frac: h = int(size*frac); w = round(h*img.width/img.height)
    c.alpha_composite(img.resize((w,h), Image.LANCZOS), ((size-w)//2, (size-h)//2))
    return c.convert('RGB')

lebar(tebal(im,13), 280).save(os.path.join(D,'logo-orca-280.webp'), quality=90, method=6)
lebar(im, 560).save(os.path.join(D,'logo-orca-560.webp'), quality=90, method=6)
lebar(im, 900).save(os.path.join(D,'watermark-orca.webp'), quality=68, method=6)
ikon(tebal(im,21), 32).save(os.path.join(D,'favikon-orca-32.png'), optimize=True)
ikon(tebal(im,11), 64).save(os.path.join(D,'favikon-orca-64.png'), optimize=True)
t5 = tebal(im, 5)
for s in (180, 192): ikon(t5, s).save(os.path.join(D,f'ikon-orca-{s}.png'), optimize=True)
ikon(im, 512).save(os.path.join(D,'ikon-orca-512.png'), optimize=True)
for f in sorted(os.listdir(D)):
    if 'orca' in f and not f.startswith('media'):
        print(f, Image.open(os.path.join(D,f)).size if f.endswith(('.png','.webp')) else '', os.path.getsize(os.path.join(D,f)))
