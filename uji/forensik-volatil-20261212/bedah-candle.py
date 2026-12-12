#!/usr/bin/env python3
"""Bedah candle biquote mentah (tanpa mengubah data). ATR14 = rata-rata 14 TR,
rumus persis atrArr/atrPada bot-kertas. Khas = median maks 100 ATR14 bergeser
yang jendelanya berakhir sebelum 14 candle kini (ukurVolatilitas RAK 29a)."""
import json, math, os, statistics, sys
from datetime import datetime, timezone, timedelta

DIR = os.path.dirname(os.path.abspath(__file__))
WIB = timezone(timedelta(hours=7))
LANGKAH = {'m1': 60, 'm5': 300, 'm15': 900, 'm30': 1800, 'h1': 3600, 'd1': 86400}

def muat(nama):
    j = json.load(open(os.path.join(DIR, nama)))
    bars = []
    for b in j['bars']:
        t = datetime.fromisoformat(b['openTime'].replace('Z', '+00:00'))
        bars.append(dict(t=int(t.timestamp()), iso=b['openTime'], o=b['open'], h=b['high'],
                         l=b['low'], c=b['close'], tv=b.get('tickVolume'), open=bool(b.get('isOpen'))))
    return sorted(bars, key=lambda x: x['t'])

def wib(ts): return datetime.fromtimestamp(ts, WIB).strftime('%d %b %H:%M')
def utc(ts): return datetime.fromtimestamp(ts, timezone.utc).strftime('%d %b %H:%M:%SZ')

def trs(a):
    return [None] + [max(a[i]['h']-a[i]['l'], abs(a[i]['h']-a[i-1]['c']), abs(a[i]['l']-a[i-1]['c']))
                     for i in range(1, len(a))]

def atr_pada(a, TR, e):
    if e < 14 or e >= len(a): return None
    return sum(TR[e-13:e+1]) / 14

def volatilitas(a, TR, n=None):
    n = n or len(a); a = a[:n]
    kini = atr_pada(a, TR, n-1); akhir = n-15
    nilai = [atr_pada(a, TR, e) for e in range(max(14, akhir-99), akhir+1)]
    nilai = [v for v in nilai if v]
    khas = statistics.median(nilai) if len(nilai) >= 20 else None
    return dict(atrKini=round(kini,4) if kini else None, atrKhas=round(khas,4) if khas else None,
                rasio=round(kini/khas,3) if kini and khas else None, sampelKhas=len(nilai))

def pct(v, p):
    if not v: return None
    s = sorted(v); k = (len(s)-1)*p/100; f = math.floor(k)
    return s[f] if f+1 >= len(s) else s[f] + (s[f+1]-s[f])*(k-f)

def ringkas_candle(c, extra=None):
    d = dict(jamWib=wib(c['t']), utc=utc(c['t']), o=c['o'], h=c['h'], l=c['l'], c=c['c'],
             range=round(c['h']-c['l'],3), badan=round(abs(c['c']-c['o']),3),
             sumbuAtas=round(c['h']-max(c['o'],c['c']),3), sumbuBawah=round(min(c['o'],c['c'])-c['l'],3),
             arah='naik' if c['c']>c['o'] else 'turun' if c['c']<c['o'] else 'datar', tickVolume=c['tv'])
    if extra: d.update(extra)
    return d

