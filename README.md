# Terminal XAU — Render Gratis

Terminal XAU/USD mandiri di server Render milik Restu. Server menyambung
streaming MetaApi (socket.io-client 2.5.0) ke akun MT5 PrimeXBT Restu,
menerima tick asli XAUUSD, lalu menyajikannya ke halaman terminal di HP
dan ke Muse lewat `/api/live`.

Isi halaman: bid/ask besar, grafik candle M1 yang terbentuk dari tick asli,
EMA9/EMA21, RSI14, spread, umur data jujur, status sambungan, vonis
sederhana WAIT/SIAP BUY/SIAP SELL dari posisi harga terhadap EMA, dan zona
harga yang bisa diedit serta tersimpan di HP. Panel yang belum punya data
menampilkan "menunggu tick" — tidak ada data karangan.

## Keamanan token

- Token MetaApi **tidak pernah** ditulis di kode, berkas ini, atau repo.
- Token hanya diisi Restu sendiri di Dashboard Render > Environment.
- Pakai token khusus satu akun izin baca (streaming saja) bila tersedia.
- Akun MT5 memakai kata sandi investor: baca-saja, tidak bisa trading.

## Langkah deploy (dari HP)

1. Buat akun Render gratis, lalu hubungkan akun GitHub Restu.
2. Paket ini harus masuk ke repo GitHub Restu (Muse menyiapkan berkasnya;
   push dilakukan sesudah Restu menyetujui repo tujuannya).
3. Di Render: **New > Blueprint**, pilih repo tersebut. Render membaca
   `render.yaml` dan membuat web service gratis bernama `terminal-xau`.
4. Saat diminta environment variable, isi:
   - `METAAPI_TOKEN` — token MetaApi Restu (tempel sendiri, jangan kirim ke chat).
   - `METAAPI_ACCOUNT_ID` — ID akun MetaApi Terminal XAU Restu.
5. Tekan **Apply / Deploy** dan tunggu sampai statusnya Live.
6. Buka alamat yang diberikan Render (bentuknya `https://terminal-xau-xxxx.onrender.com`)
   dari HP. Harga harus bergerak dari tick asli; umur data tampil jujur.
7. Beri tahu Muse alamat itu, supaya Muse membaca `/api/live` untuk analisis.

Catatan paket gratis: server tidur sesudah ±15 menit tanpa kunjungan dan
bangun sekitar semenit saat halaman dibuka lagi. Itu wajar untuk Render free.

## Endpoint

- `GET /` — halaman terminal untuk HP.
- `GET /events` — aliran tick ke halaman (Server-Sent Events).
- `GET /api/live` — JSON harga terakhir untuk Muse: bid, ask, harga tengah,
  spread, waktu broker, umur data, status sambungan, label sumber
  "MT5 PrimeXBT via MetaApi".
- `GET /healthz` — cek kesehatan server untuk Render.

## Environment variable

| Nama | Wajib | Keterangan |
| --- | --- | --- |
| `METAAPI_TOKEN` | ya | Token MetaApi, diisi hanya di Dashboard Render. |
| `METAAPI_ACCOUNT_ID` | ya | ID akun MetaApi Terminal XAU. |
| `METAAPI_HOST` | tidak | Default host London MetaApi. |
| `SYMBOL` | tidak | Default `XAUUSD`. |
| `PORT` | tidak | Diisi otomatis oleh Render. |

Tanpa token, server tetap jalan dan menjawab jujur "belum ada token" —
tidak mengarang harga.

## Jalan lokal (uji)

```bash
npm install
npm start
# buka http://localhost:10000
```
