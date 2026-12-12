// Perekam tick hidup biquote — jalur sama server.js: hub https://biquote.io/hubs/tick,
// ReceiveTick, Subscribe(['XAUUSD']). Protokol SignalR JSON manual (Node 24 WebSocket
// native) karena @microsoft/signalr tidak terpasang lokal; kawat yang sama.
// Juga poll candle M1 tiap 5 dtk untuk mengukur kapan candle tertutup muncul di endpoint.
import fs from 'node:fs';
import path from 'node:path';
const DIR = path.dirname(new URL(import.meta.url).pathname);
const DURASI_MS = Number(process.argv[2] || 10 * 60000);
const tickOut = fs.createWriteStream(path.join(DIR, 'tick-hidup.jsonl'), { flags: 'a' });
const pollOut = fs.createWriteStream(path.join(DIR, 'poll-candle-m1.jsonl'), { flags: 'a' });
const logOut = fs.createWriteStream(path.join(DIR, 'rekam.log'), { flags: 'a' });
const catat = (m) => { const s = new Date().toISOString() + ' ' + m + '\n'; logOut.write(s); process.stdout.write(s); };
let nTick = 0, nLain = 0, berhenti = false;

async function sambung() {
  const r = await fetch('https://biquote.io/hubs/tick/negotiate?negotiateVersion=1', { method: 'POST' });
  if (!r.ok) throw new Error('negotiate HTTP ' + r.status);
  const j = await r.json();
  const tok = j.connectionToken || j.connectionId;
  const ws = new WebSocket('wss://biquote.io/hubs/tick?id=' + encodeURIComponent(tok));
  let handshake = false;
  ws.onopen = () => { catat('ws open'); ws.send(JSON.stringify({ protocol: 'json', version: 1 }) + '\x1e'); };
  ws.onmessage = (e) => {
    const terimaMs = Date.now();
    for (const p of String(e.data).split('\x1e').filter(Boolean)) {
      let m; try { m = JSON.parse(p); } catch { catat('pesan tak terparse: ' + p.slice(0, 200)); continue; }
      if (!handshake && !m.type) {
        handshake = true;
        ws.send(JSON.stringify({ type: 1, target: 'Subscribe', arguments: [['XAUUSD']], invocationId: '1' }) + '\x1e');
        catat('handshake ok, Subscribe XAUUSD terkirim');
        continue;
      }
      if (m.type === 1 && m.target === 'ReceiveTick') {
        nTick++;
        tickOut.write(JSON.stringify({ terimaMs, terimaIso: new Date(terimaMs).toISOString(), tick: m.arguments[0] }) + '\n');
      } else if (m.type === 6) { /* ping */ }
      else { nLain++; catat('pesan lain: ' + p.slice(0, 300)); }
    }
  };
  ws.onerror = (e) => catat('ws error ' + (e.message || e.type));
  ws.onclose = (e) => {
    catat('ws close ' + e.code + ' ' + (e.reason || ''));
    if (!berhenti) setTimeout(() => sambung().catch((err) => catat('sambung ulang gagal: ' + err.message)), 3000);
  };
  return ws;
}

async function pollCandle() {
  const mulaiMs = Date.now();
  try {
    const r = await fetch('https://biquote.io/api/XAUUSD/ohlc?interval=1m&limit=3');
    const j = await r.json();
    pollOut.write(JSON.stringify({ mulaiMs, selesaiMs: Date.now(), http: r.status, bars: (j.bars || []).slice(0, 3) }) + '\n');
  } catch (err) {
    pollOut.write(JSON.stringify({ mulaiMs, selesaiMs: Date.now(), error: String(err.message || err) }) + '\n');
  }
}

catat('mulai rekam durasi ' + DURASI_MS + 'ms');
const ws = await sambung();
pollCandle();
const iv = setInterval(pollCandle, 5000);
setTimeout(() => {
  berhenti = true; clearInterval(iv);
  catat('selesai: tick=' + nTick + ' pesanLain=' + nLain);
  try { ws.close(); } catch {}
  setTimeout(() => process.exit(0), 500);
}, DURASI_MS);
