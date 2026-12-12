#!/usr/bin/env python3
# Papan logo RGJPROJECT v2 — 16 tanda geometris modern, bernomor.
# Ide umum terminal/bursa modern; semua tanda digambar sendiri.
import math, pathlib

G="url(#gold)"; GL="#f0dcab"; GM="#c9a96a"; GD="#8f7440"; W="#f4f1e8"; GR="#2ee6a8"; INK="#05070f"

def svg(inner): return f'<svg viewBox="0 0 200 200">{inner}</svg>'

marks=[]
# 1 R sudut — huruf R dipotong jadi panah grafik
marks.append(("R SUDUT","R tegas, kakinya panah naik", svg(f'''
<path d="M48 168 V34 h58 l34 34 -34 34 H48" fill="none" stroke="{G}" stroke-width="19" stroke-linejoin="miter"/>
<path d="M92 102 L150 168" stroke="{W}" stroke-width="19"/>
<circle cx="160" cy="34" r="7" fill="{GR}"/>''')))
# 2 Candle naik
candles=""
for x,top,bot,c in [(38,108,150,GD),(78,84,132,GM),(118,96,142,GD),(158,42,104,None)]:
    fill=c or G
    candles+=f'<path d="M{x} {top-20} V{bot+20}" stroke="{fill}" stroke-width="5"/><rect x="{x-14}" y="{top}" width="28" height="{bot-top}" rx="4" fill="{fill}"/>'
marks.append(("CANDLE NAIK","empat candle, yang terakhir emas", svg(candles+f'<path d="M24 176 H176" stroke="#ffffff22" stroke-width="3"/>')))
# 3 G orbit
marks.append(("G ORBIT","huruf G + satelit data", svg(f'''
<ellipse cx="100" cy="100" rx="92" ry="36" fill="none" stroke="{GD}" stroke-width="3" transform="rotate(-22 100 100)" stroke-dasharray="3 7"/>
<path d="M158 62 A66 66 0 1 0 166 122 H108" fill="none" stroke="{G}" stroke-width="18" stroke-linecap="square"/>
<circle cx="176" cy="52" r="10" fill="{GR}"/><circle cx="176" cy="52" r="19" fill="none" stroke="{GR}" stroke-opacity=".35" stroke-width="3"/>''')))
# 4 Prisma
marks.append(("PRISMA EMAS","data masuk, cahaya keluar", svg(f'''
<path d="M8 128 H66" stroke="{W}" stroke-width="6" stroke-linecap="round"/>
<polygon points="100,28 158,158 42,158" fill="url(#glass)" stroke="{GL}" stroke-width="3"/>
<polygon points="100,28 158,158 100,158" fill="#c9a96a33"/>
<path d="M122 108 L192 78 M126 122 L194 116 M122 136 L188 156" stroke="{GM}" stroke-width="6" stroke-linecap="round"/>
<path d="M126 122 L194 116" stroke="{GR}" stroke-width="6" stroke-linecap="round"/>''')))
# 5 Negatif squircle
marks.append(("BLOK NEGATIF","emas penuh, R terpotong gelap", svg(f'''
<rect x="26" y="26" width="148" height="148" rx="38" fill="{G}"/>
<path d="M66 150 V52 h42 l24 24 -24 24 H66 M96 100 l38 50" fill="none" stroke="{INK}" stroke-width="17"/>''')))
# 6 Heksagon sinyal
hexpts=" ".join(f"{100+78*math.cos(math.radians(a)):.0f},{100+78*math.sin(math.radians(a)):.0f}" for a in ( -90,-30,30,90,150,210))
marks.append(("HEKSAGON SINYAL","denyut pasar di dalam segienam", svg(f'''
<polygon points="{hexpts}" fill="#0a0e1a" stroke="{G}" stroke-width="6"/>
<path d="M38 116 L72 116 L88 72 L108 140 L122 96 L162 96" fill="none" stroke="{GR}" stroke-width="8" stroke-linejoin="round" stroke-linecap="round"/>
<circle cx="162" cy="96" r="7" fill="{GL}"/>''')))
# 7 Aperture / mata pasar
blades=""
for i in range(6):
    blades+=f'<path d="M100 22 A78 78 0 0 1 168 61 L118 82 Z" fill="{"#c9a96a" if i%2==0 else "#7d6435"}" transform="rotate({i*60} 100 100)"/>'
