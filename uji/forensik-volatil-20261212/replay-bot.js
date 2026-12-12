'use strict';
/* Harness replay bot kertas di atas candle NYATA biquote malam 11-12 Des 2026.
   Bot diimpor APA ADANYA dari snapshot uji (bot-kertas-snapshot-uji.js,
   sha256 3c7389f0... diambil 12 Des 00.41.54 WIB; pekerja lain sedang mengedit
   berkas produksi, jadi snapshot dibekukan supaya replay bisa diulang).
   Yang diganti HANYA deps: ambilCandle/tick/kalender/dataDir, otomatis=false,
   lalu _uji.evaluasi(now) + _uji.pantauTick(now) digerakkan jam simulasi.

   BATAS JUJUR (ditulis juga ke hasil):
   - Candle biquote = MID (terbukti: candle 17:42Z H/L 3710,965/3709,847 =
     persis mid tick hidup menit itu). Tick replay = mid -/+ $0,07, spread
     mentah $0,14 persis seperti SELURUH tick hidup yang terekam.
   - Urutan H/L di dalam candle M1 TIDAK diketahui dari OHLC. Dua jalur
     dijalankan: O-H-L-C dan O-L-H-C, diinterpolasi langkah $0,10 (tickVolume
     M1 median 202/menit, jadi harga nyata memang rapat; lompatan antar-candle
     DIPERTAHANKAN apa adanya sebagai tick pertama menit berikut = open).
     Selisih dua jalur = batas ambiguitas OHLC, bukan dua vonis.
   - Evaluasi di tutup candle +2 dtk dengan tick = open candle berikut
     (harga nyata pertama). Produksi: evaluasi tiap 2 dtk TAPI cache candle
     15 dtk M1 / 30 dtk M5 + latensi ambil, jadi deteksi nyata 0-~19 dtk (M1)
     / 0-~34 dtk (M5) sesudah tutup; replay ini kasus TERBAIK deteksi.
   - Kalender: endpoint biquote hanya 'upcoming' saat ditangkap (00.41 WIB),
     berita yang sudah lewat malam itu tidak ada di berkas -> gerbang berita
     TIDAK teruji di replay riwayat ini. Entry yang lahir bisa saja di produksi
     ditahan berita USD tinggi bila ada rilis di jendela itu.
   - Riwayat M1 yang bisa ditangkap hanya 300 candle (limit endpoint), jadi
     replay 'malam' mulai 20.41 WIB dengan 60 candle M1 (produksi 160; zona
     awal bisa beda), dan replay 'setia160' mulai 22.21 WIB dengan 160 penuh.
   - Keadaan awal segar $10/1.000 USC, bukan keadaan produksi Restu. */
const fs = require('fs');
const path = require('path');
const DIR = __dirname;
const { buatBotKertas } = require(path.join(DIR, 'bot-kertas-snapshot-uji.js'));

function muatCandle(tf) {
  const peta = new Map();
  for (const akhiran of ['awal', 'akhir']) {
    const f = path.join(DIR, `candle-${tf}-${akhiran}.json`);
    if (!fs.existsSync(f)) continue;
    for (const b of JSON.parse(fs.readFileSync(f, 'utf8')).bars) {
      const c = { t: Date.parse(b.openTime), o: +b.open, h: +b.high, l: +b.low, c: +b.close, open: !!b.isOpen, tv: b.tickVolume };
      const lama = peta.get(c.t);
      if (!lama || (lama.open && !c.open) || akhiran === 'akhir') peta.set(c.t, c);
    }
  }
  return [...peta.values()].sort((a, b) => a.t - b.t);
}
const CANDLE = { M1: muatCandle('m1'), M5: muatCandle('m5') };
const LANGKAH = { M1: 60000, M5: 300000 };
const kalenderEvents = ['kalender-high.json', 'kalender-medium.json']
  .filter((f) => fs.existsSync(path.join(DIR, f)))
  .flatMap((f) => { const j = JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')); return Array.isArray(j) ? j : (j.events || []); });
const wib = (t) => new Date(t).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });

