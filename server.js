'use strict';

const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');
const ioClient = require('socket.io-client');

const PORT = Number(process.env.PORT || 10000);
const METAAPI_TOKEN = process.env.METAAPI_TOKEN || '';
const METAAPI_ACCOUNT_ID = process.env.METAAPI_ACCOUNT_ID || '';
const METAAPI_HOST = process.env.METAAPI_HOST || 'https://mt-client-api-v1.london.agiliumtrade.ai';
const SYMBOL = process.env.SYMBOL || 'XAUUSD';
const TERMINAL_PASSWORD = process.env.TERMINAL_PASSWORD || '';
/* RAK 25: kata sandi tamu terpisah. Kosong = tamu mati total. Sama
   persis dengan kata sandi pemilik juga dianggap mati, supaya tidak
   ada jalan tamu yang diam-diam jadi pemilik. */
const GUEST_PASSWORD_RAW = process.env.GUEST_PASSWORD || '';
const GUEST_PASSWORD = (GUEST_PASSWORD_RAW && GUEST_PASSWORD_RAW !== TERMINAL_PASSWORD) ? GUEST_PASSWORD_RAW : '';

const configured = Boolean(METAAPI_TOKEN && METAAPI_ACCOUNT_ID);

const state = {
  configured,
  status: configured ? 'menyambung' : 'belum-ada-token',
  message: configured
    ? 'Menyambung…'
    : 'Menyiapkan data…',
  connectedAt: null,
  lastError: null,
  sdkError: null,
  diag: [],
  reconnectAttempt: 0,
  tick: null, // {symbol,bid,ask,spread,mid,brokerTime,receivedAt}
};

const sseClients = new Set();
let socket = null;
let reconnectTimer = null;
let connecting = false;
let serverListening = false;

/* RAK 03 — STREAMING XAU (state, tick, biquote, MetaApi cadangan) */
function pushDiag(msg) {
  state.diag.push(new Date().toISOString() + ' ' + msg);
  if (state.diag.length > 20) state.diag.splice(0, state.diag.length - 20);
}

/* Penjaga proses (11 Des 2026): uji berita membuktikan error handshake
   SignalR biquote yang tidak tertangkap bisa MENJATUHKAN SELURUH website —
   satu sumber harga tersendat tidak boleh membunuh login, halaman, dan
   semua API. Server ini tanpa keadaan berharga (cache tick + proxy), jadi
   sesudah mendengarkan, error liar cukup dicatat PENUH (stack ke log
   server + ringkasan ke diag, tidak disembunyikan) dan proses tetap hidup;
   harga yang berhenti tetap tampil BASI apa adanya, tidak dikarang segar.
   SEBELUM server berhasil mendengarkan, uncaughtException tetap fatal
   (exit 1) agar kegagalan naik sungguhan — port bentrok, berkas hilang —
   terlihat dan hosting mengulang, bukan jadi proses zombie tanpa server. */
function logProcessError(kind, err) {
  try {
    console.error('[penjaga] ' + kind + ':', (err && err.stack) || err);
    pushDiag(kind + ' tertangkap: ' + String(err && err.message || err).slice(0, 200));
  } catch (_) { /* penjaga tidak boleh ikut jatuh */ }
}
process.on('unhandledRejection', (reason) => logProcessError('unhandledRejection', reason));
process.on('uncaughtException', (err) => {
  logProcessError('uncaughtException', err);
  if (!serverListening) process.exit(1);
});

function snapshot() {
  const now = Date.now();
  const tick = state.tick;
  return {
    ok: Boolean(tick),
    configured: state.configured,
    status: state.status,
    message: state.message,
    source: tick && tick.source ? tick.source : 'MT5 PrimeXBT via MetaApi',
    symbol: SYMBOL,
    bid: tick ? tick.bid : null,
    ask: tick ? tick.ask : null,
    mid: tick ? tick.mid : null,
    spread: tick ? tick.spread : null,
    brokerTime: tick ? tick.brokerTime : null,
    receivedAt: tick ? tick.receivedAt : null,
    ageMs: tick ? now - Date.parse(tick.receivedAt) : null,
    stale: tick ? now - Date.parse(tick.receivedAt) > 5000 : true,
    connectedAt: state.connectedAt,
    reconnectAttempt: state.reconnectAttempt,
    lastError: state.lastError,
    sdkError: state.sdkError,
    /* RAK 29a: label kualitas tick + hitungan pagarnya, supaya tick
       panik tidak pernah terlihat seperti tick normal. */
    kualitasTick: tick ? (tick.kualitas || 'normal') : null,
    spreadLebar: tick ? !!tick.spreadLebar : false,
    catatanTick: tick ? (tick.catatanTick || null) : null,
    pagarTick: state.pagarTick || null,
    cadanganMetaApi: state.metaapi || 'siaga (biquote utama)',
    diag: state.diag,
    serverTime: new Date(now).toISOString(),
  };
}

function broadcast() {
  const payload = `data: ${JSON.stringify(snapshot())}\n\n`;
  for (const res of sseClients) {
    try { res.write(payload); } catch (_) { sseClients.delete(res); }
  }
}

function setStatus(status, message, lastError) {
  state.status = status;
  if (message) state.message = message;
  if (lastError !== undefined) state.lastError = lastError;
  broadcast();
}

/* RAK 29a — PAGAR TICK PANIK BERLABEL (12 Des 2026). Pagar lama
   membuang SEMUA tick spread >$10: persis saat volatilitas meledak,
   grafik + TP/SL bot jadi buta (tick terakhir yang "normal" membeku,
   SL yang sebenarnya kena tidak pernah terlihat). Pagar TIDAK dihapus,
   diganti penilaian berdasar bukti tick itu sendiri + tick terakhir
   yang diterima:
   (1) RUSAK MUTLAK tetap ditolak apa pun keadaannya: bukan simbol ini,
       bukan angka, harga nol/negatif, ask<bid, di luar rentang wajar
       XAUUSD 500–20.000, dan spread ABSURD > maks($25, 2% harga
       tengah) — spread 2% (±$74 di harga ±3.700) bukan lagi harga
       dua sisi, itu feed rusak; menerima bid-nya akan mengarang
       eksekusi SL yang tidak pernah ada.
   (2) LOMPATAN MUSTAHIL vs tick terakhir yang masih segar (≤120 dtk)
       ditolak: gerak harga tengah yang diizinkan = harga terakhir x
       min(5%, 0,8% + 0,05%/detik sejak tick terakhir). 0,8% seketika
       (±$30 di ±3.700) sudah jauh di atas lompatan tick berita emas
       yang wajar, dan jatahnya tumbuh ±$1,85/detik supaya feed yang
       sempat tersendat di tengah panik tidak ditolak karena harga
       memang sudah jalan. Spread lebar TIDAK menambah jatah lompatan:
       yang dinilai harga tengahnya, jadi tick panik spread $15 dengan
       tengah yang masuk akal MASUK berlabel, tick spread $15 yang
       tengahnya melompat $200 dalam sedetik DITOLAK.
   (3) KARANTINA TERKONFIRMASI, supaya lompatan NYATA yang lebih besar
       dari jatah (gap berita sungguhan) tidak membutakan selamanya:
       tick yang ditolak lompatan diingat sebagai kandidat; bila
       sumber yang sama mengulang tingkat yang sama (dalam 0,4%)
       minimal 3 tick membentang ≥1 detik, tingkat baru itu diterima
       berlabel "lompatan terkonfirmasi". Satu-dua tick nyasar tidak
       pernah cukup; feed yang bertahan di tingkat baru memang tidak
       bisa dibedakan dari harga yang benar-benar pindah, dan itu
       ditulis apa adanya. Tick yang kembali wajar menghapus kandidat.
   (4) Tick terakhir basi >120 detik (akhir pekan, deploy, feed mati):
       tidak ada pembanding jujur, jadi hanya pagar rusak-mutlak yang
       jalan dan tick-nya berlabel "tick pertama sesudah basi".
   Label ikut di tick (kualitas/spreadLebar/catatanTick), snapshot,
   diag (diredam maks 1 baris/30 dtk per sebab, hitungannya utuh di
   state.pagarTick), dan Ruang Pemilik. Jujur soal akibatnya: di MT5
   SL long memang kena di BID, jadi spread panik yang melebar BISA
   mengenai SL bot kertas walau harga tengah belum sampai — itu
   perilaku broker sungguhan, dicatat berlabel tick-nya, bukan
   disembunyikan. Entry baru justru ditahan mode volatilitas bot
   (RAK 29a bot-kertas.js), pagar ini hanya soal melihat harga. */
const TICK_SPREAD_PANIK = 10;            /* $ pagar lama; kini ambang LABEL panik, bukan tolak */
const TICK_SPREAD_ABSURD_MIN = 25;       /* $ lantai ambang absurd */
const TICK_SPREAD_ABSURD_PERSEN = 0.02;  /* 2% harga tengah */
const TICK_LOMPAT_DASAR_PERSEN = 0.008;  /* 0,8% seketika vs tick terakhir segar */
const TICK_LOMPAT_PER_DETIK = 0.0005;    /* +0,05% tiap detik tick terakhir menua */
const TICK_LOMPAT_MAKS_PERSEN = 0.05;    /* jatah lompatan berhenti di 5% */
const TICK_ACUAN_SEGAR_MS = 120000;      /* lebih tua = tidak ada pembanding jujur */
const TICK_KONFIRMASI_MIN = 3;           /* tick sumber sama di tingkat sama */
const TICK_KONFIRMASI_BENTANG_MS = 1000; /* ...membentang minimal 1 detik */
const TICK_KONFIRMASI_TOLERANSI = 0.004; /* tingkat sama = dalam 0,4% */
state.pagarTick = { ditolak: {}, panikDiterima: 0, lompatanTerkonfirmasi: 0,
  sesudahBasi: 0, terakhirDitolak: null, kandidat: null };
let tickKandidatLompat = null;
const tickDiagTerakhir = {};
function catatPagarTick(kunci, pesan, now) {
  if (now - (tickDiagTerakhir[kunci] || 0) < 30000) return; /* diag tidak dibanjiri tick yang sama */
  tickDiagTerakhir[kunci] = now;
  pushDiag(pesan);
}
function tolakTick(sebab, rincian, now) {
  state.pagarTick.ditolak[sebab] = (state.pagarTick.ditolak[sebab] || 0) + 1;
  state.pagarTick.terakhirDitolak = { sebab, rincian, at: new Date(now).toISOString() };
  catatPagarTick('tolak-' + sebab, 'pagar tick menolak (' + sebab + '): ' + rincian, now);
  return { ok: false, sebab, rincian };
}
function validTick(price) {
  if (!price || price.symbol !== SYMBOL) return false;
  const bid = Number(price.bid);
  const ask = Number(price.ask);
  if (!Number.isFinite(bid) || !Number.isFinite(ask)) return false;
  if (bid <= 0 || ask <= 0 || ask < bid) return false;
  // Rentang wajar XAUUSD; buang nilai sampah seperti bid=1.
  if (bid < 500 || bid > 20000) return false;
  if (ask - bid > Math.max(TICK_SPREAD_ABSURD_MIN, TICK_SPREAD_ABSURD_PERSEN * (bid + ask) / 2)) return false;
  return true;
}
/* Vonis satu tick: {ok, kualitas, spreadLebar, catatan} atau
   {ok:false, sebab, rincian}. Murni terhadap state.tick + kandidat
   karantina; jam bisa disuntik uji, produksi selalu jam server. */
function nilaiTick(price, now) {
  now = Number.isFinite(now) ? now : Date.now();
  const bid = Number(price && price.bid), ask = Number(price && price.ask);
  const sumber = (price && price.source) || 'MT5 PrimeXBT via MetaApi';
  if (!price || price.symbol !== SYMBOL) return tolakTick('bukan simbol ini', String(price && price.symbol), now);
  if (!Number.isFinite(bid) || !Number.isFinite(ask)) return tolakTick('bukan angka', 'bid ' + price.bid + ' ask ' + price.ask, now);
  if (bid <= 0 || ask <= 0) return tolakTick('harga nol/negatif', 'bid ' + bid + ' ask ' + ask, now);
  if (ask < bid) return tolakTick('ask di bawah bid', 'bid ' + bid + ' ask ' + ask, now);
  if (bid < 500 || bid > 20000) return tolakTick('di luar rentang wajar XAUUSD', 'bid ' + bid, now);
  const mid = (bid + ask) / 2, spread = ask - bid;
  const absurd = Math.max(TICK_SPREAD_ABSURD_MIN, TICK_SPREAD_ABSURD_PERSEN * mid);
  if (spread > absurd)
    return tolakTick('spread absurd', 'spread $' + spread.toFixed(2) + ' > maks($25, 2% tengah ' + mid.toFixed(2) + ' = $' + absurd.toFixed(2) + '); bukan harga dua sisi lagi', now);
  const spreadLebar = spread > TICK_SPREAD_PANIK;
  const lama = state.tick;
  const umur = lama ? now - Date.parse(lama.receivedAt) : Infinity;
  if (!lama || !(umur <= TICK_ACUAN_SEGAR_MS)) {
    tickKandidatLompat = null; state.pagarTick.kandidat = null;
    state.pagarTick.sesudahBasi++;
    return { ok: true, spreadLebar,
      kualitas: spreadLebar ? 'spread lebar/panik' : 'tick pertama sesudah basi',
      catatan: (lama ? 'tick terakhir basi ' + Math.round(umur / 1000) + ' dtk, tidak ada pembanding lompatan yang jujur; hanya pagar rusak-mutlak yang jalan'
        : 'tick pertama sejak server jalan; hanya pagar rusak-mutlak yang jalan')
        + (spreadLebar ? '; spread $' + spread.toFixed(2) + ' di atas ambang panik $10, diterima berlabel' : '') };
  }
  const jatah = lama.mid * Math.min(TICK_LOMPAT_MAKS_PERSEN,
    TICK_LOMPAT_DASAR_PERSEN + TICK_LOMPAT_PER_DETIK * Math.max(0, umur) / 1000);
  const lompat = Math.abs(mid - lama.mid);
  if (lompat <= jatah) {
    tickKandidatLompat = null; state.pagarTick.kandidat = null; /* harga kembali wajar: kandidat nyasar gugur */
    if (spreadLebar) {
      state.pagarTick.panikDiterima++;
      catatPagarTick('panik', 'tick spread panik diterima berlabel: spread $' + spread.toFixed(2)
        + ', tengah ' + mid.toFixed(2) + ' bergerak $' + lompat.toFixed(2) + ' dari tick terakhir (jatah $' + jatah.toFixed(2) + ')', now);
    }
    return { ok: true, spreadLebar,
      kualitas: spreadLebar ? 'spread lebar/panik' : 'normal',
      catatan: spreadLebar ? 'spread $' + spread.toFixed(2) + ' > ambang panik $10, tapi harga tengah ' + mid.toFixed(2)
        + ' hanya bergerak $' + lompat.toFixed(2) + ' dari tick terakhir ' + lama.mid.toFixed(2)
        + ' (jatah $' + jatah.toFixed(2) + ') — tick panik yang wajar, diterima supaya grafik dan TP/SL tidak buta' : null };
  }
  /* Lompatan kelewat jatah: karantina. Tingkat yang sama dari sumber
     yang sama, berulang + membentang, baru dipercaya. */
  const k = tickKandidatLompat;
  if (k && k.sumber === sumber && now - k.pertamaAt <= 60000
      && Math.abs(mid - k.mid) <= TICK_KONFIRMASI_TOLERANSI * k.mid) {
    k.jumlah++; k.terakhirAt = now;
  } else {
    tickKandidatLompat = { mid, sumber, jumlah: 1, pertamaAt: now, terakhirAt: now };
  }
  const kk = tickKandidatLompat;
  state.pagarTick.kandidat = { mid: Number(kk.mid.toFixed(2)), sumber: kk.sumber, jumlah: kk.jumlah,
    bentangMs: kk.terakhirAt - kk.pertamaAt };
  if (kk.jumlah >= TICK_KONFIRMASI_MIN && kk.terakhirAt - kk.pertamaAt >= TICK_KONFIRMASI_BENTANG_MS) {
    tickKandidatLompat = null; state.pagarTick.kandidat = null;
    state.pagarTick.lompatanTerkonfirmasi++;
    if (spreadLebar) state.pagarTick.panikDiterima++;
    catatPagarTick('terkonfirmasi', 'lompatan harga terkonfirmasi ' + kk.jumlah + ' tick ' + sumber
      + ' di ±' + kk.mid.toFixed(2) + ' (dari ' + lama.mid.toFixed(2) + '), diterima berlabel', now);
    return { ok: true, spreadLebar,
      kualitas: spreadLebar ? 'spread lebar/panik + lompatan terkonfirmasi' : 'lompatan terkonfirmasi',
      catatan: 'harga tengah melompat $' + lompat.toFixed(2) + ' dari tick terakhir ' + lama.mid.toFixed(2)
        + ' (jatah $' + jatah.toFixed(2) + '), tapi ' + kk.jumlah + ' tick ' + sumber + ' mengulang tingkat ±'
        + kk.mid.toFixed(2) + ' membentang ' + (kk.terakhirAt - kk.pertamaAt) + ' ms — gap nyata atau feed yang bertahan salah, dua-duanya tidak bisa dibedakan dari sini; diterima berlabel supaya tidak buta selamanya' };
  }
  return tolakTick('lompatan mustahil', 'tengah ' + mid.toFixed(2) + ' melompat $' + lompat.toFixed(2)
    + ' dari tick terakhir ' + lama.mid.toFixed(2) + ' dalam ' + Math.round(umur / 100) / 10
    + ' dtk (jatah $' + jatah.toFixed(2) + '); dikarantina ' + kk.jumlah + '/' + TICK_KONFIRMASI_MIN + ' tick konfirmasi', now);
}

/* RAK 29c — TIAP TICK DITERIMA SAMPAI KE BOT (12 Des 2026, PAKET 3).
   Uji beban membuktikan poll pantauTick 250 ms buta terhadap spike
   yang kena TP/SL lalu kembali di antaranya (tick yang dibaca hanya
   yang TERAKHIR). Pendengar ini dipasang sesudah bot kertas dibuat
   (hanya bila bot otomatis hidup) dan dipanggil pada tiap tick yang
   lolos pagar 29a di atas — tick ditolak/karantina TIDAK pernah
   sampai ke bot. Galat pendengar ditangkap + diag teredam: bot yang
   galat tidak boleh menjatuhkan jalur tick/grafik (aturan tetap
   28e). Interval 250 ms bot tetap jalan sebagai jaring batas
   waktu/restart. Terukur uji-beban-29c: 60.000 tick jauh di bawah
   1 ms/tick walau 6 posisi + 1.000 tertutup. */
let pendengarTickDiterima = null;
function acceptPrice(price, nowMs) {
  const now = Number.isFinite(nowMs) ? nowMs : Date.now();
  const vonis = nilaiTick(price, now);
  if (!vonis.ok) return vonis;
  const bid = Number(price.bid);
  const ask = Number(price.ask);
  state.tick = {
    symbol: SYMBOL,
    bid,
    ask,
    spread: Number((ask - bid).toFixed(5)),
    mid: Number(((bid + ask) / 2).toFixed(5)),
    brokerTime: price.brokerTime || price.time || price.timestamp || null,
    source: price.source || 'MT5 PrimeXBT via MetaApi',
    receivedAt: new Date(now).toISOString(),
    kualitas: vonis.kualitas,          /* RAK 29a: normal / spread lebar/panik / ... */
    spreadLebar: !!vonis.spreadLebar,
    catatanTick: vonis.catatan || null,
  };
  state.status = 'hidup';
  state.message = 'Tick diterima dari ' + state.tick.source
    + (vonis.kualitas !== 'normal' ? ' (' + vonis.kualitas + ')' : '') + '.';
  state.lastError = null;
  broadcast();
  /* RAK 29c: sesudah grafik, bot melihat tick yang SAMA ini juga */
  if (pendengarTickDiterima) {
    try { pendengarTickDiterima(now); }
    catch (e) { catatPagarTick('bot-tick', 'bot kertas galat di tick diterima (jalur tick tetap jalan): ' + String(e && e.message || e).slice(0, 160), now); }
  }
  return vonis;
}
/* AKHIR RAK 29a pagar tick */

function scheduleReconnect(reason) {
  if (!configured || reconnectTimer) return; // single-flight
  state.reconnectAttempt += 1;
  /* Backoff + jitter 0-1 dtk, sama pola scheduleBiquote (AWS:
     backoff tanpa jitter menyerentakkan percobaan ulang). */
  const delay = Math.min(30000, 1000 * 2 ** Math.min(state.reconnectAttempt - 1, 5))
    + Math.floor(Math.random() * 1000);
  setStatus('menyambung-ulang',
    `Sambungan MetaApi terputus (${reason}). Mencoba lagi dalam ${Math.round(delay / 1000)} detik…`,
    reason);
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    connectMetaApiSocket();
  }, delay);
  if (reconnectTimer.unref) reconnectTimer.unref();
}

/* RAK 28i — METAAPI CADANGAN MURNI, DIREDAM (11 Des 2026 23.51 WIB).
   Log Railway yang dibaca Restu membuktikan TIDAK ada deployment
   CRASHED malam ini: dua email "crashed" 23.04 (1ce713c) dan 23.44
   (d70ac90) adalah SIGTERM deploy lama saat deploy berikutnya
   menggantikannya, lalu npm menulis "npm error signal SIGTERM"
   karena start lewat pembungkus npm (diperbaiki railway.json:
   node server.js langsung, handler SIGTERM RAK 24 keluar 0).
   Galat NYATA di log hanya MetaApi: lost connection/transport close,
   resynchronized did not finish, Failed to subscribe TimeoutError
   berulang — bukan process exit, tetapi spam karena SDK dinyalakan
   sejak boot walau biquote sehat, dan kegagalannya jatuh ke socket
   mentah yang menyambung ulang tiap <=30 detik selamanya.
   Sekarang: biquote UTAMA. MetaApi hanya dinyalakan bila tick utama
   tidak ada/basi >30 detik, satu percobaan sekali jalan, gagal =
   sambungan ditutup (retry dalam SDK ikut berhenti) + jeda mundur
   1/2/5/10/15 menit + SATU baris log berlabel per percobaan, tanpa
   stack berulang. Harga MetaApi tidak pernah menimpa tick biquote
   yang segar. Biquote segar lagi 5 menit = cadangan dimatikan
   berlabel. Akhir pekan pasar tutup: percobaan paling sering tiap
   15 menit, bukan spam. Jalur socket mentah di bawah TIDAK lagi
   dipanggil otomatis (sumber loop 30 detik); dibiarkan sebagai
   catatan, jangan hidupkan tanpa alasan baru. */
let metaapiApi = null;
let metaapiPoll = null;
let metaapiSibuk = false;      // sedang menyambung
let metaapiPercobaan = 0;
let metaapiBolehLagi = 0;      // epoch ms, pagar jeda mundur
let metaapiBiquoteSegarSejak = 0;
state.metaapi = configured ? 'siaga (biquote utama)' : 'tidak dikonfigurasi';

function umurTickMs() {
  return state.tick ? Date.now() - Date.parse(state.tick.receivedAt) : Infinity;
}
function tutupMetaApi(sebab) {
  if (metaapiPoll) { clearInterval(metaapiPoll); metaapiPoll = null; }
  if (metaapiApi) { try { metaapiApi.close(); } catch (_) {} metaapiApi = null; }
  if (sebab) {
    state.metaapi = 'siaga (biquote utama)';
    console.log('[metaapi] cadangan dimatikan: ' + sebab);
    pushDiag('metaapi cadangan dimatikan: ' + sebab);
  }
}
async function nyalakanMetaApi() {
  if (!configured || metaapiSibuk || metaapiApi) return;
  metaapiSibuk = true;
  metaapiPercobaan += 1;
  const basi = umurTickMs();
  state.metaapi = 'menyambung (cadangan, percobaan ke-' + metaapiPercobaan + ')';
  console.log('[metaapi] cadangan dinyalakan: tick utama '
    + (basi === Infinity ? 'belum ada' : 'basi ' + Math.round(basi / 1000) + ' dtk')
    + ', percobaan ke-' + metaapiPercobaan);
  pushDiag('metaapi cadangan dinyalakan ke-' + metaapiPercobaan);
  let api = null;
  try {
    const MetaApi = require('metaapi.cloud-sdk').default;
    api = new MetaApi(METAAPI_TOKEN);
    const account = await api.metatraderAccountApi.getAccount(METAAPI_ACCOUNT_ID);
    const connection = account.getStreamingConnection();
    await connection.connect();
    await Promise.race([connection.waitSynchronized(),
      new Promise((_, rej) => setTimeout(() => rej(new Error('waitSynchronized timeout 45 dtk')), 45000))]);
    await connection.subscribeToMarketData(SYMBOL);
    metaapiApi = api;
    metaapiPercobaan = 0;
    metaapiBiquoteSegarSejak = 0;
    state.connectedAt = new Date().toISOString();
    state.metaapi = 'hidup (cadangan MT5 PrimeXBT via MetaApi)';
    state.sdkError = null;
    console.log('[metaapi] cadangan tersambung + berlangganan ' + SYMBOL);
    pushDiag('metaapi cadangan tersambung');
    metaapiPoll = setInterval(() => {
      try {
        /* Biquote utama: harga cadangan hanya masuk bila tick
           sekarang basi >10 dtk atau memang dari MetaApi sendiri. */
        if (state.tick && state.tick.source === 'biquote MT5' && umurTickMs() <= 10000) return;
        const price = connection.terminalState.price(SYMBOL);
        if (price) acceptPrice({ symbol: SYMBOL, bid: price.bid, ask: price.ask, brokerTime: price.brokerTime, time: price.time });
      } catch (_) {}
    }, 250);
    if (metaapiPoll.unref) metaapiPoll.unref();
  } catch (err) {
    if (api) { try { api.close(); } catch (_) {} }
    const jedaMenit = [1, 2, 5, 10, 15][Math.min(metaapiPercobaan - 1, 4)];
    metaapiBolehLagi = Date.now() + jedaMenit * 60000;
    const pesan = String(err && err.message || err).slice(0, 200);
    state.sdkError = 'metaapi cadangan gagal: ' + pesan;
    state.metaapi = 'gagal, coba lagi paling cepat ' + jedaMenit + ' menit (biquote utama)';
    /* Satu baris saja, tanpa stack: galat cadangan bukan galat website. */
    console.error('[metaapi] cadangan gagal (' + pesan + '), jeda mundur ' + jedaMenit + ' menit');
    pushDiag('metaapi cadangan gagal, jeda ' + jedaMenit + ' mnt: ' + pesan);
  } finally {
    metaapiSibuk = false;
  }
}
function jagaMetaApiCadangan() {
  if (!configured) return;
  const segarBiquote = state.tick && state.tick.source === 'biquote MT5' && umurTickMs() <= 10000;
  if (metaapiApi && segarBiquote) {
    if (!metaapiBiquoteSegarSejak) metaapiBiquoteSegarSejak = Date.now();
    else if (Date.now() - metaapiBiquoteSegarSejak >= 5 * 60000) {
      tutupMetaApi('biquote segar lagi 5 menit');
      metaapiBiquoteSegarSejak = 0;
    }
    return;
  }
  metaapiBiquoteSegarSejak = 0;
  if (!metaapiApi && !metaapiSibuk && umurTickMs() > 30000 && Date.now() >= metaapiBolehLagi) {
    nyalakanMetaApi().catch(() => {}); // galat sudah dicatat di dalam
  }
}


/* RAK 31e — PANEL AKUN MT5 PEMILIK via REST hemat (12 Des 2026).
   Bukti Bagian 24 perpustakaan kalibrasi: daftar posisi REST/RPC
   kosong dan streaming tidak mulai sinkronisasi (terminal sedang
   mengunduh riwayat, REST terminal-state 400), TETAPI history-deals
   menjawab 200 dan memuat deal BUY BTCUSDT 0,01 @47582,5
   positionId 85394281 tanpa OUT. Posisi terbuka direkonstruksi
   lokal IN-OUT per positionId dari riwayat deal broker — label
   jujur di panel, bukan daftar posisi broker langsung.
   Poll RPC 3 detik lama = ±120.000 kredit/jam (6,7x kuota
   18.000/jam) DIHENTIKAN. Kini REST saja, tanpa instance SDK
   kedua yang berebut sesi dengan cadangan harga: history-deals
   45 detik, account-information 60 detik, tick simbol terbuka
   45 detik untuk PnL jalan, spesifikasi kontrak di-cache.
   Poll hanya jalan bila panel dilihat <10 menit terakhir.
   400 unduh riwayat / 429 = jeda mundur berlabel, bukan spam
   sambung ulang. TIDAK menyentuh bot kertas/tick/candle/cache/
   jam pasar, TIDAK trading (kata sandi investor). Data hanya
   keluar lewat /api/pemilik/akun-mt5 + panel /pemilik. */
const akunMt5 = { status: configured ? 'tidur' : 'tidak dikonfigurasi',
  pesan: 'Membaca akun…',
  diperbaruiPada: null, akun: null, posisi: [], galatTerakhir: null,
  jalur: 'riwayat broker', modeSinkron: null, pollKe: 0,
  posisiMentah: null, orderMentah: null, ekuitasBerubahPada: null,
  infoPada: null, infoBenih: false, tickPada: null, tickGalat: null,
  ekuitasLokal: null, pnlJalan: null, infoTertahan: false,
  rekonsiliasi: null, posisiHantu: 0,
  sumberPosisi: 'hitungan lokal dari riwayat deal broker (IN-OUT per positionId)' };
let akunTimer = null, akunTutup = false, akunSibuk = false, akunTickSibuk = false;
let akunDilihatPada = 0, akunDealsBolehLagi = 0, akunInfoBolehLagi = 0, akunTickBolehLagi = 0;
let akunGagalBeruntun = 0, akunPindaiPenuhPada = 0, akunPindaiDalamPada = 0;
let akunRiwayatLengkap = false; /* pindai penuh terakhir tanpa irisan gagal */
const akunSpecCache = {};
const akunDealsCache = new Map(); /* id deal -> deal, digabung antar irisan */
/* Bacaan terakhir disimpan awet di folder data (volume Railway)
   supaya panel tidak kosong sesudah deploy/restart selagi
   terminal MetaApi mengunduh riwayat (HTTP 400). */
const AKUN_MT5_DIR = process.env.TERMINAL_DATA_DIR
  || process.env.RAILWAY_VOLUME_MOUNT_PATH || path.join(__dirname, 'data-lokal');
const AKUN_MT5_BERKAS = path.join(AKUN_MT5_DIR, 'akun-mt5-terakhir.json');
let akunSimpanTerakhir = 0;
let akunGrafikCache = null; /* grafik posisi ikut awet: restart
   deploy saat penyedia data tumbang tidak menghapus grafik
   (bug 13 Des 02.10: DATA BASI + grafik hilang total) */
function simpanAkunMt5(paksa) {
  const kini = Date.now();
  if (!paksa && kini - akunSimpanTerakhir < 30000) return;
  akunSimpanTerakhir = kini;
  try {
    fs.mkdirSync(AKUN_MT5_DIR, { recursive: true });
    const tmp = AKUN_MT5_BERKAS + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify({ akun: akunMt5.akun,
      infoPada: akunMt5.infoPada, infoBenih: akunMt5.infoBenih,
      posisi: akunMt5.posisi, diperbaruiPada: akunMt5.diperbaruiPada,
      grafik: akunMt5.grafik || akunGrafikCache,
      rekonsiliasi: akunMt5.rekonsiliasi, posisiHantu: akunMt5.posisiHantu,
      deals: [...akunDealsCache.values()] }), { mode: 0o600 });
    fs.renameSync(tmp, AKUN_MT5_BERKAS);
  } catch (_) { /* cache gagal simpan bukan alasan panel mati */ }
}
try {
  const j = JSON.parse(fs.readFileSync(AKUN_MT5_BERKAS, 'utf8'));
  if (j && j.akun) {
    akunMt5.akun = j.akun; akunMt5.infoPada = j.infoPada || null;
    akunMt5.infoBenih = Boolean(j.infoBenih);
    akunMt5.posisi = Array.isArray(j.posisi) ? j.posisi : [];
    akunMt5.diperbaruiPada = j.diperbaruiPada || null;
    if (j.grafik && Array.isArray(j.grafik.candle) && j.grafik.candle.length) {
      akunGrafikCache = j.grafik;
    }
    for (const d of j.deals || []) if (d && d.id) akunDealsCache.set(String(d.id), d);
    if (akunDealsCache.size) akunPindaiPenuhPada = Date.now();
    /* Cache deals awet adalah sumber posisi saat poll gagal:
       hitung ulang dari deals tersimpan, jangan tampil 0. */
    if (!akunMt5.posisi.length && akunDealsCache.size) {
      akunMt5.posisi = posisiDariDeals([...akunDealsCache.values()]);
    }
  }
} catch (_) {}
if (!akunMt5.akun) {
  /* Benih bacaan nyata terakhir sebelum panel ini ada: tangkapan
     layar Restu 12 Des 2026 15.49 WIB (saldo 50, kredit 50,
     ekuitas 99,51, margin 0,95, bebas 98,56 UTC). Berlabel umur
     di panel dan langsung diganti bacaan segar pertama. */
  akunMt5.akun = { mataUang: 'UTC', saldo: 50, kredit: 50, ekuitas: 99.51,
    margin: 0.95, marginBebas: 98.56, levelMargin: null, leverage: 100,
    mode: 'ACCOUNT_MARGIN_MODE_RETAIL_HEDGING', bolehTrading: false };
  akunMt5.infoPada = '2026-12-12T08:49:00.000Z';
  akunMt5.infoBenih = true;
}
if (configured && (akunMt5.akun || akunMt5.posisi.length)) {
  akunMt5.status = 'jeda unduh riwayat';
  akunMt5.pesan = 'Bacaan terakhir tampil berlabel umur; posisi, PnL, dan info akun diperbarui sendiri.';
}
function restMetaApi(pathRest) {
  return new Promise((resolve, reject) => {
    const url = new URL(METAAPI_HOST + '/users/current/accounts/'
      + encodeURIComponent(METAAPI_ACCOUNT_ID) + pathRest);
    const req = https.request(url, { method: 'GET', timeout: 20000,
      headers: { 'auth-token': METAAPI_TOKEN, accept: 'application/json' } }, (res) => {
      let badan = '';
      res.on('data', (c) => { badan += c; if (badan.length > 5e6) req.destroy(new Error('respons terlalu besar')); });
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(badan); } catch (_) {}
        if (res.statusCode >= 200 && res.statusCode < 300) return resolve(json);
        const pesan = (json && (json.message || json.error)) || badan.slice(0, 160) || 'tanpa pesan';
        const err = new Error('HTTP ' + res.statusCode + ' ' + pesan);
        err.status = res.statusCode;
        reject(err);
      });
    });
    req.on('timeout', () => req.destroy(new Error('timeout 20 dtk')));
    req.on('error', reject);
    req.end();
  });
}
/* RAK 32 — TICKWIRE SUMBER UTAMA + GRAFIK POSISI (12 Des 2026
   17.52 WIB, perintah Restu: grafik posisi, gerakan cepat,
   saldo/ekuitas ikut bergerak). Tickwire terbukti 17.50:
   positions bersih 1 BTCUSDT, info cocok. REST resmi:
   /users/current/accounts/{id}/positions, account-information,
   historical-market-data/symbols/{s}/timeframes/1m/candles.
   Dorong resmi (docs/streaming): wss .../mt5/{id}/ws header
   X-API-Key, subscribe sync+marketData quotes/candles; frame
   accountInformation/positions/positionUpdated/prices (memuat
   equity/margin/freeMargin)/candles. Kunci dari env Railway
   TICKWIRE_API_KEY (read-only) + TICKWIRE_ACCOUNT_ID; belum
   terpasang = MetaApi cadangan berlabel jalan seperti semula.
   Ekuitas/margin bebas/profit diperbarui tiap tick dorong;
   saldo apa adanya dari broker, berubah bila broker berubah.
   Hanya-baca, bot tidak disentuh. */
const TICKWIRE_API_KEY = process.env.TICKWIRE_API_KEY || '';
let TICKWIRE_ACCOUNT_ID = process.env.TICKWIRE_ACCOUNT_ID
  || '35743bda7ba84c6d3833f7568a27b11d';
let twAkunDicekPada = 0;
const tickwireConfigured = Boolean(TICKWIRE_API_KEY);
akunMt5.sumber = tickwireConfigured ? 'Tickwire' : 'MetaApi cadangan';
akunMt5.grafik = akunGrafikCache; akunMt5.tickwirePada = null;
akunMt5.tickwireGalat = tickwireConfigured ? null
  : 'kunci Tickwire belum terpasang di server (TICKWIRE_API_KEY)';
akunMt5.jalurDorong = 'poll';
let twPollBolehLagi = 0, twCandlePada = 0, twCandleSimbol = '';
const twSseClients = new Set();
function muatanAkunMt5() {
  return { ok: true, status: akunMt5.status, pesan: akunMt5.pesan,
    diperbaruiPada: akunMt5.diperbaruiPada,
    umurDetik: akunMt5.diperbaruiPada ? Math.max(0, Math.round((Date.now() - Date.parse(akunMt5.diperbaruiPada)) / 1000)) : null,
    akun: akunMt5.akun, posisi: akunMt5.posisi, galatTerakhir: akunMt5.galatTerakhir,
    jalur: akunMt5.jalur, modeSinkron: akunMt5.modeSinkron, pollKe: akunMt5.pollKe,
    posisiMentah: akunMt5.posisiMentah, orderMentah: akunMt5.orderMentah,
    ekuitasBerubahPada: akunMt5.ekuitasBerubahPada,
    infoPada: akunMt5.infoPada, infoBenih: akunMt5.infoBenih,
    infoUmurDetik: akunMt5.infoPada ? Math.max(0, Math.round((Date.now() - Date.parse(akunMt5.infoPada)) / 1000)) : null,
    tickPada: akunMt5.tickPada, tickGalat: akunMt5.tickGalat,
    tickUmurDetik: akunMt5.tickPada ? Math.max(0, Math.round((Date.now() - Date.parse(akunMt5.tickPada)) / 1000)) : null,
    ekuitasLokal: akunMt5.ekuitasLokal, pnlJalan: akunMt5.pnlJalan,
    rekonsiliasi: akunMt5.rekonsiliasi, posisiHantu: akunMt5.posisiHantu,
    infoTertahan: akunMt5.infoTertahan, sumberPosisi: akunMt5.sumberPosisi,
    sumber: akunMt5.sumber, grafik: akunMt5.grafik,
    tickwirePada: akunMt5.tickwirePada, tickwireGalat: akunMt5.tickwireGalat,
    jalurDorong: akunMt5.jalurDorong };
}
let twDorongTerakhir = 0, twDorongTimer = null;
function dorongPanelAkun() {
  /* Maks 5x/detik ke HP, tetapi frame TERAKHIR satu ledakan
     tidak boleh hilang: yang tertahan dijadwalkan trailing
     (Restu 12 Des 22.52, gerak panel mati/PnL lambat). */
  const kini = Date.now();
  const sisa = 200 - (kini - twDorongTerakhir);
  if (sisa > 0) {
    if (!twDorongTimer) {
      twDorongTimer = setTimeout(() => { twDorongTimer = null; dorongPanelAkun(); }, sisa);
      if (twDorongTimer.unref) twDorongTimer.unref();
    }
    return;
  }
  twDorongTerakhir = kini;
  if (!twSseClients.size) return;
  const baris = 'data: ' + JSON.stringify(muatanAkunMt5()) + '\n\n';
  for (const res of twSseClients) { try { res.write(baris); } catch (_) {} }
}
async function temukanAkunTw() {
  if (Date.now() - twAkunDicekPada < 60000) return TICKWIRE_ACCOUNT_ID;
  const daftar = await new Promise((resolve, reject) => {
    const req = https.request('https://api.tickwire.io/v1/accounts',
      { method: 'GET', timeout: 15000,
        headers: { 'X-API-Key': TICKWIRE_API_KEY, accept: 'application/json' } }, (res) => {
        let badan = '';
        res.on('data', (c) => { badan += c; });
        res.on('end', () => {
          let json = null;
          try { json = JSON.parse(badan); } catch (_) {}
          if (res.statusCode >= 200 && res.statusCode < 300) return resolve(json);
          const err = new Error('HTTP ' + res.statusCode + ' daftar akun Tickwire');
          err.status = res.statusCode; reject(err);
        });
      });
    req.on('timeout', () => req.destroy(new Error('timeout daftar akun Tickwire')));
    req.on('error', reject); req.end();
  });
  const akun = (Array.isArray(daftar) ? daftar : [])
    .find((a) => String(a.login) === '1404485' && a.server === 'PXBTTrading-1')
    || (Array.isArray(daftar) ? daftar[0] : null);
  if (akun && akun.id) TICKWIRE_ACCOUNT_ID = String(akun.id);
  twAkunDicekPada = Date.now();
  return TICKWIRE_ACCOUNT_ID;
}
function restTickwire(pathRest) {
  return new Promise((resolve, reject) => {
    const url = new URL('https://api.tickwire.io/users/current/accounts/'
      + encodeURIComponent(TICKWIRE_ACCOUNT_ID) + pathRest);
    const req = https.request(url, { method: 'GET', timeout: 15000,
      headers: { 'X-API-Key': TICKWIRE_API_KEY, accept: 'application/json' } }, (res) => {
      let badan = '';
      res.on('data', (c) => { badan += c; if (badan.length > 5e6) req.destroy(new Error('respons terlalu besar')); });
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(badan); } catch (_) {}
        if (res.statusCode >= 200 && res.statusCode < 300) return resolve(json);
        const err = new Error('HTTP ' + res.statusCode + ' '
          + ((json && (json.message || json.error)) || badan.slice(0, 160)));
        err.status = res.statusCode; reject(err);
      });
    });
    req.on('timeout', () => req.destroy(new Error('timeout 15 dtk')));
    req.on('error', reject); req.end();
  });
}
function petaPosisiTw(x) {
  return { id: String(x.id), simbol: x.symbol || '',
    arah: String(x.type || '').includes('SELL') ? 'SELL' : 'BUY',
    lot: Number(x.volume) || 0, hargaBuka: Number(x.openPrice) || null,
    hargaKini: Number(x.currentPrice) || null,
    profit: x.profit != null ? Number(x.profit) : null,
    swap: x.swap != null ? Number(x.swap) : null,
    tp: Number(x.takeProfit) || 0, sl: Number(x.stopLoss) || 0,
    /* Frame WS: time null, brokerTime terisi (terbukti probe
       12 Des 22.53) — umur posisi jangan hilang sesudah WS. */
    waktu: x.time || (x.brokerTime ? String(x.brokerTime).replace(' ', 'T') + 'Z' : null),
    tickPada: new Date().toISOString(), tickUmurDetik: 0 };
}
function terapkanInfoTw(info) {
  if (!info) return;
  const lama = akunMt5.akun || {};
  akunMt5.akun = { mataUang: info.currency || lama.mataUang || 'UTC',
    saldo: info.balance != null ? Number(info.balance) : lama.saldo,
    kredit: info.credit != null ? Number(info.credit) : (lama.kredit || 0),
    ekuitas: info.equity != null ? Number(info.equity) : lama.ekuitas,
    margin: info.margin != null ? Number(info.margin) : lama.margin,
    marginBebas: info.freeMargin != null ? Number(info.freeMargin) : lama.marginBebas,
    levelMargin: info.marginLevel != null ? Number(info.marginLevel) : lama.levelMargin,
    leverage: info.leverage || lama.leverage, mode: info.marginMode || lama.mode,
    bolehTrading: info.tradeAllowed };
  akunMt5.infoPada = new Date().toISOString(); akunMt5.infoBenih = false;
  akunMt5.infoTertahan = false;
  if (akunMt5._ekuitasTerakhir !== akunMt5.akun.ekuitas) {
    akunMt5._ekuitasTerakhir = akunMt5.akun.ekuitas;
    akunMt5.ekuitasBerubahPada = akunMt5.infoPada;
  }
}
function terapkanPosisiTw(daftar) {
  akunMt5.posisi = (Array.isArray(daftar) ? daftar : []).map(petaPosisiTw);
  akunMt5.posisiMentah = akunMt5.posisi.length;
  akunMt5.posisiHantu = 0;
  akunMt5.rekonsiliasi = { terekonsiliasi: true, hantuDisembunyikan: 0,
    catatan: null, marginAkun: akunMt5.akun ? akunMt5.akun.margin : null };
  akunMt5.pnlJalan = akunMt5.posisi.reduce((s, p) => s + (p.profit || 0), 0);
  akunMt5.ekuitasLokal = null; /* ekuitas broker langsung, bukan hitungan */
  akunMt5.tickPada = new Date().toISOString(); akunMt5.tickGalat = null;
}
async function segarkanCandleTw(simbol) {
  if (!simbol) { akunMt5.grafik = null; return; }
  if (simbol === twCandleSimbol && Date.now() - twCandlePada < 20000
      && akunMt5.grafik) return;
  const candle = await restTickwire('/historical-market-data/symbols/'
    + encodeURIComponent(simbol) + '/timeframes/1m/candles?limit=120');
  const daftar = (Array.isArray(candle) ? candle : []).map((c) => ({
    waktu: c.time, buka: Number(c.open), tinggi: Number(c.high),
    rendah: Number(c.low), tutup: Number(c.close) }))
    .filter((c) => c.buka > 0 && c.tinggi > 0);
  if (daftar.length) {
    akunMt5.grafik = { simbol, timeframe: '1m', candle: daftar,
      diperbaruiPada: new Date().toISOString() };
    akunGrafikCache = akunMt5.grafik;
    twCandlePada = Date.now(); twCandleSimbol = simbol;
    simpanAkunMt5();
  }
}
async function segarkanTickwire() {
  /* Penemuan akun gagal (mis. control plane penyedia 503)
     tidak boleh memblokir data: ID akun terakhir yang terbukti
     dipakai langsung, galat data tetap dilaporkan apa adanya. */
  try { await temukanAkunTw(); } catch (_) { /* pakai ID terakhir */ }
  const [info, posisi] = await Promise.all([
    restTickwire('/account-information'), restTickwire('/positions')]);
  terapkanInfoTw(info); terapkanPosisiTw(posisi);
  const simbol = akunMt5.posisi.length ? akunMt5.posisi[0].simbol : '';
  try { await segarkanCandleTw(simbol); } catch (_) { /* grafik gagal, angka tetap */ }
  akunMt5.sumber = 'Tickwire'; akunMt5.status = 'terhubung';
  akunMt5.jalur = 'Tickwire positions langsung';
  akunMt5.sumberPosisi = 'daftar posisi hidup broker (hanya-baca)';
  akunMt5.tickwirePada = new Date().toISOString();
  akunMt5.tickwireGalat = null; akunMt5.galatTerakhir = null;
  akunMt5.diperbaruiPada = akunMt5.tickwirePada; akunMt5.pollKe += 1;
  akunMt5.pesan = 'Posisi hidup dari broker, data langsung.';
  simpanAkunMt5();
  dorongPanelAkun();
  twWsPastikanSimbol(simbol);
}
/* WebSocket dorong resmi: upgrade manual agar header X-API-Key
   ikut (WebSocket bawaan Node tidak bisa header khusus). */
let twWs = null, twWsSimbol = '', twWsCoba = 0, twWsTimer = null;
let twWsSession = null, twWsSeq = null, twWsTerakhirFrame = 0, twWsPingTimer = null;
let twWsTerakhirData = 0; /* frame data terakhir, bukan health/pong */
function twWsKirim(socket, teks) {
  const data = Buffer.from(teks);
  const topeng = crypto.randomBytes(4);
  let kepala;
  if (data.length < 126) { kepala = Buffer.from([0x81, 0x80 | data.length]); }
  else { kepala = Buffer.alloc(4); kepala[0] = 0x81; kepala[1] = 0x80 | 126;
    kepala.writeUInt16BE(data.length, 2); }
  const tersamar = Buffer.from(data.map((b, i) => b ^ topeng[i % 4]));
  socket.write(Buffer.concat([kepala, topeng, tersamar]));
}
function twWsLangganan(socket, simbol) {
  twWsKirim(socket, JSON.stringify({ type: 'subscribe',
    sync: twWsSession && twWsSeq != null
      ? { sessionId: twWsSession, lastSeq: twWsSeq }
      : { startingHistoryTime: new Date(Date.now() - 3600000).toISOString() },
    marketData: simbol ? [{ symbol: simbol, subscriptions: [
      { type: 'quotes', intervalInMilliseconds: 250 },
      { type: 'candles', timeframe: '1m' }] }] : [] }));
}
function twWsPastikanSimbol(simbol) {
  if (twWs && simbol && simbol !== twWsSimbol) {
    twWsSimbol = simbol; twWsLangganan(twWs, simbol);
    segarkanCandleTw(simbol).catch(() => {});
  }
}
function twWsTanganiFrame(f) {
  if (!f || !f.type) return;
  twWsTerakhirFrame = Date.now();
  if (f.seq != null) twWsSeq = f.seq;
  if (f.sessionId) twWsSession = f.sessionId;
  if (f.type === 'error') {
    akunMt5.tickwireGalat = 'WebSocket Tickwire: '
      + String(f.message || f.error || 'error').slice(0, 120)
      + ' — sambung ulang, poll berkala dipakai';
    /* Socket ber-error tidak boleh hidup selamanya ditopang
       health/pong tanpa data (gerak mati 12 Des 22.52):
       putus paksa, putus() menjadwalkan sambung ulang. */
    akunMt5.jalurDorong = 'poll';
    if (twWs) { try { twWs.destroy(); } catch (_) {} }
    return;
  }
  if (f.type === 'subscribed' || f.type === 'synchronized'
      || f.type === 'resumed' || f.type === 'health' || f.type === 'pong') {
    akunMt5.jalurDorong = 'websocket'; akunMt5.tickwireGalat = null;
    return;
  }
  let berubah = false;
  if (f.type === 'accountInformation' || f.type === 'accountInformationUpdated') {
    terapkanInfoTw(f.accountInformation || f); berubah = true;
  } else if (f.type === 'positions') { terapkanPosisiTw(f.positions || []); berubah = true; }
  else if (f.type === 'positionUpdated' && f.position) {
    const baru = petaPosisiTw(f.position);
    const i = akunMt5.posisi.findIndex((p) => p.id === baru.id);
    if (i >= 0) akunMt5.posisi[i] = Object.assign({}, akunMt5.posisi[i], baru);
    else akunMt5.posisi.push(baru);
    akunMt5.pnlJalan = akunMt5.posisi.reduce((s, p) => s + (p.profit || 0), 0);
    berubah = true;
  } else if (f.type === 'positionRemoved') {
    const id = String((f.position && f.position.id) || f.positionId || '');
    akunMt5.posisi = akunMt5.posisi.filter((p) => p.id !== id); berubah = true;
  } else if (f.type === 'prices') {
    /* Frame prices memuat equity/margin/freeMargin broker. */
    if (akunMt5.akun) {
      if (f.equity != null && Number(f.equity) !== akunMt5.akun.ekuitas) {
        akunMt5.akun.ekuitas = Number(f.equity);
        akunMt5.ekuitasBerubahPada = new Date().toISOString();
        akunMt5._ekuitasTerakhir = akunMt5.akun.ekuitas;
      }
      if (f.margin != null) akunMt5.akun.margin = Number(f.margin);
      if (f.freeMargin != null) akunMt5.akun.marginBebas = Number(f.freeMargin);
      if (f.marginLevel != null) akunMt5.akun.levelMargin = Number(f.marginLevel);
      if (f.balance != null) akunMt5.akun.saldo = Number(f.balance);
      /* Ekuitas broker di frame prices = bacaan info segar;
         tanpa ini infoTua>120dtk memalsukan banner DATA BASI
         dan ekuitas lokal basi walau WS hidup. */
      if (f.equity != null) { akunMt5.infoPada = new Date().toISOString(); akunMt5.infoTertahan = false; }
    }
    const daftar = Array.isArray(f.prices) ? f.prices
      : (f.price ? [f.price] : (f.symbol ? [f] : []));
    for (const q of daftar) {
      for (const pos of akunMt5.posisi) {
        if (pos.simbol !== q.symbol) continue;
        const bid = Number(q.bid), ask = Number(q.ask);
        if (bid > 0 && ask > 0) {
          pos.hargaKini = pos.arah === 'BUY' ? bid : ask;
          pos.tickPada = q.time || new Date().toISOString();
          pos.tickUmurDetik = 0;
          const cs = AKUN_CONTRACT_TERBUKTI[pos.simbol];
          if (cs && pos.hargaBuka) pos.profit = (pos.hargaKini - pos.hargaBuka)
            * (pos.arah === 'BUY' ? 1 : -1) * pos.lot * cs;
        }
      }
    }
    akunMt5.pnlJalan = akunMt5.posisi.reduce((s, p) => s + (p.profit || 0), 0);
    berubah = true;
  } else if (f.type === 'candles') {
    const daftar = Array.isArray(f.candles) ? f.candles : (f.candle ? [f.candle] : []);
    if (akunMt5.grafik && daftar.length) {
      for (const c of daftar) {
        const baru = { waktu: c.time || (c.brokerTime ? String(c.brokerTime).replace(' ', 'T') + 'Z' : null),
          buka: Number(c.open), tinggi: Number(c.high),
          rendah: Number(c.low), tutup: Number(c.close) };
        const i = akunMt5.grafik.candle.findIndex((x) => x.waktu === baru.waktu);
        if (i >= 0) akunMt5.grafik.candle[i] = baru;
        else akunMt5.grafik.candle.push(baru);
      }
      akunMt5.grafik.candle = akunMt5.grafik.candle.slice(-120);
      akunMt5.grafik.diperbaruiPada = new Date().toISOString();
      akunGrafikCache = akunMt5.grafik;
      simpanAkunMt5(); /* ter-throttle 30 dtk di dalam */
      berubah = true;
    }
  }
  if (berubah) {
    twWsTerakhirData = Date.now();
    akunMt5.sumber = 'Tickwire'; akunMt5.status = 'terhubung';
    akunMt5.jalurDorong = 'websocket';
    akunMt5.tickwirePada = new Date().toISOString();
    akunMt5.diperbaruiPada = akunMt5.tickwirePada;
    akunMt5.tickPada = akunMt5.tickwirePada;
    akunMt5.pesan = 'Posisi hidup dari broker, data langsung.';
    dorongPanelAkun();
  }
}
async function twWsSambung() {
  if (!tickwireConfigured || twWs || akunTutup) return;
  if (Date.now() - akunDilihatPada >= 10 * 60000) return;
  try { await temukanAkunTw(); } catch (_) { return; }
  if (twWs || akunTutup) return;
  const req = https.request({ host: 'api.tickwire.io', method: 'GET',
    path: '/users/current/accounts/' + encodeURIComponent(TICKWIRE_ACCOUNT_ID) + '/ws',
    headers: { Connection: 'Upgrade', Upgrade: 'websocket',
      'Sec-WebSocket-Version': '13',
      'Sec-WebSocket-Key': crypto.randomBytes(16).toString('base64'),
      'X-API-Key': TICKWIRE_API_KEY, 'auth-token': TICKWIRE_API_KEY } });
  req.on('upgrade', (res, socket) => {
    twWs = socket; twWsCoba = 0; twWsTerakhirFrame = Date.now();
    twWsTerakhirData = Date.now();
    if (twWsPingTimer) clearInterval(twWsPingTimer);
    twWsPingTimer = setInterval(() => {
      if (twWs !== socket) { clearInterval(twWsPingTimer); return; }
      /* Watchdog DATA, bukan frame apa pun: health/pong yang
         terus tiba tanpa prices/posisi = jalur dorong mati
         menyamar hidup (12 Des 22.52). 15 dtk tanpa data =
         putus paksa + sambung ulang; poll REST menutup celah. */
      if (Date.now() - twWsTerakhirFrame > 60000
          || Date.now() - twWsTerakhirData > 15000) { socket.destroy(); return; }
      if (Date.now() - twWsTerakhirFrame > 10000) {
        try { twWsKirim(socket, JSON.stringify({ type: 'ping' })); } catch (_) {}
      }
    }, 5000);
    if (twWsPingTimer.unref) twWsPingTimer.unref();
    twWsSimbol = akunMt5.posisi.length ? akunMt5.posisi[0].simbol : 'BTCUSDT';
    twWsLangganan(socket, twWsSimbol);
    let sisa = Buffer.alloc(0), fragmen = [];
    socket.on('data', (potong) => {
      sisa = Buffer.concat([sisa, potong]);
      for (;;) {
        if (sisa.length < 2) return;
        const fin = (sisa[0] & 0x80) !== 0, op = sisa[0] & 0x0f;
        let len = sisa[1] & 0x7f, off = 2;
        if (len === 126) { if (sisa.length < 4) return; len = sisa.readUInt16BE(2); off = 4; }
        else if (len === 127) { if (sisa.length < 10) return;
          len = Number(sisa.readBigUInt64BE(2)); off = 10; }
        if (sisa.length < off + len) return;
        const isi = sisa.slice(off, off + len);
        sisa = sisa.slice(off + len);
        if (op === 9) { /* ping -> pong tersamar */
          const t = crypto.randomBytes(4);
          socket.write(Buffer.concat([Buffer.from([0x8a, 0x80 | isi.length]), t,
            Buffer.from(isi.map((b, i) => b ^ t[i % 4]))]));
        } else if (op === 8) { socket.end(); return; }
        else if (op === 1 || op === 0) {
          fragmen.push(isi);
          if (fin) {
            const teks = Buffer.concat(fragmen).toString('utf8'); fragmen = [];
            try { twWsTanganiFrame(JSON.parse(teks)); } catch (_) {}
          }
        }
      }
    });
    const putus = () => {
      if (twWs === socket) twWs = null;
      akunMt5.jalurDorong = 'poll';
      twWsJadwal();
    };
    socket.on('close', putus); socket.on('error', putus);
  });
  req.on('response', (res) => {
    akunMt5.tickwireGalat = 'WebSocket Tickwire HTTP ' + res.statusCode
      + ' — poll berkala dipakai';
    res.resume(); twWsJadwal();
  });
  req.on('error', (e) => {
    akunMt5.tickwireGalat = 'WebSocket Tickwire: ' + String(e.message || e).slice(0, 120)
      + ' — poll berkala dipakai';
    twWsJadwal();
  });
  req.end();
}
function twWsJadwal() {
  if (twWsTimer || akunTutup) return;
  twWsCoba += 1;
  const jeda = Math.min(60000, 2000 * 2 ** Math.min(twWsCoba - 1, 5));
  twWsTimer = setTimeout(() => { twWsTimer = null; twWsSambung(); }, jeda);
  if (twWsTimer.unref) twWsTimer.unref();
}
/* Rekonstruksi posisi terbuka per positionId, deal urut waktu.
   IN menambah, OUT/OUT_BY mengurangi (arah deal lawan posisi),
   INOUT membalik: menutup sisi lama, sisa volume membuka sisi
   baru. Arah dari tanda volume bersih; harga buka rata-rata
   tertimbang sisi masuk. TP/SL/swap tidak ada di deal — ditulis
   0/null apa adanya. Hasil terbaru dulu (posisi hidup tampil
   pertama). */
function posisiDariDeals(deals) {
  const per = {};
  const urut = [...(deals || [])].sort((a, b) =>
    String(a.time || '') < String(b.time || '') ? -1 : 1);
  for (const d of urut) {
    const tipe = String(d.type || '');
    if (!/DEAL_TYPE_(BUY|SELL)/.test(tipe) || !d.positionId) continue;
    const masuk = String(d.entryType || '');
    const tanda = tipe.includes('SELL') ? -1 : 1;
    const vol = Number(d.volume) || 0;
    if (!vol) continue;
    const k = String(d.positionId);
    if (!per[k]) per[k] = { id: k, simbol: d.symbol || '', bersih: 0,
      volMasuk: 0, nilaiMasuk: 0, waktu: d.time || null };
    const x = per[k];
    if (d.symbol) x.simbol = d.symbol;
    if (masuk === 'DEAL_ENTRY_INOUT') {
      const sebelum = x.bersih;
      x.bersih += tanda * vol;
      if (x.bersih !== 0 && Math.sign(x.bersih) !== Math.sign(sebelum)) {
        /* Sisi baru terbuka sebesar sisa bersih. */
        x.volMasuk = Math.abs(x.bersih);
        x.nilaiMasuk = x.volMasuk * (Number(d.price) || 0);
        x.waktu = d.time || x.waktu;
      }
    } else if (masuk === 'DEAL_ENTRY_OUT' || masuk === 'DEAL_ENTRY_OUT_BY') {
      x.bersih += tanda * vol; /* deal OUT arahnya lawan posisi */
    } else { /* DEAL_ENTRY_IN */
      x.bersih += tanda * vol;
      x.volMasuk += vol;
      x.nilaiMasuk += vol * (Number(d.price) || 0);
      if (!x.waktu || String(d.time) < String(x.waktu)) x.waktu = d.time || x.waktu;
    }
  }
  return Object.values(per).filter((x) => Math.abs(x.bersih) > 1e-9).map((x) => ({
    id: x.id, simbol: x.simbol, arah: x.bersih < 0 ? 'SELL' : 'BUY',
    lot: Math.abs(x.bersih),
    hargaBuka: x.volMasuk ? x.nilaiMasuk / x.volMasuk : null,
    hargaKini: null, profit: null, swap: null, tp: 0, sl: 0, waktu: x.waktu }))
    .sort((a, b) => String(b.waktu || '') < String(a.waktu || '') ? -1 : 1);
}
/* PAGAR REKONSILIASI KERAS (12 Des 17.08 WIB): pindai riwayat
   beririsan gagal membuat 15 XAU SELL lama tampil hidup dan
   PnL hantunya mengarang ekuitas 761,85 UTC, padahal margin
   akun 0,95 UTC hanya mengakui BTC 0,01. Aturan: kandidat dari
   pindai belum lengkap TIDAK tampil dan TIDAK masuk PnL/
   ekuitas, kecuali (a) deal masuknya di jendela 24 jam terbaru
   yang lengkap, atau (b) jumlah margin pilihan terbaru-dulu
   cocok margin akun terakhir. Margin per posisi dari leverage
   kelas simbol terbukti layar/API: logam 1:2000, kripto 1:500
   (BTC 0,01x47582,5/500=0,95 persis margin akun; XAU 0,01
   margin ±1,89, 15 hantu ±28 jauh di atas 0,95). */
const AKUN_LEVERAGE_SIMBOL = { XAUUSD: 2000, XAGUSD: 2000, BTCUSDT: 500, ETHUSDT: 500 };
const AKUN_CONTRACT_MARGIN = { XAUUSD: 100, XAGUSD: 5000, BTCUSDT: 1, ETHUSDT: 1 };
function marginPosisi(pos) {
  const lev = AKUN_LEVERAGE_SIMBOL[pos.simbol];
  const cs = AKUN_CONTRACT_MARGIN[pos.simbol];
  if (!lev || !cs || !(pos.hargaBuka > 0) || !(pos.lot > 0)) return null;
  return pos.lot * cs * pos.hargaBuka / lev;
}
function rekonsiliasiPosisi(kandidat, lengkapTerbaru, batasTerbaruMs) {
  const target = akunMt5.akun && akunMt5.akun.margin != null
    ? Number(akunMt5.akun.margin) : null;
  const tol = target != null ? Math.max(0.03, Math.abs(target) * 0.03) : 0;
  const urut = [...(kandidat || [])]; /* terbaru dulu dari posisiDariDeals */
  let cum = 0; const pilihan = [];
  if (target != null) {
    for (const pos of urut) {
      const m = marginPosisi(pos);
      pos.marginPerkiraan = m;
      if (m != null && cum + m <= target + tol) { pilihan.push(pos); cum += m; }
    }
  }
  const cocok = target != null && Math.abs(cum - target) <= tol;
  let tampil, terekonsiliasi;
  if (akunRiwayatLengkap && cocok) { tampil = pilihan; terekonsiliasi = true; }
  else if (cocok) { tampil = pilihan; terekonsiliasi = true; }
  else {
    /* Belum terekonsiliasi: hanya yang terbukti jendela terbaru
       lengkap dan muat di margin akun yang boleh tampil. */
    tampil = urut.filter((pos) => lengkapTerbaru && pos.waktu
      && Date.parse(pos.waktu) >= batasTerbaruMs
      && (target == null || pilihan.includes(pos)));
    terekonsiliasi = false;
  }
  const hantu = urut.length - tampil.length;
  const catatan = hantu > 0
    ? hantu + ' kandidat lama disembunyikan (margin akun tidak mengakuinya)'
    : (!terekonsiliasi && target != null
      ? 'margin posisi belum cocok margin akun — ekuitas lokal ditahan'
      : null);
  akunMt5.rekonsiliasi = { terekonsiliasi, marginAkun: target,
    marginPosisi: Math.round(cum * 100) / 100, hantuDisembunyikan: hantu,
    riwayatLengkap: akunRiwayatLengkap, catatan };
  akunMt5.posisiHantu = hantu;
  if (!terekonsiliasi) { akunMt5.pnlJalan = null; akunMt5.ekuitasLokal = null; }
  return tampil;
}
/* Cache awet dari deploy lama bisa memuat posisi hantu:
   saring lewat pagar yang sama sebelum panel pertama tampil. */
if (akunMt5.posisi.length) {
  akunMt5.posisi = rekonsiliasiPosisi(akunMt5.posisi, false, Date.now() - 864e5);
}
/* history-deals MEMOTONG 1.000 deal tertua (terbukti 12 Des
   16.40: jendela 90 hari hanya mengembalikan 25-26 Nov, 18
   posisi lama seolah terbuka, BTC hari ini hilang). Jendela
   lebar juga bisa HTTP 500. Jadi ambil per irisan waktu; irisan
   yang kembali >=1.000 dibelah dua sampai utuh. */
/* Terbukti 12 Des 16.56: dua jendela 30 menit lama (7 Des
   22.26-22.56 & 9 Des 20.26-20.56 UTC) persisten HTTP 500
   Failed to retrieve deals, dan satu irisan gagal menggagalkan
   seluruh pindai (posisi 0, poll ke-0). Jadi: belah sampai
   15 menit, irisan terkecil yang tetap gagal DICATAT dan
   dilewati — hasil irisan lain + cache tetap tampil berlabel
   belum lengkap. Hanya 429 yang menghentikan semuanya. */
async function ambilDealsIrisan(awalMs, akhirMs, hasil) {
  let deals;
  try {
    deals = await restMetaApi('/history-deals/time/'
      + encodeURIComponent(new Date(awalMs).toISOString()) + '/'
      + encodeURIComponent(new Date(akhirMs).toISOString()));
  } catch (err) {
    if (err.status === 429) throw err;
    if (akhirMs - awalMs > 900000) {
      const tengah = Math.floor((awalMs + akhirMs) / 2);
      await ambilDealsIrisan(awalMs, tengah, hasil);
      await ambilDealsIrisan(tengah, akhirMs, hasil);
      return;
    }
    hasil.gagal.push({ awal: new Date(awalMs).toISOString(),
      akhir: new Date(akhirMs).toISOString(),
      pesan: String(err.message || err).slice(0, 120) });
    return;
  }
  const daftar = Array.isArray(deals) ? deals : [];
  if (daftar.length >= 1000 && akhirMs - awalMs > 900000) {
    const tengah = Math.floor((awalMs + akhirMs) / 2);
    await ambilDealsIrisan(awalMs, tengah, hasil);
    await ambilDealsIrisan(tengah, akhirMs, hasil);
    return;
  }
  hasil.berhasil += 1;
  for (const d of daftar) if (d && d.id) akunDealsCache.set(String(d.id), d);
}
async function pindaiDeals(dariMs, sampaiMs, irisanMs, hasil) {
  /* Terbaru dulu: irisan memuat posisi hidup diambil dan
     ditampilkan lebih dulu, irisan lama yang gagal tidak
     menahan posisi terbaru. */
  for (let akhir = sampaiMs; akhir > dariMs; akhir -= irisanMs) {
    await ambilDealsIrisan(Math.max(dariMs, akhir - irisanMs), akhir, hasil);
  }
  const batas = Date.now() - 35 * 864e5;
  for (const [id, d] of akunDealsCache) {
    if (d.time && Date.parse(d.time) < batas) akunDealsCache.delete(id);
  }
}
/* PnL jalan: terbukti 12 Des 17.03 WIB current-tick BTCUSDT
   HTTP 404 dan specification 404 selagi terminal mengunduh
   riwayat, TETAPI current-price menjawab bid/ask segar.
   Jadi tick lewat current-price (cadangan current-tick),
   spesifikasi opsional: contractSize terbukti API 12 Des
   13.51 XAUUSD 100, BTCUSDT 1 (PnL cocok layar MT5). */
const AKUN_CONTRACT_TERBUKTI = { XAUUSD: 100, BTCUSDT: 1 };
async function segarkanTickAkun() {
  const posisi = akunMt5.posisi || [];
  if (!posisi.length) { akunMt5.pnlJalan = null; akunMt5.ekuitasLokal = null; return; }
  const tickSimbol = {};
  let total = 0, lengkap = true;
  for (const pos of posisi) {
    try {
      if (!(pos.simbol in tickSimbol)) {
        /* current-tick terbukti 404 terus; cadangan itu hanya
           membakar kredit. Satu panggilan current-price saja,
           gagal = coba lagi 3 detik (poll sukses 5 detik =
           720 panggilan/jam selagi panel dilihat, berhenti
           10 menit sesudah panel ditinggal; 429 jeda 5 menit). */
        const tick = await restMetaApi('/symbols/' + encodeURIComponent(pos.simbol) + '/current-price');
        tickSimbol[pos.simbol] = tick;
        if (!(pos.simbol in akunSpecCache)) {
          akunSpecCache[pos.simbol] = AKUN_CONTRACT_TERBUKTI[pos.simbol] || null;
          if (!akunSpecCache[pos.simbol]) {
            try {
              const spec = await restMetaApi('/symbols/' + encodeURIComponent(pos.simbol) + '/specification');
              akunSpecCache[pos.simbol] = spec && Number(spec.contractSize) || null;
            } catch (_) { /* spesifikasi gagal bukan alasan PnL kosong */ }
          }
        }
      }
      const tick = tickSimbol[pos.simbol];
      const bid = tick && Number(tick.bid), ask = tick && Number(tick.ask);
      /* Tick basi (mis. XAU penutupan Jumat, umur 43.756 detik
         12 Des 17.08) tidak boleh jadi PnL: label basi jujur,
         profit kosong, ekuitas lokal ditahan. */
      const tickMs = tick && tick.time ? Date.parse(tick.time) : NaN;
      pos.tickUmurDetik = Number.isFinite(tickMs)
        ? Math.max(0, Math.round((Date.now() - tickMs) / 1000)) : null;
      pos.tickBasi = pos.tickUmurDetik != null && pos.tickUmurDetik > 180;
      if (bid > 0 && ask > 0 && pos.hargaBuka && !pos.tickBasi) {
        pos.hargaKini = pos.arah === 'BUY' ? bid : ask;
        const cs = akunSpecCache[pos.simbol];
        pos.profit = cs ? (pos.hargaKini - pos.hargaBuka)
          * (pos.arah === 'BUY' ? 1 : -1) * pos.lot * cs : null;
        pos.tickPada = tick.time || new Date().toISOString();
        akunMt5.tickPada = pos.tickPada;
        akunMt5.tickGalat = null;
      } else if (pos.tickBasi) {
        /* Tick basi sungguhan (penutupan terakhir): profit lama
           tidak boleh menyamar hidup. */
        lengkap = false;
        pos.profit = null;
        akunMt5.tickGalat = 'DATA BASI: tick ' + pos.simbol
          + ' sudah lama (penutupan terakhir) — PnL tidak dihitung dari harga basi, jangan entry dari harga ini';
      }
      /* Tick gagal sesaat (404 current-price terbukti 5 dari 6
         percobaan 12 Des 17.24, tick yang berhasil segar):
         profit/hargaKini/ekuitas lokal TERAKHIR YANG BAIK
         dipertahankan berlabel umur tick — satu 404 tidak boleh
         menjatuhkan panel ke ekuitas bacaan lama yang diam. */
    } catch (err) {
      if (err.status === 429) throw err;
      if (pos.profit == null) lengkap = false;
      akunMt5.tickGalat = 'tick ' + pos.simbol + ': '
        + String(err.message || err).slice(0, 120)
        + (pos.profit != null ? ' — profit terakhir dipertahankan, tick dicoba lagi' : '');
    }
    if (pos.profit == null) lengkap = false; else total += pos.profit;
    if (pos.tickPada) pos.tickUmurDetik = Math.max(0,
      Math.round((Date.now() - Date.parse(pos.tickPada)) / 1000));
  }
  /* Ekuitas lokal hanya bila posisi terekonsiliasi margin;
     selain itu panel menampilkan ekuitas bacaan terakhir. */
  const terekonsiliasi = Boolean(akunMt5.rekonsiliasi
    && akunMt5.rekonsiliasi.terekonsiliasi);
  akunMt5.pnlJalan = lengkap && terekonsiliasi ? total : null;
  const a = akunMt5.akun;
  akunMt5.ekuitasLokal = (lengkap && terekonsiliasi && a && a.saldo != null)
    ? Number(a.saldo) + Number(a.kredit || 0) + total : null;
  if (akunMt5.ekuitasLokal != null
      && akunMt5._ekuitasLokalTerakhir !== akunMt5.ekuitasLokal) {
    akunMt5._ekuitasLokalTerakhir = akunMt5.ekuitasLokal;
    akunMt5.ekuitasBerubahPada = new Date().toISOString();
  }
}
async function segarkanAkunMt5() {
  if ((!configured && !tickwireConfigured) || akunTutup) return;
  if (tickwireConfigured) {
    /* WS disambung di luar gerbang akunSibuk: pindai lama yang
       sibuk tidak boleh menahan sambung ulang dorong. */
    twWsSambung();
    if (akunSibuk) return;
    /* Data WS terbukti tiba tiap ~1-2,5 dtk (probe 12 Des
       22.53: positionUpdated 21x, prices 8x per 20 dtk).
       Diam >6 dtk = poll REST menutup celah SEKARANG, bukan
       menunggu 20 dtk (PnL lambat, ekuitas diam 22.52). */
    const wsSegar = akunMt5.jalurDorong === 'websocket'
      && Date.now() - twWsTerakhirData < 6000;
    if (wsSegar) return;
    if (Date.now() < twPollBolehLagi) return;
    akunSibuk = true;
    try { await segarkanTickwire(); twPollBolehLagi = Date.now() + 1500; }
    catch (e) {
      /* Tickwire gagal TIDAK jatuh ke pindai MetaApi: MetaApi
         dimatikan Restu 18.55 dan pindai deal-nya mengunci
         akunSibuk bermenit-menit — panel membeku total dan
         tick MetaApi basi menimpa PnL. Coba Tickwire lagi
         5 dtk lagi (429: 60 dtk), angka terakhir berlabel. */
      twPollBolehLagi = Date.now() + (e.status === 429 ? 60000 : 5000);
      akunMt5.tickwireGalat = 'Tickwire: ' + String(e.message || e).slice(0, 160)
        + ' — dicoba lagi sendiri';
      akunMt5.sumber = 'Tickwire';
      pushDiag('tickwire gagal, coba lagi: ' + akunMt5.tickwireGalat);
      dorongPanelAkun();
    } finally { akunSibuk = false; }
    return;
  }
  if (akunSibuk) return;
  const kini = Date.now();
  const dealsDue = kini >= akunDealsBolehLagi;
  const infoDue = kini >= akunInfoBolehLagi;
  const tickDue = kini >= akunTickBolehLagi && akunMt5.posisi.length > 0;
  if (!dealsDue && !infoDue && !tickDue) return;
  akunSibuk = true;
  let dealsOk = false, infoOk = false, galat = null;
  try {
    if (dealsDue) {
      /* Irisan terbaru 24 jam DULU (memuat posisi hidup, terbukti
         1 hari bersih): hasilnya langsung tampil walau irisan
         lama gagal. Pindai penuh 7 hari per irisan 12 jam
         sesudahnya, pertama kali / tiap 6 jam. Margin hidup
         tetapi posisi kosong = pindai dalam 30 hari per irisan
         1 hari (maks 1x/jam), posisi tua tetap ketemu. */
      const hasil = { berhasil: 0, gagal: [] };
      const hasilBaru = { berhasil: 0, gagal: [] };
      await pindaiDeals(kini - 864e5, kini + 36e5, 864e5, hasilBaru);
      hasil.berhasil += hasilBaru.berhasil; hasil.gagal.push(...hasilBaru.gagal);
      const lengkapTerbaru = hasilBaru.berhasil > 0 && !hasilBaru.gagal.length;
      if (hasilBaru.berhasil) {
        /* Tampil dulu HANYA lewat pagar rekonsiliasi: kandidat
           cache lama tidak boleh ikut sebelum pindai lengkap. */
        akunMt5.posisi = rekonsiliasiPosisi(
          posisiDariDeals([...akunDealsCache.values()]), lengkapTerbaru, kini - 864e5);
        akunMt5.pollKe += 1;
        /* Tick PnL SEKARANG, sebelum pindai penuh 7 hari yang
           lama: KINI/PROFIT dan ekuitas lokal tidak menunggu
           irisan lama (gejala 17.16: posisi tampil, PnL kosong,
           ekuitas bacaan 87 menit). */
        await segarkanTickAkun();
        akunTickBolehLagi = Date.now()
          + (akunMt5.tickGalat || akunMt5.posisi.some((p) => p.profit == null) ? 3000 : 5000);
        akunMt5.diperbaruiPada = new Date().toISOString();
        simpanAkunMt5(true);
      }
      if (!akunPindaiPenuhPada || kini - akunPindaiPenuhPada > 6 * 3600000) {
        const gagalSebelum = hasil.gagal.length;
        await pindaiDeals(kini - 7 * 864e5, kini - 864e5, 12 * 3600000, hasil);
        akunRiwayatLengkap = lengkapTerbaru && hasil.gagal.length === gagalSebelum;
        /* Irisan gagal: coba pindai penuh lagi 1 jam lagi,
           bukan menunggu 6 jam. */
        akunPindaiPenuhPada = hasil.gagal.length
          ? Date.now() - 5 * 3600000 : Date.now();
      }
      let kandidat = posisiDariDeals([...akunDealsCache.values()]);
      let posisi = rekonsiliasiPosisi(kandidat, lengkapTerbaru, kini - 864e5);
      const infoSegar = akunMt5.infoPada
        && Date.now() - Date.parse(akunMt5.infoPada) < 10 * 60000;
      if (!posisi.length && akunMt5.akun && akunMt5.akun.margin > 0
          && kini - akunPindaiDalamPada > 3600000) {
        akunPindaiDalamPada = Date.now();
        await pindaiDeals(kini - 30 * 864e5, kini - 7 * 864e5, 864e5, hasil);
        kandidat = posisiDariDeals([...akunDealsCache.values()]);
        posisi = rekonsiliasiPosisi(kandidat, lengkapTerbaru, kini - 864e5);
      }
      if (hasil.gagal.length) {
galat = hasil.gagal.length + ' irisan riwayat lama gagal diambil (hitungan belum lengkap)';
      }
      if (akunMt5.rekonsiliasi && akunMt5.rekonsiliasi.catatan) {
        galat = galat ? galat + '; ' + akunMt5.rekonsiliasi.catatan
          : akunMt5.rekonsiliasi.catatan;
      }
      if (!hasil.berhasil && !akunDealsCache.size) {
        throw new Error(hasil.gagal.length
          ? hasil.gagal[0].pesan : 'history-deals kosong tanpa hasil');
      }
      akunMt5.posisiMentah = kandidat.length;
      akunMt5.posisi = posisi;
      await segarkanTickAkun();
      akunTickBolehLagi = Date.now() + (akunMt5.tickGalat || akunMt5.posisi.some((p) => p.profit == null) ? 3000 : 5000);
      if (hasil.berhasil) akunMt5.diperbaruiPada = new Date().toISOString();
      akunDealsBolehLagi = Date.now() + 45000;
      dealsOk = hasil.berhasil > 0;
      simpanAkunMt5(true);
    }
    if (tickDue && !dealsDue) {
      /* PnL hidup: tick tiap 5 detik selagi panel dilihat,
         terpisah dari deals 45 detik. */
      await segarkanTickAkun();
      akunTickBolehLagi = Date.now() + (akunMt5.tickGalat || akunMt5.posisi.some((p) => p.profit == null) ? 3000 : 5000);
      if (akunMt5.tickGalat) galat = galat ? galat + '; ' + akunMt5.tickGalat : akunMt5.tickGalat;
    }
    if (infoDue) {
      try {
        const info = await restMetaApi('/account-information');
        if (info) {
          akunMt5.akun = { mataUang: info.currency, saldo: info.balance, kredit: info.credit,
            ekuitas: info.equity, margin: info.margin, marginBebas: info.freeMargin,
            levelMargin: info.marginLevel, leverage: info.leverage, mode: info.marginMode,
            bolehTrading: info.tradeAllowed };
          akunMt5.infoPada = new Date().toISOString();
          akunMt5.infoBenih = false;
          /* Margin segar = vonis rekonsiliasi baru atas kandidat. */
          if (akunDealsCache.size) {
            akunMt5.posisi = rekonsiliasiPosisi(
              posisiDariDeals([...akunDealsCache.values()]), false, Date.now() - 864e5);
          }
          simpanAkunMt5();
          if (akunMt5._ekuitasTerakhir !== info.equity) {
            akunMt5._ekuitasTerakhir = info.equity;
            akunMt5.ekuitasBerubahPada = akunMt5.infoPada;
          }
        }
        akunInfoBolehLagi = Date.now() + 60000;
        akunMt5.infoTertahan = false;
        infoOk = true;
      } catch (errInfo) {
        /* 400 = terminal mengunduh riwayat: coba lagi tiap
           1 menit berlabel sampai selesai, posisi+tick tetap
           jalan. 429 jeda 15 menit. */
        const jedaMenit = errInfo.status === 429 ? 15 : 1;
        akunMt5.infoTertahan = errInfo.status === 400;
        akunInfoBolehLagi = Date.now() + jedaMenit * 60000;
        const galatInfo = errInfo.status === 400
? 'info akun jeda unduh riwayat, dicoba lagi tiap 1 menit'
          : 'info akun: ' + String(errInfo.message || errInfo).slice(0, 160)
            + ' — coba lagi ' + jedaMenit + ' menit';
        galat = galat ? galat + '; ' + galatInfo : galatInfo;
        if (!akunMt5.akun) throw errInfo;
      }
    }
    akunGagalBeruntun = 0;
    /* Status jujur: data tampil + poll jalan bukan TIDUR.
       Info tertahan 400 = jeda unduh riwayat, posisi/tick hidup. */
    akunMt5.status = akunMt5.infoTertahan ? 'jeda unduh riwayat' : 'terhubung';
    akunMt5.galatTerakhir = galat;
    akunMt5.pesan = 'Posisi hitungan lokal dari deal broker'
      + (akunMt5.rekonsiliasi && akunMt5.rekonsiliasi.terekonsiliasi ? ', terekonsiliasi margin' : '')
      + (galat ? '; ' + galat : '') + '.';
    if (dealsOk) console.log('[akun-mt5] history-deals ok, posisi terbuka ' + akunMt5.posisi.length
      + ', margin ' + (akunMt5.akun && akunMt5.akun.margin));
  } catch (err) {
    akunGagalBeruntun += 1;
    /* Jeda pendek berlabel: galat irisan 500 bukan alasan
       panel diam 10 menit; cache awet tetap tampil. */
    const jedaMenit = err.status === 429 ? 15
      : [0.5, 1, 2, 5][Math.min(akunGagalBeruntun - 1, 3)];
    akunDealsBolehLagi = Date.now() + jedaMenit * 60000;
    akunInfoBolehLagi = Math.max(akunInfoBolehLagi, akunDealsBolehLagi);
    const pesan = String(err.message || err).slice(0, 200);
    akunMt5.status = akunMt5.diperbaruiPada ? 'terhubung' : 'galat';
    akunMt5.galatTerakhir = pesan;
    akunMt5.pesan = 'Bacaan tertahan — coba lagi ' + jedaMenit + ' menit.'
      + (akunMt5.diperbaruiPada ? ' Angka terakhir diberi umur, tidak dikarang.' : '');
    simpanAkunMt5(true);
    console.error('[akun-mt5] REST gagal (' + pesan + '), jeda mundur ' + jedaMenit + ' menit');
    pushDiag('akun-mt5 REST gagal, jeda ' + jedaMenit + ' mnt: ' + pesan);
  } finally { akunSibuk = false; }
}
function nyalakanAkunMt5() {
  if ((!configured && !tickwireConfigured) || akunTutup) return Promise.resolve();
  akunDilihatPada = Date.now();
  if (!akunTimer) {
    akunTimer = setInterval(() => {
      /* Hemat kredit: berhenti poll bila panel tak dilihat 10
         menit. SSE yang masih tersambung = panel dilihat,
         walau poll HP berhenti karena tab disembunyikan. */
      if (twSseClients.size) akunDilihatPada = Date.now();
      if (Date.now() - akunDilihatPada >= 10 * 60000) return;
      segarkanAkunMt5().catch(() => {});
      /* Tick PnL JALUR SENDIRI tiap 1 detik cek jatuh tempo:
         pindai deal lama yang sibuk tidak boleh menahan tick
         (ekuitas diam 12 Des 17.23). 429 = jeda tick 5 menit
         saja, deals/info tidak ikut dihukum. */
      if (!akunTickSibuk && akunMt5.sumber !== 'Tickwire' && akunMt5.posisi.length
          && Date.now() >= akunTickBolehLagi) {
        akunTickSibuk = true;
        segarkanTickAkun()
          .then(() => { akunTickBolehLagi = Date.now()
            + (akunMt5.tickGalat ? 3000 : 5000); })
          .catch((e) => { akunTickBolehLagi = Date.now()
            + (e && e.status === 429 ? 300000 : 3000);
            if (e && e.status === 429) akunMt5.tickGalat =
              'tick jeda 5 menit (kredit MetaApi 429)'; })
          .finally(() => { akunTickSibuk = false; });
      }
    }, 1000);
    if (akunTimer.unref) akunTimer.unref();
  }
  return segarkanAkunMt5();
}
function tutupAkunMt5() {
  akunTutup = true;
  if (akunTimer) { clearInterval(akunTimer); akunTimer = null; }
}
function tanganiAkunMt5(req, res, url) {
  if (url.pathname === '/api/pemilik/akun-mt5/hidup') {
    if (sessionRole(req) !== 'pemilik') { req.resume(); sendJson(res, 404, { ok: false, error: 'tidak ditemukan' }); return true; }
    nyalakanAkunMt5().catch(() => {});
    res.writeHead(200, { 'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.write('data: ' + JSON.stringify(muatanAkunMt5()) + '\n\n');
    twSseClients.add(res);
    const detak = setInterval(() => { try { res.write(': ping\n\n'); } catch (_) {} }, 25000);
    req.on('close', () => { clearInterval(detak); twSseClients.delete(res); });
    return true;
  }
  if (url.pathname !== '/api/pemilik/akun-mt5') return false;
  req.resume();
  if (sessionRole(req) !== 'pemilik') { sendJson(res, 404, { ok: false, error: 'tidak ditemukan' }); return true; }
  if (req.method !== 'GET' && req.method !== 'HEAD') { sendJson(res, 405, { ok: false, error: 'hanya baca' }); return true; }
  nyalakanAkunMt5().catch(() => {}); /* panel dibuka = bangunkan poll hemat */
  sendJson(res, 200, muatanAkunMt5());
  return true;
}
const PANEL_AKUN_MT5 = `<section class="kartu" id="panelAkunMt5" style="margin:14px 0;width:100%;box-sizing:border-box;grid-column:1/-1;min-width:0">
<h2 style="margin:0 0 4px">Akun MT5 Asli <span class="lencana" id="akunMt5Lencana">__LENCANA_AWAL__</span></h2>
<p class="sub" id="akunMt5Pesan" style="margin:0">__PESAN_AWAL__</p>
<button id="akunMt5Refresh" type="button" style="margin:10px 0 0;min-height:48px;padding:12px 20px;font-size:16px;font-weight:700;border-radius:12px;border:1px solid #3A3A3C;background:#2C2C2E;color:#FFFFFF;cursor:pointer;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none">↻ Refresh posisi</button>
<div class="angka" id="akunMt5Angka">__ANGKA_AWAL__</div>
<div id="akunMt5GrafikWrap" style="margin:10px 0 0;display:none">
<div class="sub" id="akunMt5GrafikJudul" style="margin:0 0 4px"></div>
<canvas id="akunMt5Grafik" style="width:100%;height:220px;display:block;background:#000;border:1px solid #3A3A3C;border-radius:10px"></canvas>
<div class="sub" id="akunMt5GrafikKaki" style="font-size:12.5px;margin:4px 0 0"></div></div>
<div class="gulir" id="akunMt5Posisi">__POSISI_AWAL__</div>
<p class="sub" style="font-size:12.5px;margin:8px 0 0">Hanya-baca dari broker, data langsung. Bot kertas tidak menyentuh akun ini.</p>
</section>
<script>
(function(){var L=document.getElementById('akunMt5Lencana'),P=document.getElementById('akunMt5Pesan'),
A=document.getElementById('akunMt5Angka'),T=document.getElementById('akunMt5Posisi'),GW=document.getElementById('akunMt5GrafikWrap'),GC=document.getElementById('akunMt5Grafik'),GJ=document.getElementById('akunMt5GrafikJudul'),GK=document.getElementById('akunMt5GrafikKaki');
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
/* Formatter dibuat sekali per desimal (20 Des 2026 08.12):
   toLocaleString beropsi membangun formatter Intl baru tiap
   panggilan, padahal panel ini digambar ulang tiap 1 detik + SSE
   dan n() dipanggil puluhan kali per gambar (label kisi, kartu
   posisi, angka akun). Desimal pemanggil hanya 0/1/2; desimal tak
   sah atau Intl tidak ada tetap jalur lama persis, termasuk
   galat dan tampilan -0 yang tidak diubah di sini. */
var fmtCacheMt5={};
function n(v,d){if(v==null||isNaN(v))return'—';var des=d==null?2:d;
if(typeof Intl!=='undefined'&&Intl.NumberFormat&&typeof des==='number'&&isFinite(des)&&Math.floor(des)===des&&des>=0&&des<=20){
if(!fmtCacheMt5[des])fmtCacheMt5[des]=new Intl.NumberFormat('id-ID',{minimumFractionDigits:des,maximumFractionDigits:des});
return fmtCacheMt5[des].format(Number(v))}
return Number(v).toLocaleString('id-ID',{minimumFractionDigits:des,maximumFractionDigits:des})}
function kotak(l,v,s,warna){return '<div><span>'+esc(l)+'</span><b style="font-variant-numeric:tabular-nums lining-nums;font-feature-settings:\\'tnum\\' 1,\\'lnum\\' 1;white-space:nowrap'+(warna?';color:'+warna:'')+'">'+esc(v)+'</b>'+(s?'<small>'+esc(s)+'</small>':'')+'</div>'}
var dataTerakhir=null,diambilPada=0,ekuitasSebelum=null,ekuitasArah=0,ekuitasArahPada=0;
var fmtJamMt5=null;
function jam(iso){if(!iso)return'—';var t=new Date(iso);if(isNaN(t))return'—';
if(typeof Intl==='undefined'||!Intl.DateTimeFormat)return t.toLocaleTimeString('id-ID',{hour12:false,hour:'2-digit',minute:'2-digit'});
if(!fmtJamMt5)fmtJamMt5=new Intl.DateTimeFormat('id-ID',{hour12:false,hour:'2-digit',minute:'2-digit'});
return fmtJamMt5.format(t)}

function gambarGrafik(d){var g=d.grafik,pos=d.posisi&&d.posisi[0];
if(!pos){GW.style.display='none';return}
GW.style.display='block';
if(!g||!g.candle||!g.candle.length){GC.style.display='none';
GJ.textContent='Grafik '+d.posisi.length+' posisi '+pos.simbol+' · candle belum terbaca';
GK.textContent='Data langsung sedang pulih — grafik muncul sendiri begitu candle masuk, angka kartu di bawah bacaan terakhir berlabel umur.';
return}
GC.style.display='block';
var totProfit=d.posisi.reduce(function(s2,x){return s2+(x.profit||0)},0);GJ.textContent='Grafik '+d.posisi.length+' posisi '+pos.simbol+' · candle '+g.timeframe+' · profit total '+(totProfit>=0?'+':'')+n(totProfit)+' '+(d.akun?d.akun.mataUang:'');
var dpr=window.devicePixelRatio||1,W=GC.clientWidth,H=220;
if(GC.width!==W*dpr){GC.width=W*dpr;GC.height=H*dpr}
var x=GC.getContext('2d');x.setTransform(dpr,0,0,dpr,0,0);x.clearRect(0,0,W,H);
var cs=g.candle.slice(-90),lo=1e18,hi=-1e18;
cs.forEach(function(c){lo=Math.min(lo,c.rendah);hi=Math.max(hi,c.tinggi)});
/* Skala hanya candle + harga masuk + harga kini. TP/SL jauh
   (mis. TP 39.839 saat harga 47.672) tidak meregangkan skala
   sampai candle gepeng di tepi (bug 13 Des 02.04); garisnya
   jadi penanda tepi berlabel di fungsi garis. */
d.posisi.forEach(function(x){[x.hargaBuka,x.hargaKini].forEach(function(v){if(v){lo=Math.min(lo,v);hi=Math.max(hi,v)}})});
var pad=(hi-lo)*0.08||1;lo-=pad;hi+=pad;
var L=6,R=64,Tp=8,B=18,pw=W-L-R,ph=H-Tp-B;
function Y(v){return Tp+(hi-v)/(hi-lo)*ph}
x.strokeStyle='#2C2C2E';x.fillStyle='#AEAEB2';x.font='10px Geist Mono,monospace';
for(var i=0;i<=4;i++){var v=lo+(hi-lo)*i/4,y=Y(v);x.beginPath();x.moveTo(L,y);x.lineTo(L+pw,y);x.stroke();x.fillText(n(v,0),L+pw+4,y+3)}
var langkah=pw/cs.length,lebar=Math.max(1,Math.min(7,langkah*0.62));
cs.forEach(function(c,i){var cx=L+langkah*i+langkah/2,naik=c.tutup>=c.buka;
x.strokeStyle=naik?'#30D158':'#FF453A';x.fillStyle=x.strokeStyle;
x.beginPath();x.moveTo(cx,Y(c.tinggi));x.lineTo(cx,Y(c.rendah));x.stroke();
var y1=Y(Math.max(c.buka,c.tutup)),y2=Y(Math.min(c.buka,c.tutup));
x.fillRect(cx-lebar/2,y1,lebar,Math.max(1,y2-y1))});
function garis(v,warna,label,putus){if(!v)return;var luar=v<lo||v>hi;var y=luar?(v<lo?Tp+ph-2:Tp+2):Y(v);x.strokeStyle=warna;x.fillStyle=warna;
x.setLineDash(putus?[5,4]:[]);x.beginPath();x.moveTo(L,y);x.lineTo(L+pw,y);x.stroke();x.setLineDash([]);
x.fillText(label+' '+n(v,1)+(luar?(v<lo?' ▼':' ▲'):''),L+4,luar?(v<lo?y-3:y+11):y-3)}
d.posisi.forEach(function(x,i){garis(x.hargaBuka,'#D6B25E','MASUK '+(i+1),true);garis(x.tp,'#30D158','TP '+(i+1),true);garis(x.sl,'#FF453A','SL '+(i+1),true)});
garis(pos.hargaKini,'#FFFFFF','KINI',false);
var gUmur=g.diperbaruiPada?Date.now()-Date.parse(g.diperbaruiPada):0;
GK.textContent='Garis sampanye = harga masuk tiap posisi ('+d.posisi.map(function(x){return n(x.hargaBuka,1)}).join(' · ')+') · putih = harga kini '+n(pos.hargaKini,1)+' · profit total bergerak '+(totProfit>=0?'+':'')+n(totProfit)+' '+(d.akun?d.akun.mataUang:'')+(gUmur>180000?' · candle terakhir '+jam(g.diperbaruiPada)+' WIB, data langsung sedang pulih':'');}
var profitSebelum={};
function umurPosisi(iso){if(!iso)return'—';var t=Date.parse(iso);if(isNaN(t))return'—';var dtk=Math.max(0,Math.floor((Date.now()-t)/1000));if(dtk<60)return'baru saja';var mnt=Math.floor(dtk/60);if(mnt<60)return mnt+' menit';var jam2=Math.floor(mnt/60);if(jam2<24)return jam2+' jam '+(mnt%60)+' mnt';return Math.floor(jam2/24)+' hari '+(jam2%24)+' jam'}
function kartuPosisi(x,i,u){var arahWarna=x.arah==='SELL'?'#FF453A':'#30D158';var pf=x.profit;var panah=' ';if(pf!=null&&profitSebelum[x.id]!=null&&pf!==profitSebelum[x.id])panah=pf>profitSebelum[x.id]?'▲':'▼';if(pf!=null)profitSebelum[x.id]=pf;var pfWarna=pf==null?'#AEAEB2':(pf>=0?'#30D158':'#FF453A');
/* Anti-getar (Restu 12 Des 21.59): profit hijau lebar tetap,
   tabular-nums, rata kanan, slot panah selalu ada — digit
   berubah tidak menggeser tata letak. */
return '<div style="background:#1C1C1E;border:1px solid #3A3A3C;border-left:4px solid '+arahWarna+';border-radius:12px;padding:14px 16px;margin:12px 0 0;box-sizing:border-box">'
+'<div style="display:flex;justify-content:space-between;align-items:baseline;gap:10px;flex-wrap:nowrap"><b style="font-size:17px;min-width:0;white-space:nowrap">'+esc(x.simbol)+' <span style="color:'+arahWarna+'">'+esc(x.arah)+'</span> '+n(x.lot,2)+' lot</b>'
+'<b style="font-size:19px;color:'+pfWarna+';font-family:Geist Mono,monospace;display:inline-block;flex:0 0 auto;min-width:13.5ch;text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums lining-nums;font-feature-settings:\\'tnum\\' 1,\\'lnum\\' 1">'+(x.tickBasi?'— basi':(pf>=0?'+':'')+n(pf)+' '+esc(u)+' <span style="display:inline-block;width:1.2ch;text-align:center">'+panah+'</span>')+'</b></div>'
+'<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px 14px;margin-top:12px;font-family:Geist Mono,monospace;font-variant-numeric:tabular-nums lining-nums;font-feature-settings:\\'tnum\\' 1,\\'lnum\\' 1">'
+'<div style="min-width:0"><span style="display:block;color:#AEAEB2;font-size:11px;letter-spacing:.06em;text-transform:uppercase;margin-bottom:2px">Harga masuk</span><br><b>'+n(x.hargaBuka,1)+'</b></div>'
+'<div style="min-width:0"><span style="display:block;color:#AEAEB2;font-size:11px;letter-spacing:.06em;text-transform:uppercase;margin-bottom:2px">Harga kini</span><br><b>'+n(x.hargaKini,1)+(x.tickBasi?' (basi)':'')+'</b></div>'
+'<div style="min-width:0"><span style="display:block;color:#AEAEB2;font-size:11px;letter-spacing:.06em;text-transform:uppercase;margin-bottom:2px">TP / SL</span><br><b>'+(x.tp?n(x.tp,1):'—')+' / '+(x.sl?n(x.sl,1):'—')+'</b></div>'
+'<div style="min-width:0"><span style="display:block;color:#AEAEB2;font-size:11px;letter-spacing:.06em;text-transform:uppercase;margin-bottom:2px">Umur posisi</span><br><b>'+umurPosisi(x.waktu)+'</b></div>'
+'<div style="min-width:0"><span style="display:block;color:#AEAEB2;font-size:11px;letter-spacing:.06em;text-transform:uppercase;margin-bottom:2px">Swap</span><br><b>'+n(x.swap)+'</b></div>'
+'<div style="min-width:0"><span style="display:block;color:#AEAEB2;font-size:11px;letter-spacing:.06em;text-transform:uppercase;margin-bottom:2px">ID posisi</span><br><b>'+esc(x.id)+'</b></div>'
+'</div></div>'}
var gambarTimer=null,gambarMenunggu=null,grafikTerakhir=0;
function gambar(d){/* Koalesi: SSE+poll bisa memanggil 6x/dtk;
   gambar ulang penuh secepat itu membuat HP tersendat dan
   gerak terasa mati. Maks 5x/dtk, frame terakhir selalu tampil.
   Pagar urutan: poll yang berangkat lebih dulu tetapi tiba
   belakangan tidak boleh menimpa frame SSE yang lebih baru
   (PnL mundur/belum sesuai). */
var acuan=gambarMenunggu||dataTerakhir;
if(acuan&&d.diperbaruiPada&&acuan.diperbaruiPada&&d.diperbaruiPada<acuan.diperbaruiPada)return;
gambarMenunggu=d;if(gambarTimer)return;
gambarTimer=setTimeout(function(){gambarTimer=null;var x=gambarMenunggu;gambarMenunggu=null;if(x)gambarMentah(x)},200)}
function gambarMentah(d){dataTerakhir=d;diambilPada=Date.now();var hidup=d.status==='terhubung'||d.status==='jeda unduh riwayat';
L.textContent=hidup?'TERHUBUNG':d.status.toUpperCase();L.className='lencana '+(hidup?'hidup':'mati');
tulisPesan();
if(!d.akun&&!d.posisi.length){GW.style.display='none';A.innerHTML='';T.innerHTML='<p class="kosong">Belum ada bacaan akun — '+(d.status==='galat'?'bacaan galat':'sedang menyambung')+', angka tidak dikarang.</p>';return}
var a=d.akun||{},u=a.mataUang||'';
var infoTua=d.infoUmurDetik!=null&&d.infoUmurDetik>120;
var ekLokal=d.ekuitasLokal!=null&&(infoTua||d.infoTertahan);var ekHitung=ekLokal&&a.saldo!=null&&d.pnlJalan!=null?Number(a.saldo)+Number(a.kredit||0)+Number(d.pnlJalan):d.ekuitasLokal;var tickUmur=d.tickUmurDetik==null?null:d.tickUmurDetik+Math.max(0,Math.round((Date.now()-diambilPada)/1000));
/* Warna ekuitas ala MT5 (perintah Restu 12 Des 18.18): naik biru,
   turun merah, diam kembali netral. Hanya angka ekuitas. */
var ekKini=ekLokal?ekHitung:a.ekuitas;
if(ekKini!=null&&!isNaN(ekKini)){ekKini=Number(ekKini);
if(ekuitasSebelum!=null&&ekKini!==ekuitasSebelum){ekuitasArah=ekKini>ekuitasSebelum?1:-1;ekuitasArahPada=Date.now()}
ekuitasSebelum=ekKini}
var ekWarna=ekuitasArah&&Date.now()-ekuitasArahPada<2500?(ekuitasArah>0?'#0A84FF':'#FF453A'):null;
var ekPanah=ekWarna?(ekuitasArah>0?' ▲':' ▼'):'  ';
A.innerHTML=kotak('Saldo',n(a.saldo)+' '+u,'kredit bonus '+n(a.kredit)+(infoTua?' · bacaan terakhir '+jam(d.infoPada)+' WIB':''))
+kotak('Ekuitas',n(ekKini)+' '+u+ekPanah,ekLokal?'hitungan lokal saldo+kredit+PnL jalan '+n(d.pnlJalan):infoTua?'bacaan terakhir, umur '+Math.round(d.infoUmurDetik/60)+' menit':'berubah '+jam(d.ekuitasBerubahPada),ekWarna)
+kotak('Margin',n(a.margin)+' '+u,'bebas '+n(ekLokal&&a.margin!=null?ekHitung-a.margin:a.marginBebas)+(ekLokal?' (hitungan lokal)':''))+kotak('Posisi hidup',String(d.posisi.length),'data langsung'+(d.posisiHantu?' · '+d.posisiHantu+' kandidat hantu disembunyikan, hitungan belum lengkap':''));
if(!d.posisi.length){GW.style.display='none';T.innerHTML=(a.margin>0
?'<p class="kosong">Margin '+n(a.margin)+' '+u+' hidup, tetapi hitungan riwayat deal kosong. Selisih ini belum bersih — posisi tidak dikarang.</p>'
:'<p class="kosong">Tidak ada posisi hidup terbaca dari broker.</p>');return}
var idHidup={};d.posisi.forEach(function(x){idHidup[x.id]=1});Object.keys(profitSebelum).forEach(function(id){if(!idHidup[id])delete profitSebelum[id]});
var basiAda=infoTua||d.posisi.some(function(x){return x.tickBasi});
T.innerHTML=(basiAda?'<p style="margin:12px 0 0;padding:10px 12px;border:1px solid #FF9F0A;border-radius:10px;color:#FF9F0A;font-weight:700">⚠ DATA BASI — angka terakhir yang terbaca, jangan entry dari harga ini.</p>':'')+'<p class="sub" style="margin:12px 0 0">Posisi hidup per kartu — muncul saat dibuat, hilang saat ditutup ('+d.posisi.length+')</p>'+d.posisi.map(function(x,i){return kartuPosisi(x,i,u)}).join('');
/* Canvas 90 candle maks ~1x/dtk; angka kartu/ekuitas tetap
   bergerak tiap gambar, grafik tidak menyendat HP. */
if(Date.now()-grafikTerakhir>=900){grafikTerakhir=Date.now();gambarGrafik(d)}}
function tulisPesan(){var d=dataTerakhir;if(!d)return;
var umur=d.umurDetik==null?null:d.umurDetik+Math.max(0,Math.round((Date.now()-diambilPada)/1000));
P.textContent=d.pesan
+(umur!=null?' Diperbarui '+jam(d.diperbaruiPada)+' WIB. Panel bergerak sendiri.':'')}
var memuat=false;
/* Anti-macet (Restu 12 Des 22.11, panel stuck MEMUAT): fetch lama
   tanpa timeout — sekali menggantung, memuat terkunci selamanya
   dan tombol refresh ikut terblokir. Sekarang fetch dibatalkan
   sesudah 8 dtk dan interval mencoba lagi; data awal tertanam
   di halaman (diganti server) jadi panel tidak pernah kosong
   menunggu putaran pertama. */
function muat(paksa){if(memuat||(document.hidden&&!paksa))return;memuat=true;var rb=document.getElementById('akunMt5Refresh');if(paksa&&rb){rb.disabled=true;rb.textContent='Memuat…'}
var batal=('AbortController' in window)?new AbortController():null;
var pewaktu=batal?setTimeout(function(){batal.abort()},8000):null;
fetch('/api/pemilik/akun-mt5',{headers:{accept:'application/json'},cache:'no-store',signal:batal?batal.signal:undefined})
.then(function(r){return r.json()}).then(gambar)
.catch(function(){if(!dataTerakhir)P.textContent='Panel gagal membaca server, mencoba lagi sendiri…'})
.then(function(){if(pewaktu)clearTimeout(pewaktu);memuat=false;var rb=document.getElementById('akunMt5Refresh');if(rb){rb.disabled=false;rb.textContent='↻ Refresh posisi'}})}
var tombolRefresh=document.getElementById('akunMt5Refresh');if(tombolRefresh)tombolRefresh.onclick=function(){muat(true)};
try{var dataAwal=__DATA_AWAL_AKUN_MT5__;if(dataAwal)gambar(dataAwal)}catch(e){}
muat();setInterval(muat,1000);setInterval(tulisPesan,1000);
try{var es=new EventSource('/api/pemilik/akun-mt5/hidup');
es.onmessage=function(ev){try{gambar(JSON.parse(ev.data))}catch(e){}}}catch(e){}})();
</script>`;
/* Penjaga sintaks skrip panel (Restu 12 Des 23.15, gerak mati
   harus refresh + warna ekuitas mati): skrip panel hidup di
   dalam template literal server — \' di sana runtuh jadi '
   saat terkirim, dan satu 'tnum' telanjang di dalam string
   mematikan SELURUH skrip panel diam-diam (server tetap
   menggambar HTML awal, jadi panel tampil tetapi tidak pernah
   bergerak). Di dalam template ini kutip tunggal di dalam
   string JS wajib ditulis \\'. Kompilasi-saja di sini membuat
   kesalahan kelas ini berteriak di log sejak server naik. */
try {
  const awalSkrip = PANEL_AKUN_MT5.indexOf('<script>') + 8;
  const akhirSkrip = PANEL_AKUN_MT5.indexOf('</script>');
  new Function(PANEL_AKUN_MT5.slice(awalSkrip, akhirSkrip));
} catch (e) {
  console.error('[panel-akun-mt5] SKRIP PANEL RUSAK, gerak akan mati: ' + e.message);
  pushDiag('skrip panel akun MT5 rusak sintaks: ' + e.message);
}
/* Sisipkan panel ke halaman /pemilik tanpa mengubah bot-kertas.js:
   bungkus res.end khusus rute itu untuk pemilik, tempel sebelum
   </main>. Tamu/tanpa sesi tidak pernah sampai sini (404/401 di
   gerbang), dan isi panel sendiri hanya dari rute pemilik. */
/* Formatter angka awal panel MT5 dibuat sekali per desimal
   (20 Des 2026 11.12): nS di bawah dulu membangun formatter Intl
   baru tiap angka pada tiap muat /pemilik. Desimal tak sah atau
   Intl tidak ada tetap jalur lama persis. */
const fmtCacheAwalMt5 = {};
function sisipPanelAkunMt5(req, res, url) {
  if (url.pathname !== '/pemilik' || req.method !== 'GET' || sessionRole(req) !== 'pemilik') return;
  nyalakanAkunMt5().catch(() => {}); /* poll bangun sebelum halaman terkirim */
  const writeHeadAsli = res.writeHead.bind(res);
  let encodingAsal = '';
  res.writeHead = function (status, headers) {
    if (headers) { const h = Object.assign({}, headers);
      encodingAsal = String(h['Content-Encoding'] || h['content-encoding'] || '').toLowerCase();
      delete h['Content-Length']; delete h['content-length'];
      /* Badan akan dibuka + disisipi panel lalu dikirim polos:
         label kompresi WAJIB dicabut, kalau tidak browser mencoba
         membuka HTML polos sebagai brotli/gzip = halaman blank
         (bug 15 Des 2026 sesudah kirimHtml brotli). */
      delete h['Content-Encoding']; delete h['content-encoding'];
      return writeHeadAsli(status, h); }
    return writeHeadAsli(status);
  };
  const endAsli = res.end.bind(res);
  res.end = function (chunk, enc, cb) {
    try {
      if (chunk && res.statusCode === 200) {
        let badan = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), 'utf8');
        if (encodingAsal === 'br') badan = zlib.brotliDecompressSync(badan);
        else if (encodingAsal === 'gzip') badan = zlib.gunzipSync(badan);
        let html = badan.toString('utf8');
        chunk = badan;
        if (!html.includes('panelAkunMt5')) {
          /* Panel di ATAS (perintah Restu 15.07): di bawah kepala
             halaman, sebelum grid kartu bot kertas.
             Isi awal digambar SERVER (Restu 12 Des 22.37, panel
             masih kosong di HP sesudah data tertanam): angka dan
             kartu posisi sudah ada di HTML pertama, jadi panel
             tidak pernah kosong walau JS/fetch/SSE di HP macet;
             JS lalu menggambar ulang hidup di atasnya. Semua
             replace memakai fungsi pengganti agar pola $ di data
             tidak pernah merusak sisipan. */
          const d = muatanAkunMt5();
          const escS = (s) => String(s == null ? '' : s).replace(/[&<>"']/g,
            (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
          const nS = (v, des) => {
            if (v == null || isNaN(v)) return '—';
            const dS = des == null ? 2 : des;
            if (typeof Intl !== 'undefined' && Intl.NumberFormat &&
                typeof dS === 'number' && Number.isFinite(dS) &&
                Math.floor(dS) === dS && dS >= 0 && dS <= 20) {
              if (!fmtCacheAwalMt5[dS]) fmtCacheAwalMt5[dS] = new Intl.NumberFormat('id-ID',
                { minimumFractionDigits: dS, maximumFractionDigits: dS });
              return fmtCacheAwalMt5[dS].format(Number(v));
            }
            return Number(v).toLocaleString('id-ID', { minimumFractionDigits: dS, maximumFractionDigits: dS });
          };
          const a = d.akun || {}, u = a.mataUang || '';
          const kotakS = (l, v, s) => '<div><span>' + escS(l) + '</span><b style="font-variant-numeric:tabular-nums;white-space:nowrap">'
            + escS(v) + '</b>' + (s ? '<small>' + escS(s) + '</small>' : '') + '</div>';
          const angkaAwal = (d.akun || d.posisi.length)
            ? kotakS('Saldo', nS(a.saldo) + ' ' + u, 'kredit bonus ' + nS(a.kredit))
              + kotakS('Ekuitas', nS(a.ekuitas) + ' ' + u, '')
              + kotakS('Margin', nS(a.margin) + ' ' + u, 'bebas ' + nS(a.marginBebas))
              + kotakS('Posisi hidup', String(d.posisi.length), 'data langsung')
            : '';
          const posisiAwal = d.posisi.length
            ? '<p class="sub" style="margin:12px 0 0">Posisi hidup per kartu — muncul saat dibuat, hilang saat ditutup ('
              + d.posisi.length + ')</p>' + d.posisi.map((x) => {
                const warna = x.arah === 'SELL' ? '#FF453A' : '#30D158';
                const pfWarna = x.profit == null ? '#AEAEB2' : (x.profit >= 0 ? '#30D158' : '#FF453A');
                return '<div style="background:#1C1C1E;border:1px solid #3A3A3C;border-left:4px solid ' + warna
                  + ';border-radius:12px;padding:14px 16px;margin:12px 0 0;box-sizing:border-box">'
                  + '<div style="display:flex;justify-content:space-between;align-items:baseline;gap:10px;flex-wrap:nowrap">'
                  + '<b style="font-size:17px;white-space:nowrap">' + escS(x.simbol) + ' <span style="color:' + warna + '">'
                  + escS(x.arah) + '</span> ' + nS(x.lot) + ' lot</b>'
                  + '<b style="font-size:19px;color:' + pfWarna + ';font-family:Geist Mono,monospace;min-width:13.5ch;text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums">'
                  + (x.profit >= 0 ? '+' : '') + nS(x.profit) + ' ' + escS(u) + '</b></div>'
                  + '<div style="margin-top:8px;font-family:Geist Mono,monospace;font-variant-numeric:tabular-nums">Masuk '
                  + nS(x.hargaBuka, 1) + ' · Kini ' + nS(x.hargaKini, 1) + ' · ID ' + escS(x.id) + '</div></div>';
              }).join('')
            : '<p class="kosong">Belum ada bacaan posisi dari broker saat halaman dibuka — panel mencoba lagi sendiri.</p>';
          const panel = PANEL_AKUN_MT5
            .replace('__LENCANA_AWAL__', () => escS(d.status === 'terhubung' ? 'TERHUBUNG' : String(d.status || 'MEMUAT').toUpperCase()))
            .replace('__PESAN_AWAL__', () => escS(d.pesan || 'Membaca akun…'))
            .replace('__ANGKA_AWAL__', () => angkaAwal)
            .replace('__POSISI_AWAL__', () => posisiAwal)
            .replace('__DATA_AWAL_AKUN_MT5__', () => JSON.stringify(d).replace(/</g, '\\u003c'));
          if (html.includes('<div id="isi">')) html = html.replace('<div id="isi">', () => panel + '<div id="isi">');
          else if (html.includes('</main>')) html = html.replace('</main>', () => panel + '</main>');
          chunk = Buffer.from(html, 'utf8');
          if (!res.headersSent) res.setHeader('Content-Length', chunk.length);
        }
      }
    } catch (_) {}
    return endAsli(chunk, enc, cb);
  };
}

/* Sambungan biquote dengan pagar penuh (11 Des 2026). Celah lama: handler
   onreconnected async tanpa catch (invoke gagal = unhandledRejection yang
   bisa menjatuhkan proses), dan onclose tidak ditangani — reconnect
   otomatis SignalR menyerah sesudah ±42 detik lalu harga mati selamanya
   sampai deploy berikut. Sekarang: satu sambungan saja (single-flight),
   semua jalur gagal — handshake, berlangganan, berlangganan ulang, tutup
   — bermuara ke satu penjadwal reconnect backoff 2→60 detik + jitter,
   hitungan percobaan direset hanya sesudah berlangganan terbukti berhasil.
   Error tetap masuk log + diag apa adanya. */
let biquoteConn = null;
let biquoteTimer = null;
let biquoteAttempt = 0;

function scheduleBiquote(reason) {
  if (biquoteTimer) return; // single-flight: satu jadwal saja
  biquoteAttempt += 1;
  const delay = Math.min(60000, 2000 * 2 ** Math.min(biquoteAttempt - 1, 5))
    + Math.floor(Math.random() * 1000);
  const why = String(reason || 'terputus').slice(0, 160);
  console.error('[biquote] putus (' + why + '), coba lagi dalam ' + Math.round(delay / 1000) + ' dtk, percobaan ke-' + biquoteAttempt);
  pushDiag('biquote putus (' + why + '), coba lagi ' + Math.round(delay / 1000) + ' dtk ke-' + biquoteAttempt);
  biquoteTimer = setTimeout(() => {
    biquoteTimer = null;
    connectBiquote().catch((err) => scheduleBiquote(err && err.message || err));
  }, delay);
}

async function connectBiquote() {
  if (biquoteConn) return;
  let connection = null;
  try {
    const signalR = require('@microsoft/signalr');
    connection = new signalR.HubConnectionBuilder().withUrl('https://biquote.io/hubs/tick').withAutomaticReconnect().build();
    biquoteConn = connection;
    connection.on('ReceiveTick', tick => {
      if (!tick) return;
      acceptPrice({symbol:tick.symbol,bid:tick.bid,ask:tick.ask,timestamp:tick.timestamp,source:'biquote MT5'});
    });
    connection.onreconnecting((err) => {
      pushDiag('biquote menyambung ulang otomatis: ' + String(err && err.message || err || '').slice(0, 160));
    });
    connection.onreconnected(async () => {
      try {
        await connection.invoke('Subscribe', [SYMBOL]);
        biquoteAttempt = 0;
        pushDiag('biquote tersambung ulang + berlangganan ulang');
      } catch (err) {
        /* Tersambung tanpa langganan = tidak akan ada tick; tutup dan
           serahkan ke penjadwal backoff, jangan jadi rejection liar. */
        if (biquoteConn === connection) biquoteConn = null;
        scheduleBiquote('berlangganan ulang gagal: ' + (err && err.message || err));
        connection.stop().catch(() => {});
      }
    });
    connection.onclose((err) => {
      if (biquoteConn && biquoteConn !== connection) return; // sambungan lama, sudah diganti
      biquoteConn = null;
      scheduleBiquote(err && err.message || 'sambungan ditutup');
    });
    await connection.start();
    await connection.invoke('Subscribe', [SYMBOL]);
    biquoteAttempt = 0;
    pushDiag('biquote subscribed');
  } catch (err) {
    if (biquoteConn === connection) biquoteConn = null;
    scheduleBiquote('handshake/berlangganan gagal: ' + (err && err.message || err));
    if (connection) connection.stop().catch(() => {});
  }
}

function connectMetaApi() {
  if (!configured) return;
  /* RAK 28i: tidak menyambung saat boot. Penjaga 10 detik yang
     memutuskan cadangan perlu atau tidak dari kesegaran tick utama. */
  const t = setInterval(jagaMetaApiCadangan, 10000);
  if (t.unref) t.unref();
}

function connectMetaApiSocket() {
  if (!configured || connecting || socket) return; // single-flight
  connecting = true;
  setStatus('menyambung', 'Menyambung…', null);

  const clientId = `terminal-xau-render-${crypto.randomUUID()}`;
  const s = ioClient(METAAPI_HOST, {
    path: '/ws',
    reconnection: false, // reconnect diatur sendiri dengan backoff
    timeout: 20000,
    transports: ['websocket', 'polling'],
    query: {
      'auth-token': METAAPI_TOKEN,
      clientId,
      protocol: 3,
    },
    // TANPA header kustom: header kustom memicu CORS preflight yang ditolak MetaApi.
  });
  socket = s;

  const diag = (x) => { state.diag.push(new Date().toISOString()+' '+x); if (state.diag.length>20) state.diag.shift(); broadcast(); };
  let subscribed = false;
  const subscribe = (instanceIndex) => {
    if (subscribed) return; subscribed = true;
    diag('subscribe instanceIndex='+instanceIndex);
    s.emit('request', { accountId: METAAPI_ACCOUNT_ID, type: 'synchronize', requestId: crypto.randomUUID(), application: 'MetaApi', instanceIndex });
    const subs = [{ type: 'quotes' }];
    s.emit('request', { accountId: METAAPI_ACCOUNT_ID, type: 'subscribeToMarketData', requestId: crypto.randomUUID(), application: 'MetaApi', instanceIndex, symbol: SYMBOL, subscriptions: subs });
    const refresh = setInterval(() => {
      s.emit('request', { accountId: METAAPI_ACCOUNT_ID, type: 'refreshMarketDataSubscriptions', requestId: crypto.randomUUID(), application: 'MetaApi', instanceIndex, subscriptions: [{ symbol: SYMBOL, subscriptions: subs }] });
    }, 10000);
    if (refresh.unref) refresh.unref();
    s.on('disconnect', () => clearInterval(refresh));
  };
  s.on('connect', () => {
    connecting = false;
    state.connectedAt = new Date().toISOString();
    state.reconnectAttempt = 0;
    setStatus('tersambung', 'Tersambung, data langsung…', null);
    diag('connect');
    s.emit('request', { accountId: METAAPI_ACCOUNT_ID, type: 'subscribe', requestId: crypto.randomUUID(), application: 'MetaApi', sessionId: crypto.randomBytes(16).toString('hex') });
    setTimeout(() => subscribe(0), 5000);
  });
  s.on('response', (d) => diag('response ' + JSON.stringify(d).slice(0,200)));
  s.on('synchronization', (raw) => {
    if (!raw) return;
    let data = raw;
    if (typeof raw === 'string') { try { data = JSON.parse(raw); } catch (_) { return; } }
    diag('sync ' + data.type + ' instance=' + data.instanceIndex + ' prices=' + (Array.isArray(data.prices)?data.prices.length:'-'));
    if (data.type === 'authenticated') subscribe(data.instanceIndex || 0);
    if (data.type === 'prices' && Array.isArray(data.prices)) {
      for (const price of data.prices) acceptPrice(price);
    }
    if (data.type === 'ticks' && Array.isArray(data.ticks)) {
      for (const tick of data.ticks) acceptPrice({ symbol: SYMBOL, ...tick });
    }
  });

  s.on('processingError', (err) => {
    const msg = (err && (err.message || err.error)) || 'processingError';
    state.diag.push('processingError '+JSON.stringify(err).slice(0,300)); setStatus('gagal', 'Sambungan menolak permintaan.', String(msg));
  });

  const onDown = (reason) => {
    if (socket === s) socket = null;
    connecting = false;
    try { s.close(); } catch (_) {}
    scheduleReconnect(String(reason || 'terputus'));
  };
  const watchdog = setInterval(() => {
    const last = state.tick ? Date.parse(state.tick.receivedAt) : Date.parse(state.connectedAt || 0);
    if (Date.now() - last > 30000) { clearInterval(watchdog); onDown('tick berhenti'); }
  }, 3000);
  if (watchdog.unref) watchdog.unref();
  s.on('disconnect', () => clearInterval(watchdog));
  s.on('disconnect', onDown);
  s.on('connect_error', (err) => onDown((err && err.message) || 'connect_error'));
  s.on('error', (err) => onDown((err && err.message) || 'error'));
}

/* RAK 07 — FUTURES/EVAA (proxy OKX + Gate) */
/* ===== Proxy Futures OKX same-origin =====
   HP Restu gagal mengambil data segar langsung dari OKX (jaringan/CORS/geo
   di sisi HP rawan), jadi halaman mengambil dari server sendiri dan server
   yang bicara ke OKX. Cache sangat singkat + dedupe permintaan bersamaan
   agar tidak membanjiri OKX. Data tidak dikarang: gagal = error jujur,
   atau cache lama ditandai stale dengan waktu ambil aslinya. */
const FUT_INSTS = ['BTC-USDT-SWAP', 'ETH-USDT-SWAP', 'SOL-USDT-SWAP', 'DOGE-USDT-SWAP', 'HYPE-USDT-SWAP'];
const FUT_BARS = { '1m': 1, '5m': 1, '15m': 1, '30m': 1, '1H': 1, '1D': 1 }; /* 30m/1D untuk grafik utama */
const futCache = new Map(); // key -> {at, payload}
const futInflight = new Map(); // key -> Promise

function okxGetJson(pathname) {
  return new Promise((resolve, reject) => {
    const req = https.get({
      hostname: 'www.okx.com',
      path: pathname,
      headers: { 'User-Agent': 'Mozilla/5.0 (Terminal XAU)', Accept: 'application/json' },
      timeout: 6000,
    }, (up) => {
      let body = '';
      up.setEncoding('utf8');
      up.on('data', (chunk) => { body += chunk; if (body.length > 2_000_000) req.destroy(new Error('respons terlalu besar')); });
      up.on('end', () => {
        if (up.statusCode !== 200) return reject(new Error('OKX HTTP ' + up.statusCode));
        try { resolve(JSON.parse(body)); } catch (_) { reject(new Error('OKX JSON rusak')); }
      });
    });
    req.on('timeout', () => req.destroy(new Error('OKX timeout')));
    req.on('error', reject);
  });
}

function futProxy(key, ttlMs, loader) {
  const hit = futCache.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return Promise.resolve(hit.payload);
  if (futInflight.has(key)) return futInflight.get(key);
  const job = loader()
    .then((payload) => {
      futCache.set(key, { at: Date.now(), payload });
      return payload;
    })
    .catch((err) => {
      const stale = futCache.get(key);
      if (stale) return { ...stale.payload, stale: true, staleReason: String(err && err.message || err).slice(0, 120) };
      throw err;
    })
    .finally(() => futInflight.delete(key));
  futInflight.set(key, job);
  return job;
}

function futTickers() {
  return futProxy('tickers', 1500, async () => {
    const rows = await Promise.all(FUT_INSTS.map(async (inst) => {
      const [j, mark] = await Promise.all([
        okxGetJson('/api/v5/market/ticker?instId=' + encodeURIComponent(inst)),
        /* RAK 25: mark price resmi OKX untuk PnL simulasi/manual.
           Gagalnya tidak membunuh ticker; halaman jatuh ke harga
           terakhir dengan label yang berbeda, tidak pernah menyamar. */
        okxGetJson('/api/v5/public/mark-price?instType=SWAP&instId=' + encodeURIComponent(inst)).catch(() => null),
      ]);
      const d = j && Array.isArray(j.data) && j.data[0];
      if (!d || !Number.isFinite(Number(d.last))) throw new Error('ticker kosong ' + inst);
      const m = mark && Array.isArray(mark.data) && mark.data[0];
      if (m && Number.isFinite(Number(m.markPx)) && Number(m.markPx) > 0) {
        d.markPx = m.markPx;
        d.markTs = m.ts;
      }
      return d;
    }));
    return { ok: true, source: 'OKX Perp via server', fetchedAt: new Date().toISOString(), data: rows };
  });
}

function futCandles(inst, bar) {
  return futProxy('candles:' + inst + ':' + bar, 10000, async () => {
    const j = await okxGetJson('/api/v5/market/candles?instId=' + encodeURIComponent(inst) + '&bar=' + encodeURIComponent(bar) + '&limit=300');
    const rows = j && j.data;
    if (!Array.isArray(rows) || rows.length < 2) throw new Error('candle kosong ' + inst);
    return { ok: true, source: 'OKX Perp via server', fetchedAt: new Date().toISOString(), instId: inst, bar, data: rows };
  });
}

/* ===== Proxy EVAA Gate.io same-origin =====
   Posisi Futures Restu ada di Gate (EVAAUSDT Perp), jadi harga pemeriksa
   posisinya wajib dari Gate sendiri — mark price Gate yang menentukan
   PnL/likuidasi di sana, bukan bursa lain. API publik resmi Gate v4,
   tanpa kunci, hanya baca. Whitelist kontrak tunggal + timeframe,
   cache singkat + dedupe lewat futProxy yang sama, error jujur atau
   cache lama ditandai stale. Jalur terpisah dari OKX: 5 koin lama dan
   indeksnya tidak tersentuh. */
const EVAA_BARS = { '1m': '1m', '5m': '5m', '15m': '15m', '30m': '30m', '1H': '1h', '1D': '1d' };

function gateGetJson(pathname) {
  return new Promise((resolve, reject) => {
    const req = https.get({
      hostname: 'api.gateio.ws',
      path: pathname,
      headers: { 'User-Agent': 'Mozilla/5.0 (Terminal XAU)', Accept: 'application/json' },
      timeout: 6000,
    }, (up) => {
      let body = '';
      up.setEncoding('utf8');
      up.on('data', (chunk) => { body += chunk; if (body.length > 2_000_000) req.destroy(new Error('respons terlalu besar')); });
      up.on('end', () => {
        if (up.statusCode !== 200) return reject(new Error('Gate HTTP ' + up.statusCode));
        try { resolve(JSON.parse(body)); } catch (_) { reject(new Error('Gate JSON rusak')); }
      });
    });
    /* Batas keras: timeout soket tidak selalu menyala selagi sambungan
       belum terbentuk (terbukti menggantung >10 dtk saat uji lokal). */
    const deadline = setTimeout(() => req.destroy(new Error('Gate timeout')), 8000);
    req.on('close', () => clearTimeout(deadline));
    req.on('timeout', () => req.destroy(new Error('Gate timeout')));
    req.on('error', reject);
  });
}

function evaaTicker() {
  return futProxy('evaa:ticker', 1500, async () => {
    const j = await gateGetJson('/api/v4/futures/usdt/tickers?contract=EVAA_USDT');
    const d = Array.isArray(j) && j[0];
    if (!d || d.contract !== 'EVAA_USDT' || !Number.isFinite(Number(d.last)) || !Number.isFinite(Number(d.mark_price))) {
      throw new Error('ticker EVAA kosong');
    }
    /* Dinormalkan ke nama field yang sama dengan ticker OKX agar halaman
       memakai satu jalur render; markPx = mark price Gate asli. */
    return {
      ok: true,
      source: 'Gate.io Perp via server',
      fetchedAt: new Date().toISOString(),
      data: {
        instId: 'EVAA_USDT',
        last: d.last,
        markPx: d.mark_price,
        indexPx: d.index_price,
        bidPx: d.highest_bid,
        askPx: d.lowest_ask,
        high24h: d.high_24h,
        low24h: d.low_24h,
        changePct: d.change_percentage,
        fundingRate: d.funding_rate,
        ts: d.cur_time,
      },
    };
  });
}

function evaaCandles(bar) {
  return futProxy('evaa:candles:' + bar, 10000, async () => {
    const j = await gateGetJson('/api/v4/futures/usdt/candlesticks?contract=EVAA_USDT&interval=' + EVAA_BARS[bar] + '&limit=300');
    if (!Array.isArray(j) || j.length < 2) throw new Error('candle EVAA kosong');
    /* Gate: {t detik, o,h,l,c} menaik. Halaman membaca baris OKX
       [ts ms, o, h, l, c] menurun lalu membaliknya — samakan bentuknya. */
    const rows = j
      .filter((c) => c && Number.isFinite(Number(c.t)) && Number.isFinite(Number(c.c)))
      .map((c) => [String(Number(c.t) * 1000), c.o, c.h, c.l, c.c])
      .reverse();
    if (rows.length < 2) throw new Error('candle EVAA kosong');
    return { ok: true, source: 'Gate.io Perp via server', fetchedAt: new Date().toISOString(), instId: 'EVAA_USDT', bar, data: rows };
  });
}

/* RAK 27 — TEKANAN PASAR (server, 11 Des 2026)
   GET /api/tekanan: funding, open interest + perubahannya, long/short,
   dan tembok buku order untuk 6 koin yang sama dengan Futures —
   BTC/ETH/SOL/DOGE/HYPE dari OKX Perp, EVAA dari Gate. Hanya API
   publik resmi kedua bursa, alamat tetap, simbol dari daftar tetap
   (FUT_INSTS + EVAA_USDT); tidak ada alamat/simbol dari pengguna.
   Semua endpoint di bawah diverifikasi hidup dengan panggilan nyata
   11 Des 2026 sebelum dipakai (termasuk HYPE/DOGE untuk rubik per
   kontrak). Yang TIDAK ada dan karena itu tidak dipakai/dikarang:
   OKX long-short-position-ratio(-contract) untuk semua akun = 404
   (posisi long/short satu kontrak memang selalu sama besar; yang ada
   rasio AKUN per kontrak + rasio posisi pedagang besar 5% teratas),
   Gate order_book maks 300 level (500 dibalas TOO_BIG), riwayat OI
   OKX 5m maks 100 titik per panggilan (titik 24 jam diambil lewat
   parameter end, tetap data resmi 5 menitan).

   Tarikan MALAS, bukan polling abadi: bursa hanya ditanya saat ada
   yang membuka halaman, dan cache bersama membuat berapa pun
   pengguna = satu tarikan per bagian. Riwayat OI tidak butuh
   pengumpul sendiri karena OKX/Gate menyajikan riwayat resminya,
   jadi restart server tidak menghilangkan apa pun di rak ini.
   Batas laju resmi vs beban kita (paling rapat, saat halaman dibuka
   terus): OKX books-full 10 permintaan/2 dtk per IP — kita 5 per
   8 dtk; funding 10/2 dtk per IP+instrumen — kita 1 per menit;
   open-interest 20/2 dtk per IP+instrumen — kita 1 per 15 dtk;
   rubik 5/2 dtk — kita long/short 2 panggilan per 2 menit dan
   riwayat OI 2 per 3 menit per koin; instruments 20/2 dtk — kita
   1 per hari. Gate semua endpoint publik 200/10 dtk per endpoint
   per IP — kita paling rapat buku order 1 per 8 dtk. Jauh di bawah
   semuanya; gerbang 4 panggilan serentak menahan ledakan dingin
   (15 panggilan OKX serentak terbukti timeout dari VM, RAK 09), dan
   429/kode 50011 memicu mundur berlipat sambil menyajikan cache
   lama berlabel stale — tidak pernah menghajar bursa yang menolak.

   Kejujuran yang dibawa datanya sendiri: tiap bagian punya
   fetchedAt (ms) + stale sendiri; bagian yang gagal tanpa cache =
   null + alasannya di galat, koin lain tetap tampil. Tembok adalah
   snapshot buku order saat itu — order bisa ditarik/dipasang lagi
   kapan pun dan sebagian bisa pameran (spoofing), bukan janji
   harga berhenti di sana. Total/tembok dihitung dalam pita ±2% dari
   tengah buku; kedalaman persis yang diambil (level + harga
   terjauh + apakah pita terpotong) ikut dikirim, karena 5.000 level
   BTC hanya menjangkau ±1,6% sedangkan SOL/DOGE level jauhnya
   sampai harga sampah — pita membuat keenam koin sebanding tanpa
   menyembunyikan batasnya. Perubahan OI utama dalam JUMLAH KOIN
   (USD ikut bergerak hanya karena harga bergerak); persen USD dan
   waktu pembanding persisnya tetap disertakan. */
const TEK_TTL = { buku: 8000, oi: 15000, funding: 60000, longShort: 120000, riwayatOi: 180000, instrumen: 24 * 3600e3, gateTicker: 5000, gateKontrak: 60000, gateStats: 150000 };
const TEK_PITA_PCT = 2;      /* tembok/total dihitung ±2% dari tengah buku */
const TEK_GUGUS_PCT = 0.1;   /* lebar gugus tembok: level berdekatan digabung */
const tekCache = new Map();  // kunci -> {data, at, gagalSampai, gagalBerturut, galat}
const tekInflight = new Map();

/* Gerbang serentak: maks 4 panggilan bursa berjalan bersamaan,
   sisanya antre. Loader tidak boleh memanggil tekAmbil lain di
   dalamnya (bisa mengunci gerbang) — kebutuhan berurutan seperti
   nilai kontrak diambil SEBELUM bagian yang memakainya. */
let tekJalan = 0;
const tekAntre = [];
async function tekTerbatas(loader) {
  /* Yang antre menerima slot serahan di bawah, jadi tidak menghitung
     slot baru; hanya yang langsung jalan yang menambah hitungan. */
  if (tekJalan >= 4) await new Promise((r) => tekAntre.push(r));
  else tekJalan++;
  try { return await loader(); } finally {
    /* Slot diserahkan langsung ke antrean berikutnya supaya tidak
       ada celah yang direbut pemanggil baru. */
    const berikut = tekAntre.shift();
    if (berikut) berikut(); else tekJalan--;
  }
}

/* Satu bagian data: cache bersama + single-flight + mundur saat
   gagal. Tidak pernah melempar — hasilnya {data|null, fetchedAt,
   stale, galat} supaya satu bagian tersendat tidak membunuh
   halaman. Selama masa mundur bursa tidak ditanya lagi sama sekali:
   cache lama (bila ada) disajikan berlabel stale, tanpa cache
   bagiannya null dengan alasan terakhir. */
function tekAmbil(kunci, ttlMs, loader) {
  const kini = Date.now();
  const e = tekCache.get(kunci);
  if (e && e.data != null && kini - e.at < ttlMs) return Promise.resolve({ data: e.data, fetchedAt: e.at, stale: false, galat: null });
  if (tekInflight.has(kunci)) return tekInflight.get(kunci);
  if (e && kini < e.gagalSampai) {
    return Promise.resolve(e.data != null
      ? { data: e.data, fetchedAt: e.at, stale: true, galat: e.galat }
      : { data: null, fetchedAt: null, stale: false, galat: e.galat });
  }
  const job = tekTerbatas(loader)
    .then((data) => {
      const at = Date.now();
      tekCache.set(kunci, { data, at, gagalSampai: 0, gagalBerturut: 0, galat: null });
      return { data, fetchedAt: at, stale: false, galat: null };
    })
    .catch((err) => {
      const mentah = String(err && err.message || err).slice(0, 200);
      /* Rincian hulu hanya ke log (pola upstreamError RAK 14): yang
         keluar ke halaman cukup golongannya, bukan pesan proxy/
         pustaka. Pesan "kosong" buatan kita sendiri boleh lewat. */
      /* RAK 27c: loader boleh membawa pesan tetap buatannya sendiri
         (pesanPengguna, tanpa isi hulu) + mundur minimum/persis,
         mis. Retry-After Coinalyze atau penundaan jatah menit.
         Bursa lama tidak mengirim field ini, perilakunya utuh. */
      const pesan = err && typeof err.pesanPengguna === 'string' ? err.pesanPengguna.slice(0, 240)
        : /429|50011/.test(mentah) ? 'dibatasi laju bursa — menunggu sebelum mencoba lagi'
        : /timeout|timed out/i.test(mentah) ? 'bursa tidak menjawab tepat waktu'
        : /HTTP (\d{3})/.test(mentah) ? 'bursa membalas HTTP ' + mentah.match(/HTTP (\d{3})/)[1]
        : /kosong|tidak ada|rusak/.test(mentah) ? mentah.slice(0, 120)
        : 'sumber tersendat';
      const lama = tekCache.get(kunci) || { data: null, at: 0, gagalBerturut: 0 };
      const berturut = (lama.gagalBerturut || 0) + 1;
      /* Ditolak karena laju (HTTP 429 / kode OKX 50011) mundur jauh
         lebih lama daripada tersendat biasa, berlipat tiap gagal. */
      const kenaLaju = /429|50011/.test(mentah);
      const mundurBiasa = kenaLaju
        ? Math.min(240000, 20000 * 2 ** (berturut - 1))
        : Math.min(60000, 5000 * 2 ** (berturut - 1));
      const mundur = err && Number.isFinite(err.mundurPersisMs) && err.mundurPersisMs > 0
        ? err.mundurPersisMs
        : Math.max(mundurBiasa, err && Number.isFinite(err.mundurMinMs) ? err.mundurMinMs : 0);
      tekCache.set(kunci, { data: lama.data, at: lama.at, gagalSampai: Date.now() + mundur, gagalBerturut: berturut, galat: pesan });
      console.error('[tekanan]', kunci, mentah, '— mundur', Math.round(mundur / 1000) + 'dtk');
      return lama.data != null
        ? { data: lama.data, fetchedAt: lama.at, stale: true, galat: pesan }
        : { data: null, fetchedAt: null, stale: false, galat: pesan };
    })
    .finally(() => tekInflight.delete(kunci));
  tekInflight.set(kunci, job);
  return job;
}

const tekAngka = (x) => (x != null && x !== '' && Number.isFinite(Number(x)) ? Number(x) : null);
const tekBulat = (x, desimal) => (x == null || !Number.isFinite(x) ? null : Number(x.toFixed(desimal)));
function tekOkxData(j, label) {
  if (!j || String(j.code) !== '0' || !Array.isArray(j.data) || !j.data.length) {
    throw new Error(label + ' kosong' + (j && j.code && String(j.code) !== '0' ? ' (kode OKX ' + j.code + ')' : ''));
  }
  return j.data;
}
/* Bagian jadi untuk JSON: data + umur sendiri, atau null. */
function tekBagian(hasil, ubah) {
  if (!hasil || hasil.data == null) return null;
  const isi = ubah ? ubah(hasil.data) : hasil.data;
  if (isi == null) return null;
  const out = { ...isi, fetchedAt: hasil.fetchedAt, stale: Boolean(hasil.stale) };
  if (hasil.stale && hasil.galat) out.staleAlasan = hasil.galat;
  return out;
}
/* Perubahan OI vs titik riwayat terdekat ke sasaran. Titik bursa
   5 menitan, jadi selisih nyata bisa meleset beberapa menit dari
   nama rentangnya — waktu pembanding + selisih menit persisnya
   ikut dikirim, dan di luar toleransi hasilnya null, bukan tebakan. */
function tekPerubahanOi(kiniKoin, kiniUsd, kiniAt, titik, mundurMs, toleransiMs) {
  if (!Array.isArray(titik) || !titik.length || !(kiniKoin > 0)) return null;
  const sasaran = kiniAt - mundurMs;
  let best = null;
  for (const t of titik) if (!best || Math.abs(t.t - sasaran) < Math.abs(best.t - sasaran)) best = t;
  if (!best || Math.abs(best.t - sasaran) > toleransiMs || !(best.koin > 0)) return null;
  return {
    pctKoin: tekBulat((kiniKoin / best.koin - 1) * 100, 4),
    pctUsd: kiniUsd > 0 && best.usd > 0 ? tekBulat((kiniUsd / best.usd - 1) * 100, 4) : null,
    waktuPembanding: best.t,
    selisihMenit: tekBulat((kiniAt - best.t) / 60000, 1),
  };
}
function tekSemuaPerubahan(kiniKoin, kiniUsd, kiniAt, titik) {
  return {
    m5: tekPerubahanOi(kiniKoin, kiniUsd, kiniAt, titik, 5 * 60e3, 8 * 60e3),
    j1: tekPerubahanOi(kiniKoin, kiniUsd, kiniAt, titik, 3600e3, 12 * 60e3),
    j24: tekPerubahanOi(kiniKoin, kiniUsd, kiniAt, titik, 24 * 3600e3, 30 * 60e3),
  };
}

/* Ringkasan buku order dari level nyata [{harga, koin, order}]
   urut terbaik dulu. Tembok = level harga persis terbesar menurut
   nilai USD dalam pita; gugus = level berdekatan digabung per 0,1%
   karena tembok sungguhan sering tersebar di banyak tick (tick BTC
   OKX hanya 0,1 dolar). Keduanya hitungan dari snapshot yang sama,
   bukan data tambahan. */
function tekRingkasBuku(bids, asks, waktuBursa) {
  const bersih = (a) => a.filter((l) => l.harga > 0 && l.koin > 0);
  bids = bersih(bids); asks = bersih(asks);
  if (!bids.length || !asks.length) throw new Error('buku order kosong');
  const tengah = (bids[0].harga + asks[0].harga) / 2;
  const dalamPita = (a) => a.filter((l) => Math.abs(l.harga / tengah - 1) * 100 <= TEK_PITA_PCT);
  const sisi = (level) => {
    const pita = dalamPita(level);
    const tembok = pita.slice()
      .sort((a, b) => b.harga * b.koin - a.harga * a.koin).slice(0, 8)
      .map((l) => ({
        harga: l.harga, koin: tekBulat(l.koin, 8), usd: tekBulat(l.harga * l.koin, 2),
        jarakPct: tekBulat((l.harga / tengah - 1) * 100, 4),
        jumlahOrder: l.order != null ? l.order : null,
      }));
    const keranjang = new Map();
    for (const l of pita) {
      const i = Math.floor(((l.harga / tengah - 1) * 100) / TEK_GUGUS_PCT);
      const k = keranjang.get(i) || { i, koin: 0, usd: 0, level: 0 };
      k.koin += l.koin; k.usd += l.harga * l.koin; k.level++;
      keranjang.set(i, k);
    }
    const gugus = [...keranjang.values()].sort((a, b) => b.usd - a.usd).slice(0, 5).map((k) => {
      const bawah = tengah * (1 + k.i * TEK_GUGUS_PCT / 100);
      const atas = tengah * (1 + (k.i + 1) * TEK_GUGUS_PCT / 100);
      return {
        hargaBawah: tekBulat(bawah, 8), hargaAtas: tekBulat(atas, 8),
        koin: tekBulat(k.koin, 8), usd: tekBulat(k.usd, 2), level: k.level,
        jarakPct: tekBulat(((bawah + atas) / 2 / tengah - 1) * 100, 4),
      };
    });
    return {
      pita, tembok, gugus,
      totalKoin: pita.reduce((n, l) => n + l.koin, 0),
      totalUsd: pita.reduce((n, l) => n + l.harga * l.koin, 0),
    };
  };
  const b = sisi(bids); const a = sisi(asks);
  const jauhBid = bids[bids.length - 1].harga; const jauhAsk = asks[asks.length - 1].harga;
  return {
    acuanTengahBuku: tengah,
    bidTerbaik: bids[0].harga, askTerbaik: asks[0].harga,
    spreadPct: tekBulat((asks[0].harga / bids[0].harga - 1) * 100, 5),
    waktuBursa: waktuBursa || null,
    kedalaman: {
      pitaPct: TEK_PITA_PCT, lebarGugusPct: TEK_GUGUS_PCT,
      levelDiambilBid: bids.length, levelDiambilAsk: asks.length,
      hargaBidTerjauh: jauhBid, hargaAskTerjauh: jauhAsk,
      jarakBidTerjauhPct: tekBulat((jauhBid / tengah - 1) * 100, 3),
      jarakAskTerjauhPct: tekBulat((jauhAsk / tengah - 1) * 100, 3),
      levelDalamPitaBid: b.pita.length, levelDalamPitaAsk: a.pita.length,
      /* true = level yang diambil habis sebelum tepi pita, jadi
         total sisi itu batas bawah, bukan seluruh ±2%. */
      pitaTerpotongBid: Math.abs(jauhBid / tengah - 1) * 100 < TEK_PITA_PCT,
      pitaTerpotongAsk: Math.abs(jauhAsk / tengah - 1) * 100 < TEK_PITA_PCT,
    },
    totalBidKoin: tekBulat(b.totalKoin, 8), totalAskKoin: tekBulat(a.totalKoin, 8),
    totalBidUsd: tekBulat(b.totalUsd, 2), totalAskUsd: tekBulat(a.totalUsd, 2),
    rasioBidAskUsd: a.totalUsd > 0 ? tekBulat(b.totalUsd / a.totalUsd, 4) : null,
    ketidakseimbanganPct: (b.totalUsd + a.totalUsd) > 0
      ? tekBulat((b.totalUsd - a.totalUsd) / (b.totalUsd + a.totalUsd) * 100, 3) : null,
    tembokBid: b.tembok, tembokAsk: a.tembok,
    gugusBid: b.gugus, gugusAsk: a.gugus,
  };
}

/* Mark, open interest, dan nilai kontrak kelima koin masing-masing
   SATU panggilan semua-SWAP resmi (terverifikasi: mark 564 baris
   ±48KB, OI ±78KB, instrumen ±606KB sekali sehari) — bukan lima
   panggilan per bagian, dan tidak menumpang ticker Futures yang
   sepuluh panggilan serentaknya terbukti timeout dari VM saat rak
   ini diuji. Hanya baris daftar tetap kita yang disimpan. */
function tekBersamaOkx() {
  const saring = (rows, buat) => {
    const perInst = {};
    for (const d of rows) if (FUT_INSTS.includes(d.instId)) perInst[d.instId] = buat(d);
    if (!Object.keys(perInst).length) throw new Error('baris koin kita tidak ada');
    return { perInst };
  };
  return Promise.all([
    tekAmbil('tek:mark-okx', TEK_TTL.buku, async () => saring(
      tekOkxData(await okxGetJson('/api/v5/public/mark-price?instType=SWAP'), 'mark price OKX'),
      (d) => ({ harga: tekAngka(d.markPx), waktuBursa: tekAngka(d.ts) }))),
    tekAmbil('tek:oi-okx', TEK_TTL.oi, async () => saring(
      tekOkxData(await okxGetJson('/api/v5/public/open-interest?instType=SWAP'), 'open interest OKX'),
      (d) => ({ kontrak: tekAngka(d.oi), koin: tekAngka(d.oiCcy), usd: tekAngka(d.oiUsd), waktuBursa: tekAngka(d.ts) }))),
    tekAmbil('tek:instr-okx', TEK_TTL.instrumen, async () => saring(
      tekOkxData(await okxGetJson('/api/v5/public/instruments?instType=SWAP'), 'instrumen OKX'),
      (d) => ({ koinPerKontrak: (tekAngka(d.ctVal) || 0) * (tekAngka(d.ctMult) || 1) }))),
  ]).then(([mark, oi, instr]) => ({ mark, oi, instr }));
}

/* --- OKX per koin --- */
async function tekKoinOkx(inst, bersama) {
  const sym = inst.split('-')[0];
  const galat = {};
  /* Nilai kontrak resmi (BTC 0,01, DOGE 1000, dst) dari bagian
     bersama — ukuran buku OKX dalam kontrak, tanpa ini jumlah
     koin/USD tembok salah. */
  const instrBaris = bersama.instr.data && bersama.instr.data.perInst[inst];
  const instr = instrBaris && instrBaris.koinPerKontrak > 0
    ? { data: instrBaris, fetchedAt: bersama.instr.fetchedAt, stale: bersama.instr.stale, galat: null }
    : { data: null, fetchedAt: null, stale: false, galat: bersama.instr.galat || 'nilai kontrak ' + sym + ' tidak ada' };
  const oiBaris = bersama.oi.data && bersama.oi.data.perInst[inst];
  const oi = oiBaris && oiBaris.koin > 0 && oiBaris.usd > 0
    ? { data: oiBaris, fetchedAt: bersama.oi.fetchedAt, stale: bersama.oi.stale, galat: bersama.oi.galat }
    : { data: null, fetchedAt: null, stale: false, galat: bersama.oi.galat || 'open interest ' + sym + ' kosong' };
  const [funding, riwayat, ls, buku] = await Promise.all([
    tekAmbil('tek:funding:' + sym, TEK_TTL.funding, async () => {
      const d = tekOkxData(await okxGetJson('/api/v5/public/funding-rate?instId=' + inst), 'funding ' + sym)[0];
      const rate = tekAngka(d.fundingRate);
      /* fundingTime = pembayaran BERIKUTNYA (terbukti di masa depan
         saat diverifikasi); nextFundingTime satu periode sesudahnya. */
      const bayar = tekAngka(d.fundingTime); const sebelum = tekAngka(d.prevFundingTime);
      if (rate == null || !bayar) throw new Error('funding ' + sym + ' kosong');
      const intervalJam = sebelum && bayar > sebelum ? tekBulat((bayar - sebelum) / 3600e3, 3) : null;
      return {
        rate, waktuBayarBerikutnya: bayar, intervalJam,
        rateTerakhirDibayar: tekAngka(d.settFundingRate),
        premium: tekAngka(d.premium),
        /* Turunan bila rate saat ini bertahan setahun — labelnya
           wajib ikut, rate aslinya berubah tiap periode. */
        perkiraanTahunanPct: intervalJam ? tekBulat(rate * (365 * 24 / intervalJam) * 100, 3) : null,
        waktuBursa: tekAngka(d.ts),
      };
    }),
    tekAmbil('tek:riwayat-oi:' + sym, TEK_TTL.riwayatOi, async () => {
      /* Riwayat resmi 5 menitan per kontrak: 100 titik terakhir
         (±8 jam, untuk 5m/1j) + titik di sekitar 24 jam lalu lewat
         end. Berurutan di dalam satu slot gerbang. */
      const baca = (rows) => rows.map((r) => ({ t: tekAngka(r[0]), koin: tekAngka(r[2]), usd: tekAngka(r[3]) }))
        .filter((t) => t.t && t.koin > 0);
      const dekat = baca(tekOkxData(await okxGetJson(
        '/api/v5/rubik/stat/contracts/open-interest-history?instId=' + inst + '&period=5m&limit=100'), 'riwayat OI ' + sym));
      let jauh = [];
      try {
        jauh = baca(tekOkxData(await okxGetJson(
          '/api/v5/rubik/stat/contracts/open-interest-history?instId=' + inst + '&period=5m&limit=9&end='
          + (Date.now() - 24 * 3600e3 + 20 * 60e3)), 'riwayat OI 24j ' + sym));
      } catch (_) { /* 24j jadi null jujur, 5m/1j tetap hidup */ }
      if (!dekat.length) throw new Error('riwayat OI ' + sym + ' kosong');
      return { titik: dekat.concat(jauh) };
    }),
    tekAmbil('tek:ls:' + sym, TEK_TTL.longShort, async () => {
      const rows = tekOkxData(await okxGetJson(
        '/api/v5/rubik/stat/contracts/long-short-account-ratio-contract?instId=' + inst + '&period=5m&limit=1'), 'long/short ' + sym);
      const rasio = tekAngka(rows[0][1]);
      if (!(rasio > 0)) throw new Error('long/short ' + sym + ' kosong');
      /* Pedagang besar (5% nilai posisi teratas): rasio POSISI,
         beda populasi dari rasio akun — gagalnya tidak membunuh
         rasio akun. */
      let besar = null;
      try {
        const t = tekOkxData(await okxGetJson(
          '/api/v5/rubik/stat/contracts/long-short-position-ratio-contract-top-trader?instId=' + inst + '&period=5m&limit=1'), 'pedagang besar ' + sym);
        const r = tekAngka(t[0][1]);
        if (r > 0) besar = { rasioPosisi: r, pctLong: tekBulat(r / (1 + r) * 100, 3), pctShort: tekBulat(100 / (1 + r), 3), waktuData: tekAngka(t[0][0]) };
      } catch (_) { besar = null; }
      return {
        rasioAkun: rasio,
        /* OKX hanya memberi rasio; persen ini turunan hitungan
           persis dari rasio itu, jumlah akunnya tidak diterbitkan. */
        pctLong: tekBulat(rasio / (1 + rasio) * 100, 3),
        pctShort: tekBulat(100 / (1 + rasio), 3),
        akunLong: null, akunShort: null,
        periode: '5m', waktuData: tekAngka(rows[0][0]),
        cakupan: 'akun net long vs net short kontrak ini di OKX saja',
        pedagangBesar: besar,
      };
    }),
    instr.data == null
      ? Promise.resolve({ data: null, fetchedAt: null, stale: false, galat: instr.galat || 'nilai kontrak tidak ada' })
      : tekAmbil('tek:buku:' + sym, TEK_TTL.buku, async () => {
        const d = tekOkxData(await okxGetJson('/api/v5/market/books-full?instId=' + inst + '&sz=5000'), 'buku order ' + sym)[0];
        const per = instr.data.koinPerKontrak;
        const level = (a) => (Array.isArray(a) ? a : []).map((r) => ({
          harga: tekAngka(r[0]), koin: (tekAngka(r[1]) || 0) * per, order: tekAngka(r[2]), /* books-full: [harga, kontrak, jumlah order] */
        })).filter((l) => l.harga > 0);
        return tekRingkasBuku(level(d.bids), level(d.asks), tekAngka(d.ts));
      }),
  ]);
  if (funding.data == null) galat.funding = funding.galat;
  if (oi.data == null) galat.openInterest = oi.galat;
  if (ls.data == null) galat.longShort = ls.galat;
  if (buku.data == null) galat.tembok = buku.galat;

  /* Harga acuan: mark resmi OKX dari bagian bersama. Mark gagal =
     tengah buku order berlabel apa adanya, tidak menyamar jadi mark.
     terakhir null untuk OKX di rak ini: panggilan mark semua-SWAP
     tidak membawanya dan halaman Futures sudah punya tickernya
     sendiri — tidak ada tarikan tambahan hanya untuk itu. */
  let hargaAcuan = null;
  const m = bersama.mark.data && bersama.mark.data.perInst[inst];
  if (m && m.harga > 0) {
    hargaAcuan = { harga: m.harga, label: 'mark price OKX Perp', terakhir: null, waktuBursa: m.waktuBursa, fetchedAt: bersama.mark.fetchedAt, stale: Boolean(bersama.mark.stale) };
  } else if (buku.data) {
    hargaAcuan = { harga: buku.data.acuanTengahBuku, label: 'tengah buku order OKX (mark gagal diambil)', terakhir: null, waktuBursa: buku.data.waktuBursa, fetchedAt: buku.fetchedAt, stale: Boolean(buku.stale) };
  }
  if (!hargaAcuan) galat.hargaAcuan = 'mark dan buku order sama-sama gagal';

  return {
    sym, sumber: 'OKX Perp', kontrak: inst, hargaAcuan,
    funding: tekBagian(funding),
    openInterest: tekBagian(oi, (d) => ({
      usd: tekBulat(d.usd, 2), koin: d.koin, kontrak: d.kontrak, waktuBursa: d.waktuBursa,
      usdDari: 'oiUsd resmi OKX',
      perubahan: riwayat.data
        ? tekSemuaPerubahan(d.koin, d.usd, d.waktuBursa || Date.now(), riwayat.data.titik)
        : { m5: null, j1: null, j24: null },
      riwayatFetchedAt: riwayat.fetchedAt, riwayatStale: Boolean(riwayat.stale),
      ...(riwayat.data ? {} : { perubahanCatatan: 'riwayat OI resmi gagal diambil: ' + (riwayat.galat || 'tidak diketahui') }),
    })),
    longShort: tekBagian(ls),
    tembok: tekBagian(buku),
    ...(Object.keys(galat).length ? { galat } : {}),
  };
}

/* --- EVAA Gate --- */
async function tekKoinEvaa() {
  const galat = {};
  const ticker = await tekAmbil('tek:gate-ticker', TEK_TTL.gateTicker, async () => {
    const j = await gateGetJson('/api/v4/futures/usdt/tickers?contract=EVAA_USDT');
    const d = Array.isArray(j) && j[0];
    if (!d || d.contract !== 'EVAA_USDT' || !(tekAngka(d.mark_price) > 0)) throw new Error('ticker EVAA kosong');
    return {
      mark: tekAngka(d.mark_price), terakhir: tekAngka(d.last),
      totalSize: tekAngka(d.total_size), quanto: tekAngka(d.quanto_multiplier) || 1,
      waktuBursa: tekAngka(d.cur_time),
    };
  });
  const [kontrak, stats, buku] = await Promise.all([
    tekAmbil('tek:gate-kontrak', TEK_TTL.gateKontrak, async () => {
      const d = await gateGetJson('/api/v4/futures/usdt/contracts/EVAA_USDT');
      if (!d || d.name !== 'EVAA_USDT') throw new Error('kontrak EVAA kosong');
      const rate = tekAngka(d.funding_rate);
      const bayarDetik = tekAngka(d.funding_next_apply);
      const intervalDetik = tekAngka(d.funding_interval);
      if (rate == null || !bayarDetik) throw new Error('funding EVAA kosong');
      const intervalJam = intervalDetik ? tekBulat(intervalDetik / 3600, 3) : null;
      return {
        rate, waktuBayarBerikutnya: bayarDetik * 1000, intervalJam,
        rateTerakhirDibayar: null, /* Gate tidak menerbitkannya di kontrak; stats punya last_funding_rate per 5m */
        premium: null,
        perkiraanTahunanPct: intervalJam ? tekBulat(rate * (365 * 24 / intervalJam) * 100, 3) : null,
        waktuBursa: null,
      };
    }),
    tekAmbil('tek:gate-stats', TEK_TTL.gateStats, async () => {
      /* contract_stats 5m resmi Gate: OI + long/short + pedagang
         besar dalam satu deret. 300 titik = ±25 jam, cukup untuk
         pembanding 24 jam tanpa pengumpul sendiri. */
      const j = await gateGetJson('/api/v4/futures/usdt/contract_stats?contract=EVAA_USDT&interval=5m&limit=300');
      if (!Array.isArray(j) || !j.length) throw new Error('statistik kontrak EVAA kosong');
      return { baris: j.filter((r) => r && tekAngka(r.time)) };
    }),
    ticker.data == null
      ? Promise.resolve({ data: null, fetchedAt: null, stale: false, galat: ticker.galat || 'ticker EVAA tidak ada' })
      : tekAmbil('tek:buku:EVAA', TEK_TTL.buku, async () => {
        /* 300 = batas keras Gate (500 dibalas TOO_BIG saat diuji). */
        const d = await gateGetJson('/api/v4/futures/usdt/order_book?contract=EVAA_USDT&limit=300&with_id=true');
        if (!d || !Array.isArray(d.bids) || !Array.isArray(d.asks)) throw new Error('buku order EVAA kosong');
        const per = ticker.data.quanto;
        const level = (a) => a.map((r) => ({ harga: tekAngka(r.p), koin: (tekAngka(r.s) || 0) * per, order: null }))
          .filter((l) => l.harga > 0);
        return tekRingkasBuku(level(d.bids), level(d.asks), tekAngka(d.current) ? Math.round(tekAngka(d.current) * 1000) : null);
      }),
  ]);

  const baris = stats.data ? stats.data.baris : [];
  const akhir = baris.length ? baris[baris.length - 1] : null;
  const quanto = ticker.data ? ticker.data.quanto : 1;
  let openInterest = null;
  if (ticker.data && ticker.data.totalSize > 0) {
    const koin = ticker.data.totalSize * quanto;
    const usd = koin * ticker.data.mark;
    const titik = baris.map((r) => ({ t: tekAngka(r.time) * 1000, koin: (tekAngka(r.open_interest) || 0) * quanto, usd: tekAngka(r.open_interest_usd) }))
      .filter((t) => t.t && t.koin > 0);
    openInterest = {
      usd: tekBulat(usd, 2), koin, kontrak: ticker.data.totalSize,
      waktuBursa: ticker.data.waktuBursa,
      usdDari: 'dihitung: total_size ticker Gate × quanto × mark price (Gate tidak menerbitkan OI USD seketika; riwayatnya resmi dari contract_stats)',
      perubahan: titik.length
        ? tekSemuaPerubahan(koin, usd, ticker.data.waktuBursa || Date.now(), titik)
        : { m5: null, j1: null, j24: null },
      riwayatFetchedAt: stats.fetchedAt, riwayatStale: Boolean(stats.stale),
      ...(titik.length ? {} : { perubahanCatatan: 'contract_stats Gate gagal diambil: ' + (stats.galat || 'tidak diketahui') }),
      fetchedAt: ticker.fetchedAt, stale: Boolean(ticker.stale),
      ...(ticker.stale && ticker.galat ? { staleAlasan: ticker.galat } : {}),
    };
  } else galat.openInterest = ticker.galat || 'total_size EVAA kosong';

  let longShort = null;
  if (akhir && tekAngka(akhir.lsr_account) > 0) {
    const rasio = tekAngka(akhir.lsr_account);
    const akunLong = tekAngka(akhir.long_users); const akunShort = tekAngka(akhir.short_users);
    const totalAkun = (akunLong || 0) + (akunShort || 0);
    const rBesar = tekAngka(akhir.top_lsr_size);
    longShort = {
      rasioAkun: rasio,
      pctLong: totalAkun ? tekBulat(akunLong / totalAkun * 100, 3) : tekBulat(rasio / (1 + rasio) * 100, 3),
      pctShort: totalAkun ? tekBulat(akunShort / totalAkun * 100, 3) : tekBulat(100 / (1 + rasio), 3),
      akunLong, akunShort,
      periode: '5m', waktuData: tekAngka(akhir.time) * 1000,
      cakupan: 'akun long vs short EVAA_USDT di Gate saja (contract_stats)',
      pedagangBesar: rBesar > 0 ? {
        rasioPosisi: rBesar, pctLong: tekBulat(rBesar / (1 + rBesar) * 100, 3),
        pctShort: tekBulat(100 / (1 + rBesar), 3), waktuData: tekAngka(akhir.time) * 1000,
        catatan: 'top_lsr_size Gate — definisi pedagang besar Gate, tidak sama persis dengan 5% teratas OKX',
      } : null,
      fetchedAt: stats.fetchedAt, stale: Boolean(stats.stale),
      ...(stats.stale && stats.galat ? { staleAlasan: stats.galat } : {}),
    };
  } else galat.longShort = stats.galat || 'lsr_account EVAA kosong';

  if (kontrak.data == null) galat.funding = kontrak.galat;
  if (buku.data == null) galat.tembok = buku.galat;
  let hargaAcuan = null;
  if (ticker.data) {
    hargaAcuan = { harga: ticker.data.mark, label: 'mark price Gate Perp', terakhir: ticker.data.terakhir, waktuBursa: ticker.data.waktuBursa, fetchedAt: ticker.fetchedAt, stale: Boolean(ticker.stale) };
  } else if (buku.data) {
    hargaAcuan = { harga: buku.data.acuanTengahBuku, label: 'tengah buku order Gate (ticker gagal diambil)', terakhir: null, waktuBursa: buku.data.waktuBursa, fetchedAt: buku.fetchedAt, stale: Boolean(buku.stale) };
  }
  if (!hargaAcuan) galat.hargaAcuan = 'ticker dan buku order sama-sama gagal';

  return {
    sym: 'EVAA', sumber: 'Gate.io Perp', kontrak: 'EVAA_USDT', hargaAcuan,
    funding: tekBagian(kontrak, (d) => ({
      ...d,
      rateTerakhirDibayar: akhir ? tekAngka(akhir.last_funding_rate) : null,
    })),
    openInterest, longShort,
    tembok: tekBagian(buku),
    ...(Object.keys(galat).length ? { galat } : {}),
  };
}


/* RAK 27b — TEKANAN PASAR MULTI-BURSA (server, 11 Des 2026 malam)
   /api/tekanan tiap koin BTC/ETH/SOL/DOGE/HYPE ditambah bursa[]
   (OKX + Bitget + Hyperliquid + Deribit untuk BTC/ETH/SOL +
   Binance/Bybit ber-probe) dan gabungan; field lama RAK 27
   (hargaAcuan/funding/openInterest/longShort/tembok OKX) tidak
   berubah bentuk sama sekali — baris OKX di bursa[] diturunkan
   dari field lama itu, bukan tarikan kedua. EVAA tetap Gate saja:
   bursa=[Gate], gabungan=null, karena tidak ada bursa kedua yang
   kami verifikasi untuk EVAA dan gabungan satu bursa itu dusta.

   Bukti uji nyata 11 Des 2026 ±21.09 WIB dari VM: Bitget,
   Hyperliquid, Deribit HIDUP penuh; Binance fapi.binance.com
   HTTP 451 dan Bybit api.bybit.com HTTP 403 (keduanya penolakan
   wilayah). Keduanya TIDAK dikelilingi — tanpa cermin, proxy,
   atau header lokasi. Jalurnya modul ber-probe jujur: satu
   panggilan resmi BTC, hasilnya di-cache maks 1x/jam; 451/403 =
   baris mati beralasan 'tidak tersedia dari server ini (HTTP …
   wilayah)' dengan angka null (bukan nol), tanpa retry agresif.
   Bila suatu hari probe-nya 200 (mis. server produksi berada di
   wilayah lain), bursanya menyala sungguhan dari endpoint resmi
   di bawah dan simbol yang tidak ada jadi status tidak-ada.
   dYdX ikut diuji dan hidup, tetapi SENGAJA tidak dimasukkan:
   open interest-nya hanya 0,005–2,4% Hyperliquid dengan spread
   7–42 bp — menambahnya hanya menambah derau, bukan cerita.

   Aturan gabungan jujur (angka gabungan tidak pernah lebih
   pintar dari cakupannya, dan cakupannya selalu ikut dikirim):
   - Open interest dijumlah hanya bursa yang OI seketikanya ada
     (OKX+Bitget+Hyperliquid, +Binance/Bybit bila hidup).
     Deribit OI resminya berjeda 8 jam: tampil per bursa
     ber-jedaJam 8, DI LUAR jumlah, disebut di oiCatatan.
   - Funding gabungan rata-rata TERTIMBANG OI USD, semua rate
     dinormalisasi ke 8 jam dulu (rate8j = rate×8/intervalJam —
     Hyperliquid per jam, HYPE Bitget 4 jam, sisanya kebanyakan
     8 jam; interval selalu dibaca dari bursa, tidak ditebak).
     Hanya bursa OI seketika yang punya funding+OI. Deribit di
     luar: funding kontinu ber-damper ±0,025% dan OI-nya basi,
     jadi menimbangnya akan mencampur dua makhluk berbeda.
   - Long/short TIDAK dicampur sama sekali: populasi akun tiap
     bursa berbeda dan jumlah akunnya tidak diterbitkan, jadi
     rata-ratanya tidak punya arti. Frontend menampilkannya per
     bursa.
   - Tembok ±2% dijumlah bid/ask bursa yang bukunya ada, termasuk
     Deribit (buku ordernya seketika, yang berjeda hanya OI-nya);
     bila ada pita terpotong, totalnya berlabel batas bawah.
   - Bursa mati/tidak-ada angkanya null, tidak pernah nol, dan
     tidak ikut jumlah mana pun.

   Batas laju resmi vs beban kita: Bitget pasar 20/dtk/IP dan
   6.000/menit, tetapi rasio akun hanya 1/dtk/IP — karena itu
   long/short Bitget SATU loader bersama kelima koin berurutan
   berjeda ≥1,1 dtk, cache 240 dtk; ticker/buku 15 dtk, funding
   60 dtk. Hyperliquid 1.200 bobot/menit/IP: metaAndAssetCtxs
   bobot 20 per 15 dtk + buku l2Book bobot 2×5 per 15 dtk =
   ±120 bobot/menit paling rapat. Deribit publik berbagi
   ≤1/detik: SEMUA panggilan Deribit lewat satu antrean berjeda
   ≥1,1 dtk di helper-nya, buku 5 instrumen satu loader bersama
   berurutan (cache 30 dtk), ringkasan 3 panggilan (cache 60).
   Binance bobot 2.400/menit dan Bybit pasar publik — TTL kita
   (15/60/120 dtk) jauh di bawahnya, dan itu pun hanya bila
   probe sejam sekali bilang hidup. Semua tetap lewat tekAmbil
   (cache bersama + single-flight + mundur saat gagal) dan
   gerbang 4 panggilan yang sama: loader bersama berurutan
   memegang satu slot selama ia berjalan dan tidak pernah
   memanggil tekAmbil di dalamnya, jadi tidak ada kunci mati.
   Gerbang sengaja tetap 4 — muat pertama dingin boleh lambat
   (latensi VM terukur 1,5–3,5 dtk/panggilan), tetapi tiap
   panggilan ber-deadline keras 15 dtk dan cache membuat
   panggilan berikutnya cepat; menaikkan gerbang hanya
   mengulang pelajaran RAK 09 (15 panggilan serentak timeout).

   Jebakan yang sudah dibayar di muka: angka Bitget/Hyperliquid
   datang sebagai string; funding Hyperliquid PER JAM (bukan
   8 jam — salah baca di sini = funding gabungan meleset 8x);
   interval funding Bitget HYPE 4 jam, lain 8, dibaca dari
   fundingRateInterval; long/short Bitget DOGE HTTP 400 kode
   40054 (tidak diterbitkan, bukan galat kami); buku Bitget
   merge-depth dan Hyperliquid nSigFigs adalah ember
   teragregasi, bukan level tick — catatannya wajib ikut;
   Deribit inverse satuan USD (OI dan amount buku), linear
   USDC satuan koin; Bybit wajib singleOpenInterest karena
   openInterest biasa dua sisi (2x) sejak Jun 2026; DOGE/HYPE
   Deribit volumenya kecil dan sengaja tidak dibuatkan baris. */
const TEK_KOIN_MULTI = ['BTC', 'ETH', 'SOL', 'DOGE', 'HYPE'];
const TEK_TTL_MULTI = { ticker: 15000, buku: 15000, funding: 60000, longShort: 120000, lsBitget: 240000, deribitRingkasan: 60000, deribitBuku: 30000, probe: 3600e3, fundingInfoBinance: 6 * 3600e3 };
const tekTidur = (ms) => new Promise((r) => setTimeout(r, ms));
/* Rasio akun datang kadang pecahan 0..1, kadang persen — samakan. */
const tekPersen = (x) => (x == null ? null : tekBulat(Math.abs(x) <= 1 ? x * 100 : x, 3));
function tekGalatSingkat(err) {
  const mentah = String(err && err.message || err).slice(0, 200);
  return /429/.test(mentah) ? 'dibatasi laju bursa'
    : /timeout|timed out/i.test(mentah) ? 'bursa tidak menjawab tepat waktu'
    : /HTTP (\d{3})/.test(mentah) ? 'bursa membalas HTTP ' + mentah.match(/HTTP (\d{3})/)[1]
    : /kosong|tidak ada|rusak/.test(mentah) ? mentah.slice(0, 120)
    : 'sumber tersendat';
}

/* Helper HTTPS tetap per host, pola okxGetJson/gateGetJson:
   host dari daftar putih di kode (tidak pernah dari pengguna),
   batas ukuran 2MB, deadline keras 15 dtk (timeout soket tidak
   selalu menyala selagi sambungan belum terbentuk; 15 bukan 8
   karena satu panggilan Deribit nyata dari VM terukur 8,0 dtk
   dan terowongan proxy yang berebut 4 slot terbukti putus di
   batas soket 6 dtk — di produksi tanpa proxy ini longgar,
   tetapi tetap terbatas). Bentuk
   mentah mengembalikan status apa adanya karena probe wilayah
   (451/403), DOGE Bitget (400/40054), dan simbol tidak ada
   (400) justru harus dibaca, bukan dilempar jadi galat umum. */
function tekHttpsMentah(hostname, label, pathname, isiJson) {
  return new Promise((resolve, reject) => {
    const isi = isiJson ? JSON.stringify(isiJson) : null;
    const req = https.request({
      hostname, path: pathname, method: isi ? 'POST' : 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Terminal XAU)', Accept: 'application/json',
        ...(isi ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(isi) } : {}),
      },
      timeout: 12000,
    }, (up) => {
      let body = '';
      up.setEncoding('utf8');
      up.on('data', (chunk) => { body += chunk; if (body.length > 2_000_000) req.destroy(new Error('respons terlalu besar')); });
      up.on('end', () => {
        let json = null;
        try { json = JSON.parse(body); } catch (_) { json = null; }
        resolve({ status: up.statusCode, json });
      });
    });
    const deadline = setTimeout(() => req.destroy(new Error(label + ' timeout')), 15000);
    req.on('close', () => clearTimeout(deadline));
    req.on('timeout', () => req.destroy(new Error(label + ' timeout')));
    req.on('error', reject);
    if (isi) req.write(isi);
    req.end();
  });
}
async function tekHttpsJson(hostname, label, pathname, isiJson) {
  const r = await tekHttpsMentah(hostname, label, pathname, isiJson);
  if (r.status !== 200) throw new Error(label + ' HTTP ' + r.status);
  if (r.json == null) throw new Error(label + ' JSON rusak');
  return r.json;
}
const bitgetMentah = (p) => tekHttpsMentah('api.bitget.com', 'Bitget', p);
const bitgetGetJson = (p) => tekHttpsJson('api.bitget.com', 'Bitget', p);
const hlPostJson = (isi) => tekHttpsJson('api.hyperliquid.xyz', 'Hyperliquid', '/info', isi);
const binanceMentah = (p) => tekHttpsMentah('fapi.binance.com', 'Binance', p);
const binanceGetJson = (p) => tekHttpsJson('fapi.binance.com', 'Binance', p);
const bybitMentah = (p) => tekHttpsMentah('api.bybit.com', 'Bybit', p);
const bybitGetJson = (p) => tekHttpsJson('api.bybit.com', 'Bybit', p);
/* Deribit ≤1/detik berbagi: satu antrean untuk semua panggilan,
   jarak antar-mulai ≥1,1 dtk dijaga di sini supaya ringkasan dan
   buku yang berjalan bersamaan pun tidak bisa melanggarnya. */
let tekAntreDeribit = Promise.resolve();
function deribitGetJson(pathname) {
  const job = tekAntreDeribit.then(async () => {
    const mulai = Date.now();
    try { return await tekHttpsJson('www.deribit.com', 'Deribit', pathname); }
    finally { const sisa = 1100 - (Date.now() - mulai); if (sisa > 0) await tekTidur(sisa); }
  });
  tekAntreDeribit = job.catch(() => {});
  return job;
}

/* --- Potongan baris bursa yang sama untuk semua bursa --- */
function tekMarkBursa(harga, hasil) {
  return harga > 0 && hasil ? { harga, fetchedAt: hasil.fetchedAt, stale: Boolean(hasil.stale) } : null;
}
function tekFundingBursa(rate, intervalJam, waktuBayarBerikutnya, hasil, catatan) {
  if (rate == null || !hasil) return null;
  return {
    rate, intervalJam: intervalJam || null,
    rate8j: intervalJam > 0 ? tekBulat(rate * 8 / intervalJam, 12) : null,
    waktuBayarBerikutnya: waktuBayarBerikutnya || null,
    fetchedAt: hasil.fetchedAt, stale: Boolean(hasil.stale),
    ...(catatan ? { catatan } : {}),
  };
}
function tekTembokBursa(buku, hasil, catatan) {
  if (!buku || !hasil) return null;
  return {
    totalBidUsd: buku.totalBidUsd, totalAskUsd: buku.totalAskUsd,
    ketidakseimbanganPct: buku.ketidakseimbanganPct,
    pitaPct: buku.kedalaman.pitaPct,
    pitaTerpotongBid: buku.kedalaman.pitaTerpotongBid,
    pitaTerpotongAsk: buku.kedalaman.pitaTerpotongAsk,
    fetchedAt: hasil.fetchedAt, stale: Boolean(hasil.stale), catatan,
  };
}
/* Urutan level tidak dijamin sama di semua bursa (ask Bybit
   misalnya) — tekRingkasBuku menuntut terbaik dulu. */
function tekRingkasBukuUrut(bids, asks, waktuBursa) {
  return tekRingkasBuku(
    bids.filter((l) => l.harga > 0).sort((a, b) => b.harga - a.harga),
    asks.filter((l) => l.harga > 0).sort((a, b) => a.harga - b.harga),
    waktuBursa);
}
const TEK_LABEL_BAGIAN = { mark: 'mark price', funding: 'funding', openInterest: 'open interest', longShort: 'long/short', tembok: 'tembok order' };
/* Status dari bagian yang DIHARAPKAN ada di bursa itu: long/short
   yang memang tidak diterbitkan (Hyperliquid, Deribit, DOGE
   Bitget) tidak membuat barisnya 'sebagian'. Mati = tidak satu
   pun angka inti ada; alasannya dari galat nyata, bukan karangan. */
function tekSelesaikanBursa(baris, diharapkan, galat) {
  const inti = ['mark', 'funding', 'openInterest', 'tembok'];
  const kurang = diharapkan.filter((k) => baris[k] == null);
  let status; let alasan = null;
  if (inti.every((k) => baris[k] == null)) {
    status = 'mati';
    alasan = [...new Set(Object.values(galat || {}).filter(Boolean))].join('; ') || 'bursa tidak menjawab';
  } else if (kurang.length) {
    status = 'sebagian';
    alasan = 'belum terambil: ' + kurang.map((k) => TEK_LABEL_BAGIAN[k] + (galat && galat[k] ? ' (' + galat[k] + ')' : '')).join(', ');
  } else status = 'hidup';
  return {
    id: baris.id, nama: baris.nama, status, alasan, kontrak: baris.kontrak || null,
    mark: baris.mark || null, funding: baris.funding || null,
    openInterest: baris.openInterest || null, longShort: baris.longShort || null,
    ...(baris.longShortCatatan ? { longShortCatatan: baris.longShortCatatan } : {}),
    tembok: baris.tembok || null,
    /* RAK 27c opsional: jalur tangan kedua + alasan bagian yang
       memang tidak diterbitkan sumbernya (bukan "belum terambil").
       Bursa langsung tidak mengisinya, bentuk lamanya utuh. */
    ...(baris.sumber ? { sumber: baris.sumber } : {}),
    ...(baris.simbolSumber ? { simbolSumber: baris.simbolSumber } : {}),
    ...(baris.markCatatan ? { markCatatan: baris.markCatatan } : {}),
    ...(baris.tembokCatatan ? { tembokCatatan: baris.tembokCatatan } : {}),
  };
}
function tekBarisMati(id, nama, status, alasan, kontrak, tambahan) {
  return { id, nama, status, alasan, kontrak: kontrak || null, mark: null, funding: null, openInterest: null, longShort: null, tembok: null, ...(tambahan || {}) };
}
/* Baris OKX/Gate diturunkan dari field lama RAK 27 koin itu —
   satu tarikan, dua tampilan, tidak mungkin berselisih. Mark
   hanya bila hargaAcuan memang mark price; tengah buku cadangan
   tidak menyamar jadi mark di sini juga. */
function tekBursaDariLama(k, id, nama, catatanTembok) {
  const g = k.galat || {};
  const acuan = k.hargaAcuan && /^mark price/.test(k.hargaAcuan.label) ? k.hargaAcuan : null;
  return tekSelesaikanBursa({
    id, nama, kontrak: k.kontrak,
    mark: acuan ? { harga: acuan.harga, fetchedAt: acuan.fetchedAt, stale: Boolean(acuan.stale) } : null,
    funding: k.funding ? tekFundingBursa(k.funding.rate, k.funding.intervalJam, k.funding.waktuBayarBerikutnya, k.funding) : null,
    openInterest: k.openInterest ? {
      usd: k.openInterest.usd, koin: k.openInterest.koin,
      fetchedAt: k.openInterest.fetchedAt, stale: Boolean(k.openInterest.stale),
      ...(k.openInterest.usdDari ? { catatan: k.openInterest.usdDari } : {}),
    } : null,
    longShort: k.longShort ? {
      pctLong: k.longShort.pctLong, pctShort: k.longShort.pctShort,
      waktuData: k.longShort.waktuData || null,
      fetchedAt: k.longShort.fetchedAt, stale: Boolean(k.longShort.stale),
      cakupan: k.longShort.cakupan,
    } : null,
    tembok: k.tembok ? tekTembokBursa(k.tembok, k.tembok, catatanTembok) : null,
  }, ['mark', 'funding', 'openInterest', 'longShort', 'tembok'],
  { mark: g.hargaAcuan, funding: g.funding, openInterest: g.openInterest, longShort: g.longShort, tembok: g.tembok });
}

/* --- Bitget --- */
const TEK_BITGET_PRESISI = { BTC: 'scale2', ETH: 'scale2', SOL: 'scale1', HYPE: 'scale1', DOGE: 'scale1' };
function tekBitgetData(j, label) {
  if (!j || String(j.code) !== '00000' || j.data == null) {
    throw new Error(label + ' kosong' + (j && j.code ? ' (kode Bitget ' + j.code + ')' : ''));
  }
  return j.data;
}
/* Rasio akun Bitget batas resminya 1 req/dtk/IP: satu loader
   bersama kelima koin berurutan berjeda 1,1 dtk, cache 240 dtk.
   Satu koin gagal tidak membunuh koin lain; DOGE 400/40054 =
   tidak diterbitkan, dicatat apa adanya. */
function tekLsBitgetSemua() {
  return tekAmbil('tek:bitget-ls-semua', TEK_TTL_MULTI.lsBitget, async () => {
    const perSym = {};
    for (let i = 0; i < TEK_KOIN_MULTI.length; i++) {
      if (i) await tekTidur(1100);
      const sym = TEK_KOIN_MULTI[i];
      try {
        const r = await bitgetMentah('/api/v2/mix/market/account-long-short?symbol=' + sym + 'USDT&period=5m');
        if (r.status === 400 && r.json && String(r.json.code) === '40054') {
          perSym[sym] = { ls: null, catatan: 'Bitget tidak menerbitkan rasio akun ' + sym, galat: null };
          continue;
        }
        if (r.status !== 200) throw new Error('Bitget HTTP ' + r.status);
        const rows = tekBitgetData(r.json, 'long/short Bitget ' + sym);
        const akhir = Array.isArray(rows) && rows.length ? rows[rows.length - 1] : null;
        const pctLong = akhir ? tekPersen(tekAngka(akhir.longAccountRatio)) : null;
        const pctShort = akhir ? tekPersen(tekAngka(akhir.shortAccountRatio)) : null;
        if (pctLong == null || pctShort == null) throw new Error('long/short Bitget ' + sym + ' kosong');
        perSym[sym] = { ls: { pctLong, pctShort, waktuData: tekAngka(akhir.ts) }, catatan: null, galat: null };
      } catch (err) {
        perSym[sym] = { ls: null, catatan: null, galat: tekGalatSingkat(err) };
      }
    }
    if (Object.values(perSym).every((x) => !x.ls && !x.catatan)) throw new Error('long/short Bitget kosong semua');
    return { perSym };
  });
}
async function tekBursaBitget(sym, janjiLs) {
  const simbol = sym + 'USDT';
  const [ticker, funding, buku, lsSemua] = await Promise.all([
    tekAmbil('tek:bitget-ticker:' + sym, TEK_TTL_MULTI.ticker, async () => {
      const d = tekBitgetData(await bitgetGetJson('/api/v2/mix/market/ticker?productType=USDT-FUTURES&symbol=' + simbol), 'ticker Bitget ' + sym)[0];
      if (!d || !(tekAngka(d.markPrice) > 0) || !(tekAngka(d.holdingAmount) > 0)) throw new Error('ticker Bitget ' + sym + ' kosong');
      return { mark: tekAngka(d.markPrice), oiKoin: tekAngka(d.holdingAmount), waktuBursa: tekAngka(d.ts) };
    }),
    tekAmbil('tek:bitget-funding:' + sym, TEK_TTL_MULTI.funding, async () => {
      const data = tekBitgetData(await bitgetGetJson('/api/v2/mix/market/current-fund-rate?productType=USDT-FUTURES&symbol=' + simbol), 'funding Bitget ' + sym);
      const d = Array.isArray(data) ? data[0] : data;
      const rate = d ? tekAngka(d.fundingRate) : null;
      if (rate == null) throw new Error('funding Bitget ' + sym + ' kosong');
      /* Interval dibaca, tidak di-hardcode: HYPE teruji 4 jam. */
      return { rate, intervalJam: tekAngka(d.fundingRateInterval), bayar: tekAngka(d.nextUpdate) };
    }),
    tekAmbil('tek:bitget-buku:' + sym, TEK_TTL_MULTI.buku, async () => {
      const d = tekBitgetData(await bitgetGetJson('/api/v2/mix/market/merge-depth?productType=USDT-FUTURES&symbol=' + simbol
        + '&precision=' + TEK_BITGET_PRESISI[sym] + '&limit=max'), 'buku Bitget ' + sym);
      const level = (a) => (Array.isArray(a) ? a : []).map((r) => ({ harga: tekAngka(r[0]), koin: tekAngka(r[1]) || 0, order: null }));
      return tekRingkasBukuUrut(level(d.bids), level(d.asks), tekAngka(d.ts));
    }),
    janjiLs,
  ]);
  const lsBaris = lsSemua.data && lsSemua.data.perSym[sym];
  const diharapkan = ['mark', 'funding', 'openInterest', 'tembok'];
  if (!(lsBaris && lsBaris.catatan)) diharapkan.splice(3, 0, 'longShort');
  return tekSelesaikanBursa({
    id: 'bitget', nama: 'Bitget', kontrak: simbol,
    mark: ticker.data ? tekMarkBursa(ticker.data.mark, ticker) : null,
    funding: funding.data ? tekFundingBursa(funding.data.rate, funding.data.intervalJam, funding.data.bayar, funding) : null,
    openInterest: ticker.data ? {
      usd: tekBulat(ticker.data.oiKoin * ticker.data.mark, 2), koin: ticker.data.oiKoin,
      fetchedAt: ticker.fetchedAt, stale: Boolean(ticker.stale),
      catatan: 'holdingAmount ticker Bitget (koin dasar, satu sisi) × mark price',
    } : null,
    longShort: lsBaris && lsBaris.ls ? {
      ...lsBaris.ls, fetchedAt: lsSemua.fetchedAt, stale: Boolean(lsSemua.stale),
      cakupan: 'akun long vs short kontrak ini di Bitget saja (account-long-short 5m)',
    } : null,
    ...(lsBaris && lsBaris.catatan ? { longShortCatatan: lsBaris.catatan } : {}),
    tembok: tekTembokBursa(buku.data, buku,
      'Buku teragregasi per ember harga (merge-depth Bitget, presisi ' + TEK_BITGET_PRESISI[sym] + '), bukan level tick; total dalam pita ±2% dari tengah buku.'),
  }, diharapkan, {
    mark: ticker.galat, openInterest: ticker.galat, funding: funding.galat, tembok: buku.galat,
    longShort: (lsBaris && lsBaris.galat) || lsSemua.galat,
  });
}

/* --- Hyperliquid --- */
/* Satu metaAndAssetCtxs untuk semua koin, dipetakan lewat
   meta.universe[i].name — indeksnya tidak pernah ditebak. */
function tekHlSemua() {
  return tekAmbil('tek:hl-ctxs', TEK_TTL_MULTI.ticker, async () => {
    const j = await hlPostJson({ type: 'metaAndAssetCtxs' });
    const meta = Array.isArray(j) && j[0]; const ctxs = Array.isArray(j) && j[1];
    if (!meta || !Array.isArray(meta.universe) || !Array.isArray(ctxs)) throw new Error('metaAndAssetCtxs Hyperliquid kosong');
    const perSym = {};
    meta.universe.forEach((u, i) => {
      if (u && TEK_KOIN_MULTI.includes(u.name) && ctxs[i]) {
        perSym[u.name] = {
          fundingPerJam: tekAngka(ctxs[i].funding), oiKoin: tekAngka(ctxs[i].openInterest),
          mark: tekAngka(ctxs[i].markPx), oracle: tekAngka(ctxs[i].oraclePx),
        };
      }
    });
    if (!Object.keys(perSym).length) throw new Error('koin kita tidak ada di Hyperliquid');
    return { perSym };
  });
}
async function tekBursaHyperliquid(sym, janjiCtxs) {
  const [buku, ctxs] = await Promise.all([
    tekAmbil('tek:hl-buku:' + sym, TEK_TTL_MULTI.buku, async () => {
      /* nSigFigs 3 teruji menjangkau >±2% kelima koin; 20 ember
         per sisi, levels[0]=bid levels[1]=ask. */
      const d = await hlPostJson({ type: 'l2Book', coin: sym, nSigFigs: 3 });
      const levels = d && Array.isArray(d.levels) ? d.levels : [];
      const level = (a) => (Array.isArray(a) ? a : []).map((r) => ({ harga: tekAngka(r.px), koin: tekAngka(r.sz) || 0, order: tekAngka(r.n) }));
      return tekRingkasBukuUrut(level(levels[0]), level(levels[1]), tekAngka(d && d.time));
    }),
    janjiCtxs,
  ]);
  const c = ctxs.data && ctxs.data.perSym[sym];
  if (ctxs.data && !c) return tekBarisMati('hyperliquid', 'Hyperliquid', 'tidak-ada', sym + ' tidak ada di universe Hyperliquid', sym);
  /* Funding Hyperliquid dibayar tiap jam: bayar berikutnya jam
     bulat berikutnya. */
  const jamBerikutnya = (Math.floor(Date.now() / 3600e3) + 1) * 3600e3;
  return tekSelesaikanBursa({
    id: 'hyperliquid', nama: 'Hyperliquid', kontrak: sym,
    mark: c ? tekMarkBursa(c.mark, ctxs) : null,
    funding: c ? tekFundingBursa(c.fundingPerJam, 1, jamBerikutnya, ctxs,
      'Funding Hyperliquid per jam; rate8j adalah normalisasi ×8 supaya sebanding, bukan rate yang diterbitkan.') : null,
    openInterest: c && c.oiKoin > 0 && c.mark > 0 ? {
      usd: tekBulat(c.oiKoin * c.mark, 2), koin: c.oiKoin,
      fetchedAt: ctxs.fetchedAt, stale: Boolean(ctxs.stale),
      catatan: 'openInterest Hyperliquid (koin, satu sisi) × markPx',
    } : null,
    longShort: null,
    longShortCatatan: 'Hyperliquid tidak menerbitkan rasio akun long/short resmi',
    tembok: tekTembokBursa(buku.data, buku,
      'Buku teragregasi per ember harga (l2Book Hyperliquid nSigFigs 3, 20 ember per sisi), bukan level tick; total dalam pita ±2% dari tengah buku.'),
  }, ['mark', 'funding', 'openInterest', 'tembok'],
  { mark: ctxs.galat, funding: ctxs.galat, openInterest: ctxs.galat, tembok: buku.galat });
}

/* --- Deribit (BTC/ETH/SOL saja) --- */
const TEK_DERIBIT = {
  BTC: [
    { id: 'deribit-inverse', nama: 'Deribit inverse', instr: 'BTC-PERPETUAL', inverse: true },
    { id: 'deribit-usdc', nama: 'Deribit USDC', instr: 'BTC_USDC-PERPETUAL', inverse: false },
  ],
  ETH: [
    { id: 'deribit-inverse', nama: 'Deribit inverse', instr: 'ETH-PERPETUAL', inverse: true },
    { id: 'deribit-usdc', nama: 'Deribit USDC', instr: 'ETH_USDC-PERPETUAL', inverse: false },
  ],
  SOL: [{ id: 'deribit-usdc', nama: 'Deribit USDC', instr: 'SOL_USDC-PERPETUAL', inverse: false }],
};
const TEK_DERIBIT_INSTR = Object.values(TEK_DERIBIT).flat();
/* Ringkasan 3 panggilan mata uang, buku 5 instrumen: dua loader
   bersama berurutan, jeda ≥1,1 dtk dijaga antrean deribitGetJson. */
function tekDeribitRingkasan() {
  return tekAmbil('tek:deribit-ringkasan', TEK_TTL_MULTI.deribitRingkasan, async () => {
    const perInstr = {};
    for (const mata of ['BTC', 'ETH', 'USDC']) {
      const j = await deribitGetJson('/api/v2/public/get_book_summary_by_currency?currency=' + mata + '&kind=future');
      for (const d of (j && Array.isArray(j.result) ? j.result : [])) {
        if (TEK_DERIBIT_INSTR.some((x) => x.instr === d.instrument_name)) {
          perInstr[d.instrument_name] = {
            mark: tekAngka(d.mark_price), oi: tekAngka(d.open_interest),
            funding8j: tekAngka(d.funding_8h),
          };
        }
      }
    }
    if (!Object.keys(perInstr).length) throw new Error('ringkasan Deribit kosong');
    return { perInstr };
  });
}
function tekDeribitBukuSemua() {
  return tekAmbil('tek:deribit-buku-semua', TEK_TTL_MULTI.deribitBuku, async () => {
    const perInstr = {};
    for (const x of TEK_DERIBIT_INSTR) {
      try {
        const j = await deribitGetJson('/api/v2/public/get_order_book?instrument_name=' + x.instr + '&depth=100');
        const d = j && j.result;
        if (!d || !Array.isArray(d.bids) || !Array.isArray(d.asks)) throw new Error('buku Deribit ' + x.instr + ' kosong');
        /* Inverse: amount buku dalam USD, koin = USD/harga level.
           Linear USDC: amount sudah koin. */
        const level = (a) => a.map((r) => {
          const harga = tekAngka(r[0]); const amount = tekAngka(r[1]) || 0;
          return { harga, koin: x.inverse && harga > 0 ? amount / harga : amount, order: null };
        });
        perInstr[x.instr] = { buku: tekRingkasBukuUrut(level(d.bids), level(d.asks), tekAngka(d.timestamp)), galat: null };
      } catch (err) {
        perInstr[x.instr] = { buku: null, galat: tekGalatSingkat(err) };
      }
    }
    if (Object.values(perInstr).every((x) => !x.buku)) throw new Error('buku Deribit kosong semua');
    return { perInstr };
  });
}
async function tekBursaDeribit(sym, janjiRingkasan, janjiBuku) {
  if (!TEK_DERIBIT[sym]) return []; /* DOGE/HYPE: volume kecil, sengaja tanpa baris */
  const [ringkasan, bukuSemua] = await Promise.all([janjiRingkasan, janjiBuku]);
  return TEK_DERIBIT[sym].map((x) => {
    const s = ringkasan.data && ringkasan.data.perInstr[x.instr];
    const b = bukuSemua.data && bukuSemua.data.perInstr[x.instr];
    return tekSelesaikanBursa({
      id: x.id, nama: x.nama, kontrak: x.instr,
      mark: s ? tekMarkBursa(s.mark, ringkasan) : null,
      funding: s ? tekFundingBursa(s.funding8j, 8, null, ringkasan,
        'funding_8h Deribit: funding kontinu ber-damper ±0,025%, bukan pembayaran berkala — karena itu tidak ada waktu bayar dan ia di luar funding gabungan.') : null,
      openInterest: s && s.oi > 0 && s.mark > 0 ? {
        usd: tekBulat(x.inverse ? s.oi : s.oi * s.mark, 2),
        koin: x.inverse ? s.oi / s.mark : s.oi,
        fetchedAt: ringkasan.fetchedAt, stale: Boolean(ringkasan.stale), jedaJam: 8,
        catatan: 'Open interest resmi Deribit berjeda 8 jam' + (x.inverse ? '; kontrak inverse satuannya USD, jumlah koin = USD/mark' : '')
          + ' — ditampilkan apa adanya dan di luar jumlah gabungan.',
      } : null,
      longShort: null,
      longShortCatatan: 'Deribit tidak menerbitkan rasio akun long/short resmi',
      tembok: tekTembokBursa(b && b.buku, bukuSemua,
        'Buku order Deribit seketika (100 level diambil), total dalam pita ±2% dari tengah buku; yang berjeda 8 jam hanya open interest-nya.'),
    }, ['mark', 'funding', 'openInterest', 'tembok'], {
      mark: ringkasan.galat, funding: ringkasan.galat, openInterest: ringkasan.galat,
      tembok: (b && b.galat) || bukuSemua.galat,
    });
  });
}

/* --- Binance & Bybit: modul ber-probe, tanpa mengelilingi --- */
/* Satu panggilan resmi BTC; jawaban HTTP yang pasti (200,
   451/403 wilayah, kode lain) di-cache maks 1x/jam — bukan
   retry agresif. Timeout/jaringan BUKAN jawaban: ia dilempar
   ke mundur berlipat tekAmbil, supaya tersendat sesaat saat
   server baru menyala tidak memvonis bursa mati sejam penuh
   (terbukti di uji VM: probe pertama timeout terowongan).
   Tidak ada cermin/proxy/header lokasi. */
function tekProbeBursa(kunci, panggil, sah) {
  return tekAmbil(kunci, TEK_TTL_MULTI.probe, async () => {
    try {
      const r = await panggil();
      if (r.status === 200 && sah(r.json)) return { hidup: true, status: 200, alasan: null };
      if (r.status === 451 || r.status === 403) {
        return { hidup: false, status: r.status, alasan: 'tidak tersedia dari server ini (HTTP ' + r.status + ' wilayah)' };
      }
      return { hidup: false, status: r.status, alasan: 'tidak tersedia dari server ini (HTTP ' + r.status + (r.status === 200 ? ', respons probe tidak sah' : '') + ')' };
    } catch (err) {
      throw err; /* bukan vonis: mundur berlipat tekAmbil yang mengatur coba lagi */
    }
  });
}

/* RAK 27c — BINANCE/BYBIT VIA COINALYZE (server, 12 Des 2026)
   Probe resmi RAK 27b tetap vonis pertama dan tidak berubah: hidup
   = modul langsung lama persis, tanpa Coinalyze sama sekali. Hanya
   bila probe sebuah bursa TIDAK hidup dan env COINALYZE_API_KEY ada,
   baris bursa itu diisi tangan kedua dari API resmi Coinalyze
   (api.coinalyze.net/v1, dokumentasi resminya dibaca 12 Des 2026).
   Tanpa kunci perilaku lama utuh: mati beralasan wilayah. Ini bukan
   mengelilingi blokir bursa — server tidak pernah menyentuh Binance/
   Bybit lewat cermin/proxy; yang dibaca agregator publik yang memang
   menerbitkan datanya dengan kunci kita sendiri, dan kartunya
   berlabel "via sumber cadangan" + atribusi bertautan seperti diminta
   syarat gratisnya. Kunci HANYA dari process.env, dikirim sebagai
   header api_key (tidak pernah query, jadi tidak masuk log URL),
   tidak pernah ditulis ke log/JSON/halaman; pesan galat di bawah
   semuanya kalimat tetap buatan kita, badan respons hulu tidak
   pernah diteruskan.

   Batas jujur sumber ini, semuanya dibawa datanya: tidak ada mark
   price dan tidak ada buku order (mark/tembok null ber-catatan
   "tidak tersedia via sumber cadangan", bukan "belum terambil"); funding
   diterbitkan sebagai PERSEN (0.01 = 0,01%) tanpa interval dan
   tanpa keterangan apakah sudah ternormalisasi 8 jam (situs webnya
   menulis ternormalisasi 8 jam, API-nya diam — kami tidak menebak),
   jadi intervalJam + rate8j null dan funding ini DI LUAR gabungan
   funding; OI-nya tangan kedua dan bisa berjeda dari bursanya,
   fetchedAt diambil dari update data Coinalyze sendiri bila sah,
   bukan jam ambil kita yang lebih segar dari datanya. Long/short
   titik 5 menitan terakhir menurut definisi Coinalyze, tetap tidak
   dicampur antar-bursa.

   Kode bursa dan simbol TIDAK dikarang dari ingatan: /exchanges +
   /future-markets ditanya saat jalan (cache 24 jam), nama bursa
   dicocokkan dari daftar nama yang dikenal (persis didahulukan,
   varian seperti "Binance US" ditolak), pasarnya perpetual +
   margined STABLE + base koin kita + quote USDT, symbol_on_exchange
   persis SYMUSDT didahulukan. Koin yang tidak ketemu = tidak-ada
   beralasan. Respons future-markets bisa besar, jadi helper ini
   batasnya sendiri (16MB) lebih longgar dari 2MB tekHttpsMentah,
   tetap host tetap + deadline keras.

   KUOTA, dihitung sungguhan. Batas resmi 40 panggilan/menit/kunci
   dan TIAP SIMBOL dihitung 1 panggilan (maks 20 simbol/panggilan).
   Paling banyak 10 simbol (5 koin x 2 bursa): OI USD 10 + OI koin
   <=10 (hanya denominasi BASE_ASSET) + funding 10 = <=30, long/
   short <=10, penemuan 2 — dingin penuh bisa 42 dalam semenit,
   dua di atas batas. Karena itu ada penjaga anggaran bergeser
   60 detik di kode ini: semua loader Coinalyze terserialisasi,
   inti (OI+funding) selalu jalan sebelum long/short, dan bagian
   yang tidak muat jatah menit itu DITUNDA apa adanya (null/stale
   beralasan jatah, diisi poll berikutnya begitu jendela bergeser)
   — halaman tidak pernah disuruh menunggu semenit dan 40 tidak
   pernah ditembus, termasuk saat coba-ulang sesudah gagal ikut
   berebut jendela yang sama. TTL: inti 3 menit, long/short
   10 menit, penemuan 24 jam. Laju menetapnya: inti <=30 per
   3 menit = <=10/menit rata-rata, long/short <=10 per 10 menit
   = <=1/menit, penemuan 2/hari — jauh di bawah 40; yang bisa
   mepet hanya ledakan sesaat saat TTL jatuh bersamaan (inti 30 +
   long/short 10 = 40 persis), dan persis di situlah penjaga
   menunda long/short, bukan intinya. 429 = berhenti total:
   Retry-After dihormati sekurang-kurangnya untuk SEMUA endpoint
   Coinalyze, cache lama disajikan stale berlabel, tanpa retry
   agresif. 401 = kunci ditolak, mundur 10 menit, alasannya
   tertulis tanpa menyebut kuncinya. */
const TEK_COINALYZE = {
  ttlPenemuan: 24 * 3600e3, ttlInti: 3 * 60e3, ttlLs: 10 * 60e3,
  batasMenit: 40, jendelaMs: 60000,
};
const TEK_COINALYZE_BURSA = {
  binance: { nama: 'Binance', namaDikenal: ['binance', 'binance futures', 'binance derivative', 'binance derivatives'] },
  bybit: { nama: 'Bybit', namaDikenal: ['bybit', 'bybit futures', 'bybit derivative', 'bybit derivatives'] },
};
const tekCoinalyzeKunci = () => String(process.env.COINALYZE_API_KEY || '').trim() || null;
function tekGalatCoinalyze(pesan, opsi) {
  const e = new Error(pesan);
  e.pesanPengguna = pesan; /* kalimat tetap kita; tidak ada isi hulu/kunci di dalamnya */
  return Object.assign(e, opsi || {});
}
/* Mundur bersama sesudah 429/401: satu endpoint ditolak berarti
   kuncinya yang ditolak, jadi endpoint lain tidak ikut menembak. */
let tekCoinalyzeMundurSampai = 0;
let tekCoinalyzeMundurAlasan = null;
function tekCoinalyzeCekMundur() {
  const sisa = tekCoinalyzeMundurSampai - Date.now();
  if (sisa > 0) throw tekGalatCoinalyze(tekCoinalyzeMundurAlasan || 'Coinalyze sedang dimundurkan', { mundurPersisMs: sisa + 250 });
}
/* Anggaran bergeser: stempel tiap satuan panggilan (1 simbol = 1)
   yang benar-benar ditembakkan. Pemeriksaan dilakukan untuk SELURUH
   bagian sebelum tembakan pertama supaya bagian tidak pernah
   terambil separuh lalu kehabisan jatah di tengah. */
let tekCoinalyzeStempel = [];
function tekCoinalyzePastikanJatah(satuan, bagian) {
  const kini = Date.now();
  tekCoinalyzeStempel = tekCoinalyzeStempel.filter((t) => kini - t < TEK_COINALYZE.jendelaMs);
  if (tekCoinalyzeStempel.length + satuan <= TEK_COINALYZE.batasMenit) return;
  /* Tunggu sampai satuan tertua secukupnya keluar jendela. */
  const harusKeluar = tekCoinalyzeStempel.length + satuan - TEK_COINALYZE.batasMenit;
  const stempelPenentu = tekCoinalyzeStempel[Math.min(harusKeluar, tekCoinalyzeStempel.length) - 1];
  const tunggu = Math.max(1000, stempelPenentu + TEK_COINALYZE.jendelaMs - kini + 250);
  throw tekGalatCoinalyze('jatah Coinalyze menit ini penuh (batas resmi 40 panggilan/menit, tiap simbol dihitung satu) — '
    + bagian + ' ditunda ke poll berikutnya, bukan ditembus', { mundurPersisMs: tunggu });
}
function tekCoinalyzeCatatJatah(satuan) {
  const kini = Date.now();
  for (let i = 0; i < satuan; i++) tekCoinalyzeStempel.push(kini);
}
/* Semua loader Coinalyze satu-satu: anggaran tidak bisa direbut dua
   loader bersamaan, dan urutan inti-sebelum-long/short terjaga
   walau dua permintaan halaman datang berbarengan. Pemegang kunci
   selalu sudah memegang slot gerbang tekTerbatas, jadi tidak ada
   kunci mati. */
let tekAntreCoinalyze = Promise.resolve();
function tekCoinalyzeSerial(loader) {
  const job = tekAntreCoinalyze.then(loader);
  tekAntreCoinalyze = job.catch(() => {});
  return job;
}
/* Helper host tetap api.coinalyze.net. Kunci di header saja; badan
   respons galat tidak pernah dibaca ke pesan apa pun. */
function tekCoinalyzeMentah(pathname, batasUkuran, deadlineMs) {
  const kunci = tekCoinalyzeKunci();
  if (!kunci) return Promise.reject(tekGalatCoinalyze('kunci Coinalyze tidak ada di server ini'));
  return new Promise((resolve, reject) => {
    const req = https.request({
      hostname: 'api.coinalyze.net', path: '/v1' + pathname, method: 'GET',
      headers: { 'User-Agent': 'Mozilla/5.0 (Terminal XAU)', Accept: 'application/json', api_key: kunci },
      timeout: 15000,
    }, (up) => {
      let body = '';
      up.setEncoding('utf8');
      up.on('data', (chunk) => { body += chunk; if (body.length > batasUkuran) req.destroy(new Error('respons Coinalyze terlalu besar')); });
      up.on('end', () => {
        let json = null;
        try { json = JSON.parse(body); } catch (_) { json = null; }
        resolve({ status: up.statusCode, json, retryAfter: up.headers && up.headers['retry-after'] });
      });
    });
    const deadline = setTimeout(() => req.destroy(new Error('Coinalyze timeout')), deadlineMs);
    req.on('close', () => clearTimeout(deadline));
    req.on('timeout', () => req.destroy(new Error('Coinalyze timeout')));
    req.on('error', reject);
    req.end();
  });
}
async function tekCoinalyzeJson(pathname, satuan, opsi) {
  tekCoinalyzeCekMundur();
  tekCoinalyzeCatatJatah(satuan); /* ditembakkan = terhitung, walau gagal */
  const r = await tekCoinalyzeMentah(pathname, (opsi && opsi.batasUkuran) || 2_000_000, (opsi && opsi.deadlineMs) || 15000);
  if (r.status === 429) {
    const detik = Number(r.retryAfter);
    const mundur = (Number.isFinite(detik) && detik > 0 ? detik * 1000 : 60000) + 250;
    tekCoinalyzeMundurSampai = Date.now() + mundur;
    tekCoinalyzeMundurAlasan = 'Coinalyze membatasi laju (HTTP 429) — berhenti selama Retry-After-nya, yang disajikan cache terakhir';
    throw tekGalatCoinalyze(tekCoinalyzeMundurAlasan, { mundurMinMs: mundur });
  }
  if (r.status === 401) {
    tekCoinalyzeMundurSampai = Date.now() + 10 * 60e3;
    tekCoinalyzeMundurAlasan = 'kunci Coinalyze ditolak (HTTP 401) — periksa COINALYZE_API_KEY di server';
    throw tekGalatCoinalyze(tekCoinalyzeMundurAlasan, { mundurMinMs: 10 * 60e3 });
  }
  if (r.status !== 200) throw tekGalatCoinalyze('Coinalyze membalas HTTP ' + r.status);
  if (r.json == null) throw tekGalatCoinalyze('respons Coinalyze rusak');
  return r.json;
}
const tekCoinalyzeSimbolQuery = (daftar) => daftar.map((x) => encodeURIComponent(x.simbol)).join(',');
/* Waktu data yang sah: update Coinalyze dipakai apa adanya (tidak
   pernah diganti jam ambil yang lebih segar), kecuali rusak/
   mustahil — barulah jam ambil cache, satu-satunya yang diketahui. */
function tekWaktuDataCoinalyze(update, diambilPada) {
  const u = tekAngka(update);
  if (!u || !diambilPada) return diambilPada || null;
  if (u > diambilPada + 5 * 60e3 || u < diambilPada - 30 * 24 * 3600e3) return diambilPada;
  return Math.min(u, diambilPada);
}

/* Penemuan: kode bursa + simbol pasar kita dari API-nya sendiri. */
function tekCoinalyzePenemuan() {
  return tekAmbil('tek:coinalyze-penemuan', TEK_COINALYZE.ttlPenemuan, () => tekCoinalyzeSerial(async () => {
    tekCoinalyzeCekMundur();
    tekCoinalyzePastikanJatah(2, 'penemuan simbol Coinalyze');
    const bursa = await tekCoinalyzeJson('/exchanges', 1);
    const pasarSemua = await tekCoinalyzeJson('/future-markets', 1, { batasUkuran: 16_000_000, deadlineMs: 20000 });
    if (!Array.isArray(bursa) || !Array.isArray(pasarSemua)) throw tekGalatCoinalyze('daftar bursa/pasar Coinalyze rusak');
    const rapikan = (x) => String(x || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const perBursa = {};
    for (const [id, def] of Object.entries(TEK_COINALYZE_BURSA)) {
      /* Persis didahulukan; nama di luar daftar dikenal (varian
         wilayah/spot/dsb) tidak pernah dipilih diam-diam. */
      let terpilih = null;
      for (const nama of def.namaDikenal) {
        terpilih = bursa.find((b) => b && rapikan(b.name) === nama && b.code != null && String(b.code) !== '');
        if (terpilih) break;
      }
      if (!terpilih) { perBursa[id] = { kode: null, pasar: {} }; continue; }
      const pasar = {};
      for (const sym of TEK_KOIN_MULTI) {
        const sasaran = sym + 'USDT';
        const calon = pasarSemua.filter((m) => m
          && String(m.exchange) === String(terpilih.code)
          && Boolean(m.is_perpetual) && String(m.margined || '').toUpperCase() === 'STABLE'
          && String(m.base_asset || '').toUpperCase() === sym
          && String(m.quote_asset || '').toUpperCase() === 'USDT'
          && typeof m.symbol === 'string' && m.symbol.length > 0 && m.symbol.length <= 80);
        const nilai = (m) => {
          const diBursa = String(m.symbol_on_exchange || '');
          if (diBursa === sasaran) return 0;
          if (diBursa.toUpperCase() === sasaran) return 1;
          if (diBursa.toUpperCase().startsWith(sasaran)) return 2;
          return 3;
        };
        calon.sort((a, b) => nilai(a) - nilai(b)
          || String(a.symbol_on_exchange || '').length - String(b.symbol_on_exchange || '').length
          || String(a.symbol).localeCompare(String(b.symbol)));
        const m = calon[0];
        if (m) {
          pasar[sym] = {
            simbol: m.symbol,
            simbolDiBursa: String(m.symbol_on_exchange || sasaran),
            denominasi: String(m.oi_lq_vol_denominated_in || '').toUpperCase() || null,
            adaLs: Boolean(m.has_long_short_ratio_data),
          };
        }
      }
      perBursa[id] = { kode: String(terpilih.code), pasar };
    }
    /* Bila nama resminya di luar daftar dikenal, log server menyebut
       nama yang tersedia supaya daftarnya bisa diperbaiki dari bukti,
       bukan tebakan (nama bursa publik, bukan rahasia). */
    const hilang = Object.entries(perBursa).filter(([, b]) => !b.kode).map(([id]) => id);
    if (hilang.length) console.error('[tekanan] Coinalyze: ' + hilang.join('+')
      + ' tidak ketemu di /exchanges; nama tersedia: '
      + bursa.map((b) => String(b && b.name || '?')).join(', ').slice(0, 500));
    return { perBursa };
  }));
}

/* Satu rangkaian bersama untuk bursa yang probe-nya mati: penemuan
   -> inti (OI USD + OI koin + funding, semua simbol sekaligus) ->
   long/short. Berurutan dengan sengaja supaya prioritas kuotanya
   nyata, bukan siapa cepat dia dapat. Kunci cache memuat daftar
   bursa-nya: bursa yang baru mati tidak dilayani cache bursa lain. */
async function tekCoinalyzeSemua(ids) {
  const penemuan = await tekCoinalyzePenemuan();
  if (!penemuan.data) return { penemuan, inti: null, ls: null };
  const daftar = [];
  for (const id of ids) {
    const b = penemuan.data.perBursa[id];
    if (!b || !b.kode) continue;
    for (const sym of TEK_KOIN_MULTI) if (b.pasar[sym]) daftar.push({ id, sym, ...b.pasar[sym] });
  }
  if (!daftar.length) return { penemuan, inti: null, ls: null };
  const akhiran = ids.join('+');
  const inti = await tekAmbil('tek:coinalyze-inti:' + akhiran, TEK_COINALYZE.ttlInti, () => tekCoinalyzeSerial(async () => {
    tekCoinalyzeCekMundur();
    const koinDasar = daftar.filter((x) => x.denominasi === 'BASE_ASSET');
    tekCoinalyzePastikanJatah(daftar.length * 2 + koinDasar.length, 'open interest + funding Coinalyze');
    const peta = (rows, label) => {
      if (!Array.isArray(rows)) throw tekGalatCoinalyze(label + ' Coinalyze rusak');
      const per = {};
      for (const r of rows) if (r && typeof r.symbol === 'string') per[r.symbol] = r;
      return per;
    };
    const oiUsd = peta(await tekCoinalyzeJson(
      '/open-interest?symbols=' + tekCoinalyzeSimbolQuery(daftar) + '&convert_to_usd=true', daftar.length), 'open interest');
    /* Nilai asli hanya ditanya untuk yang denominasinya koin dasar;
       CONTRACTS/QUOTE_ASSET tidak disamarkan jadi jumlah koin. */
    const oiKoin = koinDasar.length ? peta(await tekCoinalyzeJson(
      '/open-interest?symbols=' + tekCoinalyzeSimbolQuery(koinDasar) + '&convert_to_usd=false', koinDasar.length), 'open interest koin') : {};
    const funding = peta(await tekCoinalyzeJson(
      '/funding-rate?symbols=' + tekCoinalyzeSimbolQuery(daftar), daftar.length), 'funding');
    const perSimbol = {};
    for (const x of daftar) {
      perSimbol[x.simbol] = {
        oiUsd: oiUsd[x.simbol] ? { nilai: tekAngka(oiUsd[x.simbol].value), update: tekAngka(oiUsd[x.simbol].update) } : null,
        oiKoin: oiKoin[x.simbol] ? { nilai: tekAngka(oiKoin[x.simbol].value), update: tekAngka(oiKoin[x.simbol].update) } : null,
        funding: funding[x.simbol] ? { persen: tekAngka(funding[x.simbol].value), update: tekAngka(funding[x.simbol].update) } : null,
      };
    }
    if (!Object.values(perSimbol).some((d) => (d.oiUsd && d.oiUsd.nilai > 0) || (d.funding && d.funding.persen != null))) {
      throw tekGalatCoinalyze('open interest + funding Coinalyze kosong untuk semua simbol kita');
    }
    return { perSimbol };
  }));
  const daftarLs = daftar.filter((x) => x.adaLs);
  const ls = daftarLs.length ? await tekAmbil('tek:coinalyze-ls:' + akhiran, TEK_COINALYZE.ttlLs, () => tekCoinalyzeSerial(async () => {
    tekCoinalyzeCekMundur();
    tekCoinalyzePastikanJatah(daftarLs.length, 'long/short Coinalyze');
    const sampai = Math.floor(Date.now() / 1000);
    const rows = await tekCoinalyzeJson('/long-short-ratio-history?symbols=' + tekCoinalyzeSimbolQuery(daftarLs)
      + '&interval=5min&from=' + (sampai - 3 * 3600) + '&to=' + sampai, daftarLs.length);
    if (!Array.isArray(rows)) throw tekGalatCoinalyze('long/short Coinalyze rusak');
    const perSimbol = {};
    for (const r of rows) {
      if (!r || typeof r.symbol !== 'string' || !Array.isArray(r.history)) continue;
      /* Urut naik menurut dokumentasi; tetap dipilih titik sah
         ber-t terbesar supaya urutan yang meleset tidak mengecoh. */
      const titik = r.history
        .map((t) => ({ t: tekAngka(t && t.t), l: tekAngka(t && t.l), s: tekAngka(t && t.s) }))
        .filter((t) => t.t > 0 && t.l != null && t.s != null && t.l >= 0 && t.l <= 100 && t.s >= 0 && t.s <= 100)
        .sort((a, b) => a.t - b.t);
      if (titik.length) perSimbol[r.symbol] = titik[titik.length - 1];
    }
    return { perSimbol };
  })) : null;
  return { penemuan, inti, ls };
}

const TEK_COINALYZE_MARK = 'Mark price tidak tersedia via sumber cadangan — API-nya tidak menerbitkan mark price, jadi tidak dikarang dari bursa lain. Harga acuan koin ini tetap dari bursa utamanya di atas.';
const TEK_COINALYZE_TEMBOK = 'Tembok order tidak tersedia via sumber cadangan — API-nya tidak menerbitkan buku order, jadi antrean bursa ini tidak ikut tembok gabungan dan tidak dihitung nol.';
/* Baris satu bursa via sumber cadangan, atau null bila jalurnya memang
   tidak jalan (tanpa kunci) supaya pemanggil memakai baris mati
   lama persis. Hidup = OI + funding ada; mark/tembok/long-short
   bukan yang diharapkan di jalur ini. */
async function tekBarisCoinalyze(id, sym, janji, alasanLangsung) {
  const c = janji ? await janji : null;
  if (!c) return null;
  const nama = TEK_COINALYZE_BURSA[id].nama;
  const kontrak = sym + 'USDT';
  const tambahan = { sumber: 'Coinalyze', markCatatan: TEK_COINALYZE_MARK, tembokCatatan: TEK_COINALYZE_TEMBOK };
  if (!c.penemuan.data) {
    return tekBarisMati(id, nama, 'mati', alasanLangsung + '; jalur via sumber cadangan juga gagal — '
      + (c.penemuan.galat || 'penemuan simbol Coinalyze belum berhasil'), kontrak, tambahan);
  }
  const b = c.penemuan.data.perBursa[id];
  if (!b || !b.kode) {
    return tekBarisMati(id, nama, 'mati', alasanLangsung
      + '; ' + nama + ' juga tidak ketemu di daftar bursa sumber cadangan dengan nama yang dikenal', kontrak, tambahan);
  }
  const pasar = b.pasar[sym];
  if (!pasar) {
    return tekBarisMati(id, nama, 'tidak-ada',
      kontrak + ' perpetual USDT tidak ketemu di daftar pasar ' + nama + ' menurut sumber cadangan', kontrak, tambahan);
  }
  const inti = c.inti;
  const d = inti && inti.data ? inti.data.perSimbol[pasar.simbol] : null;
  const galatInti = (inti && inti.galat) || 'data sumber cadangan belum terambil';
  let openInterest = null;
  if (d && d.oiUsd && d.oiUsd.nilai > 0) {
    const koin = pasar.denominasi === 'BASE_ASSET' && d.oiKoin && d.oiKoin.nilai > 0 ? d.oiKoin.nilai : null;
    const waktuUsd = tekWaktuDataCoinalyze(d.oiUsd.update, inti.fetchedAt);
    const waktuKoin = koin ? tekWaktuDataCoinalyze(d.oiKoin.update, inti.fetchedAt) : null;
    openInterest = {
      usd: tekBulat(d.oiUsd.nilai, 2), koin,
      /* Umur dari data tertua yang ditampilkan, bukan jam ambil. */
      fetchedAt: waktuKoin ? Math.min(waktuUsd, waktuKoin) : waktuUsd,
      stale: Boolean(inti.stale),
      catatan: 'Open interest ' + nama + ' via sumber cadangan (tangan kedua, bisa berjeda dari bursanya); nilai USD konversi sumber cadangan'
        + (koin ? ', jumlah koin nilai aslinya.' : pasar.denominasi === 'BASE_ASSET'
          ? '; jumlah koinnya tidak ikut terambil kali ini, jadi tidak diturunkan dari harga bursa lain.'
          : '; jumlah koin tidak ditampilkan karena denominasi aslinya ' + (pasar.denominasi || 'tidak disebut') + ', bukan koin dasar.'),
    };
  }
  let funding = null;
  if (d && d.funding && d.funding.persen != null) {
    funding = {
      /* API menerbitkan persen (0.01 = 0,01%); JSON kita desimal
         seperti bursa lain. Interval tidak diterbitkan, jadi
         rate8j null — bukan ditebak 8 jam. */
      rate: tekBulat(d.funding.persen / 100, 12), intervalJam: null, rate8j: null,
      waktuBayarBerikutnya: null,
      fetchedAt: tekWaktuDataCoinalyze(d.funding.update, inti.fetchedAt),
      stale: Boolean(inti.stale),
      catatan: 'Funding ' + nama + ' menurut sumber cadangan. Interval bayarnya tidak diterbitkan API sumber cadangan dan tidak ditulis apakah angka ini sudah ternormalisasi 8 jam, jadi setara 8 jamnya tidak ditebak dan funding ini tidak ikut gabungan funding — baca sebagai tanda arah siapa membayar, bukan angka yang adil dibandingkan antar-bursa.',
    };
  }
  let longShort = null; let longShortCatatan = null;
  if (!pasar.adaLs) {
    longShortCatatan = 'sumber cadangan menyatakan kontrak ini tidak punya data long/short — tidak dikarang dari bursa lain.';
  } else {
    const t = c.ls && c.ls.data ? c.ls.data.perSimbol[pasar.simbol] : null;
    if (t) {
      const waktuData = t.t * 1000;
      longShort = {
        pctLong: tekBulat(t.l, 3), pctShort: tekBulat(t.s, 3), waktuData,
        fetchedAt: tekWaktuDataCoinalyze(waktuData, c.ls.fetchedAt),
        stale: Boolean(c.ls.stale),
        cakupan: 'long vs short kontrak ini di ' + nama + ' menurut sumber cadangan (titik 5 menitan terakhir, definisi dan populasi sumber cadangan; tidak dicampur bursa lain)',
      };
    } else {
      longShortCatatan = 'Long/short via sumber cadangan belum tampil — '
        + ((c.ls && c.ls.galat) || 'riwayat 5 menitan kontrak ini kosong dari sumber cadangan') + '.';
    }
  }
  return tekSelesaikanBursa({
    id, nama, kontrak, ...tambahan,
    ...(pasar.simbol !== kontrak ? { simbolSumber: pasar.simbol } : {}),
    mark: null, funding, openInterest, longShort, longShortCatatan, tembok: null,
  }, ['funding', 'openInterest'], {
    funding: d ? 'funding kontrak ini kosong dari sumber cadangan' : galatInti,
    openInterest: d ? 'open interest kontrak ini kosong dari sumber cadangan' : galatInti,
  });
}

async function tekBursaBinance(sym, janjiProbe, janjiFundingInfo, janjiCoinalyze) {
  const simbol = sym + 'USDT';
  const probe = await janjiProbe;
  if (!probe.data || !probe.data.hidup) {
    const alasan = (probe.data && probe.data.alasan) || 'tidak tersedia dari server ini (' + (probe.galat || 'probe belum berhasil') + ')';
    /* RAK 27c: tangan kedua hanya bila kuncinya ada; null = lama persis. */
    return (await tekBarisCoinalyze('binance', sym, janjiCoinalyze, alasan))
      || tekBarisMati('binance', 'Binance', 'mati', alasan, simbol);
  }
  const premium = await tekAmbil('tek:binance-premium:' + sym, TEK_TTL_MULTI.ticker, async () => {
    const r = await binanceMentah('/fapi/v1/premiumIndex?symbol=' + simbol);
    if (r.status === 400) return { tidakAda: true }; /* simbol tidak terdaftar, mis. diverifikasi untuk HYPE */
    if (r.status !== 200) throw new Error('Binance HTTP ' + r.status);
    const d = r.json;
    if (!d || !(tekAngka(d.markPrice) > 0)) throw new Error('premiumIndex Binance ' + sym + ' kosong');
    return { mark: tekAngka(d.markPrice), rate: tekAngka(d.lastFundingRate), bayar: tekAngka(d.nextFundingTime) };
  });
  if (premium.data && premium.data.tidakAda) {
    return tekBarisMati('binance', 'Binance', 'tidak-ada', simbol + ' tidak terdaftar di Binance Futures', simbol);
  }
  const [oi, ls, buku, fundingInfo] = await Promise.all([
    tekAmbil('tek:binance-oi:' + sym, TEK_TTL_MULTI.ticker, async () => {
      const d = await binanceGetJson('/fapi/v1/openInterest?symbol=' + simbol);
      if (!d || !(tekAngka(d.openInterest) > 0)) throw new Error('open interest Binance ' + sym + ' kosong');
      return { koin: tekAngka(d.openInterest), waktuBursa: tekAngka(d.time) };
    }),
    tekAmbil('tek:binance-ls:' + sym, TEK_TTL_MULTI.longShort, async () => {
      const rows = await binanceGetJson('/futures/data/globalLongShortAccountRatio?symbol=' + simbol + '&period=5m&limit=1');
      const d = Array.isArray(rows) && rows[rows.length - 1];
      const pctLong = d ? tekPersen(tekAngka(d.longAccount)) : null;
      const pctShort = d ? tekPersen(tekAngka(d.shortAccount)) : null;
      if (pctLong == null || pctShort == null) throw new Error('long/short Binance ' + sym + ' kosong');
      return { pctLong, pctShort, waktuData: tekAngka(d.timestamp) };
    }),
    tekAmbil('tek:binance-buku:' + sym, TEK_TTL_MULTI.buku, async () => {
      const d = await binanceGetJson('/fapi/v1/depth?symbol=' + simbol + '&limit=500');
      const level = (a) => (Array.isArray(a) ? a : []).map((r) => ({ harga: tekAngka(r[0]), koin: tekAngka(r[1]) || 0, order: null }));
      return tekRingkasBukuUrut(level(d && d.bids), level(d && d.asks), tekAngka(d && d.E));
    }),
    janjiFundingInfo,
  ]);
  /* Interval resmi dari fundingInfo (absen dari daftar = 8 jam);
     fundingInfo gagal = interval tidak diketahui, rate8j null —
     tidak ditebak 8 untuk simbol yang bisa saja 4 jam. */
  const intervalJam = fundingInfo && fundingInfo.data
    ? (fundingInfo.data.perSimbol[simbol] || 8) : null;
  return tekSelesaikanBursa({
    id: 'binance', nama: 'Binance', kontrak: simbol,
    mark: premium.data ? tekMarkBursa(premium.data.mark, premium) : null,
    funding: premium.data ? tekFundingBursa(premium.data.rate, intervalJam, premium.data.bayar, premium,
      intervalJam ? null : 'Interval funding Binance gagal diambil, rate8j tidak ditebak.') : null,
    openInterest: oi.data && premium.data ? {
      usd: tekBulat(oi.data.koin * premium.data.mark, 2), koin: oi.data.koin,
      fetchedAt: oi.fetchedAt, stale: Boolean(oi.stale),
      catatan: 'openInterest Binance (koin, satu sisi) × mark price',
    } : null,
    longShort: ls.data ? {
      ...ls.data, fetchedAt: ls.fetchedAt, stale: Boolean(ls.stale),
      cakupan: 'akun long vs short kontrak ini di Binance saja (globalLongShortAccountRatio 5m)',
    } : null,
    tembok: tekTembokBursa(buku.data, buku,
      'Buku order Binance 500 level per sisi, total dalam pita ±2% dari tengah buku; 500 level koin besar biasanya habis sebelum tepi pita, jadi perhatikan tanda pita terpotong.'),
  }, ['mark', 'funding', 'openInterest', 'longShort', 'tembok'],
  { mark: premium.galat, funding: premium.galat, openInterest: oi.galat || premium.galat, longShort: ls.galat, tembok: buku.galat });
}
async function tekBursaBybit(sym, janjiProbe, janjiCoinalyze) {
  const simbol = sym + 'USDT';
  const probe = await janjiProbe;
  if (!probe.data || !probe.data.hidup) {
    const alasan = (probe.data && probe.data.alasan) || 'tidak tersedia dari server ini (' + (probe.galat || 'probe belum berhasil') + ')';
    return (await tekBarisCoinalyze('bybit', sym, janjiCoinalyze, alasan))
      || tekBarisMati('bybit', 'Bybit', 'mati', alasan, simbol);
  }
  const ticker = await tekAmbil('tek:bybit-ticker:' + sym, TEK_TTL_MULTI.ticker, async () => {
    const r = await bybitMentah('/v5/market/tickers?category=linear&symbol=' + simbol);
    if (r.status !== 200) throw new Error('Bybit HTTP ' + r.status);
    const j = r.json;
    const d = j && j.result && Array.isArray(j.result.list) ? j.result.list[0] : null;
    if (!d) {
      if (j && (Number(j.retCode) === 10001 || Number(j.retCode) === 0)) return { tidakAda: true };
      throw new Error('ticker Bybit ' + sym + ' kosong (retCode ' + (j && j.retCode) + ')');
    }
    if (Number(j.retCode) !== 0) throw new Error('ticker Bybit ' + sym + ' kosong (retCode ' + j.retCode + ')');
    if (!(tekAngka(d.markPrice) > 0)) throw new Error('ticker Bybit ' + sym + ' kosong');
    return {
      mark: tekAngka(d.markPrice), rate: tekAngka(d.fundingRate),
      bayar: tekAngka(d.nextFundingTime), intervalJam: tekAngka(d.fundingIntervalHour),
      /* WAJIB single: openInterest biasa Bybit dua sisi (2x)
         sejak Jun 2026. Single tidak ada = OI null, bukan dibagi
         dua diam-diam. */
      oiKoin: tekAngka(d.singleOpenInterest), oiUsd: tekAngka(d.singleOpenInterestValue),
    };
  });
  if (ticker.data && ticker.data.tidakAda) {
    return tekBarisMati('bybit', 'Bybit', 'tidak-ada', simbol + ' tidak terdaftar di Bybit linear', simbol);
  }
  const tekBybitHasil = (j, label) => {
    if (!j || Number(j.retCode) !== 0 || !j.result) throw new Error(label + ' kosong (retCode ' + (j && j.retCode) + ')');
    return j.result;
  };
  const [ls, buku] = await Promise.all([
    tekAmbil('tek:bybit-ls:' + sym, TEK_TTL_MULTI.longShort, async () => {
      const hasil = tekBybitHasil(await bybitGetJson('/v5/market/account-ratio?category=linear&symbol=' + simbol + '&period=5min&limit=1'), 'long/short Bybit ' + sym);
      const d = Array.isArray(hasil.list) && hasil.list[0];
      const pctLong = d ? tekPersen(tekAngka(d.buyRatio)) : null;
      const pctShort = d ? tekPersen(tekAngka(d.sellRatio)) : null;
      if (pctLong == null || pctShort == null) throw new Error('long/short Bybit ' + sym + ' kosong');
      return { pctLong, pctShort, waktuData: tekAngka(d.timestamp) };
    }),
    tekAmbil('tek:bybit-buku:' + sym, TEK_TTL_MULTI.buku, async () => {
      const hasil = tekBybitHasil(await bybitGetJson('/v5/market/orderbook?category=linear&symbol=' + simbol + '&limit=500'), 'buku Bybit ' + sym);
      const level = (a) => (Array.isArray(a) ? a : []).map((r) => ({ harga: tekAngka(r[0]), koin: tekAngka(r[1]) || 0, order: null }));
      return tekRingkasBukuUrut(level(hasil.b), level(hasil.a), tekAngka(hasil.ts));
    }),
  ]);
  return tekSelesaikanBursa({
    id: 'bybit', nama: 'Bybit', kontrak: simbol,
    mark: ticker.data ? tekMarkBursa(ticker.data.mark, ticker) : null,
    funding: ticker.data ? tekFundingBursa(ticker.data.rate, ticker.data.intervalJam, ticker.data.bayar, ticker) : null,
    openInterest: ticker.data && ticker.data.oiKoin > 0 ? {
      usd: tekBulat(ticker.data.oiUsd > 0 ? ticker.data.oiUsd : ticker.data.oiKoin * ticker.data.mark, 2),
      koin: ticker.data.oiKoin,
      fetchedAt: ticker.fetchedAt, stale: Boolean(ticker.stale),
      catatan: 'singleOpenInterest Bybit (satu sisi; openInterest biasanya dua sisi/2x sejak Jun 2026 dan tidak dipakai)',
    } : null,
    longShort: ls.data ? {
      ...ls.data, fetchedAt: ls.fetchedAt, stale: Boolean(ls.stale),
      cakupan: 'akun long vs short kontrak ini di Bybit saja (account-ratio 5 menit)',
    } : null,
    tembok: tekTembokBursa(buku.data, buku,
      'Buku order Bybit 500 level per sisi, total dalam pita ±2% dari tengah buku; 500 level koin besar biasanya habis sebelum tepi pita, jadi perhatikan tanda pita terpotong.'),
  }, ['mark', 'funding', 'openInterest', 'longShort', 'tembok'],
  { mark: ticker.galat, funding: ticker.galat, openInterest: ticker.galat, longShort: ls.galat, tembok: buku.galat });
}

/* Semua loader bersama + probe dimulai sekali per permintaan;
   cache tekAmbil yang memutuskan mana yang benar-benar ditanya. */
function tekMulaiMulti() {
  const probeBinance = tekProbeBursa('tek:probe-binance',
    () => binanceMentah('/fapi/v1/premiumIndex?symbol=BTCUSDT'),
    (j) => Boolean(j && tekAngka(j.markPrice) > 0));
  const probeBybit = tekProbeBursa('tek:probe-bybit',
    () => bybitMentah('/v5/market/tickers?category=linear&symbol=BTCUSDT'),
    (j) => Boolean(j && Number(j.retCode) === 0 && j.result && Array.isArray(j.result.list) && j.result.list.length));
  const deribitRingkasan = tekDeribitRingkasan();
  return {
    lsBitget: tekLsBitgetSemua(),
    hlCtxs: tekHlSemua(),
    deribitRingkasan,
    /* Buku Deribit antre SESUDAH ringkasannya: semua panggilan
       Deribit toh terserialisasi ≤1/detik, menjalankannya
       bersamaan hanya membuang satu slot gerbang untuk menunggu. */
    deribitBuku: deribitRingkasan.then(() => tekDeribitBukuSemua()),
    probeBinance, probeBybit,
    /* fundingInfo hanya ditanya bila probe Binance hidup. */
    fundingInfoBinance: probeBinance.then((p) => (p.data && p.data.hidup
      ? tekAmbil('tek:binance-funding-info', TEK_TTL_MULTI.fundingInfoBinance, async () => {
        const rows = await binanceGetJson('/fapi/v1/fundingInfo');
        if (!Array.isArray(rows)) throw new Error('fundingInfo Binance kosong');
        const perSimbol = {};
        for (const d of rows) if (d && d.symbol) perSimbol[d.symbol] = tekAngka(d.fundingIntervalHours);
        return { perSimbol };
      })
      : null)),
    /* RAK 27c: Coinalyze hanya ditanya untuk bursa yang probe-nya
       tidak hidup, dan hanya bila kuncinya ada. Kedua probe hidup
       atau tanpa kunci = null, nol panggilan, perilaku lama utuh. */
    coinalyze: Promise.all([probeBinance, probeBybit]).then(([b, y]) => {
      const mati = [
        ...(b.data && b.data.hidup ? [] : ['binance']),
        ...(y.data && y.data.hidup ? [] : ['bybit']),
      ];
      return mati.length && tekCoinalyzeKunci() ? tekCoinalyzeSemua(mati) : null;
    }),
  };
}

/* Gabungan jujur per koin — lihat aturan di kepala RAK 27b.
   Per metrik hanya bursa yang metriknya benar-benar ada yang
   ikut (bursa 'sebagian' yang OI-nya segar tetap dihitung
   OI-nya; yang tidak pernah ikut adalah angka null/mati), dan
   nama cakupannya selalu dikirim di samping jumlahnya. */
function tekGabungan(sym, bursa) {
  const seketika = new Set(['okx', 'bitget', 'hyperliquid', 'binance', 'bybit']);
  const oiBaris = bursa.filter((b) => seketika.has(b.id) && b.openInterest && b.openInterest.usd > 0);
  const fundingBaris = oiBaris.filter((b) => b.funding && b.funding.rate8j != null);
  const tembokBaris = bursa.filter((b) => b.tembok);
  const adaDeribit = bursa.some((b) => b.id.startsWith('deribit'));
  const terpotong = tembokBaris.filter((b) => b.tembok.pitaTerpotongBid || b.tembok.pitaTerpotongAsk).map((b) => b.nama);
  const bobot = fundingBaris.reduce((n, b) => n + b.openInterest.usd, 0);
  /* RAK 27c: cakupan tangan kedua disebut apa adanya di tiap metrik.
     Funding Coinalyze rate8j-nya null, jadi saringan fundingBaris
     di atas sudah meninggalkannya — catatan ini yang mengakuinya. */
  const oiViaCoinalyze = oiBaris.filter((b) => b.sumber === 'Coinalyze').map((b) => b.nama);
  const oiTanpaKoin = oiBaris.filter((b) => !(b.openInterest.koin > 0)).map((b) => b.nama);
  const fundingViaCoinalyze = bursa.filter((b) => b.sumber === 'Coinalyze' && b.funding).map((b) => b.nama);
  const tembokViaCoinalyze = bursa.filter((b) => b.sumber === 'Coinalyze' && !b.tembok
    && (b.status === 'hidup' || b.status === 'sebagian')).map((b) => b.nama);
  return {
    bursaHidup: bursa.filter((b) => b.status === 'hidup' || b.status === 'sebagian').map((b) => b.nama),
    bursaMati: bursa.filter((b) => b.status === 'mati' || b.status === 'tidak-ada')
      .map((b) => ({ nama: b.nama, alasan: b.alasan })),
    oiUsd: oiBaris.length ? tekBulat(oiBaris.reduce((n, b) => n + b.openInterest.usd, 0), 2) : null,
    /* Jumlah koin hanya bila SEMUA baris OI yang terhitung punya
       jumlah koin; yang hilang tidak pernah dihitung nol diam-diam. */
    oiKoin: oiBaris.length && !oiTanpaKoin.length
      ? tekBulat(oiBaris.reduce((n, b) => n + b.openInterest.koin, 0), 8) : null,
    oiBursa: oiBaris.map((b) => b.nama),
    oiCatatan: 'Jumlah open interest seketika ' + (oiBaris.map((b) => b.nama).join(' + ') || 'tidak ada bursa yang menjawab')
      + '. ' + (adaDeribit
        ? 'Deribit di luar jumlah karena open interest resminya berjeda 8 jam; angkanya tampil per bursa.'
        : 'Deribit tidak dimasukkan untuk ' + sym + ' (volume kecil).')
      + (oiViaCoinalyze.length
        ? ' ' + oiViaCoinalyze.join(' + ') + ' masuk jumlah ini via sumber cadangan (tangan kedua karena jalur langsung server ini ke sana tidak tembus; angkanya bisa berjeda dari bursanya, umurnya tertulis di kartunya).'
        : '')
      + (oiTanpaKoin.length
        ? ' Jumlah koin gabungan tidak ditampilkan karena open interest ' + oiTanpaKoin.join(', ') + ' datang tanpa jumlah koin — yang hilang tidak dihitung nol; jumlah USD-nya tetap lengkap untuk cakupan di atas.'
        : '')
      + ' Bursa mati tidak dihitung nol, ia tidak ikut — jadi ini cakupan bursa yang menjawab server ini, bukan seluruh pasar dunia.',
    funding8j: bobot > 0
      ? tekBulat(fundingBaris.reduce((n, b) => n + b.funding.rate8j * b.openInterest.usd, 0) / bobot, 12) : null,
    fundingBursa: fundingBaris.map((b) => b.nama),
    fundingCatatan: 'Rata-rata funding tertimbang open interest USD dari '
      + (fundingBaris.map((b) => b.nama).join(' + ') || 'tidak ada bursa')
      + ', semua rate dinormalisasi ke 8 jam dulu (Hyperliquid per jam, interval lain dibaca dari bursanya).'
      + (adaDeribit ? ' Deribit di luar: funding kontinu ber-damper ±0,025% dan open interest-nya berjeda 8 jam.' : '')
      + (fundingViaCoinalyze.length
        ? ' ' + fundingViaCoinalyze.join(' + ') + ' via sumber cadangan juga di luar gabungan funding ini: interval bayarnya tidak diterbitkan API sumber cadangan dan tidak ditulis apakah ratenya sudah ternormalisasi 8 jam, jadi menimbangnya akan mengarang ketepatan — angkanya tampil per kartu di bawah.'
        : '')
      + ' Long/short sengaja tidak dicampur — populasi akun tiap bursa berbeda.',
    tembokBidUsd: tembokBaris.length ? tekBulat(tembokBaris.reduce((n, b) => n + b.tembok.totalBidUsd, 0), 2) : null,
    tembokAskUsd: tembokBaris.length ? tekBulat(tembokBaris.reduce((n, b) => n + b.tembok.totalAskUsd, 0), 2) : null,
    tembokBursa: tembokBaris.map((b) => b.nama),
    tembokCatatan: 'Total antrean pita ±2% dari tengah buku masing-masing: '
      + (tembokBaris.map((b) => b.nama).join(' + ') || 'tidak ada buku yang menjawab')
      + (tembokBaris.some((b) => b.id.startsWith('deribit')) ? ' (buku Deribit seketika, jadi boleh ikut; yang berjeda hanya OI-nya)' : '')
      + '. ' + (terpotong.length
        ? 'Pita terpotong di ' + terpotong.join(', ') + ' — level yang diambil habis sebelum tepi ±2%, jadi total gabungan ini batas bawah, bukan seluruh antrean.'
        : 'Semua buku menjangkau tepi pita.')
      + (tembokViaCoinalyze.length
        ? ' Tembok ' + tembokViaCoinalyze.join(' + ') + ' tidak tersedia via sumber cadangan (API-nya tanpa buku order), jadi antreannya tidak ada di total ini dan tidak dihitung nol.'
        : '')
      + ' Snapshot sesaat: order bisa ditarik atau sekadar pameran.',
    dibuatPada: Date.now(),
  };
}

async function tekananPasar() {
  /* EVAA, OKX, dan bursa RAK 27b tidak saling menunggu: semua
     mulai bersamaan, gerbang 4 panggilan yang mengatur
     kerapatannya. Per koin field lama OKX dan baris bursa lain
     dirakit sesudah keduanya selesai; satu bursa tersendat jadi
     baris mati/sebagian beralasan, bukan halaman gagal. */
  const janjiEvaa = tekKoinEvaa().then((k) => ({
    ...k,
    bursa: [tekBursaDariLama(k, 'gate', 'Gate',
      'Buku order Gate 300 level per sisi (batas keras Gate), total dalam pita ±2% dari tengah buku.')],
    gabungan: null, /* satu bursa saja: gabungan akan jadi dusta */
  }));
  const janjiBersamaOkx = tekBersamaOkx();
  const multi = tekMulaiMulti();
  const koin = await Promise.all([
    ...FUT_INSTS.map(async (inst) => {
      const sym = inst.split('-')[0];
      const [k, bitget, hyperliquid, deribit, binance, bybit] = await Promise.all([
        janjiBersamaOkx.then((bersama) => tekKoinOkx(inst, bersama)),
        tekBursaBitget(sym, multi.lsBitget),
        tekBursaHyperliquid(sym, multi.hlCtxs),
        tekBursaDeribit(sym, multi.deribitRingkasan, multi.deribitBuku),
        tekBursaBinance(sym, multi.probeBinance, multi.fundingInfoBinance, multi.coinalyze),
        tekBursaBybit(sym, multi.probeBybit, multi.coinalyze),
      ]);
      const bursa = [
        tekBursaDariLama(k, 'okx', 'OKX',
          'Buku order OKX books-full 5.000 level per sisi, total dalam pita ±2% dari tengah buku.'),
        bitget, hyperliquid, ...deribit, binance, bybit,
      ];
      return { ...k, bursa, gabungan: tekGabungan(sym, bursa) };
    }),
    janjiEvaa,
  ]);
  return {
    ok: true,
    dibuatPada: Date.now(),
    koin,
    cacheDetik: {
      tembok: TEK_TTL.buku / 1000, openInterest: TEK_TTL.oi / 1000,
      funding: TEK_TTL.funding / 1000, longShort: TEK_TTL.longShort / 1000,
      riwayatOi: TEK_TTL.riwayatOi / 1000,
    },
    catatan: [
      'Field utama tiap koin tetap satu bursa acuan (BTC/ETH/SOL/DOGE/HYPE OKX Perp, EVAA Gate); di sampingnya bursa[] membawa OKX + Bitget + Hyperliquid + Deribit (BTC/ETH/SOL saja, DOGE/HYPE volumenya kecil dan sengaja tanpa baris) + Binance/Bybit langsung bila server ini boleh menjangkaunya atau via sumber cadangan bila jalur langsungnya tidak tembus dan kuncinya ada, dan gabungan merangkum cakupan yang benar-benar menjawab. EVAA tetap Gate saja, gabungan-nya null. dYdX diuji hidup tetapi tidak dimasukkan: open interest-nya hanya 0,005–2,4% Hyperliquid dengan spread 7–42 bp.',
      'Gabungan tidak pernah lebih pintar dari cakupannya: open interest hanya dijumlah dari bursa seketika (Deribit berjeda 8 jam resmi, di luar jumlah dan berlabel jedaJam 8), funding rata-rata tertimbang open interest sesudah semua rate dinormalisasi ke 8 jam (Deribit kontinu ber-damper di luar), long/short tidak dicampur sama sekali, tembok ±2% dijumlah dari buku yang ada termasuk Deribit yang bukunya seketika. Bursa mati angkanya null beralasan, bukan nol, dan tidak ikut jumlah mana pun — Binance/Bybit yang menolak wilayah server ini (HTTP 451/403) tidak dikelilingi: bila kunci Coinalyze ada, open interest + funding + long/short-nya dibaca tangan kedua dari agregator itu berlabel sumber Coinalyze (OI ikut jumlah seketika berumur data aslinya, funding di luar gabungan karena intervalnya tidak diterbitkan API, mark price dan tembok tidak tersedia dari sana), dan tanpa kunci barisnya mati beralasan seperti sebelumnya.',
      'Tembok adalah snapshot buku order saat fetchedAt-nya: order bisa ditarik atau dipasang lagi kapan pun dan sebagian bisa sekadar pameran, bukan jaminan harga berhenti di sana. Total dan tembok dihitung dalam pita ±2% dari tengah buku; pitaTerpotong true berarti level yang diambil habis sebelum tepi pita dan total sisi itu batas bawah.',
      'Perubahan open interest utama pctKoin (jumlah koin); pctUsd ikut bergerak hanya karena harga bergerak. Pembandingnya titik riwayat resmi 5 menitan terdekat — selisihMenit adalah jarak persisnya.',
      'Long/short adalah rasio AKUN, bukan uang: posisi long dan short satu kontrak selalu sama besar. Pedagang besar terpisah populasinya (OKX 5% nilai posisi teratas; Gate top_lsr_size).',
      'Funding rate adalah rate periode berjalan dan masih bisa berubah sampai waktu bayar; perkiraanTahunanPct hanya turunan bila rate itu bertahan setahun.',
      'stale true = bursa gagal/ditolak laju dan yang disajikan cache lama dengan fetchedAt aslinya. Bagian null = belum pernah berhasil diambil; alasannya di galat.',
    ],
  };
}

/* RAK 08 — BERITA/KALENDER SERVER */
/* ===== Berita pasar nyata + kalender ekonomi via server (11 Des 2026) =====
   Sumber terbukti hidup saat dipasang, gratis tanpa kunci:
   - Federal Reserve resmi (press_monetary.xml) — FOMC dan kebijakan moneter.
   - FXStreet RSS berita forex/komoditas — segar hitungan menit.
   - Investing.com RSS Economy (judul Reuters) — ekonomi dunia.
   Kitco RSS 404 dan CoinDesk 429 saat diuji, jadi tidak dipakai.
   Hanya JUDUL + sumber + jam + tautan asli yang diteruskan (isi artikel
   tetap di situs asalnya). Judul dibersihkan dari HTML/entitas, tautan
   wajib https dan host-nya cocok dengan sumbernya. Cache 5 menit +
   dedupe lewat futProxy; satu sumber gagal tidak menjatuhkan yang lain,
   status tiap sumber dilaporkan jujur. Kalender: proxy biquote
   kepentingan tinggi + menengah digabung, cache 3 menit, field
   aktual/perkiraan/sebelumnya apa adanya dari sumber. */
const NEWS_SOURCES = [
  { name: 'Federal Reserve', host: 'www.federalreserve.gov', path: '/feeds/press_monetary.xml', linkHosts: ['www.federalreserve.gov', 'federalreserve.gov'], keepAll: true, max: 5 },
  { name: 'FXStreet', host: 'www.fxstreet.com', path: '/rss/news', linkHosts: ['www.fxstreet.com', 'fxstreet.com'], max: 30 },
  { name: 'Investing', host: 'www.investing.com', path: '/rss/news_14.rss', linkHosts: ['www.investing.com', 'investing.com'], max: 20 },
];

function httpsGetText(hostname, pathname, label) {
  return new Promise((resolve, reject) => {
    const req = https.get({
      hostname,
      path: pathname,
      headers: { 'User-Agent': 'Mozilla/5.0 (Terminal XAU)', Accept: 'application/rss+xml, text/xml, application/json, */*' },
      timeout: 8000,
    }, (up) => {
      let body = '';
      up.setEncoding('utf8');
      up.on('data', (chunk) => { body += chunk; if (body.length > 1_500_000) req.destroy(new Error('respons terlalu besar')); });
      up.on('end', () => {
        if (up.statusCode !== 200) return reject(new Error(label + ' HTTP ' + up.statusCode));
        resolve(body);
      });
    });
    const deadline = setTimeout(() => req.destroy(new Error(label + ' timeout')), 10000);
    req.on('close', () => clearTimeout(deadline));
    req.on('timeout', () => req.destroy(new Error(label + ' timeout')));
    req.on('error', reject);
  });
}

function cleanNewsText(s) {
  return String(s == null ? '' : s)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => { const c = Number(n); return c > 31 && c < 0x110000 ? String.fromCodePoint(c) : ' '; })
    .replace(/&#x([0-9a-fA-F]+);/g, (_, n) => { const c = parseInt(n, 16); return c > 31 && c < 0x110000 ? String.fromCodePoint(c) : ' '; })
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ').trim();
}

function rssField(item, tag) {
  const m = item.match(new RegExp('<' + tag + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + tag + '>', 'i'));
  return m ? m[1] : '';
}

/* Cap relevansi dari judul saja — pengelompokan topik, bukan vonis arah. */
function newsTag(title) {
  const t = ' ' + title.toLowerCase() + ' ';
  if (/\b(gold|xau|bullion|silver|precious)\b/.test(t)) return 'Emas';
  if (/\b(bitcoin|btc|ethereum|eth|crypto|cryptocurrency|solana|dogecoin)\b/.test(t)) return 'Kripto';
  if (/\b(fomc|federal reserve|fed|powell|rate cut|rate hike|interest rate|monetary)\b/.test(t)) return 'Fed & Suku Bunga';
  if (/\b(inflation|cpi|ppi|pce|payroll|nonfarm|jobs report|unemployment|gdp|retail sales)\b/.test(t)) return 'Data Ekonomi';
  if (/\b(dollar|usd|dxy|treasury|yields?|bonds?)\b/.test(t)) return 'Dolar';
  return null;
}

function parseRss(xml, src) {
  const items = [];
  const blocks = String(xml).match(/<item(?:\s[^>]*)?>[\s\S]*?<\/item>/gi) || [];
  for (const block of blocks.slice(0, src.max + 15)) {
    const title = cleanNewsText(rssField(block, 'title')).slice(0, 220);
    const link = cleanNewsText(rssField(block, 'link'));
    let dateText = cleanNewsText(rssField(block, 'pubDate'));
    if (!title || !link) continue;
    let u;
    try { u = new URL(link); } catch (_) { continue; }
    if (u.protocol !== 'https:' || !src.linkHosts.includes(u.hostname)) continue;
    /* Investing menulis "2026-12-11 06:42:20" tanpa zona; jamnya cocok
       UTC saat diuji, jadi dinyatakan UTC terang-terangan. */
    if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(dateText)) dateText = dateText.replace(' ', 'T') + 'Z';
    const at = Date.parse(dateText);
    if (!Number.isFinite(at)) continue;
    /* Ramalan teknikal pasangan mata uang ("AUD/USD Price Forecast…")
       adalah kebisingan untuk terminal emas; emas/kripto tetap lolos. */
    if (/price forecast/i.test(title) && !/\b(gold|xau|silver|bitcoin|btc|ethereum)\b/i.test(title)) continue;
    items.push({ title, link: u.href, source: src.name, at: new Date(at).toISOString(), tag: newsTag(title) || (src.keepAll ? 'Fed & Suku Bunga' : 'Pasar'), relevant: !!newsTag(title) || !!src.keepAll });
  }
  return items;
}

function marketNews() {
  return futProxy('news:market', 5 * 60 * 1000, async () => {
    const settled = await Promise.all(NEWS_SOURCES.map(async (src) => {
      try {
        const xml = await httpsGetText(src.host, src.path, src.name);
        const items = parseRss(xml, src);
        if (!items.length) throw new Error('feed kosong');
        return { name: src.name, ok: true, items: items.slice(0, src.max) };
      } catch (err) {
        return { name: src.name, ok: false, error: String(err && err.message || err).slice(0, 120), items: [] };
      }
    }));
    const all = settled.flatMap((s) => s.items);
    if (!all.length) throw new Error('semua sumber berita gagal');
    const relevant = all.filter((i) => i.relevant);
    /* Utamakan yang relevan emas/dolar/Fed/data/kripto; bila sedang sepi,
       lengkapi dengan berita pasar terbaru lain berlabel Pasar. */
    const chosen = relevant.length >= 8 ? relevant : relevant.concat(all.filter((i) => !i.relevant).slice(0, 8 - relevant.length));
    const seen = new Set();
    const items = chosen
      .filter((i) => { const k = i.title.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; })
      .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
      .slice(0, 24)
      .map(({ relevant: _r, ...rest }) => rest);
    return {
      ok: true,
      source: 'Berita pasar dunia',
      fetchedAt: new Date().toISOString(),
      sources: settled.map((s) => ({ name: s.name, ok: s.ok, error: s.error || null, count: s.items.length })),
      items,
    };
  });
}

/* Kalender mingguan sumber kedua (kata Restu 14 Des 2026 18.43 WIB
   "Ambil juga ya"): ekspor mingguan resmi yang ditautkan halaman
   kalendernya — jadwal, dampak, forecast, previous, tanpa actual,
   tanpa API resmi. Cache 30 menit (jadwal mingguan tidak berubah
   per menit; jangan hammer). Label layar tetap netral. */
function angkaKalender(v) {
  if (v == null || v === '') return null;
  const m = String(v).replace(',', '.').match(/-?\d+(?:\.\d+)?/);
  if (!m) return null;
  let n = Number(m[0]);
  if (/[kK]\s*$/.test(String(v))) n *= 1000;
  else if (/[mM]\s*$/.test(String(v))) n *= 1000000;
  else if (/[bB]\s*$/.test(String(v))) n *= 1000000000;
  return Number.isFinite(n) ? n : null;
}
function kalenderMingguan() {
  return futProxy('calendar:mingguan', 30 * 60 * 1000, async () => {
    const teks = await Promise.all([
      httpsGetText('nfs.faireconomy.media', '/ff_calendar_thisweek.json', 'kalender mingguan'),
      httpsGetText('nfs.faireconomy.media', '/ff_calendar_nextweek.json', 'kalender mingguan berikut')
        .catch(() => '[]'), /* minggu berikut bonus; minggu ini yang wajib */
    ]);
    let rows = [];
    for (const t of teks) {
      try { const j = JSON.parse(t); if (Array.isArray(j)) rows = rows.concat(j); } catch (_) { /* satu berkas rusak tidak menjatuhkan yang lain */ }
    }
    const events = rows
      .filter((e) => e && Number.isFinite(Date.parse(e.date)) && e.title)
      .map((e) => ({
        id: null, time: new Date(Date.parse(e.date)).toISOString(),
        currency: String(e.country || ''), countryCode: '',
        name: String(e.title).slice(0, 160),
        importance: String(e.impact || '').toLowerCase(), type: '',
        unit: /%\s*$/.test(String(e.forecast || e.previous || '')) ? '%' : '', digits: 2,
        actual: null, forecast: angkaKalender(e.forecast), previous: angkaKalender(e.previous),
        forecastTeks: e.forecast || '', previousTeks: e.previous || '',
        sumber: 'kalender-mingguan',
      }));
    if (!events.length) throw new Error('kalender mingguan kosong');
    return { events, cakupanDari: Math.min(...events.map((e) => Date.parse(e.time))),
      jumlah: events.length, fetchedAt: new Date().toISOString() };
  });
}
function economicCalendar() {
  return futProxy('calendar:upcoming', 3 * 60 * 1000, async () => {
    const [lamaHasil, mingguanHasil] = await Promise.allSettled([
      (async () => {
        const [highText, mediumText] = await Promise.all([
          httpsGetText('biquote.io', '/api/calendar/upcoming?limit=30&importance=high', 'biquote'),
          httpsGetText('biquote.io', '/api/calendar/upcoming?limit=40&importance=medium', 'biquote'),
        ]);
        let rows = [];
        for (const text of [highText, mediumText]) {
          try { const j = JSON.parse(text); if (Array.isArray(j)) rows = rows.concat(j); } catch (_) { /* satu jalur rusak tidak menjatuhkan yang lain */ }
        }
        return rows
          .filter((e) => e && Number.isFinite(Date.parse(e.time)) && e.name)
          .map((e) => ({
            id: e.id || null, time: e.time, currency: e.currency || '', countryCode: e.countryCode || '',
            name: String(e.name).slice(0, 160), importance: e.importance || '', type: e.type || '',
            unit: e.unit || '', digits: Number.isFinite(Number(e.digits)) ? Number(e.digits) : 2,
            actual: e.actual == null ? null : Number(e.actual),
            forecast: e.forecast == null ? null : Number(e.forecast),
            previous: e.previous == null ? null : Number(e.previous),
            sumber: 'kalender-mendatang',
          }));
      })(),
      kalenderMingguan(),
    ]);
    const lama = lamaHasil.status === 'fulfilled' ? lamaHasil.value : [];
    const mingguan = mingguanHasil.status === 'fulfilled' ? mingguanHasil.value : null;
    if (!lama.length && !(mingguan && mingguan.events.length))
      throw new Error('kalender kosong dari dua sumber');
    /* Silang dua sumber: gabungan (union) supaya gerbang berita
       tidak buta bila satu sumber melewatkan peristiwa; duplikat
       persis waktu+ mata uang+nama ternormalisasi dibuang sekali. */
    const seen = new Set();
    const events = lama.concat(mingguan ? mingguan.events : [])
      .filter((e) => {
        const k = Date.parse(e.time) + '|' + String(e.currency).toUpperCase() + '|'
          + String(e.name).toLowerCase().replace(/[^a-z0-9]+/g, '');
        if (seen.has(k)) return false; seen.add(k); return true;
      })
      .sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
    const sumberKalender = {
      label: mingguan && lama.length ? 'Kalender ekonomi mingguan + kalender mendatang (disilang)'
        : mingguan ? 'Kalender ekonomi mingguan saja'
        : 'Kalender ekonomi mendatang saja',
      catatan: mingguan && lama.length
        ? 'dua sumber digabung; peristiwa yang sama persis dihitung sekali'
        : mingguan ? 'sumber mendatang gagal diambil, memakai kalender mingguan saja'
        : 'sumber mingguan gagal diambil, memakai kalender mendatang saja',
      mingguanOk: !!mingguan, mingguanJumlah: mingguan ? mingguan.jumlah : 0,
      mendatangOk: lama.length > 0, mendatangJumlah: lama.length,
    };
    return { ok: true, source: 'Kalender ekonomi', fetchedAt: new Date().toISOString(), events,
      cakupanDari: mingguan ? mingguan.cakupanDari : null, sumberKalender };
  });
}
function xauDaily() {
  return futProxy('xau:daily', 5 * 60 * 1000, async () => {
    const text = await httpsGetText('biquote.io', '/api/XAUUSD/ohlc?interval=1d&limit=3', 'biquote');
    const j = JSON.parse(text);
    if (!j || !Array.isArray(j.bars) || !j.bars.length) throw new Error('candle harian kosong');
    return { ok: true, source: 'OHLC harian', fetchedAt: new Date().toISOString(), bars: j.bars };
  });
}


/* RAK 09 — TIM AGEN TANYA AI (termasuk RAK 13 data luar di dalamnya) */
/* ===== Tanya AI: TIM AGEN ANALISIS TERMINAL (11 Des 2026) =====
   Permintaan Restu: beberapa agen agar wawasan luas. Ini agen analisis
   terminal kita sendiri — BUKAN manusia dan BUKAN AI luar tersembunyi.
   Tidak ada kunci AI luar di server dan tidak ada yang ditanam di kode.
   Tiap agen benar mengambil dan mengolah datanya sendiri saat ditanya:
   - Agen Emas          : tick XAU server + candle biquote multi-timeframe
   - Agen Berita        : kalender ekonomi + RSS Fed/FXStreet/Investing
   - Agen Kripto        : ticker perpetual OKX lima koin
   - Agen Risiko        : mark EVAA Gate + hitungan lot/risiko/posisi
   - Agen Penjaga Data  : memeriksa sumber + umur tiap data yang dipakai,
                          menolak menyebut data basi sebagai data segar
   - Koordinator        : membaca maksud pertanyaan, menugaskan agen,
                          lalu menggabungkan kesimpulannya
   KEAMANAN: agen hanya boleh menyentuh sumber TETAP yang sudah
   ber-whitelist di server ini (fungsi yang sama dengan endpoint kita).
   Teks pertanyaan tidak pernah menjadi alamat, kode, atau nama berkas;
   alamat bebas dan tag script ditolak di pintu. Endpoint di belakang
   login, same-origin, batas panjang pertanyaan + batas laju per IP.
   Jurnal/zona/gambar di HP tidak pernah dikirim; angka posisi yang
   sedang tampil hanya dikirim ke server sendiri untuk dihitung saat itu
   juga dan tidak disimpan/dicatat. Jawaban berupa data terstruktur yang
   digambar halaman dengan textContent, jadi judul berita pun tidak bisa
   menyisipkan HTML.
   Colokan AI luar masa depan: SENGAJA mati. Selama env
   ASK_AI_EXTERNAL_PROVIDER kosong (keadaan sekarang) tidak ada jalur
   keluar sama sekali; menyalakannya nanti butuh keputusan Restu +
   kunci di env server + peninjauan data apa yang boleh keluar. */
const ASK_EXTERNAL_PROVIDER = process.env.ASK_AI_EXTERNAL_PROVIDER || '';
const ASK_AGENTS = {
  emas: { name: 'Agen Emas', icon: 'Au', role: 'harga, candle, EMA/RSI/ATR, support-resisten, sesi' },
  berita: { name: 'Agen Berita & Ekonomi', icon: '▦', role: 'kalender ekonomi dan berita dunia' },
  kripto: { name: 'Agen Kripto', icon: '₿', role: 'BTC ETH SOL DOGE HYPE dari OKX Perp' },
  risiko: { name: 'Agen Risiko & Posisi', icon: '⚖', role: 'posisi EVAA Gate, lot, dan risiko' },
  penjaga: { name: 'Agen Penjaga Data', icon: '⛨', role: 'memeriksa sumber dan kesegaran data' },
};
const ASK_TFS = { M1: '1m', M5: '5m', M15: '15m', M30: '30m', H1: '1h', D1: '1d' };
const ASK_COINS = ['BTC', 'ETH', 'SOL', 'DOGE', 'HYPE'];
let askLastState = null; // untuk "apa yang berubah?" — angka pasar saja, bukan data pribadi

/* Formatter jawaban agen dibuat sekali per desimal (20 Des 2026
   09.12): toLocaleString/toLocaleTimeString beropsi membangun
   formatter Intl baru tiap panggilan, padahal satu jawaban agen
   memformat puluhan angka (aNum/aSigned/aPct/aCoinPx) dan jam
   berita. Desimal tak sah, Intl tidak ada, atau tanggal rusak
   tetap jalur lama persis, termasuk galat dan "Invalid Date". */
const fmtCacheAgen = {};
function aNum(n, d) {
  if (n == null || !Number.isFinite(Number(n))) return '—';
  const dec = d == null ? 2 : d;
  if (typeof Intl !== 'undefined' && Intl.NumberFormat &&
      typeof dec === 'number' && Number.isFinite(dec) &&
      Math.floor(dec) === dec && dec >= 0 && dec <= 20) {
    if (!fmtCacheAgen[dec]) fmtCacheAgen[dec] = new Intl.NumberFormat('id-ID',
      { minimumFractionDigits: dec, maximumFractionDigits: dec });
    return fmtCacheAgen[dec].format(Number(n));
  }
  return Number(n).toLocaleString('id-ID', { minimumFractionDigits: dec, maximumFractionDigits: dec });
}
function aSigned(n, d) {
  if (n == null || !Number.isFinite(Number(n))) return '—';
  return (n > 0 ? '+' : (n < 0 ? '−' : '')) + aNum(Math.abs(n), d == null ? 2 : d);
}
function aPct(n, d) { return n == null || !Number.isFinite(Number(n)) ? '—' : aSigned(n, d == null ? 2 : d) + '%'; }
function aCoinPx(n) {
  if (n == null || !Number.isFinite(Number(n))) return '—';
  const v = Math.abs(Number(n));
  return aNum(n, v >= 1000 ? 1 : v >= 10 ? 2 : v >= 1 ? 3 : 5);
}
let fmtJamAgen = null, fmtTanggalAgen = null;
function aWib(ts) {
  const t = new Date(ts);
  if (typeof Intl === 'undefined' || !Intl.DateTimeFormat || isNaN(t.getTime()))
    return t.toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', second: '2-digit' }) + ' WIB';
  if (!fmtJamAgen) fmtJamAgen = new Intl.DateTimeFormat('id-ID',
    { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  return fmtJamAgen.format(t) + ' WIB';
}
function aWibDate(ts) {
  const t = new Date(ts);
  if (typeof Intl === 'undefined' || !Intl.DateTimeFormat || isNaN(t.getTime()))
    return t.toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', weekday: 'short', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) + ' WIB';
  if (!fmtTanggalAgen) fmtTanggalAgen = new Intl.DateTimeFormat('id-ID',
    { timeZone: 'Asia/Jakarta', weekday: 'short', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  return fmtTanggalAgen.format(t) + ' WIB';
}
/* Kunci hari WIB jawaban agen dari formatter cache (20 Des 2026
   11.12): dulu hariWib membangun formatter baru untuk tiap
   peristiwa kalender DAN mengulang hari ini pada tiap peristiwa.
   Tanggal rusak/Intl tidak ada tetap jalur lama persis. */
let fmtHariWibAgen = null;
function aHariWib(ts) {
  const t = new Date(ts);
  if (typeof Intl === 'undefined' || !Intl.DateTimeFormat || isNaN(t.getTime()))
    return t.toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta' });
  if (!fmtHariWibAgen) fmtHariWibAgen = new Intl.DateTimeFormat('id-ID',
    { timeZone: 'Asia/Jakarta' });
  return fmtHariWibAgen.format(t);
}
function aAge(ms) {
  if (ms == null || !Number.isFinite(ms)) return 'umur tidak diketahui';
  const s = Math.max(0, ms / 1000);
  if (s < 90) return 'umur ' + aNum(s, s < 10 ? 1 : 0) + ' dtk';
  if (s < 5400) return 'umur ' + Math.round(s / 60) + ' menit';
  return 'umur ' + aNum(s / 3600, 1) + ' jam';
}
function aBlock(text) { return { type: 'text', text }; }
function aNote(text) { return { type: 'note', text }; }
function aRows(rows) { return { type: 'rows', rows: rows.filter(Boolean) }; }
function aCls(n) { return n == null || !Number.isFinite(n) || n === 0 ? '' : (n > 0 ? 'pos' : 'neg'); }
async function aSafe(promise) {
  try { return { ok: true, data: await promise }; }
  catch (err) { return { ok: false, error: String(err && err.message || err).slice(0, 140) }; }
}
/* Catatan sumber untuk Penjaga Data: label, kapan diambil, batas segar. */
function aSource(label, fetchedAtIso, freshMs, staleFlag, error) {
  const at = fetchedAtIso ? Date.parse(fetchedAtIso) : null;
  return { label, at: Number.isFinite(at) ? at : null, freshMs, staleFlag: !!staleFlag, error: error || null };
}

async function ambilCandleBiquote(tf) {
  const text = await httpsGetText('biquote.io', '/api/XAUUSD/ohlc?interval=' + ASK_TFS[tf] + '&limit=160', 'biquote');
  const j = JSON.parse(text);
  if (!j || !Array.isArray(j.bars) || j.bars.length < 5) throw new Error('candle ' + tf + ' kosong');
  const bars = j.bars.map((b) => ({ t: Date.parse(b.openTime), o: Number(b.open), h: Number(b.high), l: Number(b.low), c: Number(b.close), open: !!b.isOpen }))
    .filter((b) => Number.isFinite(b.t) && Number.isFinite(b.c) && Number.isFinite(b.h) && Number.isFinite(b.l))
    .sort((x, y) => x.t - y.t);
  if (bars.length < 5) throw new Error('candle ' + tf + ' kosong');
  return { ok: true, source: 'OHLC ' + tf, fetchedAt: new Date().toISOString(), tf, bars };
}

/* RAK 29b — CACHE CANDLE SADAR BATAS TUTUP (12 Des 2026, PAKET 2).
   Masalah lama: TTL datar M1 15 dtk / M5 30 dtk tidak tahu kapan
   candle tutup, jadi cache yang diambil sesaat sebelum batas
   menyembunyikan candle pemicu bot sampai TTL-nya habis (M1 sampai
   ±15 dtk, M5 ±30 dtk, di atas jeda evaluasi bot 2 dtk + latensi
   sumber). Memperkecil TTL membabi buta hanya membanjiri biquote.
   Rancangan (hanya jalur bot M1/M5; M15/M30/H1/D1 tetap futProxy
   30 dtk persis semula, cache tetap SATU bersama grafik/agen/bot):
   (1) Masa berlaku cache = yang LEBIH DULU antara pagar umur lama
       (M1 15 dtk, M5 30 dtk — tidak pernah lebih basi dari sebelum
       paket ini, jadi grafik Beranda tidak bisa melambat) dan
       batas tutup candle berikutnya + jeda sumber 1,5 dtk. Batas
       M1/M5 biquote terbukti jangkar epoch UTC (openTime :00 dan
       :00/:05 pada rekaman forensik 12 Des 2026). Jeda 1,5 dtk dari
       rekaman yang sama (poll-candle-m1: poll mulai +3,2 dtk sesudah
       batas candle lalu SUDAH tertutup, satu poll bahkan melihat
       candle baru 0,4 dtk sebelum batas jam kita — sumber menutup
       tepat waktu, yang lambat latensi jaringan: 62 poll median
       1.340 ms, p90 4.434 ms, maks 27.281 ms dari VM).
   (2) Isi diperiksa, bukan hanya jam: sesudah batas + jeda, candle
       yang barusan tutup WAJIB ada. Hilang persis satu candle =
       sumber telat, diulang cepat tiap 2 dtk maks 3x per batas lalu
       kembali pagar biasa. Tertinggal jauh (>1 candle) = pasar
       tutup/sumber berhenti — TIDAK ada ulangan cepat akhir pekan.
   (3) Pagar laju tertulis: single-flight per jalur (permintaan
       bersamaan menunggu janji yang sama), jarak antar-ambelan
       sukses minimal 2 dtk, galat sumber = jeda 5 dtk sebelum coba
       lagi (cache lama berlabel stale tetap dilayani; dulu tiap
       evaluasi 2 dtk menghantam sumber yang sedang mati). Terhitung
       di uji simulasi jam palsu (evaluasi bot tiap 2 dtk, latensi
       sumber 1,34 dtk, 8 fase jam): jeda tutup->evaluasi M1 median
       8,74/maks 18,74 dtk jadi 4,54/4,74, M5 16,74/32,74 jadi
       4,54/4,74 (latensi p90 4,43 dtk: maks 7,83 dua-duanya, lama
       23,83/39,83); normal M1 maks 5 ambelan/menit bergeser dan M5
       maks 3/menit (lama 4 dan 2 — satu ambelan batas per jalur,
       itulah harga pemicu tepat waktu); sumber telat 9 dtk jeda
       11,34 dtk pada 6/menit, telat 50 dtk terus maks 7/menit,
       Sabtu beku 41/10 menit tanpa ulangan cepat, sumber mati 8
       percobaan/menit. Rinciannya PERPUSTAKAAN-KODE RAK 29b.
   (4) Jeda tutup-candle -> cache DICATAT dari kejadian sungguhan
       (candle tertutup baru yang berurutan pertama kali terlihat),
       dipajang Ruang Pemilik — bukan klaim rancangan.
   Sengaja digerakkan permintaan, bukan timer sendiri: bot menilai
   tiap 2 dtk di produksi, jadi ambelan pertama sesudah batas+jeda
   datang dari evaluasi itu; server yang botnya mati tidak
   memolling biquote selamanya demi cache yang tidak dibaca. */
const CANDLE_CEPAT = {
  M1: { langkah: 60000, ttlMaks: 15000 },   /* ttlMaks = TTL lama: pagar umur tidak dilonggarkan */
  M5: { langkah: 300000, ttlMaks: 30000 },
};
const CANDLE_JEDA_SUMBER_MS = 1500;    /* sesudah batas tutup, dari rekaman poll forensik */
const CANDLE_JARAK_MIN_MS = 2000;      /* jarak minimal antar-ambelan sukses per jalur */
const CANDLE_ULANG_TELAT_MS = 2000;    /* ulangan cepat bila candle barusan tutup belum ada */
const CANDLE_ULANG_TELAT_MAKS = 3;     /* ...maks 3x per batas, lalu pagar biasa */
const CANDLE_GALAT_JEDA_MS = 5000;     /* sumber galat: jeda sebelum percobaan berikut */
function buatCacheCandleCepat(pengambil, jam) {
  const keadaan = {};
  const wadah = (tf) => keadaan[tf] || (keadaan[tf] = { payload: null, at: 0, berlakuSampai: 0,
    sebabBerlaku: 'belum pernah diambil', jalan: null, cobaLagiAt: 0, galatPesan: '',
    telatBatas: null, telatN: 0, tertutupTerlihat: null, jeda: [], panggilan: [] });
  function tertutupTerakhir(bars) {
    let akhir = null;
    (bars || []).forEach((b) => { if (b && !b.open && Number.isFinite(b.t) && (akhir == null || b.t > akhir)) akhir = b.t; });
    return akhir;
  }
  /* Masa berlaku satu ambelan sukses: pagar umur lama dipotong batas
     tutup berikutnya + jeda sumber; isi yang telat satu candle
     diperpendek terbatas, isi yang jauh tertinggal tidak dikejar. */
  function hitungBerlaku(tf, k, selesai, akhir) {
    const cfg = CANDLE_CEPAT[tf];
    const batas = Math.floor(selesai / cfg.langkah) * cfg.langkah;
    const diharapkan = batas - cfg.langkah; /* candle yang tutup pada batas terakhir */
    let sampai = Math.min(selesai + cfg.ttlMaks, batas + cfg.langkah + CANDLE_JEDA_SUMBER_MS);
    let sebab = sampai === selesai + cfg.ttlMaks
      ? 'pagar umur ' + (cfg.ttlMaks / 1000) + ' dtk (TTL lama)'
      : 'batas tutup ' + tf + ' berikutnya + jeda sumber 1,5 dtk';
    if (selesai < batas + CANDLE_JEDA_SUMBER_MS && (akhir == null || akhir < diharapkan)) {
      sampai = batas + CANDLE_JEDA_SUMBER_MS;
      sebab = 'candle barusan tutup, menunggu jeda sumber 1,5 dtk lalu ambil lagi';
    } else if (akhir != null && akhir < diharapkan && akhir >= diharapkan - cfg.langkah) {
      if (k.telatBatas !== batas) { k.telatBatas = batas; k.telatN = 0; }
      if (k.telatN < CANDLE_ULANG_TELAT_MAKS) {
        k.telatN++;
        sampai = selesai + CANDLE_ULANG_TELAT_MS;
        sebab = 'sumber telat: candle yang tutup di batas ini belum ada, ulangan cepat ' + k.telatN + '/' + CANDLE_ULANG_TELAT_MAKS;
      } else sebab = 'sumber telat melewati ' + CANDLE_ULANG_TELAT_MAKS + ' ulangan cepat; kembali pagar biasa, tidak membanjiri sumber';
    } else if (akhir == null || akhir < diharapkan - cfg.langkah) {
      sebab = 'candle tertutup terakhir jauh tertinggal (pasar tutup atau sumber berhenti); pagar biasa, tanpa ulangan cepat';
    }
    return { sampai: Math.max(sampai, selesai + CANDLE_JARAK_MIN_MS), sebab };
  }
  function ambil(tf) {
    const k = wadah(tf), now = jam();
    if (k.payload && now < k.berlakuSampai) return Promise.resolve(k.payload);
    if (k.jalan) return k.jalan; /* single-flight: bot, grafik, agen menunggu janji yang sama */
    if (now < k.cobaLagiAt) {
      if (k.payload) return Promise.resolve({ ...k.payload, stale: true, staleReason: k.galatPesan });
      return Promise.reject(new Error(k.galatPesan || 'candle ' + tf + ' belum bisa diambil'));
    }
    k.panggilan.push(now);
    k.panggilan = k.panggilan.filter((t) => now - t < 10 * 60000);
    k.jalan = Promise.resolve().then(() => pengambil(tf)).then((payload) => {
      const selesai = jam();
      const akhir = tertutupTerakhir(payload.bars);
      /* Jeda sungguhan tutup -> cache, hanya candle BERURUTAN: ambelan
         pertama sesudah boot/akhir pekan tidak mengarang jeda. */
      if (akhir != null && k.tertutupTerlihat != null && akhir === k.tertutupTerlihat + CANDLE_CEPAT[tf].langkah) {
        k.jeda.push(selesai - (akhir + CANDLE_CEPAT[tf].langkah));
        if (k.jeda.length > 40) k.jeda = k.jeda.slice(-40);
      }
      if (akhir != null && (k.tertutupTerlihat == null || akhir > k.tertutupTerlihat)) k.tertutupTerlihat = akhir;
      const v = hitungBerlaku(tf, k, selesai, akhir);
      k.payload = payload; k.at = selesai; k.berlakuSampai = v.sampai; k.sebabBerlaku = v.sebab;
      k.cobaLagiAt = 0; k.galatPesan = '';
      payload.cacheCandle = { diambilAt: selesai, berlakuSampai: v.sampai, sebabBerlaku: v.sebab,
        candleTertutupTerakhirT: akhir, langkah: CANDLE_CEPAT[tf].langkah,
        ttlMaks: CANDLE_CEPAT[tf].ttlMaks, jedaSumberMs: CANDLE_JEDA_SUMBER_MS };
      return payload;
    }).catch((err) => {
      k.cobaLagiAt = jam() + CANDLE_GALAT_JEDA_MS;
      k.galatPesan = String(err && err.message || err).slice(0, 160);
      if (k.payload) return { ...k.payload, stale: true, staleReason: k.galatPesan };
      throw err;
    }).finally(() => { k.jalan = null; });
    return k.jalan;
  }
  function potret(now) {
    now = Number.isFinite(now) ? now : jam();
    const keluar = {};
    Object.keys(CANDLE_CEPAT).forEach((tf) => {
      const k = wadah(tf), cfg = CANDLE_CEPAT[tf];
      const urut = k.jeda.slice().sort((a, b) => a - b);
      keluar[tf] = { langkah: cfg.langkah, ttlMaks: cfg.ttlMaks, jedaSumberMs: CANDLE_JEDA_SUMBER_MS,
        diambilAt: k.payload ? k.at : null, umurCacheMs: k.payload ? now - k.at : null,
        berlakuSampai: k.payload ? k.berlakuSampai : null, sebabBerlaku: k.sebabBerlaku,
        candleTertutupTerakhirT: k.tertutupTerlihat,
        jedaTutupKeCacheTerakhirMs: k.jeda.length ? k.jeda[k.jeda.length - 1] : null,
        jedaTutupKeCacheMedianMs: urut.length ? urut[Math.floor(urut.length / 2)] : null,
        jedaTutupKeCacheMaksMs: urut.length ? urut[urut.length - 1] : null,
        sampelJeda: k.jeda.length,
        panggilan5Menit: k.panggilan.filter((t) => now - t < 5 * 60000).length,
        panggilanMenitTerakhir: k.panggilan.filter((t) => now - t < 60000).length,
        galatTerakhir: k.galatPesan || null };
    });
    return keluar;
  }
  return { ambil, potret };
}
/* AKHIR RAK 29b cache candle */
const cacheCandleCepat = buatCacheCandleCepat((tf) => ambilCandleBiquote(tf), () => Date.now());
function askXauCandles(tf) {
  if (CANDLE_CEPAT[tf]) return cacheCandleCepat.ambil(tf); /* RAK 29b: jalur bot sadar batas tutup */
  return futProxy('ask:xau:' + tf, 30000, () => ambilCandleBiquote(tf));
}
function aClosed(bars) { const c = bars.filter((b) => !b.open); return c.length >= 5 ? c : bars; }
function aEma(bars, period) {
  if (!bars || bars.length < period) return null;
  const k = 2 / (period + 1); let prev = null;
  for (const b of bars) prev = prev == null ? b.c : b.c * k + prev * (1 - k);
  return prev;
}
function aRsi(bars) {
  if (!bars || bars.length < 15) return null;
  let g = 0, l = 0;
  for (let i = bars.length - 14; i < bars.length; i++) {
    const d = bars[i].c - bars[i - 1].c;
    if (d > 0) g += d; else l -= d;
  }
  if (l === 0) return 100;
  return 100 - 100 / (1 + g / l);
}
function aAtr(bars) {
  if (!bars || bars.length < 15) return null;
  let sum = 0;
  for (let i = bars.length - 14; i < bars.length; i++) {
    const c = bars[i], pc = bars[i - 1].c;
    sum += Math.max(c.h - c.l, Math.abs(c.h - pc), Math.abs(c.l - pc));
  }
  return sum / 14;
}
function aSwings(bars, price) {
  const sup = [], res = [];
  const start = Math.max(2, bars.length - 120);
  for (let i = start; i < bars.length - 2; i++) {
    const c = bars[i];
    if (c.h >= bars[i-1].h && c.h >= bars[i-2].h && c.h > bars[i+1].h && c.h > bars[i+2].h && c.h > price) res.push({ p: c.h, t: c.t });
    if (c.l <= bars[i-1].l && c.l <= bars[i-2].l && c.l < bars[i+1].l && c.l < bars[i+2].l && c.l < price) sup.push({ p: c.l, t: c.t });
  }
  const rapih = (arr, desc) => {
    const out = [];
    arr.sort((x, y) => desc ? y.p - x.p : x.p - y.p);
    for (const s of arr) if (!out.some((o) => Math.abs(o.p - s.p) < Math.max(0.5, Math.abs(price) * 0.0008))) out.push(s);
    return out.slice(0, 3);
  };
  return { sup: rapih(sup, true), res: rapih(res, false) };
}
/* Formatter sesi agen dibuat sekali per zona (20 Des 2026 10.12):
   konstruktor Intl menyelesaikan locale + data ICU dan jauh lebih
   mahal daripada formatToParts pada instans jadi, padahal
   aLocalParts dipanggil untuk tiap candle M15 × 3 sesi dan
   aSession 3x per jawaban. Zona tak sah tetap melempar galat yang
   sama tiap panggilan (cache hanya terisi sesudah konstruktor
   berhasil), tanggal rusak tetap galat formatToParts yang sama. */
const fmtSesiAgen = {}, fmtLokalAgen = {};
function aSession(tz, openH, closeH) {
  if (!fmtSesiAgen[tz]) fmtSesiAgen[tz] = new Intl.DateTimeFormat('en-GB', { timeZone: tz, weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
  const parts = fmtSesiAgen[tz].formatToParts(new Date());
  const o = {}; parts.forEach((p) => { o[p.type] = p.value; });
  const hour = Number(o.hour) % 24, minute = Number(o.minute);
  const weekday = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].includes(o.weekday);
  const mins = hour * 60 + minute;
  return { time: String(hour).padStart(2, '0') + '.' + String(minute).padStart(2, '0'), open: weekday && mins >= openH * 60 && mins < closeH * 60 };
}
function aSessions() {
  return [
    { name: 'Asia · Tokyo', ...aSession('Asia/Tokyo', 9, 18) },
    { name: 'London', ...aSession('Europe/London', 8, 17) },
    { name: 'New York', ...aSession('America/New_York', 8, 17) },
  ];
}

/* ---------- AGEN EMAS ---------- */
async function agentEmas(a, modes) {
  const blocks = [], sources = [], dataUsed = [], facts = {};
  const tick = snapshot();
  const mid = tick.mid;
  sources.push(aSource('Tick XAU ' + (tick.source || 'server'), tick.receivedAt, 5000, tick.stale, tick.mid == null ? 'tick belum masuk' : null));
  dataUsed.push('tick XAU server');
  facts.mid = mid; facts.stale = tick.stale;

  if (modes.includes('now')) {
    if (mid == null) blocks.push(aBlock('Harga XAU belum masuk ke server. Aku tidak mengarang angka — coba lagi sebentar.'));
    else {
      blocks.push(aRows([
        ['XAU/USD tengah', aNum(mid) + (tick.stale ? ' · BASI' : ''), tick.stale ? 'neg' : ''],
        ['Bid / Ask', aNum(tick.bid) + ' / ' + aNum(tick.ask)],
        ['Spread', aNum(tick.spread, 3)],
        ['Sumber', String(tick.source || '—') + ' · ' + aWib(Date.parse(tick.receivedAt)) + ' · ' + aAge(tick.ageMs)],
      ]));
      if (tick.stale) blocks.push(aNote('Penjaga Data menolak menyebut ini harga segar: tick terakhir sudah lewat 5 detik. Jangan entry dari harga basi.'));
    }
  }

  if (modes.includes('day') || modes.includes('now')) {
    const d = await aSafe(xauDaily());
    if (d.ok) {
      sources.push(aSource('Candle harian', d.data.fetchedAt, 10 * 60000, d.data.stale));
      dataUsed.push('candle harian');
      const bars = d.data.bars.map((b) => ({ t: Date.parse(b.openTime), o: Number(b.open), h: Number(b.high), l: Number(b.low), c: Number(b.close) }))
        .filter((b) => Number.isFinite(b.t) && Number.isFinite(b.o)).sort((x, y) => x.t - y.t);
      const hari = bars[bars.length - 1], kemarin = bars[bars.length - 2];
      if (hari) {
        const kini = mid != null ? mid : hari.c;
        const gerak = kini - hari.o, rentang = hari.h - hari.l;
        facts.dayMove = gerak; facts.dayOpen = hari.o; facts.dayHigh = hari.h; facts.dayLow = hari.l;
        blocks.push(aRows([
          ['Gerak hari ini', aSigned(gerak) + ' (' + aPct(hari.o ? gerak / hari.o * 100 : null) + ') dari buka ' + aNum(hari.o), aCls(gerak)],
          ['Rentang hari', aNum(hari.l) + ' — ' + aNum(hari.h) + ' · lebar ' + aNum(rentang)],
          ['Posisi di rentang', rentang > 0 ? Math.round((kini - hari.l) / rentang * 100) + '% dari lantai hari ini' : '—'],
          kemarin ? ['Tutup kemarin', aNum(kemarin.c)] : null,
        ]));
      }
    } else if (modes.includes('day')) {
      sources.push(aSource('Candle harian', null, 0, false, d.error));
      blocks.push(aBlock('Candle harian gagal diambil (' + d.error + '), jadi gerak hari ini tidak kuhitung dari tebakan.'));
    }
  }

  const needTf = modes.some((m) => ['tf', 'sr', 'indikator'].includes(m));
  if (needTf) {
    const r = await aSafe(askXauCandles(a.tf));
    if (!r.ok) {
      sources.push(aSource('Candle ' + a.tf, null, 0, false, r.error));
      blocks.push(aBlock('Candle ' + a.tf + ' gagal diambil (' + r.error + '). Indikator tidak dikarang.'));
    } else {
      sources.push(aSource('Candle ' + a.tf, r.data.fetchedAt, 3 * 60000, r.data.stale));
      dataUsed.push('candle ' + a.tf + ' (' + r.data.bars.length + ' bar)');
      const bars = aClosed(r.data.bars);
      const lastBar = bars[bars.length - 1];
      const price = mid != null ? mid : lastBar.c;
      const e9 = aEma(bars, 9), e21 = aEma(bars, 21), rsi = aRsi(bars), atr = aAtr(bars);
      facts.rsi = rsi; facts.atr = atr; facts.tf = a.tf;
      const rel = (v) => v == null ? '—' : aNum(v) + ' · harga ' + (price >= v ? 'di atasnya' : 'di bawahnya') + ' ' + aNum(Math.abs(price - v));
      if (modes.includes('tf') || modes.includes('indikator')) {
        const sepuluh = bars.length > 10 ? lastBar.c - bars[bars.length - 11].c : null;
        blocks.push(aBlock('Data ' + a.tf + ' dari candle tertutup terakhir (' + aWib(lastBar.t) + '), bukan vonis arah:'));
        blocks.push(aRows([
          ['Tutup terakhir', aNum(lastBar.c) + ' · candle itu ' + aSigned(lastBar.c - lastBar.o), aCls(lastBar.c - lastBar.o)],
          ['EMA9', rel(e9)],
          ['EMA21', rel(e21)],
          ['EMA9 vs EMA21', e9 != null && e21 != null ? 'EMA9 ' + (e9 >= e21 ? 'di atas' : 'di bawah') + ' EMA21 sejauh ' + aNum(Math.abs(e9 - e21)) : '—'],
          ['RSI14', rsi == null ? '—' : aNum(rsi, 1) + (rsi >= 70 ? ' · wilayah tinggi patokan umum (≥70)' : rsi <= 30 ? ' · wilayah rendah patokan umum (≤30)' : ' · wilayah tengah')],
          ['ATR14 (volatilitas)', atr == null ? '—' : aNum(atr) + ' per candle ' + a.tf],
          sepuluh != null ? ['10 candle terakhir', aSigned(sepuluh) + ' dari ' + aNum(bars[bars.length - 11].c), aCls(sepuluh)] : null,
        ]));
      }
      if (modes.includes('sr')) {
        const sw = aSwings(bars, price);
        facts.support = sw.sup[0] ? sw.sup[0].p : null; facts.resist = sw.res[0] ? sw.res[0].p : null;
        const baris = (label, arr) => [label, arr.length ? arr.map((s) => aNum(s.p) + ' (' + aSigned(s.p - price) + ')').join(' · ') : 'tidak ada swing jelas di 120 candle terakhir'];
        blocks.push(aBlock('Swing nyata ' + a.tf + ' terhadap harga ' + aNum(price) + ' — angka dalam kurung jaraknya dari harga:'));
        blocks.push(aRows([baris('Resisten di atas', sw.res), baris('Support di bawah', sw.sup),
          ['ATR14 pembanding', atr == null ? '—' : aNum(atr) + ' · jarak di bawah 1×ATR berarti sangat dekat']]));
      }
    }
  }

  if (modes.includes('matriks')) {
    const tfs = Object.keys(ASK_TFS);
    const hasil = await Promise.all(tfs.map((tf) => aSafe(askXauCandles(tf))));
    dataUsed.push('candle ' + tfs.join('/'));
    const rows = tfs.map((tf, i) => {
      const r = hasil[i];
      if (!r.ok) { sources.push(aSource('Candle ' + tf, null, 0, false, r.error)); return [tf, 'gagal', '—', '—', '—', '—', '—']; }
      sources.push(aSource('Candle ' + tf, r.data.fetchedAt, 3 * 60000, r.data.stale));
      const bars = aClosed(r.data.bars), b = bars[bars.length - 1];
      return [tf, aNum(b.c), aPct(b.o ? (b.c - b.o) / b.o * 100 : null), aNum(aEma(bars, 9)), aNum(aEma(bars, 21)), aNum(aRsi(bars), 1), aNum(aAtr(bars))];
    });
    blocks.push(aBlock('Matriks semua timeframe, candle tertutup terakhir tiap timeframe (% = gerak candle terakhir itu):'));
    blocks.push({ type: 'table', head: ['TF', 'Tutup', '%', 'EMA9', 'EMA21', 'RSI', 'ATR'], rows });
    blocks.push(aNote('Bandingkan sendiri antar-timeframe; tabel ini data, bukan label arah. Uji lama kita membuktikan label arah otomatis belum layak dipercaya.'));
  }


  const modeMendalam = modes.filter((m) => ['mendalam', 'mendalam-ringkas', 'struktur', 'skenario', 'volatilitas', 'sesi-banding', 'korelasi', 'waspada'].includes(m));
  if (modeMendalam.length) {
    let price = mid;
    if (price == null) {
      const acuan = await aLoadTfs(['M15'], sources, dataUsed, null);
      if (acuan.M15) {
        price = acuan.M15.m.bar.c;
        blocks.push(aNote('Tick live belum masuk, jadi harga acuan analisis ini tutup candle M15 terakhir ' + aNum(price) + ' — bukan harga sekarang.'));
      }
    }
    if (price == null) blocks.push(aBlock('Harga acuan tidak ada sama sekali, analisis mendalam tidak kukarang.'));
    else {
      if (modes.includes('waspada')) blocks.push(...await askWatchBlocks(sources, dataUsed, facts, price, tick));
      if (modes.includes('mendalam') || modes.includes('mendalam-ringkas')) {
        blocks.push(...await askDeepBlocks(sources, dataUsed, facts, price, !modes.includes('mendalam')));
      }
      const perluTf = modes.some((m) => ['struktur', 'skenario', 'sesi-banding'].includes(m));
      if (perluTf) {
        const d = await aLoadTfs([...new Set([a.tf, 'M15'])], sources, dataUsed, price);
        if (modes.includes('struktur')) {
          blocks.push(...(d[a.tf] ? askStructureBlocks(a.tf, d[a.tf].bars, price)
            : [aBlock('Candle ' + a.tf + ' gagal, struktur swing tidak dikarang.')]));
        }
        if (modes.includes('skenario')) {
          blocks.push(...(d[a.tf] ? askScenarioBlocks(a.tf, d[a.tf].bars, price, facts, tick.spread)
            : [aBlock('Candle ' + a.tf + ' gagal, peta skenario tidak dikarang.')]));
        }
        if (modes.includes('sesi-banding')) {
          blocks.push(...(d.M15 ? askSessionCompareBlocks(d.M15.bars)
            : [aBlock('Candle M15 gagal, perbandingan sesi tidak dikarang.')]));
        }
      }
      if (modes.includes('volatilitas')) blocks.push(...await askVolatilityBlocks(a, sources, dataUsed, facts, price, tick.spread));
      if (modes.includes('korelasi')) blocks.push(...await askCorrelationBlocks(sources, dataUsed, facts, price));
    }
  }

  if (modes.includes('sesi')) {
    const sesi = aSessions();
    facts.sesiHidup = sesi.filter((s) => s.open).map((s) => s.name);
    blocks.push(aRows(sesi.map((s) => [s.name, (s.open ? 'HIDUP' : 'mati') + ' · jam kota ' + s.time, s.open ? 'pos' : ''])
      .concat([['Jam kita', aWib(Date.now())]])));
    const hidup = sesi.filter((s) => s.open);
    blocks.push(aNote(hidup.length >= 2 ? 'Dua sesi tumpang tindih — biasanya jam paling ramai untuk emas.'
      : hidup.length === 1 ? 'Satu sesi hidup: ' + hidup[0].name + '.' : 'Semua sesi utama mati — akhir pekan atau jam sepi, spread bisa melebar.'));
  }
  if (modes.includes('luar') || modes.includes('luar-ringkas')) {
    blocks.push(...await askOutsideBlocks(sources, dataUsed, facts, !modes.includes('luar')));
  }
  return { id: 'emas', blocks, sources, dataUsed, facts };
}

/* RAK 13 — DATA LUAR (dolar/yield/perak/minyak/sentimen, whitelist tetap) */
/* ---------- DATA LUAR TEpercaya (whitelist tetap, terbukti 11 Des 2026) ----------
   Stooq CSV diuji dan 404 untuk semua simbol, jadi TIDAK dipakai.
   Yang terbukti hidup tanpa kunci:
   - biquote (sumber MT5 yang sama dengan emas): DXY, XAGUSD perak,
     USOIL minyak, US500, USTEC, EURUSD, USDJPY — candle harian hidup.
     Simbol yield/VIX di biquote kosong, tidak dikarang.
   - U.S. Treasury resmi (yield.xml): imbal hasil harian 2/10/30 tahun.
   - alternative.me: Fear & Greed kripto harian.
   Semua alamat tetap di kode server; pertanyaan pengguna tidak pernah
   menjadi alamat. Cache + timeout lewat jalur yang sama, gagal mengaku. */
const ASK_OUTSIDE = [
  { sym: 'DXY', label: 'Indeks Dolar DXY', dec: 3 },
  { sym: 'XAGUSD', label: 'Perak XAG/USD', dec: 3 },
  { sym: 'USOIL', label: 'Minyak USOIL', dec: 2 },
  { sym: 'US500', label: 'Bursa US500', dec: 1 },
  { sym: 'USTEC', label: 'Teknologi AS USTEC', dec: 1 },
  { sym: 'EURUSD', label: 'EUR/USD', dec: 5 },
  { sym: 'USDJPY', label: 'USD/JPY', dec: 3 },
];
function askOutsideMarkets() {
  return futProxy('ask:outside', 60000, async () => {
    const items = await Promise.all(ASK_OUTSIDE.map(async (cfg) => {
      try {
        const text = await httpsGetText('biquote.io', '/api/' + cfg.sym + '/ohlc?interval=1d&limit=3', 'biquote');
        const j = JSON.parse(text);
        const bars = (j.bars || []).map((b) => ({ t: Date.parse(b.openTime), o: Number(b.open), h: Number(b.high), l: Number(b.low), c: Number(b.close) }))
          .filter((b) => Number.isFinite(b.t) && Number.isFinite(b.c) && b.c > 0).sort((x, y) => x.t - y.t);
        if (!bars.length) throw new Error('kosong');
        const hari = bars[bars.length - 1], kemarin = bars[bars.length - 2];
        return { ...cfg, ok: true, price: hari.c, open: hari.o, high: hari.h, low: hari.l,
          chgDay: hari.o ? (hari.c - hari.o) / hari.o * 100 : null,
          chgPrev: kemarin && kemarin.c ? (hari.c - kemarin.c) / kemarin.c * 100 : null, barAt: hari.t };
      } catch (err) { return { ...cfg, ok: false, error: String(err && err.message || err).slice(0, 100) }; }
    }));
    if (!items.some((i) => i.ok)) throw new Error('semua data luar gagal');
    return { ok: true, source: 'data emas langsung', fetchedAt: new Date().toISOString(), items };
  });
}
function askTreasuryYield() {
  return futProxy('ask:yield', 6 * 3600000, async () => {
    const xml = await httpsGetText('home.treasury.gov', '/sites/default/files/interest-rates/yield.xml', 'Treasury AS');
    const blocks = String(xml).match(/<G_NEW_DATE>[\s\S]*?<\/G_NEW_DATE>/g) || [];
    const rows = blocks.map((b) => {
      const field = (tag) => { const m = b.match(new RegExp('<' + tag + '>([^<]*)</' + tag + '>')); return m ? m[1].trim() : ''; };
      return { date: field('BID_CURVE_DATE'), y2: Number(field('BC_2YEAR')), y10: Number(field('BC_10YEAR')), y30: Number(field('BC_30YEAR')) };
    }).filter((r) => r.date && Number.isFinite(r.y10));
    if (!rows.length) throw new Error('yield Treasury kosong');
    return { ok: true, source: 'U.S. Treasury resmi (harian)', fetchedAt: new Date().toISOString(), latest: rows[rows.length - 1], prev: rows[rows.length - 2] || null };
  });
}
function askFearGreed() {
  return futProxy('ask:fng', 30 * 60000, async () => {
    const text = await httpsGetText('api.alternative.me', '/fng/?limit=2', 'alternative.me');
    const j = JSON.parse(text);
    const d = j && Array.isArray(j.data) && j.data[0];
    if (!d || !Number.isFinite(Number(d.value))) throw new Error('Fear & Greed kosong');
    return { ok: true, source: 'Fear & Greed (harian)', fetchedAt: new Date().toISOString(),
      value: Number(d.value), label: String(d.value_classification || '').slice(0, 40),
      at: Number(d.timestamp) * 1000, prev: j.data[1] ? Number(j.data[1].value) : null };
  });
}
/* Blok konteks luar untuk Agen Emas: data pembanding, bukan ramalan.
   Hubungan dolar/yield dengan emas disebut sebagai pola umum yang
   sering terlihat, tegas bukan sebab pasti dan bukan perintah. */
async function askOutsideBlocks(sources, dataUsed, facts, ringkas) {
  const blocks = [];
  const [pasar, yieldR] = await Promise.all([aSafe(askOutsideMarkets()), aSafe(askTreasuryYield())]);
  if (pasar.ok) {
    sources.push(aSource('Data luar (DXY/perak/minyak/bursa)', pasar.data.fetchedAt, 5 * 60000, pasar.data.stale));
    dataUsed.push('data luar');
    const items = pasar.data.items;
    const dxy = items.find((i) => i.sym === 'DXY' && i.ok);
    if (dxy) { facts.dxy = dxy.price; facts.dxyChg = dxy.chgDay; }
    const tampil = ringkas ? items.filter((i) => ['DXY', 'XAGUSD', 'US500'].includes(i.sym)) : items;
    blocks.push(aBlock('Konteks dari luar terminal (gerak hari ini dari buka harian):'));
    blocks.push(aRows(tampil.map((i) => i.ok
      ? [i.label, aNum(i.price, i.dec) + ' · ' + aPct(i.chgDay) + ' hari ini' + (ringkas ? '' : ' · rentang ' + aNum(i.low, i.dec) + '—' + aNum(i.high, i.dec)), aCls(i.chgDay)]
      : [i.label, 'gagal diambil — tidak dikarang', 'neg'])));
    if (dxy && facts.dayMove != null && dxy.chgDay != null) {
      const searah = (facts.dayMove >= 0) === (dxy.chgDay >= 0);
      blocks.push(aNote('Hari ini emas ' + aSigned(facts.dayMove) + ' dan dolar ' + aPct(dxy.chgDay) + ' — ' +
        (searah ? 'bergerak searah, padahal pola yang sering terlihat justru berlawanan. Artinya ada tenaga lain yang bekerja; jangan baca dolar saja.'
          : 'berlawanan arah, sesuai pola yang sering terlihat (dolar dan emas kerap berlawanan). Ini konteks, bukan sebab pasti dan bukan ramalan.')));
    }
  } else {
    sources.push(aSource('Data luar', null, 0, false, pasar.error));
    blocks.push(aBlock('Data luar (dolar/perak/minyak/bursa) gagal diambil: ' + pasar.error + '. Tidak kuganti tebakan.'));
  }
  if (yieldR.ok) {
    sources.push(aSource('Yield U.S. Treasury resmi', yieldR.data.fetchedAt, 4 * 86400000, yieldR.data.stale));
    dataUsed.push('yield Treasury AS');
    const y = yieldR.data.latest, p = yieldR.data.prev;
    facts.y10 = y.y10;
    blocks.push(aRows([
      ['Imbal hasil AS 10 tahun', aNum(y.y10) + '%' + (p ? ' · ' + aSigned((y.y10 - p.y10) * 100, 0) + ' bp dari hari sebelumnya' : '') + ' · data ' + y.date, p ? aCls(-(y.y10 - p.y10)) : ''],
      ringkas ? null : ['2 tahun / 30 tahun', aNum(y.y2) + '% / ' + aNum(y.y30) + '% · selisih 10−2 = ' + aSigned((y.y10 - y.y2) * 100, 0) + ' bp'],
    ]));
    if (!ringkas) blocks.push(aNote('Yield adalah data harian resmi Treasury, bukan per detik. Pola umum: yield naik membuat emas (yang tidak membayar bunga) kurang menarik — tapi tidak selalu, dan ini bukan perintah entry.'));
  } else {
    sources.push(aSource('Yield U.S. Treasury', null, 0, false, yieldR.error));
    if (!ringkas) blocks.push(aBlock('Yield Treasury gagal diambil (' + yieldR.error + ').'));
  }
  return blocks;
}

/* ---------- ANALISIS MENDALAM (11 Des 2026, permintaan Restu) ----------
   Pertanyaan mencakup data besar, bukan itu-itu saja: keselarasan
   multi-timeframe, struktur swing, peta skenario level, volatilitas
   dibanding normalnya, perbandingan sesi, korelasi harian emas dengan
   dolar/perak/minyak/bursa, daftar kewaspadaan, dan briefing sesi.
   Semua dihitung dari candle dan feed yang sama-sama ber-whitelist;
   tidak ada label arah, tidak ada peluang karangan, tidak ada ramalan.
   "Skenario" = peta level nyata: bila candle tutup di atas/bawah level
   ini, level nyata berikutnya di sana — bukan janji harga ke sana. */
function aAtrWindow(bars, end) {
  if (!bars || end < 14 || end > bars.length) return null;
  let sum = 0;
  for (let i = end - 14; i < end; i++) {
    const c = bars[i], pc = bars[i - 1].c;
    sum += Math.max(c.h - c.l, Math.abs(c.h - pc), Math.abs(c.l - pc));
  }
  return sum / 14;
}
function aPivots(bars) {
  const highs = [], lows = [];
  for (let i = 2; i < bars.length - 2; i++) {
    const c = bars[i];
    if (c.h >= bars[i-1].h && c.h >= bars[i-2].h && c.h > bars[i+1].h && c.h > bars[i+2].h) highs.push({ p: c.h, t: c.t });
    if (c.l <= bars[i-1].l && c.l <= bars[i-2].l && c.l < bars[i+1].l && c.l < bars[i+2].l) lows.push({ p: c.l, t: c.t });
  }
  return { highs, lows };
}
function aMetrics(bars, price) {
  const b = bars[bars.length - 1];
  const gerak = (n) => bars.length > n ? b.c - bars[bars.length - 1 - n].c : null;
  return { bar: b, e9: aEma(bars, 9), e21: aEma(bars, 21), rsi: aRsi(bars),
    atr: aAtr(bars), atrLalu: aAtrWindow(bars, bars.length - 14),
    g10: gerak(10), g20: gerak(20), price: price != null ? price : b.c };
}
async function aLoadTfs(tfs, sources, dataUsed, price) {
  const hasil = await Promise.all(tfs.map((tf) => aSafe(askXauCandles(tf))));
  const out = {};
  tfs.forEach((tf, i) => {
    const r = hasil[i];
    if (!r.ok) { sources.push(aSource('Candle ' + tf, null, 0, false, r.error)); out[tf] = null; return; }
    sources.push(aSource('Candle ' + tf, r.data.fetchedAt, 3 * 60000, r.data.stale));
    if (!dataUsed.some((d) => d.includes('candle ' + tf))) dataUsed.push('candle ' + tf + ' (' + r.data.bars.length + ' bar)');
    const bars = aClosed(r.data.bars);
    out[tf] = { bars, m: aMetrics(bars, price) };
  });
  return out;
}
function aDiAtas(price, v) { return v == null ? '—' : (price >= v ? 'di atas' : 'di bawah') + ' ' + aNum(Math.abs(price - v)); }

async function askDeepBlocks(sources, dataUsed, facts, price, ringkas) {
  const tfs = ['M1', 'M5', 'M15', 'M30', 'H1', 'D1'];
  const d = await aLoadTfs(tfs, sources, dataUsed, price);
  const hidup = tfs.filter((tf) => d[tf]);
  if (!hidup.length) return [aBlock('Semua candle timeframe gagal diambil — analisis mendalam tidak kukarang.')];
  const hitung = (fn) => hidup.filter((tf) => fn(d[tf].m)).length;
  const atasE21 = hitung((m) => m.e21 != null && m.price >= m.e21);
  const e9Atas = hitung((m) => m.e9 != null && m.e21 != null && m.e9 >= m.e21);
  const rsiTinggi = hidup.filter((tf) => d[tf].m.rsi != null && d[tf].m.rsi >= 70);
  const rsiRendah = hidup.filter((tf) => d[tf].m.rsi != null && d[tf].m.rsi <= 30);
  facts.selarasE21 = atasE21 + '/' + hidup.length;
  const blocks = [aBlock('Keselarasan ' + hidup.length + ' timeframe terhadap harga ' + aNum(price) + ' — hitungan data, bukan label arah:')];
  blocks.push(aRows([
    ['Harga vs EMA21', 'di atas di ' + atasE21 + ' dari ' + hidup.length + ' TF · di bawah di ' + (hidup.length - atasE21) + ' TF'],
    ['EMA9 vs EMA21', 'EMA9 di atas di ' + e9Atas + ' TF · di bawah di ' + (hidup.length - e9Atas) + ' TF'],
    ['RSI wilayah tinggi (≥70)', rsiTinggi.length ? rsiTinggi.map((tf) => tf + ' ' + aNum(d[tf].m.rsi, 1)).join(' · ') : 'tidak ada'],
    ['RSI wilayah rendah (≤30)', rsiRendah.length ? rsiRendah.map((tf) => tf + ' ' + aNum(d[tf].m.rsi, 1)).join(' · ') : 'tidak ada'],
  ]));
  blocks.push({ type: 'table', head: ['TF', 'Tutup', '20 candle', 'vs EMA21', 'RSI', 'ATR'],
    rows: tfs.map((tf) => d[tf] ? [tf, aNum(d[tf].m.bar.c), aSigned(d[tf].m.g20), aDiAtas(d[tf].m.price, d[tf].m.e21), aNum(d[tf].m.rsi, 1), aNum(d[tf].m.atr)]
      : [tf, 'gagal', '—', '—', '—', '—']) });
  const kecil = ['M1', 'M5', 'M15'].filter((tf) => d[tf]), besar = ['M30', 'H1', 'D1'].filter((tf) => d[tf]);
  const sisi = (arr) => arr.length ? arr.filter((tf) => d[tf].m.e21 != null && d[tf].m.price >= d[tf].m.e21).length / arr.length : null;
  const sk = sisi(kecil), sb = sisi(besar);
  if (sk != null && sb != null) {
    blocks.push(aNote(Math.abs(sk - sb) < 0.34
      ? 'Timeframe kecil dan besar sedang bercerita mirip soal posisi harga terhadap EMA21 — peta lebih bersih dibaca, tetap bukan jaminan lanjut.'
      : 'Timeframe kecil dan besar sedang TIDAK sepakat soal posisi harga terhadap EMA21. Di keadaan begini sinyal candle kecil paling sering menipu; level timeframe besar lebih layak jadi pagar.'));
  }
  if (!ringkas) {
    for (const tf of ['M15', 'H1']) {
      if (!d[tf]) continue;
      const sw = aSwings(d[tf].bars, price);
      blocks.push(aRows([
        ['Level ' + tf + ' di atas', sw.res.length ? sw.res.map((s) => aNum(s.p) + ' (' + aSigned(s.p - price) + ')').join(' · ') : 'tidak ada swing jelas'],
        ['Level ' + tf + ' di bawah', sw.sup.length ? sw.sup.map((s) => aNum(s.p) + ' (' + aSigned(s.p - price) + ')').join(' · ') : 'tidak ada swing jelas'],
      ]));
    }
  }
  return blocks;
}

function askStructureBlocks(tf, bars, price) {
  const { highs, lows } = aPivots(bars);
  const cap = (arr, naik, turun) => arr.slice(-4).map((s, i, a4) => {
    const sebelum = i === 0 ? arr[arr.length - 5] : a4[i - 1];
    const label = !sebelum ? '' : ' ' + (s.p > sebelum.p ? naik : s.p < sebelum.p ? turun : 'sama');
    return aNum(s.p) + label + ' (' + aWibDate(s.t) + ')';
  }).join(' → ');
  const m = aMetrics(bars, price);
  const b = m.bar, badan = Math.abs(b.c - b.o), rentang = b.h - b.l;
  const sumbuAtas = b.h - Math.max(b.o, b.c), sumbuBawah = Math.min(b.o, b.c) - b.l;
  const blocks = [aBlock('Struktur swing ' + tf + ' dari pivot nyata (2 candle tiap sisi). HH/HL = puncak/lembah lebih tinggi dari sebelumnya, LH/LL = lebih rendah:')];
  blocks.push(aRows([
    ['Puncak terakhir', highs.length ? cap(highs, 'HH', 'LH') : 'belum ada pivot jelas'],
    ['Lembah terakhir', lows.length ? cap(lows, 'HL', 'LL') : 'belum ada pivot jelas'],
    ['Harga sekarang', aNum(price) + (highs.length && lows.length
      ? ' · di antara lembah ' + aNum(lows[lows.length - 1].p) + ' dan puncak ' + aNum(highs[highs.length - 1].p) + ' terakhir' : '')],
    ['Candle tertutup terakhir', 'badan ' + aNum(badan) + ' dari rentang ' + aNum(rentang) +
      (rentang > 0 ? ' (' + Math.round(badan / rentang * 100) + '%)' : '') + ' · sumbu atas ' + aNum(sumbuAtas) + ' · sumbu bawah ' + aNum(sumbuBawah)],
    ['ATR14 ' + tf, aNum(m.atr) + ' · rentang candle terakhir ' + (m.atr ? aNum(rentang / m.atr, 2) + '× ATR' : '—')],
  ]));
  const h2 = highs.slice(-2), l2 = lows.slice(-2);
  if (h2.length === 2 && l2.length === 2) {
    const puncakNaik = h2[1].p > h2[0].p, lembahNaik = l2[1].p > l2[0].p;
    blocks.push(aNote(puncakNaik && lembahNaik ? 'Dua pivot terakhir sama-sama bergeser ke atas (HH + HL). Itu catatan struktur yang sudah terjadi, bukan janji pivot berikutnya.'
      : !puncakNaik && !lembahNaik ? 'Dua pivot terakhir sama-sama bergeser ke bawah (LH + LL). Itu catatan struktur yang sudah terjadi, bukan janji pivot berikutnya.'
      : 'Puncak dan lembah terakhir bergerak berlawanan — struktur sedang menyempit atau melebar, bukan tangga rapi. Level pivot terakhir jadi pagar peta yang paling jujur.'));
  }
  return blocks;
}

function askScenarioBlocks(tf, bars, price, facts, spread) {
  const m = aMetrics(bars, price);
  const sw = aSwings(bars, price);
  const atas = sw.res.map((s) => ({ p: s.p, nama: 'swing ' + tf }));
  const bawah = sw.sup.map((s) => ({ p: s.p, nama: 'swing ' + tf }));
  if (facts.dayHigh != null && facts.dayHigh > price) atas.push({ p: facts.dayHigh, nama: 'tertinggi hari ini' });
  if (facts.dayLow != null && facts.dayLow < price) bawah.push({ p: facts.dayLow, nama: 'terendah hari ini' });
  if (m.e21 != null) (m.e21 > price ? atas : bawah).push({ p: m.e21, nama: 'EMA21 ' + tf });
  const rapih = (arr, desc) => {
    const out = [];
    arr.sort((x, y) => desc ? y.p - x.p : x.p - y.p);
    for (const s of arr) if (!out.some((o) => Math.abs(o.p - s.p) < 0.5)) out.push(s);
    return out.slice(0, 4);
  };
  const A = rapih(atas, false), B = rapih(bawah, true);
  const atr = m.atr;
  const jarak = (s) => aNum(s.p) + ' ' + s.nama + ' · ' + aSigned(s.p - price) + (atr ? ' (' + aNum(Math.abs(s.p - price) / atr, 2) + '× ATR)' : '');
  const blocks = [aBlock('Peta skenario ' + tf + ' dari level nyata di sekitar ' + aNum(price) + '. Ini peta, bukan ramalan — tidak ada persen peluang yang kukarang:')];
  blocks.push(aRows([
    ['Tangga di atas', A.length ? A.map(jarak).join('  |  ') : 'tidak ada level jelas di atas pada data ini'],
    ['Tangga di bawah', B.length ? B.map(jarak).join('  |  ') : 'tidak ada level jelas di bawah pada data ini'],
    ['Penggaris gerak', '1× ATR ' + tf + ' = ' + aNum(atr) + ' · spread sekarang ' + aNum(spread, 3)],
  ]));
  if (A[0] && B[0]) {
    blocks.push(aRows([
      ['Selagi di tengah', 'harga terjepit ' + aNum(B[0].p) + ' — ' + aNum(A[0].p) + ', lebar ' + aNum(A[0].p - B[0].p) +
        (atr ? ' (' + aNum((A[0].p - B[0].p) / atr, 1) + '× ATR)' : '') + '. Di tengah peta, jarak ke dua pagar sama-sama nyata.'],
      ['Bila candle ' + tf + ' tutup di atas ' + aNum(A[0].p), (A[1] ? 'level nyata berikutnya ' + jarak(A[1]) : 'tidak ada swing berikutnya di data ini — wilayah tanpa pagar terdekat') +
        '. Tutup candle lebih berarti daripada sumbu sesaat, tapi tetap bukan bukti lanjut.'],
      ['Bila candle ' + tf + ' tutup di bawah ' + aNum(B[0].p), (B[1] ? 'level nyata berikutnya ' + jarak(B[1]) : 'tidak ada swing berikutnya di data ini — wilayah tanpa pagar terdekat') +
        '. Sama: peta berubah, arah berikutnya tidak dijanjikan.'],
    ]));
    facts.petaAtas = A[0].p; facts.petaBawah = B[0].p;
  }
  blocks.push(aNote('Cara memakai peta ini dengan aman: tentukan dulu level mana yang membatalkan rencanamu dan berapa rugi di sana (tanya "risiko berdasarkan ATR, saldo … risiko …%"), baru bicara entry. Urutan terbalik adalah sumber rugi paling umum.'));
  return blocks;
}

async function askVolatilityBlocks(a, sources, dataUsed, facts, price, spread) {
  const d = await aLoadTfs([...new Set([a.tf, 'M15', 'H1', 'D1'])], sources, dataUsed, price);
  const blocks = [aBlock('Volatilitas dibanding normalnya sendiri — ATR14 sekarang melawan ATR14 empat belas candle sebelumnya:')];
  const rows = [];
  for (const tf of Object.keys(d)) {
    if (!d[tf]) { rows.push([tf, 'gagal diambil']); continue; }
    const m = d[tf].m;
    const rasio = m.atr && m.atrLalu ? m.atr / m.atrLalu : null;
    rows.push(['ATR ' + tf, aNum(m.atr) + ' · sebelumnya ' + aNum(m.atrLalu) +
      (rasio ? ' · ' + aNum(rasio, 2) + '× ' + (rasio >= 1.25 ? 'MELEBAR' : rasio <= 0.8 ? 'menyempit' : 'biasa saja') : ''),
      rasio >= 1.25 ? 'neg' : '']);
  }
  if (facts.dayHigh != null && d.D1 && d.D1.m.atr) {
    const rentang = facts.dayHigh - facts.dayLow;
    rows.push(['Rentang hari ini', aNum(rentang) + ' = ' + aNum(rentang / d.D1.m.atr, 2) + '× ATR harian (' + aNum(d.D1.m.atr) + ')' +
      (rentang / d.D1.m.atr >= 1 ? ' · hari ini sudah bergerak sejauh hari biasa penuh' : ' · masih di bawah gerak hari biasa')]);
  }
  if (spread != null && d.M15 && d.M15.m.atr) {
    rows.push(['Spread vs gerak', 'spread ' + aNum(spread, 3) + ' = ' + aNum(spread / d.M15.m.atr * 100, 1) + '% dari 1× ATR M15']);
  }
  blocks.push(aRows(rows));
  blocks.push(aNote('ATR melebar berarti SL jarak tetap jadi lebih mudah tersentuh dan lot yang sama berisiko lebih besar; ATR menyempit sering mendahului gerak, tapi tidak memberi tahu ke mana. Keduanya alasan menyesuaikan ukuran, bukan alasan menebak arah.'));
  return blocks;
}

const ASK_SESSION_DEFS = [
  { name: 'Asia · Tokyo', tz: 'Asia/Tokyo', openH: 9, closeH: 18 },
  { name: 'London', tz: 'Europe/London', openH: 8, closeH: 17 },
  { name: 'New York', tz: 'America/New_York', openH: 8, closeH: 17 },
];
function aLocalParts(tz, ts) {
  if (!fmtLokalAgen[tz]) fmtLokalAgen[tz] = new Intl.DateTimeFormat('en-GB', { timeZone: tz, weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
  const parts = fmtLokalAgen[tz].formatToParts(new Date(ts));
  const o = {}; parts.forEach((p) => { o[p.type] = p.value; });
  return { weekday: o.weekday, tanggal: o.year + '-' + o.month + '-' + o.day, mins: (Number(o.hour) % 24) * 60 + Number(o.minute) };
}
function askSessionCompareBlocks(bars) {
  const akhir = bars[bars.length - 1].t;
  const blocks = [aBlock('Perbandingan sesi dari candle M15 — kejadian TERAKHIR tiap sesi, tidak mencampur dua hari (data sampai ' + aWibDate(akhir) + '). Jam tumpang tindih dihitung di kedua sesi, apa adanya:')];
  const rows = ASK_SESSION_DEFS.map((def) => {
    /* Kelompokkan per tanggal kota sesi lalu ambil yang paling baru:
       24 jam mentah mencampur ekor sesi kemarin dengan sesi hari ini
       dan geraknya jadi bohong (tertangkap saat uji 11 Des). */
    const perTanggal = new Map();
    for (const b of bars) {
      const l = aLocalParts(def.tz, b.t);
      if (!['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].includes(l.weekday) || l.mins < def.openH * 60 || l.mins >= def.closeH * 60) continue;
      if (!perTanggal.has(l.tanggal)) perTanggal.set(l.tanggal, []);
      perTanggal.get(l.tanggal).push(b);
    }
    const tanggal = [...perTanggal.keys()].sort().pop();
    const isi = tanggal ? perTanggal.get(tanggal) : [];
    if (!isi.length) return [def.name, 'tidak ada candle sesi ini pada data M15 yang ada'];
    const h = Math.max(...isi.map((b) => b.h)), l = Math.min(...isi.map((b) => b.l));
    const gerak = isi[isi.length - 1].c - isi[0].o;
    const rata = isi.reduce((s, b) => s + (b.h - b.l), 0) / isi.length;
    return [def.name, aWibDate(isi[0].t) + ' · gerak ' + aSigned(gerak) + ' · rentang ' + aNum(l) + '—' + aNum(h) + ' (lebar ' + aNum(h - l) + ')' +
      ' · rata-rata candle ' + aNum(rata) + ' · ' + isi.length + ' candle', aCls(gerak)];
  });
  blocks.push(aRows(rows));
  blocks.push(aNote('Satu hari bukan hukum: sesi yang paling liar kemarin belum tentu paling liar hari ini, apalagi bila ada berita besar. Pakai ini untuk memilih jam jaga dan lebar SL, bukan arah.'));
  return blocks;
}

function askOutsideDaily() {
  return futProxy('ask:outside-daily', 30 * 60000, async () => {
    const cfgs = ASK_OUTSIDE.filter((c) => ['DXY', 'XAGUSD', 'USOIL', 'US500', 'EURUSD'].includes(c.sym));
    const items = await Promise.all(cfgs.map(async (cfg) => {
      try {
        const text = await httpsGetText('biquote.io', '/api/' + cfg.sym + '/ohlc?interval=1d&limit=45', 'biquote');
        const j = JSON.parse(text);
        const bars = (j.bars || []).map((b) => ({ t: Date.parse(b.openTime), c: Number(b.close) }))
          .filter((b) => Number.isFinite(b.t) && Number.isFinite(b.c) && b.c > 0).sort((x, y) => x.t - y.t);
        if (bars.length < 10) throw new Error('candle harian kurang');
        return { ...cfg, ok: true, bars };
      } catch (err) { return { ...cfg, ok: false, error: String(err && err.message || err).slice(0, 100) }; }
    }));
    if (!items.some((i) => i.ok)) throw new Error('semua candle harian luar gagal');
    return { ok: true, source: 'candle harian', fetchedAt: new Date().toISOString(), items };
  });
}
function aPearson(xs, ys) {
  const n = xs.length;
  if (n < 8) return null;
  const mx = xs.reduce((s, v) => s + v, 0) / n, my = ys.reduce((s, v) => s + v, 0) / n;
  let num = 0, dx = 0, dy = 0;
  for (let i = 0; i < n; i++) { num += (xs[i] - mx) * (ys[i] - my); dx += (xs[i] - mx) ** 2; dy += (ys[i] - my) ** 2; }
  return dx > 0 && dy > 0 ? num / Math.sqrt(dx * dy) : null;
}
async function askCorrelationBlocks(sources, dataUsed, facts, price) {
  const [xau, luar] = await Promise.all([aSafe(askXauCandles('D1')), aSafe(askOutsideDaily())]);
  if (!xau.ok || !luar.ok) {
    sources.push(aSource('Candle harian korelasi', null, 0, false, (xau.ok ? luar : xau).error));
    return [aBlock('Candle harian untuk korelasi gagal diambil (' + (xau.ok ? luar : xau).error + '). Angka korelasi tidak kukarang.')];
  }
  sources.push(aSource('Candle D1', xau.data.fetchedAt, 3 * 60000, xau.data.stale));
  sources.push(aSource('Candle harian luar', luar.data.fetchedAt, 60 * 60000, luar.data.stale));
  dataUsed.push('candle harian emas + dolar/perak/minyak/bursa');
  const hariKey = (t) => new Date(t).toISOString().slice(0, 10);
  const petaEmas = new Map(aClosed(xau.data.bars).map((b) => [hariKey(b.t), b.c]));
  const baca = (r) => r == null ? 'data kurang'
    : (r <= -0.6 ? 'berlawanan kuat' : r <= -0.3 ? 'berlawanan sedang' : r < 0.3 ? 'lemah / tidak jelas' : r < 0.6 ? 'searah sedang' : 'searah kuat');
  const rows = luar.data.items.map((i) => {
    if (!i.ok) return [i.label, 'gagal diambil — tidak dikarang', 'neg'];
    const pasangan = i.bars.filter((b) => petaEmas.has(hariKey(b.t)))
      .map((b) => ({ x: petaEmas.get(hariKey(b.t)), y: b.c }));
    const rx = [], ry = [];
    for (let k = 1; k < pasangan.length; k++) {
      rx.push((pasangan[k].x - pasangan[k-1].x) / pasangan[k-1].x);
      ry.push((pasangan[k].y - pasangan[k-1].y) / pasangan[k-1].y);
    }
    const r = aPearson(rx, ry);
    if (i.sym === 'DXY') facts.korelasiDxy = r;
    return [i.label, r == null ? 'hari sejajar kurang (' + rx.length + ')' :
      aSigned(r, 2) + ' · ' + baca(r) + ' · dari ' + rx.length + ' hari', r == null ? '' : aCls(r)];
  });
  return [
    aBlock('Korelasi gerak harian emas (tutup ke tutup, hari yang sejajar saja). −1 = selalu berlawanan, 0 = tidak berhubungan, +1 = selalu searah:'),
    aRows(rows),
    aNote('Korelasi adalah foto masa lalu sebulan lebih, bukan tali pengikat: ia bisa putus persis pada hari berita besar, yaitu hari kau paling membutuhkannya. Pakai sebagai konteks, pagar tetap level dan ukuran posisi.'),
  ];
}

async function askWatchBlocks(sources, dataUsed, facts, price, tick) {
  const d = await aLoadTfs(['M15', 'H1', 'D1'], sources, dataUsed, price);
  const awas = [], aman = [];
  if (tick.stale || price == null) awas.push(['Harga', 'tick BASI atau belum masuk — jangan entry dari harga ini']);
  else aman.push('tick segar');
  if (d.M15 && price != null) {
    const m = d.M15.m, sw = aSwings(d.M15.bars, price);
    if (sw.res[0] && m.atr && sw.res[0].p - price < 0.5 * m.atr) awas.push(['Pagar atas dekat', 'swing M15 ' + aNum(sw.res[0].p) + ' hanya ' + aNum(sw.res[0].p - price) + ' di atas (<½ ATR) — ruang sempit sebelum pagar']);
    if (sw.sup[0] && m.atr && price - sw.sup[0].p < 0.5 * m.atr) awas.push(['Pagar bawah dekat', 'swing M15 ' + aNum(sw.sup[0].p) + ' hanya ' + aNum(price - sw.sup[0].p) + ' di bawah (<½ ATR) — ruang sempit sebelum pagar']);
    const rasio = m.atr && m.atrLalu ? m.atr / m.atrLalu : null;
    if (rasio && rasio >= 1.25) awas.push(['Volatilitas melebar', 'ATR M15 ' + aNum(rasio, 2) + '× normalnya — SL jarak tetap lebih mudah tersentuh']);
    else if (rasio && rasio <= 0.8) awas.push(['Volatilitas menyempit', 'ATR M15 ' + aNum(rasio, 2) + '× normalnya — gerak tertekan, arah pelepasannya tidak diketahui']);
    else aman.push('volatilitas M15 biasa');
    if (tick.spread != null && m.atr && tick.spread > 0.08 * m.atr) awas.push(['Spread lebar', aNum(tick.spread, 3) + ' = ' + aNum(tick.spread / m.atr * 100, 1) + '% dari ATR M15']);
  }
  for (const tf of ['M15', 'H1', 'D1']) {
    if (!d[tf]) continue;
    const rsi = d[tf].m.rsi;
    if (rsi != null && rsi >= 70) awas.push(['RSI ' + tf + ' tinggi', aNum(rsi, 1) + ' — sudah jauh berlari di TF ini; mengejar di sini membayar harga paling mahal sejauh ini']);
    if (rsi != null && rsi <= 30) awas.push(['RSI ' + tf + ' rendah', aNum(rsi, 1) + ' — sudah jauh jatuh di TF ini; mengejar ke bawah menjual di lantai sejauh ini']);
  }
  if (facts.dayHigh != null && price != null) {
    const rentang = facts.dayHigh - facts.dayLow;
    if (rentang > 0) {
      const pos = (price - facts.dayLow) / rentang * 100;
      if (pos >= 88) awas.push(['Di atap hari ini', Math.round(pos) + '% rentang hari — tertinggi ' + aNum(facts.dayHigh) + ' tinggal ' + aNum(facts.dayHigh - price)]);
      else if (pos <= 12) awas.push(['Di lantai hari ini', Math.round(pos) + '% rentang hari — terendah ' + aNum(facts.dayLow) + ' tinggal ' + aNum(price - facts.dayLow)]);
      else aman.push('harga tidak menempel atap/lantai hari');
    }
    if (d.D1 && d.D1.m.atr && rentang >= d.D1.m.atr) awas.push(['Gerak hari sudah penuh', 'rentang ' + aNum(rentang) + ' ≥ ATR harian ' + aNum(d.D1.m.atr) + ' — sisa hari sering lebih berantakan, bukan selalu']);
  }
  const sesi = aSessions(), hidup = sesi.filter((s) => s.open);
  if (!hidup.length) awas.push(['Sesi mati', 'semua sesi utama tutup — likuiditas tipis, spread dan lompatan lebih rawan']);
  else if (hidup.length >= 2) awas.push(['Sesi tumpang tindih', hidup.map((s) => s.name).join(' + ') + ' — jam paling ramai, gerak dan sumbu paling cepat']);
  const blocks = [aBlock(awas.length
    ? 'Yang benar-benar perlu diwaspadai dari data sekarang (' + awas.length + ' hal):'
    : 'Dari pemeriksaanku tidak ada tanda bahaya data yang menyala sekarang — itu bukan janji aman, hanya tidak ada yang terdeteksi.')];
  if (awas.length) blocks.push(aRows(awas.map((r) => [r[0], r[1], 'neg'])));
  if (aman.length) blocks.push(aNote('Yang sedang normal: ' + aman.join(' · ') + '. Berita dan posisi diperiksa agen di bawah — baca ketiganya sebelum memutuskan apa pun.'));
  facts.jumlahAwas = awas.length;
  return blocks;
}

/* ---------- AGEN BERITA & EKONOMI ---------- */
function aEventWhy(name) {
  const n = String(name || '').toLowerCase();
  if (/fomc|interest rate|rate decision|monetary/.test(n)) return 'keputusan suku bunga — penggerak terbesar dolar dan emas';
  if (/cpi|inflation|pce|ppi/.test(n)) return 'data inflasi — menentukan harapan suku bunga berikutnya';
  if (/payroll|nonfarm|employment|unemployment|jobs|jobless/.test(n)) return 'data tenaga kerja — separuh mandat bank sentral';
  if (/gdp/.test(n)) return 'pertumbuhan ekonomi — kuat bisa menahan pemotongan bunga';
  if (/retail|consumer|sentiment|confidence/.test(n)) return 'belanja dan keyakinan konsumen';
  if (/speech|speaks|testimony/.test(n)) return 'pidato pejabat — pasar mencari isyarat arah bunga';
  if (/pmi|ism|manufacturing/.test(n)) return 'denyut pabrik dan jasa';
  return 'jadwal ekonomi yang bisa menggerakkan mata uangnya';
}
function aCountdown(ts) {
  const ms = ts - Date.now();
  if (ms < 0) return 'sudah lewat ' + aAge(-ms).replace('umur ', '');
  const m = Math.floor(ms / 60000), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60);
  return 'dalam ' + (d ? d + ' hari ' : '') + (h ? h + ' jam ' : '') + (m % 60) + ' menit';
}
async function agentBerita(a, modes) {
  const blocks = [], sources = [], dataUsed = [], facts = {};
  if (modes.includes('kalender') || modes.includes('jadwal-besar')) {
    const r = await aSafe(economicCalendar());
    if (!r.ok) {
      sources.push(aSource('Kalender ekonomi', null, 0, false, r.error));
      blocks.push(aBlock('Kalender ekonomi gagal diambil (' + r.error + '). Jadwal tidak kukarang.'));
    } else {
      sources.push(aSource('Kalender ekonomi', r.data.fetchedAt, 15 * 60000, r.data.stale));
      dataUsed.push('kalender ekonomi (' + r.data.events.length + ' peristiwa)');
      const now = Date.now();
      const depan = r.data.events.filter((e) => Date.parse(e.time) > now - 30 * 60000);
      const besar = depan.find((e) => /high/i.test(e.importance) && Date.parse(e.time) > now);
      if (besar) {
        facts.nextHigh = besar;
        const satuan = { percent: '%', percentage: '%' }[String(besar.unit || '').toLowerCase()] ?? (besar.unit ? ' ' + besar.unit : '');
        const angka = (v) => v == null ? '—' : aNum(v, besar.digits) + satuan;
        blocks.push(aBlock('Berita besar berikutnya: ' + besar.currency + ' · ' + besar.name));
        blocks.push(aRows([
          ['Waktu', aWibDate(Date.parse(besar.time)) + ' · ' + aCountdown(Date.parse(besar.time))],
          ['Perkiraan / Sebelumnya', angka(besar.forecast) + ' / ' + angka(besar.previous) + (besar.actual != null ? ' · aktual ' + angka(besar.actual) : '')],
          ['Kenapa penting', aEventWhy(besar.name)],
        ]));
        if (Date.parse(besar.time) - now < 3600000) blocks.push(aNote('⚠ Kurang dari sejam lagi. Spread bisa melebar dan harga melompat saat rilis — itu fakta jam rilis, bukan ramalan arah.'));
      } else blocks.push(aBlock('Tidak ada berita berdampak tinggi di daftar mendatang yang kuterima.'));
      const daftar = depan.filter((e) => Date.parse(e.time) > now).slice(0, 6);
      if (daftar.length) blocks.push({ type: 'table', head: ['Waktu WIB', 'Mata uang', 'Peristiwa', 'Dampak'],
        rows: daftar.map((e) => [aWibDate(Date.parse(e.time)).replace(' WIB', ''), e.currency || '—', e.name, /high/i.test(e.importance) ? 'TINGGI' : 'menengah']) });

      if (modes.includes('jadwal-besar')) {
        const batas = now + 10 * 86400000;
        const tinggi = depan.filter((e) => /high/i.test(e.importance) && Date.parse(e.time) > now && Date.parse(e.time) <= batas);
        const usd = tinggi.filter((e) => String(e.currency).toUpperCase() === 'USD');
        const hariIniWib = aHariWib(now);
        const hariIni = depan.filter((e) => Date.parse(e.time) > now && aHariWib(Date.parse(e.time)) === hariIniWib);
        facts.beritaTinggi10Hari = tinggi.length;
        blocks.push(aRows([
          ['Sepuluh hari ke depan', tinggi.length + ' berita berdampak tinggi · ' + usd.length + ' di antaranya USD (paling langsung ke emas)'],
          ['Sisa hari ini (WIB)', hariIni.length ? hariIni.length + ' peristiwa menengah ke atas, terdekat ' + hariIni[0].currency + ' ' + hariIni[0].name + ' ' + aCountdown(Date.parse(hariIni[0].time)) : 'tidak ada lagi di daftar'],
        ]));
        if (tinggi.length) {
          blocks.push(aBlock('Semua yang berdampak tinggi, urut waktu — tandai jamnya sebelum merencanakan entry besar:'));
          blocks.push({ type: 'table', head: ['Waktu WIB', 'Mata uang', 'Peristiwa', 'Perkiraan', 'Sebelumnya'],
            rows: tinggi.slice(0, 14).map((e) => {
              const satuan = { percent: '%', percentage: '%' }[String(e.unit || '').toLowerCase()] ?? (e.unit ? ' ' + e.unit : '');
              const angka = (v) => v == null ? '—' : aNum(v, e.digits) + satuan;
              return [aWibDate(Date.parse(e.time)).replace(' WIB', ''), e.currency || '—', e.name, angka(e.forecast), angka(e.previous)];
            }) });
          blocks.push(aNote('Aturan praktis yang jujur: menit-menit sekitar rilis berdampak tinggi spread melebar dan SL ketat sering tersapu sumbu. Itu soal jam, bukan soal arah — jadwal ini pagar waktumu.'));
        }
      }
    }
  }
  if (modes.includes('dunia')) {
    const r = await aSafe(marketNews());
    if (!r.ok) {
      sources.push(aSource('Berita dunia RSS', null, 0, false, r.error));
      blocks.push(aBlock('Berita dunia gagal diambil (' + r.error + ').'));
    } else {
      sources.push(aSource('Berita pasar dunia', r.data.fetchedAt, 20 * 60000, r.data.stale));
      dataUsed.push('berita RSS 3 sumber');
      let items = r.data.items;
      if (a.newsTopic) {
        const saring = items.filter((i) => i.tag === a.newsTopic);
        if (saring.length) items = saring;
        else blocks.push(aNote('Tidak ada judul segar bertopik ' + a.newsTopic + ' di feed saat ini; ini yang terbaru secara umum.'));
      }
      facts.headline = items[0] ? items[0].title : null;
      blocks.push(aBlock('Judul nyata terbaru' + (a.newsTopic ? ' · topik ' + a.newsTopic : '') + ' (Inggris apa adanya, ketuk untuk artikel asli):'));
      blocks.push({ type: 'links', items: items.slice(0, 6).map((i) => ({
        title: i.title, link: i.link,
        meta: i.source + ' · ' + i.tag + ' · ' + aWibDate(Date.parse(i.at)) + ' · ' + aAge(Date.now() - Date.parse(i.at)),
      })) });
      const gagal = (r.data.sources || []).filter((s) => !s.ok);
      if (gagal.length) blocks.push(aNote('Sumber yang sedang gagal: ' + gagal.map((s) => s.name).join(', ') + '. Sisanya tetap hidup.'));
    }
  }
  return { id: 'berita', blocks, sources, dataUsed, facts };
}

/* ---------- AGEN KRIPTO ---------- */
async function agentKripto(a, modes) {
  const blocks = [], sources = [], dataUsed = [], facts = {};
  const r = await aSafe(futTickers());
  if (!r.ok) {
    sources.push(aSource('Ticker OKX Perp', null, 0, false, r.error));
    blocks.push(aBlock('Data OKX gagal diambil (' + r.error + '). Harga koin tidak kukarang.'));
    return { id: 'kripto', blocks, sources, dataUsed, facts };
  }
  sources.push(aSource('Ticker OKX Perp via server', r.data.fetchedAt, 60000, r.data.stale));
  dataUsed.push('ticker OKX 5 koin');
  const coins = r.data.data.map((d) => {
    const last = Number(d.last), open = Number(d.open24h);
    return { sym: String(d.instId || '').split('-')[0], last, bid: Number(d.bidPx), ask: Number(d.askPx),
      high: Number(d.high24h), low: Number(d.low24h), chg: open > 0 ? (last - open) / open * 100 : null, ts: Number(d.ts) };
  }).filter((c) => ASK_COINS.includes(c.sym) && Number.isFinite(c.last));
  const avg = coins.length ? coins.reduce((s, c) => s + (c.chg || 0), 0) / coins.length : null;
  facts.avg = avg; facts.coins = coins;
  const urut = coins.slice().sort((x, y) => (y.chg || 0) - (x.chg || 0));

  if (modes.includes('koin') && a.symbols.length === 1) {
    const c = coins.find((x) => x.sym === a.symbols[0]);
    if (c) {
      const rentang = c.high - c.low;
      blocks.push(aRows([
        [c.sym + '/USDT Perp', aCoinPx(c.last) + ' · ' + aPct(c.chg) + ' 24 jam', aCls(c.chg)],
        ['Bid / Ask', aCoinPx(c.bid) + ' / ' + aCoinPx(c.ask)],
        ['Tinggi / Rendah 24J', aCoinPx(c.high) + ' / ' + aCoinPx(c.low)],
        ['Posisi di rentang 24J', rentang > 0 ? Math.round((c.last - c.low) / rentang * 100) + '% dari lantai' : '—'],
        ['Peringkat di 5 koin', 'nomor ' + (urut.findIndex((x) => x.sym === c.sym) + 1) + ' dari ' + coins.length + ' hari ini'],
        ['Sumber', 'OKX Perp via server · ' + aWib(Date.parse(r.data.fetchedAt))],
      ]));
    }
  } else {
    const tampil = modes.includes('banding') && a.symbols.length >= 2
      ? urut.filter((c) => a.symbols.includes(c.sym)) : urut;
    blocks.push(aBlock(modes.includes('banding') && a.symbols.length >= 2
      ? 'Perbandingan ' + tampil.map((c) => c.sym).join(' vs ') + ', diurutkan dari yang paling kuat 24 jam:'
      : 'Lima koin utama, diurutkan dari yang paling kuat 24 jam:'));
    blocks.push({ type: 'table', head: ['Koin', 'Harga', '24 jam', 'Tinggi 24J', 'Rendah 24J'],
      rows: tampil.map((c) => [c.sym, aCoinPx(c.last), aPct(c.chg), aCoinPx(c.high), aCoinPx(c.low)]) });
    if (tampil.length >= 2) {
      const selisih = (tampil[0].chg || 0) - (tampil[tampil.length - 1].chg || 0);
      blocks.push(aRows([
        ['Terkuat / Terlemah', tampil[0].sym + ' ' + aPct(tampil[0].chg) + ' / ' + tampil[tampil.length - 1].sym + ' ' + aPct(tampil[tampil.length - 1].chg)],
        ['Jarak keduanya', aNum(selisih) + ' poin persen'],
        ['Rata-rata 5 koin', aPct(avg) + ' · indeks buatan kita, bukan indeks resmi', aCls(avg)],
      ]));
    }
  }
  if (modes.includes('sentimen') || modes.includes('semua') || modes.includes('banding')) {
    const f = await aSafe(askFearGreed());
    if (f.ok) {
      sources.push(aSource('Fear & Greed', f.data.fetchedAt, 2 * 86400000, f.data.stale));
      dataUsed.push('Fear & Greed kripto');
      facts.fng = f.data.value;
      blocks.push(aRows([['Sentimen kripto', f.data.value + '/100 · ' + f.data.label +
        (f.data.prev != null ? ' · kemarin ' + f.data.prev : '') + ' · indeks harian', f.data.value >= 55 ? 'pos' : f.data.value <= 45 ? 'neg' : '']]));
      blocks.push(aNote('Sentimen adalah cermin keramaian, bukan ramalan. Angka sangat rendah/tinggi sering datang sesudah gerak besar, bukan sebelumnya.'));
    } else sources.push(aSource('Fear & Greed', null, 0, false, f.error));
  }
  if (modes.includes('mendalam')) blocks.push(...await askCryptoDeepBlocks(a, coins, sources, dataUsed, facts));
  return { id: 'kripto', blocks, sources, dataUsed, facts };
}


/* Kripto mendalam: candle H1 OKX yang sama dengan chart Futures kita,
   plus funding rate dan open interest publik OKX (alamat tetap,
   instrumen dari whitelist 5 koin). Funding/OI adalah data posisi
   keramaian perpetual, bukan ramalan. */
function askOkxDeriv(sym) {
  const inst = sym + '-USDT-SWAP';
  return futProxy('ask:deriv:' + sym, 60000, async () => {
    const [f, o] = await Promise.all([
      aSafe(okxGetJson('/api/v5/public/funding-rate?instId=' + encodeURIComponent(inst))),
      aSafe(okxGetJson('/api/v5/public/open-interest?instType=SWAP&instId=' + encodeURIComponent(inst))),
    ]);
    const fd = f.ok && Array.isArray(f.data.data) ? f.data.data[0] : null;
    const od = o.ok && Array.isArray(o.data.data) ? o.data.data[0] : null;
    if (!fd && !od) throw new Error('funding dan open interest ' + sym + ' gagal');
    return { ok: true, fetchedAt: new Date().toISOString(),
      funding: fd ? Number(fd.fundingRate) : null,
      fundingAt: fd ? Number(fd.nextFundingTime || fd.fundingTime) : null,
      oiUsd: od ? Number(od.oiUsd) : null, oi: od ? Number(od.oi) : null };
  });
}
async function askCryptoDeepBlocks(a, coins, sources, dataUsed, facts) {
  const syms = a.symbols.length ? a.symbols : ASK_COINS;
  /* Berurutan per koin: 15 permintaan OKX serentak terbukti timeout
     dari VM saat uji; cache membuat pertanyaan berikutnya cepat. */
  const hasil = [];
  for (const sym of syms) {
    const [c, dv] = await Promise.all([aSafe(futCandles(sym + '-USDT-SWAP', '1H')), aSafe(askOkxDeriv(sym))]);
    let bars = null;
    if (c.ok) {
      bars = c.data.data.map((r) => ({ t: Number(r[0]), o: Number(r[1]), h: Number(r[2]), l: Number(r[3]), c: Number(r[4]), open: String(r[8]) !== '1' }))
        .filter((b) => Number.isFinite(b.t) && Number.isFinite(b.c) && b.c > 0).sort((x, y) => x.t - y.t);
      bars = aClosed(bars);
    }
    hasil.push({ sym, bars, candleAt: c.ok ? c.data.fetchedAt : null, candleStale: c.ok && c.data.stale,
      candleErr: c.ok ? null : c.error, deriv: dv.ok ? dv.data : null, derivErr: dv.ok ? null : dv.error });
  }
  const blocks = [];
  const okCandle = hasil.filter((h) => h.bars && h.bars.length >= 25);
  if (okCandle.length) {
    sources.push(aSource('Candle H1 OKX Perp', okCandle[0].candleAt, 5 * 60000, okCandle.some((h) => h.candleStale)));
    dataUsed.push('candle H1 OKX ' + okCandle.map((h) => h.sym).join('/'));
  }
  const okDeriv = hasil.filter((h) => h.deriv);
  if (okDeriv.length) {
    sources.push(aSource('Funding + open interest OKX', okDeriv[0].deriv.fetchedAt, 5 * 60000, false));
    dataUsed.push('funding + open interest OKX');
  }
  if (!okCandle.length && !okDeriv.length) {
    sources.push(aSource('Candle H1 + derivatif OKX', null, 0, false, (hasil[0] && (hasil[0].candleErr || hasil[0].derivErr)) || 'gagal'));
    return [aBlock('Candle H1 dan data funding OKX gagal diambil — analisis kripto mendalam tidak kukarang.')];
  }
  const harga = (sym) => { const c = coins.find((x) => x.sym === sym); return c ? c.last : null; };
  if (syms.length === 1 && okCandle.length) {
    const h = okCandle[0], price = harga(h.sym) != null ? harga(h.sym) : h.bars[h.bars.length - 1].c;
    const m = aMetrics(h.bars, price), sw = aSwings(h.bars, price);
    blocks.push(aBlock('Bedah ' + h.sym + ' dari candle H1 OKX (' + h.bars.length + ' bar tertutup):'));
    blocks.push(aRows([
      ['EMA9 / EMA21 H1', aCoinPx(m.e9) + ' / ' + aCoinPx(m.e21) + ' · harga ' + aDiAtas(price, m.e21) + ' EMA21'],
      ['RSI14 H1', aNum(m.rsi, 1) + (m.rsi >= 70 ? ' · wilayah tinggi (≥70)' : m.rsi <= 30 ? ' · wilayah rendah (≤30)' : ' · wilayah tengah')],
      ['ATR14 H1', aCoinPx(m.atr) + (price ? ' = ' + aNum(m.atr / price * 100, 2) + '% dari harga per jam biasa' : '') +
        (m.atrLalu ? ' · ' + aNum(m.atr / m.atrLalu, 2) + '× normalnya' : '')],
      ['20 candle H1', aSigned(m.g20 == null ? null : m.g20, Math.abs(price) >= 100 ? 1 : 4) + ' dari ' + aCoinPx(price - (m.g20 || 0))],
      ['Swing di atas', sw.res.length ? sw.res.map((x) => aCoinPx(x.p)).join(' · ') : 'tidak ada swing jelas'],
      ['Swing di bawah', sw.sup.length ? sw.sup.map((x) => aCoinPx(x.p)).join(' · ') : 'tidak ada swing jelas'],
    ]));
  } else if (okCandle.length) {
    blocks.push(aBlock('Bedah H1 semua koin — ATR% adalah gerak sejam biasa terhadap harga, penggaris lebar SL yang jujur:'));
    blocks.push({ type: 'table', head: ['Koin', 'vs EMA21 H1', 'RSI H1', 'ATR H1', 'ATR %', '20 jam'],
      rows: hasil.map((h) => {
        if (!h.bars || h.bars.length < 25) return [h.sym, 'gagal', '—', '—', '—', '—'];
        const price = harga(h.sym) != null ? harga(h.sym) : h.bars[h.bars.length - 1].c;
        const m = aMetrics(h.bars, price);
        return [h.sym, m.e21 == null ? '—' : (price >= m.e21 ? 'di atas ' : 'di bawah ') + aNum(Math.abs(price - m.e21) / price * 100, 2) + '%',
          aNum(m.rsi, 1), aCoinPx(m.atr), m.atr && price ? aNum(m.atr / price * 100, 2) + '%' : '—',
          m.g20 != null && price - m.g20 ? aPct(m.g20 / (price - m.g20) * 100) : '—'];
      }) });
  }
  if (okDeriv.length) {
    blocks.push(aBlock('Posisi keramaian perpetual OKX — funding positif berarti long membayar short tiap periode, negatif sebaliknya:'));
    blocks.push({ type: 'table', head: ['Koin', 'Funding', 'Berikutnya', 'Open interest'],
      rows: hasil.map((h) => h.deriv
        ? [h.sym, h.deriv.funding == null ? '—' : aSigned(h.deriv.funding * 100, 4) + '%',
           h.deriv.fundingAt ? aWib(h.deriv.fundingAt) : '—',
           h.deriv.oiUsd ? '$' + aNum(h.deriv.oiUsd / 1e6, 1) + ' jt' : '—']
        : [h.sym, 'gagal', '—', '—']) });
    const panas = okDeriv.filter((h) => h.deriv.funding != null && Math.abs(h.deriv.funding) >= 0.0005);
    blocks.push(aNote(panas.length
      ? 'Funding ' + panas.map((h) => h.sym).join(', ') + ' sedang jauh dari nol — satu sisi keramaian membayar mahal untuk bertahan. Itu tanda keramaian sesak, bukan tanda arah berikutnya.'
      : 'Funding yang diperiksa dekat nol — keramaian perpetual sedang tidak sesak di satu sisi. Tetap bukan ramalan.'));
  }
  return blocks;
}

/* ---------- AGEN RISIKO & POSISI ---------- */
function aParseNum(s) {
  if (s == null) return null;
  let t = String(s).trim().replace(/\s+/g, '');
  t = t.replace(/(\d)\.(\d{3})(?=\D|$)/g, '$1$2'); // 1.000 = seribu
  t = t.replace(',', '.');
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}
function aFindNum(q, pola) {
  const m = q.match(pola);
  return m ? aParseNum(m[1]) : null;
}
async function agentRisiko(a, modes) {
  const blocks = [], sources = [], dataUsed = [], facts = {};
  if (modes.includes('lot')) {
    const q = a.q;
    const saldo = aFindNum(q, /(?:saldo|modal|balance|dana|uangku|punya)\D{0,12}?(\d[\d.,]*)/);
    const risikoPct = aFindNum(q, /(?:risiko|resiko|risk)\D{0,8}?(\d[\d.,]*)\s*(?:%|persen)/) ??
      aFindNum(q, /(\d[\d.,]*)\s*(?:%|persen)\s*(?:risiko|resiko|dari saldo|dari modal)?/);
    const jarak = aFindNum(q, /(?:sl|stop ?loss|jarak|stop)\D{0,12}?(\d[\d.,]*)/);
    const lotTanya = aFindNum(q, /lot\D{0,6}?(0[.,]\d+|\d[\d.,]*)/) ?? aFindNum(q, /(0[.,]\d+)\s*lot/);
    dataUsed.push('angka dari pertanyaanmu');
    if (saldo && risikoPct && jarak) {
      const risikoUsd = saldo * risikoPct / 100;
      const lot = risikoUsd / (jarak * 100);
      blocks.push(aRows([
        ['Saldo / risiko', aNum(saldo) + ' USD · ' + aNum(risikoPct, risikoPct % 1 ? 2 : 0) + '% = ' + aNum(risikoUsd) + ' USD sekali salah'],
        ['Jarak SL', aNum(jarak) + ' dolar gerak emas'],
        ['Lot yang cocok', aNum(lot, 3) + ' lot', 'pos'],
        ['Cek balik', 'gerak ' + aNum(jarak) + ' × ' + aNum(lot, 3) + ' lot × 100 = ' + aNum(jarak * lot * 100) + ' USD'],
      ]));
      if (lot < 0.01) blocks.push(aNote('⚠ Di bawah lot minimum kebanyakan broker (0,01). Artinya jarak SL itu terlalu lebar untuk saldo dan risiko ini — bukan alasan menaikkan risiko diam-diam.'));
      blocks.push(aNote('Perkiraan 1 lot = 100 oz, gerak $1 = $100 per lot, belum spread dan komisi. Cek spesifikasi broker sebelum memakai.'));
    } else if (lotTanya && jarak) {
      const rugi = lotTanya * jarak * 100;
      blocks.push(aRows([
        ['Lot / jarak SL', aNum(lotTanya, 3) + ' lot · ' + aNum(jarak) + ' dolar'],
        ['Rugi bila SL kena', '±' + aNum(rugi) + ' USD', 'neg'],
        ['Nilai gerak $1', aNum(lotTanya * 100) + ' USD per 1 dolar gerak emas'],
        saldo ? ['Terhadap saldo', aPct(rugi / saldo * 100) + ' dari ' + aNum(saldo) + ' USD'] : null,
      ]));
      blocks.push(aNote('Belum spread, komisi, dan selip harga saat berita.'));
    } else {
      blocks.push(aBlock('Angkanya belum lengkap, jadi tidak kuhitung dari tebakan. Sebut tiga hal, contoh: "saldo 1000, risiko 1%, SL 8 dolar" — atau "lot 0,01 SL 10 rugi berapa".'));
      blocks.push(aRows([
        ['Saldo terbaca', saldo ? aNum(saldo) + ' USD' : 'belum disebut'],
        ['Risiko terbaca', risikoPct ? aNum(risikoPct) + '%' : 'belum disebut'],
        ['Jarak SL terbaca', jarak ? aNum(jarak) + ' dolar' : 'belum disebut'],
      ]));
    }
  }
  if (modes.includes('posisi') && a.pos && a.pos.manual) {
    /* RAK 25: posisi yang diisi sendiri di HP (tamu/pemula). Harga
       nyata terminal yang sama dengan panelnya: emas tick server,
       BTC-HYPE OKX Perp, EVAA mark Gate. Tanpa kunci API, tanpa login
       bursa; angka resmi tetap aplikasi bursanya. */
    const pos = a.pos;
    let harga = null, sumber = '', diambil = null, basi = false;
    if (pos.sym === 'XAU') {
      const t = state.tick;
      if (t && Number.isFinite(Number(t.mid))) { harga = Number(t.mid); diambil = t.receivedAt; basi = Date.now() - Date.parse(t.receivedAt) > 5000; }
      sumber = 'Harga emas terminal';
    } else if (pos.sym === 'EVAA') {
      const r = await aSafe(evaaTicker());
      sumber = 'Mark EVAA Gate.io Perp';
      if (r.ok) { harga = Number(r.data.data.markPx); diambil = r.data.fetchedAt; basi = r.data.stale; }
    } else {
      const r = await aSafe(futTickers());
      sumber = 'Mark ' + pos.sym + ' OKX Perp via server';
      if (r.ok) {
        const d = r.data.data.find((x) => String(x.instId || '').split('-')[0] === pos.sym);
        if (d) {
          const mark = Number(d.markPx);
          harga = Number.isFinite(mark) && mark > 0 ? mark : Number(d.last);
          if (!(Number.isFinite(mark) && mark > 0)) sumber = 'Harga terakhir ' + pos.sym + ' OKX Perp via server (mark belum menjawab)';
          diambil = r.data.fetchedAt; basi = r.data.stale;
        }
      }
    }
    sources.push(aSource(sumber, diambil, 60000, basi, harga ? null : 'harga belum menjawab'));
    dataUsed.push(sumber.toLowerCase(), 'posisi yang kau isi sendiri di HP ini');
    if (!harga || !Number.isFinite(harga)) {
      blocks.push(aBlock('Harga ' + pos.sym + ' belum menjawab, jadi untung-rugimu tidak kuhitung dari harga lama. Coba lagi sebentar.'));
    } else {
      const pnl = (pos.side === 'long' ? harga - pos.entry : pos.entry - harga) * pos.size;
      const margin = pos.entry * pos.size / pos.lev;
      const roi = margin > 0 ? pnl / margin * 100 : null;
      facts.evaaPnl = pnl;
      const jarakM = (target, label, kosong) => {
        if (target == null) return [label, kosong];
        const pct = (target - harga) / harga * 100;
        return [label, aCoinPx(target) + ' · harga harus ' + (pct >= 0 ? 'naik' : 'turun') + ' ' + aNum(Math.abs(pct), 1) + '% lagi'];
      };
      blocks.push(aBlock('Ini posisi yang kau isi sendiri di panel Posisi Saya — bukan posisi pemilik terminal, dan angkanya hanya tinggal di HP-mu.'));
      blocks.push(aRows([
        ['Posisimu', pos.sym + ' ' + (pos.side === 'long' ? 'LONG (bertaruh naik)' : 'SHORT (bertaruh turun)') + ' · ' + aNum(pos.lev, 0) + 'x · jumlah ' + aNum(pos.size, pos.size % 1 ? 4 : 0) + ' · masuk di ' + aCoinPx(pos.entry)],
        ['Harga sekarang', aCoinPx(harga) + (basi ? ' · BASI, hati-hati' : '')],
        ['Untung/rugi sekarang', aSigned(pnl, 2) + ' USDT · ' + aPct(roi) + ' dari modal posisi', aCls(pnl)],
        ['Modal posisi (perkiraan)', aNum(margin, 2) + ' USDT (harga masuk × jumlah ÷ leverage)'],
        jarakM(pos.tp, 'Target untung (TP)', 'tidak dipasang'),
        pos.sl != null ? jarakM(pos.sl, 'Batas rugi (SL)', '—') : ['Batas rugi (SL)', 'TIDAK DIPASANG — penurunan tidak punya rem otomatis'],
        ['Nilai gerak 1%', aNum(harga * 0.01 * pos.size, 2) + ' USDT tiap harga gerak 1%'],
      ]));
      if (modes.includes('stres')) {
        const arah = pos.side === 'long' ? 1 : -1;
        blocks.push(aBlock('Kalau harga gerak segini, untung-rugimu kira-kira segini — hitungan lurus, bukan ramalan:'));
        blocks.push({ type: 'table', head: ['Skenario', 'Harga', 'Untung/rugi', 'Dari modal'], rows: [-10, -5, 5, 10].map((pct) => {
          const h2 = harga * (1 + pct / 100), p2 = arah * (h2 - pos.entry) * pos.size;
          return [(pct > 0 ? 'Naik ' : 'Turun ') + Math.abs(pct) + '%', aCoinPx(h2), aSigned(p2, 2) + ' USDT', margin > 0 ? aPct(p2 / margin * 100, 1) : '—'];
        }) });
      }
      if (pos.lev >= 50) blocks.push(aNote('PERINGATAN LEVERAGE LIAR: ' + aNum(pos.lev, 0) + 'x berarti gerakan melawanmu jauh di bawah 2% sudah bisa mendekati likuidasi; di 250x perkiraannya cuma sekitar 0,3%. Satu sumbu candle atau lompatan harga mark bisa menghabiskan modal, dan biaya buka+tutup saja memakan potongan besar dari margin. Banyak bursa/koin tidak menawarkan leverage setinggi ini — angka resmi likuidasi tetap dari bursamu.'));
      blocks.push(aNote('Perkiraan pemeriksa: belum biaya dan funding, harga bursa tempatmu bisa beda sedikit. Angka resmi tetap di aplikasi bursamu. Aku tidak bisa membuka atau menutup posisi apa pun.'));
    }
  } else if (modes.includes('posisi') && a.peran === 'tamu' && !a.pos) {
    /* RAK 25: tamu tanpa posisi manual tidak pernah disuguhi posisi
       pemilik — server memang tidak menyimpannya. */
    blocks.push(aBlock('Kau masuk sebagai tamu, dan panel Posisi Saya di HP ini masih kosong — jadi belum ada posisi yang bisa kuhitung. Posisi pemilik terminal tidak disimpan di server dan tidak bisa dilihat tamu.'));
    blocks.push(aNote('Mau melihat posisimu sendiri? Buka halaman Futures, panel Posisi Saya, lalu ketuk "Isi Posisiku" — pemandunya bertanya satu-satu dengan bahasa sederhana, tanpa kunci API dan tanpa login bursa. Sesudah terisi, tanya aku lagi.'));
  } else if (modes.includes('posisi')) {
    const pos = a.pos;
    const r = await aSafe(evaaTicker());
    if (!r.ok) {
      sources.push(aSource('Mark EVAA Gate', null, 0, false, r.error));
      blocks.push(aBlock('Gate belum menjawab (' + r.error + '), jadi PnL posisimu tidak kuhitung dari harga lama.'));
    } else {
      sources.push(aSource('Mark EVAA Gate.io Perp', r.data.fetchedAt, 60000, r.data.stale));
      dataUsed.push('mark EVAA Gate', 'angka posisi yang tampil di HP-mu');
      const d = r.data.data, mark = Number(d.markPx);
      facts.evaaMark = mark;
      if (!pos) {
        blocks.push(aRows([['EVAA/USDT Perp', 'mark ' + aNum(mark, 4) + ' · ' + aPct(Number(d.changePct)) + ' 24 jam · Gate']]));
        blocks.push(aNote('Angka posisimu tidak ikut terkirim dari halaman ini, jadi PnL tidak kuhitung. Buka halaman Futures sekali lalu tanya lagi.'));
      } else {
        const pnl = (pos.side === 'long' ? mark - pos.entry : pos.entry - mark) * pos.size;
        const marginAwal = pos.entry * pos.size / pos.lev;
        const roi = marginAwal > 0 ? pnl / marginAwal * 100 : null;
        facts.evaaPnl = pnl;
        const jarak = (target, label, kosong) => {
          if (target == null) return [label, kosong];
          const pct = (target - mark) / mark * 100;
          return [label, aNum(target, 4) + ' · harga harus ' + (pct >= 0 ? 'naik' : 'turun') + ' ' + aNum(Math.abs(pct), 1) + '% lagi'];
        };
        blocks.push(aRows([
          ['Posisi EVAA', (pos.side === 'long' ? 'LONG' : 'SHORT') + ' ' + pos.mode + ' ' + aNum(pos.lev, 0) + 'x · ' + aNum(pos.size, pos.size % 1 ? 4 : 0) + ' EVAA · masuk ' + aNum(pos.entry, 4)],
          ['Mark Gate sekarang', aNum(mark, 4) + ' · ' + aPct(Number(d.changePct)) + ' 24 jam · ' + aWib(Date.parse(r.data.fetchedAt)), aCls(Number(d.changePct))],
          ['PnL belum terealisasi', aSigned(pnl, 4) + ' USDT · ROI ' + aPct(roi), aCls(pnl)],
          ['Margin', aNum(pos.margin) + ' USDT tampil di Gate · margin awal ' + aNum(marginAwal, 4) + ' USDT'],
          jarak(pos.tp, 'Jarak TP', 'TP tidak dipasang'),
          jarak(pos.liq, 'Jarak likuidasi', '-- · Gate tidak menampilkan estimasinya, tidak dikarang'),
          pos.sl != null ? jarak(pos.sl, 'Jarak SL', '—') : ['SL', 'tidak dipasang'],
          ['Funding Gate', Number.isFinite(Number(d.fundingRate)) ? aSigned(Number(d.fundingRate) * 100, 4) + '%' : '—'],
        ]));

        if (modes.includes('stres')) {
          const arah = pos.side === 'long' ? 1 : -1;
          const skenario = [-20, -10, -5, 5, 10, 20].map((pct) => {
            const hargaBaru = mark * (1 + pct / 100);
            const pnlBaru = arah * (hargaBaru - pos.entry) * pos.size;
            return [(pct > 0 ? 'Naik ' : 'Turun ') + Math.abs(pct) + '%', aNum(hargaBaru, 4), aSigned(pnlBaru, 4) + ' USDT',
              marginAwal > 0 ? aPct(pnlBaru / marginAwal * 100, 1) : '—'];
          });
          blocks.push(aBlock('Uji stres posisimu dari mark sekarang — hitungan lurus, bukan ramalan EVAA ke mana:'));
          blocks.push({ type: 'table', head: ['Skenario', 'Harga', 'PnL', 'ROI'], rows: skenario });
          blocks.push(aRows([
            ['Impas (entry)', aNum(pos.entry, 4) + ' · harga harus ' + (pos.entry >= mark ? 'naik' : 'turun') + ' ' + aNum(Math.abs(pos.entry - mark) / mark * 100, 1) + '% dari mark'],
            ['Nilai gerak 1%', aNum(mark * 0.01 * pos.size, 4) + ' USDT per 1% gerak EVAA pada ukuran ini'],
            ['Pagar yang terpasang', 'TP ' + (pos.tp != null ? aNum(pos.tp, 4) : 'tidak ada') + ' · SL ' + (pos.sl != null ? aNum(pos.sl, 4) : 'TIDAK ADA — penurunan tidak punya rem otomatis')],
          ]));
        }
        blocks.push(aNote('Pemeriksa saja: belum fee dan funding, angka resmi tetap di aplikasi Gate. Aku tidak bisa dan tidak akan menutup posisimu.'));
      }
    }
  }

  if (modes.includes('risiko-atr')) {
    const r = await aSafe(askXauCandles(a.tf));
    if (!r.ok) {
      sources.push(aSource('Candle ' + a.tf, null, 0, false, r.error));
      blocks.push(aBlock('Candle ' + a.tf + ' gagal, jadi ATR dan hitungan risikonya tidak kukarang.'));
    } else {
      sources.push(aSource('Candle ' + a.tf, r.data.fetchedAt, 3 * 60000, r.data.stale));
      dataUsed.push('ATR ' + a.tf);
      const bars = aClosed(r.data.bars), atr = aAtr(bars);
      const q = a.q;
      const saldo = aFindNum(q, /(?:saldo|modal|balance|dana|uangku|punya)\D{0,12}?(\d[\d.,]*)/);
      const risikoPct = aFindNum(q, /(?:risiko|resiko|risk)\D{0,8}?(\d[\d.,]*)\s*(?:%|persen)/) ??
        aFindNum(q, /(\d[\d.,]*)\s*(?:%|persen)/);
      blocks.push(aBlock('Ukuran posisi dari volatilitas nyata — ATR14 ' + a.tf + ' sekarang ' + aNum(atr) + ' dolar. Ini contoh hitungan jarak, bukan perintah memakai yang mana:'));
      const rows = [1, 1.5, 2].map((k) => {
        const jarak = atr * k;
        const lot = saldo && risikoPct ? (saldo * risikoPct / 100) / (jarak * 100) : null;
        return [String(k).replace('.', ',') + '× ATR', aNum(jarak) + ' dolar', '±' + aNum(jarak * 1) + ' USD',
          lot != null ? aNum(lot, 3) + ' lot' + (lot < 0.01 ? ' ⚠ di bawah 0,01' : '') : 'sebut saldo + risiko %'];
      });
      blocks.push({ type: 'table', head: ['Jarak SL contoh', 'Dolar gerak', 'Rugi per 0,01 lot', saldo && risikoPct ? 'Lot untuk risiko ' + aNum(risikoPct, risikoPct % 1 ? 2 : 0) + '% dari ' + aNum(saldo, 0) : 'Lot'], rows });
      blocks.push(aNote('SL di bawah 1× ATR timeframe yang kau pakai berarti stop berada di dalam napas biasa candle — sering tersentuh bukan karena rencanamu salah, tapi karena jaraknya lebih kecil dari gerak normal. Belum spread dan komisi; cek spesifikasi broker.'));
    }
  }
  return { id: 'risiko', blocks, sources, dataUsed, facts };
}

/* ---------- AGEN PENJAGA DATA ---------- */
function aGuardianVerdict(sources) {
  const now = Date.now();
  const seen = new Map();
  for (const s of sources) if (!seen.has(s.label)) seen.set(s.label, s);
  const daftar = [...seen.values()];
  let segar = 0, basi = 0, gagal = 0;
  const rows = daftar.map((s) => {
    if (s.error && !s.at) { gagal++; return [s.label, 'GAGAL · ' + s.error, 'neg']; }
    const age = s.at ? now - s.at : null;
    const isBasi = s.staleFlag || (age != null && s.freshMs && age > s.freshMs);
    if (isBasi) basi++; else segar++;
    return [s.label, (isBasi ? 'BASI' : 'segar') + ' · ' + aAge(age) + (s.staleFlag ? ' · cache terakhir, sumber sedang gagal' : ''), isBasi ? 'neg' : 'pos'];
  });
  return { rows, segar, basi, gagal, total: daftar.length };
}
async function agentPenjaga(sources, mandiri) {
  const dataUsed = [];
  let daftar = sources.slice();
  if (mandiri) {
    dataUsed.push('pemeriksaan semua sumber terminal');
    const tick = snapshot();
    daftar.push(aSource('Tick XAU ' + (tick.source || 'server'), tick.receivedAt, 5000, tick.stale, tick.mid == null ? 'tick belum masuk' : null));
    const uji = [
      ['Candle XAU M15', askXauCandles('M15'), 3 * 60000],
      ['Data luar (DXY dll)', askOutsideMarkets(), 5 * 60000],
      ['Yield U.S. Treasury resmi', askTreasuryYield(), 4 * 86400000],
      ['Kalender ekonomi', economicCalendar(), 15 * 60000],
      ['Berita pasar dunia', marketNews(), 20 * 60000],
      ['Ticker OKX Perp', futTickers(), 60000],
      ['Mark EVAA Gate', evaaTicker(), 60000],
      ['Fear & Greed', askFearGreed(), 2 * 86400000],
    ];
    const hasil = await Promise.all(uji.map((u) => aSafe(u[1])));
    uji.forEach((u, i) => {
      const r = hasil[i];
      daftar.push(r.ok ? aSource(u[0], r.data.fetchedAt, u[2], r.data.stale) : aSource(u[0], null, 0, false, r.error));
    });
  }
  const v = aGuardianVerdict(daftar);
  const blocks = [];
  blocks.push(aBlock(v.gagal || v.basi
    ? 'Aku periksa ' + v.total + ' sumber: ' + v.segar + ' segar' + (v.basi ? ', ' + v.basi + ' BASI' : '') + (v.gagal ? ', ' + v.gagal + ' gagal' : '') + '. Yang basi/gagal tidak boleh dibaca sebagai harga sekarang.'
    : 'Semua ' + v.total + ' sumber yang dipakai jawaban ini segar dan jelas asalnya.'));
  blocks.push(aRows(v.rows));
  if (mandiri) blocks.push(aNote('Batas segar tiap sumber beda dengan sengaja: tick emas 5 detik, ticker kripto semenit, kalender/berita belasan menit, yield dan sentimen memang data harian resmi.'));
  return { id: 'penjaga', blocks, sources: [], dataUsed, facts: { verdict: v } };
}

/* ---------- KOORDINATOR: baca maksud, tugaskan agen, gabungkan ---------- */
function askAnalyze(raw, ctx, pos) {
  const q = ' ' + String(raw).toLowerCase().replace(/\s+/g, ' ').trim() + ' ';
  const has = (re) => re.test(q);
  const aliases = { BTC: /\b(btc|bitcoin)\b/, ETH: /\b(eth|ethereum|ether)\b/, SOL: /\b(sol|solana)\b/, DOGE: /\b(doge|dogecoin)\b/, HYPE: /\b(hype|hyperliquid)\b/ };
  const symbols = ASK_COINS.filter((s) => aliases[s].test(q));
  let tf = null;
  const tfMatch = q.match(/\b(m1|m5|m15|m30|h1|d1)\b/);
  if (tfMatch) tf = tfMatch[1].toUpperCase();
  else if (/\b(15|lima ?belas) ?menit/.test(q)) tf = 'M15';
  else if (/\b(30|tiga ?puluh) ?menit|setengah jam/.test(q)) tf = 'M30';
  else if (/\b(5|lima) ?menit/.test(q)) tf = 'M5';
  else if (/\b(1|satu) ?menit/.test(q)) tf = 'M1';
  else if (/\b(1|satu) ?jam|sejam|hourly/.test(q)) tf = 'H1';
  else if (/\b(harian|daily|sehari)\b/.test(q)) tf = 'D1';
  const a = {
    q: q.trim(), symbols, tfEksplisit: !!tf, tf: tf || (ctx && ctx.tf) || 'M15', pos,
    help: has(/\b(bisa apa|bantuan|contoh pertanyaan|fitur|menu|tanya apa|kemampuan)\b/),
    ringkasan: has(/(ringkas|lengkap|semua data|pasar sekarang|gimana pasar|bagaimana pasar|kondisi pasar|kabar pasar|update pasar|analisis lengkap|wawasan)/),
    berubah: has(/(berubah|perubahan|sejak tadi|apa yang beda|gerak terakhir)/),
    kenapa: has(/\b(kenapa|mengapa|penyebab|gara ?gara)\b/),
    luar: has(/(dolar|dxy|yield|imbal|obligasi|perak|silver|xag|minyak|oil|usoil|bursa|saham|us500|s&p|sp500|nasdaq|ustec|eurusd|euro|yen|usdjpy|data luar|konteks|pasar dunia|luar negeri)/),
    sentimen: has(/(sentimen|fear|greed|ketakutan|keserakahan|takut|serakah)/),
    lot: has(/(lot|ukuran posisi|hitung risiko|saldo|modal|berapa risiko|rugi berapa|money management)/),
    posisi: has(/(evaa|posisi ?ku|posisiku|pnl|profit ?ku|likuidasi|margin ?ku|tp ?ku|futures ?ku)/),
    kalender: has(/(kalender|jadwal|berita besar|berita penting|\bcpi\b|\bfomc\b|\bnfp\b|payroll|rilis|berita berikutnya|berita selanjutnya|kapan berita|data ekonomi berikutnya)/),
    dunia: has(/(berita|judul|headline|kabar|fed|powell|investing|fxstreet)/),
    matriks: has(/(matriks|semua timeframe|multi ?timeframe|semua tf|antar timeframe)/),
    sr: has(/(support|resisten|resistance|swing|lantai|atap|level penting|level harga|zona)/),
    indikator: has(/\b(rsi|ema|atr|volatilitas|indikator)\b/),
    tren: has(/(tren|trend|candle|timeframe|analisis emas|teknikal)/),
    hari: has(/(hari ini|rentang hari|tertinggi hari|terendah hari|gerak hari|sudah gerak|naik berapa hari|turun berapa hari)/),
    sesi: has(/(sesi|london|new york|tokyo|jam berapa|pasar buka|pasar tutup|yang hidup)/),
    kripto: has(/(kripto|crypto|koin|altcoin|perpetual)/) || symbols.length > 0,
    banding: has(/(banding|\bvs\b|terkuat|terlemah|paling kuat|paling lemah|mana yang|urutkan)/) || symbols.length >= 2,
    emas: has(/(emas|xau|gold)/),
    cekData: has(/(basi|segar|sumber data|cek data|kesehatan data|data.*hidup|penjaga|data.*benar|bisa dipercaya)/),
    harga: has(/(harga|berapa|sekarang|saat ini|kini)/),
    /* Maksud mendalam (11 Des 2026): data besar, bukan itu-itu saja. */
    mendalam: has(/(mendalam|analisis dalam|bedah|keselarasan|selaras|confluence|detail lengkap|lengkap.*(emas|kripto|btc)|(emas|kripto).*detail)/),
    struktur: has(/(struktur|puncak.*lembah|lembah.*puncak|higher high|lower low|\bhh\b|\bhl\b|\blh\b|\bll\b|pivot|tangga harga)/),
    skenario: has(/(skenario|peta level|bila harga|jika harga|kalau tembus|kalau jebol|tembus|jebol|breakout|breakdown|di atas level|di bawah level|level berikutnya|rencana level)/),
    volatilitas: has(/(volatilitas|seberapa liar|\bliar\b|rentang normal|gerak normal|melebar|menyempit|dibanding normal|napas (emas|harga)|atr.*(normal|banding|biasa))/),
    sesiBanding: has(/(bandingkan sesi|perbandingan sesi|sesi.*(paling|mana|terliar|terbesar|terbaik)|rentang sesi|asia.*london.*new york)/),
    korelasi: has(/(korelasi|hubungan emas|bergerak bersama|seberapa berlawanan|emas.*dolar.*(berapa|hubungan|selalu)|dolar.*emas.*(berapa|hubungan))/),
    waspada: has(/(waspada|hati ?hati|\bbahaya\b|risiko hari ini|harus diperhatikan|perlu diperhatikan|jebakan|\bawas\b|tanda bahaya|yang berbahaya)/),
    briefingLondon: has(/(sebelum|jelang|persiapan|briefing|menyambut|menghadapi)[^?]{0,24}london|london[^?]{0,16}(briefing|persiapan)/),
    briefingNy: has(/(sebelum|jelang|persiapan|briefing|menyambut|menghadapi)[^?]{0,24}(new york|amerika|wall street)|(new york)[^?]{0,16}(briefing|persiapan)/),
    briefing: has(/\b(briefing|persiapan sesi|sebelum sesi|bekal sesi)\b/),
    jadwalBesar: has(/(minggu ini|seminggu|7 hari|tujuh hari|10 hari|sepuluh hari|jadwal besar|acara besar|berita.*(minggu|hari ke depan)|kalender.*minggu)/),
    derivatif: has(/(funding|open interest|\boi\b|keramaian (perpetual|futures|kripto)|posisi keramaian)/),
    stres: has(/(uji stres|stress|skenario.*(evaa|posisi|naik turun)|(evaa|posisi).*(skenario|naik turun|kalau naik|kalau turun|turun \d|naik \d))/),
    risikoAtr: has(/(risiko.*atr|atr.*(lot|sl|risiko|stop)|sl.*atr|stop.*atr|ukuran.*volatilitas|lot.*volatilitas)/),
  };
  if (a.derivatif) a.kripto = true;
  a.newsTopic = /\b(fed|fomc|powell|suku bunga)\b/.test(q) ? 'Fed & Suku Bunga'
    : a.kripto && a.dunia ? 'Kripto' : a.emas && a.dunia ? 'Emas' : null;
  /* Ingatan konteks sederhana: "kalau ETH?" sesudah BTC, "kalau M5?"
     sesudah analisis emas. Konteks hanya enum yang sudah disaring. */
  a.pendek = a.q.length <= 40;
  if (a.pendek && ctx) {
    if (symbols.length && !a.posisi && !a.dunia) a.kripto = true;
    if (a.tfEksplisit && ctx.topic === 'emas' && !symbols.length) { a.emas = true; a.tren = true; }
    if (/^(kalau|terus|lalu|dan|gimana|bagaimana|sekarang)\b/.test(a.q) && !symbols.length && !a.tfEksplisit
      && !a.emas && !a.kripto && !a.dunia && !a.posisi && !a.luar) {
      if (ctx.topic === 'koin' && ctx.symbol) { a.symbols = [ctx.symbol]; a.kripto = true; }
      else if (ctx.topic === 'emas') { a.emas = true; a.tren = true; }
      else if (ctx.topic === 'posisi') a.posisi = true;
      else if (ctx.topic === 'berita') a.dunia = true;
    }
  }
  return a;
}

function askPlan(a, pilihan) {
  if (pilihan === 'penjaga') return { tasks: [], mandiriPenjaga: true, topic: 'data' };
  if (pilihan === 'emas') {
    const modes = ['now'];
    if (a.waspada) modes.push('waspada');
    if (a.mendalam || a.briefing || a.briefingLondon || a.briefingNy) modes.push('mendalam');
    if (a.struktur) modes.push('struktur');
    if (a.skenario || a.briefing || a.briefingLondon || a.briefingNy) modes.push('skenario');
    if (a.volatilitas) modes.push('volatilitas');
    if (a.sesiBanding) modes.push('sesi-banding');
    if (a.korelasi) modes.push('korelasi');
    if (a.matriks && !a.mendalam) modes.push('matriks');
    if ((a.tren || a.indikator || a.tfEksplisit) && !modes.some((m) => ['mendalam','struktur','skenario','waspada'].includes(m))) modes.push('tf');
    if (a.sr && !modes.includes('skenario')) modes.push('sr');
    if (a.sesi || a.briefing || a.briefingLondon || a.briefingNy) modes.push('sesi');
    modes.push(a.luar || a.kenapa || a.korelasi ? 'luar' : 'luar-ringkas');
    return { tasks: [['emas', modes]], topic: 'emas' };
  }
  if (pilihan === 'berita') return { tasks: [['berita', a.jadwalBesar ? ['kalender', 'jadwal-besar'] : a.kalender && !a.dunia ? ['kalender'] : ['kalender', 'dunia']]], topic: 'berita' };
  if (pilihan === 'kripto') return { tasks: [['kripto', (a.symbols.length === 1 && !a.banding ? ['koin'] : a.banding ? ['banding'] : ['semua', 'sentimen']).concat(a.mendalam || a.derivatif ? ['mendalam'] : [])]], topic: a.symbols.length === 1 ? 'koin' : 'kripto' };
  if (pilihan === 'risiko') return { tasks: [['risiko', a.risikoAtr ? ['risiko-atr'] : (a.lot && !a.posisi ? ['lot'] : a.lot ? ['posisi', 'lot'] : ['posisi']).concat(a.stres ? ['stres'] : [])]], topic: 'posisi' };

  if (a.help) return { tasks: [], help: true, topic: 'bantuan' };
  if (a.cekData && !a.emas && !a.kripto && !a.posisi) return { tasks: [], mandiriPenjaga: true, topic: 'data' };

  /* Pertanyaan mendalam didahulukan dari ringkasan umum agar "analisis
     mendalam lengkap" benar dibedah, bukan diringkas itu-itu saja. */
  if (a.risikoAtr) return { tasks: [['risiko', ['risiko-atr']]], topic: 'posisi' };
  if (a.waspada) {
    return { tasks: [
      ['emas', ['now', 'waspada', 'luar-ringkas']],
      ['berita', ['kalender', 'jadwal-besar']],
      ['risiko', ['posisi', 'stres']],
    ], topic: 'ringkasan', waspada: true };
  }
  if (a.briefingLondon || a.briefingNy || a.briefing) {
    return { tasks: [
      ['emas', ['now', 'mendalam-ringkas', 'skenario', 'sesi', 'luar-ringkas']],
      ['berita', ['kalender']],
    ], topic: 'emas', briefing: a.briefingLondon ? 'London' : a.briefingNy ? 'New York' : 'sesi berikutnya' };
  }
  if (a.korelasi) return { tasks: [['emas', ['now', 'korelasi', 'luar']]], topic: 'emas' };
  if (a.sesiBanding) return { tasks: [['emas', ['now', 'sesi-banding', 'sesi']]], topic: 'emas' };
  if ((a.mendalam || a.derivatif) && (a.kripto || a.derivatif) && !a.emas) {
    return { tasks: [['kripto', (a.symbols.length === 1 && !a.banding ? ['koin'] : ['semua', 'sentimen']).concat(['mendalam'])]], topic: a.symbols.length === 1 ? 'koin' : 'kripto' };
  }
  if (a.mendalam) {
    return { tasks: [
      ['emas', ['now', 'mendalam', 'struktur', 'skenario', 'volatilitas', 'luar']],
      ['berita', ['kalender']],
    ], topic: 'emas', mendalam: true };
  }
  if (a.struktur || a.skenario || a.volatilitas) {
    if (a.stres && a.posisi) return { tasks: [['risiko', ['posisi', 'stres']]], topic: 'posisi' };
    const modes = ['now'];
    if (a.struktur) modes.push('struktur');
    if (a.skenario) modes.push('skenario');
    if (a.volatilitas) modes.push('volatilitas');
    modes.push('luar-ringkas');
    return { tasks: [['emas', modes]], topic: 'emas' };
  }
  if (a.jadwalBesar) return { tasks: [['berita', ['kalender', 'jadwal-besar', 'dunia']]], topic: 'berita' };
  if (a.stres && (a.posisi || !a.emas)) return { tasks: [['risiko', ['posisi', 'stres']]], topic: 'posisi' };
  if (a.ringkasan || a.berubah) {
    return { tasks: [
      ['emas', ['now', 'mendalam-ringkas', 'luar-ringkas', 'sesi']],
      ['berita', ['kalender']],
      ['kripto', ['semua', 'sentimen']],
      ['risiko', ['posisi']],
    ], topic: 'ringkasan', berubah: a.berubah };
  }
  if (a.kenapa && (a.emas || a.harga || !a.kripto)) {
    return { tasks: [['emas', ['now', 'tf', 'luar']], ['berita', ['kalender', 'dunia']]], topic: 'emas', kenapa: true };
  }
  const tasks = [];
  let topic = null;
  if (a.posisi || a.lot) { tasks.push(['risiko', [a.posisi ? 'posisi' : null, a.lot ? 'lot' : null].filter(Boolean)]); topic = 'posisi'; }
  if (a.matriks) { tasks.push(['emas', ['now', 'matriks']]); topic = topic || 'emas'; }
  else if (a.emas || a.sr || a.indikator || a.tren || a.hari || a.sesi || (a.luar && !a.lot) || a.tfEksplisit) { /* "SL 8 dolar" adalah satuan, bukan minta indeks dolar */
    const modes = ['now'];
    if (a.tren || a.indikator || a.tfEksplisit) modes.push('tf');
    if (a.sr) modes.push('sr');
    if (a.sesi) modes.push('sesi');
    if (a.luar) modes.push('luar');
    else if (a.emas && !a.sesi) modes.push('luar-ringkas');
    tasks.push(['emas', modes]); topic = topic || 'emas';
  }
  if (a.kalender || a.dunia) {
    tasks.push(['berita', [a.kalender ? 'kalender' : null, a.dunia ? 'dunia' : null].filter(Boolean)]);
    topic = topic || 'berita';
  }
  if (a.kripto || a.sentimen) {
    tasks.push(['kripto', a.symbols.length === 1 && !a.banding ? ['koin'] : a.banding ? ['banding'] : ['semua', 'sentimen']]);
    topic = topic || (a.symbols.length === 1 ? 'koin' : 'kripto');
  }
  if (!tasks.length && a.harga) { tasks.push(['emas', ['now', 'luar-ringkas']]); topic = 'emas'; }
  return { tasks, topic };
}

const ASK_HELP = [
  'Kami tim agen analisis terminal ini, bukan AI luar. Tanya dengan bahasamu sendiri, contoh:',
  '• "Emas sekarang bagaimana?" · "Tren M15?" · "RSI dan ATR H1?" · "Support resisten M30?"',
  '• "Matriks semua timeframe" · "Emas sudah gerak berapa hari ini?" · "Sesi apa yang hidup?"',
  '• "Dolar dan yield bagaimana?" · "Perak, minyak, bursa?" · "Kenapa emas bergerak begini?"',
  '• "Berita besar berikutnya?" · "Berita Fed terbaru" · "Jadwal ekonomi"',
  '• "BTC bagaimana?" lalu "kalau ETH?" · "Bandingkan BTC SOL HYPE" · "Sentimen kripto?"',
  '• "Posisi EVAA ku?" · "Saldo 1000 risiko 1% SL 8, lot berapa?"',
  '• Mendalam: "Analisis mendalam emas" · "Struktur swing H1" · "Skenario level M15" · "Volatilitas dibanding normal?"',
  '• "Korelasi emas dengan dolar?" · "Bandingkan sesi" · "Briefing sebelum London/New York" · "Apa yang diwaspadai hari ini?"',
  '• "Berita besar minggu ini" · "Analisis mendalam kripto" · "Funding dan open interest?" · "Risiko berdasarkan ATR, saldo 1000 risiko 1%"',
  '• "Ringkas pasar lengkap" · "Apa yang berubah?" · "Cek data, ada yang basi?"',
  'Yang tidak kami lakukan: meramal arah, memberi perintah buy/sell, atau mengambil alamat bebas dari internet. Sumber kami tetap dan disebut di tiap jawaban.',
];

async function askCoordinator(raw, pilihan, ctx, pos, peran) {
  const a = askAnalyze(raw, ctx, pos);
  a.peran = peran === 'tamu' ? 'tamu' : 'pemilik';
  const plan = askPlan(a, pilihan);
  const runners = { emas: agentEmas, berita: agentBerita, kripto: agentKripto, risiko: agentRisiko };
  const prevState = askLastState;
  let hasil = await Promise.all(plan.tasks.map(([id, modes]) => runners[id](a, modes)
    .catch((err) => ({ id, blocks: [aBlock('Agen ini tersendat: ' + String(err && err.message || err).slice(0, 140) + '. Agen lain tetap bekerja.')], sources: [], dataUsed: [], facts: {} }))));

  /* Penjaga Data selalu ikut memeriksa sumber yang benar-benar dipakai. */
  const semuaSumber = hasil.flatMap((h) => h.sources || []);
  if (plan.mandiriPenjaga) hasil = [await agentPenjaga([], true)];
  else if (semuaSumber.length) hasil.push(await agentPenjaga(semuaSumber, false));

  const facts = {};
  hasil.forEach((h) => Object.assign(facts, h.facts || {}));
  let ringkas = null;
  if (plan.help || !plan.tasks.length && !plan.mandiriPenjaga) {
    ringkas = plan.help ? 'Ini yang bisa kami kerjakan untukmu.' : 'Maksud pertanyaan itu belum kupahami, jadi tidak kujawab dengan tebakan. Ini yang bisa ditanyakan:';
    hasil = [{ id: 'koordinator', blocks: ASK_HELP.map((t) => aBlock(t)), sources: [], dataUsed: [], facts: {} }];
  } else if (plan.berubah) {
    if (prevState && facts.mid != null && prevState.mid != null) {
      ringkas = 'Sejak terakhir kau tanya (' + aWib(prevState.at) + '): emas ' + aSigned(facts.mid - prevState.mid) +
        (facts.dxy != null && prevState.dxy != null ? ' · dolar ' + aSigned(facts.dxy - prevState.dxy, 3) : '') +
        (facts.avg != null && prevState.avg != null ? ' · rata-rata kripto ' + aSigned(facts.avg - prevState.avg) + ' poin persen' : '') +
        (facts.evaaMark != null && prevState.evaaMark != null ? ' · EVAA ' + aSigned(facts.evaaMark - prevState.evaaMark, 4) : '') + '.';
    } else {
      ringkas = 'Ini pertanyaan pertamaku catat di sesi server ini, jadi pembandingnya buka hari ini — bukan "sejak tadi" yang dikarang. Tanya lagi nanti, selisihnya kuhitung sungguhan.';
    }
  } else if (plan.kenapa) {
    ringkas = 'Sebab pasti gerak harga tidak bisa dibuktikan dari data ini, jadi tidak kukarang. Di bawah: gerak emasnya, dolar dan yield sebagai konteks, lalu berita yang sedang berjalan — baca ketiganya bersama.';
  } else if (plan.waspada) {
    ringkas = 'Pemeriksaan kewaspadaan selesai: ' + (facts.jumlahAwas != null ? facts.jumlahAwas + ' tanda dari data emas' : 'data emas diperiksa') +
      (facts.nextHigh ? ' · berita besar berikutnya ' + facts.nextHigh.currency + ' ' + facts.nextHigh.name + ' ' + aCountdown(Date.parse(facts.nextHigh.time)) : '') +
      (facts.evaaPnl != null ? ' · EVAA ' + aSigned(facts.evaaPnl, 4) + ' USDT' : '') + '. Ini daftar pagar, bukan perintah masuk atau keluar.';
  } else if (plan.briefing) {
    ringkas = 'Briefing ' + plan.briefing + ': ' + (facts.mid != null ? 'emas ' + aNum(facts.mid) + (facts.dayMove != null ? ' (' + aSigned(facts.dayMove) + ' hari ini)' : '') : 'harga diperiksa di bawah') +
      (facts.selarasE21 ? ' · harga di atas EMA21 di ' + facts.selarasE21 + ' timeframe' : '') +
      (facts.petaBawah != null && facts.petaAtas != null ? ' · pagar terdekat ' + aNum(facts.petaBawah) + ' — ' + aNum(facts.petaAtas) : '') +
      (facts.nextHigh ? ' · berita besar ' + aCountdown(Date.parse(facts.nextHigh.time)) : '') + '. Bekal data, bukan ramalan sesi.';
  } else if (plan.mendalam) {
    ringkas = 'Bedah mendalam selesai' + (facts.mid != null ? ': emas ' + aNum(facts.mid) : '') +
      (facts.selarasE21 ? ' · di atas EMA21 di ' + facts.selarasE21 + ' timeframe' : '') +
      (facts.petaBawah != null && facts.petaAtas != null ? ' · peta terdekat ' + aNum(facts.petaBawah) + ' — ' + aNum(facts.petaAtas) : '') +
      (facts.dxyChg != null ? ' · dolar ' + aPct(facts.dxyChg) : '') + '. Semua angka dan sumbernya di bawah; vonis tetap milikmu.';
  } else if (hasil.length > 2) {
    const potong = [];
    if (facts.mid != null) potong.push('emas ' + aNum(facts.mid) + (facts.dayMove != null ? ' (' + aSigned(facts.dayMove) + ' hari ini)' : ''));
    if (facts.dxyChg != null) potong.push('dolar ' + aPct(facts.dxyChg));
    if (facts.avg != null) potong.push('kripto rata-rata ' + aPct(facts.avg));
    if (facts.fng != null) potong.push('sentimen ' + facts.fng + '/100');
    if (facts.nextHigh) potong.push('berita besar berikutnya ' + facts.nextHigh.currency + ' ' + facts.nextHigh.name + ' ' + aCountdown(Date.parse(facts.nextHigh.time)));
    if (facts.evaaPnl != null) potong.push('EVAA ' + aSigned(facts.evaaPnl, 4) + ' USDT');
    if (potong.length) ringkas = 'Gabungan tim: ' + potong.join(' · ') + '.';
  }
  if (facts.mid != null || facts.avg != null || facts.evaaMark != null) {
    askLastState = { at: Date.now(), mid: facts.mid ?? (prevState && prevState.mid), dxy: facts.dxy ?? (prevState && prevState.dxy),
      avg: facts.avg ?? (prevState && prevState.avg), evaaMark: facts.evaaMark ?? (prevState && prevState.evaaMark) };
  }
  const followups = {
    emas: ['Skenario level ' + a.tf + '?', 'Analisis mendalam emas', 'Korelasi emas dengan dolar?', 'Apa yang harus diwaspadai hari ini?'],
    koin: ['Kalau ' + (a.symbols[0] === 'BTC' ? 'ETH' : 'BTC') + '?', 'Bandingkan 5 koin', 'Sentimen kripto?', 'Ringkas pasar lengkap'],
    kripto: ['Analisis mendalam kripto 5 koin', 'Funding dan open interest kripto?', a.peran === 'tamu' ? 'Posisiku bagaimana?' : 'Posisi EVAA ku dan skenario naik turunnya?'],
    berita: ['Berita besar minggu ini apa saja?', 'Briefing sebelum London', 'Apa yang harus diwaspadai hari ini?'],
    posisi: ['Saldo 1000 risiko 1% SL 8, lot berapa?', 'Sentimen kripto?', 'Apa yang berubah?'],
    ringkasan: ['Analisis mendalam emas', 'Apa yang berubah?', 'Berita besar minggu ini apa saja?'],
    data: ['Ringkas pasar lengkap', 'Emas sekarang bagaimana?'],
  }[plan.topic] || ['Ringkas pasar lengkap', 'Emas sekarang bagaimana?', 'Bisa apa saja?'];
  return {
    ok: true,
    engine: 'Tim agen analisis terminal RGJPROJECT (lokal, tanpa AI luar' + (ASK_EXTERNAL_PROVIDER ? '; colokan luar terdaftar tapi sengaja tidak disambung' : '') + ')',
    at: new Date().toISOString(),
    coordinator: ringkas,
    agents: hasil.map((h) => h.id === 'koordinator'
      ? { id: 'koordinator', name: 'Koordinator', icon: 'RG', role: 'membaca maksud dan menugaskan agen', dataUsed: [], blocks: h.blocks }
      : { id: h.id, ...ASK_AGENTS[h.id], dataUsed: h.dataUsed || [], blocks: h.blocks }),
    followups,
    context: { symbol: a.symbols[0] || (ctx && ctx.symbol) || null, tf: a.tf, topic: plan.topic || (ctx && ctx.topic) || null },
    disclaimer: 'Data dan hitungan saja, bukan ramalan, bukan perintah entry, bukan saran investasi. Harap lakukan riset sendiri.',
  };
}

/* Pintu /api/ask: POST same-origin di belakang login, badan kecil,
   pertanyaan maks 300 aksara, 20 pertanyaan per menit per IP, alamat
   bebas dan tag ditolak sebelum agen mana pun bangun. */
const askHits = new Map();
let askBerjalan = 0; // maks 4 analisis berat serentak
function askRateLimited(ip, now) {
  const times = (askHits.get(ip) || []).filter((t) => now - t < 60000);
  if (times.length >= 20) { askHits.set(ip, times); return true; }
  times.push(now); askHits.set(ip, times);
  if (askHits.size > 1000) for (const [k, v] of askHits) if (!v.some((t) => now - t < 60000)) askHits.delete(k);
  return false;
}
function askCleanContext(c) {
  if (!c || typeof c !== 'object') return null;
  return {
    symbol: ASK_COINS.includes(c.symbol) ? c.symbol : null,
    tf: ASK_TFS[c.tf] ? c.tf : null,
    topic: ['emas', 'koin', 'kripto', 'berita', 'posisi', 'ringkasan', 'data'].includes(c.topic) ? c.topic : null,
  };
}
function askCleanPosition(p) {
  if (!p || typeof p !== 'object') return null;
  const num = (v, min, max) => { const n = Number(v); return Number.isFinite(n) && n >= min && n <= max ? n : null; };
  const entry = num(p.entry, 0.0000001, 1e7), size = num(p.size, 0.0000001, 1e7), lev = num(p.lev, 1, 250) /* RAK 25e: mentok halaman Posisi */;
  if (!entry || !size || !lev) return null;
  return {
    /* RAK 25: posisi manual (tamu/pemula) membawa koinnya sendiri;
       posisi pemilik lama tanpa sym tetap EVAA Gate seperti semula. */
    sym: ['XAU', 'BTC', 'ETH', 'SOL', 'DOGE', 'HYPE', 'EVAA'].includes(p.sym) ? p.sym : 'EVAA',
    manual: p.manual === true,
    side: p.side === 'short' ? 'short' : 'long',
    mode: p.mode === 'Isolated' ? 'Isolated' : 'Cross',
    lev, size, entry,
    margin: num(p.margin, 0, 1e9) || 0,
    liq: num(p.liq, 0.0000001, 1e7), tp: num(p.tp, 0.0000001, 1e7), sl: num(p.sl, 0.0000001, 1e7),
  };
}
/* RAK 25 — Jelaskan halaman ini: bahasa awam, satu halaman satu cerita. */
const JELAS_HALAMAN = {
  beranda: ['Beranda · Grafik', 'Ini ruang utama. Angka besar di atas adalah harga emas sekarang: Bid harga kalau kau menjual, Ask harga kalau kau membeli, selisihnya namanya spread. Kalau ada tulisan BASI, harganya berhenti bergerak — jangan ambil keputusan dari harga basi.', 'Kotak besar di tengah adalah grafik candle: tiap batang satu potong waktu, hijau berarti harga naik di potong itu, merah turun. Tombol M1 sampai D1 mengganti lamanya satu batang. Tombol di pojok grafik mengganti emas jadi koin lain.', 'Yang aman dicoba pemula: ganti-ganti timeframe, cubit grafik untuk zoom, ketuk Analisis AI untuk melihat zona harga penting. Tidak ada tombol di sini yang membuka posisi sungguhan.'],
  futures: ['Futures', 'Daftar harga koin kontrak (BTC, ETH, SOL, DOGE, HYPE dari OKX, EVAA dari Gate) yang bergerak langsung. Persen hijau/merah adalah perubahan 24 jam terakhir. Ketuk satu koin untuk grafiknya.', 'Panel Posisi Saya tempatmu mencatat posisi yang sudah kau punya di bursa, supaya untung-ruginya terhitung dari harga nyata di sini. Isiannya manual dan hanya tinggal di HP ini — terminal ini tidak tersambung ke akun bursamu dan tidak bisa bertransaksi.', 'Hati-hati: futures berleverage bisa menghabiskan modal jauh lebih cepat daripada membeli koin biasa. Halaman ini hanya pemeriksa harga.'],
  analisis: ['Analisis', 'Ringkasan keadaan pasar dari data terminal sendiri: wawasan pasar, tabel semua timeframe emas, dan tim agen AI.', 'Di tabel matriks, RSI di atas 70 berarti harga sudah naik banyak dalam waktu singkat, di bawah 30 sudah turun banyak — itu keterangan keadaan, bukan perintah membeli atau menjual.', 'Pemula cukup membaca wawasannya dan bertanya ke tim agen dengan bahasa sendiri.'],
  berita: ['Feed Berita Hidup', 'Berita dan jadwal ekonomi yang diurutkan dengan skor dampak 0 sampai 100 buatan terminal ini — dasar skornya tertulis di tiap baris, bukan skor resmi.', 'Geser slider kepentingan ke kanan kalau hanya mau yang besar-besar. Berita suku bunga dan inflasi Amerika biasanya yang paling mengguncang emas.', 'Skor tinggi bukan berarti harga pasti naik atau turun; artinya hari itu harga bisa bergerak liar.'],
  kalender: ['Kalender Ekonomi', 'Jadwal pengumuman ekonomi dunia dalam jam WIB. Yang berdampak tinggi ditandai, dan banner WASPADA muncul menjelang pengumuman besar.', 'Buat pemula, gunanya sederhana: tahu kapan pasar akan liar, supaya tidak kaget dan tidak membuka posisi persis sebelum pengumuman besar.'],
  rilis: ['Rilis Live', 'Angka pengumuman begitu terbit: aktual (hasil sungguhan) dibanding perkiraan pasar dan angka sebelumnya.', 'Yang menggerakkan harga biasanya selisih aktual dari perkiraan, bukan angkanya sendiri. Kalau aktualnya belum diisi sumber, halaman ini mengaku apa adanya.'],
  likuidasi: ['Likuidasi Kripto', 'Peta orang yang posisinya ditutup paksa oleh bursa karena modalnya habis. Kotak besar berarti uang yang hangus besar; merah posisi long yang kena, hijau posisi short yang kena.', 'Datanya dikumpulkan server kita sendiri dari siaran publik bursa sejak server menyala, jadi ini cakupan pengumpul kita, bukan total seluruh pasar.', 'Pelajaran buat pemula: angka raksasa di sini adalah alasan leverage besar itu berbahaya.'],
  tekanan: ['Tekanan Pasar', 'Halaman ini menunjukkan pasar kripto sedang sesak di sebelah mana, dari data publik bursa yang nyata: funding (biaya berkala — siapa membayar siapa, long atau short), open interest (total posisi yang masih terbuka dan naik-turunnya), perbandingan akun long dan short, dan tembok order besar yang sedang mengantre.', 'Cara membacanya pelan-pelan: kalau kerumunan sangat sesak long, penurunan harga bisa memicu likuidasi berantai — itu bahan bakar bila harga turun, bukan ramalan bahwa harga akan turun. Batang pedagang besar sengaja terpisah dari kerumunan, karena dua kelompok itu sering berlawanan dan justru bedanya yang menarik.', 'Tembok order adalah potret antrean saat ini: order bisa ditarik atau hanya pameran, jadi jangan memperlakukannya sebagai lantai atau atap yang pasti. Angka utamanya dari satu bursa acuan, lalu ada perbandingan antar-bursa (OKX, Bitget, Hyperliquid, Deribit, plus Binance dan Bybit — dua bursa terbesar itu menolak jalur langsung server kita, jadi angkanya dibaca lewat sumber cadangan dan kartunya berlabel via sumber cadangan: open interest-nya ikut jumlah, funding-nya tampil per kartu saja karena jam bayarnya tidak diterbitkan, dan tembok ordernya memang tidak ada dari sana) dengan gabungan yang cakupannya selalu tertulis — bursa yang menolak, berjeda, atau tangan kedua ditandai apa adanya, bukan ditambal nol. Tetap bukan seluruh pasar dunia, dan tidak ada label beli atau jual di sini — keputusan tetap di tanganmu.'],
  halving: ['Halving Bitcoin', 'Hitung mundur peristiwa empat tahunan Bitcoin: imbalan penambang dipotong separuh. Bloknya nyata dari jaringan, tanggalnya perkiraan dari laju blok.', 'Halving bukan jaminan harga naik — ini pelacak jadwal, bukan ramalan.'],
  utang: ['Utang AS', 'Total utang pemerintah Amerika dari catatan resmi Treasury. Angka berjalan adalah perkiraan berlabel: catatan resmi terakhir ditambah laju rata-ratanya.', 'Buat trader emas ini konteks jangka panjang soal dolar, bukan pemicu keputusan harian.'],
  jurnal: ['Jurnal & Zona', 'Buku catatanmu sendiri di HP ini: rencana, hasil menang/kalah, dan zona harga yang kau tandai.', 'Kebiasaan yang menyelamatkan pemula: tulis rencananya sebelum masuk, lalu catat hasilnya jujur — termasuk yang kalah. Isinya tidak pernah dikirim ke server.'],
  posisi: ['Posisi · Simulasi Futures', 'Di sini kau berlatih futures dengan harga nyata tetapi uang mainan. Pilih koin, pilih LONG kalau menurutmu harga naik atau SHORT kalau turun, geser modal (margin) dan leverage, lalu Enter. Untung-ruginya bergerak langsung mengikuti harga sungguhan.', 'Leverage adalah pengali: 10x berarti harga gerak 1% terasa 10% di modalmu, untung dan rugi sama-sama. Harga likuidasi adalah titik modalmu habis — di simulasi ini perkiraan kasar, bursa sungguhan beda karena biaya dan funding.', 'Punya posisi sungguhan di bursa? Panel Posisi Saya di bawah memandumu mencatatnya satu pertanyaan per layar, tanpa kunci API. Isianmu hanya tinggal di HP ini, dan tidak ada tombol di terminal ini yang bisa bertransaksi sungguhan.'],
  keamanan: ['Keamanan', 'Status sesimu dan perlindungan yang aktif di terminal ini, plus batas jujurnya.', 'Yang paling penting: terminal ini tidak pernah meminta kata sandi bursa, seed phrase, kunci dompet, atau kode OTP. Siapa pun yang memintanya atas nama RGJPROJECT adalah penipu.'],
};
function jelaskanHalaman(nama, peran) {
  const j = JELAS_HALAMAN[nama];
  return {
    ok: true,
    engine: 'Tim agen analisis terminal RGJPROJECT (lokal, tanpa AI luar)',
    at: new Date().toISOString(),
    coordinator: 'Halaman ' + j[0] + ', kujelaskan pelan-pelan' + (peran === 'tamu' ? ' — kau masuk sebagai tamu, semua yang kau isi hanya tinggal di HP ini' : '') + '.',
    agents: [{ id: 'koordinator', name: 'Koordinator', icon: 'RG', role: 'pemandu halaman', dataUsed: [], blocks: j.slice(1).map((t) => aBlock(t)) }],
    followups: ['Emas sekarang bagaimana?', 'Berita besar berikutnya?', 'Bisa apa saja?'],
    context: null,
    disclaimer: 'Data dan penjelasan saja, bukan ramalan, bukan perintah entry, bukan saran investasi. Harap lakukan riset sendiri.',
  };
}
function handleAskPost(req, res) {
  if (!sameOrigin(req)) { sendJson(res, 403, { ok: false, error: 'hanya dari terminal ini' }); return; }
  if (!/application\/json/i.test(String(req.headers['content-type'] || ''))) { sendJson(res, 415, { ok: false, error: 'wajib JSON' }); return; }
  if (askRateLimited(clientIp(req), Date.now())) {
    res.setHeader('Retry-After', '60');
    sendJson(res, 429, { ok: false, error: 'terlalu cepat — tim agen maks 20 pertanyaan per menit, tunggu sebentar' });
    return;
  }
  let size = 0; const chunks = []; let tooBig = false;
  req.on('data', (chunk) => { size += chunk.length; if (size > 65536) { req.destroy(); return; } if (size > 4096) { tooBig = true; return; } chunks.push(chunk); });
  req.on('end', () => {
    if (tooBig) { sendJson(res, 413, { ok: false, error: 'pertanyaan terlalu besar' }); return; }
    let body;
    try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch (_) { sendJson(res, 400, { ok: false, error: 'JSON rusak' }); return; }
    const q = typeof (body && body.q) === 'string' ? body.q.trim() : '';
    if (!q) { sendJson(res, 400, { ok: false, error: 'pertanyaan kosong' }); return; }
    if (q.length > 300) { sendJson(res, 400, { ok: false, error: 'pertanyaan maks 300 aksara — ringkas dulu ya' }); return; }
    if (/https?:\/\/|www\.\S+\.\S+|<\s*\/?\s*[a-z!]|javascript:|data:text|file:\/\//i.test(q)) {
      sendJson(res, 400, { ok: false, error: 'alamat bebas dan kode tidak diterima. Agen hanya mengambil dari sumber tetap terminal.' });
      return;
    }
    const pilihan = ['semua', 'emas', 'berita', 'kripto', 'risiko', 'penjaga'].includes(body.agent) ? body.agent : 'semua';
    if (askBerjalan >= 4) {
      res.setHeader('Retry-After', '10');
      sendJson(res, 503, { ok: false, error: 'tim agen sedang penuh — coba lagi beberapa detik' });
      return;
    }
    const peran = sessionRole(req);
    /* RAK 25: tombol Jelaskan halaman ini — halaman enum tetap,
       penjelasan bahasa awam dari server kita sendiri. */
    if (body.jelaskanHalaman && JELAS_HALAMAN[body.jelaskanHalaman]) {
      sendJson(res, 200, jelaskanHalaman(body.jelaskanHalaman, peran));
      return;
    }
    let posisiBersih = askCleanPosition(body.position);
    /* Tamu hanya boleh membawa posisi MANUAL isian HP-nya sendiri.
       Posisi bentuk pemilik yang dikirim tamu dibuang di pintu, dan
       server memang tidak pernah menyimpan posisi pemilik. */
    if (peran === 'tamu' && posisiBersih && !posisiBersih.manual) posisiBersih = null;
    askBerjalan += 1;
    askCoordinator(q, pilihan, askCleanContext(body.context), posisiBersih, peran)
      .finally(() => { askBerjalan -= 1; })
      .then((payload) => sendJson(res, 200, payload))
      .catch((err) => { console.error('[agen]', String(err && err.message || err).slice(0, 200)); sendJson(res, 502, { ok: false, error: 'tim agen tersendat — coba lagi sebentar' }); });
  });
}


/* Rincian error hulu (pesan pustaka, host, kode dalam) hanya ke log
   server; klien cukup tahu sumbernya tersendat. Tidak ada stack, env,
   atau jalur berkas yang pernah keluar lewat API. */
function upstreamError(res, source, err) {
  console.error('[hulu]', source, String(err && err.message || err).slice(0, 200));
  sendJson(res, 502, { ok: false, source, error: 'sumber tersendat — data terakhir dipertahankan, coba lagi sebentar' });
}
/* RAK 24 — PENGUATAN SERVER DARI REFERENSI RESMI (11 Des 2026)
   Node resmi + Railway CDN/WAF + web.dev HTTP cache + OWASP Node.
   Catatan lengkap: SUMBER-PENGUATAN-SERVER.md. Prinsip: data pasar dan
   halaman bersesi TIDAK PERNAH masuk cache bersama (CDN Railway tidak
   memakai cookie sebagai kunci cache) — API no-store, HTML private. */
const jsonBadanCache = new WeakMap(); // payload cache hulu -> badan siap kirim
function sendJson(res, status, payload) {
  const req = res.__rgjReq;
  let badan = (status === 200 && payload && typeof payload === 'object') ? jsonBadanCache.get(payload) : null;
  if (!badan) {
    const mentah = Buffer.from(JSON.stringify(payload), 'utf8');
    badan = { mentah, gzip: null, br: null };
    if (status === 200 && payload && typeof payload === 'object') jsonBadanCache.set(payload, badan);
  }
  const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', Vary: 'Accept-Encoding' };
  let isi = badan.mentah;
  // JSON besar (candle/berita/likuidasi) dikompresi; payload dari cache
  // hulu hanya dikompresi sekali selama umurnya (WeakMap), yang kecil
  // dibiarkan agar CPU tidak dibuang untuk menghemat ratusan byte.
  if (req && badan.mentah.length >= 1024 && req.method !== 'HEAD') {
    if (acceptsEncoding(req, 'br')) {
      if (!badan.br) badan.br = zlib.brotliCompressSync(badan.mentah, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } });
      isi = badan.br; headers['Content-Encoding'] = 'br';
    } else if (acceptsEncoding(req, 'gzip')) {
      if (!badan.gzip) badan.gzip = zlib.gzipSync(badan.mentah, { level: 6 });
      isi = badan.gzip; headers['Content-Encoding'] = 'gzip';
    }
  }
  headers['Content-Length'] = isi.length;
  res.writeHead(status, headers);
  res.end(req && req.method === 'HEAD' ? undefined : isi);
}
function etagKuat(buf) {
  return '"' + crypto.createHash('sha256').update(buf).digest('base64url').slice(0, 27) + '"';
}
function etagCocok(req, etag) {
  const h = String(req.headers['if-none-match'] || '').trim();
  if (!h) return false;
  if (h === '*') return true;
  const bersih = (t) => t.trim().replace(/^W\//, '');
  return h.split(',').some((t) => bersih(t) === bersih(etag));
}
function kirim304(res, headers) {
  const h = { ...headers };
  delete h['Content-Length']; delete h['Content-Type']; delete h['Content-Encoding'];
  res.writeHead(304, h); res.end();
}

/* ===== Penampung laporan CSP Report-Only (hanya memori, maks 20) =====
   Dua format diterima (12 Des 2026, MDN Reporting API): lama
   report-uri POST { "csp-report": {...kebab-case} }, dan baru
   report-to POST batch application/reports+json
   [ { type:'csp-violation', body:{...camelCase} } ]. Disimpan
   ringkas (direktif + URI terblokir) agar /healthz bisa menunjukkan
   hasil triase tanpa membuka log server. Batas isi 32 KB (batch
   memuat originalPolicy per laporan) + maks 5 laporan per POST +
   maks 20 entri: endpoint ini tidak bisa dipakai membanjiri
   disk/memori/log. */
const cspReports = [];
function recordCspReport(rep) {
  const item = {
    at: new Date().toISOString(),
    directive: String(rep['violated-directive'] || rep['effective-directive'] || rep.effectiveDirective || '').slice(0, 120),
    blocked: String(rep['blocked-uri'] || rep.blockedURL || '').slice(0, 200),
    disposition: String(rep.disposition || 'report').slice(0, 20),
  };
  cspReports.push(item);
  if (cspReports.length > 20) cspReports.shift();
  console.log('[csp-report]', JSON.stringify(item));
}

const indexHtml = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
// Kompresi teks pra-hitung sekali saat server naik (11 Des 2026): halaman
// 136 KB menyusut ±74–78% (gzip/Brotli) sehingga muat jauh lebih cepat di HP,
// tanpa biaya CPU per permintaan. Brotli kualitas maks aman di sini karena
// dihitung SEKALI, bukan per kunjungan. Cache-Control tetap no-store agar
// halaman tidak pernah basi; yang berubah hanya ukuran di kabel.
const indexBuf = Buffer.from(indexHtml, 'utf8');
const indexGzip = zlib.gzipSync(indexBuf, { level: 9 });
const indexBrotli = zlib.brotliCompressSync(indexBuf, {
  params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 },
});
// Hormati Accept-Encoding termasuk penolakan eksplisit q=0.
function acceptsEncoding(req, token) {
  const header = String(req.headers['accept-encoding'] || '').toLowerCase();
  for (const part of header.split(',')) {
    const [name, ...params] = part.trim().split(';').map((s) => s.trim());
    if (name !== token && name !== '*') continue;
    const q = params.find((p) => p.startsWith('q='));
    if (q && Number(q.slice(2)) === 0) return false;
    return true;
  }
  return false;
}

const indexVarian = {
  mentah: { isi: indexBuf, etag: etagKuat(indexBuf), enc: null },
  gzip: { isi: indexGzip, etag: etagKuat(indexGzip), enc: 'gzip' },
  br: { isi: indexBrotli, etag: etagKuat(indexBrotli), enc: 'br' },
};
/* Brotli/gzip halaman HTML dinamis (login/etalase + undangan, 15 Des 2026):
   uji dari mesin smol menemukan etalase 61,6 KB hanya ter-gzip di edge
   dan mentah bila klien meminta br — halaman utama sudah brotli sejak
   awal, dua halaman ini tertinggal. Varian dikompresi sekali per isi
   unik lalu disimpan di Map kecil (kunci hash isi; pesan galat/asal
   berbeda = entri berbeda, dibatasi 8 entri agar tidak membengkak).
   Brotli kualitas 5: cukup rapat untuk HTML, hitung sekali saja. */
const htmlVarianCache = new Map();
function kirimHtml(req, res, status, body, extraHeaders) {
  const kunci = crypto.createHash('sha256').update(body).digest('base64url');
  let varian = htmlVarianCache.get(kunci);
  if (!varian) {
    varian = { mentah: body, gzip: null, br: null };
    if (htmlVarianCache.size >= 8) htmlVarianCache.clear();
    htmlVarianCache.set(kunci, varian);
  }
  const headers = {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    Vary: 'Accept-Encoding',
    ...(extraHeaders || {}),
  };
  let isi = varian.mentah;
  if (body.length >= 1024) {
    if (acceptsEncoding(req, 'br')) {
      if (!varian.br) varian.br = zlib.brotliCompressSync(body, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } });
      isi = varian.br; headers['Content-Encoding'] = 'br';
    } else if (acceptsEncoding(req, 'gzip')) {
      if (!varian.gzip) varian.gzip = zlib.gzipSync(body, { level: 6 });
      isi = varian.gzip; headers['Content-Encoding'] = 'gzip';
    }
  }
  headers['Content-Length'] = isi.length;
  res.writeHead(status, headers);
  res.end(req.method === 'HEAD' ? undefined : isi);
}
/* RAK 24: aset merek + manifest dibaca SEKALI saat naik, bukan
   readFileSync per permintaan (itu memblokir event loop, persis yang
   diperingatkan OWASP Node). Daftar-putih persis tetap; berkas yang
   hilang saat naik cukup 404, tidak menjatuhkan server. */
const MEREK_TIPE = {
  'logo-orca-280.webp': 'image/webp', 'logo-orca-560.webp': 'image/webp',
  'watermark-orca.webp': 'image/webp', 'watermark-orca-640.webp': 'image/webp',
  'favikon-orca-64.png': 'image/png',
  'favikon-orca-32.png': 'image/png', 'ikon-orca-180.png': 'image/png',
  'ikon-orca-192.png': 'image/png', 'ikon-orca-512.png': 'image/png',
  'ikon-orca-maskable-192.png': 'image/png', 'ikon-orca-maskable-512.png': 'image/png',
  'tangkapan-login-780.png': 'image/png',
  'tangkapan-login-wide-1280.png': 'image/png',
  'geist.woff2': 'font/woff2', 'geist-mono.woff2': 'font/woff2',
};
const asetMemori = new Map();
for (const [nama, tipe] of Object.entries(MEREK_TIPE)) {
  try { const isi = fs.readFileSync(path.join(__dirname, 'merek', nama)); asetMemori.set(nama, { isi, tipe, etag: etagKuat(isi) }); } catch (_) {}
}
let manifestMemori = null;
try { const isi = fs.readFileSync(path.join(__dirname, 'manifest.webmanifest')); manifestMemori = { isi, etag: etagKuat(isi) }; } catch (_) {}

/* RAK 01 — LOGIN/SESI RGJPROJECT */
// ===== Login khusus RGJPROJECT (11 Des 2026) =====
// Menggantikan kotak Basic Auth bawaan browser dengan halaman /login +
// sesi cookie. Aktif hanya bila TERMINAL_PASSWORD terisi di env hosting;
// bila kosong, web tetap terbuka seperti sebelumnya (uji lokal tidak
// terkunci). Username bebas (terisi restu), yang diperiksa kata sandinya.
// Kata sandi tidak ditanam di kode dan tidak pernah masuk cookie.
//
// Sesi 30 HARI di perangkat yang sama (keputusan Restu 11 Des 2026 agar
// tidak masuk ulang tiap membuka terminal), tetap bisa keluar manual
// lewat tombol Keluar. Token stateless bertanda tangan HMAC-SHA256:
// kunci penandatangan DITURUNKAN dari kata sandi env lewat scrypt dengan
// garam tetap, jadi sesi TIDAK gugur saat server deploy/restart (server
// ini deploy berkali-kali sehari — rahasia acak per-proses akan memaksa
// login ulang tiap deploy), tetapi otomatis gugur bila kata sandi di
// Railway diganti. Cookie HttpOnly (tidak terbaca skrip), SameSite=Lax,
// Secure saat permintaan datang lewat HTTPS, Path=/ agar SSE dan API
// ikut terbawa. Token hanya memuat waktu kedaluwarsa + nonce acak.
const SESSION_COOKIE = 'rgj_session';
const SESSION_MS = 30 * 24 * 60 * 60 * 1000;
const SESSION_KEY = TERMINAL_PASSWORD
  ? crypto.scryptSync(TERMINAL_PASSWORD, 'rgjproject-terminal-session-v1', 32)
  : null;

/* RAK 25 — PERAN PEMILIK/TAMU + MODE PEMULA (11 Des 2026 malam)
   Restu: teman boleh masuk dan melihat posisinya SENDIRI, tanpa bisa
   melihat posisi Restu. Peran tinggal DI DALAM token bertanda tangan,
   bukan di tampilan: token v2 = v2.kedaluwarsa.peran.nonce.tanda.
   Kunci tamu diturunkan dari GUEST_PASSWORD sendiri, jadi mengganti
   atau mengosongkan kata sandi tamu di Railway langsung mencabut
   semua sesi tamu tanpa menyentuh sesi pemilik. Token v1 lama tetap
   sah sebagai PEMILIK (hanya pemilik yang pernah menerimanya), jadi
   HP Restu tidak diminta masuk ulang. Sesi tamu 7 hari, pemilik 30. */
const GUEST_SESSION_MS = 7 * 24 * 60 * 60 * 1000;
const GUEST_KEY = GUEST_PASSWORD
  ? crypto.scryptSync(GUEST_PASSWORD, 'rgjproject-terminal-tamu-v1', 32)
  : null;

function passwordMatches(candidate, target) {
  if (!target) return false;
  const a = crypto.createHash('sha256').update(String(candidate || '')).digest();
  const b = crypto.createHash('sha256').update(target).digest();
  return crypto.timingSafeEqual(a, b);
}

function makeSessionToken(now, peran) {
  const tamu = peran === 'tamu';
  const payload = 'v2.' + (now + (tamu ? GUEST_SESSION_MS : SESSION_MS)) + '.' + (tamu ? 'tamu' : 'pemilik')
    + '.' + crypto.randomBytes(16).toString('base64url');
  const sig = crypto.createHmac('sha256', tamu ? GUEST_KEY : SESSION_KEY).update(payload).digest('base64url');
  return payload + '.' + sig;
}

function tandaSah(key, payload, sigText) {
  if (!key) return false;
  const expected = crypto.createHmac('sha256', key).update(payload).digest();
  let given;
  try { given = Buffer.from(sigText, 'base64url'); } catch (_) { return false; }
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}

/* Mengembalikan 'pemilik' | 'tamu' | null. Peran dibaca dari payload
   yang ikut ditandatangani dengan kunci peran itu sendiri — membalik
   tulisan 'tamu' jadi 'pemilik' membuat tandanya tidak cocok. */
function sessionTokenRole(token, now) {
  if (!SESSION_KEY || typeof token !== 'string' || token.length > 220) return null;
  const parts = token.split('.');
  const exp = Number(parts[1]);
  if (!Number.isFinite(exp) || exp <= now || exp > now + SESSION_MS + 60000) return null;
  if (parts.length === 4 && parts[0] === 'v1') {
    return tandaSah(SESSION_KEY, parts.slice(0, 3).join('.'), parts[3]) ? 'pemilik' : null;
  }
  if (parts.length === 5 && parts[0] === 'v2' && (parts[2] === 'pemilik' || parts[2] === 'tamu')) {
    if (parts[2] === 'tamu' && exp > now + GUEST_SESSION_MS + 60000) return null;
    const key = parts[2] === 'tamu' ? GUEST_KEY : SESSION_KEY;
    return tandaSah(key, parts.slice(0, 4).join('.'), parts[4]) ? parts[2] : null;
  }
  return null;
}

function cookieValue(req, name) {
  const header = String(req.headers.cookie || '');
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    if (part.slice(0, idx).trim() === name) return part.slice(idx + 1).trim();
  }
  return '';
}

function sessionRole(req) {
  if (!TERMINAL_PASSWORD) return 'pemilik'; /* tanpa kata sandi env: uji lokal terbuka seperti semula */
  const token = cookieValue(req, SESSION_COOKIE);
  /* RAK 26: token akun v3 diperiksa ke daftar akun hidup, jadi akun
     yang dimatikan pemilik gugur seketika walau cookienya belum tua. */
  return akunDariToken(token, Date.now()) ? 'tamu' : sessionTokenRole(token, Date.now());
}
function authorized(req) { return sessionRole(req) !== null; }
/* RAK 26 — UNDANGAN SEKALI PAKAI + AKUN SENDIRI (11 Des 2026 malam)
   Restu: "kita buat itu aja nanti bila ada teman yang mau analisis" —
   bot dan akun ganda ditahan TANPA pendaftaran bebas. Hanya pemilik
   yang bisa menerbitkan kode RGJ-XXXX-XXXX (24 jam, sekali pakai,
   bisa dicabut); teman menukarnya jadi akun sendiri (nama unik +
   kata sandi sendiri, scrypt bergaram per akun) dengan peran TAMU —
   posisi pribadi pemilik tetap tertutup persis seperti RAK 25.
   Kode TIDAK disimpan mentah (hanya HMAC-nya), jadi berkas data yang
   bocor tidak membocorkan kode yang masih hidup. Sesi akun token v3
   membawa id + versi sesi; mematikan akun menaikkan versinya, jadi
   sesi yang sedang jalan ikut gugur seketika, bukan menunggu 7 hari.
   Kata sandi tamu bersama RAK 25 tetap jalan sebagai cadangan.

   PENYIMPANAN JUJUR: akun tinggal di satu berkas JSON di folder data.
   Urutan folder: env TERMINAL_DATA_DIR -> RAILWAY_VOLUME_MOUNT_PATH
   (diisi Railway sendiri begitu volume ditempel) -> ./data-lokal.
   Tanpa volume, cakram Railway itu SEMENTARA: akun dan undangan
   HILANG tiap deploy/restart — panel pemilik memperingatkan itu
   terang-terangan sampai volume terpasang. Tulis atomik (tmp+rename,
   0600) supaya mati di tengah tulis tidak merusak daftar akun. */
const UNDANGAN_MS = 24 * 60 * 60 * 1000;
const AKUN_KEY = TERMINAL_PASSWORD
  ? crypto.scryptSync(TERMINAL_PASSWORD, 'rgjproject-terminal-akun-v1', 32)
  : null;
const DATA_DIR = process.env.TERMINAL_DATA_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH
  || path.join(__dirname, 'data-lokal');
const DATA_AWET = Boolean(process.env.RAILWAY_VOLUME_MOUNT_PATH)
  || Boolean(process.env.TERMINAL_DATA_DIR && !process.env.RAILWAY_ENVIRONMENT && !process.env.RAILWAY_PROJECT_ID);
const AKUN_BERKAS = path.join(DATA_DIR, 'akun-undangan.json');
let akunData = { akun: [], undangan: [] };
let akunDataGalat = '';
try {
  const mentah = fs.readFileSync(AKUN_BERKAS, 'utf8');
  const j = JSON.parse(mentah);
  if (j && Array.isArray(j.akun) && Array.isArray(j.undangan)) akunData = j;
  else throw new Error('bentuk tidak dikenal');
} catch (e) {
  if (e.code !== 'ENOENT') {
    /* Berkas rusak tidak ditimpa diam-diam: disingkirkan utuh supaya
       masih bisa diselamatkan tangan, server mulai dari kosong. */
    try { fs.renameSync(AKUN_BERKAS, AKUN_BERKAS + '.rusak-' + Date.now()); } catch (_) {}
    akunDataGalat = 'Berkas akun lama rusak dan disingkirkan utuh; daftar mulai kosong.';
    console.log('[akun] berkas rusak disingkirkan:', e.message);
  }
}
function simpanAkunData() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
    const tmp = AKUN_BERKAS + '.tmp-' + process.pid;
    fs.writeFileSync(tmp, JSON.stringify(akunData, null, 1), { mode: 0o600 });
    fs.renameSync(tmp, AKUN_BERKAS);
    return true;
  } catch (e) {
    console.log('[akun] gagal menyimpan:', e.message);
    return false;
  }
}
function escHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
const KODE_ABJAD = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; /* 31 huruf tanpa 0/O/1/I/L yang tertukar di HP */
function kodeAcak() {
  const b = crypto.randomBytes(16);
  let s = '';
  for (let i = 0; s.length < 8 && i < b.length; i++) {
    if (b[i] < 248) s += KODE_ABJAD[b[i] % KODE_ABJAD.length]; /* tolak sisa agar rata */
  }
  while (s.length < 8) s += KODE_ABJAD[crypto.randomInt(KODE_ABJAD.length)];
  return 'RGJ-' + s.slice(0, 4) + '-' + s.slice(4);
}
function normalKode(s) {
  const bersih = String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return /^RGJ[A-Z0-9]{8}$/.test(bersih) ? bersih : '';
}
function hashKode(kodeNormal) {
  return crypto.createHmac('sha256', AKUN_KEY).update('undangan:' + kodeNormal).digest('base64url');
}
function scryptAsync(sandi, garam) {
  return new Promise((selesai, gagal) => {
    crypto.scrypt(String(sandi), garam, 64, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 },
      (e, kunci) => (e ? gagal(e) : selesai(kunci)));
  });
}
const NAMA_DILARANG = new Set(['restu', 'pemilik', 'admin', 'rgjproject', 'tamu', 'terminal']);
function normalNama(s) {
  const n = String(s || '').trim().toLowerCase();
  return /^[a-z0-9][a-z0-9._-]{2,23}$/.test(n) && !NAMA_DILARANG.has(n) ? n : '';
}
async function periksaAkunLogin(namaMentah, sandi) {
  const nama = String(namaMentah || '').trim().toLowerCase();
  const akun = akunData.akun.find((a) => a.nama === nama) || null;
  /* scrypt tetap dijalankan walau nama tidak ada, supaya lama jawaban
     tidak membocorkan nama mana yang terdaftar. */
  const garam = akun ? Buffer.from(akun.garam, 'base64url') : crypto.createHash('sha256').update('bayangan:' + nama).digest().slice(0, 16);
  let kunci;
  try { kunci = await scryptAsync(sandi, garam); } catch (_) { return null; }
  if (!akun || !akun.aktif) return null;
  const tersimpan = Buffer.from(akun.hash, 'base64url');
  return tersimpan.length === kunci.length && crypto.timingSafeEqual(tersimpan, kunci) ? akun : null;
}
function makeAccountToken(now, akun) {
  const payload = 'v3.' + (now + GUEST_SESSION_MS) + '.tamu.' + akun.id + '.' + akun.versiSesi
    + '.' + crypto.randomBytes(16).toString('base64url');
  return payload + '.' + crypto.createHmac('sha256', AKUN_KEY).update(payload).digest('base64url');
}
function akunDariToken(token, now) {
  if (!AKUN_KEY || typeof token !== 'string' || token.length > 260) return null;
  const p = token.split('.');
  if (p.length !== 7 || p[0] !== 'v3' || p[2] !== 'tamu') return null;
  const exp = Number(p[1]);
  if (!Number.isFinite(exp) || exp <= now || exp > now + GUEST_SESSION_MS + 60000) return null;
  if (!tandaSah(AKUN_KEY, p.slice(0, 6).join('.'), p[6])) return null;
  const akun = akunData.akun.find((a) => a.id === p[3]);
  return akun && akun.aktif && String(akun.versiSesi) === p[4] ? akun : null;
}
function sessionAccount(req) {
  return TERMINAL_PASSWORD ? akunDariToken(cookieValue(req, SESSION_COOKIE), Date.now()) : null;
}
function bacaBadanKecil(req, res, lanjut) {
  let size = 0; const chunks = []; let tooBig = false;
  req.on('data', (chunk) => {
    size += chunk.length;
    if (size > 65536) { req.destroy(); return; }
    if (size > 4096) { tooBig = true; return; }
    chunks.push(chunk);
  });
  req.on('end', () => {
    if (tooBig) { sendJson(res, 413, { ok: false, error: 'kiriman terlalu besar' }); return; }
    lanjut(Buffer.concat(chunks).toString('utf8'));
  });
}
const UNDANGAN_CSS = `
@font-face{font-family:'Geist';font-style:normal;font-weight:100 900;font-display:swap;src:url('/merek/geist.woff2') format('woff2')}
@font-face{font-family:'Geist Mono';font-style:normal;font-weight:100 900;font-display:swap;src:url('/merek/geist-mono.woff2') format('woff2')}
/* Inflasi teks HP (MDN text-size-adjust, sama seperti terminal L877):
   kunci 100% agar teks rancangan tidak membesar tak merata di lanskap;
   bukan none supaya cubit-zoom tetap jalan. */
html{-webkit-text-size-adjust:100%;text-size-adjust:100%}
/* Lapisan interaksi merek (MDN ::selection/caret-color/accent-color,
   sama seperti terminal L879): seleksi teks + kursor ketik halaman
   publik ini tidak lagi biru/putih bawaan browser. Hitam di atas emas
   #D6B25E kontras 10,39:1 (syarat MDN/WCAG >=4,5:1); caret/accent
   diwariskan dari :root, kursor input password pun emas. */
:root{accent-color:#D6B25E;caret-color:#D6B25E}
::selection{background:#D6B25E;color:#000000}
*{box-sizing:border-box}body{margin:0;background:#000;color:#fff;font-family:Geist,system-ui,sans-serif;padding:22px 16px 48px}
main{max-width:560px;margin:0 auto}h1{font-size:27px;margin:8px 0 4px;letter-spacing:-.02em}
.sub{color:#AEAEB2;font-size:15px;line-height:1.55;margin:0 0 20px}
.kartu{background:#1C1C1E;border:1px solid #3A3A3C;border-radius:18px;padding:18px;margin:0 0 16px}
.kartu h2{font-size:18px;margin:0 0 6px}.kartu p{color:#AEAEB2;font-size:14.5px;line-height:1.6;margin:0 0 12px}
label{display:block;font-size:13px;color:#AEAEB2;margin:14px 0 6px;font-weight:600;letter-spacing:.04em}
input,textarea{width:100%;min-height:56px;border-radius:12px;border:1px solid #3A3A3C;background:#000;color:#fff;
font:600 17px Geist,system-ui,sans-serif;padding:12px 14px}
input.kode{font-family:'Geist Mono',monospace;font-size:20px;letter-spacing:.08em;text-transform:uppercase;text-align:center}
button{min-height:56px;border:0;border-radius:12px;padding:12px 18px;font:700 16px Geist,system-ui,sans-serif;cursor:pointer}
.utama{width:100%;background:#D6B25E;color:#000;margin-top:18px}
.kecil{min-height:48px;background:#2C2C2E;color:#fff;border:1px solid #3A3A3C;font-size:14.5px}
.merah{color:#FF453A}.hijau{color:#30D158}
.galat{background:rgba(255,69,58,.13);border:1px solid rgba(255,69,58,.55);color:#FFD7D3;border-radius:12px;padding:13px 15px;font-size:15px;line-height:1.55;margin:0 0 16px}
.awas{background:rgba(255,159,10,.12);border:1px solid rgba(255,159,10,.55);color:#FFE3B8;border-radius:12px;padding:13px 15px;font-size:14.5px;line-height:1.6;margin:0 0 16px}
.baris{display:flex;gap:10px;align-items:center;justify-content:space-between;padding:13px 0;border-top:1px solid #2C2C2E}
.baris:first-of-type{border-top:0}.baris b{font-size:16px;overflow-wrap:anywhere}
.baris small{display:block;color:#AEAEB2;font-size:13px;line-height:1.5;margin-top:2px}
.lencana{font-size:11.5px;font-weight:800;letter-spacing:.06em;padding:3px 8px;border-radius:99px;border:1px solid #3A3A3C;color:#AEAEB2;white-space:nowrap}
.lencana.hidup{color:#30D158;border-color:rgba(48,209,88,.5)}.lencana.mati{color:#FF453A;border-color:rgba(255,69,58,.5)}
a{color:#D6B25E}.kembali{display:inline-flex;min-height:48px;align-items:center;font-weight:700;text-decoration:none}
textarea.kodebaru{font-family:'Geist Mono',monospace;font-size:23px;letter-spacing:.08em;text-align:center;min-height:64px;resize:none}
.kosong{color:#AEAEB2;font-size:14.5px;padding:8px 0}
/* Autofill tema gelap (13 Des 2026, Chrome for Developers + MDN
   :autofill, sama seperti terminal): latar kuning/biru bawaan
   peramban pada input terisi otomatis dicat ulang box-shadow
   inset sewarna input (#000), teks -webkit-text-fill-color
   putih, cincin inset 2px hijau sebagai penanda bukan-warna. */
input:is(:autofill,:-webkit-autofill){box-shadow:inset 0 0 0 2px rgba(48,209,88,.55),inset 0 0 0 100vmax #000000;-webkit-text-fill-color:#FFFFFF;caret-color:#30D158}`;
function halamanUndangan(judul, isi) {
  return '<!doctype html><html lang="id"><head><meta charset="utf-8">'
    + '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">'
    + '<meta name="theme-color" content="#000000"><meta name="color-scheme" content="dark">'
    + '<meta name="robots" content="noindex, nofollow">'
    + '<link rel="icon" type="image/png" sizes="64x64" href="/merek/favikon-orca-64.png">'
    + '<title>' + escHtml(judul) + ' · RGJPROJECT</title><style>' + UNDANGAN_CSS + '</style></head>'
    + '<body><main>' + isi + '</main></body></html>';
}
function kirimHalamanUndangan(req, res, status, html) {
  kirimHtml(req, res, status, Buffer.from(html, 'utf8'));
}
function daftarPage(galat) {
  return halamanUndangan('Undangan', `
<a class="kembali" href="/login">‹ Kembali ke login</a>
<img src="/merek/logo-orca-280.webp" alt="" width="104" height="70" style="display:block;margin:6px 0 0">
<h1>Punya kode undangan?</h1>
<p class="sub">Tukar kode dari pemilik terminal jadi akunmu sendiri. Kode hanya bisa dipakai <b>satu kali</b> dan berlaku 24 jam. Kami tidak pernah meminta kata sandi bursa, kunci dompet, atau uangmu.</p>
${galat ? '<div class="galat" role="alert">' + escHtml(galat) + '</div>' : ''}
<form method="post" action="/undangan/daftar" class="kartu">
  <label for="kode">KODE UNDANGAN</label>
  <input class="kode" id="kode" name="kode" required autocomplete="one-time-code" autocapitalize="characters" spellcheck="false" placeholder="RGJ-XXXX-XXXX" maxlength="20">
  <label for="nama">NAMA PENGGUNA PILIHANMU</label>
  <input id="nama" name="nama" required autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="mis. doni.trader" maxlength="24">
  <label for="sandi">KATA SANDI BARU (MINIMAL 8 HURUF)</label>
  <input id="sandi" name="sandi" type="password" required minlength="8" maxlength="128" autocomplete="new-password">
  <label for="ulangi">ULANGI KATA SANDI</label>
  <input id="ulangi" name="ulangi" type="password" required minlength="8" maxlength="128" autocomplete="new-password">
  <button class="utama" type="submit">Buat Akunku</button>
  <p style="margin:14px 0 0">Akun ini hanya untuk membaca terminal dan mencatat posisimu sendiri di HP-mu. Terminal ini bukan bursa dan tidak bisa trading atau menarik dana. Ini bukan saran investasi, harap lakukan riset sendiri.</p>
</form>`);
}
function handleDaftarPost(req, res) {
  const ip = clientIp(req);
  const blocked = authBlockedSeconds(ip, Date.now());
  if (blocked > 0) { kirimHalamanUndangan(req, res, 429, daftarPage('Terlalu banyak percobaan. Coba lagi dalam ' + Math.ceil(blocked / 60) + ' menit.')); return; }
  if (!sameOrigin(req)) { kirimHalamanUndangan(req, res, 403, daftarPage('Permintaan ditolak. Buka halaman ini langsung, lalu coba lagi.')); return; }
  bacaBadanKecil(req, res, async (mentah) => {
    const f = new URLSearchParams(mentah);
    const kode = normalKode(f.get('kode'));
    const nama = normalNama(f.get('nama'));
    const sandi = String(f.get('sandi') || '');
    const gagalUmum = () => {
      /* Satu pesan untuk kode salah, hangus, kedaluwarsa, dan dicabut —
         penebak tidak belajar apa pun dari bedanya. */
      recordAuthFailure(ip, Date.now());
      kirimHalamanUndangan(req, res, 401, daftarPage('Kode undangan belum bisa dipakai. Periksa lagi tulisannya, atau minta kode baru ke pemilik terminal.'));
    };
    if (!kode || !AKUN_KEY) { gagalUmum(); return; }
    const now = Date.now();
    const h = hashKode(kode);
    const und = akunData.undangan.find((u) => u.hash === h && !u.dipakaiPada && !u.dicabutPada && u.kedaluwarsa > now);
    if (!und) { gagalUmum(); return; }
    if (!nama) { kirimHalamanUndangan(req, res, 400, daftarPage('Nama pengguna 3–24 huruf kecil, angka, titik, garis bawah, atau strip. Nama terminal dan pemilik tidak bisa dipakai.')); return; }
    if (akunData.akun.some((a) => a.nama === nama)) { kirimHalamanUndangan(req, res, 400, daftarPage('Nama itu tidak bisa dipakai. Pilih nama lain — kodemu belum hangus.')); return; }
    if (sandi.length < 8 || sandi.length > 128) { kirimHalamanUndangan(req, res, 400, daftarPage('Kata sandi minimal 8 huruf. Kodemu belum hangus.')); return; }
    if (sandi !== String(f.get('ulangi') || '')) { kirimHalamanUndangan(req, res, 400, daftarPage('Dua kata sandinya belum sama. Kodemu belum hangus.')); return; }
    const garam = crypto.randomBytes(16);
    let hash;
    try { hash = await scryptAsync(sandi, garam); } catch (_) { kirimHalamanUndangan(req, res, 500, daftarPage('Server sedang tersendat. Coba lagi sebentar — kodemu belum hangus.')); return; }
    /* Periksa ulang sesudah scrypt yang lambat: kode yang sama tidak
       boleh melahirkan dua akun dari dua kiriman bersamaan. */
    if (und.dipakaiPada || und.dicabutPada || akunData.akun.some((a) => a.nama === nama)) { gagalUmum(); return; }
    const akun = { id: crypto.randomBytes(9).toString('base64url'), nama, garam: garam.toString('base64url'),
      hash: hash.toString('base64url'), aktif: true, versiSesi: 1, dibuatPada: now, terakhirMasuk: now, undanganId: und.id };
    und.dipakaiPada = now; und.dipakaiOleh = nama;
    akunData.akun.push(akun);
    if (!simpanAkunData()) {
      akunData.akun = akunData.akun.filter((a) => a.id !== akun.id);
      und.dipakaiPada = 0; und.dipakaiOleh = '';
      kirimHalamanUndangan(req, res, 500, daftarPage('Akun belum bisa disimpan server. Kabari pemilik terminal — kodemu belum hangus.'));
      return;
    }
    authFails.delete(ip);
    res.writeHead(303, { Location: '/', 'Cache-Control': 'no-store',
      'Set-Cookie': sessionCookieHeader(req, makeAccountToken(now, akun), GUEST_SESSION_MS / 1000) });
    res.end();
  });
}
function statusUndangan(u, now) {
  return u.dipakaiPada ? 'terpakai' : u.dicabutPada ? 'dicabut' : u.kedaluwarsa <= now ? 'kedaluwarsa' : 'aktif';
}
function keadaanUndangan() {
  const now = Date.now();
  return { ok: true, awet: DATA_AWET, galat: akunDataGalat,
    akun: akunData.akun.map((a) => ({ id: a.id, nama: a.nama, aktif: a.aktif, dibuatPada: a.dibuatPada, terakhirMasuk: a.terakhirMasuk || 0 })),
    undangan: akunData.undangan.slice(-30).reverse().map((u) => ({ id: u.id, catatan: u.catatan || '', dibuatPada: u.dibuatPada,
      kedaluwarsa: u.kedaluwarsa, status: statusUndangan(u, now), dipakaiOleh: u.dipakaiOleh || '' })) };
}
function panelUndanganPage() {
  return halamanUndangan('Undangan & Akun', `
<a class="kembali" href="/">‹ Kembali ke terminal</a>
<h1>Undangan &amp; Akun</h1>
<p class="sub">Satu kode, satu orang, hangus sesudah dipakai. Hanya kamu yang bisa membuka halaman ini.</p>
<div id="awas"></div>
<section class="kartu"><h2>Buat undangan</h2>
<p>Berlaku 24 jam. Kodenya hanya ditampilkan <b>satu kali</b> di sini — salin lalu kirim sendiri ke temanmu.</p>
<label for="catatan">UNTUK SIAPA (BOLEH KOSONG)</label>
<input id="catatan" maxlength="60" placeholder="mis. Doni bengkel sebelah">
<button class="utama" id="buat" type="button">Buat Kode Undangan</button>
<div id="kodeBaru"></div></section>
<section class="kartu"><h2>Akun teman</h2><div id="daftarAkun" class="kosong">Memuat…</div></section>
<section class="kartu"><h2>Undangan terakhir</h2><div id="daftarUndangan" class="kosong">Memuat…</div></section>
<script>
function el(i){return document.getElementById(i)}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
/* Formatter dibuat sekali (20 Des 2026 13.12): toLocaleString
   beropsi membangun formatter Intl baru tiap panggilan, padahal
   jam() dipanggil 2x per akun + sampai 2x per undangan (30
   terakhir) tiap gambar ulang panel. t kosong, Intl tidak ada,
   atau tanggal rusak tetap jalur lama persis ("belum pernah" /
   "Invalid Date WIB"), karena format() melempar RangeError. */
var fmtJamUndangan=null;
function jam(t){if(!t)return'belum pernah';var d=new Date(t);
if(typeof Intl==='undefined'||!Intl.DateTimeFormat||isNaN(d.getTime()))return d.toLocaleString('id-ID',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Jakarta'})+' WIB';
if(!fmtJamUndangan)fmtJamUndangan=new Intl.DateTimeFormat('id-ID',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Jakarta'});
return fmtJamUndangan.format(d)+' WIB'}
/* Batas waktu 10 dtk (16 Des 17.12 WIB, tinjauan hasil-tidak-
   diketahui; pengecualian fetch terakhir dicabut): tanpa signal,
   permintaan menggantung di jaringan HP mengunci tombol Buat
   selamanya dan POST akun/cabut tanpa catch meninggalkan daftar
   basi tanpa kabar. Abort TIDAK membuktikan server belum
   menjalankan permintaan, jadi tidak ada klaim gagal dan tidak
   ada kirim ulang otomatis: akun mengirim keadaan mutlak
   {aktif} dan cabut idempoten, keduanya membaca balik daftar
   dari server sesudah gagal; buat kode sekali-tampil TIDAK
   idempoten, jadi sesudah gagal pesannya jujur — kode mungkin
   sudah tercipta tetapi tidak bisa ditampilkan lagi, cek daftar
   undangan terakhir dan cabut yang tidak dikenali. Pola sama
   muat()/saklar Ruang Pemilik, bukan AbortSignal.timeout demi
   HP lama. */
function api(jalur,badan){
 var ctrl=typeof AbortController!=='undefined'?new AbortController():null;
 var timer=ctrl?setTimeout(function(){try{ctrl.abort();}catch(e){}},10000):null;
 var pilihan=badan?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(badan)}:{};
 return fetch(jalur,ctrl?Object.assign({},pilihan,{signal:ctrl.signal}):pilihan)
  .then(function(r){return r.json()})
  .then(function(j){if(timer)clearTimeout(timer);return j},
        function(e){if(timer)clearTimeout(timer);throw e})}
function muatUlang(){return api('/api/undangan').then(gambar).catch(function(){
 var d=document.createElement('div');d.className='galat';
 d.textContent='Server belum menjawab. Daftar di bawah mungkin basi — muat ulang halaman.';
 var a=el('awas');while(a.firstChild)a.removeChild(a.firstChild);a.appendChild(d)})}
function gambar(j){
 el('awas').innerHTML=(j.awet?'':'<div class="awas"><b>Penyimpanan belum awet.</b> Penyimpanan awet belum terpasang, jadi akun dan undangan bisa <b>hilang saat website di-deploy ulang</b>. Pasang penyimpanan awet dulu sebelum mengundang teman sungguhan.</div>')
  +(j.galat?'<div class="galat">'+esc(j.galat)+'</div>':'');
 el('daftarAkun').innerHTML=j.akun.length?j.akun.map(function(a){
  return '<div class="baris"><div><b>'+esc(a.nama)+'</b> <span class="lencana '+(a.aktif?'hidup':'mati')+'">'+(a.aktif?'AKTIF':'DIMATIKAN')+'</span>'
  +'<small>Masuk sejak '+jam(a.dibuatPada)+'<br>Terakhir masuk: '+jam(a.terakhirMasuk)+'</small></div>'
  +'<button type="button" class="kecil '+(a.aktif?'merah':'hijau')+'" data-akun="'+esc(a.id)+'" data-aktif="'+(a.aktif?'0':'1')+'">'+(a.aktif?'Matikan':'Hidupkan')+'</button></div>'}).join('')
  :'<div class="kosong">Belum ada teman yang masuk. Buat kode di atas bila ada yang mau analisis.</div>';
 el('daftarUndangan').innerHTML=j.undangan.length?j.undangan.map(function(u){
  var l=u.status==='aktif'?'hidup':(u.status==='terpakai'?'':'mati');
  return '<div class="baris"><div><b>'+esc(u.catatan||'Tanpa catatan')+'</b> <span class="lencana '+l+'">'+u.status.toUpperCase()+'</span>'
  +'<small>Dibuat '+jam(u.dibuatPada)+(u.status==='aktif'?'<br>Hangus '+jam(u.kedaluwarsa):'')+(u.dipakaiOleh?'<br>Jadi akun: '+esc(u.dipakaiOleh):'')+'</small></div>'
  +(u.status==='aktif'?'<button type="button" class="kecil merah" data-cabut="'+esc(u.id)+'">Cabut</button>':'')+'</div>'}).join('')
  :'<div class="kosong">Belum ada undangan.</div>';
 document.querySelectorAll('[data-akun]').forEach(function(b){b.onclick=function(){
  if(b.dataset.aktif==='0'&&!confirm('Matikan akun ini? Sesinya langsung gugur.'))return;
  api('/api/undangan/akun',{id:b.dataset.akun,aktif:b.dataset.aktif==='1'}).then(gambar).catch(muatUlang)}});
 document.querySelectorAll('[data-cabut]').forEach(function(b){b.onclick=function(){
  if(!confirm('Cabut kode ini? Yang memegangnya tidak bisa memakainya lagi.'))return;
  api('/api/undangan/cabut',{id:b.dataset.cabut}).then(gambar).catch(muatUlang)}});
}
el('buat').onclick=function(){el('buat').disabled=true;
 api('/api/undangan/buat',{catatan:el('catatan').value}).then(function(j){
  el('buat').disabled=false;if(!j.kode){alert(j.error||'Gagal membuat kode.');return}
  el('catatan').value='';
  el('kodeBaru').innerHTML='<label>KODE BARU — SALIN SEKARANG, TIDAK DITAMPILKAN LAGI</label>'
   +'<textarea class="kodebaru" id="kodeTeks" readonly>'+esc(j.kode)+'</textarea>'
   +'<button type="button" class="utama" id="salinKode">Salin Kode</button>'
   +'<p style="margin-top:12px">Kirim ke temanmu. Dia membuka website, mengetuk <b>Punya kode undangan?</b>, lalu membuat nama dan kata sandinya sendiri. Hangus '+jam(j.kedaluwarsa)+'.</p>';
  el('salinKode').onclick=function(){var t=el('kodeTeks');t.select();document.execCommand('copy');this.textContent='Tersalin'};
  gambar(j.keadaan)}).catch(function(){el('buat').disabled=false;
  alert('Server belum menjawab. Kode mungkin sudah tercipta, tetapi tidak bisa ditampilkan lagi — cek Undangan terakhir di bawah, cabut yang tidak kamu kenali, lalu buat lagi bila perlu.');
  muatUlang()})};
api('/api/undangan').then(gambar).catch(function(){el('daftarAkun').textContent='Server belum menjawab.'});
</script>`);
}
/* Rute pemilik RAK 26. Tamu dibalas 404 — panel ini tidak perlu
   diketahui ada. POST tamu sudah tertahan gerbang hanya-baca RAK 25. */
function tanganiUndanganPemilik(req, res, url) {
  const p = url.pathname;
  if (p !== '/undangan' && !p.startsWith('/api/undangan')) return false;
  if (sessionRole(req) !== 'pemilik') { req.resume(); sendJson(res, 404, { ok: false, error: 'tidak ditemukan' }); return true; }
  if (p === '/undangan' && (req.method === 'GET' || req.method === 'HEAD')) {
    kirimHalamanUndangan(req, res, 200, panelUndanganPage()); return true;
  }
  if (p === '/api/undangan' && req.method === 'GET') { sendJson(res, 200, keadaanUndangan()); return true; }
  if (req.method === 'POST' && ['/api/undangan/buat', '/api/undangan/cabut', '/api/undangan/akun'].includes(p)) {
    if (!sameOrigin(req)) { req.resume(); sendJson(res, 403, { ok: false, error: 'hanya dari terminal ini' }); return true; }
    bacaBadanKecil(req, res, (mentah) => {
      let j = {};
      try { j = JSON.parse(mentah || '{}') || {}; } catch (_) { sendJson(res, 400, { ok: false, error: 'JSON rusak' }); return; }
      const now = Date.now();
      if (p === '/api/undangan/buat') {
        if (akunData.undangan.filter((u) => statusUndangan(u, now) === 'aktif').length >= 20) {
          sendJson(res, 400, { ok: false, error: 'Sudah 20 kode aktif. Cabut yang tidak terpakai dulu.' }); return;
        }
        let kode = kodeAcak();
        while (akunData.undangan.some((u) => u.hash === hashKode(normalKode(kode)))) kode = kodeAcak();
        const und = { id: crypto.randomBytes(9).toString('base64url'), hash: hashKode(normalKode(kode)),
          catatan: String(j.catatan || '').slice(0, 60), dibuatPada: now, kedaluwarsa: now + UNDANGAN_MS,
          dipakaiPada: 0, dipakaiOleh: '', dicabutPada: 0 };
        akunData.undangan.push(und);
        akunData.undangan = akunData.undangan.slice(-200);
        if (!simpanAkunData()) { akunData.undangan = akunData.undangan.filter((u) => u.id !== und.id); sendJson(res, 500, { ok: false, error: 'Kode belum bisa disimpan server.' }); return; }
        sendJson(res, 200, { ok: true, kode, kedaluwarsa: und.kedaluwarsa, keadaan: keadaanUndangan() });
        return;
      }
      if (p === '/api/undangan/cabut') {
        const und = akunData.undangan.find((u) => u.id === String(j.id || ''));
        if (und && statusUndangan(und, now) === 'aktif') { und.dicabutPada = now; simpanAkunData(); }
        sendJson(res, 200, keadaanUndangan()); return;
      }
      const akun = akunData.akun.find((a) => a.id === String(j.id || ''));
      if (akun) {
        akun.aktif = j.aktif === true;
        akun.versiSesi = (akun.versiSesi || 1) + 1; /* sesi lama gugur dua arah */
        simpanAkunData();
      }
      sendJson(res, 200, keadaanUndangan());
    });
    return true;
  }
  req.resume(); sendJson(res, 404, { ok: false, error: 'tidak ditemukan' }); return true;
}

/* RAK 28 — RUANG PEMILIK + BOT KERTAS XAU (11 Des 2026 malam)
   Restu: "khusus buatkan untuk aku ya jangan untuk yang di undang,
   pisahkan ruangan ku dengan ruangan undangan" + "uang latihan $10
   saja, target $20, lot kecil, cari untung minim dulu". Mesinnya di
   berkas sendiri bot-kertas.js (strategi Analisis AI RAK 06b, M1+M5,
   rapor zona); di sini hanya penyambungnya. KERTAS SAJA: tidak ada
   perintah ke bursa/dompet, tidak ada kunci apa pun. Tamu dibalas 404
   di halaman dan API — rutenya diperiksa SEBELUM gerbang hanya-baca
   tamu supaya POST tamu pun 404, bukan 403 yang mengakui rutenya ada. */
/* PAGAR PISAH BOT (11 Des 2026 23.15 WIB, aturan tetap Restu sesudah
   email Railway "deployment crashed" ±23.05): bot jatuh TIDAK BOLEH
   menjatuhkan website. Dulu require+buatBotKertas telanjang di tingkat
   atas SEBELUM server mendengarkan — satu galat berkas/keadaan bot di
   situ fatal bagi seluruh proses (penjaga proses memang exit 1 sebelum
   listen), dan galat di tangani() bisa menggantung permintaan.
   Kini: (1) pembuatan bot dibungkus — gagal = bot mati berlabel di log
   + diag, website naik seperti biasa; (2) tiap panggilan rute bot
   dibungkus — galat dibalas 500 hanya untuk pemilik di rute bot,
   selebihnya 404 seperti semula; (3) timer evaluasi/tick bot sudah
   menangkap galatnya sendiri di bot-kertas.js. Akses tidak berubah:
   rute pemilik tetap pemilik saja, tamu/tanpa sesi tidak melihat
   apa pun, termasuk saat botnya mati. */
const RUTE_BOT_KERTAS = ['/pemilik', '/api/pemilik/bot', '/api/pemilik/bot/grafik',
  '/api/pemilik/bot/hidup', /* RAK 28f: SSE tick hidup pemilik; bot mati = 503 pemilik / 404 tamu, sama seperti rute bot lain */
  '/api/pemilik/bot/saklar', '/api/pemilik/bot/evaluasi'];
let botKertas;
try {
  botKertas = require('./bot-kertas.js').buatBotKertas({
    zonaBedah: require('./zona-bedah.js'),
    ambilCandle: (tf) => askXauCandles(tf),
    keadaanCacheCandle: (now) => cacheCandleCepat.potret(now), /* RAK 29b: jeda cache sungguhan untuk Ruang Pemilik */
    tick: () => (state.tick ? { ...state.tick, receivedAt: Date.parse(state.tick.receivedAt) || 0 } : null),
    kalender: () => economicCalendar(),
    sessionRole, sameOrigin, sendJson, bacaBadanKecil,
    halaman: halamanUndangan, kirimHalaman: kirimHalamanUndangan,
    dataDir: DATA_DIR, awet: DATA_AWET,
    otomatis: process.env.TERMINAL_BOT_KERTAS !== 'mati',
  });
  /* RAK 29c: tiap tick lolos pagar langsung dipantau bot (spike
     antar-poll 250 ms tidak hilang); bot dimatikan lewat env =
     pendengar tidak dipasang sama sekali. */
  if (process.env.TERMINAL_BOT_KERTAS !== 'mati' && botKertas.tickBaru)
    pendengarTickDiterima = (now) => botKertas.tickBaru(now);
} catch (e) {
  console.error('[bot-kertas] GAGAL MULAI, website tetap jalan tanpa bot:', (e && e.stack) || e);
  pushDiag('bot kertas gagal mulai: ' + String(e && e.message || e).slice(0, 200));
  botKertas = { tangani(req, res, url) {
    if (!RUTE_BOT_KERTAS.includes(url.pathname)) return false;
    req.resume();
    if (sessionRole(req) !== 'pemilik') { sendJson(res, 404, { ok: false, error: 'tidak ditemukan' }); return true; }
    sendJson(res, 503, { ok: false, error: 'Bot kertas sedang mati (galat saat mulai, tercatat di log server). Website dan data lain tetap jalan.' });
    return true;
  } };
}
function tanganiBotKertasAman(req, res, url) {
  try { return botKertas.tangani(req, res, url); } catch (e) {
    console.error('[bot-kertas] galat rute, website tetap jalan:', (e && e.stack) || e);
    pushDiag('galat rute bot kertas: ' + String(e && e.message || e).slice(0, 200));
    if (res.headersSent || res.writableEnded) { try { res.end(); } catch (_) {} return true; }
    req.resume();
    if (RUTE_BOT_KERTAS.includes(url.pathname) && sessionRole(req) === 'pemilik')
      sendJson(res, 500, { ok: false, error: 'Bot kertas galat di permintaan ini (tercatat di log server). Website tetap jalan.' });
    else sendJson(res, 404, { ok: false, error: 'tidak ditemukan' });
    return true;
  }
}

function isHttps(req) {
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  return proto === 'https' || Boolean(req.socket && req.socket.encrypted);
}

function sessionCookieHeader(req, token, maxAgeSeconds) {
  return SESSION_COOKIE + '=' + token
    + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + maxAgeSeconds
    + '; Expires=' + new Date(Date.now() + maxAgeSeconds * 1000).toUTCString()
    + (isHttps(req) ? '; Secure' : '');
}

// Tolak POST lintas-situs yang terang-terangan: bila browser mengirim
// Origin, host-nya wajib sama dengan Host permintaan. SameSite=Lax sudah
// menahan cookie di POST lintas-situs; ini lapisan kedua untuk /login.
function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try { return new URL(origin).host === req.headers.host; } catch (_) { return false; }
}

// Rem tebakan kata sandi (11 Des 2026, OWASP ASVS V2.2.1: anti-brute-force,
// maks ±100 gagal/jam/akun). Hanya kiriman formulir login yang salah yang
// dihitung — membuka halaman login bukan tebakan. 20 gagal dalam 10 menit dari satu IP →
// IP itu diblokir 10 menit (429 + Retry-After, tanpa prompt ulang);
// login benar mengosongkan hitungan IP tersebut. Kunci IP memakai
// X-Real-IP: edge publik Railway MENIMPA header itu dengan IP klien asli
// (kiriman klien diganti, bukan diteruskan), dan Railway sendiri
// merekomendasikannya untuk rate limiting. Cadangan: alamat socket.
const AUTH_FAIL_LIMIT = 20;
const AUTH_FAIL_WINDOW_MS = 10 * 60 * 1000;
const AUTH_BLOCK_MS = 10 * 60 * 1000;
const authFails = new Map(); // ip -> { times: number[], blockedUntil: number }
const DI_RAILWAY = Boolean(process.env.RAILWAY_ENVIRONMENT || process.env.RAILWAY_PROJECT_ID || process.env.RAILWAY_SERVICE_ID);
function clientIp(req) {
  /* X-Real-IP hanya dipercaya di Railway (edge-nya menimpa header itu).
     Di luar itu siapa pun bisa mengarangnya untuk mengakali rem laju,
     jadi yang dipakai alamat socket sungguhan. */
  if (DI_RAILWAY) {
    const real = String(req.headers['x-real-ip'] || '').trim().slice(0, 64);
    if (/^[0-9a-fA-F.:]+$/.test(real)) return real;
  }
  return req.socket.remoteAddress || 'unknown';
}
function authBlockedSeconds(ip, now) {
  const rec = authFails.get(ip);
  if (!rec || rec.blockedUntil <= now) return 0;
  return Math.ceil((rec.blockedUntil - now) / 1000);
}
function recordAuthFailure(ip, now) {
  let rec = authFails.get(ip);
  if (!rec) { rec = { times: [], blockedUntil: 0 }; authFails.set(ip, rec); }
  rec.times = rec.times.filter((t) => now - t < AUTH_FAIL_WINDOW_MS);
  rec.times.push(now);
  if (rec.times.length >= AUTH_FAIL_LIMIT) {
    rec.blockedUntil = now + AUTH_BLOCK_MS;
    rec.times = [];
    console.log('[auth] IP diblokir sementara sesudah', AUTH_FAIL_LIMIT, 'gagal:', ip);
  }
  // Pagar memori: IP berputar tidak boleh menumbuhkan Map tanpa batas.
  if (authFails.size > 1000) {
    for (const [key, val] of authFails) {
      if (val.blockedUntil <= now && !val.times.some((t) => now - t < AUTH_FAIL_WINDOW_MS)) authFails.delete(key);
    }
  }
}

/* RAK 02 — KEAMANAN SERVER (header/CSP/HSTS) */
// Header keamanan dasar untuk SEMUA respons (halaman, API, SSE, 401, 404).
// Terminal tidak memakai kamera/mikrofon/lokasi/pembayaran, jadi dimatikan.
// Perluasan Permissions-Policy (12 Des 2026, MDN/OWASP): fitur berdaya
// yang tidak pernah dipakai terminal ikut dimatikan di tingkat browser —
// perangkat keras (usb/serial/hid/bluetooth/midi), tangkap layar
// (display-capture), sensor gerak (accelerometer/gyroscope/magnetometer),
// dan pelacakan topik iklan (browsing-topics) — supaya skrip sisipan atau
// bingkai asing tidak bisa memintanya atas nama origin ini. Terverifikasi
// grep index.html: tidak ada pemakaian satu pun, tidak ada iframe.
// SENGAJA tidak disentuh: fullscreen, screen-wake-lock, clipboard,
// autoplay, dan publickey-credentials (passkey) — bisa dibutuhkan fitur
// terminal/login kelak; mematikannya justru merusak.
// Perluasan Permissions-Policy putaran 2 (12 Des 2026, MDN): direktif
// yang tersisa di daftar resmi MDN dan tidak pernah dipakai terminal
// ikut dimatikan — pelacakan/iklan yang bawaan browsernya justru
// terbuka untuk semua asal (attribution-reporting, storage-access,
// private-state-token-issuance/redemption), sidik jari perangkat
// (ambient-light-sensor, compute-pressure, ch-ua-high-entropy-values,
// local-fonts), kehadiran/penempatan jendela (idle-detection,
// window-management), kredensial bukan-passkey (identity-credentials-
// get/FedCM, otp-credentials/WebOTP — login kita kata sandi + passkey
// kelak), dan media/perangkat yang tidak ada di terminal
// (encrypted-media, picture-in-picture, captured-surface-control,
// speaker-selection, gamepad, xr-spatial-tracking). Terverifikasi grep
// index.html + server.js + bot-kertas.js: nol pemakaian API-nya
// (AmbientLightSensor, PressureObserver, queryLocalFonts, IdleDetector,
// getScreenDetails, getGamepads, requestStorageAccess, dsb.). Nama
// direktif HANYA yang ada di daftar MDN — nama tak dikenal (mis.
// join-ad-interest-group, shared-storage, interest-cohort) sengaja
// TIDAK ditulis karena browser mencatat peringatan konsol untuknya.
// SENGAJA tetap tidak disentuh putaran ini: web-share (bagikan PnL),
// web-app-installation (pasang PWA), translator/summarizer/language-
// model (calon alat berita), aria-notify (aksesibilitas), unload, dan
// local-network/loopback-network (butuh uji tersendiri: jangan sampai
// memutus fetch se-asal saat terminal dijalankan lokal/LAN).
// CSP bertahap (11 Des 2026): kebijakan kandidat dikirim sebagai
// Content-Security-Policy-Report-Only — browser MELAPORKAN pelanggaran ke
// /api/csp-report TANPA memblokir apa pun, jadi streaming/chart/menu tidak
// bisa putus oleh header ini. Daftar asal disusun dari inventaris nyata
// halaman: skrip/gaya inline (2 blok script, 1 blok style, 6 onclick,
// 2 atribut style — sengaja TIDAK diizinkan agar laporan menunjukkan
// seberapa besar pekerjaan migrasi nonce nanti), fetch biquote + OKX
// langsung (cadangan), dan WebSocket OKX. Bila laporan sepi seminggu,
// naikkan ke Content-Security-Policy yang menegakkan.
// frame-src 'none' (12 Des 2026, MDN): tanpa direktif ini, frame-src
// mewarisi child-src lalu default-src 'self' — artinya kandidat
// penegakan masih mengizinkan halaman menanam iframe se-asal (mis.
// /login di dalam terminal) bila ada skrip sisipan. Terminal tidak
// memakai iframe/frame sama sekali (terverifikasi grep index.html +
// server.js, termasuk createElement), jadi kandidatnya 'none' penuh;
// selama report-only ia hanya melapor bila ada frame yang dicoba.
// form-action (12 Des 2026, MDN): direktif ini TIDAK mewarisi
// default-src — tanpa ditulis eksplisit, form sisipan/berubah-target
// boleh mengirim isian (termasuk kata sandi login) ke host mana pun
// walau default-src 'self'. Semua form nyata kita se-asal (/login,
// /logout, /undangan/daftar, posForm tanpa action), jadi kandidat
// penegakannya form-action 'self'; selama report-only ia hanya
// melapor bila ada target asing, tidak memblokir login/logout.
// worker-src 'none' (12 Des 2026, MDN): tanpa direktif ini, worker-src
// mewarisi child-src lalu script-src 'self' — artinya kandidat
// penegakan masih mengizinkan skrip sisipan mendaftarkan Worker /
// Service Worker se-asal. Service worker yang terdaftar bisa menyadap
// dan mengubah SEMUA fetch halaman (harga, login) dan bertahan di
// browser — vektor persistensi paling berbahaya. Terminal tidak memakai
// Worker/SharedWorker/ServiceWorker sama sekali (terverifikasi grep
// index.html + server.js + bot-kertas.js: tanpa Worker, serviceWorker,
// sw.js, workbox, register, importScripts, Blob), jadi kandidatnya
// 'none' penuh; selama report-only ia hanya melapor bila ada worker
// yang dicoba, tidak memblokir apa pun.
// media-src 'none' (12 Des 2026, MDN): tanpa direktif ini, media-src
// mewarisi default-src 'self' — artinya kandidat penegakan masih
// mengizinkan elemen <audio>/<video>/<track> se-asal bila ada skrip
// sisipan (mis. memutar suara tanpa izin untuk menipu atau mengganggu).
// Terminal tidak memakai media sama sekali (terverifikasi grep
// index.html + server.js + bot-kertas.js: tanpa <audio>, <video>,
// <track>, new Audio, AudioContext, getUserMedia, beep, speechSynthesis,
// atau berkas .mp3/.mp4/.wav/.ogg/.webm), jadi kandidatnya 'none' penuh;
// selama report-only ia hanya melapor bila ada media yang dicoba, tidak
// memblokir apa pun.
// report-to + Reporting-Endpoints (12 Des 2026, MDN Reporting API):
// report-uri terdeprakasi; jalur yang dianjurkan kini direktif
// report-to yang menunjuk nama endpoint di header Reporting-Endpoints.
// Keduanya dikirim bersama selama masa peralihan (anjuran MDN):
// browser yang paham report-to mengabaikan report-uri (tanpa dobel),
// browser lama tetap melapor lewat report-uri. Laporan report-to
// datang sebagai batch application/reports+json berfield camelCase —
// penampung /api/csp-report sudah memahami kedua format. Endpoint
// non-aman diabaikan browser, jadi header Reporting-Endpoints hanya
// dikirim bila edge menyatakan https dan Host lolos pola ketat
// (nama host + port opsional saja) — Host asing/rusak tidak pernah
// dipantulkan ke header. Lokal HTTP polos: header absen, report-uri
// relatif tetap bekerja seperti sebelumnya.
// manifest-src 'self' (12 Des 2026, MDN/CSP L3): tanpa direktif ini,
// manifest-src mewarisi default-src 'self' — praktis sudah se-asal,
// tetapi penegasan eksplisit mengunci manifest ke origin sendiri walau
// default-src kelak dilonggarkan. Manifest asing yang lolos bisa
// mengubah nama/ikon/start_url aplikasi terpasang (vektor phishing
// PWA). Manifest kita satu-satunya dan se-asal (/manifest.webmanifest,
// ikon + screenshot + start_url semua '/...' — terverifikasi isi
// berkas), jadi kandidatnya 'self'; selama report-only ia hanya
// melapor bila ada manifest asing yang dicoba, tidak memblokir apa pun.
// COOP (11 Des 2026, OWASP HTTP Headers): Cross-Origin-Opener-Policy
// same-origin mengisolasi jendela terminal dari dokumen lintas-asal —
// situs lain yang membuka terminal (atau dibuka darinya) tidak lagi
// memegang referensi window yang bisa dipakai tabnabbing/XS-Leaks.
// Aman di sini: halaman tidak memakai window.open/popup/OAuth sama
// sekali (terverifikasi grep), jadi tidak ada alur yang putus.
// Origin-Agent-Cluster (12 Des 2026, MDN/HTML Standard): nilai ?1
// meminta browser menaruh dokumen terminal dalam agent cluster
// berkunci-origin (bukan berkunci-situs), sehingga browser bebas
// memberinya proses sendiri — terminal ini berat (chart + streaming
// tick), jadi isolasi proses membantu halaman lain di subdomain
// *.up.railway.app yang sama tidak ikut terseret beban/jank kita,
// dan sebaliknya. Harga yang dibayar: document.domain menjadi
// no-op dan WebAssembly.Module/SharedArrayBuffer tidak bisa
// dikirim ke halaman lintas-origin sesama situs — terminal tidak
// memakai ketiganya sama sekali (terverifikasi grep index.html +
// server.js + bot-kertas.js: nol document.domain, SharedArrayBuffer,
// WebAssembly). Ini petunjuk, bukan jaminan: browser boleh
// mengabaikannya (mis. demi konsistensi grup jendela), dan hanya
// berlaku di secure context. Beda dari COOP/COEP: bukan isolasi
// lintas-asal, melainkan pengelompokan proses per origin persis.
// Wajib dikirim konsisten di setiap respons origin ini —
// setSecurityHeaders memang dipanggil untuk semua respons.
// CORP (11 Des 2026, OWASP/MDN): Cross-Origin-Resource-Policy
// same-origin melarang situs lain menanam sumber daya terminal
// (halaman, API JSON, ikon, manifest) sebagai sub-sumber daya
// no-cors di halamannya — menutup kebocoran lintas-asal, XS-Leaks
// waktu muat, dan penyisipan skrip lintas-situs (XSSI). Tanpa
// header ini perilaku bawaan browser = boleh ditanam siapa pun.
// Aman di sini: semua pemakaian sumber daya kita se-asal (halaman
// login + terminal mengambil merek/manifest/API dari origin yang
// sama), tidak ada aset yang memang untuk ditanam situs lain, dan
// navigasi tingkat-atas tidak terpengaruh header ini.
// X-Permitted-Cross-Domain-Policies: none (12 Des 2026, MDN/OWASP
// WSTG-CONF-12): meta-kebijakan untuk klien lawas Adobe Acrobat/
// Flash dan Microsoft Silverlight — nilai 'none' melarang SEMUA
// berkas kebijakan lintas-domain (crossdomain.xml) di server ini,
// termasuk berkas master di akar. Terminal tidak punya dan tidak
// butuh crossdomain.xml/clientaccesspolicy.xml (terverifikasi:
// tidak ada berkas .xml di repo, nol rujukan di index.html +
// server.js + bot-kertas.js), jadi header ini murni pertahanan
// berlapis: bila suatu hari berkas kebijakan longgar terselip —
// tak sengaja atau lewat serangan — klien lawas tetap menolaknya
// dan data terminal tidak bisa dimuat lintas-domain oleh dokumen
// PDF/Flash asing. Flash/Silverlight sudah mati di browser modern
// dan Acrobat masih menghormati kebijakan ini, jadi nilainya
// kecil tetapi biayanya nol: tidak ada perilaku browser modern,
// streaming, atau tampilan yang berubah. Nilai wajib token huruf
// kecil persis 'none' — 'None' atau nilai berkuot tidak dikenali
// klien dan diam-diam jatuh ke bawaan longgarnya.
// HSTS bertahap (11 Des 2026, OWASP/MDN): browser yang pernah menerima
// header ini lewat HTTPS menolak membuka host yang sama lewat HTTP polos
// selama max-age, menutup serangan penurunan HTTPS->HTTP di jaringan umum.
// Mulai 1 minggu TANPA includeSubDomains/preload (preload nyaris permanen
// dan domain *.up.railway.app bukan milik kita); naikkan bertahap bila
// seminggu bersih. 15 Des 2026 sesudah uji bobol bersih dari mesin smol:
// dinaikkan ke 1 tahun + includeSubDomains (subdomain host ini tidak
// dipakai apa pun, jadi tidak ada yang bisa putus); preload TETAP tidak
// — domain bukan milik kita. Hanya dikirim bila edge menyatakan https —
// Railway menimpa X-Forwarded-Proto dengan 'https' untuk trafik publik,
// dan browser memang mengabaikan HSTS yang datang lewat HTTP polos.
// upgrade-insecure-requests (12 Des 2026, MDN/CSP + Upgrade Insecure
// Requests, Baseline widely available): direktif PERTAMA yang
// dikirim sebagai Content-Security-Policy yang MENEGAKKAN — header
// terpisah dari kebijakan report-only di atas, yang tetap utuh.
// (Sejak 14.12 WIB header menegakkan ini juga memuat subset aman
// di bawah; kalimat lama "hanya berisi direktif ini" sudah lewat.)
// Perilaku: browser menulis ulang setiap URL http:// (sub-sumber daya
// maupun fetch, se-asal maupun lintas-asal) menjadi https:// sebelum
// mengambilnya. WAJIB di header menegakkan, BUKAN report-only:
// spesifikasi menyatakan direktif ini DIABAIKAN bila dikirim lewat
// Report-Only (Chrome/Edge/Safari mencatatnya di konsol), karena ia
// menulis ulang permintaan, bukan memblokir — report-only hanya bisa
// melapor. Aman di sini: grep index.html + server.js + bot-kertas.js
// NOL URL http:// pada sub-sumber daya/fetch (hanya komentar, skema,
// dan localhost), jadi hari ini tidak ada satu pun permintaan yang
// berubah; ia hanya menutup regresi kelak (mis. gambar berita atau
// feed baru yang terselip sebagai http://). Bukan pengganti HSTS:
// navigasi tingkat-atas dari tautan luar tetap urusan HSTS.
// Chromium tidak menulis ulang http://localhost/127.0.0.1 (dianggap
// tepercaya), jadi server dev lokal tetap jalan lewat HTTP polos.
// local-network/loopback-network (12 Des 2026, MDN Local network
// access): Permissions-Policy bawaan kedua direktif ini = 'self',
// artinya halaman terminal BOLEH meminta izin browser untuk
// menembak alamat jaringan lokal pengguna (mis. router 192.168.0.1)
// dan loopback perangkatnya (127.0.0.1/localhost) lewat fetch,
// sub-sumber daya, WebSocket, WebRTC, atau service worker — pola
// CSRF ke perangkat lokal (ubah DNS router, dll.). Terminal tidak
// punya satu pun kebutuhan itu: semua host luar di index.html
// publik (biquote.io, okx.com, btcscan.org, cmegroup.com,
// coinalyze.net, blockchain.info, fiscaldata.treasury.gov) dan
// grep index.html + server.js + bot-kertas.js nol IP privat,
// nol RTCPeerConnection. Jadi ketiganya dimatikan total '=()':
// local-network + loopback-network (nama kini, Chrome 145+) dan
// alias lama local-network-access (Chrome 142-144) — MDN
// menganjurkan ketiganya sekaligus demi kompatibilitas mundur,
// alias setara mengatur dua direktif granular bersamaan. Dengan
// '=()' browser menolak tanpa memunculkan dialog izin, jadi
// skrip asing yang terselip pun tidak bisa memancing Restu
// mengetuk "izinkan". Browser tanpa dukungan mengabaikan
// direktif tak dikenal; tidak ada perilaku streaming/tampilan
// yang berubah.
// Permissions-Policy putaran 3 (12 Des 2026, MDN): empat direktif
// tersisa di daftar resmi MDN yang tidak pernah dipakai terminal
// dimatikan total '=()' — clipboard-read (bawaan 'self': skrip di
// origin ini boleh membaca isi clipboard pengguna lewat
// navigator.clipboard.read/readText, padahal clipboard Restu
// sering berisi alamat dompet/kata sandi; terminal nol pemakaian
// clipboard), deferred-fetch + deferred-fetch-minimal (kuota
// fetchLater untuk beacon sesudah halaman ditutup; nol fetchLater),
// dan on-device-speech-recognition (cek/pasang paket bahasa
// pengenalan suara di perangkat; nol SpeechRecognition, mikrofon
// pun sudah mati). Terverifikasi grep index.html + server.js +
// bot-kertas.js: nol clipboard/fetchLater/SpeechRecognition.
// SENGAJA tidak disentuh: clipboard-write (tombol salin alamat/
// level kelak membutuhkannya; menulis tidak membocorkan isi
// clipboard). sync-xhr + document-domain SENGAJA TIDAK ditulis:
// keduanya sudah tidak ada di daftar direktif MDN kini, dan nama
// di luar daftar memancing peringatan konsol browser (aturan
// putaran 2) — document.domain pun sudah no-op lewat
// Origin-Agent-Cluster di atas.
// CSP subset menegakkan (12 Des 2026 14.12 WIB, MDN/CSP L3): jalur
// migrasi report-only yang benar bukan menunggu SELURUH kebijakan
// sepi lalu menegakkan semuanya sekaligus, melainkan mempromosikan
// direktif yang terbukti tidak bisa memutus apa pun ke header
// menegakkan, sementara sisanya tetap report-only untuk diamati.
// Empat direktif naik kelas hari ini, masing-masing dengan bukti
// nol pemakaian nyata (grep index.html + server.js + bot-kertas.js):
// object-src 'none' (nol <object>/<embed>/<applet> — jalur plugin
// lawas yang juga bisa menjalankan skrip), base-uri 'self' (nol
// <base>; <base> sisipan tidak bisa lagi membelokkan semua URL
// relatif ke host penyerang), frame-ancestors 'self' (setara persis
// X-Frame-Options SAMEORIGIN yang sudah menegakkan; browser modern
// mengabaikan XFO bila frame-ancestors ada, jadi tidak ada perilaku
// baru — hanya clickjacking kini dijaga direktif yang benar), dan
// form-action 'self' (semua form nyata se-asal: /login, /logout,
// /undangan/daftar, posForm tanpa action; nol formaction dan nol
// penetapan .action lewat skrip — form sisipan tidak bisa lagi
// mengirim kata sandi login ke host asing, dan direktif ini TIDAK
// mewarisi default-src sehingga selama ini hanya report-only yang
// melapor, belum ada yang memblokir). Direktif yang sama SENGAJA
// tetap ditulis di kebijakan report-only: pelanggaran atasnya kini
// diblokir header menegakkan DAN tetap dilaporkan, jadi percobaan
// serangan tetap terlihat di /api/csp-report. Yang BELUM naik:
// script-src/style-src/connect-src/dst. — skrip/gaya inline masih
// ada, migrasi nonce belum; menegakkannya sekarang memutus chart
// dan streaming. base-uri kelak bisa diperketat ke 'none' (nol
// <base> sama sekali) sesudah subset ini bersih di produksi.
// CSP subset menegakkan putaran 2 (12 Des 2026 15.12 WIB, MDN/CSP L3):
// empat direktif berikutnya naik dari report-only, masing-masing bukti
// grep nol pemakaian nyata (index.html + server.js + bot-kertas.js;
// kemunculan di server.js hanya komentar penjelasan di atas):
// frame-src 'none' (nol <iframe>/<frame>/createElement iframe — skrip
// sisipan tidak bisa lagi menanam halaman lain, termasuk /login kita
// sendiri, di dalam terminal; tanpa direktif ini ia mewarisi child-src
// lalu default-src), worker-src 'none' (nol Worker/SharedWorker/
// serviceWorker/importScripts — menutup vektor persistensi service
// worker yang bisa menyadap semua fetch harga/login dan bertahan di
// browser; tanpa direktif ini ia mewarisi child-src lalu script-src),
// media-src 'none' (nol <audio>/<video>/<track>/new Audio/AudioContext/
// MediaRecorder/berkas media — ".webm" yang cocok grep hanyalah
// substring manifest.webmanifest), dan manifest-src 'self' (satu-satunya
// manifest se-asal /manifest.webmanifest; manifest asing tidak bisa
// mengubah nama/ikon/start_url aplikasi terpasang). Sama seperti putaran
// 1, keempatnya SENGAJA tetap di report-only agar percobaan pelanggaran
// tetap terblokir DAN terlapor ke /api/csp-report. Yang masih menunggu:
// script-src/style-src/connect-src/img-src/font-src (skrip/gaya inline +
// fetch lintas-asal nyata — migrasi nonce), base-uri 'none' sesudah
// subset ini bersih.
// CSP subset menegakkan putaran 3 (12 Des 2026 16.12 WIB, MDN/CSP L3):
// dua direktif berikutnya naik dari report-only + satu diperketat,
// masing-masing bukti inventaris nyata (index.html + server.js):
// font-src 'self' (semua @font-face menunjuk /merek/geist.woff2 dan
// /merek/geist-mono.woff2 se-asal; nol Google Fonts, nol url() lain di
// kedua berkas — font asing sisipan tidak bisa lagi dimuat, menutup
// jalur fingerprinting/pelacakan lewat font dan muatan font berbahaya),
// img-src 'self' data: (semua <img> dan penetapan .src gambar menunjuk
// /merek/* se-asal; nol src http, nol data:image, nol blob:/
// createObjectURL — satu-satunya data: adalah favikon canvas
// toDataURL, makanya data: tetap diizinkan persis seperti report-only;
// gambar asing sisipan = piksel pelacak/beacon kebocoran kini terblokir),
// dan base-uri 'self' -> 'none' (nol elemen <base> nyata; kemunculan di
// server.js hanya komentar — 'self' masih mengizinkan <base> se-asal
// sisipan membelokkan URL relatif ke jalur lain di origin kita, 'none'
// menghapus tuasnya sama sekali; MDN/OWASP menganjurkan 'none' untuk
// situs yang tidak memakai <base>). Nilai yang sama SENGAJA tetap di
// report-only agar percobaan pelanggaran terblokir DAN terlapor.
// Yang masih menunggu: script-src/style-src/connect-src/default-src
// (skrip/gaya inline + fetch lintas-asal nyata — migrasi nonce).
const CSP_MENEGAKKAN = [
  'upgrade-insecure-requests',
  "object-src 'none'",
  "frame-src 'none'",
  "worker-src 'none'",
  "media-src 'none'",
  "manifest-src 'self'",
  "font-src 'self'",
  "img-src 'self' data:",
  "base-uri 'none'",
  "frame-ancestors 'self'",
  "form-action 'self'",
].join('; ');
const CSP_REPORT_ONLY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self' https://biquote.io https://www.okx.com wss://ws.okx.com:8443 wss://ws.okx.com:443 https://btcscan.org https://blockchain.info https://api.fiscaldata.treasury.gov",
  "object-src 'none'",
  "frame-src 'none'",
  "worker-src 'none'",
  "media-src 'none'",
  "manifest-src 'self'",
  "base-uri 'none'",
  "frame-ancestors 'self'",
  "form-action 'self'",
  'report-uri /api/csp-report',
  'report-to csp',
].join('; ');
function setSecurityHeaders(req, res) {
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  if (proto === 'https') res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), hid=(), bluetooth=(), midi=(), display-capture=(), accelerometer=(), gyroscope=(), magnetometer=(), browsing-topics=(), ambient-light-sensor=(), attribution-reporting=(), captured-surface-control=(), ch-ua-high-entropy-values=(), compute-pressure=(), encrypted-media=(), gamepad=(), identity-credentials-get=(), idle-detection=(), local-fonts=(), otp-credentials=(), picture-in-picture=(), private-state-token-issuance=(), private-state-token-redemption=(), speaker-selection=(), storage-access=(), window-management=(), xr-spatial-tracking=(), local-network=(), loopback-network=(), local-network-access=(), clipboard-read=(), deferred-fetch=(), deferred-fetch-minimal=(), on-device-speech-recognition=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Origin-Agent-Cluster', '?1');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('Content-Security-Policy-Report-Only', CSP_REPORT_ONLY);
  res.setHeader('Content-Security-Policy', CSP_MENEGAKKAN);
  const host = String(req.headers.host || '').trim().toLowerCase();
  if (proto === 'https' && /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+(:\d{1,5})?$/.test(host)) {
    res.setHeader('Reporting-Endpoints', 'csp="https://' + host + '/api/csp-report"');
  }
}

// Halaman login: satu berkas inline penuh (tanpa aset luar, jadi tidak ada
// rute publik tambahan selain /login sendiri). Ruang angkasa obsidian-emas
// sejalan terminal, watermark RGJPROJECT besar transparan di belakang,
// bintang ringan yang menghormati pengaturan gerak dikurangi di HP.
function loginPage(errorText, asal) {
  const errorHtml = errorText
    ? '<div class="error" role="alert">' + errorText + '</div>'
    : '';
  /* Kartu pratinjau tautan (Open Graph ogp.me + X Cards): tautan etalase
     yang sengaja dibagikan Restu ke WhatsApp/Telegram/Facebook/X tampil
     berjudul, berdeskripsi, dan bergambar, bukan telanjang. og:url dan
     og:image wajib URL absolut https, jadi hanya ditulis bila asal
     tervalidasi ketat di sendLogin (host dari header tidak pernah
     dipercaya mentah — pola regex yang sama dengan Reporting-Endpoints);
     tanpa asal, meta lain tetap berguna. Gambarnya tangkapan etalase
     1280x720 yang sudah publik di daftar-putih /merek, jadi crawler
     pratinjau bisa mengambilnya tanpa sesi. noindex di atas tidak
     berubah: situs tetap tidak terindeks, kartu hanya mempercantik
     tautan yang memang dibagikan. twitter:card satu-satunya tag X yang
     tidak jatuh ke og:; sisanya X baca dari og:. */
  const ogAbsolut = asal
    ? '<meta property="og:url" content="' + asal + '/login">\n'
      + '<meta property="og:image" content="' + asal + '/merek/tangkapan-login-wide-1280.png">\n'
      + '<meta property="og:image:type" content="image/png">\n'
      + '<meta property="og:image:width" content="1280">\n'
      + '<meta property="og:image:height" content="720">\n'
      + '<meta property="og:image:alt" content="Etalase Terminal XAU RGJPROJECT">\n'
    : '';
  return `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#000000">
<meta name="color-scheme" content="dark">
<meta name="robots" content="noindex, nofollow">
<meta name="description" content="Terminal XAU RGJPROJECT — harga emas dan kripto live, grafik, berita ekonomi, zona, dan jurnal dalam satu terminal profesional.">
<meta property="og:type" content="website">
<meta property="og:site_name" content="RGJPROJECT">
<meta property="og:locale" content="id_ID">
<meta property="og:title" content="RGJPROJECT · Terminal XAU">
<meta property="og:description" content="Harga emas dan kripto live, grafik, berita ekonomi, zona, dan jurnal dalam satu terminal profesional.">
${ogAbsolut}<meta name="twitter:card" content="summary_large_image">
<meta name="format-detection" content="telephone=no">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black">
<meta name="apple-mobile-web-app-title" content="RGJPROJECT">
<link rel="icon" type="image/png" sizes="64x64" href="/merek/favikon-orca-64.png"><link rel="apple-touch-icon" sizes="180x180" href="/merek/ikon-orca-180.png">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="preload" href="/merek/geist.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/merek/geist-mono.woff2" as="font" type="font/woff2" crossorigin>
<title>RGJPROJECT · Terminal XAU</title>
<style>
/* RAK 11h — FONT GEIST (pilihan Restu 11 Des 2026: "Font pakai yang
   mirip watcher"). Geist memang keluarga font yang dimuat watcher.guru
   (@font-face Geist-Variable di CSS publiknya, ditelusuri bukan ditebak);
   Geist Mono pasangan angka resminya. Berkas variabel terbuka OFL
   (merek/LISENSI-GEIST.txt) disajikan server kita sendiri dari /merek/
   daftar-putih — tanpa Google saat runtime, CSP font-src 'self' tetap.
   Latin saja (29+23 KB), berat 100-900 dalam satu berkas. */
@font-face{font-family:'Geist';font-style:normal;font-weight:100 900;font-display:swap;
src:url('/merek/geist.woff2') format('woff2');
unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}
@font-face{font-family:'Geist Mono';font-style:normal;font-weight:100 900;font-display:swap;
src:url('/merek/geist-mono.woff2') format('woff2');
unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}
/* Inflasi teks HP (MDN text-size-adjust, sama seperti terminal L877):
   kunci 100% agar teks login tidak membesar tak merata di lanskap;
   bukan none supaya cubit-zoom tetap jalan. */
html{-webkit-text-size-adjust:100%;text-size-adjust:100%}
/* Lapisan interaksi merek (MDN ::selection/caret-color/accent-color,
   sama seperti terminal L879): seleksi teks + kursor ketik halaman
   publik ini tidak lagi biru/putih bawaan browser. Hitam di atas emas
   #D6B25E kontras 10,39:1 (syarat MDN/WCAG >=4,5:1); caret/accent
   diwariskan dari :root, kursor input password pun emas. */
:root{accent-color:#D6B25E;caret-color:#D6B25E}
::selection{background:#D6B25E;color:#000000}
*{box-sizing:border-box;margin:0;padding:0}
:root{--gold:#D6B25E;--gold2:#D6B25E;--gold-deep:#D6B25E;--text:#FFFFFF;--muted:#AEAEB2;
--serif:'Geist',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;--sans:'Geist',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;
--mono:'Geist Mono',ui-monospace,'SF Mono',SFMono-Regular,Menlo,Consolas,monospace}
html,body{min-height:100%}
body{font-family:var(--sans);color:var(--text);overflow-x:hidden;
min-height:100vh;min-height:100svh;display:flex;align-items:center;justify-content:center;
padding:28px 18px calc(28px + env(safe-area-inset-bottom));
background:
radial-gradient(1100px 560px at 50% -12%,rgba(255,255,255,.16),transparent 62%),
radial-gradient(900px 700px at 88% 18%,rgba(44,44,46,.38),transparent 65%),
radial-gradient(800px 640px at 6% 88%,rgba(44,44,46,.30),transparent 65%),
radial-gradient(600px 420px at 50% 112%,rgba(255,255,255,.08),transparent 70%),
linear-gradient(180deg,#000000 0%,#000000 46%,#000000 100%)}
#stars{position:fixed;inset:0;width:100%;height:100%;pointer-events:none}
.watermark{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:0;
font-family:var(--serif);font-weight:700;font-size:clamp(54px,13.5vw,190px);letter-spacing:.08em;
white-space:nowrap;pointer-events:none;user-select:none;color:transparent;
-webkit-text-stroke:1.5px rgba(255,255,255,.32)}
.horizon{position:fixed;left:50%;bottom:-46vw;transform:translateX(-50%);width:130vw;height:60vw;
border-radius:50%;pointer-events:none;z-index:0;
background:radial-gradient(closest-side,rgba(28,28,30,.9) 78%,rgba(255,255,255,.35) 92%,transparent 100%);
box-shadow:0 -30px 120px rgba(255,255,255,.12)}
.card{position:relative;z-index:1;width:min(424px,100%);padding:38px 34px 30px;border-radius:12px;
background:linear-gradient(168deg,rgba(28,28,30,.80),rgba(0,0,0,.90) 58%,rgba(0,0,0,.94));
border:1px solid rgba(255,255,255,.36);
box-shadow:0 44px 110px rgba(0,0,0,.78),0 6px 26px rgba(0,0,0,.55),inset 0 1px 0 rgba(255,255,255,.14);
backdrop-filter:blur(20px) saturate(1.15);-webkit-backdrop-filter:blur(20px) saturate(1.15);overflow:hidden}
.card:before{content:"";position:absolute;inset:0 0 auto;height:2px;
background:linear-gradient(90deg,transparent,var(--gold-deep) 18%,var(--gold2) 50%,var(--gold-deep) 82%,transparent)}
.crest{display:flex;flex-direction:column;align-items:center;text-align:center;gap:0}
.ring{width:74px;height:74px;border-radius:50%;display:grid;place-items:center;position:relative;
font-family:var(--serif);font-size:25px;font-weight:700;letter-spacing:.04em;color:var(--gold2);
background:radial-gradient(circle at 34% 28%,rgba(214,178,94,.22),rgba(0,0,0,.95) 68%);
border:1px solid rgba(255,255,255,.75);
box-shadow:0 0 0 5px rgba(255,255,255,.08),0 0 44px rgba(255,255,255,.22),inset 0 1px 0 rgba(255,255,255,.3)}
.ring:after{content:"";position:absolute;inset:5px;border-radius:50%;border:1px solid rgba(255,255,255,.34)}
h1{font-family:var(--serif);font-size:27px;font-weight:700;letter-spacing:.24em;margin:20px 0 0 .24em;
background:linear-gradient(180deg,#D6B25E,var(--gold) 62%,var(--gold-deep));
-webkit-background-clip:text;background-clip:text;color:transparent}
.sub{margin-top:9px;font-size:10px;font-weight:800;letter-spacing:.34em;text-transform:uppercase;color:#D6B25E}
.rule{display:flex;align-items:center;gap:12px;margin:24px 4px 22px}
.rule:before,.rule:after{content:"";flex:1;height:1px;background:linear-gradient(90deg,transparent,rgba(255,255,255,.5))}
.rule:after{background:linear-gradient(90deg,rgba(255,255,255,.5),transparent)}
.rule span{width:6px;height:6px;transform:rotate(45deg);background:var(--gold);box-shadow:0 0 12px rgba(214,178,94,.9)}
.error{margin-bottom:16px;padding:12px 14px;border-radius:14px;font-size:13px;line-height:1.55;
color:#FF453A;background:rgba(255,69,58,.16);border:1px solid rgba(255,69,58,.45)}
label{display:block;font-size:10px;font-weight:800;letter-spacing:.22em;text-transform:uppercase;
color:#D6B25E;margin:0 2px 8px}
.field{position:relative;margin-bottom:16px}
input{width:100%;min-height:54px;padding:14px 16px;border-radius:9px;outline:none;
background:rgba(0,0,0,.82);color:var(--text);font-size:16px;font-family:var(--sans);
border:1px solid rgba(255,255,255,.28);box-shadow:inset 0 2px 10px rgba(0,0,0,.55);
transition:border-color .16s ease,box-shadow .16s ease}
input:focus{border-color:var(--gold);box-shadow:0 0 0 4px rgba(255,255,255,.15),inset 0 2px 10px rgba(0,0,0,.55)}
input::placeholder{color:#3A3A3C}
#password{padding-right:86px;font-family:var(--mono)}
.peek{position:absolute;right:6px;top:50%;transform:translateY(-50%);min-height:42px;padding:0 14px;
border:0;border-radius:11px;background:rgba(255,255,255,.10);color:var(--gold2);cursor:pointer;
font-size:10px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;font-family:var(--sans)}
.hint{font-size:11.5px;color:#AEAEB2;line-height:1.6;margin:-6px 2px 18px}
.enter{width:100%;min-height:56px;border:0;border-radius:9px;cursor:pointer;
font-family:var(--sans);font-size:13px;font-weight:900;letter-spacing:.26em;text-transform:uppercase;color:#000000;
background:linear-gradient(180deg,#D6B25E,#D6B25E);
box-shadow:0 16px 38px rgba(255,255,255,.26),inset 0 1px 0 rgba(255,255,255,.85),inset 0 -1px 0 rgba(214,178,94,.55);
transition:filter .16s ease,transform .16s ease}
.enter:hover{filter:brightness(1.07)}
.enter:active{transform:translateY(1px)}
.enter[disabled]{opacity:.65;cursor:wait}
.foot{margin-top:22px;text-align:center;font-size:11px;line-height:1.7;color:#AEAEB2}
.foot b{color:#D6B25E;font-weight:700}
.lock{display:inline-flex;align-items:center;gap:7px;margin-top:14px;padding:7px 13px;border-radius:7px;
border:1px solid rgba(255,255,255,.30);background:rgba(255,255,255,.07);
font-size:9.5px;font-weight:800;letter-spacing:.20em;text-transform:uppercase;color:#D6B25E}
.lock i{width:6px;height:6px;border-radius:50%;background:#30D158;box-shadow:0 0 10px rgba(48,209,88,.95)}
@media(max-width:480px){.card{padding:32px 22px 26px;border-radius:12px}h1{font-size:22px}
.watermark{font-size:17.5vw}.ring{width:66px;height:66px;font-size:22px}}
/* Poles RAK 01 (11 Des 2026): kedatangan halus, kilau emas, umpan
   balik tekan, HP sangat kecil/pendek. CSS saja — form, cookie,
   token, dan rem tebakan tidak disentuh. */
@keyframes kartuDatang{from{opacity:0;transform:translateY(14px) scale(.985)}to{opacity:1;transform:none}}
@keyframes kilauEmas{0%{background-position:200% 0}100%{background-position:-100% 0}}
.card{animation:kartuDatang .7s cubic-bezier(.23,1,.32,1) both;
box-shadow:0 40px 90px rgba(0,0,0,.62),0 8px 28px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.14),inset 0 0 0 1px rgba(255,255,255,.08)}
.card:before{background:linear-gradient(90deg,transparent,rgba(255,255,255,.85),#D6B25E,rgba(255,255,255,.85),transparent);background-size:220% 100%;animation:kilauEmas 7s linear infinite}
.ring{box-shadow:0 0 0 1px rgba(255,255,255,.35),0 10px 30px rgba(0,0,0,.5),0 0 34px rgba(255,255,255,.16),inset 0 1px 0 rgba(255,255,255,.25)}
input{transition:border-color .2s,box-shadow .2s,background .2s}
input:focus{box-shadow:0 0 0 3px rgba(255,255,255,.16),0 6px 18px rgba(0,0,0,.3)}
button[type=submit]{transition:transform .16s cubic-bezier(.23,1,.32,1),box-shadow .2s,filter .2s}
button[type=submit]:active{transform:scale(.97)}
.lock i{animation:kilauEmas 3s linear infinite}
@media(max-width:350px){.card{padding:26px 16px 22px}h1{font-size:19px;letter-spacing:.08em}.lock{letter-spacing:.1em;font-size:8.5px}}
@media(max-height:560px){.card{padding-top:22px}.ring{width:52px;height:52px;font-size:18px}.foot{margin-top:12px}}
@media(prefers-reduced-motion:reduce){.card,.card:before,.lock i{animation:none}}
/* RAK 22b — orca garis tegas pilihan Restu, rasio 1,48 */
.logo-orca-login{display:block;width:min(214px,68%);height:auto;margin:0 auto 6px}
.watermark{display:flex;flex-direction:column;align-items:center;gap:2vh;pointer-events:none}
.watermark img{width:min(76vw,820px);height:auto;opacity:.12}

/* RAK 11g — palet 7 Apple OLED pilihan Restu (merek/SUMBER-WARNA.md):
   hitam #000000, kartu #1C1C1E, isi #2C2C2E, garis #3A3A3C, teks
   #FFFFFF, redup #AEAEB2, paus #B0A0C0 sentuhan kecil, sampanye
   #D6B25E aksen, hijau sistem #30D158. Sesi/form/rem utuh. */
:root{--gold:#D6B25E;--gold2:#D6B25E;--gold-deep:#D6B25E;--text:#FFFFFF;--muted:#AEAEB2}
body{background:#000000;color:#FFFFFF}
.watermark{-webkit-text-stroke:1.5px rgba(255,255,255,.10)}
.watermark img{opacity:.10}
.horizon{background:radial-gradient(closest-side,#1C1C1E 78%,rgba(176,160,192,.28) 92%,transparent 100%);
box-shadow:0 -30px 120px rgba(176,160,192,.08)}
.card{background:#1C1C1E;border:1px solid #3A3A3C;
box-shadow:0 40px 90px rgba(0,0,0,.8);backdrop-filter:none;-webkit-backdrop-filter:none}
.card:before{background:linear-gradient(90deg,transparent,rgba(176,160,192,.8),#D6B25E,rgba(176,160,192,.8),transparent);background-size:220% 100%}
h1{background:none;-webkit-background-clip:initial;background-clip:initial;color:#FFFFFF}
.sub{color:#AEAEB2}
.rule span{background:#B0A0C0;box-shadow:none}
label{color:#AEAEB2}
input{background:#2C2C2E;color:#FFFFFF;border:1px solid #3A3A3C;box-shadow:none}
input:focus{border-color:#B0A0C0;box-shadow:0 0 0 3px rgba(176,160,192,.22)}
input::placeholder{color:#AEAEB2}
.peek{background:#3A3A3C;color:#FFFFFF}
.hint,.foot{color:#AEAEB2}.foot b{color:#FFFFFF}
.enter{background:#FFFFFF;color:#000000;box-shadow:none}
.lock{border:1px solid #3A3A3C;background:#2C2C2E;color:#AEAEB2}
.lock i{background:#30D158;box-shadow:0 0 8px rgba(48,209,88,.8)}
.error{color:#FF453A;background:rgba(255,69,58,.12);border:1px solid rgba(255,69,58,.5)}
.logo-orca-login{filter:none}

/* RAK 01b — KEAMANAN & FAQ SEBELUM LOGIN (11 Des 2026 malam, Restu:
   orang bisa baca agar tidak ragu, rinciannya lengkap). Terlipat
   bawaannya supaya login tetap utama; tiap butir <details> sendiri
   (tanpa JS tambahan), dibuka = penjelasan lengkap bahasa sederhana.
   Tanpa peta penyerang, tanpa sertifikasi/testimoni karangan. */
.login-info{margin-top:20px;border:1px solid #3A3A3C;border-radius:12px;background:#000000;text-align:left;overflow:hidden}
.login-info>summary,.faq-butir>summary{list-style:none;cursor:pointer;-webkit-tap-highlight-color:transparent}
.login-info>summary::-webkit-details-marker,.faq-butir>summary::-webkit-details-marker{display:none}
.login-info>summary{display:flex;align-items:center;justify-content:space-between;gap:12px;
min-height:54px;padding:12px 15px;font-size:13.5px;line-height:1.45;color:#AEAEB2;background:#2C2C2E}
.login-info>summary b{color:#FFFFFF;font-weight:700}
.login-info>summary .info-ikon{color:#D6B25E;font-size:16px;margin-right:7px}
.info-chev{flex:0 0 auto;width:28px;height:28px;display:grid;place-items:center;border:1px solid #3A3A3C;
border-radius:50%;color:#D6B25E;font-size:16px;line-height:1;transition:transform .2s ease}
.login-info[open]>summary .info-chev{transform:rotate(180deg)}
.login-info>summary:focus-visible,.faq-butir>summary:focus-visible{outline:2px solid #B0A0C0;outline-offset:-2px}
.info-isi{padding:16px 15px 17px;border-top:1px solid #3A3A3C}
.info-isi p{font-size:13.5px;line-height:1.68;color:#AEAEB2}
.info-isi p b,.info-isi li b{color:#FFFFFF;font-weight:650}
.info-pembuka{color:#FFFFFF!important}
.info-pita{display:flex;flex-wrap:wrap;gap:6px;margin:13px 0 4px}
.info-pita span{padding:6px 9px;border:1px solid #3A3A3C;border-radius:999px;background:#1C1C1E;
font-size:10.5px;font-weight:750;letter-spacing:.04em;color:#FFFFFF}
.info-pita i{font-style:normal;color:#30D158;margin-right:5px}
.info-awas{margin-top:14px;padding:13px 14px;border:1px solid rgba(255,159,10,.55);border-radius:10px;
background:rgba(255,159,10,.09)}
.info-awas b{display:block;color:#FF9F0A!important;font-size:12px;letter-spacing:.08em;text-transform:uppercase;margin-bottom:5px}
.info-judul{margin:20px 0 8px;font-size:10.5px;font-weight:850;letter-spacing:.24em;text-transform:uppercase;color:#D6B25E}
.faq-butir{border-top:1px solid #2C2C2E}
.faq-butir:last-of-type{border-bottom:1px solid #2C2C2E}
.faq-butir>summary{display:flex;align-items:center;justify-content:space-between;gap:12px;
min-height:50px;padding:11px 2px;font-size:14px;font-weight:650;line-height:1.45;color:#FFFFFF}
.faq-butir>summary:after{content:"+";flex:0 0 auto;color:#D6B25E;font-size:20px;font-weight:400;line-height:1}
.faq-butir[open]>summary:after{content:"−"}
.faq-jawab{padding:0 2px 16px}
.faq-jawab p+p{margin-top:9px}
.faq-jawab ul{margin:9px 0 0 18px}
.faq-jawab li{font-size:13.5px;line-height:1.68;color:#AEAEB2;padding-left:2px}
.faq-jawab li+li{margin-top:5px}
.faq-jawab li::marker{color:#B0A0C0}
.info-tutup{margin-top:16px;padding-top:14px;border-top:1px solid #2C2C2E;font-size:12.5px!important}
.login-disclaimer{margin:14px 8px 0;text-align:center;font-size:11px;line-height:1.6;color:#AEAEB2}
@media(max-width:350px){.info-isi{padding:14px 12px 15px}.login-info>summary{padding:11px 12px;font-size:13px}
.faq-butir>summary{font-size:13.5px}.info-isi p,.faq-jawab li{font-size:13px}}
@media(prefers-reduced-motion:reduce){.info-chev{transition:none}}

/* etalase-sebelum-login (13 Des 2026): halaman sebelum login jadi
   etalase panjang versi kita — hero gelap, gelombang ke bagian
   terang, aksen hijau hasil, menu pojok atas, muncul halus,
   angka statistik naik. Prinsip umum saja, bukan salinan situs
   mana pun. Lebar penuh layar, tanpa celah kiri-kanan, tanpa
   geser menyamping. Form/sesi/rem tidak disentuh. */
html,body{width:100%;max-width:100%;overflow-x:hidden}
body{display:block;padding:0}
.etalase-hero{position:relative;min-height:100svh;display:flex;flex-direction:column;
align-items:center;justify-content:center;width:100%;
padding:84px 18px 56px}
.etalase-hero .card{width:min(424px,100%)}
.menu-pojok{position:fixed;top:calc(10px + env(safe-area-inset-top));left:10px;right:10px;z-index:50;
display:flex;align-items:center;justify-content:space-between;gap:10px;pointer-events:none}
.menu-pojok>*{pointer-events:auto}
.menu-merek{display:flex;align-items:center;gap:7px;padding:5px 11px 5px 8px;border-radius:999px;
background:rgba(28,28,30,.72);border:1px solid #3A3A3C;backdrop-filter:blur(14px);
font-size:10.5px;font-weight:850;letter-spacing:.16em;color:#FFFFFF}
.menu-merek img{width:26px;height:auto;display:block}
.menu-tombol{min-height:42px;padding:0 15px;border-radius:999px;cursor:pointer;
background:rgba(28,28,30,.82);border:1px solid #3A3A3C;color:#FFFFFF;backdrop-filter:blur(14px);
font-family:var(--sans);font-size:12px;font-weight:850;letter-spacing:.18em;text-transform:uppercase;
display:inline-flex;align-items:center;gap:9px}
.menu-tombol i{display:block;width:16px;height:2px;background:#30D158;border-radius:2px;
box-shadow:0 -5px 0 #FFFFFF,0 5px 0 #FFFFFF}
.menu-panel{position:fixed;top:calc(62px + env(safe-area-inset-top));left:10px;z-index:51;
width:min(320px,calc(100vw - 20px));padding:10px;border-radius:16px;
background:rgba(28,28,30,.96);border:1px solid #3A3A3C;backdrop-filter:blur(18px);
box-shadow:0 30px 70px rgba(0,0,0,.65);opacity:0;visibility:hidden;transform:translateY(-10px) scale(.97);transform-origin:top left;
pointer-events:none;transition:opacity .22s ease,transform .22s ease,visibility 0s linear .22s}
.menu-panel.buka{opacity:1;visibility:visible;transform:none;pointer-events:auto;transition:opacity .22s ease,transform .22s ease}
.menu-panel a{display:flex;align-items:center;justify-content:space-between;gap:12px;
min-height:54px;padding:10px 14px;border-radius:11px;color:#FFFFFF;text-decoration:none;
font-size:15px;font-weight:700}
.menu-panel a small{display:block;font-size:11.5px;font-weight:500;color:#AEAEB2;margin-top:2px}
.menu-panel a:active,.menu-panel a:focus-visible{background:#2C2C2E;outline:none}
.menu-panel a span:last-child{color:#30D158;font-size:18px}
.menu-ikon{flex:0 0 auto;width:42px;height:42px;display:grid;place-items:center;border-radius:12px;
background:#2C2C2E;border:1px solid #3A3A3C;color:#30D158}
.menu-ikon svg{width:21px;height:21px;fill:none;stroke:currentColor;stroke-width:1.8;
stroke-linecap:round;stroke-linejoin:round}
.menu-teks{flex:1}
.menu-panel a{opacity:0;transform:translateX(-10px)}
.menu-panel.buka a{opacity:1;transform:none;transition:opacity .35s ease,transform .35s cubic-bezier(.23,1,.32,1),background .15s}
.menu-panel.buka a:nth-child(1){transition-delay:.03s}.menu-panel.buka a:nth-child(2){transition-delay:.08s}
.menu-panel.buka a:nth-child(3){transition-delay:.13s}.menu-panel.buka a:nth-child(4){transition-delay:.18s}
.menu-panel.buka a:nth-child(5){transition-delay:.23s}.menu-panel.buka a:nth-child(6){transition-delay:.28s}
.menu-tombol i{transition:transform .25s ease}
.menu-tombol[aria-expanded="true"] i{transform:rotate(90deg)}
@media(prefers-reduced-motion:reduce){.menu-panel a{opacity:1;transform:none}}
.gelombang{display:block;width:100%;height:64px;margin-bottom:-1px;position:relative;z-index:2;background:transparent}
.isyarat-gulir{position:relative;z-index:1;margin-top:26px;font-size:11px;font-weight:800;letter-spacing:.24em;text-transform:uppercase;color:#AEAEB2;text-align:center}
.isyarat-gulir b{display:block;font-size:20px;color:#30D158;letter-spacing:0;margin-top:4px}
.etalase-terang{position:relative;z-index:2;width:100%;background:#F5F5F7;color:#1C1C1E;
padding:18px 18px calc(56px + env(safe-area-inset-bottom))}
.etalase-dalam{width:min(880px,100%);margin:0 auto}
.etalase-terang h2{font-size:clamp(26px,6vw,40px);line-height:1.12;letter-spacing:-.01em;text-wrap:balance}
.etalase-terang .pengantar{margin-top:12px;font-size:16px;line-height:1.65;color:#48484A;max-width:640px}
.stat-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:12px;margin-top:28px}
@media(min-width:640px){.stat-grid{grid-template-columns:repeat(4,1fr)}}
.stat-kartu{background:#FFFFFF;border:1px solid #E3E3E8;border-radius:16px;padding:20px 16px;
box-shadow:0 10px 30px rgba(0,0,0,.06)}
.stat-angka{font-family:var(--mono);font-size:clamp(30px,7vw,42px);font-weight:800;color:#0B7A43;
font-variant-numeric:tabular-nums;line-height:1}
.stat-label{margin-top:8px;font-size:12px;font-weight:800;letter-spacing:.12em;
text-transform:uppercase;color:#6E6E73}
.stat-ket{margin-top:5px;font-size:13px;line-height:1.55;color:#48484A}
.fitur-grid{display:grid;gap:12px;margin-top:28px}
@media(min-width:640px){.fitur-grid{grid-template-columns:repeat(2,1fr)}}
.fitur-kartu{background:#FFFFFF;border:1px solid #E3E3E8;border-radius:16px;padding:22px 20px;
box-shadow:0 10px 30px rgba(0,0,0,.06)}
.fitur-kartu h3{font-size:18px;margin-bottom:8px}
.fitur-kartu h3 i{font-style:normal;color:#0B7A43;margin-right:8px}
.fitur-kartu p{font-size:14.5px;line-height:1.65;color:#48484A}
.etalase-jujur{margin-top:28px;padding:20px;border-radius:16px;background:#1C1C1E;color:#FFFFFF}
.etalase-jujur h3{font-size:18px;margin-bottom:8px}
.etalase-jujur p{font-size:14.5px;line-height:1.65;color:#AEAEB2}
.etalase-jujur b{color:#30D158}
.etalase-kaki{margin-top:30px;text-align:center;font-size:12.5px;line-height:1.7;color:#6E6E73}
/* Menu pojok wajib terasa beda tiap butir (keluhan Restu 13 Des
   02.57: diklik isinya sama saja): tiap tujuan seksi sendiri
   berjudul kicker, jarak napas, scroll-margin di bawah menu
   tetap, dan sorotan cincin hijau sesudah gulir tiba. */
#masuk,#etalaseHalaman{scroll-margin-top:70px}
.etalase-seksi{margin-top:44px;padding-top:34px;border-top:1px solid #E3E3E8}
.etalase-kicker{font-size:11px;font-weight:850;letter-spacing:.26em;text-transform:uppercase;color:#0B7A43;margin-bottom:10px}
.etalase-seksi h2{font-size:clamp(23px,5.4vw,34px)}
@keyframes sorotTujuan{0%{box-shadow:0 0 0 0 rgba(48,209,88,.0)}18%{box-shadow:0 0 0 3px rgba(48,209,88,.85),0 18px 44px rgba(11,122,67,.18)}100%{box-shadow:0 0 0 0 rgba(48,209,88,0)}}
.disorot{animation:sorotTujuan 1.7s ease;border-radius:16px}
#masuk.disorot{animation:none}
#masuk.disorot .card{animation:sorotTujuan 1.7s ease}
/* Pop-up Masuk/Daftar (Restu 13 Des 02.58): etalase utama bersih,
   jendela masuk/daftar muncul di atasnya saat tombol diklik.
   Form/sesi/rem sama persis, hanya wadahnya berpindah. */
.hero-panel{position:relative;z-index:1;width:min(560px,100%);text-align:center;padding:8px 4px}
.hero-panel .logo-orca-login{width:min(240px,72%)}
.hero-judul{font-size:clamp(34px,9vw,54px);font-weight:800;letter-spacing:.14em;line-height:1.05}
.hero-sub{margin-top:10px;font-size:11px;font-weight:850;letter-spacing:.34em;text-transform:uppercase;color:#30D158}
.hero-ket{margin:18px auto 0;max-width:460px;font-size:16px;line-height:1.65;color:#AEAEB2}
.hero-tombol{display:flex;gap:12px;justify-content:center;flex-wrap:wrap;margin-top:28px}
.hero-tombol button{min-height:56px;padding:0 30px;border-radius:999px;cursor:pointer;
font-family:var(--sans);font-size:13px;font-weight:900;letter-spacing:.2em;text-transform:uppercase}
.tombol-masuk{border:0;background:#30D158;color:#04150A;box-shadow:0 16px 38px rgba(48,209,88,.28)}
.tombol-daftar{border:1px solid #3A3A3C;background:rgba(28,28,30,.82);color:#FFFFFF;backdrop-filter:blur(14px)}
.hero-tombol button:active{transform:scale(.97)}
.jendela{position:fixed;inset:0;z-index:80;display:flex;align-items:flex-start;justify-content:center;
padding:calc(14px + env(safe-area-inset-top)) 14px calc(14px + env(safe-area-inset-bottom));
background:rgba(0,0,0,.72);backdrop-filter:blur(10px);opacity:0;visibility:hidden;
transition:opacity .24s ease,visibility 0s linear .24s;overflow-y:auto}
.jendela.buka{opacity:1;visibility:visible;transition:opacity .24s ease}
.jendela .card{width:min(424px,100%);max-height:100%;overflow-y:auto;transform:translateY(18px) scale(.97);
transition:transform .28s cubic-bezier(.23,1,.32,1)}
.jendela.buka .card{transform:none}
.jendela-tutup{position:absolute;top:12px;right:12px;width:42px;height:42px;border-radius:50%;
border:1px solid #3A3A3C;background:#2C2C2E;color:#FFFFFF;font-size:18px;cursor:pointer;z-index:2}
.tab-jendela{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:20px 0 18px;padding:5px;
border:1px solid #3A3A3C;border-radius:999px;background:#000000}
.tab-jendela button{min-height:46px;border:0;border-radius:999px;background:transparent;color:#AEAEB2;
font-family:var(--sans);font-size:12px;font-weight:900;letter-spacing:.2em;text-transform:uppercase;cursor:pointer}
.tab-jendela button.aktif{background:#30D158;color:#04150A}
.panel-daftar{display:none;text-align:left}
.panel-daftar.aktif{display:block}
.panel-daftar p{font-size:14.5px;line-height:1.65;color:#AEAEB2}
.panel-daftar b{color:#FFFFFF}
@media(prefers-reduced-motion:reduce){.jendela,.jendela .card{transition:none}}
/* Halaman sendiri-sendiri (Restu 13 Des 02.59): klik menu =
   halaman bergeser halus, isi beda tiap menu, angka bergerak
   tiap tiba di Fakta. */
.etalase-terang{overflow:hidden}
.etalase-track{display:flex;align-items:flex-start;transition:transform .62s cubic-bezier(.23,1,.32,1);will-change:transform}
.etalase-halaman{flex:0 0 100%;min-width:0;padding:6px 2px 10px}
.etalase-halaman.etalase-seksi{margin-top:0;padding-top:6px;border-top:0}
.etalase-titik{display:flex;gap:8px;justify-content:center;margin-top:30px}
.etalase-titik button{width:10px;height:10px;border-radius:999px;border:0;padding:0;background:#C7C7CC;cursor:pointer;transition:width .3s ease,background .3s ease}
.etalase-titik button.aktif{width:30px;background:#0B7A43}
@media(prefers-reduced-motion:reduce){.etalase-track{transition:none}}
.muncul{opacity:1}
html.gerak .muncul{opacity:0;transform:translateY(16px);
transition:opacity .65s ease,transform .65s cubic-bezier(.23,1,.32,1)}
html.gerak .muncul.terlihat{opacity:1;transform:none}
@media(prefers-reduced-motion:reduce){html.gerak .muncul{opacity:1;transform:none;transition:none}
.menu-panel{transition:none}}
/* Rasio zoom etalase (Restu 13 Des 03.01, tangkapan layar situs
   bot sewaan): judul sangat besar tebal, teks isi besar terbaca,
   kartu statistik angka raksasa pada zoom 100%, tetap tanpa
   celah kiri-kanan dan tanpa geser menyamping. Semua ukuran
   clamp berbasis vw supaya membesar mengikuti lebar HP tetapi
   tidak pernah melewati tepi; prinsip umum saja versi kita,
   menu halaman sendiri + pop-up 5bc5d8e tidak diubah. */
.etalase-hero{padding:96px 20px 60px}
.hero-panel{width:min(640px,100%)}
.hero-panel .logo-orca-login{width:min(280px,78%);max-width:100%}
.hero-judul{font-size:clamp(36px,12vw,80px);font-weight:850;letter-spacing:.05em;line-height:1.02}
.hero-sub{margin-top:14px;font-size:clamp(12px,3.4vw,15px);letter-spacing:.3em}
.hero-ket{margin-top:22px;max-width:560px;font-size:clamp(18px,5.2vw,23px);line-height:1.6;overflow-wrap:break-word}
.hero-tombol{gap:14px;margin-top:34px}
.hero-tombol button{min-height:60px;padding:0 36px;font-size:14px}
.lock{font-size:10.5px;padding:8px 15px}
.isyarat-gulir{margin-top:34px;font-size:12px}
.isyarat-gulir b{font-size:24px}
.menu-tombol{min-height:46px;padding:0 17px;font-size:13px}
.menu-merek{font-size:11.5px}
.menu-panel{width:min(340px,calc(100vw - 20px))}
.menu-panel a{min-height:60px;font-size:17px}
.menu-panel a small{font-size:13px;line-height:1.45}
.menu-ikon{width:46px;height:46px}
.gelombang{height:76px}
.etalase-terang{padding:26px 20px calc(64px + env(safe-area-inset-bottom))}
.etalase-kicker{font-size:12.5px;letter-spacing:.24em;margin-bottom:14px}
.etalase-terang h2,.etalase-seksi h2{font-size:clamp(34px,10vw,60px);line-height:1.08;letter-spacing:-.015em;font-weight:850}
.etalase-terang .pengantar{margin-top:18px;max-width:680px;font-size:clamp(18px,5vw,21px);line-height:1.6;overflow-wrap:break-word}
.stat-grid{gap:14px;margin-top:36px}
.stat-kartu{padding:28px 20px;border-radius:20px}
.stat-angka{font-size:clamp(46px,13.5vw,70px);font-weight:850;letter-spacing:-.02em}
.stat-label{margin-top:12px;font-size:13px}
.stat-ket{margin-top:7px;font-size:15px;line-height:1.55}
.fitur-grid{gap:14px;margin-top:36px}
.fitur-kartu{padding:28px 24px;border-radius:20px}
.fitur-kartu h3{font-size:22px;margin-bottom:10px}
.fitur-kartu p{font-size:16.5px;line-height:1.65;overflow-wrap:break-word}
.etalase-jujur{margin-top:36px;padding:28px 24px;border-radius:20px}
.etalase-jujur h3{font-size:22px;margin-bottom:10px}
.etalase-jujur p{font-size:16.5px;line-height:1.65}
.etalase-titik{margin-top:38px}
.etalase-titik button{width:12px;height:12px}
.etalase-titik button.aktif{width:34px}
.etalase-kaki{margin-top:36px;font-size:14px;line-height:1.75}
/* Autofill tema gelap (13 Des 2026 13.12 WIB, Chrome for
   Developers + MDN :autofill): nama/sandi tersimpan yang diisi
   otomatis peramban dicat kuning/biru muda !important oleh
   stylesheet bawaan — kotak terang asing di login gelap.
   Dicat ulang box-shadow inset 100vmax sewarna input #2C2C2E,
   teks -webkit-text-fill-color putih, kursor hijau; cincin
   inset 2px hijau etalase = penanda bukan-warna bahwa kolom
   terisi otomatis (syarat panduan Chrome). Varian :focus
   mengulang cincin fokus lama karena aturan ini menggantikan
   box-shadow. Form/sesi/rem tebakan tidak disentuh. */
input:is(:autofill,:-webkit-autofill){box-shadow:inset 0 0 0 2px rgba(48,209,88,.55),inset 0 0 0 100vmax #2C2C2E;
-webkit-text-fill-color:#FFFFFF;caret-color:#30D158}
input:is(:autofill,:-webkit-autofill):focus{border-color:#30D158;
box-shadow:0 0 0 3px rgba(48,209,88,.22),inset 0 0 0 2px rgba(48,209,88,.55),inset 0 0 0 100vmax #2C2C2E}
</style>
</head>
<body>
<nav class="menu-pojok" aria-label="Menu halaman utama">
  <button class="menu-tombol" type="button" id="menuPojokTombol" aria-expanded="false" aria-controls="menuPojokPanel"><i aria-hidden="true"></i>Menu</button>
  <span class="menu-merek"><img src="/merek/logo-orca-560.webp" alt="" decoding="async">RGJPROJECT</span>
</nav>
<div class="menu-panel" id="menuPojokPanel" role="menu">
  <a href="#masuk"><span class="menu-ikon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><path d="m10 17 5-5-5-5"/><path d="M15 12H3"/></svg></span><span class="menu-teks">Masuk Terminal<small>Pintu masuk pemilik &amp; tamu undangan</small></span><span aria-hidden="true">›</span></a>
  <a href="#isiTerminal"><span class="menu-ikon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M3 3v18h18"/><path d="m7 14 4-4 3 3 5-6"/></svg></span><span class="menu-teks">Isi Terminal<small>Grafik, zona, berita, dan jurnal dalam satu tempat</small></span><span aria-hidden="true">›</span></a>
  <a href="#faktaTerminal"><span class="menu-ikon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 20V10"/><path d="M10 20V4"/><path d="M16 20v-8"/><path d="M22 20H2"/></svg></span><span class="menu-teks">Fakta Terminal<small>Angka nyata isi terminal, bukan janji hasil</small></span><span aria-hidden="true">›</span></a>
  <a href="#fiturTerminal"><span class="menu-ikon" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg></span><span class="menu-teks">Fitur Utama<small>Alat baca pasar yang tersedia sesudah masuk</small></span><span aria-hidden="true">›</span></a>
  <a href="#keamananFaq"><span class="menu-ikon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 3l7 3v5c0 5-3.5 8-7 10-3.5-2-7-5-7-10V6z"/><path d="m9 12 2 2 4-4"/></svg></span><span class="menu-teks">Keamanan &amp; FAQ<small>Batas jujur terminal dan yang tidak pernah kami minta</small></span><span aria-hidden="true">›</span></a>
  <a href="/undangan/daftar"><span class="menu-ikon" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg></span><span class="menu-teks">Kode Undangan<small>Punya kode? Buat akun tamu dengan sandimu sendiri</small></span><span aria-hidden="true">›</span></a>
</div>
<section class="etalase-hero" id="masuk">
<canvas id="stars" aria-hidden="true"></canvas>
<div class="watermark" aria-hidden="true"><img src="/merek/watermark-orca-640.webp" alt="" decoding="async" fetchpriority="low"><span>RGJPROJECT</span></div>
<div class="horizon" aria-hidden="true"></div>
<div class="hero-panel">
  <img class="logo-orca-login" src="/merek/logo-orca-560.webp" alt="Logo orca RGJPROJECT" width="240" height="162" decoding="async" fetchpriority="high">
  <div class="hero-judul">RGJPROJECT</div>
  <div class="hero-sub">Terminal XAU · Akses Pribadi</div>
  <p class="hero-ket">Harga emas dan kripto langsung, grafik dan zona, berita ekonomi, likuidasi, dan jurnal — satu terminal profesional dari HP, data nyata berlabel jujur.</p>
  <div class="hero-tombol">
    <button class="tombol-masuk" type="button" data-jendela="masuk">Masuk</button>
    <button class="tombol-daftar" type="button" data-jendela="daftar">Daftar</button>
  </div>
  <br><span class="lock"><i></i>Sambungan terenkripsi</span>
</div>
<p class="isyarat-gulir">Gulir ke bawah<b aria-hidden="true">⌄</b></p>
</section>
<div class="jendela${errorText ? ' buka' : ''}" id="jendelaMasuk" role="dialog" aria-modal="true" aria-label="Masuk atau daftar" aria-hidden="${errorText ? 'false' : 'true'}">
<main class="card">
  <button class="jendela-tutup" type="button" id="jendelaTutup" aria-label="Tutup jendela">×</button>
  <div class="crest">
    <img class="logo-orca-login" src="/merek/logo-orca-560.webp" alt="Logo orca RGJPROJECT" width="214" height="144" decoding="async">
    <h1>RGJPROJECT</h1>
    <div class="sub">Terminal XAU · Akses Pribadi</div>
  </div>
  <div class="tab-jendela" role="tablist" aria-label="Masuk atau daftar">
    <button type="button" id="tabMasuk" class="aktif" role="tab" aria-selected="true">Masuk</button>
    <button type="button" id="tabDaftar" role="tab" aria-selected="false">Daftar</button>
  </div>
  <div id="panelMasuk">
  ${errorHtml}
  <form method="post" action="/login" id="loginForm">
    <label for="username">Nama pengguna</label>
    <div class="field"><input id="username" name="username" type="text" value="restu" autocomplete="username" autocapitalize="none" spellcheck="false"></div>
    <label for="password">Kata sandi</label>
    <div class="field">
      <input id="password" name="password" type="password" autocomplete="current-password" required placeholder="Kata sandi terminal">
      <button class="peek" type="button" id="peek" aria-label="Tampilkan kata sandi" aria-pressed="false" aria-controls="password">Lihat</button>
    </div>
    <p class="hint">Pemilik cukup kata sandinya. Teman undangan: pakai nama dan kata sandi yang kamu buat sendiri.</p>
    <button class="enter" type="submit" id="enter">Masuk Terminal</button>
  </form>
  <div class="foot">
    Sekali masuk, sesi <b>pemilik 30 hari · tamu 7 hari</b> di perangkat ini.<br>
    Bisa keluar kapan pun dari dalam terminal.
    <br><span class="lock"><i></i>Sambungan terenkripsi</span>
  </div>
  </div>
  <div class="panel-daftar" id="panelDaftar">
    <p><b>Aksesnya undangan.</b> Punya kode undangan dari pemilik? Buat akun tamu dengan nama dan kata sandimu sendiri — pemilik tidak pernah tahu kata sandimu, dan tidak ada yang meminta kata sandi bursa, OTP, atau kunci dompet.</p>
    <a href="/undangan/daftar" style="display:flex;min-height:56px;align-items:center;justify-content:center;margin-top:16px;border-radius:999px;background:#30D158;color:#04150A;font-weight:900;letter-spacing:.14em;text-transform:uppercase;font-size:12px;text-decoration:none">Punya kode? Buat akun</a>
    <p style="margin-top:14px">Belum punya kode? Minta ke pemilik terminal lewat jalur yang kamu kenal. Tidak ada pendaftaran bebas dan tidak ada pembayaran di website ini.</p>
  </div>
  <details class="login-info" id="loginInfo">
    <summary><span><span class="info-ikon" aria-hidden="true">⛨</span>Baru? <b>Keamanan &amp; FAQ</b></span><span class="info-chev" aria-hidden="true">⌄</span></summary>
    <div class="info-isi">
      <p class="info-pembuka"><b>RGJPROJECT adalah terminal data dan analisis</b> untuk emas (XAU) dan kripto: harga yang bergerak langsung, grafik, berita ekonomi, likuidasi, zona harga, jurnal, simulasi posisi, dan tim agen yang menjelaskan data dengan bahasa sederhana.</p>
      <div class="info-pita" aria-label="Batas terminal"><span><i>✓</i>Bukan bursa</span><span><i>✓</i>Tanpa dompet</span><span><i>✓</i>Tanpa trading otomatis</span><span><i>✓</i>Sumber harga berlabel</span></div>
      <div class="info-awas"><b>Yang tidak pernah kami minta</b><p>Kata sandi bursa, seed phrase, kunci pribadi dompet, kode OTP, kunci API yang bisa trading atau menarik dana, dan uang untuk ditradingkan. Siapa pun yang memintanya atas nama RGJPROJECT adalah penipu — berhenti dan jangan berikan apa pun.</p></div>

      <div class="info-judul">Keamanan &amp; batasnya</div>

      <details class="faq-butir"><summary>Ini apa, dan untuk siapa?</summary><div class="faq-jawab">
        <p>Ini ruang kerja trader dalam satu website, supaya harga emas dan kripto, grafik, berita besar, kalender ekonomi, likuidasi, catatan posisi, dan penjelasan AI tidak tersebar di banyak aplikasi. Dibuat untuk trader yang bekerja dari HP, termasuk pemula yang belum hafal istilah pasar.</p>
        <p>Terminal ini <b>alat bantu membaca data, bukan bursa dan bukan jaminan profit</b>. Ia tidak tahu masa depan, tidak bisa memastikan harga akan naik atau turun, dan keputusan membuka atau menutup posisi sungguhan selalu tetap di tanganmu di bursa pilihanmu sendiri. Analisis di dalam menunjukkan zona, skenario, dan risikonya — termasuk keadaan yang membatalkan skenario itu — bukan perintah yang wajib diikuti.</p>
      </div></details>

      <details class="faq-butir"><summary>Bisakah terminal ini trading atau menarik danaku?</summary><div class="faq-jawab">
        <p><b>Tidak bisa.</b> Terminal ini tidak tersambung ke akun bursa atau dompetmu, tidak memegang saldo, tidak menerima setoran, dan tidak punya tombol yang mengirim order sungguhan. Tidak ada dana yang bergerak dari website ini.</p>
        <p>Halaman Posisi hanya dua hal: <b>simulasi</b> dengan harga nyata tetapi uang mainan, dan <b>catatan manual</b> posisi yang sudah kamu buka sendiri di bursa. Tombol Enter di simulasi mengunci Harga Masuk untuk dihitung untung-ruginya — bukan membuka posisi di bursa mana pun.</p>
      </div></details>

      <details class="faq-butir"><summary>Bagaimana login dan sesiku dijaga?</summary><div class="faq-jawab">
        <ul>
          <li>Aksesnya undangan dan terkunci kata sandi. <b>Pemilik dan tamu perannya terpisah di server</b>: tamu hanya membaca dan tidak pernah bisa melihat posisi pribadi pemilik.</li>
          <li>Sesi pemilik bertahan 30 hari dan tamu 7 hari, hanya di peramban yang dipakai masuk. Tombol Keluar di dalam terminal mengakhirinya, dan mengganti kata sandi tamu menggugurkan sesi tamu lama.</li>
          <li>Percobaan masuk yang salah berulang <b>direm</b>, jalur server punya batas laju, dan permintaan yang bentuknya tidak wajar ditolak.</li>
          <li>Di alamat resmi, sambungannya terenkripsi (HTTPS), dan server mengirim pagar keamanan peramban.</li>
        </ul>
        <p>Rincian teknis pagarnya sengaja tidak dipajang di sini supaya tidak menjadi peta untuk penyerang. Bagianmu tetap penting: periksa alamat situs sebelum memasukkan kata sandi, jangan memakai kata sandi yang sama dengan akun lain, dan keluar dari terminal bila HP dipinjam orang.</p>
      </div></details>

      <details class="faq-butir"><summary>Data dan posisiku disimpan di mana?</summary><div class="faq-jawab">
        <p>Simulasi, catatan posisi, jurnal, zona harga, gambar grafik, kata kunci berita, dan pengaturanmu tersimpan <b>di peramban HP ini</b>, bukan sebagai akun atau catatan permanen di server. Karena itu tamu di HP lain tidak melihat isianmu, dan kamu tidak melihat isian mereka.</p>
        <p>Konsekuensinya jujur: ganti HP, ganti peramban, atau menghapus data peramban berarti catatan lokal itu mulai dari kosong. Satu pengecualian yang perlu kamu tahu: bila kamu sendiri meminta Tanya AI membahas posisimu, angka posisi yang sedang dibahas dikirim sesaat ke server terminal untuk dihitung dan dijawab; server tidak menyimpannya sebagai posisimu. Jangan pernah mengetik kata sandi, seed phrase, atau kunci apa pun ke kotak AI.</p>
      </div></details>

      <details class="faq-butir"><summary>Seberapa aman website ini?</summary><div class="faq-jawab">
        <p>Jawaban jujurnya: <b>tidak ada website yang mustahil ditembus</b>, dan kami tidak akan mengklaim begitu. Kami juga tidak memajang sertifikasi, jumlah pengguna, atau testimoni karangan untuk membuatmu merasa aman.</p>
        <p>Yang benar-benar dilakukan: permukaan serangan dibuat sekecil mungkin, tidak ada dompet dan saldo yang bisa dikuras dari sini, situs sendiri diuji bobol dan celah yang ketemu ditutup, tebakan kata sandi direm, dan data pribadi pengguna kebanyakan tidak pernah meninggalkan HP-nya. Keamanan HP, kata sandi, dan kewaspadaanmu sendiri tetap separuh pagarnya.</p>
      </div></details>

      <div class="info-judul">Pertanyaan yang sering muncul</div>

      <details class="faq-butir"><summary>Harganya dari mana? Nyata atau karangan?</summary><div class="faq-jawab">
        <ul>
          <li><b>Emas XAU:</b> umpan harga langsung lewat server terminal, lengkap Bid, Ask, spread, dan umur datanya.</li>
          <li><b>BTC, ETH, SOL, DOGE, HYPE:</b> data perpetual OKX; untuk PnL dipakai mark price resminya bila tersedia.</li>
          <li><b>EVAA:</b> data perpetual Gate.io.</li>
          <li><b>Halaman Tekanan Pasar:</b> harga utama tetap OKX/Gate di atas; perbandingan funding, open interest, long/short, dan tembok ordernya juga membaca API publik resmi Bitget, Hyperliquid, dan Deribit (BTC/ETH/SOL), Binance/Bybit dibaca langsung hanya bila server terminal boleh menjangkaunya; karena jalur langsungnya ditolak wilayah server, open interest, funding, dan long/short-nya diambil tangan kedua dari sumber cadangan dan kartunya berlabel <b>via sumber cadangan</b> — tanpa mark price dan tembok order, karena sumber itu memang tidak menerbitkannya, dan funding-nya tidak ikut rata-rata gabungan karena interval bayarnya tidak diterbitkan. Blokir bursa tidak dikelilingi dan yang kosong tidak ditambal angka karangan.</li>
          <li><b>Berita, kalender, likuidasi, dan pelacak:</b> sumbernya tertulis di panelnya masing-masing, termasuk cakupan dan waktu datanya.</li>
        </ul>
        <p>Harga tidak dikarang di antara tick. Bila sumber tersendat, angka terakhir dipertahankan dengan tanda <b>BASI</b> dan umurnya, bukan dipoles seolah-olah segar. Skor dampak berita dan angka berjalan tertentu adalah olahan atau perkiraan terminal — dasarnya ditulis di tempatnya, bukan disamarkan sebagai angka resmi.</p>
      </div></details>

      <details class="faq-butir"><summary>Kenapa harganya bisa beda tipis dari bursaku?</summary><div class="faq-jawab">
        <p>Karena tiap broker dan bursa punya buku order sendiri. Emas di sini harga MT5 penyedia umpan terminal, bukan harga eksekusi akunmu; kripto di sini dari OKX atau Gate, sedangkan posisimu mungkin di bursa lain. Selisih kecil juga datang dari <b>Bid/Ask dan spread</b>, mark price versus harga terakhir, dan detik data tiba.</p>
        <p>Untuk membaca arah, zona, dan perkiraan PnL, selisih tipis itu biasanya tidak mengubah cerita. Tetapi untuk harga likuidasi, TP/SL yang sangat mepet, dan keputusan akhir, <b>angka di bursamu sendiri yang menang</b>. Bila selisihnya besar atau harganya berhenti, periksa tanda sumber dan umur data dulu — jangan entry dari harga BASI.</p>
      </div></details>

      <details class="faq-butir"><summary>PnL di halaman Posisi sama persis dengan bursa?</summary><div class="faq-jawab">
        <p>Hitungan dasarnya sungguhan dan bergerak mengikuti harga nyata: arah Long/Short, Harga Masuk, margin, leverage, jumlah, TP/SL, PnL, dan ROI dihitung dari angka yang kamu isi. Margin bisa mulai 0,01 USDT dan koma harga mengikuti koinnya, jadi posisi kecil dan koin murah tidak dibulatkan menjadi nol.</p>
        <p>Yang membuatnya <b>perkiraan, bukan salinan bursa</b>: biaya buka-tutup ditaksir ±0,05% sekali jalan dari nilai posisi, funding berkala belum dipotong, harga likuidasi perkiraan kasar, dan tiap bursa punya minimum order, margin pemeliharaan, serta aturan cross/isolated sendiri. Pakai terminal untuk memantau dan memahami posisimu; cocokkan angka penentu di bursa sebelum bertindak.</p>
      </div></details>

      <details class="faq-butir"><summary>Aku pemula. Mulai dari mana?</summary><div class="faq-jawab">
        <p>Sesudah masuk, tamu baru disambut <b>tur pemula</b> yang menunjuk harga, grafik, ganti koin, halaman Posisi, berita, likuidasi, dan Tanya AI satu-satu. Tur itu bisa dilewati dan dibuka lagi dari menu. Di halaman mana pun ada tombol <b>Jelaskan</b> yang menerangkan halaman itu dengan bahasa awam.</p>
        <p>Urutan yang tenang: kenali Bid, Ask, dan tanda BASI; lihat grafik tanpa merasa harus entry; periksa berita besar berikutnya; lalu berlatih di simulasi dengan leverage kecil dan catat alasannya di jurnal. Bila sudah punya posisi di bursa, pemandu Posisi Saya bertanya satu pertanyaan per layar, lengkap contoh letak angkanya dan tombol “aku tidak tahu” — tanpa kunci API.</p>
      </div></details>

      <details class="faq-butir"><summary>Leverage sampai 250x itu aman?</summary><div class="faq-jawab">
        <p><b>Tidak ada leverage yang aman dengan sendirinya.</b> Batas 250x disediakan supaya simulasi dan catatan bisa mengikuti pilihan yang memang ada di sebagian bursa, bukan sebagai anjuran memakainya. Banyak koin dan bursa juga tidak menawarkan setinggi itu.</p>
        <p>Hitungannya keras: leverage mengalikan untung dan rugi sama besar. Di 250x, gerak berlawanan sekitar 0,4% saja sudah setara seluruh margin sebelum biaya, dan likuidasi datang lebih dulu; biaya buka-tutup yang kelihatan kecil pun bisa memakan sekitar seperempat margin. Sumbu candle, spread, dan berita besar cukup untuk menghabiskannya. Terminal memperingatkan leverage liar dan jarak likuidasinya, tetapi peringatan tidak bisa menyelamatkan posisi yang ukurannya memang terlalu besar.</p>
      </div></details>

      <details class="faq-butir"><summary>Tanya AI itu siapa? Bisa dipercaya begitu saja?</summary><div class="faq-jawab">
        <p>Itu <b>tim agen analisis terminal ini sendiri</b> — emas, berita dan ekonomi, kripto, risiko dan posisi, penjaga data, dan koordinatornya. Bukan manusia yang bersembunyi di belakang layar, dan bukan dukun harga. Mereka membaca data terminal dan sumber tetap yang tertulis, lalu menunjukkan data yang dipakai.</p>
        <p>Jawabannya penjelasan dan skenario, bukan ramalan pasti atau perintah entry. Data bisa terlambat, berita bisa membalikkan pasar, dan analisis yang rapi tetap bisa salah. Gunakan AI untuk memahami keadaan dan memeriksa risiko, lalu periksa sendiri harga, sumber, dan umur datanya sebelum memutuskan.</p>
      </div></details>

      <details class="faq-butir"><summary>Lupa kata sandi, atau ingin mengundang teman?</summary><div class="faq-jawab">
        <p>Tidak ada pendaftaran bebas dan tidak ada tombol reset lewat email di website ini. Bila lupa kata sandi, <b>hubungi pemilik terminal langsung</b> lewat jalur yang memang kamu kenal. Pemilik tidak akan memintamu mengirim kata sandi bursa, OTP, atau kunci dompet untuk membantumu masuk.</p>
        <p>Teman yang diundang memakai <b>kata sandi tamu terpisah</b>, bukan kata sandi pemilik. Saat ini kata sandi tamu masih bersama untuk tamu undangan, belum akun per orang; catatan tiap tamu tetap terpisah di HP masing-masing. Bila kata sandi tamu bocor, pemilik menggantinya dan sesi tamu lama gugur. Tidak ada pembayaran atau setoran di dalam website ini.</p>
      </div></details>

      <p class="info-tutup"><b>Kalau masih ragu, itu sehat.</b> Baca dulu, tanyakan ke pemilik, dan jangan masukkan kata sandi di alamat yang tidak kamu kenali. Terminal yang jujur tidak perlu membuatmu buru-buru.</p>
    </div>
  </details>
  <p class="login-disclaimer">Ini bukan saran investasi, harap lakukan riset sendiri.</p>
</main>
</div>
<svg class="gelombang" viewBox="0 0 1440 64" preserveAspectRatio="none" aria-hidden="true"><path d="M0,64 L0,34 C240,64 480,4 720,26 C960,48 1200,10 1440,38 L1440,64 Z" fill="#F5F5F7"/></svg>
<section class="etalase-terang" id="etalaseHalaman">
 <div class="etalase-dalam">
 <div class="etalase-track" id="etalaseTrack">
  <div class="etalase-halaman" id="isiTerminal">
  <p class="etalase-kicker muncul">Isi Terminal</p>
  <h2 class="muncul">Satu terminal untuk membaca pasar, bukan menebaknya.</h2>
  <p class="pengantar muncul">Harga emas dan kripto yang bergerak langsung, grafik dengan zona, berita ekonomi, likuidasi, dan jurnal — data nyata berlabel sumber dan umur, dalam satu guliran dari HP.</p>
  <div class="fitur-grid">
    <article class="fitur-kartu muncul"><h3><i>◆</i>Harga langsung</h3><p>Bid, Ask, spread, dan umur data selalu terlihat. Basi ditandai BASI, bukan dipoles.</p></article>
    <article class="fitur-kartu muncul"><h3><i>◆</i>Semua alat satu tempat</h3><p>Grafik, berita, kalender, likuidasi, tekanan pasar, halving, utang AS, jurnal, dan simulasi.</p></article>
  </div>
  </div>
  <div class="etalase-halaman etalase-seksi" id="faktaTerminal">
  <p class="etalase-kicker muncul">Fakta Terminal</p>
  <h2 class="muncul">Angka nyata isinya, bukan janji hasil.</h2>
  <div class="stat-grid">
    <div class="stat-kartu muncul"><div class="stat-angka" data-angka="7">7</div><div class="stat-label">Simbol hidup</div><p class="stat-ket">XAU/USD plus BTC, ETH, SOL, DOGE, HYPE, EVAA.</p></div>
    <div class="stat-kartu muncul"><div class="stat-angka" data-angka="4">4</div><div class="stat-label">Timeframe grafik</div><p class="stat-ket">M1, M5, M15, dan H1 dengan EMA dan zona.</p></div>
    <div class="stat-kartu muncul"><div class="stat-angka" data-angka="5">5</div><div class="stat-label">Menu utama</div><p class="stat-ket">Beranda, Futures, Analisis, Kalender, Jurnal.</p></div>
    <div class="stat-kartu muncul"><div class="stat-angka" data-angka="30">30</div><div class="stat-label">Hari sesi pemilik</div><p class="stat-ket">Sekali masuk, tidak login berulang tiap hari.</p></div>
  </div>
  </div>
  <div class="etalase-halaman etalase-seksi" id="fiturTerminal">
  <p class="etalase-kicker muncul">Fitur Utama</p>
  <h2 class="muncul">Alat baca pasar sesudah masuk.</h2>
  <div class="fitur-grid">
    <article class="fitur-kartu muncul"><h3><i>◆</i>Grafik &amp; zona</h3><p>Candle nyata, EMA9/EMA21, support-resisten, alat gambar, dan analisis dua sisi dengan pemicu serta pembatalnya — bukan label siap beli atau jual.</p></article>
    <article class="fitur-kartu muncul"><h3><i>◆</i>Berita &amp; kalender</h3><p>Rilis ekonomi berdampak besar dengan peringatan waspada, feed berita hidup, dan wawasan pasar yang sumbernya tertulis.</p></article>
    <article class="fitur-kartu muncul"><h3><i>◆</i>Tekanan &amp; likuidasi</h3><p>Open interest, funding, long/short, dan likuidasi antar-bursa — cakupan dan label sumbernya jujur, yang kosong tidak dikarang.</p></article>
    <article class="fitur-kartu muncul"><h3><i>◆</i>Jurnal &amp; simulasi</h3><p>Catat posisi dan alasanmu, berlatih di simulasi harga nyata uang mainan, dan minta penjelasan bahasa sederhana kapan pun.</p></article>
  </div>
  </div>
  <div class="etalase-halaman etalase-seksi" id="keamananFaq">
  <p class="etalase-kicker muncul">Keamanan &amp; FAQ</p>
  <h2 class="muncul">Batas jujurnya, sejak halaman pertama.</h2>
  <div class="etalase-jujur muncul">
    <h3>Jujur sejak halaman pertama</h3>
    <p>Terminal ini <b>bukan bursa</b>, tidak memegang dana, tidak trading otomatis, dan <b>tidak menjanjikan profit</b>. Data basi ditandai BASI, bukan dipoles seolah segar. Rincian keamanan dan FAQ ada di kotak terlipat pada kartu masuk di atas.</p>
  </div>
  </div>
 </div>
  <div class="etalase-titik" id="etalaseTitik" aria-label="Halaman etalase">
    <button type="button" class="aktif" data-halaman="isiTerminal" aria-label="Halaman Isi Terminal"></button>
    <button type="button" data-halaman="faktaTerminal" aria-label="Halaman Fakta Terminal"></button>
    <button type="button" data-halaman="fiturTerminal" aria-label="Halaman Fitur Utama"></button>
    <button type="button" data-halaman="keamananFaq" aria-label="Halaman Keamanan dan FAQ"></button>
  </div>
  <p class="etalase-kaki">RGJPROJECT · Terminal XAU<br>Ini bukan saran investasi, harap lakukan riset sendiri.</p>
 </div>
</section>
<script>
(function(){
  var pw=document.getElementById('password'),peek=document.getElementById('peek');
  /* Kata sandi yang dibuka tidak boleh tetap terlihat sesudah kirim
     atau tab disembunyikan (pola tombol tampil/sembunyi yang aman);
     tanpa timer paksa supaya tidak berubah di tengah mengetik. */
  function sembunyikanSandi(){
    if(pw.type!=='text')return;
    pw.type='password';peek.textContent='Lihat';
    peek.setAttribute('aria-label','Tampilkan kata sandi');
    peek.setAttribute('aria-pressed','false');
  }
  peek.addEventListener('click',function(){
    var show=pw.type==='password';
    pw.type=show?'text':'password';
    peek.textContent=show?'Sembunyi':'Lihat';
    peek.setAttribute('aria-label',show?'Sembunyikan kata sandi':'Tampilkan kata sandi');
    peek.setAttribute('aria-pressed',show?'true':'false');
    pw.focus();
  });
  document.addEventListener('visibilitychange',function(){
    if(document.hidden)sembunyikanSandi();
  });
  window.addEventListener('pagehide',sembunyikanSandi);
  document.getElementById('loginForm').addEventListener('submit',function(){
    sembunyikanSandi();
    var b=document.getElementById('enter');b.disabled=true;b.textContent='Memeriksa…';
  });
  var c=document.getElementById('stars'),x=c.getContext('2d'),stars=[],W=0,H=0;
  var reduced=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function size(){
    var d=Math.min(2,window.devicePixelRatio||1);
    W=window.innerWidth;H=window.innerHeight;
    c.width=W*d;c.height=H*d;x.setTransform(d,0,0,d,0,0);
    stars=[];
    var n=Math.min(260,Math.round(W*H/6200));
    for(var i=0;i<n;i++)stars.push({x:Math.random()*W,y:Math.random()*H,r:.5+Math.random()*1.35,
      a:.25+Math.random()*.75,p:Math.random()*6.283,s:.4+Math.random()*1.1,g:Math.random()<.16});
  }
  function draw(t){
    x.clearRect(0,0,W,H);
    for(var i=0;i<stars.length;i++){var s=stars[i];
      var a=s.a*(reduced?1:(.72+.28*Math.sin(t/1400*s.s+s.p)));
      x.beginPath();x.arc(s.x,s.y,s.r,0,6.283);
      x.fillStyle=s.g?'rgba(232,210,158,'+a+')':'rgba(205,216,255,'+a+')';x.fill();}
  }
  size();draw(0);
  var lastW=window.innerWidth;
  window.addEventListener('resize',function(){
    if(window.innerWidth===lastW)return;lastW=window.innerWidth;size();draw(performance.now());
  });
  if(!reduced){
    var last=0;
    (function loop(t){
      requestAnimationFrame(loop);
      if(document.hidden||t-last<50)return;last=t;draw(t);
    })(0);
  }
  /* etalase: menu pojok, muncul halus, angka naik (data fakta tetap,
     teks awal = angka akhir; tanpa IO/reduced-motion isi tampil) */
  var jendela=document.getElementById('jendelaMasuk');
  var tabM=document.getElementById('tabMasuk'),tabD=document.getElementById('tabDaftar');
  var panelM=document.getElementById('panelMasuk'),panelD=document.getElementById('panelDaftar');
  function pilihTab(daftar){
    tabM.classList.toggle('aktif',!daftar);tabD.classList.toggle('aktif',daftar);
    tabM.setAttribute('aria-selected',daftar?'false':'true');
    tabD.setAttribute('aria-selected',daftar?'true':'false');
    panelM.style.display=daftar?'none':'';panelD.classList.toggle('aktif',daftar);
  }
  function bukaJendela(daftar){pilihTab(!!daftar);jendela.classList.add('buka');
    jendela.setAttribute('aria-hidden','false');document.body.style.overflow='hidden';}
  function tutupJendela(){jendela.classList.remove('buka');
    jendela.setAttribute('aria-hidden','true');document.body.style.overflow='';}
  document.querySelectorAll('[data-jendela]').forEach(function(b){
    b.addEventListener('click',function(){bukaJendela(b.getAttribute('data-jendela')==='daftar');});});
  tabM.addEventListener('click',function(){pilihTab(false);});
  tabD.addEventListener('click',function(){pilihTab(true);});
  document.getElementById('jendelaTutup').addEventListener('click',tutupJendela);
  jendela.addEventListener('click',function(e){if(e.target===jendela)tutupJendela();});
  document.addEventListener('keydown',function(e){if(e.key==='Escape')tutupJendela();});
  var mt=document.getElementById('menuPojokTombol'),mp=document.getElementById('menuPojokPanel');
  function tutupMenu(){mp.classList.remove('buka');mt.setAttribute('aria-expanded','false');}
  mt.addEventListener('click',function(e){e.stopPropagation();
    var buka=mp.classList.toggle('buka');mt.setAttribute('aria-expanded',buka?'true':'false');});
  document.addEventListener('click',function(e){if(!mp.contains(e.target))tutupMenu();});
  document.addEventListener('keydown',function(e){if(e.key==='Escape')tutupMenu();});
  mp.addEventListener('click',function(e){
    var a=e.target.closest('a');if(!a)return;tutupMenu();
    var href=a.getAttribute('href')||'';
    if(href==='#masuk'){e.preventDefault();bukaJendela(false);return;}
    if(href==='/undangan/daftar'){e.preventDefault();bukaJendela(true);return;}
    if(href.charAt(0)!=='#')return;
    var tujuan=document.getElementById(href.slice(1));if(!tujuan)return;
    e.preventDefault();
    if(history.replaceState)history.replaceState(null,'',href);
    pindahHalaman(href.slice(1),true);
  });
  var kurangGerak=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function hitungNaik(el){
    var akhir=Number(el.getAttribute('data-angka'));if(!isFinite(akhir))return;
    if(kurangGerak){el.textContent=String(akhir);return;}
    var mulai=null;
    function langkah(t){if(!mulai)mulai=t;var p=Math.min(1,(t-mulai)/1100);
      var e=1-Math.pow(1-p,3);el.textContent=String(Math.round(akhir*e));
      if(p<1)requestAnimationFrame(langkah);else el.textContent=String(akhir);}
    requestAnimationFrame(langkah);
  }
  var urutanHalaman=['isiTerminal','faktaTerminal','fiturTerminal','keamananFaq'];
  var track=document.getElementById('etalaseTrack');
  function pindahHalaman(id,gulir){
    var i=urutanHalaman.indexOf(id);if(i<0||!track)return;
    track.style.transform='translateX(-'+(i*100)+'%)';
    document.querySelectorAll('#etalaseTitik button').forEach(function(b){
      b.classList.toggle('aktif',b.getAttribute('data-halaman')===id);});
    var halaman=document.getElementById(id);
    halaman.querySelectorAll('.muncul').forEach(function(el){el.classList.add('terlihat');});
    halaman.querySelectorAll('[data-angka]').forEach(hitungNaik);
    if(gulir){var kurang=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      document.getElementById('etalaseHalaman').scrollIntoView({behavior:kurang?'auto':'smooth',block:'start'});}
  }
  document.querySelectorAll('#etalaseTitik button').forEach(function(b){
    b.addEventListener('click',function(){pindahHalaman(b.getAttribute('data-halaman'),false);});});
  var sentuhX=null;
  track.addEventListener('touchstart',function(e){sentuhX=e.touches[0].clientX;},{passive:true});
  track.addEventListener('touchend',function(e){
    if(sentuhX===null)return;var dx=e.changedTouches[0].clientX-sentuhX;sentuhX=null;
    if(Math.abs(dx)<48)return;
    var kini=urutanHalaman.findIndex(function(id){
      return document.querySelector('#etalaseTitik button[data-halaman="'+id+'"]').classList.contains('aktif');});
    var berikut=Math.min(urutanHalaman.length-1,Math.max(0,kini+(dx<0?1:-1)));
    pindahHalaman(urutanHalaman[berikut],false);
  },{passive:true});
  if('IntersectionObserver' in window&&!kurangGerak){
    document.documentElement.classList.add('gerak');
    var pengamat=new IntersectionObserver(function(daftar){
      daftar.forEach(function(en){if(en.isIntersecting){en.target.classList.add('terlihat');
        var angka=en.target.querySelectorAll('[data-angka]');
        if(en.target.hasAttribute('data-angka'))hitungNaik(en.target);
        angka.forEach(hitungNaik);pengamat.unobserve(en.target);}});
    },{threshold:.18});
    document.querySelectorAll('.muncul').forEach(function(el){pengamat.observe(el);});
  }
})();

</script>
</body>
</html>`;
}

function sendLogin(req, res, status, errorText, extraHeaders) {
  /* Asal untuk og:url/og:image: hanya https + host lolos regex ketat
     yang sama dengan Reporting-Endpoints, supaya header Host asing
     tidak bisa menanam URL pratinjau palsu ke kartu tautan. */
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  const host = String(req.headers.host || '').trim().toLowerCase();
  const asal = (proto === 'https'
    && /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+(:\d{1,5})?$/.test(host))
    ? 'https://' + host : '';
  kirimHtml(req, res, status, Buffer.from(loginPage(errorText, asal), 'utf8'), extraHeaders);
}

function handleLoginPost(req, res) {
  const ip = clientIp(req);
  const blocked = authBlockedSeconds(ip, Date.now());
  if (blocked > 0) {
    sendLogin(req, res, 429,
      'Terlalu banyak kata sandi salah. Coba lagi dalam ' + Math.ceil(blocked / 60) + ' menit.',
      { 'Retry-After': String(blocked) });
    return;
  }
  if (!sameOrigin(req)) {
    sendLogin(req, res, 403, 'Permintaan ditolak. Buka halaman login ini langsung, lalu coba lagi.');
    return;
  }
  let size = 0;
  const chunks = [];
  let tooBig = false;
  req.on('data', (chunk) => {
    size += chunk.length;
    if (size > 65536) { req.destroy(); return; }
    if (size > 4096) { tooBig = true; return; }
    chunks.push(chunk);
  });
  req.on('end', async () => {
    if (tooBig) { sendLogin(req, res, 413, 'Kiriman terlalu besar.'); return; }
    let password = ''; let username = '' /* RAK 26 */;
    try {
      const formulir = new URLSearchParams(Buffer.concat(chunks).toString('utf8'));
      password = formulir.get('password') || '';
      username = formulir.get('username') || '';
    } catch (_) { password = ''; }
    /* RAK 25: pemilik diperiksa dulu, lalu tamu. Pesan gagal tetap
       umum — tidak membocorkan kata sandi mana yang ada. */
    let peran = passwordMatches(password, TERMINAL_PASSWORD) ? 'pemilik'
      : (passwordMatches(password, GUEST_PASSWORD) ? 'tamu' : null);
    /* RAK 26: akun undangan — nama + kata sandi sendiri. Pesan gagal
       di bawah tetap satu untuk nama tak ada, sandi salah, dan akun
       dimatikan. */
    const akun = peran ? null : await periksaAkunLogin(username, password);
    if (akun) peran = 'tamu';
    if (!peran) {
      recordAuthFailure(ip, Date.now());
      const nowBlocked = authBlockedSeconds(ip, Date.now());
      if (nowBlocked > 0) {
        sendLogin(req, res, 429,
          'Terlalu banyak kata sandi salah. Coba lagi dalam ' + Math.ceil(nowBlocked / 60) + ' menit.',
          { 'Retry-After': String(nowBlocked) });
        return;
      }
      // Pesan umum: tidak membocorkan bagian mana yang salah.
      sendLogin(req, res, 401, 'Kata sandi belum tepat. Periksa lagi, lalu coba sekali lagi.');
      return;
    }
    authFails.delete(ip); // login benar mengosongkan hitungan gagal IP ini
    if (akun) { akun.terakhirMasuk = Date.now(); simpanAkunData(); } /* RAK 26 */
    res.writeHead(303, {
      Location: '/',
      'Cache-Control': 'no-store',
      'Set-Cookie': sessionCookieHeader(req, (akun ? makeAccountToken(Date.now(), akun) : makeSessionToken(Date.now(), peran)), (peran === 'tamu' ? GUEST_SESSION_MS : SESSION_MS) / 1000),
    });
    res.end();
  });
}


/* RAK 02b — TAHAN SERANGAN (batas laju/ukuran) */
/* ===== Penguatan tahan-serangan (11 Des 2026) =====
   Jujur soal batas: ini menahan banjir permintaan, tebakan, payload
   aneh, dan pengikisan dari satu atau sedikit alamat, serta melindungi
   sumber luar (cache+dedupe futProxy) dan CPU (batas konkurensi agen).
   DDoS besar dari ribuan alamat tetap butuh perlindungan hosting/CDN
   di depan server — tidak ada server tunggal yang mustahil ditembus.
   Pagu dipilih jauh di atas pemakaian HP sungguhan (kripto aktif
   ±60-100 permintaan/menit) agar Restu tidak pernah kena remnya. */
const RATE_LIMITS = { publik: 120, api: 600, halaman: 300 }; // per menit per IP
const rateBuckets = new Map(); // kategori|ip -> {jendela, n}
function rateLimited(kategori, ip, now) {
  const jendela = Math.floor(now / 60000);
  const kunci = kategori + '|' + ip;
  let b = rateBuckets.get(kunci);
  if (!b || b.jendela !== jendela) { b = { jendela, n: 0 }; rateBuckets.set(kunci, b); }
  b.n += 1;
  if (rateBuckets.size > 5000) {
    for (const [k, v] of rateBuckets) if (v.jendela !== jendela) rateBuckets.delete(k);
  }
  return b.n > RATE_LIMITS[kategori];
}
const ssePerIp = new Map();

/* RAK 14 — ENDPOINT SERVER (semua rute; gerbang login dulu) */
/* RAK 18 — PENGUMPUL LIKUIDASI KRIPTO (server, 11 Des 2026)
   Fitur bintang Restu: siaran publik bursa langsung, dikumpulkan
   server kita sendiri, disimpan bergulir 24 jam di memori.
   Jalur publik gratis tanpa kunci:
   - OKX  : REST liquidation-orders (benih 100/koin utama) + WS
            liquidation-orders SWAP (teruji hidup dari VM 11 Des).
   - Gate : WS futures.public_liquidates (langganan diterima saat uji;
            nilai kontrak quanto_multiplier resmi per kontrak).
   - Binance: WS !forceOrder@arr.  Bybit: WS allLiquidation.
     Keduanya TIDAK tersambung dari VM uji (1006) — mungkin jaringan
     VM, mungkin wilayah; di Railway dicoba sungguhan dan status tiap
     bursa dilaporkan apa adanya ke halaman. Data hanya dari bursa
     yang benar-benar mengirim; tidak ada angka karangan.
   Sisi: yang dicatat posisi yang KENA (long terlikuidasi = order
   paksa jual). Nilai = jumlah x nilai kontrak resmi x harga.
   Kejadian tanpa nilai kontrak resmi DIBUANG, bukan ditebak 1:1.
   Memori saja: restart server = kumpulan mulai lagi dari benih OKX,
   dan "sejak" di API mengakuinya. */
const likuidasi = {
  kejadian: [],            // {t, bursa, sym, sisi:'long'|'short', usd, px}
  kunci: new Set(),
  sejak: Date.now(),
  bursa: {},               // nama -> {status, terakhir, jumlah, galat}
  ctOkx: {}, ctGate: {},
};
const LIK_KOIN = ['BTC', 'ETH', 'SOL', 'DOGE', 'XRP', 'BNB', 'ADA', 'LINK', 'AVAX', 'HYPE', 'EVAA', 'SUI'];
function likStatus(nama, status, galat) {
  const b = likuidasi.bursa[nama] || (likuidasi.bursa[nama] = { status: 'menunggu', terakhir: null, jumlah: 0, galat: null });
  b.status = status;
  if (galat) b.galat = String(galat).slice(0, 140);
  return b;
}
function likCatat(t, bursa, sym, sisi, usd, px) {
  t = Number(t); usd = Number(usd); px = Number(px);
  sym = String(sym || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 14);
  if (!sym || !isFinite(t) || !isFinite(usd) || usd <= 0 || usd > 5e8) return;
  if (t < 1e12) t *= 1000;
  const now = Date.now();
  if (t < now - 25 * 3600000 || t > now + 10 * 60000) return;
  const k = bursa + '|' + sym + '|' + t + '|' + Math.round(usd) + '|' + sisi;
  if (likuidasi.kunci.has(k)) return;
  likuidasi.kunci.add(k);
  likuidasi.kejadian.push({ t, bursa, sym, sisi, usd: Math.round(usd * 100) / 100, px: isFinite(px) ? px : null });
  const b = likStatus(bursa, likuidasi.bursa[bursa] ? likuidasi.bursa[bursa].status : 'hidup');
  b.terakhir = now; b.jumlah++;
  if (likuidasi.kejadian.length > 30000) likPangkas();
}
function likPangkas() {
  const batas = Date.now() - 24 * 3600000;
  likuidasi.kejadian = likuidasi.kejadian.filter((e) => e.t >= batas).slice(-30000);
  likuidasi.kunci = new Set(likuidasi.kejadian.map((e) =>
    e.bursa + '|' + e.sym + '|' + e.t + '|' + Math.round(e.usd) + '|' + e.sisi));
}
setInterval(likPangkas, 10 * 60000).unref();

async function likNilaiKontrak() {
  try {
    const j = JSON.parse(await httpsGetText('www.okx.com', '/api/v5/public/instruments?instType=SWAP', 'OKX instrumen'));
    (j.data || []).forEach((d) => {
      const v = Number(d.ctVal) * (Number(d.ctMult) || 1);
      if (d.instId && v > 0) likuidasi.ctOkx[d.instId] = v;
    });
  } catch (e) { likStatus('OKX', 'menunggu', 'nilai kontrak: ' + e.message); }
  await Promise.all(LIK_KOIN.map(async (s) => {
    try {
      const d = JSON.parse(await httpsGetText('api.gateio.ws', '/api/v4/futures/usdt/contracts/' + s + '_USDT', 'Gate kontrak'));
      if (Number(d.quanto_multiplier) > 0) likuidasi.ctGate[s + '_USDT'] = Number(d.quanto_multiplier);
    } catch (_) { /* kontrak tidak ada di Gate = dilewati */ }
  }));
}
async function likBenihOkx() {
  for (const s of ['BTC', 'ETH', 'SOL', 'DOGE', 'HYPE', 'XRP']) {
    try {
      const j = JSON.parse(await httpsGetText('www.okx.com',
        '/api/v5/public/liquidation-orders?instType=SWAP&uly=' + s + '-USDT&state=filled&limit=100', 'OKX likuidasi'));
      const d = (j.data && j.data[0] && j.data[0].details) || [];
      const cv = likuidasi.ctOkx[s + '-USDT-SWAP'];
      if (!cv) continue;
      d.forEach((x) => likCatat(Number(x.ts), 'OKX', s, x.posSide === 'long' ? 'long' : 'short',
        Math.abs(Number(x.sz)) * cv * Number(x.bkPx), Number(x.bkPx)));
    } catch (e) { likStatus('OKX', likuidasi.bursa.OKX && likuidasi.bursa.OKX.status || 'menunggu', 'benih ' + s + ': ' + e.message); }
  }
}

/* Satu penyambung WS tahan banting untuk semua bursa: reconnect
   backoff + jitter, ping berkala, status jujur. Node >=22 punya
   WebSocket bawaan; bila hosting lebih tua, modul mengaku mati
   dan benih REST OKX tetap jalan. */
function likSambung(nama, url, langganan, padaPesan, ping) {
  if (typeof WebSocket === 'undefined') { likStatus(nama, 'terganggu', 'sambungan langsung tidak tersedia'); return; }
  let coba = 0;
  const sambung = () => {
    let ws;
    try { ws = new WebSocket(url); } catch (e) { likStatus(nama, 'gagal', e.message); return jadwal(); }
    let pingTimer = null;
    const jadwal = () => {
      if (pingTimer) clearInterval(pingTimer);
      coba++;
      const tunggu = Math.min(120000, 3000 * Math.pow(1.8, Math.min(coba, 7))) + Math.random() * 2000;
      setTimeout(sambung, tunggu).unref();
    };
    ws.onopen = () => {
      coba = 0; likStatus(nama, 'hidup');
      (langganan || []).forEach((m) => { try { ws.send(typeof m === 'string' ? m : JSON.stringify(m)); } catch (_) {} });
      if (ping) pingTimer = setInterval(() => { try { ws.send(ping()); } catch (_) {} }, 20000);
    };
    ws.onmessage = (e) => {
      try { padaPesan(JSON.parse(String(e.data))); } catch (_) { /* pong/teks bukan JSON */ }
    };
    ws.onerror = () => { likStatus(nama, 'terganggu', 'sambungan langsung terganggu'); };
    ws.onclose = (e) => { likStatus(nama, 'menyambung-ulang', 'tutup ' + (e && e.code)); jadwal(); };
  };
  sambung();
}
function likMulai() {
  ['OKX', 'Gate', 'Binance', 'Bybit'].forEach((n) => likStatus(n, 'menyambung'));
  likNilaiKontrak().then(() => likBenihOkx()).catch(() => {});
  setInterval(() => { likBenihOkx().catch(() => {}); }, 5 * 60000).unref();

  likSambung('OKX', 'wss://ws.okx.com:8443/ws/v5/public',
    [{ op: 'subscribe', args: [{ channel: 'liquidation-orders', instType: 'SWAP' }] }],
    (j) => (j.data || []).forEach((d) => {
      const cv = likuidasi.ctOkx[d.instId];
      if (!cv || !/-USDT-SWAP$/.test(d.instId || '')) return;
      (d.details || []).forEach((x) => likCatat(Number(x.ts), 'OKX',
        String(d.instId).split('-')[0], x.posSide === 'long' ? 'long' : 'short',
        Math.abs(Number(x.sz)) * cv * Number(x.bkPx), Number(x.bkPx)));
    }),
    () => 'ping');

  likSambung('Gate', 'wss://fx-ws.gateio.ws/v4/ws/usdt',
    /* Satu langganan per kontrak: payload 12 sekaligus TIDAK dibalas
       Gate saat diuji 11 Des, satu-satu semuanya success. */
    LIK_KOIN.map((s) => ({ time: Math.floor(Date.now() / 1000), channel: 'futures.public_liquidates',
      event: 'subscribe', payload: [s + '_USDT'] })),
    (j) => {
      if (j.channel !== 'futures.public_liquidates' || !Array.isArray(j.result)) return;
      j.result.forEach((x) => {
        const cv = likuidasi.ctGate[x.contract];
        if (!cv || !Number(x.size)) return;
        /* size Gate = sisi order paksa: positif beli (short kena),
           negatif jual (long kena), sama seperti futures.trades. */
        likCatat(Number(x.time) || Date.now(), 'Gate'  /* time Gate sudah milidetik (teruji 11 Des) */, String(x.contract).split('_')[0],
          Number(x.size) > 0 ? 'short' : 'long',
          Math.abs(Number(x.size)) * cv * Number(x.price), Number(x.price));
      });
    },
    () => JSON.stringify({ time: Math.floor(Date.now() / 1000), channel: 'futures.ping' }));

  likSambung('Binance', 'wss://fstream.binance.com/ws/!forceOrder@arr', null,
    (j) => {
      const o = j.o; if (!o || !/USDT$/.test(o.s || '')) return;
      /* SELL = long dipaksa jual; BUY = short dipaksa beli.
         Binance membatasi siaran ini (maks 1 order/detik/simbol). */
      likCatat(Number(o.T), 'Binance', String(o.s).replace(/USDT$/, ''),
        o.S === 'SELL' ? 'long' : 'short',
        Number(o.q) * Number(o.ap || o.p), Number(o.ap || o.p));
    });

  likSambung('Bybit', 'wss://stream.bybit.com/v5/public/linear',
    [{ op: 'subscribe', args: LIK_KOIN.filter((s) => s !== 'EVAA').map((s) => 'allLiquidation.' + s + 'USDT') }],
    (j) => (Array.isArray(j.data) ? j.data : []).forEach((x) => {
      if (!/USDT$/.test(x.s || '')) return;
      likCatat(Number(x.T), 'Bybit', String(x.s).replace(/USDT$/, ''),
        /sell/i.test(x.S || '') ? 'long' : 'short', Number(x.v) * Number(x.p), Number(x.p));
    }),
    () => JSON.stringify({ op: 'ping' }));
}
function likRingkasan() {
  const now = Date.now();
  const rentang = {};
  for (const [nama, ms] of [['1j', 3600000], ['4j', 4 * 3600000], ['24j', 24 * 3600000]]) {
    const ev = likuidasi.kejadian.filter((e) => e.t >= now - ms);
    const per = {}, perBursa = {};
    let longUsd = 0, shortUsd = 0;
    ev.forEach((e) => {
      const p = per[e.sym] || (per[e.sym] = { sym: e.sym, longUsd: 0, shortUsd: 0, n: 0, terbesar: 0 });
      const q = perBursa[e.bursa] || (perBursa[e.bursa] = { bursa: e.bursa, longUsd: 0, shortUsd: 0, n: 0 });
      if (e.sisi === 'long') { p.longUsd += e.usd; q.longUsd += e.usd; longUsd += e.usd; }
      else { p.shortUsd += e.usd; q.shortUsd += e.usd; shortUsd += e.usd; }
      p.n++; q.n++; p.terbesar = Math.max(p.terbesar, e.usd);
    });
    rentang[nama] = {
      longUsd: Math.round(longUsd), shortUsd: Math.round(shortUsd), jumlah: ev.length,
      koin: Object.values(per).sort((a, b) => (b.longUsd + b.shortUsd) - (a.longUsd + a.shortUsd)).slice(0, 14),
      bursa: Object.values(perBursa).sort((a, b) => (b.longUsd + b.shortUsd) - (a.longUsd + a.shortUsd)),
    };
  }
  return {
    ok: true, sejak: likuidasi.sejak, kini: now, bursa: likuidasi.bursa, rentang,
    terakhir: likuidasi.kejadian.slice().sort((a, b) => b.t - a.t).slice(0, 60),
    catatan: 'Siaran publik bursa yang dikumpulkan server ini sejak waktu "sejak" (benih awal 100 order terakhir OKX per koin utama). Tiap bursa melaporkan berbeda dan ada yang membatasi siarannya, jadi total ini cakupan pengumpul kita, bukan seluruh pasar.',
  };
}


const server = http.createServer({ maxHeaderSize: 16384, connectionsCheckingInterval: 5000 }, (req, res) => {
  res.__rgjReq = req;
  setSecurityHeaders(req, res);
  if (!['GET', 'HEAD', 'POST'].includes(req.method)) {
    res.setHeader('Allow', 'GET, HEAD, POST');
    sendJson(res, 405, { ok: false, error: 'metode tidak dipakai terminal ini' });
    req.resume(); return;
  }
  if (String(req.url || '').length > 2048) {
    sendJson(res, 414, { ok: false, error: 'alamat terlalu panjang' });
    req.resume(); return;
  }
  let url;
  try {
    url = new URL(req.url, 'http://localhost');
  } catch (_) {
    sendJson(res, 400, { ok: false, error: 'alamat rusak' });
    return;
  }
  const kategori = !authorized(req) ? 'publik'
    : (url.pathname.startsWith('/api/') || url.pathname === '/events' ? 'api' : 'halaman');
  if (rateLimited(kategori, clientIp(req), Date.now())) {
    res.setHeader('Retry-After', '60');
    sendJson(res, 429, { ok: false, error: 'terlalu banyak permintaan — tunggu sebentar' });
    req.resume(); return;
  }

  /* RAK 22b — MEREK ORCA: berkas logo daftar-putih persis (bukan folder
     bebas, tidak ada jalan keluar folder), publik karena halaman login
     memakainya sebelum sesi ada. Isinya orca garis tegas pilihan Restu
     (paus lavender RAK 22 pensiun) + font Geist (RAK 11h). Nama berkas
     baru, jadi cache immutable lama tidak menyajikan logo lama. */
  if (url.pathname.startsWith('/merek/')) {
    const aset = asetMemori.get(url.pathname.slice(7));
    if (!aset || req.method === 'POST') {
      sendJson(res, 404, { ok: false, error: 'tidak ditemukan' }); req.resume(); return;
    }
    const headers = { 'Content-Type': aset.tipe, 'Content-Length': aset.isi.length, ETag: aset.etag,
      'Cache-Control': 'public, max-age=604800, immutable', 'X-Content-Type-Options': 'nosniff' };
    if (etagCocok(req, aset.etag)) { kirim304(res, headers); return; }
    res.writeHead(200, headers);
    res.end(req.method === 'HEAD' ? undefined : aset.isi);
    return;
  }
  /* Manifest web app: publik seperti merek karena browser mengambilnya
     sebelum sesi ada (tautan di halaman login + terminal) dan isinya
     hanya nama/ikon/warna aplikasi — tanpa data pasar atau rahasia.
     GET/HEAD saja; cache 1 jam agar perubahan nama/ikon cepat menyebar. */
  if (url.pathname === '/manifest.webmanifest') {
    if ((req.method !== 'GET' && req.method !== 'HEAD') || !manifestMemori) {
      sendJson(res, 404, { ok: false, error: 'tidak ditemukan' }); req.resume(); return;
    }
    const headers = { 'Content-Type': 'application/manifest+json', 'Content-Length': manifestMemori.isi.length,
      ETag: manifestMemori.etag, 'Cache-Control': 'public, max-age=3600', 'X-Content-Type-Options': 'nosniff' };
    if (etagCocok(req, manifestMemori.etag)) { kirim304(res, headers); return; }
    res.writeHead(200, headers);
    res.end(req.method === 'HEAD' ? undefined : manifestMemori.isi);
    return;
  }
  /* /favicon.ico (15 Des 2026, temuan uji smol): browser lama/alat luar
     tetap meminta jalur bawaan ini walau halaman menunjuk favikon PNG;
     dulu kena gerbang 401 (kosmetik + log noise). Sajikan favikon orca
     yang sama, publik seperti /merek, GET/HEAD saja. */
  if (url.pathname === '/favicon.ico') {
    const aset = asetMemori.get('favikon-orca-64.png');
    if (!aset || (req.method !== 'GET' && req.method !== 'HEAD')) {
      sendJson(res, 404, { ok: false, error: 'tidak ditemukan' }); req.resume(); return;
    }
    const headers = { 'Content-Type': 'image/png', 'Content-Length': aset.isi.length, ETag: aset.etag,
      'Cache-Control': 'public, max-age=604800, immutable', 'X-Content-Type-Options': 'nosniff' };
    if (etagCocok(req, aset.etag)) { kirim304(res, headers); return; }
    res.writeHead(200, headers);
    res.end(req.method === 'HEAD' ? undefined : aset.isi);
    return;
  }

  /* RAK 24: healthcheck publik MINIMAL agar Railway bisa memastikan
     deploy baru hidup sebelum deploy lama dicabut. Tanpa sesi hanya
     {ok:true} — nol data pasar, nol rincian dalam; rincian penuh
     tetap hanya untuk sesi login di bawah. */
  if (url.pathname === '/healthz' && TERMINAL_PASSWORD && !authorized(req)) {
    if (req.method !== 'GET' && req.method !== 'HEAD') { sendJson(res, 404, { ok: false, error: 'tidak ditemukan' }); req.resume(); return; }
    sendJson(res, 200, { ok: true });
    return;
  }
  /* Zona bedah: satu sumber zona-bedah.js untuk grafik utama + bot.
     Di belakang sesi login (sesudah gerbang di bawah tidak tercapai),
     jadi rute ini ditaruh sesudah healthz tetapi memeriksa sesi. */
  if (url.pathname === '/zona-bedah.js' || url.pathname === '/api/zona-bedah') {
    if (!authorized(req)) { sendJson(res, 401, { ok: false, error: 'perlu sesi' }); req.resume(); return; }
    if (url.pathname === '/api/zona-bedah') { sendJson(res, 200, require('./zona-bedah.js')); return; }
    const isi = fs.readFileSync(path.join(__dirname, 'zona-bedah.js'));
    res.writeHead(200, { 'Content-Type': 'application/javascript', 'Content-Length': isi.length, 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
    res.end(req.method === 'HEAD' ? undefined : isi);
    return;
  }
  /* Ruang Pantau Muse (14 Des 22.14 WIB, kata Restu): jalur
     HANYA-BACA untuk Muse menonton/meneliti bot dari web ini tanpa
     tangkapan layar. Pagar: token rahasia env TERMINAL_PANTAU_TOKEN
     (min 32 aksara; kosong/pendek = rute mati 404), GET saja,
     Bearer dibandingkan hash timing-safe, rem laju per IP, jawaban
     salah = 404 sama seperti rute tidak ada. Token tidak pernah
     tampil di layar/chat/repo; Restu mengisi env Railway + brankas
     Muse. Tidak ada POST/saklar/evaluasi di jalur ini. */
  if (url.pathname === '/api/pantau') {
    const tokenPantau = process.env.TERMINAL_PANTAU_TOKEN || '';
    const auth = String(req.headers.authorization || '');
    const cocok = tokenPantau.length >= 32 && req.method === 'GET'
      && auth.startsWith('Bearer ') && passwordMatches(auth.slice(7), tokenPantau);
    if (!cocok) { sendJson(res, 404, { ok: false, error: 'tidak ditemukan' }); req.resume(); return; }
    const ipPantau = clientIp(req);
    const kiniPantau = Date.now();
    globalThis.__pantauLaju = globalThis.__pantauLaju || new Map();
    const laju = (globalThis.__pantauLaju.get(ipPantau) || []).filter((t) => kiniPantau - t < 60000);
    if (laju.length >= 60) { res.setHeader('Retry-After', '30'); sendJson(res, 429, { ok: false, error: 'terlalu sering' }); return; }
    laju.push(kiniPantau); globalThis.__pantauLaju.set(ipPantau, laju);
    if (globalThis.__pantauLaju.size > 500) globalThis.__pantauLaju.clear();
    (async () => {
      const bot = botKertas && botKertas.laporanPantau ? botKertas.laporanPantau(Date.now()) : null;
      let grafikM1 = null, grafikM5 = null, kalender = null;
      try { grafikM1 = botKertas.dataGrafik ? await botKertas.dataGrafik('M1', Date.now()) : null; } catch (_) {}
      try { grafikM5 = botKertas.dataGrafik ? await botKertas.dataGrafik('M5', Date.now()) : null; } catch (_) {}
      try { const k = await economicCalendar(); kalender = { events: (k.events || []).slice(0, 12), sumber: k.sumber || null }; } catch (_) {}
      sendJson(res, 200, { ok: true, sekarang: Date.now(), live: snapshot(), bot, grafikM1, grafikM5, kalender });
    })().catch(() => sendJson(res, 500, { ok: false, error: 'pantau galat' }));
    return;
  }
  if (TERMINAL_PASSWORD) {
    if (url.pathname === '/login') {
      if (req.method === 'POST') { handleLoginPost(req, res); return; }
      if (authorized(req)) {
        res.writeHead(303, { Location: '/', 'Cache-Control': 'no-store' });
        res.end();
        return;
      }
      const blocked = authBlockedSeconds(clientIp(req), Date.now());
      sendLogin(req, res, blocked > 0 ? 429 : 200,
        blocked > 0 ? 'Terlalu banyak kata sandi salah. Coba lagi dalam ' + Math.ceil(blocked / 60) + ' menit.' : '',
        blocked > 0 ? { 'Retry-After': String(blocked) } : null);
      return;
    }
    if (url.pathname === '/logout' && req.method === 'POST') {
      // Keluar manual: cookie sesi dihapus di perangkat ini. POST saja +
      // SameSite=Lax + same-origin agar situs lain tidak bisa
      // mengeluarkan Restu diam-diam.
      req.resume();
      if (!sameOrigin(req)) { sendJson(res, 403, { ok: false, error: 'hanya dari terminal ini' }); return; }
      res.writeHead(303, {
        Location: '/login',
        'Cache-Control': 'no-store',
        'Set-Cookie': sessionCookieHeader(req, '', 0),
      });
      res.end();
      return;
    }
    /* RAK 26: penukaran kode undangan — satu-satunya pintu akun baru,
       berem tebakan yang sama dengan login. Tanpa kode sah dari
       pemilik, halaman ini tidak melahirkan apa pun. */
    if (url.pathname === '/undangan/daftar') {
      if (req.method === 'POST') { handleDaftarPost(req, res); return; }
      if (req.method === 'GET' || req.method === 'HEAD') { kirimHalamanUndangan(req, res, 200, daftarPage('')); return; }
      req.resume(); sendJson(res, 404, { ok: false, error: 'tidak ditemukan' }); return;
    }
    if (!authorized(req) && !(req.method === 'POST' && url.pathname === '/api/csp-report')) {
      // Semua rute lain terkunci: halaman dialihkan ke login, data dan
      // streaming dibalas 401 agar tidak ada angka yang bocor.
      // Satu pengecualian: penampung laporan CSP (12 Des 2026) — halaman
      // login belum punya sesi dan Firefox tidak mengirim cookie pada
      // report-uri, jadi di balik gerbang ini laporan justru hilang dan
      // triase report-only buta. Penampungnya hanya menyimpan ringkasan
      // terbatas (maks 20 entri, 5/POST, 32 KB, rate-limit publik) —
      // tanpa data pasar, tanpa perubahan keadaan lain.
      if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
        res.writeHead(303, { Location: '/login', 'Cache-Control': 'no-store' });
        res.end();
        return;
      }
      sendJson(res, 401, { ok: false, error: 'wajib masuk' });
      return;
    }
  } else if (url.pathname === '/login' || url.pathname === '/logout') {
    // Tanpa kata sandi env web terbuka seperti semula; tidak ada yang
    // perlu dimasuki atau dikeluarkan.
    req.resume();
    res.writeHead(303, { Location: '/', 'Cache-Control': 'no-store' });
    res.end();
    return;
  }

  if (tanganiAkunMt5(req, res, url)) return; /* RAK 31: akun MT5 pemilik saja, tamu 404 */
  sisipPanelAkunMt5(req, res, url); /* RAK 31: panel sisipan /pemilik */
  if (tanganiBotKertasAman(req, res, url)) return; /* RAK 28: pemilik saja, tamu 404; pagar pisah: galat bot tidak menjatuhkan website */

  /* RAK 25: tamu HANYA BACA di server. POST yang boleh adalah bertanya
     ke tim agen (hanya membaca data), Keluar (sudah ditangani di atas),
     dan laporan CSP browser (ringkasan terbatas, lihat gerbang login).
     Rute tulis lain apa pun kelak tertutup untuk tamu secara bawaan.
     Jurnal/zona/gambar/posisi manual tamu tinggal di HP-nya sendiri,
     tidak lewat server. */
  if (sessionRole(req) === 'tamu' && req.method !== 'GET' && req.method !== 'HEAD'
      && !(req.method === 'POST' && url.pathname === '/api/ask')
      && !(req.method === 'POST' && url.pathname === '/api/csp-report')) {
    req.resume();
    sendJson(res, 403, { ok: false, error: 'tamu hanya bisa membaca di terminal ini' });
    return;
  }

  /* RAK 25: halaman menanyakan perannya ke server (cookie HttpOnly
     tidak terbaca skrip). Hanya peran + apakah pintu tamu hidup. */
  if (url.pathname === '/api/sesi') {
    const akunSesi = sessionAccount(req); sendJson(res, 200, { ok: true, peran: sessionRole(req), tamuAktif: Boolean(GUEST_PASSWORD), nama: akunSesi ? akunSesi.nama : '' }); /* RAK 26 */
    return;
  }

  if (tanganiUndanganPemilik(req, res, url)) return; /* RAK 26 */

  if (url.pathname === '/healthz' && sessionRole(req) === 'tamu') {
    sendJson(res, 200, { ok: true }); /* rincian dalam server bukan urusan tamu */
    return;
  }
  if (url.pathname === '/healthz') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    const nowMs = Date.now();
    let authBlockedCount = 0;
    for (const rec of authFails.values()) if (rec.blockedUntil > nowMs) authBlockedCount += 1;
    const mem = process.memoryUsage();
    res.end(JSON.stringify({ ok: true, status: state.status, configured, cspReportCount: cspReports.length, cspReportLast: cspReports.slice(-5), authBlockedCount,
      uptimeDetik: Math.round(process.uptime()), memoriRssMB: Math.round(mem.rss / 1048576), memoriHeapMB: Math.round(mem.heapUsed / 1048576),
      sseKlien: sseClients.size, versiHalaman: indexVarian.mentah.etag, node: process.version }));
    return;
  }

  if (req.method === 'POST' && url.pathname === '/api/csp-report') {
    let size = 0;
    const chunks = [];
    let tooBig = false;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 131072) { req.destroy(); return; }
      if (size > 32768) { tooBig = true; return; }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (tooBig) { sendJson(res, 413, { ok: false, error: 'laporan terlalu besar' }); return; }
      let body;
      try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch (_) { sendJson(res, 400, { ok: false, error: 'JSON rusak' }); return; }
      // Format baru (report-to): batch [ { type:'csp-violation', body } ];
      // format lama (report-uri): { 'csp-report': {...} } atau objek polos.
      let reps;
      if (Array.isArray(body)) {
        reps = body.filter((r) => r && r.type === 'csp-violation' && r.body && typeof r.body === 'object')
          .slice(0, 5).map((r) => r.body);
      } else {
        const rep = body && (body['csp-report'] || body);
        reps = rep && typeof rep === 'object' ? [rep] : [];
      }
      if (!reps.length) { sendJson(res, 400, { ok: false, error: 'bukan laporan CSP' }); return; }
      for (const rep of reps) recordCspReport(rep);
      res.writeHead(204);
      res.end();
    });
    return;
  }

  if (url.pathname === '/api/live') {
    res.writeHead(200, {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    });
    res.end(JSON.stringify(snapshot()));
    return;
  }

  if (url.pathname === '/api/futures/tickers') {
    futTickers()
      .then((payload) => sendJson(res, 200, payload))
      .catch((err) => upstreamError(res, 'OKX Perp via server', err));
    return;
  }

  if (url.pathname === '/api/futures/candles') {
    const inst = url.searchParams.get('instId') || '';
    const bar = url.searchParams.get('bar') || '';
    if (!FUT_INSTS.includes(inst) || !FUT_BARS[bar]) {
      sendJson(res, 400, { ok: false, error: 'instId/bar tidak dikenal' });
      return;
    }
    futCandles(inst, bar)
      .then((payload) => sendJson(res, 200, payload))
      .catch((err) => upstreamError(res, 'OKX Perp via server', err));
    return;
  }

  if (url.pathname === '/api/futures/evaa') {
    evaaTicker()
      .then((payload) => sendJson(res, 200, payload))
      .catch((err) => upstreamError(res, 'Gate.io Perp via server', err));
    return;
  }

  if (url.pathname === '/api/futures/evaa/candles') {
    const bar = url.searchParams.get('bar') || '';
    if (!EVAA_BARS[bar]) {
      sendJson(res, 400, { ok: false, error: 'bar tidak dikenal' });
      return;
    }
    evaaCandles(bar)
      .then((payload) => sendJson(res, 200, payload))
      .catch((err) => upstreamError(res, 'Gate.io Perp via server', err));
    return;
  }

  if (url.pathname === '/api/liquidations') {
    sendJson(res, 200, likRingkasan());
    return;
  }

  /* RAK 27: tekanan pasar 6 koin. Di belakang gerbang login yang
     sama dengan semua data (tanpa sesi 401 di atas); tamu boleh
     membaca karena GET. Tanpa parameter apa pun — simbol dan alamat
     bursa tetap di server, tidak ada yang bisa diarahkan pengguna.
     Bagian yang tersendat jadi null/stale di dalam JSON, jadi 502
     di sini hanya untuk kegagalan tak terduga perakitan. */
  if (url.pathname === '/api/tekanan') {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      req.resume(); sendJson(res, 405, { ok: false, error: 'hanya baca' }); return;
    }
    tekananPasar()
      .then((payload) => sendJson(res, 200, payload))
      .catch((err) => upstreamError(res, 'Tekanan pasar multi-bursa via server', err));
    return;
  }

  if (url.pathname === '/api/news') {
    marketNews()
      .then((payload) => sendJson(res, 200, payload))
      .catch((err) => upstreamError(res, 'RSS via server', err));
    return;
  }

  if (url.pathname === '/api/calendar') {
    economicCalendar()
      .then((payload) => sendJson(res, 200, payload))
      .catch((err) => upstreamError(res, 'Kalender ekonomi', err));
    return;
  }

  if (url.pathname === '/api/xau/daily') {
    xauDaily()
      .then((payload) => sendJson(res, 200, payload))
      .catch((err) => upstreamError(res, 'OHLC harian', err));
    return;
  }

  if (url.pathname === '/api/xau/candles') {
    const peta = { '1m': 'M1', '5m': 'M5', '15m': 'M15', '30m': 'M30', '1h': 'H1', '1d': 'D1' };
    const tf = peta[url.searchParams.get('tf') || ''];
    if (!tf) { sendJson(res, 400, { ok: false, error: 'tf tidak dikenal' }); return; }
    askXauCandles(tf)
      .then((payload) => sendJson(res, 200, payload))
      .catch((err) => upstreamError(res, 'OHLC', err));
    return;
  }

  if (url.pathname === '/api/ask') {
    if (req.method !== 'POST') { sendJson(res, 405, { ok: false, error: 'wajib POST' }); return; }
    handleAskPost(req, res);
    return;
  }

  if (url.pathname === '/events') {
    const ipSse = clientIp(req);
    if (sseClients.size >= 300 || (ssePerIp.get(ipSse) || 0) >= 10) {
      res.setHeader('Retry-After', '30');
      sendJson(res, 429, { ok: false, error: 'terlalu banyak sambungan langsung' });
      return;
    }
    ssePerIp.set(ipSse, (ssePerIp.get(ipSse) || 0) + 1);
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-store',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.write(`data: ${JSON.stringify(snapshot())}\n\n`);
    sseClients.add(res);
    const heartbeat = setInterval(() => {
      try { res.write(': ping\n\n'); } catch (_) {}
    }, 25000);
    req.on('close', () => {
      clearInterval(heartbeat);
      sseClients.delete(res);
      const sisa = (ssePerIp.get(ipSse) || 1) - 1;
      if (sisa > 0) ssePerIp.set(ipSse, sisa); else ssePerIp.delete(ipSse);
    });
    return;
  }

  if (url.pathname === '/' || url.pathname === '/index.html') {
    /* HTML bersesi = private, no-store (15 Des 2026, laporan blank
       sesudah deploy brotli): no-cache+ETag/304 membuat HP bisa
       memakai salinan lama yang tidak cocok dengan deploy baru.
       no-store memaksa halaman segar tiap buka; brotli menjaga
       ukurannya tetap kecil. */
    const varian = acceptsEncoding(req, 'br') ? indexVarian.br
      : acceptsEncoding(req, 'gzip') ? indexVarian.gzip : indexVarian.mentah;
    const headers = {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'private, no-store',
      Vary: 'Accept-Encoding',
    };
    if (varian.enc) headers['Content-Encoding'] = varian.enc;
    headers['Content-Length'] = varian.isi.length;
    res.writeHead(200, headers);
    res.end(req.method === 'HEAD' ? undefined : varian.isi);
    return;
  }
  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ ok: false, error: 'tidak ditemukan' }));
});

server.headersTimeout = 10000;   // kepala permintaan wajib utuh 10 dtk
server.requestTimeout = 30000;   // badan permintaan wajib selesai 30 dtk
server.keepAliveTimeout = 5000;
server.maxRequestsPerSocket = 1000;
server.on('clientError', (err, socket) => {
  try { socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n'); } catch (_) { socket.destroy(); }
});

/* RAK 24: mati anggun saat deploy. Railway mengirim SIGTERM ke deploy
   lama; tanpa ini sambungan SSE dan permintaan berjalan dipotong
   kasar. Berhenti menerima baru, tutup SSE agar HP menyambung ulang
   ke deploy baru, lalu keluar — pagar 8 detik agar tidak menggantung. */
let menutup = false;
for (const sinyal of ['SIGTERM', 'SIGINT']) {
  process.on(sinyal, () => {
    if (menutup) return; menutup = true;
    console.log('[server] ' + sinyal + ' diterima (pergantian deploy biasa, bukan crash) — menutup anggun, keluar 0');
    try { tutupMetaApi(null); } catch (_) {}
    try { tutupAkunMt5(); } catch (_) {}
    for (const klien of sseClients) { try { klien.end(); } catch (_) {} }
    sseClients.clear();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 8000).unref();
  });
}

server.listen(PORT, () => {
  serverListening = true;
  console.log(`Terminal XAU Render jalan di port ${PORT} (configured=${configured})`);
  connectBiquote().catch((err) => scheduleBiquote(err && err.message || err));
  connectMetaApi();
  nyalakanAkunMt5().catch(() => {}); /* RAK 31: streaming akun pemilik */
  try { likMulai(); } catch (e) { pushDiag('likuidasi gagal mulai: ' + e.message); }
});