marks.append(("MATA PASAR","bukaan lensa, selalu mengawasi", svg(blades+f'<circle cx="100" cy="100" r="17" fill="{INK}"/><circle cx="100" cy="100" r="8" fill="{GR}"/>')))
# 8 Peta likuidasi
marks.append(("PETA LIKUIDASI","kotak kotak uang pasar", svg(f'''
<g rx="6"><rect x="24" y="34" width="82" height="92" rx="8" fill="{G}"/>
<rect x="114" y="34" width="62" height="54" rx="8" fill="#e05252"/>
<rect x="114" y="96" width="34" height="30" rx="6" fill="{GR}"/>
<rect x="154" y="96" width="22" height="30" rx="6" fill="{GD}"/>
<rect x="24" y="134" width="44" height="34" rx="6" fill="#39415c"/>
<rect x="76" y="134" width="58" height="34" rx="6" fill="{GM}"/>
<rect x="142" y="134" width="34" height="34" rx="6" fill="#e05252"/></g>
<text x="65" y="92" font-size="34" font-weight="900" fill="{INK}" text-anchor="middle" font-family="Noto Sans Display">RG</text>''')))
# 9 Garis tunggal RG
marks.append(("GARIS TUNGGAL","RG satu tarikan napas", svg(f'''
<path d="M36 164 V38 h44 a30 30 0 0 1 0 60 H36 l52 66" fill="none" stroke="{W}" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M172 66 A52 52 0 1 0 176 128 h-34" fill="none" stroke="{G}" stroke-width="13" stroke-linecap="round"/>''')))
# 10 Breakout
marks.append(("BREAKOUT","panah menembus tembok", svg(f'''
<path d="M34 34 h86 M34 34 v132 h132 v-70" fill="none" stroke="#4a5470" stroke-width="9"/>
<path d="M52 150 L150 52" stroke="{G}" stroke-width="17" stroke-linecap="square"/>
<path d="M104 44 h58 v58" fill="none" stroke="{GL}" stroke-width="17"/>''')))
# 11 Berlian / faset
marks.append(("FASET EMAS","permata dipotong tegas", svg(f'''
<polygon points="58,34 142,34 178,82 100,174 22,82" fill="url(#glass)" stroke="{GL}" stroke-width="3"/>
<polygon points="58,34 100,82 22,82" fill="#c9a96a55"/><polygon points="142,34 178,82 100,82" fill="#8f744066"/>
<polygon points="58,34 142,34 100,82" fill="#f0dcab44"/>
<path d="M22 82 H178 M58 34 L100 174 L142 34" stroke="{GL}" stroke-opacity=".65" stroke-width="3" fill="none"/>''')))
# 12 Terminal
marks.append(("TERMINAL","perintah hidup, kursor emas", svg(f'''
<rect x="18" y="38" width="164" height="124" rx="20" fill="#0a0e1a" stroke="#39415c" stroke-width="4"/>
<circle cx="42" cy="62" r="6" fill="#e05252"/><circle cx="64" cy="62" r="6" fill="{GM}"/><circle cx="86" cy="62" r="6" fill="{GR}"/>
<path d="M46 96 l30 24 -30 24" fill="none" stroke="{GR}" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/>
<rect x="96" y="136" width="52" height="12" rx="6" fill="{G}"/>''')))
# 13 Globe sesi
marks.append(("GLOBE SESI","Asia London New York", svg(f'''
<circle cx="100" cy="100" r="76" fill="#0a1020" stroke="{G}" stroke-width="6"/>
<ellipse cx="100" cy="100" rx="34" ry="76" fill="none" stroke="{GD}" stroke-width="3.5"/>
<ellipse cx="100" cy="100" rx="64" ry="76" fill="none" stroke="#39415c" stroke-width="3"/>
<path d="M24 100 H176 M36 62 H164 M36 138 H164" stroke="#39415c" stroke-width="3"/>
<circle cx="138" cy="66" r="9" fill="{GR}"/><circle cx="66" cy="122" r="7" fill="{GL}"/><circle cx="112" cy="146" r="6" fill="{GM}"/>''')))
# 14 Tumpuk naik
ch=""
for i,(y,c,o) in enumerate([(58,GL,1),(98,GM,.75),(138,GD,.5)]):
    ch+=f'<path d="M34 {y+34} L100 {y} L166 {y+34}" fill="none" stroke="{c}" stroke-opacity="{o}" stroke-width="18" stroke-linejoin="miter"/>'