hasil = {}
for tf in ['m1','m5','m15','m30','h1','d1']:
    semua = muat(f'candle-{tf}-awal.json')
    a = [c for c in semua if not c['open']]
    TR = trs(a); langkah = LANGKAH[tf]
    ranges = [c['h']-c['l'] for c in a]
    gaps = []
    for i in range(1, len(a)):
        gaps.append(dict(i=i, jamWib=wib(a[i]['t']), utc=utc(a[i]['t']),
                         gapHarga=round(a[i]['o']-a[i-1]['c'],3),
                         jedaDetik=a[i]['t']-a[i-1]['t']-langkah,
                         tutupSebelum=a[i-1]['c'], buka=a[i]['o']))
    gaps_kontigu = [g for g in gaps if g['jedaDetik'] == 0]
    lubang = [g for g in gaps if g['jedaDetik'] != 0]
    # rasio volatilitas bergeser: berapa sering ambang 1.5/2/2.5/3 tersentuh
    rasio_seri = []
    for n in range(50, len(a)+1):
        v = volatilitas(a, TR, n)
        if v['rasio']: rasio_seri.append((a[n-1]['t'], v['rasio'], v['atrKini'], v['atrKhas']))
    ambang = {}
    for amb in [1.25, 1.5, 1.75, 2.0, 2.5, 3.0]:
        kena = [r for r in rasio_seri if r[1] >= amb]
        ambang[str(amb)] = dict(candle=len(kena), dari=len(rasio_seri),
                                persen=round(100*len(kena)/len(rasio_seri),1) if rasio_seri else None,
                                pertamaWib=wib(kena[0][0]) if kena else None,
                                terakhirWib=wib(kena[-1][0]) if kena else None)
    # kecepatan: gerak tutup-ke-tutup per menit + jendela bergeser
    per_menit = langkah/60
    kec = [abs(a[i]['c']-a[i-1]['c'])/per_menit for i in range(1,len(a)) if a[i]['t']-a[i-1]['t']==langkah]
    jendela = {}
    for menit in [5, 15, 30, 60]:
        k = int(menit*60/langkah)
        if k < 1 or k >= len(a): continue
        best = None
        for i in range(k, len(a)):
            if a[i]['t']-a[i-k]['t'] != k*langkah: continue
            seg = a[i-k:i+1]
            gerak = a[i]['c']-a[i-k]['o']
            rentang = max(c['h'] for c in seg)-min(c['l'] for c in seg)
            if best is None or rentang > best['rentang']:
                best = dict(mulaiWib=wib(a[i-k]['t']), akhirWib=wib(a[i]['t']+langkah),
                            rentang=round(rentang,2), gerakBersih=round(gerak,2),
                            dolarPerMenitRentang=round(rentang/menit,3),
                            dolarPerMenitBersih=round(abs(gerak)/menit,3))
        if best: jendela[f'{menit}mnt'] = best
    jam = {}
    for c in a:
        k = wib(c['t'] - c['t'] % 3600)
        jam.setdefault(k, []).append(c)
    per_jam = {k: dict(n=len(v), buka=v[0]['o'], tutup=v[-1]['c'], gerak=round(v[-1]['c']-v[0]['o'],2),
                       tinggi=max(c['h'] for c in v), rendah=min(c['l'] for c in v),
                       rentang=round(max(c['h'] for c in v)-min(c['l'] for c in v),2),
                       rangeMedian=round(statistics.median([c['h']-c['l'] for c in v]),3),
                       rangeMaks=round(max(c['h']-c['l'] for c in v),3),
                       tickVol=sum(c['tv'] or 0 for c in v)) for k, v in jam.items()}
    terakhir = a[-1]['t']
    def jendela_jam(j):
        seg = [c for c in a if c['t'] > terakhir - j*3600]
        return dict(n=len(seg), rangeMedian=round(statistics.median([c['h']-c['l'] for c in seg]),3),
                    rangeRata=round(statistics.mean([c['h']-c['l'] for c in seg]),3),
                    rangeMaks=round(max(c['h']-c['l'] for c in seg),3),
                    rentang=round(max(c['h'] for c in seg)-min(c['l'] for c in seg),2),
                    gerakBersih=round(seg[-1]['c']-seg[0]['o'],2)) if seg else None
    hasil[tf] = dict(
        candleTertutup=len(a), dariWib=wib(a[0]['t']), sampaiWib=wib(a[-1]['t']+langkah),
        candleTerbukaTerakhir=ringkas_candle(semua[-1]) if semua[-1]['open'] else None,
        volatilitasKini=volatilitas(a, TR),
        atr14Seri=dict(min=round(min(r[2] for r in rasio_seri),3), maks=round(max(r[2] for r in rasio_seri),3),
                       maksWib=wib(max(rasio_seri, key=lambda r: r[2])[0]),
                       rasioMaks=max(r[1] for r in rasio_seri),
                       rasioMaksWib=wib(max(rasio_seri, key=lambda r: r[1])[0]),
                       rasioMedian=round(statistics.median([r[1] for r in rasio_seri]),3)) if rasio_seri else None,
        ambangTersentuh=ambang,
        range=dict(median=round(statistics.median(ranges),3), rata=round(statistics.mean(ranges),3),
                   p90=round(pct(ranges,90),3), p99=round(pct(ranges,99),3), maks=round(max(ranges),3)),
        candleTerbesar=[ringkas_candle(c, dict(tr=round(TR[a.index(c)],3) if TR[a.index(c)] else None))
                        for c in sorted(a, key=lambda c: c['h']-c['l'], reverse=True)[:8]],
        sumbuTerpanjang=[ringkas_candle(c) for c in sorted(
            a, key=lambda c: max(c['h']-max(c['o'],c['c']), min(c['o'],c['c'])-c['l']), reverse=True)[:5]],
        gapKontigu=dict(n=len(gaps_kontigu),
                        absMedian=round(statistics.median([abs(g['gapHarga']) for g in gaps_kontigu]),3) if gaps_kontigu else None,
                        absMaks=max((abs(g['gapHarga']) for g in gaps_kontigu), default=None),
                        terbesar=sorted(gaps_kontigu, key=lambda g: abs(g['gapHarga']), reverse=True)[:6]),
        lubangWaktu=[{k: g[k] for k in ('jamWib','utc','gapHarga','jedaDetik','tutupSebelum','buka')} for g in lubang],
        kecepatanTutupKeTutup=dict(medianDolarPerMenit=round(statistics.median(kec),3) if kec else None,
                                   p99=round(pct(kec,99),3) if kec else None,
                                   maks=round(max(kec),3) if kec else None),
        jendelaTertajam=jendela,
        jamTerakhir=dict(satuJam=jendela_jam(1), tigaJam=jendela_jam(3), limaJam=jendela_jam(5)),
        perJamWib=per_jam if tf in ('m1','m5') else None,
        tickVolume=dict(median=statistics.median([c['tv'] or 0 for c in a]),
                        maks=max(c['tv'] or 0 for c in a),
                        maksWib=wib(max(a, key=lambda c: c['tv'] or 0)['t'])),
        rasioSeriTerakhir=[dict(jamWib=wib(t), rasio=r, atr=k, khas=kh) for t,r,k,kh in rasio_seri[-12:]],
    )

