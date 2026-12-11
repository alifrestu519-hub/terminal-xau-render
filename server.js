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


async function connectBiquote() {
  try {
    const signalR = require('@microsoft/signalr');
    const connection = new signalR.HubConnectionBuilder().withUrl('https://biquote.io/hubs/tick').withAutomaticReconnect().build();
    connection.on('ReceiveTick', tick => acceptPrice({symbol:tick.symbol,bid:tick.bid,ask:tick.ask,timestamp:tick.timestamp,source:'biquote MT5'}));
    connection.onreconnected(async () => { await connection.invoke('Subscribe',[SYMBOL]); });
    await connection.start();
    await connection.invoke('Subscribe',[SYMBOL]);
    state.diag.push(new Date().toISOString() + ' biquote subscribed');
  } catch(err) {
    state.diag.push(new Date().toISOString() + ' biquote gagal ' + String(err && err.message || err).slice(0,200));
    setTimeout(connectBiquote,5000);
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

// Basic Auth: aktif hanya bila TERMINAL_PASSWORD terisi di env hosting.
// Username bebas (mis. restu), yang diperiksa kata sandinya. Bila env
// kosong, web tetap terbuka seperti sebelumnya agar tidak terkunci
// sebelum kata sandi diisi. Kata sandi tidak ditanam di kode.
function authorized(req) {
  if (!TERMINAL_PASSWORD) return true;
  const header = req.headers.authorization || '';
  if (!header.startsWith('Basic ')) return false;
  let decoded;
  try {
    decoded = Buffer.from(header.slice(6), 'base64').toString('utf8');
  } catch (_) {
    return false;
  }
  const idx = decoded.indexOf(':');
  if (idx < 0) return false;
  const password = decoded.slice(idx + 1);
  const a = crypto.createHash('sha256').update(password).digest();
  const b = crypto.createHash('sha256').update(TERMINAL_PASSWORD).digest();
  return crypto.timingSafeEqual(a, b);
}

// Rem tebakan kata sandi (11 Des 2026, OWASP ASVS V2.2.1: anti-brute-force,
// maks ±100 gagal/jam/akun). Hanya kegagalan yang MEMBAWA kredensial yang
// dihitung — kunjungan pertama tanpa header Authorization adalah tantangan
// normal browser, bukan tebakan. 20 gagal dalam 10 menit dari satu IP →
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

const server = http.createServer((req, res) => {
  setSecurityHeaders(req, res);
  if (TERMINAL_PASSWORD) {
    const ip = clientIp(req);
    const retryAfter = authBlockedSeconds(ip, Date.now());
    if (retryAfter > 0) {
      res.writeHead(429, {
        'Retry-After': String(retryAfter),
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end('Terlalu banyak kata sandi salah. Coba lagi dalam ' + Math.ceil(retryAfter / 60) + ' menit.');
      return;
    }
    if (!authorized(req)) {
      if (String(req.headers.authorization || '').startsWith('Basic ')) {
        recordAuthFailure(ip, Date.now());
      }
      res.writeHead(401, {
        'WWW-Authenticate': 'Basic realm="Terminal XAU", charset="UTF-8"',
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end('Wajib kata sandi.');
      return;
    }
    authFails.delete(ip); // login benar mengosongkan hitungan gagal IP ini
  }

  const url = new URL(req.url, 'http://localhost');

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
  console.log(`Terminal XAU Render jalan di port ${PORT} (configured=${configured})`);
  connectBiquote();
connectMetaApi();
});