marks.append(("TUMPUK NAIK","tiga lapis dorongan", svg(ch)))
# 15 Matriks data R
rows=["####.","#...#","#...#","####.","#.#..","#..#.","#...#"]
dots=""
for r,row in enumerate(rows):
    for c,ch2 in enumerate(row):
        x,y=48+c*26,30+r*23
        if ch2=='#': dots+=f'<rect x="{x-9}" y="{y-9}" width="18" height="18" rx="5" fill="{G if (r+c)%3 else GL}"/>'
        else: dots+=f'<circle cx="{x}" cy="{y}" r="3" fill="#39415c"/>'
marks.append(("MATRIKS DATA","R dari titik data hidup", svg(dots)))
# 16 Au 79
marks.append(("Au 79","emas sungguhan, nomor atomnya", svg(f'''
<rect x="34" y="22" width="132" height="156" rx="16" fill="#0a0e1a" stroke="{G}" stroke-width="6"/>
<text x="52" y="58" font-size="26" font-weight="700" fill="{GM}" font-family="Noto Sans Mono">79</text>
<circle cx="146" cy="48" r="7" fill="{GR}"/>
<text x="100" y="132" font-size="82" font-weight="900" fill="{GL}" text-anchor="middle" font-family="Noto Sans Display">Au</text>
<text x="100" y="164" font-size="15" letter-spacing="5" fill="#9aa3ba" text-anchor="middle" font-family="Noto Sans Mono">XAU</text>''')))

tiles=""
for i,(name,desc,m) in enumerate(marks,1):
    tiles+=f'''<section><div class="no">{i:02d}</div><div class="mark">{m}</div>
    <div class="word">RGJ<span>PROJECT</span></div><h2>{name}</h2><p>{desc}</p></section>'''

html=f'''<!doctype html><meta charset="utf-8"><style>
*{{margin:0;box-sizing:border-box}} body{{background:#04060c;color:#f4f1e8;font-family:"Noto Sans Display",sans-serif;padding:56px}}
header{{display:flex;justify-content:space-between;align-items:flex-end;margin-bottom:42px}}
h1{{font-size:64px;font-weight:900;letter-spacing:-1px}} h1 span{{color:#c9a96a}}
header p{{color:#9aa3ba;font-size:22px;text-align:right;line-height:1.5}}
.grid{{display:grid;grid-template-columns:repeat(4,1fr);gap:22px}}
section{{position:relative;background:radial-gradient(120% 90% at 50% 0%,#121830 0%,#070a14 62%);border:1px solid #ffffff14;border-radius:28px;padding:34px 26px 28px;text-align:center;box-shadow:inset 0 1px 0 #ffffff18}}
.no{{position:absolute;top:18px;left:20px;font-family:"Noto Sans Mono";font-size:24px;font-weight:700;color:#05070f;background:linear-gradient(135deg,#f0dcab,#c9a96a);border-radius:999px;padding:6px 16px}}
.mark{{height:250px;display:grid;place-items:center}} .mark svg{{width:235px;height:235px;filter:drop-shadow(0 18px 28px #00000088)}}
.word{{font-size:25px;font-weight:900;letter-spacing:3px;margin-top:8px}} .word span{{color:#c9a96a}}
h2{{font-size:19px;letter-spacing:3px;color:#f0dcab;margin-top:18px}}
section p{{color:#8b93a9;font-size:17px;margin-top:7px;line-height:1.4}}
footer{{color:#69718a;font-size:20px;margin-top:38px;text-align:center;letter-spacing:2px}}
</style>
<svg width="0" height="0"><defs>
<linearGradient id="gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f6e7bd"/><stop offset=".45" stop-color="#c9a96a"/><stop offset="1" stop-color="#8f7440"/></linearGradient>
<linearGradient id="glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f0dcab" stop-opacity=".28"/><stop offset="1" stop-color="#c9a96a" stop-opacity=".06"/></linearGradient>
</defs></svg>
<header><h1>RGJ<span>PROJECT</span><br>16 LOGO BARU</h1><p>Pilih nomornya, kawan.<br>Yang terpilih jadi logo, ikon HP,<br>watermark, dan kepala website.</p></header>
<div class="grid">{tiles}</div>
<footer>OBSIDIAN · EMAS SAMPANYE · TERMINAL PASAR HIDUP</footer>'''
p=pathlib.Path(__file__).with_name("papan-merek-v2.html"); p.write_text(html); print(p, len(marks))
