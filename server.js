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

const configured = Boolean(METAAPI_TOKEN && METAAPI_ACCOUNT_ID);

const state = {
  configured,
  status: configured ? 'menyambung' : 'belum-ada-token',
  message: configured
    ? 'Menyambung ke MetaApi…'
    : 'Belum ada token — isi METAAPI_TOKEN dan METAAPI_ACCOUNT_ID di pengaturan Render.',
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

function validTick(price) {
  if (!price || price.symbol !== SYMBOL) return false;
  const bid = Number(price.bid);
  const ask = Number(price.ask);
  if (!Number.isFinite(bid) || !Number.isFinite(ask)) return false;
  if (bid <= 0 || ask <= 0 || ask < bid) return false;
  if (ask - bid > 10) return false;
  // Rentang wajar XAUUSD; buang nilai sampah seperti bid=1.
  if (bid < 500 || bid > 20000) return false;
  return true;
}

function acceptPrice(price) {
  if (!validTick(price)) return;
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
    receivedAt: new Date().toISOString(),
  };
  state.status = 'hidup';
  state.message = 'Tick diterima dari ' + state.tick.source + '.';
  state.lastError = null;
  broadcast();
}

function scheduleReconnect(reason) {
  if (!configured || reconnectTimer) return; // single-flight
  state.reconnectAttempt += 1;
  const delay = Math.min(30000, 1000 * 2 ** Math.min(state.reconnectAttempt - 1, 5));
  setStatus('menyambung-ulang',
    `Sambungan MetaApi terputus (${reason}). Mencoba lagi dalam ${Math.round(delay / 1000)} detik…`,
    reason);
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    connectMetaApiSocket();
  }, delay);
  if (reconnectTimer.unref) reconnectTimer.unref();
}

let sdkStarted = false;
async function connectMetaApiSdk() {
  if (sdkStarted) return;
  sdkStarted = true;
  try {
    const MetaApi = require('metaapi.cloud-sdk').default;
    const api = new MetaApi(METAAPI_TOKEN);
    const account = await api.metatraderAccountApi.getAccount(METAAPI_ACCOUNT_ID);
    state.diag.push(new Date().toISOString() + ' sdk account mode=' + account.synchronizationMode);
    const connection = account.getStreamingConnection();
    await connection.connect();
    state.connectedAt = new Date().toISOString();
    await Promise.race([connection.waitSynchronized(), new Promise((_,rej)=>setTimeout(()=>rej(new Error('waitSynchronized timeout')),45000))]);
    state.diag.push(new Date().toISOString() + ' sdk synchronized');
    await connection.subscribeToMarketData(SYMBOL);
    state.diag.push(new Date().toISOString() + ' sdk subscribed');
    setInterval(() => {
      try {
        const price = connection.terminalState.price(SYMBOL);
        if (price) acceptPrice({ symbol: SYMBOL, bid: price.bid, ask: price.ask, brokerTime: price.brokerTime, time: price.time });
      } catch (_) {}
    }, 250);
  } catch (err) {
    state.sdkError = 'sdk gagal ' + String(err && err.message || err).slice(0, 300);
    state.diag.push(new Date().toISOString() + ' ' + state.sdkError);
    sdkStarted = false;
    connectMetaApiSocket();
  }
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
  connectMetaApiSdk();
}

function connectMetaApiSocket() {
  if (!configured || connecting || socket) return; // single-flight
  connecting = true;
  setStatus('menyambung', 'Menyambung ke MetaApi…', null);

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
    setStatus('tersambung', 'Tersambung ke MetaApi, berlangganan XAUUSD…', null);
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
    state.diag.push('processingError '+JSON.stringify(err).slice(0,300)); setStatus('gagal', `MetaApi menolak permintaan: ${msg}`, String(msg));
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

/* ===== Proxy Futures OKX same-origin =====
   HP Restu gagal mengambil data segar langsung dari OKX (jaringan/CORS/geo
   di sisi HP rawan), jadi halaman mengambil dari server sendiri dan server
   yang bicara ke OKX. Cache sangat singkat + dedupe permintaan bersamaan
   agar tidak membanjiri OKX. Data tidak dikarang: gagal = error jujur,
   atau cache lama ditandai stale dengan waktu ambil aslinya. */
const FUT_INSTS = ['BTC-USDT-SWAP', 'ETH-USDT-SWAP', 'SOL-USDT-SWAP', 'DOGE-USDT-SWAP', 'HYPE-USDT-SWAP'];
const FUT_BARS = { '1m': 1, '5m': 1, '15m': 1, '1H': 1 };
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
      const j = await okxGetJson('/api/v5/market/ticker?instId=' + encodeURIComponent(inst));
      const d = j && Array.isArray(j.data) && j.data[0];
      if (!d || !Number.isFinite(Number(d.last))) throw new Error('ticker kosong ' + inst);
      return d;
    }));
    return { ok: true, source: 'OKX Perp via server', fetchedAt: new Date().toISOString(), data: rows };
  });
}

