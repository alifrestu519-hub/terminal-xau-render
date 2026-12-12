#!/usr/bin/env python3
"""Identitas RGJPROJECT — obsidian & emas sampanye. Jalankan ulang untuk membuat semua PNG."""
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import os
D=os.path.dirname(os.path.abspath(__file__))
SERIF="/usr/share/fonts/truetype/noto/NotoSerifDisplay-SemiBold.ttf"
SERIF_M="/usr/share/fonts/truetype/noto/NotoSerifDisplay-Medium.ttf"
SANS="/usr/share/fonts/truetype/noto/NotoSans-Medium.ttf"
OBS=(5,7,15,255); GOLD=(201,169,106,255); LIGHT=(240,220,171,255); DEEP=(143,116,64,255)
S=4  # supersampling

def font(p,n): return ImageFont.truetype(p,int(n*S))
def gradient(w,h,stops=((240,220,171),(201,169,106),(143,116,64))):
    g=Image.new("RGB",(1,h))
    for y in range(h):
        t=y/max(h-1,1)
        a,b,u=(stops[0],stops[1],t*2) if t<.5 else (stops[1],stops[2],t*2-1)
        g.putpixel((0,y),tuple(int(a[i]+(b[i]-a[i])*u) for i in range(3)))
    return g.resize((w,h))
def goldify(mask):
    out=Image.new("RGBA",mask.size,(0,0,0,0))
    out.paste(gradient(*mask.size).convert("RGBA"),(0,0),mask); return out
def text_mask(size,draw_fn):
    m=Image.new("L",(size[0]*S,size[1]*S),0); draw_fn(ImageDraw.Draw(m)); return m
def tracked(d,xy,s,f,track,fill=255,anchor_center=None):
    ws=[d.textlength(c,font=f) for c in s]; total=sum(ws)+track*S*(len(s)-1)
    x=(anchor_center*S-total/2) if anchor_center is not None else xy[0]*S
    for c,w in zip(s,ws):
        d.text((x,xy[1]*S),c,font=f,fill=fill); x+=w+track*S
    return total/S

def mark_mask(size=512,ring=True,letters=1.0):
    """Cincin ganda + RG serif + candle kecil di puncak cincin."""
    def fn(d):
        c=size/2*S; u=size/512*S
        if ring:
            d.ellipse([c-238*u,c-238*u,c+238*u,c+238*u],outline=255,width=int(5*u))
            d.ellipse([c-218*u,c-218*u,c+218*u,c+218*u],outline=160,width=int(2*u))
            # celah di puncak untuk candle
            d.rectangle([c-26*u,c-262*u,c+26*u,c-196*u],fill=0)
            # candle: sumbu + badan
            d.line([c,c-272*u+14*u,c,c-196*u],fill=255,width=int(4*u))
            d.rectangle([c-11*u,c-252*u,c+11*u,c-212*u],fill=255)
        f=font(SERIF,205*size/512*letters)
        # RG rapat, G sedikit menimpa kaki R
        wR=d.textlength("R",font=f); wG=d.textlength("G",font=f); overlap=18*u*letters
        total=wR+wG-overlap; x=c-total/2
        asc,desc=f.getmetrics(); y=c-(asc-desc)/2-desc+6*u
        d.text((x,y),"R",font=f,fill=255); d.text((x+wR-overlap,y),"G",font=f,fill=255)
    return text_mask((size,size),fn)

