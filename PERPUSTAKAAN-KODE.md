# Perpustakaan Kode Terminal XAU RGJPROJECT

Dibuat 11 Desember 2026 atas perintah Restu: supaya perintah "ubah / ganti /
tambah" langsung menuju raknya, cepat dan kecil risiko merusak bagian lain.
**Rak bisa ditambah kapan pun** — lihat aturan di bawah.

Dua berkas besar, sengaja tidak dibongkar karena sedang jalan:
- `index.html` — tampilan (CSS di atas, HTML, lalu 3 blok skrip)
- `server.js` — server Node (harga, proxy, agen, login, endpoint)

Cara memakai: cari teks penanda raknya, mis. `RAK 06`, di kedua berkas.
Nomor baris sengaja TIDAK dipakai sebagai patokan (bergeser tiap suntingan);
patokannya penanda rak + nama fungsi/ID di tabel ini.

## Daftar rak

### RAK 01 — Login & sesi RGJPROJECT
- Fungsi: halaman /login ruang angkasa, sesi cookie 30 hari, Keluar, rem tebakan.
- Berkas: `server.js` (`loginPage`, `makeSessionToken`, `validSessionToken`,
  `authorized`, `handleLoginPost`, `SESSION_MS`, `authFails`); tombol Keluar
  di `index.html` (cari "tombol Keluar sesi").
- Jangan disentuh: kata sandi hanya env `TERMINAL_PASSWORD`; kunci sesi
  diturunkan dari kata sandi (deploy tidak memaksa login ulang); env kosong =
  terbuka untuk uji lokal.
- Uji: tanpa sesi 303/401, salah 401, benar 303+cookie, tebakan ke-21 429, logout mengunci.
- Perintah Restu: "login", "masuk ulang", "keluar", "kata sandi".

### RAK 02 — Keamanan server (+02b tahan serangan)
- Fungsi: header keamanan, CSP laporan, HSTS, COOP, batas laju/ukuran/sambungan, penjaga crash.
- Berkas: `server.js` (`setSecurityHeaders`, `CSP_REPORT_ONLY`, `RATE_LIMITS`,
  `rateLimited`, `logProcessError`, penjaga proses di atas).
- Jangan disentuh: CSP masih Report-Only (menegakkan tanpa migrasi = skrip inline mati);
  uncaughtException sebelum listen tetap exit 1.
- Uji: uji bobol lokal (payload besar 413, URL raksasa 414, DELETE 405, traversal 404).
- Perintah: "aman", "hacker", "down", "bobol", "celah".

### RAK 03 — Streaming XAU
- Fungsi: tick biquote SignalR + reconnect backoff, MetaApi cadangan, SSE ke halaman, umur/BASI, kilat tick.
- Berkas: `server.js` (`connectBiquote`, `scheduleBiquote`, `acceptPrice`,
  `broadcast`, `connectMetaApi`); `index.html` (`onTick`, `EventSource('/events')`,
  `tickAge`, `flashTick`, banner `offlineBar`).
- Jangan disentuh: sesudah reconnect wajib berlangganan ulang; label sumber jujur
  (biquote MT5 bukan PrimeXBT Restu); jangan karang gerak di antara tick.
- Uji: tick nyata masuk, umur kecil, biquote mati = situs tetap hidup berlabel BASI.
- Perintah: "harga mati", "basi", "tidak bergerak", "streaming".

### RAK 04 — Grafik utama
- Fungsi: candle canvas, EMA9/21, timeframe, zoom cubit, geser, crosshair, ruang kanan.
- Berkas: `index.html` (`drawChart`, `loadTF`, `drawCrosshair`, `window.__zoom/__panX/__panY/__chartScale`).
- Jangan disentuh: tinggi grafik `svh` bukan `dvh` (RAK 11b); sentuhan canvas
  direbut RAK 06 hanya saat mode gambar hidup.
- Uji: zoom/geser/crosshair headless HP, ganti timeframe.
- Perintah: "grafik", "candle", "zoom", "geser grafik".

### RAK 05 — Pemilih simbol
- Fungsi: tombol GANTI SIMBOL di dalam grafik pojok kiri atas, popup 7 koin, harga/candle per simbol.
- Berkas: `index.html` (`pilihSimbol`, `symRenderPopup`, `symBukaPopup`,
  `loadSymbolCandles`, `SYM_CFG`, `chartSym`); candle server RAK 07/14.
- Jangan disentuh: gambar terpisah per simbol; kunci XAU lama `xau-drawings-v1`;
  panel khusus emas berlabel jelas saat kripto aktif.
- Uji: ketuk tombol, popup utuh, ganti BTC lalu kembali XAU.
- Perintah: "ganti koin", "daftar koin", "BTC di beranda".

