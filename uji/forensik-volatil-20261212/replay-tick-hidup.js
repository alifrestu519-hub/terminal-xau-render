'use strict';
/* Replay segmen TICK HIDUP terekam (bid/ask nyata biquote, bukan interpolasi)
   dengan cache candle produksi disimulasikan persis: TTL 15 dtk M1 / 30 dtk
   M5 dari ambilan terakhir (futProxy server.js), evaluasi tiap 2 dtk,
   pantauTick tiap tick. Keadaan segar; kalender upcoming tangkapan sah
   untuk segmen ini. Latensi ambil candle dianggap 0 (terukur lokal
   0,15-1,4 dtk di poll; jeda nyata tinggal ditambah itu). */
const fs = require('fs'); const path = require('path'); const DIR = __dirname;
const { buatBotKertas } = require(path.join(DIR, 'bot-kertas-snapshot-uji.js'));
function muat(tf) { const p = new Map();
  for (const a of ['awal','akhir']) { const f = path.join(DIR, `candle-${tf}-${a}.json`); if (!fs.existsSync(f)) continue;
    for (const b of JSON.parse(fs.readFileSync(f,'utf8')).bars) p.set(Date.parse(b.openTime),
      { t: Date.parse(b.openTime), o:+b.open, h:+b.high, l:+b.low, c:+b.close, open:!!b.isOpen }); }
  return [...p.values()].sort((x,y)=>x.t-y.t); }
const C = { M1: muat('m1'), M5: muat('m5') }, L = { M1:60000, M5:300000 }, TTL = { M1:15000, M5:30000 };
const events = ['kalender-high.json','kalender-medium.json'].flatMap((f)=>{const j=JSON.parse(fs.readFileSync(path.join(DIR,f),'utf8'));return Array.isArray(j)?j:(j.events||[]);});
const ticks = fs.readFileSync(path.join(DIR,'tick-hidup.jsonl'),'utf8').trim().split('\n').map((l)=>JSON.parse(l));
const wib = (t)=>new Date(t).toLocaleString('id-ID',{timeZone:'Asia/Jakarta',day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false});
(async () => {
  const dataDir = path.join(DIR,'keadaan-tick-hidup'); fs.rmSync(dataDir,{recursive:true,force:true}); fs.mkdirSync(dataDir,{recursive:true});
  let simNow = ticks[0].terimaMs, tickKini = null; const cache = {}; const deteksi = [];
  const bot = buatBotKertas({
    ambilCandle: async (tf) => {
      if (cache[tf] && simNow - cache[tf].at < TTL[tf]) return cache[tf].payload;
      const bars = C[tf].filter((c)=>!c.open && c.t + L[tf] <= simNow).slice(-160)
        .map((c)=>({t:c.t,o:c.o,h:c.h,l:c.l,c:c.c,open:false}));
      const payload = { bars, source:'OHLC biquote '+tf+' (cache simulasi TTL produksi)', fetchedAt:new Date(simNow).toISOString() };
      const terakhir = bars.length ? bars[bars.length-1].t : null;
      if (terakhir != null && (!cache[tf] || cache[tf].terakhir !== terakhir))
        deteksi.push({ tf, candleWib: wib(terakhir), tutupWib: wib(terakhir+L[tf]),
          terdeteksiWib: wib(simNow), jedaDetik: +((simNow-(terakhir+L[tf]))/1000).toFixed(2) });
      cache[tf] = { at: simNow, payload, terakhir }; return payload;
    },
    tick: () => tickKini, kalender: async () => ({ events }), dataDir, awet:false, otomatis:false,
    sessionRole:()=>null, sameOrigin:()=>false, sendJson:()=>{}, bacaBadanKecil:()=>{}, halaman:()=>'', kirimHalaman:()=>{},
  });
  const U = bot._uji; let evalBerikut = simNow; let nEval = 0;
  for (const r of ticks) {
    simNow = r.terimaMs;
    tickKini = { symbol:'XAUUSD', bid:r.tick.bid, ask:r.tick.ask, receivedAt:r.terimaMs, source:'biquote MT5' };
    U.pantauTick(simNow);
    if (simNow >= evalBerikut) { await U.evaluasi(simNow); nEval++; evalBerikut = simNow + 2000; }
  }
  const s = U.keadaan();
  const hasil = { segmen:{ tick:ticks.length, mulaiWib:wib(ticks[0].terimaMs), selesaiWib:wib(ticks[ticks.length-1].terimaMs), evaluasi:nEval },
    jedaDeteksiCandle: deteksi.filter((d)=>d.jedaDetik>=0 && d.jedaDetik<120),
    ekuitas:s.ekuitas, entryTotal:s.entryTotal, corong:s.corong,
    posisi:s.posisi, tertutup:s.tertutup,
    rencanaAkhir:s.rencana.map((r)=>({tf:r.tf,sisi:r.sisi,jenis:r.jenisRencana,entry:r.entry,sl:r.sl,tp:r.tp,rr:r.rrRencana,atr:r.atr,dibuatWib:wib(r.dibuatAt)})),
    analisisAkhir:{ M1:s.analisis.M1 && {atr:s.analisis.M1.atr,volatilitas:s.analisis.M1.volatilitas,harga:s.analisis.M1.price},
                    M5:s.analisis.M5 && {atr:s.analisis.M5.atr,volatilitas:s.analisis.M5.volatilitas,harga:s.analisis.M5.price} },
    sinyal:s.sinyal.map((x)=>({wib:wib(x.at),tf:x.tf,sisi:x.sisi,jenis:x.jenisRencana,hasil:x.hasil,sebab:x.sebab})) };
  fs.writeFileSync(path.join(DIR,'replay-tick-hidup-hasil.json'), JSON.stringify(hasil,null,1));
  console.log(JSON.stringify(hasil,null,1));
})().catch((e)=>{console.error(e.stack);process.exit(1);});