async function replay({ nama, mulaiIso, jalur }) {
  const dataDir = path.join(DIR, 'keadaan-' + nama);
  fs.rmSync(dataDir, { recursive: true, force: true });
  fs.mkdirSync(dataDir, { recursive: true });
  let simNow = Date.parse(mulaiIso);
  let tickKini = null;
  const setTick = (mid, at) => { tickKini = { symbol: 'XAUUSD', bid: +(mid - 0.07).toFixed(3), ask: +(mid + 0.07).toFixed(3), receivedAt: at, source: 'biquote MT5 (replay mid candle)' }; };
  const bot = buatBotKertas({
    ambilCandle: async (tf) => ({
      bars: CANDLE[tf].filter((c) => !c.open && c.t + LANGKAH[tf] <= simNow).slice(-160)
        .map((c) => ({ t: c.t, o: c.o, h: c.h, l: c.l, c: c.c, open: false })),
      source: 'OHLC biquote ' + tf + ' (tangkapan forensik)', fetchedAt: new Date(simNow).toISOString(),
    }),
    tick: () => tickKini,
    kalender: async () => ({ events: kalenderEvents }),
    dataDir, awet: false, otomatis: false,
    sessionRole: () => null, sameOrigin: () => false,
    sendJson: () => {}, bacaBadanKecil: () => {}, halaman: () => '', kirimHalaman: () => {},
  });
  const U = bot._uji;
  const m1 = CANDLE.M1.filter((c) => !c.open);
  const akhir = m1[m1.length - 1].t + 60000;
  const jejak = [];        // volatilitas + buku tiap menit
  let maksPosisi = 0, maksRisikoTerbuka = 0;
  const catatBuku = (at) => {
    const s = U.keadaan();
    maksPosisi = Math.max(maksPosisi, s.posisi.length);
    maksRisikoTerbuka = Math.max(maksRisikoTerbuka, s.posisi.reduce((a, p) => a + (p.risikoDolar || 0), 0));
    return s;
  };
  // evaluasi awal: persenjatai rencana dari data s.d. mulai
  const candleMulai = m1.find((c) => c.t === simNow) || m1.find((c) => c.t > simNow);
  simNow = candleMulai.t + 2000; setTick(candleMulai.o, simNow);
  await U.evaluasi(simNow);
  for (const c of m1.filter((x) => x.t >= candleMulai.t)) {
    // jalur harga di dalam menit ini
    const titik = jalur === 'H-dulu' ? [c.o, c.h, c.l, c.c] : [c.o, c.l, c.h, c.c];
    const segmen = [];
    for (let i = 1; i < titik.length; i++) {
      const dari = titik[i - 1], ke = titik[i];
      const n = Math.max(1, Math.ceil(Math.abs(ke - dari) / 0.10));
      for (let k = (i === 1 ? 0 : 1); k <= n; k++) segmen.push(dari + (ke - dari) * k / n);
    }
    segmen.forEach((mid, i) => {
      const at = c.t + Math.round(1000 + 58000 * (segmen.length === 1 ? 0 : i / (segmen.length - 1)));
      simNow = at; setTick(mid, at); U.pantauTick(at); catatBuku(at);
    });
    // tutup candle: evaluasi +2 dtk, tick = open candle berikut (nyata) / tutup ini
    const berikut = m1.find((x) => x.t === c.t + 60000);
    simNow = c.t + 60000 + 2000;
    setTick(berikut ? berikut.o : c.c, simNow);
    U.pantauTick(simNow);           // gap antar-candle kena TP/SL lebih dulu, seperti tick nyata
    await U.evaluasi(simNow);
    const s = catatBuku(simNow);
    jejak.push({ at: simNow, wib: wib(simNow), harga: c.c,
      volM1: s.analisis.M1 && s.analisis.M1.volatilitas || null,
      volM5: s.analisis.M5 && s.analisis.M5.volatilitas || null,
      atrM1: s.analisis.M1 && s.analisis.M1.atr, atrM5: s.analisis.M5 && s.analisis.M5.atr,
      rencana: s.rencana.length, posisi: s.posisi.length, ekuitas: s.ekuitas,
      peran: s.posisi.map((p) => p.tf + ' ' + p.sisi + ' ' + p.peranEntry) });
  }
  const s = U.keadaan();
  const sebab = {};
  for (const x of s.sinyal) {
    const k = x.hasil + ' :: ' + String(x.sebab || '').split(' — ')[0].split(':')[0].slice(0, 70);
    sebab[k] = (sebab[k] || 0) + 1;
  }
  const ringkasPos = (p) => ({ tf: p.tf, sisi: p.sisi, peran: p.peranEntry, jenis: p.jenisRencana,
    bukaWib: wib(p.bukaAt), entry: p.entry, entryRencana: p.entryRencana, sl: p.sl, tp: p.tp,
    atrRencana: p.atr, jarakSl: +p.jarakSl.toFixed(2), risikoUsc: +(p.risikoDolar * 100).toFixed(1),
    rrNyata: p.rrNyata, posisiTerbukaSaatBuka: p.posisiTerbukaSaatBuka,
    tutupWib: p.tutupAt ? wib(p.tutupAt) : null, sebabTutup: p.sebabTutup || null,
    hargaKeluar: p.hargaKeluar || null, gapDariLevel: p.gapDariLevel ?? null,
    pnlUsc: p.pnl != null ? +(p.pnl * 100).toFixed(1) : null, r: p.r ?? null,
    mfe: +(+p.mfeJarak).toFixed(2), mae: +(+p.maeJarak).toFixed(2),
    lamaMenit: p.tutupAt ? Math.round((p.tutupAt - p.bukaAt) / 60000) : null,
    candlePemicu: p.candlePemicu });
  return {
    nama, jalur, mulaiWib: wib(candleMulai.t), akhirWib: wib(akhir),
    candleM1SaatMulai: CANDLE.M1.filter((c) => !c.open && c.t + 60000 <= candleMulai.t).length,
    ekuitasAkhir: s.ekuitas, drawdownTerbesar: s.drawdownTerbesar,
    hari: s.hari, jedaSampai: s.jedaSampai ? wib(s.jedaSampai) : null, putaranSelesai: s.putaran.selesai,
    maksPosisiBersamaan: maksPosisi, maksRisikoTerbukaUsc: +(maksRisikoTerbuka * 100).toFixed(1),
    entryTotal: s.entryTotal, corong: s.corong,
    sinyalPerSebab: Object.fromEntries(Object.entries(sebab).sort((a, b) => b[1] - a[1])),
    tertutup: s.tertutup.map(ringkasPos), masihTerbuka: s.posisi.map(ringkasPos),
    rencanaBersenjataAkhir: s.rencana.map((r) => ({ tf: r.tf, sisi: r.sisi, jenis: r.jenisRencana, entry: r.entry, sl: r.sl, tp: r.tp, rr: r.rrRencana, dibuatWib: wib(r.dibuatAt), ditahanTerakhir: r.ditahanTerakhir ? { wib: wib(r.ditahanTerakhir.at), sebab: r.ditahanTerakhir.sebab } : null })),
    sinyalPenuh: s.sinyal.map((x) => ({ wib: wib(x.at), tf: x.tf, sisi: x.sisi, jenis: x.jenisRencana, hasil: x.hasil, sebab: x.sebab, entry: x.entry, sl: x.sl, tp: x.tp, rrRencana: x.rrRencana })),
    jejakMenit: jejak,
  };
}