json.dump(hasil, open(os.path.join(DIR,'bedah-candle.json'),'w'), indent=1, ensure_ascii=False)
for tf in ['m1','m5','m15','h1','d1']:
    h = hasil[tf]
    print(f"\n=== {tf.upper()} n={h['candleTertutup']} {h['dariWib']}..{h['sampaiWib']} WIB")
    print(' vol kini', h['volatilitasKini'], '| seri', h['atr14Seri'])
    print(' range', h['range'], '| tickVol', h['tickVolume'])
    print(' ambang', {k: (v['candle'], v['persen'], v['pertamaWib'], v['terakhirWib']) for k,v in h['ambangTersentuh'].items()})
    print(' terbesar', [(c['jamWib'], c['range'], c['badan'], c['sumbuAtas'], c['sumbuBawah'], c['arah'], c['o'], c['c']) for c in h['candleTerbesar'][:4]])
    print(' gap', h['gapKontigu']['absMedian'], h['gapKontigu']['absMaks'], [(g['jamWib'],g['gapHarga']) for g in h['gapKontigu']['terbesar'][:3]], 'lubang', len(h['lubangWaktu']), h['lubangWaktu'][:4])
    print(' kec', h['kecepatanTutupKeTutup'], 'jendela', h['jendelaTertajam'])
    print(' jamTerakhir', h['jamTerakhir'])
print('\nM1 per jam:'); [print(' ',k,v) for k,v in hasil['m1']['perJamWib'].items()]
print('\nM5 per jam (12 terakhir):'); [print(' ',k,v) for k,v in list(hasil['m5']['perJamWib'].items())[-12:]]
print('\nM1 rasio terakhir', hasil['m1']['rasioSeriTerakhir'])
print('M5 rasio terakhir', hasil['m5']['rasioSeriTerakhir'])