### RAK 06 — Alat gambar
- Fungsi: tren, mendatar, kotak, Fibonacci, panah, ray, bebas; seret tengah =
  pindah, seret ujung = ubah arah; salin/kunci/sembunyi/ketebalan.
- Berkas: `index.html` (blok "alat gambar v2": `loadDrawings`, `paint`,
  `handlesOf`, `startEdit`, `applyEdit`, `KEY()`).
- Jangan disentuh: titik disimpan waktu+harga, bukan piksel; mode mati grafik normal.
- Uji: buat, geser badan, seret pegangan, muat ulang, zoom.
- Perintah: "gambar", "garis", "Fibonacci", "coret".
- **RAK 06b Analisis AI grafik** (11 Des 2026): tombol `aiChartBtn` di bilah gambar;
  sekali ketuk menggambar lapisan otomatis terpisah dari candle nyata simbol+TF
  aktif — kotak zona permintaan/penawaran, kotak TP hijau/SL merah tembus pandang,
  breakout emas putus-putus, lantai/atap, entry acuan (`__drawAiAnalysis`,
  `__aiChartPrices`). Tulisan analisis di `aiChartPanel` panel kanan dekat globe
  sesi (HP tepat sesudah panel globe, tidak menimpa candle): RR, jarak
  entry-TP/SL (harga+persen+×ATR), ATR/volatilitas, MA20/EMA9/21, RSI, swing,
  rentang, sesi XAU, dasar tiap level dan alasan bahasa sederhana.
  Sembunyikan/Hapus hanya lapisan AI, gambar tangan tidak disentuh; ganti
  simbol/timeframe analisis lama otomatis sembunyi. Peta level, bukan jaminan
  dan bukan perintah entry. Lantai/atap 120 candle sengaja tidak ikut skala
  grafik agar candle tidak memampat.
  Sejak 11 Des sore (keluhan "kebanyakan hanya buy"): long di support DAN
  short pendek di resisten selalu dihitung cermin (`buatSkenario`, `A.skenario`,
  `A.utama`); skor tren hanya memilih utama, sideways tepi terdekat/RR.
  Grafik satu lapisan lewat tombol Utama/Long/Short pendek (`lapisan`,
  `skenTampil`), panel memuat keduanya + pemicu/pembatal; sisi tanpa zona
  atau RR<1,3 = tidak layak, level tidak dikarang.

### RAK 07 — Futures & EVAA
- Fungsi: BTC/ETH/SOL/DOGE/HYPE OKX, EVAA Gate, panel Posisi Futures Ku (margin sama Gate), chart koin.
- Berkas: `server.js` (`futTickers`, `futCandles`, `evaaTicker`, `evaaCandles`,
  whitelist `FUT_INSTS/FUT_BARS/EVAA_BARS`); `index.html` ("Futures lima koin",
  "EVAA Gate.io + Posisi Futures Ku", "Chart candle koin").
- Jangan disentuh: EVAA bukan anggota indeks 5 koin; ROI dari margin awal;
  data rusak tidak menghapus angka terakhir; tidak ada tombol trading sungguhan.
- Uji: endpoint live/stub, hitungan PnL pada mark layar, sesuaikan posisi.
- Perintah: "EVAA", "posisi ku", "futures", "koin".

### RAK 08 — Berita, kalender, WASPADA
- Fungsi: kalender biquote (aktual/perkiraan/sebelumnya), banner WASPADA <60 menit,
  judul Fed/FXStreet/Investing, wawasan pasar.
- Berkas: `server.js` (`marketNews`, `economicCalendar`, `NEWS_SOURCES`,
  `cleanNewsText`); `index.html` blok skrip ketiga + CSS RAK 08.
- Jangan disentuh: sanitasi teks berita; penjelasan peristiwa umum, bukan ramalan;
  satu sumber gagal tidak menjatuhkan yang lain.
- Uji: endpoint 200, banner dengan data tiruan berita dekat.
- Perintah: "berita", "kalender", "WASPADA", "FOMC/CPI".

### RAK 09 — Tim agen Tanya AI
- Fungsi: Agen Emas/Berita/Kripto/Risiko/Penjaga + Koordinator, analisis mendalam,
  balon obrolan melayang.
- Berkas: `server.js` (`agentEmas`, `agentBerita`, `agentKripto`, `agentRisiko`,
  `agentPenjaga`, `askCoordinator`, `handleAskPost`, blok `askDeep*`);
  `index.html` RAK 09 + "Balon obrolan mengambang".
- Jangan disentuh: hanya sumber tetap ber-whitelist, pertanyaan tidak pernah jadi
  alamat/kode, tanpa label buy/sell, colokan AI luar mati tanpa keputusan Restu,
  jurnal/gambar tidak dikirim keluar.
- Uji: pertanyaan nyata tiap agen, script/alamat bebas 400, laju 429.
- Perintah: "tanya AI", "agen", "analisis mendalam", "balon".