def save(img,name):
    img=img.resize((img.width//S,img.height//S),Image.LANCZOS); img.save(f"{D}/{name}"); print(name,img.size); return img

# 1) Monogram transparan
mono=goldify(mark_mask(1024)); save(mono,"monogram-rg.png")

# 2) Logo utama mendatar transparan (monogram + RGJPROJECT + garis + keterangan)
W,H=1600,480
canvas=Image.new("RGBA",(W*S,H*S),(0,0,0,0))
m=goldify(mark_mask(440)); canvas.alpha_composite(m,(10*S,20*S))
def words(d):
    tracked(d,(510,138),"RGJPROJECT",font(SERIF_M,104),10)
    d.line([516*S,292*S,1090*S,292*S],fill=200,width=2*S)
    d.rectangle([1098*S,286*S,1110*S,298*S],fill=255)  # titik candle
def sub(d): tracked(d,(516,318),"TERMINAL  PASAR  EMAS  &  KRIPTO",font(SANS,30),7)
canvas.alpha_composite(goldify(text_mask((W,H),words)),(0,0))
sm=text_mask((W,H),sub); grey=Image.new("RGBA",sm.size,(178,182,196,255)); grey.putalpha(sm)
canvas.alpha_composite(grey,(0,0)); save(canvas,"logo-utama.png")
dark=Image.new("RGBA",(W*S,H*S),OBS); dark.alpha_composite(canvas,(0,0)); save(dark,"logo-utama-obsidian.png")

# 3) Watermark website: kata besar sangat transparan
W,H=1800,360
def wm(d): tracked(d,(0,86),"RGJPROJECT",font(SERIF_M,190),26,anchor_center=W/2)
img=goldify(text_mask((W,H),wm)); img.putalpha(img.getchannel("A").point(lambda a:int(a*0.13)))
save(img,"watermark-website.png")

# 4) Watermark video: monogram kecil + nama, terbaca tapi lembut
for nama,teks in [("watermark-video.png","RGJPROJECT"),("watermark-video-rgstorejp.png","RGstorejp")]:
    W,H=760,160; cv=Image.new("RGBA",(W*S,H*S),(0,0,0,0))
    cv.alpha_composite(goldify(mark_mask(150)),(0,5*S))
    def t(d,teks=teks): tracked(d,(178,48),teks,font(SERIF_M,58),6)
    cv.alpha_composite(goldify(text_mask((W,H),t)),(0,0))
    sh=Image.new("RGBA",cv.size,(0,0,0,0)); sh.putalpha(cv.getchannel("A").point(lambda a:int(a*.55)).filter(ImageFilter.GaussianBlur(3*S)))
    out=Image.new("RGBA",cv.size,(0,0,0,0)); out.alpha_composite(sh,(2*S,3*S)); out.alpha_composite(cv,(0,0))
    out.putalpha(out.getchannel("A").point(lambda a:int(a*0.92))); save(out,nama)

# 5) Ikon HP / favikon: obsidian, pijar emas halus, monogram
def icon(size,rounded=True,pad=0.09):
    cv=Image.new("RGBA",(size*S,size*S),(0,0,0,0)); d=ImageDraw.Draw(cv)
    r=int(size*S*0.22) if rounded else 0
    d.rounded_rectangle([0,0,size*S-1,size*S-1],radius=r,fill=OBS)
    glow=Image.new("L",(size*S,size*S),0); gd=ImageDraw.Draw(glow)
    gd.ellipse([size*S*.18,size*S*.55,size*S*.82,size*S*1.05],fill=32)
    glow=glow.filter(ImageFilter.GaussianBlur(size*S*.09))
    gl=Image.new("RGBA",cv.size,(201,169,106,255)); gl.putalpha(glow)
    clip=Image.new("L",cv.size,0); ImageDraw.Draw(clip).rounded_rectangle([0,0,size*S-1,size*S-1],radius=r,fill=255)
    gl.putalpha(Image.composite(gl.getchannel("A"),Image.new("L",cv.size,0),clip)); cv.alpha_composite(gl,(0,0))
    inner=int(size*(1-pad*2)); mk=goldify(mark_mask(inner))
    cv.alpha_composite(mk,(int(size*pad*S),int(size*pad*S))); return cv
for n,sz in [("ikon-hp-512.png",512),("ikon-hp-192.png",192),("ikon-apple-180.png",180)]:
    save(icon(sz),n)
# favikon kecil: tanpa cincin ganda tipis, huruf lebih besar agar terbaca
for n,sz in [("favikon-64.png",64),("favikon-32.png",32),("favikon-16.png",16)]:
    cv=Image.new("RGBA",(sz*S,sz*S),OBS); mk=goldify(mark_mask(sz,ring=True,letters=1.12))
    cv.alpha_composite(mk,(0,0)); save(cv,n)