function futCandles(inst, bar) {
  return futProxy('candles:' + inst + ':' + bar, 10000, async () => {
    const j = await okxGetJson('/api/v5/market/candles?instId=' + encodeURIComponent(inst) + '&bar=' + encodeURIComponent(bar) + '&limit=120');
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
const EVAA_BARS = { '1m': '1m', '5m': '5m', '15m': '15m', '1H': '1h' };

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
    const j = await gateGetJson('/api/v4/futures/usdt/candlesticks?contract=EVAA_USDT&interval=' + EVAA_BARS[bar] + '&limit=120');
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
      source: 'Federal Reserve + FXStreet + Investing (RSS via server)',
      fetchedAt: new Date().toISOString(),
      sources: settled.map((s) => ({ name: s.name, ok: s.ok, error: s.error || null, count: s.items.length })),
      items,
    };
  });
}

function economicCalendar() {
  return futProxy('calendar:upcoming', 3 * 60 * 1000, async () => {
    const [highText, mediumText] = await Promise.all([
      httpsGetText('biquote.io', '/api/calendar/upcoming?limit=30&importance=high', 'biquote'),
      httpsGetText('biquote.io', '/api/calendar/upcoming?limit=40&importance=medium', 'biquote'),
    ]);
    let rows = [];
    for (const text of [highText, mediumText]) {
      try { const j = JSON.parse(text); if (Array.isArray(j)) rows = rows.concat(j); } catch (_) { /* satu jalur rusak tidak menjatuhkan yang lain */ }
    }
    const seen = new Set();
    const events = rows
      .filter((e) => e && Number.isFinite(Date.parse(e.time)) && e.name)
      .filter((e) => { const k = e.id || e.time + e.name; if (seen.has(k)) return false; seen.add(k); return true; })
      .sort((a, b) => Date.parse(a.time) - Date.parse(b.time))
      .map((e) => ({
        id: e.id || null, time: e.time, currency: e.currency || '', countryCode: e.countryCode || '',
        name: String(e.name).slice(0, 160), importance: e.importance || '', type: e.type || '',
        unit: e.unit || '', digits: Number.isFinite(Number(e.digits)) ? Number(e.digits) : 2,
        actual: e.actual == null ? null : Number(e.actual),
        forecast: e.forecast == null ? null : Number(e.forecast),
        previous: e.previous == null ? null : Number(e.previous),
      }));
    if (!events.length) throw new Error('kalender kosong');
    return { ok: true, source: 'Kalender biquote via server', fetchedAt: new Date().toISOString(), events };
  });
}

function xauDaily() {
  return futProxy('xau:daily', 5 * 60 * 1000, async () => {
    const text = await httpsGetText('biquote.io', '/api/XAUUSD/ohlc?interval=1d&limit=3', 'biquote');
    const j = JSON.parse(text);
    if (!j || !Array.isArray(j.bars) || !j.bars.length) throw new Error('candle harian kosong');
    return { ok: true, source: 'OHLC harian biquote via server', fetchedAt: new Date().toISOString(), bars: j.bars };
  });
}

function sendJson(res, status, payload) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(payload));
}