### RAK 10 — Rencana, jurnal, zona
- Fungsi: rencana entry stabil (swing/ATR), simpan rencana, menang/kalah, zona harga.
- Berkas: `index.html` (`computePlan`, `renderPlan`, `renderJournal`,
  `renderZones`; simpanan `xau-journal-v1`, `xau-zones-v1`).
- Jangan disentuh: rencana tidak berdenyut (hitung ulang maks tiap 5 detik);
  tanpa label siap buy/sell/wait.
- Uji: simpan/tandai/hapus, muat ulang tetap.
- Perintah: "jurnal", "rencana", "zona", "entry".

### RAK 11 — Tema & tampilan (+11b gulir HP)
- Fungsi: obsidian-emas, panel kaca, watermark RGJPROJECT, bintang, menu melayang, gulir.
- Berkas: `index.html` CSS dari atas ("Obsidian & Champagne" lapisan akhir
  menimpa tema lama), RAK 11b perbaikan gulir.
- Jangan disentuh: lapisan tema akhir adalah vonis tampilan; `svh` +
  `overflow-anchor:none`; gerak dikurangi dihormati.
- Uji: render HP 412px tidak overflow, gulir bertahan.
- Perintah: "tampilan", "mewah", "warna", "memantul", "gulir".

### RAK 12 — Menu & halaman
- Fungsi: 5 halaman Beranda/Futures/Analisis/Kalender/Jurnal, dok bawah, menu panel.
- Berkas: `index.html` RAK 12 (`placePageCards`, navigasi bawah), menu panel di RAK 15.
- Jangan disentuh: pilihan halaman tersimpan; balon AI dan popup simbol di luar `.app`.
- Uji: semua halaman terbuka, menu bisa diketuk.
- Perintah: "menu", "halaman", "pindah panel".

### RAK 13 — Data luar
- Fungsi: DXY, yield Treasury 2/10/30, perak, minyak, indeks AS, Fear & Greed.
- Berkas: `server.js` (`ASK_OUTSIDE`, `askOutsideMarkets`, `askTreasuryYield`, `askFearGreed`).
- Jangan disentuh: whitelist tetap di server, sumber gagal tidak dikarang
  (Stooq 404, VIX kosong — tidak dipakai), label sumber+umur.
- Uji: tiap endpoint nyata sebelum dipakai; gagal = diakui.
- Perintah: "dolar", "bunga AS", "data luar", "sentimen".

### RAK 14 — Endpoint server
- Fungsi: semua rute: `/login /logout /healthz /events /api/live /api/futures/*
  /api/news /api/calendar /api/xau/* /api/ask /api/csp-report`, kompresi halaman.
- Berkas: `server.js` (`http.createServer` sampai akhir; `indexGzip/indexBrotli` di atas RAK 01).
- Jangan disentuh: gerbang login sebelum semua rute data; `Cache-Control: no-store`
  halaman; error hulu tidak membocorkan rincian ke pengguna.
- Uji: tanpa sesi terkunci, dengan sesi 200, simbol asing 400.
- Perintah: "server", "endpoint", "deploy", "Railway".

### RAK 15 — Analisis panel
- Fungsi: matriks multi-timeframe, globe sesi Asia/London/New York, hitung mundur, kalkulator risiko, indeks 5 koin.
- Berkas: `index.html` RAK 15 (`loadMatrix`, `refreshGlobeSessions`, `calcRisk`).
- Jangan disentuh: data saja NETRAL/BASI, tanpa tafsir arah; globe berhenti saat halaman tersembunyi.
- Uji: matriks terisi, sesi hidup/mati benar, lot terhitung.
- Perintah: "matriks", "bola dunia", "sesi", "kalkulator lot".

## Aturan menambah rak baru

1. Fitur baru yang punya wilayah sendiri = rak baru, nomor berikutnya (RAK 16, 17, …).
   Fitur kecil yang menempel fitur lama masuk rak lama, cukup tambah baris di rak itu.
2. Pasang penanda persis format ini di awal bloknya, di tiap berkas yang disentuh:
   `/* RAK 16 — NAMA RAK (ringkas) */`
3. Tambahkan bagian raknya di berkas ini pada suntingan yang sama: fungsi, berkas +
   penanda pencarian persis, yang jangan disentuh, cara menguji, perintah Restu.
4. Rak tidak pernah dipakai ulang nomornya walau fiturnya dihapus — tulis "pensiun"
   supaya catatan lama tetap bisa dibaca.
5. Setiap perubahan: uji sintaks (`node --check server.js` + 3 blok skrip halaman),
   ID unik, uji lokal terbatas waktu (jaringan VM bisa tersendat — pakai stub),
   lalu cek ulang mati/basi. Terpasang bukan berarti selesai.
6. Cadangan sebelum suntingan besar: salin berkas ke /tmp dengan nama bertanggal.
