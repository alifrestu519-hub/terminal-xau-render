#!/usr/bin/env python3
"""Bedah tick hidup biquote + poll candle M1 (tangkapan rekam-tick.mjs)."""
import json, math, os, statistics, collections
from datetime import datetime, timezone, timedelta
DIR = os.path.dirname(os.path.abspath(__file__)); WIB = timezone(timedelta(hours=7))
wib = lambda ms: datetime.fromtimestamp(ms/1000, WIB).strftime('%d %b %H:%M:%S')
rows = [json.loads(l) for l in open(os.path.join(DIR,'tick-hidup.jsonl'))]
poll = [json.loads(l) for l in open(os.path.join(DIR,'poll-candle-m1.jsonl'))]
def pct(v,p):
    s=sorted(v); k=(len(s)-1)*p/100; f=math.floor(k)
    return s[f] if f+1>=len(s) else s[f]+(s[f+1]-s[f])*(k-f)
spreads=[round(r['tick']['ask']-r['tick']['bid'],5) for r in rows]
mids=[(r['tick']['bid']+r['tick']['ask'])/2 for r in rows]
gaps=[rows[i]['terimaMs']-rows[i-1]['terimaMs'] for i in range(1,len(rows))]
lompat=[(abs(mids[i]-mids[i-1]), rows[i]['terimaMs'], mids[i-1], mids[i], gaps[i-1]) for i in range(1,len(rows))]
# pagar validTick server.js saat dibaca 00.40 WIB: ask-bid>10 dibuang, bid 500..20000, ask>=bid
dibuang=[r for r in rows if r['tick']['ask']-r['tick']['bid']>10 or r['tick']['ask']<r['tick']['bid']
         or not (500<=r['tick']['bid']<=20000)]
# drift dalam jendela t detik (biaya jeda cache): maks gerak mid dari titik awal
def drift(detik):
    out=[]
    for i,r in enumerate(rows):
        j=i
        while j+1<len(rows) and rows[j+1]['terimaMs']-r['terimaMs']<=detik*1000: j+=1
        if j>i: out.append(max(abs(m-mids[i]) for m in mids[i:j+1]))
    return dict(median=round(statistics.median(out),3), p90=round(pct(out,90),3),
                p99=round(pct(out,99),3), maks=round(max(out),3), n=len(out))
per_menit={}
for r in rows: per_menit.setdefault(r['terimaMs']//60000,[]).append(r)
candle_tv={}
for p in poll:
    for b in p.get('bars',[]):
        if not b['isOpen']: candle_tv[b['openTime']]=b
menit=[]
for k in sorted(per_menit):
    v=per_menit[k]; ms=[(x['tick']['bid']+x['tick']['ask'])/2 for x in v]
    iso=datetime.fromtimestamp(k*60,timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
    c=candle_tv.get(iso)
    menit.append(dict(menitWib=wib(k*60000), tickDiterima=len(v), midRendah=round(min(ms),3),
        midTinggi=round(max(ms),3), rentangTick=round(max(ms)-min(ms),3),
        candle=c and dict(o=c['open'],h=c['high'],l=c['low'],c=c['close'],tickVolume=c['tickVolume'])))
# kapan candle tertutup pertama terlihat di poll (poll tiap 5 dtk, jadi resolusi 5 dtk)
terlihat={}
for p in poll:
    for b in p.get('bars',[]):
        if not b['isOpen'] and b['openTime'] not in terlihat:
            tutup=int(datetime.fromisoformat(b['openTime'].replace('Z','+00:00')).timestamp()*1000)+60000
            terlihat[b['openTime']]=dict(candle=b['openTime'], tutupWib=wib(tutup),
                pollMulaiSesudahTutupDetik=round((p['mulaiMs']-tutup)/1000,2),
                pollSelesaiSesudahTutupDetik=round((p['selesaiMs']-tutup)/1000,2),
                latensiPollMs=p['selesaiMs']-p['mulaiMs'])
lat=[p['selesaiMs']-p['mulaiMs'] for p in poll if 'bars' in p]
stempel=[(int(datetime.fromisoformat(r['tick']['timestamp'].replace('Z','+00:00')).timestamp()*1000)-r['terimaMs']) for r in rows]
hasil=dict(
  rekam=dict(tick=len(rows), mulaiWib=wib(rows[0]['terimaMs']), selesaiWib=wib(rows[-1]['terimaMs']),
             durasiMenit=round((rows[-1]['terimaMs']-rows[0]['terimaMs'])/60000,2),
             tickPerMenit=round(len(rows)/((rows[-1]['terimaMs']-rows[0]['terimaMs'])/60000),1),
             sumber=collections.Counter(r['tick'].get('source') for r in rows),
             rentangMid=[round(min(mids),3),round(max(mids),3)], gerakBersih=round(mids[-1]-mids[0],3)),
  spreadMentah=dict(nilaiUnik=dict(collections.Counter(spreads)), min=min(spreads), maks=max(spreads)),
  pagarValidTick10Dolar=dict(dibuang=len(dibuang), spreadTerlebar=max(spreads),
             jarakKePagar=round(10-max(spreads),2)),
  jedaAntarTickMs=dict(median=statistics.median(gaps), p90=round(pct(gaps,90)), p99=round(pct(gaps,99)),
             maks=max(gaps), maksWib=wib(rows[gaps.index(max(gaps))+1]['terimaMs']),
             diAtas2Detik=sum(g>2000 for g in gaps), diAtas5Detik=sum(g>5000 for g in gaps)),
  lompatanAntarTick=dict(median=round(statistics.median([x[0] for x in lompat]),3),
             p99=round(pct([x[0] for x in lompat],99),3), maks=round(max(x[0] for x in lompat),3),
             terbesar=[dict(wib=wib(t),dari=round(a,3),ke=round(b,3),lompat=round(d,3),jedaMs=g)
                       for d,t,a,b,g in sorted(lompat,reverse=True)[:6]]),
  driftJendela={f'{d}dtk':drift(d) for d in (2,15,19,30,34,60)},
  stempelServerMinusTerimaMs=dict(median=statistics.median(stempel), min=min(stempel), maks=max(stempel),
             catatan='timestamp tick resolusi 1 detik'),
  perMenit=menit,
  pollCandle=dict(n=len(poll), galat=sum(1 for p in poll if 'error' in p),
             latensiMs=dict(median=statistics.median(lat), p90=round(pct(lat,90)), maks=max(lat)),
             candleTertutupPertamaTerlihat=[v for v in terlihat.values() if -5<=v['pollMulaiSesudahTutupDetik']<=30]),
)
json.dump(hasil, open(os.path.join(DIR,'bedah-tick.json'),'w'), indent=1, ensure_ascii=False, default=str)
print(json.dumps(hasil, indent=1, ensure_ascii=False, default=str))
