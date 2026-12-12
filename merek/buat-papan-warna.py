from PIL import Image, ImageDraw, ImageFont
import random

F="/usr/share/fonts/truetype/noto/"
def font(s,b=False): return ImageFont.truetype(F+("NotoSans-Bold.ttf" if b else "NotoSans-Regular.ttf"),s)
def hx(c): return tuple(int(c[i:i+2],16) for i in (1,3,5))
def mix(a,b,t): return tuple(int(x+(y-x)*t) for x,y in zip(hx(a),hx(b)))

# nama, sumber, bg, panel, panel2, border, text, muted, accent, gold, up, down
P=[
("TradingView Pro","warna asli TradingView","#131722","#1E222D","#2A2E39","#363C4E","#D1D4DC","#787B86","#A090B0","#D6B25E","#089981","#F23645"),
("Bursa Tegas","struktur Binance, aksen paus","#0B0E11","#181A20","#1E2329","#2B3139","#EAECEF","#929AA5","#A090B0","#F0B90B","#0ECB81","#F6465D"),
("Catppuccin Mocha","palet resmi Catppuccin","#11111B","#1E1E2E","#313244","#45475A","#CDD6F4","#A6ADC8","#CBA6F7","#F9E2AF","#A6E3A1","#F38BA8"),
("Rosé Pine","palet resmi Rosé Pine","#191724","#1F1D2E","#26233A","#403D52","#E0DEF4","#908CAA","#C4A7E7","#F6C177","#9CCFD8","#EB6F92"),
("Tokyo Night","palet Tokyo Night","#15161E","#1A1B26","#24283B","#414868","#C0CAF5","#A9B1D6","#BB9AF7","#E0AF68","#9ECE6A","#F7768E"),
("Nord Arctic","palet resmi Nord","#242933","#2E3440","#3B4252","#4C566A","#ECEFF4","#D8DEE9","#B48EAD","#EBCB8B","#A3BE8C","#BF616A"),
("Apple OLED","sistem gelap Apple","#000000","#1C1C1E","#2C2C2E","#3A3A3C","#FFFFFF","#AEAEB2","#B0A0C0","#D6B25E","#30D158","#FF453A"),
("Material Mauve","Material 3 + Radix Mauve","#121113","#1C1B1F","#211F26","#3C393F","#E6E1E5","#CAC4D0","#D0BCFF","#E6C08A","#7BD3A8","#F2B8B5"),
]
whale=Image.open("/home/hatch/workspace/terminal-xau-render/merek/logo-paus.png").convert("RGBA")
whale.thumbnail((130,58))
W,H=1800,3600
img=Image.new("RGB",(W,H),(10,10,14)); d=ImageDraw.Draw(img)
d.text((60,45),"PILIHAN WARNA ASLI  ·  RGJPROJECT",font=font(46,True),fill=(238,236,244))
d.text((60,108),"Delapan palet dari referensi nyata, panel yang sama. Pilih nomormu, kawan.",font=font(27),fill=(160,156,175))