/* ===== Penampung laporan CSP Report-Only (hanya memori, maks 20) =====
   Browser mengirim POST JSON { "csp-report": {...} } saat kebijakan
   kandidat dilanggar. Disimpan ringkas (direktif + URI terblokir) agar
   /healthz bisa menunjukkan hasil triase tanpa membuka log server.
   Batas isi 8 KB + maks 20 entri: endpoint ini tidak bisa dipakai
   membanjiri disk/memori. */
const cspReports = [];
function recordCspReport(rep) {
  const item = {
    at: new Date().toISOString(),
    directive: String(rep['violated-directive'] || rep['effective-directive'] || '').slice(0, 120),
    blocked: String(rep['blocked-uri'] || '').slice(0, 200),
    disposition: String(rep.disposition || 'report'),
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

function passwordMatches(candidate) {
  const a = crypto.createHash('sha256').update(String(candidate || '')).digest();
  const b = crypto.createHash('sha256').update(TERMINAL_PASSWORD).digest();
  return crypto.timingSafeEqual(a, b);
}

function makeSessionToken(now) {
  const payload = 'v1.' + (now + SESSION_MS) + '.' + crypto.randomBytes(16).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_KEY).update(payload).digest('base64url');
  return payload + '.' + sig;
}

function validSessionToken(token, now) {
  if (!SESSION_KEY || typeof token !== 'string' || token.length > 200) return false;
  const parts = token.split('.');
  if (parts.length !== 4 || parts[0] !== 'v1') return false;
  const exp = Number(parts[1]);
  if (!Number.isFinite(exp) || exp <= now || exp > now + SESSION_MS + 60000) return false;
  const payload = parts.slice(0, 3).join('.');
  const expected = crypto.createHmac('sha256', SESSION_KEY).update(payload).digest();
  let given;
  try { given = Buffer.from(parts[3], 'base64url'); } catch (_) { return false; }
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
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

function authorized(req) {
  if (!TERMINAL_PASSWORD) return true;
  return validSessionToken(cookieValue(req, SESSION_COOKIE), Date.now());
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
function clientIp(req) {
  const real = String(req.headers['x-real-ip'] || '').trim().slice(0, 64);
  return real || req.socket.remoteAddress || 'unknown';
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

// Header keamanan dasar untuk SEMUA respons (halaman, API, SSE, 401, 404).
// Terminal tidak memakai kamera/mikrofon/lokasi/pembayaran, jadi dimatikan.
// CSP bertahap (11 Des 2026): kebijakan kandidat dikirim sebagai
// Content-Security-Policy-Report-Only — browser MELAPORKAN pelanggaran ke
// /api/csp-report TANPA memblokir apa pun, jadi streaming/chart/menu tidak
// bisa putus oleh header ini. Daftar asal disusun dari inventaris nyata
// halaman: skrip/gaya inline (2 blok script, 1 blok style, 6 onclick,
// 2 atribut style — sengaja TIDAK diizinkan agar laporan menunjukkan
// seberapa besar pekerjaan migrasi nonce nanti), fetch biquote + OKX
// langsung (cadangan), dan WebSocket OKX. Bila laporan sepi seminggu,
// naikkan ke Content-Security-Policy yang menegakkan.
// COOP (11 Des 2026, OWASP HTTP Headers): Cross-Origin-Opener-Policy
// same-origin mengisolasi jendela terminal dari dokumen lintas-asal —
// situs lain yang membuka terminal (atau dibuka darinya) tidak lagi
// memegang referensi window yang bisa dipakai tabnabbing/XS-Leaks.
// Aman di sini: halaman tidak memakai window.open/popup/OAuth sama
// sekali (terverifikasi grep), jadi tidak ada alur yang putus.
// HSTS bertahap (11 Des 2026, OWASP/MDN): browser yang pernah menerima
// header ini lewat HTTPS menolak membuka host yang sama lewat HTTP polos
// selama max-age, menutup serangan penurunan HTTPS->HTTP di jaringan umum.
// Mulai 1 minggu TANPA includeSubDomains/preload (preload nyaris permanen
// dan domain *.up.railway.app bukan milik kita); naikkan bertahap bila
// seminggu bersih. Hanya dikirim bila edge menyatakan skema https —
// Railway menimpa X-Forwarded-Proto dengan 'https' untuk trafik publik,
// dan browser memang mengabaikan HSTS yang datang lewat HTTP polos.
const CSP_REPORT_ONLY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self' https://biquote.io https://www.okx.com wss://ws.okx.com:8443 wss://ws.okx.com:443",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'self'",
  'report-uri /api/csp-report',
].join('; ');
function setSecurityHeaders(req, res) {
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  if (proto === 'https') res.setHeader('Strict-Transport-Security', 'max-age=604800');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Content-Security-Policy-Report-Only', CSP_REPORT_ONLY);
}

// Halaman login: satu berkas inline penuh (tanpa aset luar, jadi tidak ada
// rute publik tambahan selain /login sendiri). Ruang angkasa obsidian-emas
// sejalan terminal, watermark RGJPROJECT besar transparan di belakang,
// bintang ringan yang menghormati pengaturan gerak dikurangi di HP.
function loginPage(errorText) {
  const errorHtml = errorText
    ? '<div class="error" role="alert">' + errorText + '</div>'
    : '';
  return `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#05070f">
<meta name="color-scheme" content="dark">
<meta name="robots" content="noindex, nofollow">
<title>RGJPROJECT · Terminal XAU</title>
<style>
*{box-sizing:border-box;margin:0;padding:0}
:root{--gold:#c9a96a;--gold2:#e8d29e;--gold-deep:#8a7143;--text:#ece6d4;--muted:#9aa0b4;
--serif:Georgia,'Times New Roman',serif;--sans:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;
--mono:ui-monospace,'SF Mono',SFMono-Regular,Menlo,Consolas,monospace}
html,body{min-height:100%}
body{font-family:var(--sans);color:var(--text);overflow-x:hidden;
min-height:100vh;min-height:100svh;display:flex;align-items:center;justify-content:center;
padding:28px 18px calc(28px + env(safe-area-inset-bottom));
background:
radial-gradient(1100px 560px at 50% -12%,rgba(201,169,106,.16),transparent 62%),
radial-gradient(900px 700px at 88% 18%,rgba(38,52,110,.38),transparent 65%),
radial-gradient(800px 640px at 6% 88%,rgba(64,38,96,.30),transparent 65%),
radial-gradient(600px 420px at 50% 112%,rgba(201,169,106,.08),transparent 70%),
linear-gradient(180deg,#070a16 0%,#05070f 46%,#03040a 100%)}
#stars{position:fixed;inset:0;width:100%;height:100%;pointer-events:none}
.watermark{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:0;
font-family:var(--serif);font-weight:700;font-size:clamp(54px,13.5vw,190px);letter-spacing:.08em;
white-space:nowrap;pointer-events:none;user-select:none;color:transparent;
-webkit-text-stroke:1.5px rgba(201,169,106,.32)}
.horizon{position:fixed;left:50%;bottom:-46vw;transform:translateX(-50%);width:130vw;height:60vw;
border-radius:50%;pointer-events:none;z-index:0;
background:radial-gradient(closest-side,rgba(20,26,52,.9) 78%,rgba(201,169,106,.35) 92%,transparent 100%);
box-shadow:0 -30px 120px rgba(201,169,106,.12)}
.card{position:relative;z-index:1;width:min(424px,100%);padding:38px 34px 30px;border-radius:26px;
background:linear-gradient(168deg,rgba(26,30,50,.80),rgba(7,9,17,.90) 58%,rgba(4,5,11,.94));
border:1px solid rgba(201,169,106,.36);
box-shadow:0 44px 110px rgba(0,0,0,.78),0 6px 26px rgba(0,0,0,.55),inset 0 1px 0 rgba(255,248,225,.14);
backdrop-filter:blur(20px) saturate(1.15);-webkit-backdrop-filter:blur(20px) saturate(1.15);overflow:hidden}
.card:before{content:"";position:absolute;inset:0 0 auto;height:2px;
background:linear-gradient(90deg,transparent,var(--gold-deep) 18%,var(--gold2) 50%,var(--gold-deep) 82%,transparent)}
.crest{display:flex;flex-direction:column;align-items:center;text-align:center;gap:0}
.ring{width:74px;height:74px;border-radius:50%;display:grid;place-items:center;position:relative;
font-family:var(--serif);font-size:25px;font-weight:700;letter-spacing:.04em;color:var(--gold2);
background:radial-gradient(circle at 34% 28%,rgba(232,210,158,.22),rgba(10,12,22,.95) 68%);
border:1px solid rgba(201,169,106,.75);
box-shadow:0 0 0 5px rgba(201,169,106,.08),0 0 44px rgba(201,169,106,.22),inset 0 1px 0 rgba(255,248,225,.3)}
.ring:after{content:"";position:absolute;inset:5px;border-radius:50%;border:1px solid rgba(201,169,106,.34)}
h1{font-family:var(--serif);font-size:27px;font-weight:700;letter-spacing:.24em;margin:20px 0 0 .24em;
background:linear-gradient(180deg,#f4e7c3,var(--gold) 62%,var(--gold-deep));
-webkit-background-clip:text;background-clip:text;color:transparent}
.sub{margin-top:9px;font-size:10px;font-weight:800;letter-spacing:.34em;text-transform:uppercase;color:#a99a76}
.rule{display:flex;align-items:center;gap:12px;margin:24px 4px 22px}
.rule:before,.rule:after{content:"";flex:1;height:1px;background:linear-gradient(90deg,transparent,rgba(201,169,106,.5))}
.rule:after{background:linear-gradient(90deg,rgba(201,169,106,.5),transparent)}
.rule span{width:6px;height:6px;transform:rotate(45deg);background:var(--gold);box-shadow:0 0 12px rgba(232,210,158,.9)}
.error{margin-bottom:16px;padding:12px 14px;border-radius:14px;font-size:13px;line-height:1.55;
color:#f2b8b4;background:rgba(150,44,40,.16);border:1px solid rgba(224,99,95,.45)}
label{display:block;font-size:10px;font-weight:800;letter-spacing:.22em;text-transform:uppercase;
color:#b7a67f;margin:0 2px 8px}
.field{position:relative;margin-bottom:16px}
input{width:100%;min-height:54px;padding:14px 16px;border-radius:15px;outline:none;
background:rgba(3,5,10,.82);color:var(--text);font-size:16px;font-family:var(--sans);
border:1px solid rgba(201,169,106,.28);box-shadow:inset 0 2px 10px rgba(0,0,0,.55);
transition:border-color .16s ease,box-shadow .16s ease}
input:focus{border-color:var(--gold);box-shadow:0 0 0 4px rgba(201,169,106,.15),inset 0 2px 10px rgba(0,0,0,.55)}
input::placeholder{color:#5d6378}
#password{padding-right:86px;font-family:var(--mono)}
.peek{position:absolute;right:6px;top:50%;transform:translateY(-50%);min-height:42px;padding:0 14px;
border:0;border-radius:11px;background:rgba(201,169,106,.10);color:var(--gold2);cursor:pointer;
font-size:10px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;font-family:var(--sans)}
.hint{font-size:11.5px;color:#7d8398;line-height:1.6;margin:-6px 2px 18px}
.enter{width:100%;min-height:56px;border:0;border-radius:16px;cursor:pointer;
font-family:var(--sans);font-size:13px;font-weight:900;letter-spacing:.26em;text-transform:uppercase;color:#1c1405;
background:linear-gradient(180deg,#f0dcab,var(--gold) 55%,#a9884e);
box-shadow:0 16px 38px rgba(201,169,106,.26),inset 0 1px 0 rgba(255,250,230,.85),inset 0 -1px 0 rgba(90,68,28,.55);
transition:filter .16s ease,transform .16s ease}
.enter:hover{filter:brightness(1.07)}
.enter:active{transform:translateY(1px)}
.enter[disabled]{opacity:.65;cursor:wait}
.foot{margin-top:22px;text-align:center;font-size:11px;line-height:1.7;color:#7d8398}
.foot b{color:#cbbd97;font-weight:700}
.lock{display:inline-flex;align-items:center;gap:7px;margin-top:14px;padding:7px 13px;border-radius:999px;
border:1px solid rgba(201,169,106,.30);background:rgba(201,169,106,.07);
font-size:9.5px;font-weight:800;letter-spacing:.20em;text-transform:uppercase;color:#cbbd97}
.lock i{width:6px;height:6px;border-radius:50%;background:#34c58e;box-shadow:0 0 10px rgba(52,197,142,.95)}
@media(max-width:480px){.card{padding:32px 22px 26px;border-radius:22px}h1{font-size:22px}
.watermark{font-size:17.5vw}.ring{width:66px;height:66px;font-size:22px}}
</style>
</head>
<body>
<canvas id="stars" aria-hidden="true"></canvas>
<div class="watermark" aria-hidden="true">RGJPROJECT</div>
<div class="horizon" aria-hidden="true"></div>
<main class="card">
  <div class="crest">
    <div class="ring" aria-hidden="true">RG</div>
    <h1>RGJPROJECT</h1>
    <div class="sub">Terminal XAU · Akses Pribadi</div>
  </div>
  <div class="rule" aria-hidden="true"><span></span></div>
  ${errorHtml}
  <form method="post" action="/login" id="loginForm">
    <label for="username">Nama pengguna</label>
    <div class="field"><input id="username" name="username" type="text" value="restu" autocomplete="username" autocapitalize="none" spellcheck="false"></div>
    <label for="password">Kata sandi</label>
    <div class="field">
      <input id="password" name="password" type="password" autocomplete="current-password" required autofocus placeholder="Kata sandi terminal">
      <button class="peek" type="button" id="peek" aria-label="Tampilkan kata sandi">Lihat</button>
    </div>
    <p class="hint">Nama pengguna bebas — yang diperiksa kata sandi terminalmu.</p>
    <button class="enter" type="submit" id="enter">Masuk Terminal</button>
  </form>
  <div class="foot">
    Sekali masuk, <b>sesi aman 30 hari</b> di perangkat ini.<br>
    Bisa keluar kapan pun dari dalam terminal.
    <br><span class="lock"><i></i>Sambungan terenkripsi</span>
  </div>
</main>
<script>
(function(){
  var pw=document.getElementById('password'),peek=document.getElementById('peek');
  peek.addEventListener('click',function(){
    var show=pw.type==='password';
    pw.type=show?'text':'password';
    peek.textContent=show?'Sembunyi':'Lihat';
    peek.setAttribute('aria-label',show?'Sembunyikan kata sandi':'Tampilkan kata sandi');
    pw.focus();
  });
  document.getElementById('loginForm').addEventListener('submit',function(){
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
})();
</script>
</body>
</html>`;
}

function sendLogin(req, res, status, errorText, extraHeaders) {
  const body = Buffer.from(loginPage(errorText), 'utf8');
  res.writeHead(status, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': body.length,
    ...(extraHeaders || {}),
  });
  res.end(req.method === 'HEAD' ? undefined : body);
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
    if (size > 4096) { tooBig = true; return; }
    chunks.push(chunk);
  });
  req.on('end', () => {
    if (tooBig) { sendLogin(req, res, 413, 'Kiriman terlalu besar.'); return; }
    let password = '';
    try {
      password = new URLSearchParams(Buffer.concat(chunks).toString('utf8')).get('password') || '';
    } catch (_) { password = ''; }
    if (!passwordMatches(password)) {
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
    res.writeHead(303, {
      Location: '/',
      'Cache-Control': 'no-store',
      'Set-Cookie': sessionCookieHeader(req, makeSessionToken(Date.now()), SESSION_MS / 1000),
    });
    res.end();
  });
}

const server = http.createServer((req, res) => {
  setSecurityHeaders(req, res);
  let url;
  try {
    url = new URL(req.url, 'http://localhost');
  } catch (_) {
    sendJson(res, 400, { ok: false, error: 'alamat rusak' });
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
      // SameSite=Lax agar situs lain tidak bisa mengeluarkan Restu diam-diam.
      req.resume();
      res.writeHead(303, {
        Location: '/login',
        'Cache-Control': 'no-store',
        'Set-Cookie': sessionCookieHeader(req, '', 0),
      });
      res.end();
      return;
    }
    if (!authorized(req)) {
      // Semua rute lain terkunci: halaman dialihkan ke login, data dan
      // streaming dibalas 401 agar tidak ada angka yang bocor.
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

  if (url.pathname === '/healthz') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    const nowMs = Date.now();
    let authBlockedCount = 0;
    for (const rec of authFails.values()) if (rec.blockedUntil > nowMs) authBlockedCount += 1;
    res.end(JSON.stringify({ ok: true, status: state.status, configured, cspReportCount: cspReports.length, cspReportLast: cspReports.slice(-5), authBlockedCount }));
    return;
  }

  if (req.method === 'POST' && url.pathname === '/api/csp-report') {
    let size = 0;
    const chunks = [];
    let tooBig = false;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 8192) { tooBig = true; return; }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (tooBig) { sendJson(res, 413, { ok: false, error: 'laporan terlalu besar' }); return; }
      let body;
      try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch (_) { sendJson(res, 400, { ok: false, error: 'JSON rusak' }); return; }
      const rep = body && (body['csp-report'] || body);
      if (!rep || typeof rep !== 'object') { sendJson(res, 400, { ok: false, error: 'bukan laporan CSP' }); return; }
      recordCspReport(rep);
      res.writeHead(204);
      res.end();
    });
    return;
  }

  if (url.pathname === '/api/live') {
    res.writeHead(200, {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': '*',
    });
    res.end(JSON.stringify(snapshot()));
    return;
  }

  if (url.pathname === '/api/futures/tickers') {
    futTickers()
      .then((payload) => sendJson(res, 200, payload))
      .catch((err) => sendJson(res, 502, { ok: false, source: 'OKX Perp via server', error: String(err && err.message || err).slice(0, 160) }));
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
      .catch((err) => sendJson(res, 502, { ok: false, source: 'OKX Perp via server', error: String(err && err.message || err).slice(0, 160) }));
    return;
  }

  if (url.pathname === '/api/futures/evaa') {
    evaaTicker()
      .then((payload) => sendJson(res, 200, payload))
      .catch((err) => sendJson(res, 502, { ok: false, source: 'Gate.io Perp via server', error: String(err && err.message || err).slice(0, 160) }));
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
      .catch((err) => sendJson(res, 502, { ok: false, source: 'Gate.io Perp via server', error: String(err && err.message || err).slice(0, 160) }));
    return;
  }

  if (url.pathname === '/api/news') {
    marketNews()
      .then((payload) => sendJson(res, 200, payload))
      .catch((err) => sendJson(res, 502, { ok: false, source: 'RSS via server', error: String(err && err.message || err).slice(0, 160) }));
    return;
  }

  if (url.pathname === '/api/calendar') {
    economicCalendar()
      .then((payload) => sendJson(res, 200, payload))
      .catch((err) => sendJson(res, 502, { ok: false, source: 'Kalender biquote via server', error: String(err && err.message || err).slice(0, 160) }));
    return;
  }

  if (url.pathname === '/api/xau/daily') {
    xauDaily()
      .then((payload) => sendJson(res, 200, payload))
      .catch((err) => sendJson(res, 502, { ok: false, source: 'OHLC harian biquote via server', error: String(err && err.message || err).slice(0, 160) }));
    return;
  }

  if (url.pathname === '/events') {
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
    });
    return;
  }

  if (url.pathname === '/' || url.pathname === '/index.html') {
    // Vary: Accept-Encoding wajib agar cache perantara tidak menyerahkan
    // badan terkompresi ke klien yang tidak bisa membukanya.
    const headers = {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      Vary: 'Accept-Encoding',
    };
    let body = indexBuf;
    if (acceptsEncoding(req, 'br')) {
      body = indexBrotli;
      headers['Content-Encoding'] = 'br';
    } else if (acceptsEncoding(req, 'gzip')) {
      body = indexGzip;
      headers['Content-Encoding'] = 'gzip';
    }
    headers['Content-Length'] = body.length;
    res.writeHead(200, headers);
    res.end(body);
    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ ok: false, error: 'tidak ditemukan' }));
});

server.listen(PORT, () => {
  serverListening = true;
  console.log(`Terminal XAU Render jalan di port ${PORT} (configured=${configured})`);
  connectBiquote().catch((err) => scheduleBiquote(err && err.message || err));
  connectMetaApi();
});