(async () => {
  const skenario = [
    { nama: 'malam-H-dulu', mulaiIso: '2026-12-11T13:41:00Z', jalur: 'H-dulu' },   // 20.41 WIB
    { nama: 'malam-L-dulu', mulaiIso: '2026-12-11T13:41:00Z', jalur: 'L-dulu' },
    { nama: 'setia160-H-dulu', mulaiIso: '2026-12-11T15:21:00Z', jalur: 'H-dulu' }, // 22.21 WIB
    { nama: 'setia160-L-dulu', mulaiIso: '2026-12-11T15:21:00Z', jalur: 'L-dulu' },
  ];
  const hasil = [];
  for (const sk of skenario) {
    const h = await replay(sk); hasil.push(h);
    console.log('\n=== ' + h.nama + ' ' + h.mulaiWib + ' -> ' + h.akhirWib + ' | M1 saat mulai ' + h.candleM1SaatMulai);
    console.log('ekuitas $' + h.ekuitasAkhir + ' DD $' + h.drawdownTerbesar + ' maksPosisi ' + h.maksPosisiBersamaan +
      ' maksRisikoTerbuka ' + h.maksRisikoTerbukaUsc + ' USC entry', h.entryTotal, 'jeda', h.jedaSampai);
    for (const tf of ['M1', 'M5']) console.log(tf, JSON.stringify(h.corong[tf]));
    console.log('sebab:', JSON.stringify(h.sinyalPerSebab, null, 1));
    console.log('tertutup ' + h.tertutup.length + ':');
    h.tertutup.forEach((p) => console.log(' ', JSON.stringify(p)));
    console.log('masih terbuka:', JSON.stringify(h.masihTerbuka));
    console.log('rencana akhir:', JSON.stringify(h.rencanaBersenjataAkhir));
  }
  fs.writeFileSync(path.join(DIR, 'replay-bot-hasil.json'), JSON.stringify(hasil, null, 1));
  console.log('\nditulis replay-bot-hasil.json');
})().catch((e) => { console.error(e.stack); process.exit(1); });