def rr(box,r,fill=None,outline=None,w=1): d.rounded_rectangle(box,radius=r,fill=fill,outline=outline,width=w)
def card(x,y,w,h,p,i):
    name,src,bg,panel,p2,bord,text,muted,acc,gold,up,down=p
    rr((x,y,x+w,y+h),18,fill=hx(bg),outline=hx(bord),w=2)
    # number + name
    d.ellipse((x+24,y+20,x+82,y+78),fill=hx(acc))
    t=str(i); f=font(34,True); tw=d.textlength(t,font=f)
    d.text((x+53-tw/2,y+29),t,font=f,fill=hx(bg))
    d.text((x+100,y+18),name,font=font(36,True),fill=hx(text))
    d.text((x+100,y+62),src,font=font(21),fill=hx(muted))
    # header bar
    hy=y+108; rr((x+24,hy,x+w-24,hy+64),10,fill=hx(panel),outline=hx(bord))
    rr((x+38,hy+13,x+128,hy+51),8,fill=hx(acc))
    d.text((x+56,hy+20),"MENU",font=font(19,True),fill=hx(bg))
    img.paste(whale,(x+140,hy+4),whale)
    d.text((x+300,hy+12),"RGJPROJECT",font=font(25,True),fill=hx(text))
    d.text((x+300,hy+40),"TERMINAL PASAR",font=font(15),fill=hx(muted))
    d.ellipse((x+w-130,hy+24,x+w-114,hy+40),fill=hx(up))
    d.text((x+w-106,hy+19),"LIVE",font=font(20,True),fill=hx(up))
    # price panel
    py=hy+82; rr((x+24,py,x+w-24,py+128),12,fill=hx(panel),outline=hx(bord))
    d.text((x+48,py+18),"XAU/USD",font=font(30,True),fill=hx(text))
    d.text((x+48,py+58),"EMAS · BIQUOTE MT5",font=font(17),fill=hx(muted))
    d.text((x+48,py+88),"Spread 0,14",font=font(18),fill=hx(gold))
    bw=(w-340)//2
    for j,(lab,val,col) in enumerate([("BID","3.731,04",down),("ASK","3.731,18",up)]):
        bx=x+300+j*(bw+14); rr((bx,py+16,bx+bw,py+112),10,fill=hx(p2),outline=hx(bord))
        d.text((bx+18,py+26),lab,font=font(16,True),fill=hx(muted))
        d.text((bx+18,py+50),val,font=font(38,True),fill=hx(col))
    # chips
    cy=py+144; labels=["PASAR","RENCANA","RISIKO","BERITA","JURNAL"]
    cw=(w-48-32)//5
    for j,l in enumerate(labels):
        bx=x+24+j*(cw+8)
        rr((bx,cy,bx+cw,cy+46),8,fill=hx(acc) if j==0 else hx(panel),outline=hx(bord))
        f=font(17,True); tw=d.textlength(l,font=f)
        d.text((bx+cw/2-tw/2,cy+12),l,font=f,fill=hx(bg) if j==0 else hx(muted))
    # chart
    gy=cy+62; gh=190; rr((x+24,gy,x+w-24,gy+gh),12,fill=hx(panel),outline=hx(bord))
    for k in range(1,4):
        yy=gy+gh*k//4; d.line((x+40,yy,x+w-40,yy),fill=hx(bord),width=1)
    random.seed(7); price=0.55; n=34; step=(w-110)/n
    pts=[]
    for k in range(n):
        o=price; price=max(.12,min(.88,price+random.uniform(-.13,.14))); c=price
        hi=max(o,c)+random.uniform(.02,.07); lo=min(o,c)-random.uniform(.02,.07)
        cx=x+55+k*step; col=hx(up) if c>=o else hx(down)
        def Y(v): return gy+gh-18-v*(gh-36)
        d.line((cx,Y(hi),cx,Y(lo)),fill=col,width=2)
        d.rectangle((cx-6,min(Y(o),Y(c)),cx+6,max(Y(o),Y(c))+3),fill=col)
        pts.append((cx,Y(c)))
    # ema accent
    sm=[(pts[k][0],sum(q[1] for q in pts[max(0,k-4):k+1])/len(pts[max(0,k-4):k+1])) for k in range(n)]
    d.line(sm,fill=hx(gold),width=3)
    d.text((x+44,gy+12),"GRAFIK · M15",font=font(17,True),fill=hx(muted))
    # liquidation
    ly=gy+gh+18; rr((x+24,ly,x+w-24,ly+150),12,fill=hx(panel),outline=hx(bord))
    d.text((x+48,ly+14),"LIKUIDASI · 1 JAM",font=font(18,True),fill=hx(muted))
    d.text((x+w-250,ly+8),"$749,5 rb",font=font(30,True),fill=hx(text))
    boxes=[("ETH","$398,6 rb",up,.38),("BTC","$348,4 rb",up,.34),("SOL","$1,7 rb",down,.13),("DOGE","$790",down,.11)]
    bx=x+48; avail=w-96-24
    for lab,val,col,fr in boxes:
        bw2=int(avail*fr); c=mix(panel,col,.72)
        rr((bx,ly+54,bx+bw2,ly+132),8,fill=c)
        d.text((bx+14,ly+66),lab,font=font(22,True),fill=(255,255,255))
        d.text((bx+14,ly+96),val,font=font(17),fill=(240,240,245))
        bx+=bw2+8
    # swatches
    sy=ly+166
    for j,c in enumerate([bg,panel,p2,acc,gold,up,down]):
        bx=x+24+j*62; rr((bx,sy,bx+50,sy+34),6,fill=hx(c),outline=hx(bord))
    d.text((x+480,sy+4),f"{bg}  {acc}  {up}",font=font(18),fill=hx(muted))

cw,ch=864,830
for i,p in enumerate(P):
    card(24+(i%2)*(cw+24),170+(i//2)*(ch+20),cw,ch,p,i+1)
img.save("/home/hatch/workspace/terminal-xau-render/merek/papan-warna-asli.jpg",quality=90)
print("ok",img.size)
