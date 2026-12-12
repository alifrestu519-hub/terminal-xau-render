#!/usr/bin/env python3
import os,re,urllib.request,urllib.parse
from PIL import Image,ImageDraw,ImageFont
FONTS=["Geist","Geist Mono","Inter","Manrope","Space Grotesk","Sora","Plus Jakarta Sans","Archivo","Outfit","DM Sans","Libre Franklin","Montserrat","IBM Plex Sans","JetBrains Mono","IBM Plex Mono","Fraunces","Playfair Display","Cormorant Garamond","Roboto","Open Sans","Lato","Work Sans","Public Sans","Figtree","Onest","Urbanist","Lexend","Karla","Nunito Sans","Barlow","Exo 2","Rajdhani","Orbitron","Chakra Petch","Titillium Web","Share Tech Mono","Space Mono","Roboto Mono","Cinzel","Marcellus"]
CACHE="/tmp/fonts40";os.makedirs(CACHE,exist_ok=True)
def get(name,weight):
    p=f"{CACHE}/{name.replace(' ','')}-{weight}.ttf"
    if os.path.exists(p) and os.path.getsize(p)>10000: return p
    for w in ([weight] if weight==400 else [weight,600,500,400]):
        try:
            q=urllib.parse.quote(name)
            url=f"https://fonts.googleapis.com/css2?family={q}:wght@{w}&display=swap"
            req=urllib.request.Request(url,headers={"User-Agent":"Mozilla/5.0"})
            css=urllib.request.urlopen(req,timeout=20).read().decode()
            urls=re.findall(r"url\((https://[^)]+)\)",css)
            # last is latin
            if not urls: continue
            data=urllib.request.urlopen(urllib.request.Request(urls[-1],headers={"User-Agent":"Mozilla/5.0"}),timeout=20).read()
            if len(data)<5000: continue
            open(p,"wb").write(data); print(name,w,len(data)); return p
        except Exception as e:
            print("gagal",name,w,e)
    raise SystemExit(f"TIDAK DAPAT {name}")
from concurrent.futures import ThreadPoolExecutor
def both(n): return n,(get(n,400),get(n,700))
with ThreadPoolExecutor(8) as e: paths=dict(e.map(both,FONTS))
# Apple OLED
BG=(0,0,0);PANEL=(28,28,30);PANEL2=(44,44,46);TEXT=(255,255,255);SUB=(152,152,157);GREEN=(48,209,88);RED=(255,69,58);LAV=(176,160,192)
def board(items,start,out,title):
    cols=2; cw=880; ch=300; gap=24; pad=36; head=150
    rows=(len(items)+1)//2
    W=pad*2+cols*cw+(cols-1)*gap; H=head+rows*(ch+gap)+pad
    img=Image.new("RGB",(W,H),BG); d=ImageDraw.Draw(img)
    ui=paths["Inter"]
    d.text((pad,34),title,font=ImageFont.truetype(ui[1],52),fill=TEXT)
    d.text((pad,98),"Font asli Google Fonts  •  hitam Apple OLED  •  pilih nomornya",font=ImageFont.truetype(ui[0],30),fill=SUB)
    for i,name in enumerate(items):
        n=start+i; x=pad+(i%2)*(cw+gap); y=head+(i//2)*(ch+gap)
        d.rounded_rectangle([x,y,x+cw,y+ch],radius=18,fill=PANEL,outline=PANEL2,width=2)
        reg,bold=paths[name]
        # number badge
        d.rounded_rectangle([x+28,y+24,x+108,y+76],radius=12,fill=PANEL2)
        nf=ImageFont.truetype(ui[1],34); t=f"{n:02d}"; bb=d.textbbox((0,0),t,font=nf)
        d.text((x+68-(bb[2]-bb[0])/2,y+50-(bb[3]-bb[1])/2-bb[1]),t,font=nf,fill=LAV)
        lab=name.upper()+("   ★ MIRIP WATCHER" if name=="Geist" else "   PASANGAN ANGKA GEIST" if name=="Geist Mono" else "")
        d.text((x+128,y+34),lab,font=ImageFont.truetype(ui[1] if "WATCHER" in lab else ui[0],26),fill=(48,209,88) if "WATCHER" in lab else SUB)
        # fit title
        size=64
        while size>30 and d.textlength("RGJPROJECT",font=ImageFont.truetype(bold,size))>cw-56: size-=2
        d.text((x+28,y+88),"RGJPROJECT",font=ImageFont.truetype(bold,size),fill=TEXT)
        # price
        size2=58
        while size2>30 and d.textlength("3.731,11  +0,42%",font=ImageFont.truetype(bold,size2))>cw-56: size2-=2
        f2=ImageFont.truetype(bold,size2)
        d.text((x+28,y+172),"3.731,11",font=f2,fill=TEXT)
        w=d.textlength("3.731,11  ",font=f2)
        d.text((x+28+w,y+188),"+0,42%",font=ImageFont.truetype(bold,36),fill=GREEN)
        size3=34
        while size3>20 and d.textlength("Futures   BTC   ETH   SOL   EVAA",font=ImageFont.truetype(reg,size3))>cw-56: size3-=2
        d.text((x+28,y+244),"Futures   BTC   ETH   SOL   EVAA",font=ImageFont.truetype(reg,size3),fill=(210,210,215))
    img.save(out,quality=90,subsampling=0)
    print(out,img.size,os.path.getsize(out))
base=os.path.expanduser("~/workspace/terminal-xau-render/merek")
board(FONTS[:20],1,f"{base}/papan-font-40.jpg","40 PILIHAN FONT  —  1 sampai 20")
board(FONTS[20:],21,f"{base}/papan-font-40-2.jpg","40 PILIHAN FONT  —  21 sampai 40")
for i,n in enumerate(FONTS,1): print(f"{i:02d} {n}")
