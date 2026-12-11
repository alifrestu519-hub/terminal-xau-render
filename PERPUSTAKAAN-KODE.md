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

## Indeks cepat — perintah Restu langsung ke raknya

| Kalau Restu bilang | Pergi ke | Penanda pencarian persis |
|---|---|---|
| halaman Posisi / simulasi futures / Enter / PnL simulasi | RAK 25 | `pagePosisi`, `simTiket`, `gambarTiket`, `bukaSimulasi`, `gambarSim` |
| Harga Masuk / entry / koma / koin kecil | RAK 25b | `RAK 25b`, `simEntryInput`, `simAktifEntryInput`, `bacaHarga`, `fmtHarga` |
| tombol putih / Long hijau / Short merah | RAK 25c | `RAK 25c`, `simEnterBtn`, `sim-enter-long`, `sim-enter-short` |
| ukuran order / margin / 0,01 USDT / slider modal | RAK 25d | `RAK 25d`, `bacaMargin`, `simMarginSlider`, `simAktifMargin` |
| leverage / 250x / geser bingung / tombol cepat / likuidasi dekat | RAK 25e | `RAK 25e`, `LEV_MAX`, `sliderKeLev`, `pasangKontrolLev`, `peringatanLeverage` |
| Posisi terlalu kecil / besarkan / jangan zoom / jempol | RAK 25f | `RAK 25f`, `#pagePosisi` di CSS paling akhir, `.pandu-kartu` |
| tamu / pemula / teman masuk / pemandu / Posisi Saya | RAK 25 | `GUEST_PASSWORD`, `posCardTamu`, `bukaPandu`, `gambarPandu`, `mulaiTur` |
| popup Tanya AI / balon AI / melayang / kotak ketik AI | RAK 09 + 09b | `RAK 09b`, `askAiPanel`, `askSyncViewport`, `askBukaPanel` |
| judul tab / BASI di tab / menunggu harga / favikon orca | RAK 11i | `RAK 11i`, `updateTabTitle`, `updateFavicon` |
| grafik / candle / skala harga | RAK 04 + 04b | `drawChart`, `RAK 04b` |
| harga mati / streaming / biquote | RAK 03 | `connectBiquote`, `onTick` |
| berita / likuidasi pasar / halving / utang | RAK 17/18/19/20 | penanda raknya |
| menu / halaman sendiri / lipat panel | RAK 16/12b/23 | penanda raknya |
| menu samping rapi / ikon menu / bentuk profesional / keterangan terpotong | RAK 16b | `RAK 16b`, `.rgj-isi-menu`, `.rgj-menu-teks` |
| menu panjang / kurang lebar / lebar seperti menu utama / ubin menu | RAK 16c | `RAK 16c`, `.rgj-laci-isi` grid |
| warna / font / logo orca | RAK 11g/11h/22b/22c | penanda raknya |
| server lambat / CDN / cache / keamanan | RAK 24 + 02 | `RAK 24`, `setSecurityHeaders` |
| undangan / kode sekali pakai / akun teman / matikan akun / volume / akun hilang | RAK 26 | `RAK 26`, `tanganiUndanganPemilik`, `handleDaftarPost`, `akunDariToken`, `DATA_DIR` |
| FAQ sebelum login / orang ragu / tulisan kecil login / disclaimer login | RAK 01b | `RAK 01b`, `loginInfo`, `.faq-butir`, `.login-disclaimer` |
| tekanan pasar / funding / open interest / OI / long short / pedagang besar / tembok order / sesak sebelah mana | RAK 27 | `RAK 27`, `pageTekanan`, `/api/tekanan`, `tekIsi`, `panelSesak`, `tekRingkasFutures`, `tekRingkasPosisi` |
| semua bursa / Binance / Bybit / Bitget / Hyperliquid / Deribit / gabungan OI / bursa mati | RAK 27b | `RAK 27b`, `bursa[]`, `gabungan`, panel Semua Bursa |
| Coinalyze / Binance Bybit tangan kedua / VIA COINALYZE / kuota 40 menit / funding interval tidak diterbitkan | RAK 27c | `RAK 27c`, `tekCoinalyzeSemua`, `tekBarisCoinalyze`, `AMBANG_COINALYZE` |
| ruang pemilik / bot kertas / $10 ke $20 / rapor zona / akurat meleset / SL terlalu sempit / TP terlalu jauh | RAK 28 | `RAK 28`, `bot-kertas.js`, `/pemilik`, `/api/pemilik/bot`, `rgjMenuPemilik` |
| ruang pemilik lambat / PnL lambat / harga naik turun lambat / candle berjalan pemilik / ekuitas hidup | RAK 28f | `RAK 28f`, `/api/pemilik/bot/hidup`, `potretHidup`, `pnlJalanPosisi`, `masukkanTickJalan` |
| rencana banyak / analisis ganda setiap arah / jebol lalu retest / order lama terpicu / ditahan berlawanan / corong per jenis | RAK 28g | `RAK 28g`, `kandidat`, `cariJebol`, `sebabDitahan`, `MAKS_RENCANA_JALUR`, `perJenis` |
| maks 6 posisi / posisi jalan enam / ga bisa lebih / risiko gabungan 6 posisi / pagar harian menahan sebelum 6 | RAK 28h | `RAK 28h`, `MAKS_POSISI_TERBUKA`, `sebabDitahan`, `kotakEnam`, `maksPosisiTerbuka` |
| email deployment crashed / SIGTERM / npm error / MetaApi spam log / TimeoutError subscribe / cadangan harga | RAK 28i | `RAK 28i`, `railway.json`, `jagaMetaApiCadangan`, `cadanganMetaApi` |
| minus sesudah entry / masuk lagi / tambahan searah / short pendek / lawan-pendek / hedge scalp / balik arah / martingale | RAK 28j | `RAK 28j`, `peranEntryDari`, `MAKS_LAWAN_PENDEK`, `BATAS_LAWAN_PENDEK`, `TP_LAWAN_MAKS_ATR`, `pembatal lawan-pendek` |
| floating profit / timpa lot / kesimpulan floating / hindsight / sesudah SL entry lagi / MFE MAE waktu | RAK 28k | `RAK 28k`, `kesimpulanFloating`, `catatPemicuFloating`, `pemicuSaatFloating`, `tutupTerakhirSebelumBuka` |
| tick panik / spread lebar / SL buta / volatilitas / ATR melonjak / posisi baru ditahan / lompatan harga / tick rusak | RAK 29a | `RAK 29a`, `nilaiTick`, `pagarTick`, `ukurVolatilitas`, `modeVolatilitas`, `isiVolatilitas` |
| cache candle lambat / pemicu telat / pasar tutup / akhir pekan / jeda harian / harga basi / tick basi / jeda cache / jam pasar | RAK 29b | `RAK 29b`, `buatCacheCandleCepat`, `cacheCandleCepat`, `jadwalPasarEmas`, `gerbangSegarEntry`, `AMBANG_SEGAR_ENTRY`, `isiPasarKesegaran` |
| uji beban / banjir tick / gap SL TP / stop-out / candle rusak / restart bot / rencana mustahil / ATR kecil tidak masuk / spike hilang | RAK 29c | `RAK 29c`, `mustahilMasukSpread`, `ATR_MIN_SPREAD`, `dataDibuang`, `pendengarTickDiterima`, `tickBaru`, `mustahilSpread` |
| sensitivitas / L461 / harga masuk lebih buruk / spread 2x / layak uang nyata / pagar $0,20 / rapor lebih buruk / tepi tipis | RAK 29d | `RAK 29d`, `sensitivitasL461`, `SKENARIO_SENSITIVITAS`, `isiSensitivitas`, `sensitivitas` |

Urutan kerja cepat: baca raknya di sini -> cari penanda persisnya di
`index.html`/`server.js` -> ubah hanya wilayah itu -> jalankan uji yang
disebut raknya -> rapikan rak + indeks ini pada suntingan yang sama.
CSS vonis terakhir sengaja bertumpuk di akhir blok `<style>` (rak terbaru
paling bawah menang); jangan mengaduk lapisan lama hanya demi rapi.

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

### RAK 16 — Menu pojok atas berkelompok (11 Des 2026)
- Fungsi: bilah kaca lengket (MENU + logo paus + merek), laci meluncur kiri
  berkelompok PASAR/BERITA/DATA/PELACAK/SAYA; menu bawah tetap 5 jalan pintas.
- Berkas: `index.html` RAK 16 (`rgjMenuBtn`, `rgjLaci`, `data-tujuan`/`data-ke`).
- Jangan disentuh: sejak RAK 12b laci membuka halaman sungguhan lewat
  `__bukaHalaman` (gulir panel pensiun). Kapsul halaman disembunyikan
  di HP (bilah sempit), aktif terlihat di menu bawah.
- Uji: laci buka/tutup/Escape/geser, tiap butir mendarat di panel benar.
- Perintah: "menu pojok atas", "laci menu".

### RAK 17 — Berita padat: feed hidup + skor dampak (11 Des 2026)
- Fungsi: pita LIVE Beranda, feed skor 0-100 dengan DASAR TERTULIS per baris,
  slider kepentingan, tab kategori, kata kunci sendiri tersimpan di HP
  (`rgj-feed-kata-v1`, `rgj-feed-ambang-v1`). Data `/api/calendar` + `/api/news`.
- Berkas: `index.html` RAK 17 (`rgjFeedKartu`, `pitaBerita`, `__rgjFeedUji`).
- Jangan disentuh: skor = saringan perhatian kita, bukan skor resmi/ramalan;
  dasarnya wajib tetap tampil.
- Uji tiruan: FOMC mepet 97, CPI 92, ambang 80 menyisakan 2, kata kunci 1.
- Perintah: "feed berita", "skor dampak", "slider kepentingan", "pita".

### RAK 18 — Likuidasi kripto, pengumpul server (11 Des 2026, fitur bintang)
- Fungsi: server menyambung siaran publik bursa langsung, simpan bergulir
  24 jam di memori, `/api/liquidations`; halaman heatmap kotak, total,
  long/short, per bursa, feed live, rentang 1/4/24 jam, status tiap bursa.
- Berkas: `server.js` RAK 18 (`likMulai`, `likSambung`, `likRingkasan`);
  `index.html` RAK 18 (`likuidasiKartu`, `renderLikuidasi`).
- Teruji dari VM 11 Des: OKX WS+benih REST HIDUP (608 kejadian nyata),
  Gate `futures.public_liquidates` HIDUP (kejadian EVAA/ETH nyata tertangkap;
  langganan WAJIB satu kontrak per pesan, `time` sudah milidetik),
  Binance `!forceOrder@arr` + Bybit `allLiquidation` 1006 dari VM — dicoba
  sungguhan di Railway, statusnya tampil apa adanya.
- Jangan disentuh: nilai kontrak resmi wajib (tanpa itu kejadian dibuang);
  total = cakupan pengumpul kita sejak server menyala, BUKAN seluruh pasar;
  restart = kumpulan mulai lagi dari benih OKX dan label mengakuinya.
- Uji: server lokal, `/api/liquidations` bersesi 200 berisi kejadian nyata.
- Perintah: "likuidasi", "heatmap", "pengumpul bursa".

### RAK 19 — Pelacak: Halving Bitcoin + Utang AS (11 Des 2026)
- Fungsi: halving dari blok publik nyata (btcscan, cadangan blockchain.info;
  laju 2.016 blok terakhir), utang AS resmi Treasury Fiscal Data.
- Berkas: `index.html` RAK 19 (`halvingKartu`, `utangKartu`, `__rgjLacakUji`).
- Jangan disentuh: tanggal halving + angka utang berjalan = PERKIRAAN berlabel
  dengan dasar tertulis; halving bukan jaminan harga naik.
- Perintah: "halving", "utang AS", "pelacak".

### RAK 20 — Rilis live (11 Des 2026)
- Fungsi: rilis terdekat di Kalender, aktual vs perkiraan vs sebelumnya;
  aktual belum diisi sumber diakui, tidak dikarang.
- Berkas: `index.html` RAK 20 (`rilisLiveKartu`, `renderRilis`).
- Perintah: "rilis live", "aktual vs perkiraan".

### RAK 21 — Keamanan, halaman pengguna (11 Des 2026)
- Fungsi: menu Keamanan — sesi, rem tebakan, batas laju, header, data di HP,
  yang tidak pernah diminta (sandi dompet/seed/OTP), batas jujurnya.
- Berkas: `index.html` RAK 21 (`keamananKartu`, di Jurnal).
- Jangan disentuh: TANPA rincian teknis yang jadi peta penyerang; jangan
  mengklaim mustahil ditembus.
- Perintah: "keamanan", "security".

### RAK 22 — Merek paus lavender grey (pilihan Restu 11 Des 2026)
- PENSIUN 11 Des 2026 malam: diganti orca garis tegas RAK 22b atas
  pilihan Restu; berkas paus lama tinggal di folder, tidak disajikan lagi.
- Fungsi: logo paus RG di bilah atas, laci, login, watermark, favikon
  (titik kesegaran digambar di atasnya), ikon HP 180/192/512.
- Berkas: `merek/logo-paus-280/560.webp`, `watermark-paus.webp`,
  `favikon-paus-*.png`, `ikon-paus-*.png` (dari webp pilihan Restu: putih
  dibuat tembus pandang, terpotong rapi); rute `/merek/` daftar-putih persis
  di `server.js` RAK 22, publik karena login memakainya.
- Jangan disentuh: daftar putih persis, bukan folder bebas; berkas merek
  lain di folder TIDAK disajikan.
- Uji: logo 200, `../server.js` 401, berkas tak terdaftar 404.
- Perintah: "logo paus", "merek", "favikon".

### RAK 11c/11d — Anti-terpotong + tiap ukuran layar (11 Des 2026)
- Biang terpotong: grid `1fr` tanpa `minmax(0,…)` (Analisis meledak 573px,
  RSI keluar layar saat BTC), harga Bid/Ask meluber, status Futures ellipsis.
- Aturan: semua grid `minmax(0,1fr)`, angka besar `clamp()`, patokan lebar
  CSS 320/360-430/641-1023/1024+/1600+/miring pendek (zoom = lebar menyusut).
- Uji: `~/workspace/tools/playwright-shots/audit-terminal-hp.mjs` — 320, 360,
  390, 430, 768, 1024, 1440, 1728; hasil akhir 0 temuan di keadaan teruji
  sesudah perbaikan EMA/pelacak tablet-desktop.

### RAK 11e — Panel elegan tenang (11 Des 2026 malam, vonis Restu)
- Fungsi: vonis "kotak oval kurang elegan, kuning/emas mencolok semua" —
  sudut tegas-halus (panel 10px, isi 7px, kontrol 8px), permukaan obsidian
  datar, garis rambut lavender grey serasi paus, emas hanya aksen sampanye
  pucat kecil, teks putih tulang/abu, hijau-merah + heatmap likuidasi diredam.
- Berkas: `index.html` blok `RAK 11e` lapisan CSS TERAKHIR + palet CSS lama
  diredam di tempat; warna kotak likuidasi di JS RAK 18; login `server.js`.
- Jangan disentuh: lapisan ini vonis warna/sudut; jangan kembalikan oval
  999px, gradasi emas penuh, atau pijar. Warna gambar tangan/EMA tetap.
- Uji: headless 390px Beranda/Futures/Analisis/Kalender, dokumen persis 390.
- Perintah: "oval", "mencolok", "elegan", "warna tenang", "kuningnya".

### RAK 11f — Warna seimbang hidup (11 Des 2026 malam, vonis Restu)
- Fungsi: vonis "coraknya pucat banget" sesudah 11e — target tengah:
  obsidian dalam bernuansa violet, lavender grey paus warna utama yang
  terasa (tombol aktif lavender sungguhan, garis, cahaya), sampanye hangat
  secukupnya (tombol utama, aksen), hijau/merah data + heatmap jelas
  dewasa, kontras teks kuat. Panel tegas 11e tetap.
- Berkas: `index.html` blok `RAK 11f` lapisan CSS TERAKHIR + palet kelabu
  lama dinaikkan jenuhnya di tempat; heatmap JS RAK 18; login `server.js`.
- Jangan disentuh: jangan redam lagi sampai pucat, jangan naikkan sampai
  kuning neon/gradasi emas penuh. Warna gambar tangan/EMA tetap.
- Uji: headless 390px Beranda diperiksa mata, dokumen 390, nol error.
- Perintah: "pucat", "corak", "seimbangkan warna", "hidup".

### RAK 11g — Palet 7 Apple OLED (11 Des 2026 malam, pilihan Restu)
- Fungsi: perintah "jangan ngarang, cari referensi dulu, termasuk warna"
  → 8 palet nyata di `merek/SUMBER-WARNA.md` + `merek/papan-warna-asli.jpg`;
  Restu memilih nomor 7 ("Pakai yang 7 kawan apel OLED") sesudah "Kok ada
  warna ungu" — lavender paus HANYA sentuhan kecil.
- Nilai persis papan: latar `#000000`, panel `#1C1C1E`, panel2 `#2C2C2E`,
  garis `#3A3A3C`, teks `#FFFFFF`, redup `#AEAEB2`, paus `#B0A0C0`,
  sampanye `#D6B25E` (hanya spread/EMA9/skor/ikon kecil), naik `#30D158`,
  turun `#FF453A`; turunan hanya opasitasnya, oranye peringatan sistem
  Apple `#FF9F0A`, EMA21 biru sistem `#0A84FF`. Aktif = `#3A3A3C` +
  garis paus tipis; tombol utama putih; panel tegas 11e tetap.
- Berkas: `index.html` blok `RAK 11g` lapisan CSS TERAKHIR + seluruh CSS
  lama dipetakan ke nilai di atas (11 nilai saja tersisa); 11 baris warna
  JS (candle, S/R, TP/SL, futures, favikon, heatmap likuidasi); login
  `server.js` blok `RAK 11g`. Warna gambar tangan Restu tidak disentuh.
- Jangan disentuh: jangan kembalikan violet menyebar, emas memenuhi
  layar, atau palet karangan — warna baru wajib referensi + pilihan Restu.
- Uji: headless 390px semua halaman/popup 0 temuan, tangkapan Beranda/
  menu/Analisis/login diperiksa mata (latar rgb 0,0,0, kartu 28,28,30),
  5 skrip + server.js sintaks OK, 259 ID unik.
- Perintah: "apel OLED", "warna ungu", "referensi dulu", "jangan ngarang".

### RAK 11h — Font Geist + Geist Mono (11 Des 2026 malam, pilihan Restu)
- Fungsi: "Font pakai yang mirip watcher" sesudah papan 40 font asli
  (`merek/papan-font-40.jpg`); Geist memang font yang dimuat watcher.guru
  (@font-face Geist-Variable di CSS publiknya), Geist Mono pasangan
  angka resminya. Seluruh website + login, canvas grafik ikut.
- Berkas: `merek/geist.woff2` 29 KB + `merek/geist-mono.woff2` 23 KB
  (variabel 100-900, latin, OFL `merek/LISENSI-GEIST.txt`), disajikan
  server sendiri lewat daftar-putih `/merek/` di `server.js` — tanpa
  Google saat runtime, CSP `font-src 'self'` tetap, cache immutable
  7 hari, preload di kepala. Blok `RAK 11h` di `index.html` (@font-face
  + lapisan angka Geist Mono tabular terakhir) dan login `server.js`;
  `--sans`/`--serif`=Geist, `--mono`=Geist Mono, fallback sistem.
- Jangan disentuh: jangan sambung Google Fonts runtime, jangan font
  karangan — font baru wajib papan asli + pilihan Restu. Ganti berkas
  font = ganti nama berkas (cache immutable).
- Uji: audit headless font sungguhan 320/360/390 semua halaman/popup
  0 temuan (`document.fonts.check` Geist+Mono true), harga BTC panjang
  muat, 5 skrip + server.js sintaks OK, 259 ID unik, server lokal:
  font 200 `font/woff2`, lisensi/traversal 404, login 200.
- Perintah: "mirip watcher", "referensi dulu", "keseluruhan pakai font itu".

### RAK 22b — Merek orca garis tegas (11 Des 2026 malam, pilihan Restu)
- Fungsi: "Coba seperti ini versi kita... fokus ke abstrak... 09... yang
  putus cuma bagian ujung sambungan lancip dan silang... mengecil pas mau
  ke sambungan... garis itu kamu pertegas kamu putus di bagian sirip
  kepala dan ekor" -> "Yap... Iyaa" logo baru menggantikan paus lavender.
  Orca garis sian di bilah atas, laci, login, watermark, favikon (titik
  kesegaran digambar di atasnya), ikon aplikasi 180/192/512 + manifest.
- Berkas: sumber `merek/media-generation-orca-tegas-putus-0-*.webp`,
  pembuat `merek/buat-logo-orca.py` (unmultiply dari hitam #090909 jadi
  tembus pandang, potong rapi 1732x1169, rasio 1,48, warna sian persis),
  `logo-orca-280.webp` 20 KB (garis ditebalkan k=13, tampil 56-76px),
  `logo-orca-560.webp` 64 KB, `watermark-orca.webp` 105 KB,
  `favikon-orca-32/64.png`, `ikon-orca-180/192/512.png` hitam OLED #000.
  Garis mesh asli <1px di ukuran kecil, jadi ikon ditebalkan bertingkat
  (32px k=21 siluet jelas, 64 k=11, 180/192 k=5, 512 apa adanya) — uji
  lembar keterbacaan sebelum memilih. Rute `/merek/` daftar-putih persis
  `server.js` RAK 22b; nama berkas baru agar cache immutable tidak
  menyajikan paus lama; `manifest.webmanifest` ikon orca 192+512.
- Jangan disentuh: daftar putih persis; `logo-orca.png` sumber penuh dan
  berkas paus lama TIDAK disajikan. Aksen lavender/sampanye palet 11g
  belum diselaraskan ke sian orca — menunggu kata Restu, jangan ubah sendiri.
- Uji: audit headless 320+390 semua halaman/popup 0 temuan, tangkapan
  Beranda/laci/login diperiksa mata (orca jelas, bilah tidak membengkak),
  5 skrip + server.js sintaks OK, 259 ID unik, server lokal: 8 berkas
  orca 200, manifest 200 ikon orca, login 200, paus lama/sumber/traversal 404.
- Perintah: "orca", "garis tegas", "putus di sirip kepala ekor", "logo".

### RAK 04b — Skala harga manual ala TradingView/MT5 (11 Des 2026 malam, permintaan Restu)
- Fungsi: seret tegak pita angka harga kanan grafik utama — ke bawah
  rentang mengecil (candle memanjang), ke atas rentang membesar (candle
  memendek), sebanding seretan (exp, 170px), harga di bawah jari jadi
  jangkar, pagar 4%–25x rentang otomatis. Tanda `↕ AUTO/MANUAL` di pita
  + tombol `toolSkala` di bilah alat. Ketuk dua kali pita / tombol /
  reset / ganti simbol-timeframe = otomatis. Roda di pita = skala,
  roda/cubit badan = zoom waktu, geser badan = waktu + tegak ikut jari.
- Berkas: `index.html` RAK 04b (`__skalaManual`, `skalaKunci`,
  `diPitaHarga`, `tangkapSkala`, `terapkanSkala`, `skalaOtomatis`,
  `toolSkala`; `__chartGeom.autoRange/skalaManual`).
- Jangan disentuh: tick live tidak menggeser skala manual; gambar tangan,
  Analisis AI, zona, crosshair lewat `Y()` yang sama jadi menempel;
  candle/EMA/zona diclip ke bidang grafik; pita harga menang dari mode
  gambar hanya pada AWAL sentuhan (`claim()` RAK 06 + `__skalaSeretAktif`).
- Uji: `tools/playwright-shots/uji-skala-halaman.mjs` — seret bawah/atas
  terukur, jangkar, pagar, ketuk dua kali, AI+gambar+crosshair+geser+
  zoom+mode gambar+TF, 320/390px nol error.
- Perintah: "geser atas bawah candle pendek memanjang", "skala harga".

### RAK 12b — Halaman sungguhan menu atas (11 Des 2026 malam, keluhan Restu: cuma menggeser ke bawah)
- Fungsi: Berita (`#/berita`), Rilis Live (`#/rilis`), Likuidasi
  (`#/likuidasi`), Halving (`#/halving`), Utang AS (`#/utang`),
  Keamanan (`#/keamanan`) halamannya sendiri + 5 halaman lama juga
  ber-hash; tombol Kembali (riwayat peramban, cadangan induk), tombol
  kembali HP/maju bekerja, alamat bisa dibagikan, menu bawah tetap 5
  (halaman khusus menyalakan induknya), kapsul bilah atas nama halaman
  sungguhan. Streaming yang sudah jalan tidak dimatikan: tick emas,
  WS OKX, EVAA Gate, likuidasi, berita tetap segar di belakang (hanya
  pewaktu chart Futures berhenti, kanvasnya sembunyi).
- Berkas: `index.html` RAK 12b (`pages`/`INDUK`/`dariHash`/`bukaHalaman`/
  `__bukaHalaman`/`__halamanAktif`/`data-kembali`, peristiwa
  `rgj:halaman`, slot `slotBerita` dkk); laci RAK 16 memanggil
  `__bukaHalaman` (`data-ke` dan gulir panel PENSIUN).
- Jangan disentuh: panel yang SAMA dipindah ke slot saat muat (ID tidak
  diduplikasi, mesin data RAK 17/18/19/20/21 tidak berubah); hash
  menang dari ingatan HP; penjaga halaman pada data Futures/EVAA sudah
  dilepas sengaja, penjaga chart Futures tetap.
- Uji: `uji-skala-halaman.mjs` — 11 halaman, slot+ID tunggal, kembali/
  maju/alamat langsung `#/halving`, 320/390px tidak terpotong, nol error.
- Perintah: "halaman baru sungguhan", "jangan cuma geser ke bawah".

### RAK 22c — Sisa monogram RG/Au (11 Des 2026 malam, vonis Restu: RG di elips jelek banget)
- Fungsi: semua RG merek jadi orca — kepala panel Tanya AI, kartu Tanya
  AI di Analisis, balon AI, ikon koordinator/fallback agen ('RG' dari
  server ditampilkan orca di klien, `server.js` tidak disentuh). Au
  tetap karena ikon EMAS, dirapikan jadi koin sampanye kecil
  (`emas-ikon`: kepala, tombol simbol, popup, agen emas).
- Berkas: `index.html` RAK 22c (`logo-orca-agen`, `logo-orca-balon`,
  `ask-icon orca`, `emas-ikon`, `SYM_CFG.XAU.logoCls`).
- Uji: nol elips/teks RG di DOM, orca termuat, panel buka, tangkapan mata.
- Perintah: "RG jelek", "ganti orca", "monogram lama".

### RAK 23 — Panel bisa dilipat (11 Des 2026 malam, Restu dari tangkapan layar feed: sediakan untuk menutup agar lebih ringkas)
- Fungsi: 18 panel/daftar panjang punya bilah hitungan butir + tombol
  Tutup/Buka 42px di bawah judulnya — feed berita, wawasan, berita
  dunia, jadwal terdekat, berita besar, kalender ekonomi, rilis live,
  likuidasi, halving, utang AS, keamanan, matriks, jam sesi, rencana,
  kalkulator risiko, jurnal, zona, berita pasar. Tertutup tinggal
  judul + hitungan (mis. "30 butir tampil", "19 peristiwa") + tombol
  Buka; hitungan ikut segar walau tertutup (MutationObserver), pilihan
  diingat di HP `rgj-lipat-v1` (hanya yang pernah diketuk, bawaan tidak
  dibekukan). Bawaan ringkas: Berita Dunia, Jadwal Terdekat, dan
  Kalender Ekonomi mulai tertutup; tujuan halaman sendiri dan panel
  kerja harian mulai terbuka.
- Berkas: `index.html` RAK 23 (CSS `.bisa-lipat`/`.lipat-bar`/
  `.lipat-tombol`/`.lipat-tertutup` + skrip terakhir `PANEL`/`rgj-lipat-v1`,
  dipasang sesudah RAK 12b memindah kartu).
- Jangan disentuh: tertutup HANYA `display:none` isi kartu — pewaktu,
  siaran, mesin data tidak dimatikan, ID tidak berubah; panel Analisis
  AI grafik dan posisi EVAA sengaja tidak dilipat (digambar ulang utuh /
  uang hidup). `height:fit-content`, BUKAN `align-self:start` (di slot
  flex kolom itu mengecilkan lebar kartu tertutup, ketemu di tangkapan
  uji). Judul kartu halaman sendiri tetap sembunyi, bilah jadi baris
  pertamanya.
- Uji: `tools/playwright-shots/uji-lipat-panel.mjs` — 18 panel, bawaan,
  hitungan nyata, feed 4.628px -> 78px, hitungan segar saat tertutup,
  diingat sesudah muat ulang, 6 halaman + 320/390px tidak terpotong,
  nol error JS, tangkapan diperiksa mata.
- Perintah: "sediakan untuk menutup", "lebih ringkas", "lipat panel".

### RAK 24 — Penguatan server dari referensi resmi (11 Des 2026 malam, Restu: cari sumber yang memperkuat server)
- Fungsi: HTML bersesi `private, no-cache` + ETag per varian (304 tanpa
  badan bila tidak berubah, tidak pernah masuk CDN — cookie bukan kunci
  cache Railway), aset merek+manifest di memori sekali saat naik +
  ETag/304 (bukan readFileSync per permintaan), JSON >=1KB Brotli/gzip
  dengan badan payload cache dikompresi sekali (WeakMap, API tetap
  no-store), `/healthz` publik minimal `{ok:true}` untuk healthcheck
  Railway (rincian memori/uptime/SSE/versi hanya bersesi), SIGTERM/
  SIGINT anggun, `connectionsCheckingInterval: 5000`.
- Berkas: `server.js` RAK 24 (`jsonBadanCache`/`etagKuat`/`etagCocok`/
  `kirim304`/`indexVarian`/`asetMemori`/`manifestMemori`/`menutup`),
  catatan sumber `SUMBER-PENGUATAN-SERVER.md` (Railway CDN/WAF/harga,
  Node resmi, web.dev, OWASP, Cloudflare + daftar tangan Restu).
- Jangan disentuh: HTML/API bersesi tidak boleh `public` (CDN Railway
  membagi cache tanpa cookie); SSE tidak dikompresi; nama aset diganti
  bila isinya berubah (immutable 7 hari); healthz publik tetap minimal.
- Uji: lokal sandi uji — healthz minimal, 401/303 tanpa sesi, aset/
  manifest/HTML 304, br 98.598B dari 456.866B isi sama, ETag varian
  beda, JSON terkompresi isi sama + kecil dibiarkan, SIGTERM 16ms.
- Perintah: "memperkuat server", "referensi server", "CDN", "cache".

### RAK 25 — Peran tamu + mode pemula + halaman Posisi (11 Des 2026 malam, Restu: teman ingin masuk, pemula bingung, lalu "halaman sendiri seperti futures")
- Fungsi: (1) Peran SERVER, bukan tampilan: pemilik `TERMINAL_PASSWORD`,
  tamu `GUEST_PASSWORD` (kosong atau sama persis dengan pemilik = tamu
  mati). Token v2 `v2.kedaluwarsa.peran.nonce.tanda`, kunci tamu dari
  kata sandi tamu sendiri (ganti/kosongkan = semua sesi tamu gugur,
  pemilik utuh), token v1 lama tetap pemilik, tamu 7 hari/pemilik 30.
  Tamu hanya GET/HEAD + POST /api/ask + Keluar (403 selain itu),
  /healthz tamu minimal, `/api/sesi` memberi peran ke halaman.
  Angka posisi pemilik DICABUT dari kode publik — hanya localStorage
  HP pemilik (simpanan v:2 lama jalan persis), server tidak pernah
  menyimpannya; posisi bentuk pemilik yang dikirim tamu dibuang di
  pintu /api/ask, tamu hanya posisi `manual:true` isian HP-nya.
  (2) Halaman sendiri `#/posisi` (induk Futures, menu laci + kartu di
  Futures): simulasi futures harga nyata (XAU tick server, BTC-HYPE
  mark price resmi OKX Perp (harga terakhir hanya cadangan berlabel),
  EVAA mark Gate; sumber+umur tertulis) — pilih koin,
  LONG/SHORT, Harga Masuk utama (RAK 25b di bawah), slider margin log
  0,01-1.000 USDT + ketik sampai 100.000.000 (RAK 25d), slider leverage
  leverage 1-250x mentok berperingatan (RAK 25e di bawah), TP/SL opsional terperiksa sisinya dari Harga
  Masuk, Enter besar hijau/merah mengikuti pilihan (RAK 25c), posisi
  aktif PnL/ROI langsung, slider
  margin/leverage aktif mengubah seketika, likuidasi perkiraan kasar
  isolated berlabel ±, bersih sesudah biaya ±0,05%×2, funding tidak
  dipotong dan dijelaskan, peringatan TP/SL/likuidasi tersentuh,
  tutup + hasil terakhir. Tamu dan pemilik sama-sama bisa; posisi
  pribadi pemilik tetap panel Gate terpisah.
  (3) Panel Posisi Saya manual + pemandu satu pertanyaan per layar
  (mulai/koin/arah/entry/jumlah/leverage/TP/SL/ringkas), diagram kartu
  posisi BUATAN KITA dengan bagian yang ditanya menyala, "Aku tidak
  tahu yang mana" tiap langkah (jumlah bisa dari nilai USDT), periksa
  angka tidak masuk akal (entry beda >50% dari harga nyata, nilai
  >1 jt USDT, TP/SL salah sisi, leverage >20), ringkasan + bandingkan
  PnL bursa sebelum simpan. Tanpa kunci API/login bursa/tangkapan
  layar. AI membahas manual dulu, lalu simulasi.
  (4) Mode Pemula: tur 8 langkah ber-ring (sambutan/harga/grafik/ganti
  koin/posisi/berita/likuidasi/AI), otomatis sekali untuk tamu baru,
  bisa dilewati + dibuka lagi dari menu PEMULA; tombol Jelaskan di
  bilah atas + laci -> /api/ask `jelaskanHalaman` enum, penjelasan
  awam server kita. Lencana TAMU, sesi + Keluar di laci.
- Berkas: `server.js` penanda RAK 25 (GUEST_PASSWORD/`sessionTokenRole`/
  `sessionRole`/gerbang hanya-baca/`/api/sesi`/`JELAS_HALAMAN`/cabang
  manual `agentRisiko`), `index.html` CSS+halaman+skrip RAK 25 paling
  bawah (`__rgjPeran`/`__rgjPosisiManual`/`__rgjTanyaAi`/`__rgjTurUji`),
  registri halaman RAK 12b + `posisi`, bawaan posisi pemilik kosong.
- Jangan disentuh: peran tidak pernah ditentukan klien; token v1 =
  pemilik; angka posisi siapa pun tidak boleh kembali ke kode/server;
  tamu POST selain ask/logout tetap 403; likuidasi simulasi selalu
  berlabel perkiraan; diagram pemandu bukan tangkapan layar bursa.
- Uji: server lokal dua sandi uji 22/22 (token tamu dibalik ditolak,
  v1 pemilik, 403 tulis, healthz minimal, AI tamu kosong/bentuk
  pemilik dibuang/manual dibahas, jelaskan, tamu kosong+sama mati);
  `uji-tamu-pemula.mjs` 37/37 headless 320/390 (tur, slider, Enter,
  PnL bergerak, ROI slider aktif, pemandu penuh + angka ngawur,
  simpanan pemilik lama, /api/sesi gagal tetap menutup panel pemilik
  (gagal-tertutup), nol error JS, tidak terpotong).
- Perintah: "temanku ingin masuk", "mode pemula", "halaman posisi",
  "simulasi futures", "slider margin", "pemandu isi posisi".

### RAK 25b/25c/25d — Harga Masuk + Enter berwarna + ukuran order akurat (11 Des 2026 malam, vonis HP Restu)
- Fungsi: (25b) Kotak besar berlabel persis **Harga Masuk** langkah 3
  tiket: bawaan mengikuti harga nyata koin terpilih, sekali diketik
  jadi harga masuk pengguna sendiri dan tidak ditimpa denyut harga,
  tombol **Pakai harga sekarang**, ganti koin kembali mengikuti harga.
  PnL/ROI pratinjau, jumlah, likuidasi, TP/SL, dan posisi yang dibuka
  semuanya dihitung dari Harga Masuk itu. Peringatan beda >=10% dari
  harga sekarang; >=50% atau sudah melewati likuidasi perkiraan butuh
  konfirmasi sebelum Enter/koreksi. Posisi aktif punya kotak Harga
  Masuk sama besar + **Koreksi Harga Masuk** + Pakai harga sekarang;
  koreksi menghitung ulang PnL/ROI/jumlah/likuidasi dan tersimpan di
  localStorage HP itu. Desimal mengikuti koin: XAU/BTC/ETH 2, SOL 3,
  HYPE 4, DOGE/EVAA 6; harga <1 sekurang-kurangnya 6, <0,01
  sekurang-kurangnya 8, <0,0001 sampai 10, jadi koin sangat kecil
  tidak tampil 0,00. Koma maupun titik diterima; dua pemisah =
  pemisah terakhir desimal, satu pemisah ambigu (46.821 vs 142,300)
  diputuskan kedekatannya dengan harga nyata koin itu.
  (25c) Pilihan LONG hijau Apple `#30D158` dan SHORT merah `#FF453A`
  sama besar persis dan selalu berwarna (yang aktif berbingkai putih,
  lawannya diredupkan sedikit, tetap bisa ditekan). Tombol putih besar
  lama diganti Enter besar yang **mengikuti pilihan seketika**: hijau
  `ENTER LONG` atau merah `ENTER SHORT`, lengkap koin/leverage/Harga
  Masuk; transisi warna tombol umum dimatikan di sini supaya tidak ada
  sesaat pun warna lama tertinggal.
  (25d) Margin ketikan **0,01-100.000.000 USDT persis 2 desimal** di
  tiket dan posisi aktif, koma/titik/ribuan Indonesia maupun US.
  Slider log hanya jalan cepat 0,01-1.000: pegangannya boleh mentok,
  ketikan 250.000,50 tidak pernah dipotong gambar ulang; slider baru
  mengubah angka bila benar-benar digeser. Jumlah koin sampai 12
  desimal dan PnL/nilai kecil berdesimal tambahan, jadi order 0,01 BTC
  tetap terbaca, bukan nol.
- Berkas: `index.html` penanda RAK 25b/25c/25d (`DESIMAL_HARGA`/
  `bacaHarga`/`fmtHarga`/`bacaMargin`/`fmtJumlah`/`simEntryInput`/
  `simAktifEntryInput`/`simEnterBtn`/`bukaSimulasi`), uji
  `~/workspace/tools/playwright-shots/uji-harga-masuk.mjs`.
  `server.js` tidak disentuh.
- Jangan disentuh: Harga Masuk isian sendiri tidak boleh ditimpa
  denyut harga; TP/SL dinilai dari Harga Masuk, bukan harga sekarang;
  slider tidak boleh memagari ketikan; warna Enter tidak boleh kembali
  putih atau tertahan transisi; likuidasi tetap perkiraan berlabel ±.
- Uji: `uji-harga-masuk.mjs` 45/45 headless 320/390 (koma/titik,
  ribuan ambigu, 2/6/8/10 desimal, margin 0,01 + 250.000,50 +
  pagu 100.000.000, slider mentok tidak memotong, PnL/ROI/likuidasi
  pratinjau, awas 10/50% + batal, Short merah sungguhan membuka SHORT,
  koreksi aktif tersimpan, Long hijau, TP dari Harga Masuk, EVAA dan
  harga 0,0000012345, tombol sama besar/muat, nol error JS) +
  `uji-tamu-pemula.mjs` lama 37/37 + 7 blok skrip `node --check`.
  Tangkapan layar diperiksa mata. Harga uji stub terkendali; vonis
  harga hidup dan rasa jari tetap HP Restu sesudah deploy.
- Perintah: "harga masuk", "Harga Masuk", "tombol putih besar",
  "Long hijau Short merah", "ukuran order", "0,01 USDT".

### RAK 25e/25f — Leverage 250x + halaman Posisi besar tanpa zoom (11 Des 2026 malam, vonis HP Restu)
- Fungsi: (25e) Leverage **1-250x mentok** di tiket, posisi aktif, DAN
  pemandu Posisi Saya. Slider logaritmik 0-2000 (seperempat seretan
  4x, separuh 16x, tiga perempat 63x — halus di bawah, cepat di atas,
  menjangkau semua 250 angka), tombol cepat **1/5/10/20/50/100/125/250**,
  minus/plus persis 1x (mati di ujung), ketik sendiri (999 mentok
  kelihatan 250). Satu mesin kontrol `pasangKontrolLev` untuk tiket dan
  aktif, jadi keduanya tidak bisa beda perilaku; simpanan lama dipagari
  `batasiLev`. Peringatan jujur: >10x hati-hati, >=50x merah LEVERAGE
  LIAR dengan jarak likuidasi, biaya buka+tutup sebagai persen modal
  (250x = 25%), funding belum dihitung, banyak bursa/koin tidak
  menawarkan setinggi itu. **Jebakan yang ditutup:** margin pemeliharaan
  tetap 0,5% membalik harga likuidasi 250x ke sisi salah (modal cuma
  0,4%); `mmrKira` mengecil di atas 50x (250x = 0,1%, jarak ±0,3%),
  rumus 10x/50x lama persis tidak berubah. Server `askCleanPosition`
  dinaikkan 200 -> 250 supaya AI tidak membuang posisi 250x, + catatan
  leverage liar di `agentRisiko`.
  (25f) Seluruh `#pagePosisi` + pemandu dibesarkan satu rak: catatan
  14,5px, label 12,5, harga 34-44, koin 78px, Long/Short 94-98, Harga
  Masuk 78px/24-32px, margin+leverage 68px (angka leverage 30px),
  slider 72px ber-rel 14px + pegangan 40px, tombol cepat 58-60,
  grid 16-17px membungkus (elipsis dimatikan), TP/SL 68px bertumpuk di
  HP, Enter 108-112, PnL 32-42, aksi 64+. Label kontrol satu baris
  sendiri supaya kotak angka tidak terjepit. Halaman lain tidak ikut.
- Berkas: `index.html` penanda RAK 25e (CSS `.sim-lev-*`, HTML tiket,
  JS `LEV_MIN/LEV_MAX/LEV_CEPAT/sliderKeLev/levKeSlider/mmrKira`/`jarakLikuidasiPersen`/`likuidasiKira`/
  `peringatanLeverage`/`gambarKontrolLev`/`pasangKontrolLev`/
  `LEV_TIKET`/`LEV_AKTIF`) + RAK 25f (CSS `#pagePosisi` dan
  `.pandu-kartu` di akhir `<style>`); `server.js` penanda RAK 25e;
  uji `~/workspace/tools/playwright-shots/uji-leverage-250.mjs`.
- Jangan disentuh: slider leverage jangan kembali lurus 1-250 (angka
  harian jadi mustahil kena); mmr jangan kembali tetap 0,5%; kontrol
  aktif jangan dipagari lebih rendah dari tiket; likuidasi tetap
  perkiraan ±; ukuran 25f jangan bocor ke halaman lain; angka grid
  Posisi jangan kembali elipsis.
- Uji: `uji-leverage-250.mjs` 56/56 headless 320/390 (peta slider,
  semua tombol cepat, minus/plus/ketik 999, seret ujung, 250x aktif +
  muat ulang, pemandu 250x diperingatkan, ukuran terukur, nol
  terpotong, judul tab + popup AI di bawah) + `uji-harga-masuk.mjs`
  dan `uji-tamu-pemula.mjs` lama lolos sesudah kait leverage-nya
  disesuaikan. Tangkapan 320 diperiksa mata.
- Perintah: "leverage 250", "mentok", "geser bingung", "tombol
  cepat", "terlalu kecil", "besarkan semuanya", "tidak harus zoom".

### RAK 09b — Popup Tanya AI besar tapi melayang (11 Des 2026 malam, Restu + koreksinya: jangan penuh)
- Fungsi: HP panel AI tinggi **84% layar yang terlihat**, tepi halaman
  kelihatan di atas/sekeliling, bayangan melayang; desktop 520px /
  maks 86svh. Judul 18-20px, tombol agen/cepat 48-50px, isi obrolan
  15,5-16px, kotak ketik + tombol Tanya 66px/18px, tutup ✕ 50-52px
  jelas. Di HP tombol kecilkan disembunyikan (kerjanya sama dengan
  tutup, judul tidak terjepit). `askSyncViewport` memakai 84% dari
  visualViewport yang sama — keyboard naik panel melayang di atasnya,
  tidak kembali penuh. Tutup = hilang bersih, kunci gulir lepas,
  balon orca kembali.
- Berkas: `index.html` penanda RAK 09b (CSS akhir `<style>` +
  `askSyncViewport`); mesin agennya tetap RAK 09.
- Jangan disentuh: jangan kembalikan top/bottom 8px atau
  `vv.height - 16` (itu penuh, ditolak Restu); obrolan tetap guliran
  sendiri; tutup wajib melepas `ask-lock`.
- Uji: di `uji-leverage-250.mjs` — 320x844 terukur 84,0% (709px),
  celah atas 125px, font/kotak/tutup besar, tutup bersih.
- Perintah: "popup AI lebih besar", "jangan penuh", "80-85%",
  "tetap melayang", "kotak ketik AI".

### RAK 11i — Judul tab rapi, menunggu harga (11 Des 2026 malam, Restu bertanya kenapa BASI)
- Fungsi: tab berbunyi **"XAU 3.724,01 · RGJPROJECT"** (simbol aktif di
  depan, ikut koin grafik). Data tua/belum ada: **"· menunggu harga"**,
  kata BASI tidak diteriakkan di tab; tanda BASI tegas TETAP di dalam
  halaman tempat keputusan diambil. Favikon orca + titik hijau/merah/
  abu kesegaran tidak berubah.
- Berkas: `index.html` penanda RAK 11i (`updateTabTitle`,
  `updateFavicon`, `<title>` awal).
- Jangan disentuh: jangan hapus BASI di dalam halaman demi tab yang
  tenang; harga terakhir di tab tua wajib ditemani "menunggu harga"
  supaya tidak dikira hidup.
- Uji: di `uji-leverage-250.mjs` — segar persis `XAU 3.724,01 ·
  RGJPROJECT`, tua `... · menunggu harga · RGJPROJECT` tanpa BASI,
  favikon orca ada.
- Perintah: "judul tab", "BASI", "menunggu harga", "tab HP".

### RAK 01b — Keamanan & FAQ sebelum login (11 Des 2026 malam, Restu: orang bisa baca agar tidak ragu, rinciannya lengkap)
- Fungsi: di bawah form /login, satu lipatan **"Baru? Keamanan & FAQ"**
  terlipat bawaannya (login tetap utama, tombol Masuk di layar pertama),
  disclaimer persis selalu terlihat di bawahnya. Dibuka: pembuka +
  pita batas (bukan bursa/tanpa dompet/tanpa trading otomatis/sumber
  berlabel) + kotak oranye yang tidak pernah diminta, lalu **12 butir
  `<details>` sendiri-sendiri** (tanpa JS tambahan), tiap butir
  penjelasan lengkap bahasa sederhana: ini apa/untuk siapa/bukan
  jaminan profit, tidak bisa trading-menarik dana, login+sesi+peran
  tamu+rem tebakan, data di HP (termasuk jujur angka posisi dikirim
  sesaat bila pengguna minta AI membahasnya), batas jujur keamanan,
  harga dari mana (biquote/OKX/Gate + BASI), beda tipis dari bursa,
  PnL perkiraan (biaya ±0,05%/jalan, funding belum dipotong), pemula
  mulai dari mana, leverage 250x, Tanya AI itu siapa, lupa kata
  sandi/undangan/tanpa pembayaran. Kaki login dibetulkan jujur:
  pemilik 30 hari · tamu 7 hari.
- Berkas: `server.js` saja, penanda RAK 01b di `loginPage` (CSS
  `.login-info`/`.faq-butir`/`.login-disclaimer` + HTML `loginInfo`);
  form, token, rem, dan `handleLoginPost` tidak disentuh. Isi sejalan
  halaman Keamanan RAK 21 — ubah klaim di satu tempat, cek tempat lain.
- Jangan disentuh: jangan pajang ambang persis rem/teknis sesi (peta
  penyerang); jangan karang sertifikasi/jumlah pengguna/testimoni/
  "mustahil ditembus"; disclaimer persis "Ini bukan saran investasi,
  harap lakukan riset sendiri."; terlipat bawaannya jangan dibuka
  paksa; sumber harga di FAQ wajib ikut berubah bila umpannya ganti.
- Uji: `~/workspace/tools/playwright-shots/uji-faq-login.mjs` 51/51
  (server sungguhan lokal sandi uji: login pemilik/tamu/salah/tanpa
  sesi, 12 butir, tiap rincian >=479 aksara, 320/390 terlipat ringkas
  + terbuka nol terpotong, jempol >=50px, form tamu sungguhan masuk,
  nol error JS). Tangkapan terlipat 390 + terbuka 320 diperiksa mata.
- Perintah: "FAQ", "sebelum login", "orang ragu", "tulisan kecil",
  "rinciannya lengkap", "disclaimer login".

### RAK 26 — Undangan sekali pakai + akun sendiri (11 Des 2026 malam, Restu: "kita buat itu aja nanti bila ada teman yang mau analisis")
- Fungsi: pagar bot/akun ganda tanpa pendaftaran bebas. Pemilik membuat
  kode `RGJ-XXXX-XXXX` di `/undangan` (catatan untuk siapa, 24 jam,
  sekali pakai, bisa dicabut, maks 20 aktif, kode hanya tampil sekali
  + kartu salin textarea); teman menukarnya di `/undangan/daftar`
  jadi akun sendiri (nama unik 3-24, nama pemilik/terminal dilarang,
  kata sandi sendiri >=8, scrypt N=16384 bergaram per akun) dan
  langsung masuk sebagai TAMU RAK 25. Panel pemilik: daftar akun,
  terakhir masuk, matikan/hidupkan, undangan terakhir + statusnya.
- Keamanan: kode disimpan hanya HMAC-nya (kunci turunan kata sandi
  pemilik), kata sandi mentah tidak pernah disimpan; token sesi akun
  v3 membawa id + versi sesi dan diperiksa ke daftar akun hidup tiap
  permintaan, jadi mematikan akun menggugurkan sesi yang sedang jalan
  seketika dan cookie lama tetap gugur sesudah dihidupkan; kode
  diperiksa ulang sesudah scrypt lambat (dua kiriman bersamaan tidak
  melahirkan dua akun); tebakan kode + login satu rem IP RAK 01;
  pesan gagal satu untuk kode salah/hangus/kedaluwarsa/dicabut dan
  untuk nama tak ada/sandi salah/akun mati (scrypt bayangan tetap
  jalan agar lama jawaban tidak membocorkan nama); tamu 404 di panel
  maupun API, POST tamu tetap tertahan RAK 25; same-origin di semua
  POST. Kata sandi tamu bersama RAK 25 tetap cadangan.
- Penyimpanan: satu berkas `akun-undangan.json` (atomik tmp+rename,
  0600, rusak disingkirkan utuh) di `TERMINAL_DATA_DIR` ->
  `RAILWAY_VOLUME_MOUNT_PATH` -> `./data-lokal` (di .gitignore, repo
  publik). TANPA volume Railway cakramnya sementara: akun hilang tiap
  deploy dan panel memperingatkan terang-terangan (`DATA_AWET`).
  Resmi Railway (docs.railway.com/pricing/plans + /volumes, dicek
  11 Des 2026): volume $0,15/GB/bulan, Trial/Free maks 0,5 GB
  (+-US$0,08/bulan dari hibah), Hobby 5 GB; Postgres Railway =
  service + volume + RAM/CPU sendiri, jauh lebih mahal untuk satu
  berkas kecil. Volume = satu replika (memang keadaan kita).
- Berkas: `server.js` penanda RAK 26 (`UNDANGAN_MS`, `DATA_DIR`,
  `simpanAkunData`, `kodeAcak`, `periksaAkunLogin`, `akunDariToken`,
  `daftarPage`, `handleDaftarPost`, `panelUndanganPage`,
  `tanganiUndanganPemilik`, cabang v3 di `sessionRole`, akun di
  `handleLoginPost`, nama di `/api/sesi`); `index.html`
  `rgjMenuUndangan` (hanya dibuka untuk pemilik); `.gitignore`.
- Jangan disentuh: jangan buka pendaftaran bebas; jangan simpan kode
  atau kata sandi mentah; jangan longgarkan peran akun dari tamu;
  jangan hapus peringatan belum-awet sebelum volume terbukti.
- Uji: `~/workspace/tools/playwright-shots/uji-undangan.mjs` 44/44
  (dua peran, kode hangus/kedaluwarsa/dicabut, nama kembar tidak
  menghanguskan, akun dimatikan = sesi gugur, restart awet, rem 429,
  HP 320/390) + keadaan Railway tanpa volume `awet:false` + uji lama
  `uji-tamu-server.mjs` semua lolos. Tangkapan `uji/rak26-*.png`.
- Perintah: "undangan", "kode sekali pakai", "akun teman", "matikan
  akun", "bot", "akun ganda", "volume", "akun hilang".


### RAK 27 — Tekanan Pasar: funding, OI, long/short, tembok order (11 Des 2026 malam)
- Fungsi: halaman sungguhan `#/tekanan` (induk Futures, pintu menu atas
  grup DATA sesudah Likuidasi) untuk BTC/ETH/SOL/DOGE/HYPE (OKX Perp) +
  EVAA (Gate Perp) — rincian dalam satu bursa per koin; sejak RAK 27b
  ditambah gabungan semua bursa teratas. Pemilih koin
  besar + ringkasan 6 koin bisa diketuk; per koin: "Pasar sesak sebelah
  mana" bahasa pemula (faktual + hati-hati bahan bakar likuidasi, TANPA
  label/perintah masuk posisi), harga acuan, funding (siapa membayar
  siapa + $ per $1.000, hitung mundur bayar hidup per detik, tahunan
  berlabel perkiraan), open interest USD+koin (perubahan 5m/1j/24j
  utamanya pctKoin + selisihMenit pembanding persis), long/short akun
  dan pedagang besar batang TERPISAH, tembok order (gugus 0,1% 5 tiap
  sisi mengelilingi tengah buku, 8+8 tembok harga persis + jumlah order
  bila diterbitkan, total pita ±2% dengan ≥ bila pitaTerpotong,
  kedalaman persis, peringatan snapshot/pameran), kaki 6 catatan
  kejujuran server. Umur per bagian dari fetchedAt + badge BASI (stale
  server ATAU lewat ambang: tembok 60, harga 75, OI 120, funding 300,
  LS 480 dtk). Ringkasan kecil: Futures sesudah kisi koin (6 baris,
  ketuk = halaman penuh koin itu) dan Posisi di bawah tiket+posisi
  aktif mengikuti koin simulasi; XAU = catatan spot tanpa funding/OI
  saja, angka kripto sengaja tidak ditampilkan di samping Enter emas.
- Berkas: `server.js` RAK 27 (`/api/tekanan` di belakang login,
  `tekananPasar`/`tekKoinOkx`/`tekKoinEvaa`/`tekRingkasBuku`/
  `tekAmbil`, cache tembok 8/OI 15/funding 60/LS 120/riwayat 180 dtk);
  `index.html` RAK 27 (CSS `.tek-*` di akhir `<style>`, `pageTekanan`/
  `tekKoin`/`tekSemua`/`tekIsi`, `tekRingkasFutures`/`tekRingkasPosisi`,
  skrip terakhir `panelSesak`/`panelTembok`/`gambarSemua`/`denyut`,
  registri RAK 12b + `tekanan`, kapsul RAK 16).
- Jangan disentuh: poll hanya halaman terkait terlihat + dokumen
  visible (Tekanan ±12 dtk, ringkasan ±30 dtk, jeda dihitung dari poll
  SELESAI; fetch 75 dtk karena muat pertama bursa lambat terukur 36 dtk
  di uji lokal — jangan turunkan ke 30). Angka terakhir tidak pernah
  dihapus: poll gagal hanya mengubah status, bagian yang tiba-tiba null
  dipertahankan berlabel BASI (`gabung`), null sejak awal tampil "belum
  terambil — galat server". Semua teks server lolos `esc()`, simbol dari
  daftar klien sendiri. Panel sengaja tidak dilipat RAK 23 (tujuan
  halaman + digambar ulang tiap poll). Kelas lama `.bid`/`.ask` forex
  (bid merah/ask hijau) ditimpa eksplisit di `.tek-gugus-baris`.
  Entri `tekanan` di `JELAS_HALAMAN` server terpasang pada suntingan
  yang sama (11 Des malam), jadi tombol Jelaskan halaman ini bekerja.
- Uji: `~/workspace/tools/playwright-shots/uji-tekanan-pasar.mjs` semua
  lolos (stub respons NYATA /tmp/tekanan: penuh, sebagian null+stale+
  pitaTerpotong, poll gagal angka tetap, poll berhenti 13,5 dtk saat
  tersembunyi lalu jalan lagi, hitung mundur per detik, navigasi menu/
  kembali/ringkasan, XAU spot, teks server ber-HTML tampil sebagai
  teks, 320/390 nol terpotong, nol error JS) + server lokal data nyata
  sekali (proxy VM lambat: funding+LS 6 koin masuk, sisanya "belum
  terambil" jujur lalu terisi poll berikutnya, nol error). Tangkapan
  `uji/rak27-*.png`.
- Perintah: "tekanan pasar", "funding siapa membayar", "open interest",
  "long short", "pedagang besar", "tembok order", "sesak sebelah mana".

### RAK 27b — Tekanan Pasar semua bursa teratas (11 Des 2026 malam, Restu: bisakah dari semua bursa teratas)
- Fungsi: per BTC/ETH/SOL/DOGE/HYPE `bursa[]` + `gabungan` di
  `/api/tekanan`, panel "Semua Bursa" sesudah panel sesak; rincian
  lama tetap OKX (EVAA Gate saja, gabungan null). Hidup teruji dari
  VM: Bitget (ticker/funding interval dibaca HYPE 4j/merge-depth
  ember/LS akun, DOGE LS tidak diterbitkan), Hyperliquid (satu
  metaAndAssetCtxs, funding PER JAM, l2Book nSigFigs 3, LS akun
  tidak ada), Deribit BTC/ETH inverse+USDC dan SOL USDC (OI JEDA
  8 JAM resmi, funding kontinu damper, buku seketika). Binance
  HTTP 451 + Bybit 403 geo dari VM: modul ber-probe resmi maks
  1x/jam, mati beralasan bukan nol, menyala sendiri bila IP server
  dilayani (jalur hidupnya BELUM teruji nyata); JANGAN mengelilingi
  blokir. dYdX sengaja di luar (OI 0,005-2,4% HL).
- Gabungan jujur: OI dijumlah bursa seketika saja (Deribit di luar),
  funding rata-rata tertimbang OI sesudah normalisasi 8 jam,
  long/short TIDAK dicampur, tembok +-2% termasuk Deribit berlabel
  batas bawah bila pita terpotong, cakupan selalu disebut.
- Berkas: `server.js` RAK 27b (helper host tetap, antrean Deribit
  <=1/dtk, LS Bitget 1,1 dtk berurutan, probe Binance/Bybit);
  `index.html` RAK 27b (CSS + panel Semua Bursa + pertahanan poll).
- Jangan disentuh: Bybit wajib singleOpenInterest (biasa dua sisi
  2x); Deribit inverse USD vs linear koin; funding HL per jam;
  bursa mati jangan jadi nol/disembunyikan; timeout probe jangan
  di-cache sejam (hanya HTTP pasti).
- Uji: server lokal data nyata 138 pemeriksaan (BTC OI gabungan
  $5,09 M OKX+Bitget+HL, funding8j tertimbang di antara min-maks,
  Deribit di luar jumlah, Binance 451/Bybit 403 mati); frontend
  `uji-tekanan-27b.mjs` 64 lolos 320/390 + uji lama lolos. Muat
  dingin VM proxy 62 dtk, berikutnya 20-27 dtk — kecepatan Railway
  BELUM terbukti, ukur sesudah deploy.
- Perintah: "semua bursa", "Binance Bybit", "gabungan", "bursa mati".

### RAK 27c — Binance/Bybit via Coinalyze (12 Des 2026)
- Fungsi: probe resmi RAK 27b tetap vonis pertama. Hidup = modul
  langsung lama persis dan nol panggilan Coinalyze; probe tidak hidup
  + env `COINALYZE_API_KEY` ada = OI, funding, dan long/short baris
  Binance/Bybit dibaca tangan kedua dari API resmi
  `api.coinalyze.net/v1`, berlabel `sumber: Coinalyze` / lencana VIA
  COINALYZE + atribusi bertautan do-follow sekali per panel. Tanpa
  kunci = perilaku lama utuh. Ini bukan mengelilingi blokir: tidak
  ada cermin/proxy ke bursa, hanya agregator berkunci kita sendiri.
  Kunci hanya `process.env`, header `api_key` saja (tidak pernah
  query/log/JSON/halaman); galat hulu tidak diteruskan mentah.
- Penemuan saat jalan, kode/simbol tidak dikarang: `/exchanges` +
  `/future-markets` cache 24 jam (helper sendiri batas 16MB,
  deadline 20 dtk, host tetap), nama bursa dari daftar dikenal
  (persis didahulukan, varian wilayah ditolak; bila tidak ketemu log
  server menyebut nama yang tersedia), pasar perpetual + STABLE +
  base koin + quote USDT, `symbol_on_exchange` persis SYMUSDT
  didahulukan. Koin tidak ketemu = tidak-ada beralasan.
- Kuota resmi 40/menit/kunci, TIAP SIMBOL 1 panggilan. Maks 10
  simbol: penemuan 2 + OI USD 10 + OI koin <=10 (hanya BASE_ASSET) +
  funding 10 + LS <=10 = dingin bisa 42. Penjaga anggaran bergeser
  60 dtk di kode, semua loader terserialisasi, inti OI+funding
  sebelum LS; bagian yang tidak muat DITUNDA beralasan jatah (LS
  dingin penuh terisi poll sesudah jendela bergeser, ±1 menit),
  halaman tidak menunggu dan 40 tidak ditembus. TTL inti 3 menit,
  LS 10 menit, penemuan 24 jam: menetap <=10/menit inti rata-rata +
  <=1/menit LS; ledakan TTL bersamaan maks 40 persis. 429 = berhenti
  semua endpoint sekurangnya Retry-After, cache stale berlabel;
  401 = kunci ditolak, mundur 10 menit. `tekAmbil` diperluas
  `pesanPengguna`/`mundurMinMs`/`mundurPersisMs` opsional saja.
- Batas jujur: Coinalyze tanpa mark price dan buku order (null
  ber-`markCatatan`/`tembokCatatan` "tidak tersedia", bukan "belum
  terambil"; hidup cukup OI+funding). Funding API dalam PERSEN,
  diubah desimal, tetapi interval tidak diterbitkan dan API diam
  soal normalisasi 8 jam (situs webnya menulis ternormalisasi) —
  `intervalJam`+`rate8j` null, DI LUAR gabungan funding, angkanya
  per kartu. OI tangan kedua ikut jumlah seketika, `fetchedAt` dari
  `update` data bila sah, catatan cakupan menyebut bisa berjeda;
  denominasi bukan BASE_ASSET = koin null, dan `oiKoin` gabungan
  null bila ada baris OI tanpa koin (yang hilang bukan nol). LS titik
  5 menitan terakhir definisi Coinalyze, tetap tidak dicampur.
  Ambang BASI frontend khusus (`AMBANG_COINALYZE` OI/funding 480,
  LS 1500 dtk) supaya cache 3/10 menit tidak selalu diteriaki BASI;
  stale server tetap BASI seketika.
- Berkas: `server.js` RAK 27c (`tekCoinalyzeSemua`,
  `tekBarisCoinalyze`, gabungan/catatan/FAQ/Jelaskan diperbarui);
  `index.html` lencana sumber + atribusi + cara baca tangan kedua.
  `bot-kertas.js` tidak disentuh.
- Uji: `~/workspace/tools/playwright-shots/uji-tekanan-27c.mjs`
  54 lolos 0 gagal — server sungguhan + preload
  `uji-tekanan-27c-preload.cjs` yang meniru https saja (tanpa pintu
  belakang produksi, tanpa kunci asli): kode bursa asing Q7X/K2M +
  pengganggu varian, dingin 32 satuan lalu LS tertunda/terisi, tidak
  pernah >40/60 dtk bergeser, TTL, 429+Retry-After 120 dtk stale
  tanpa tembakan, 401, koin tidak ada/has_ls false/CONTRACTS,
  gabungan hitungan tangan (OI BTC $14,3M/143.000 termasuk
  Binance+Bybit; funding 0,00012 tanpa Coinalyze), probe hidup nol
  Coinalyze, tanpa kunci 451/403 lama persis, frontend 320/390 +
  respons server lama, kunci tidak bocor. Uji lama 27 + 27b semua
  lolos lagi. Tangkapan `uji/rak27c-*.png`. Server nyata lokal tanpa
  kunci (`uji-tekanan-27c-nyata.mjs`, data bot salinan terpisah, bot
  otomatis): login 200/303, tanpa sesi 401, healthz 200,
  `/api/tekanan` dingin 200 dalam 124,9 dtk lewat proxy VM yang
  sedang sangat lambat (beberapa bursa mati/sebagian; probe
  Binance/Bybit kali ini timeout, BUKAN 451/403 — kata wilayah
  persisnya terbukti di tiruan, bukan lari ini), Binance/Bybit mati
  beralasan tanpa label sumber. Poll kedua + /pemilik lari itu tidak
  selesai (dihentikan saat masih menggantung di proxy), jadi belum
  ada angka kecepatannya.
- BELUM terbukti, wajib verifikasi sesudah deploy berkunci: nama/
  kode bursa dan simbol Coinalyze sungguhan (bila "tidak ketemu",
  log server menyebut nama tersedia — perbaiki daftar dikenal dari
  bukti itu), denominasi OI tiap kontrak, jeda nyata `update`,
  has_ls tiap koin, kecepatan Railway, dan LS dingin ±1 menit.
  Khusus funding: bandingkan funding HYPE Binance yang interval
  aslinya 4 jam dengan rate langsung/riwayat resminya pada jam yang
  sama — bila nilai API terbukti SUDAH setara 8 jam (dua kali rate
  4 jamnya, konsisten beberapa titik), barulah `rate8j` boleh
  dinyalakan; sebelum bukti itu jangan.
- Perintah: "Coinalyze", "Binance Bybit tangan kedua", "via
  Coinalyze", "kuota tekanan".

### RAK 03b — Lonjakan FOMC (11 Des 2026, uji beban)
- Fungsi: tick live menggerakkan SEMUA timeframe (ember berjangkar candle
  sumber), tick tua ditolak, gap satu candle baru tanpa karangan, cat
  digabung ±20x/detik tapi H/L tiap tick masuk, pan/crosshair tidak
  terseret, penanda harga di luar skala manual, candle kripto lahir saat
  ember berganti, sembuh dari sumber sesudah SSE nyambung lagi + tiap 90 dtk.
- Berkas: `index.html` — penanda `RAK 03b`, `masukkanTickCandle`,
  `catTick`, `sembuhkanCandleXau`, `__hargaLuarSkala`.
- Jangan disentuh: jangan kembalikan cat per tick atau tick M1 saja;
  penyembuhan tidak boleh mereset zoom/geser/skala.
- Uji: `~/workspace/tools/playwright-shots/uji-fomc-lonjakan.mjs` semua
  lolos (3000 tick CPU 6x lambat 165ms, M5 hidup, gap, tick tua, manual,
  AI, WASPADA, kripto, putus-nyambung, 320px).
- Perintah: "lompatan candle", "FOMC", "chart membeku", "spike".


### RAK 28 — Ruang Pemilik + bot kertas XAU $10→$20 (11 Des 2026 malam, Restu: khusus untuk aku, pisahkan dari undangan)
- Fungsi: halaman `/pemilik` hanya pemilik (tamu 404 di halaman DAN API,
  rute diperiksa sebelum gerbang hanya-baca RAK 25). Bot KERTAS otomatis
  XAU M1+M5 dari strategi Analisis AI RAK 06b (candle tertutup, zona
  swing terklaster, RR≥1,3, pemicu/pembatal), modal bohongan $10 bersama,
  target $20, risiko tetap $0,20/posisi tanpa martingale, maks 2 posisi,
  entry ASK/BID tick nyata, spread+selisih+komisi perkiraan dipotong,
  SL buffer maks(0,2ATR, 2,5×spread, derau sumbu) lantai 0,9ATR, TP
  sebelum tembok lawan, berita USD tinggi menahan entry, pagar rugi
  harian 20%/4 SL jeda 2 jam/modal habis/target (tidak hidup sendiri),
  putaran + arsip (berapa entry sampai target/gagal), corong sinyal,
  rapor per tf/sisi/zona/sentuhan/sesi/utama-lawan/RSI (n<20 belum
  divonis), diagnostik MFE/MAE + bayangan sesudah SL + nyaris TP,
  laporan hari ini + pelajaran hanya bila sampel cukup. TIDAK ada
  perintah bursa/MT5/dompet/kunci; likuiditas kripto tidak dipakai
  untuk XAU (tidak ada buku order XAU dari sumber kita).
- Berkas: `bot-kertas.js` (mesin + halaman + API, penanda `RAK 28`);
  `server.js` penyambung `botKertas` + rute sebelum gerbang tamu;
  `index.html` `rgjMenuPemilik` tersembunyi kecuali pemilik. Data
  `DATA_DIR/bot-kertas-xau.json` (tanpa volume Railway riwayat hilang
  saat deploy, diperingatkan di halaman). `TERMINAL_BOT_KERTAS=mati`
  mematikan timer untuk uji.
- Jangan disentuh: jangan longgarkan gerbang layak demi banyak entry;
  jangan jadikan uang sungguhan tanpa kata baru Restu; $0,20 risiko jauh
  di bawah lot minimum broker (0,01 lot = 1 ons) — catatan jujur itu
  wajib tetap di halaman. Kalender tak terbaca = entry ditahan.
- Uji: `uji-bot-kertas-unit.js` 15/15 + `uji-bot-kertas-server.mjs`
  16/16 (dua peran, evaluasi data nyata biquote, 320/390 nol keluar
  layar) di `~/workspace/tools/playwright-shots/`.
- Perintah: "ruang pemilik", "bot kertas", "rapor zona", "berapa entry",
  "akurat atau meleset", "SL TP risiko".
- RAK 28b (11 Des 2026 22.12, Restu: ruangannya panjang banget; detail
  lengkap tanpa celah; bot bersampingan data bukan tebakan): kartu atas
  ringkas tak dilipat (ekuitas besar, PnL, menang/kalah, entry, hari
  ini, saklar), 13 panel lipat pola RAK 23 (`kartuLipat`, hitungan
  segar, tombol 48px, pilihan `rgj-pemilik-lipat-v1`; posisi jalan
  terbuka bawaan, rincian tertutup). Laporan: tabel harian WIB 16
  kolom (`laporanHarian` server dari semua posisi), tabel SEMUA posisi
  tertutup 43 kolom gulir mendatar (API tidak lagi 30 terakhir),
  ringkasan total gabungan/M1/M5. Bukti data di samping keputusan:
  `candlePemicu` OHLC dicatat saat entry/dilewati (pencatatan saja,
  gerbang sama), syarat persis + tick dibayar + zona/ATR/RSI/spread;
  rencana menampilkan data yang ditunggu. Uji
  `uji-pemilik-lipat.mjs` 19/19 320/390 + unit lama 15/15.
- RAK 28c (11 Des 2026 22.49, Restu: akun PrimeXBT-ku cent 1:2000,
  sesuaikan lalu trading cepat): model `cent-2000`. Resmi PrimeXBT
  (halaman+blog cent): $10=1.000 USC, 1 lot cent=0,01 standar,
  s.d. 1:2000 XAU (ekuitas <$1.000), Zero Stop Out, MT5 komisi $0.
  PERKIRAAN berlabel (tak diterbitkan publik): standar XAU 100 ons
  => 1 lot cent=1 ons, lot min/langkah 0,01, selisih $0,05/ons —
  verifikasi di spesifikasi MT5 Restu. Risiko TETAP $0,20=20 USC:
  lot dari jarak SL dibulatkan KE BAWAH 0,01 (risiko <=20 USC), lot
  min kelewat (SL >$20) = entry dilewati berlabel angka, margin
  nilai/2000 wajib muat bebas, stop-out ekuitas mengambang $0.
  Cepat: evaluasi 2 dtk, pantau tick 250 ms, halaman 5 dtk; entry
  tetap candle tertutup (cache candle server belasan detik jujur).
  Migrasi `migrasiBilaSiap`: putaran lama diarsip UTUH (riwayat ikut),
  menunggu posisi lama selesai. Tabel 45 kolom (lot cent+margin).
  Uji unit 17/17 + lipat 19/19.
- RAK 28d (11 Des 2026 22.54+, Restu kirim bukti MT5 sendiri +
  "naikkan order ke 0.1 lot" + tampilan lebar + chart zona TP/SL):
  model `cent-2000-mt5`, SATU migrasi arsip utuh dari ons-desimal
  maupun cent-2000 (posisi lama selesai model lamanya, spread mentah).
  `BUKTI_MT5` satu sumber: akun Cent Metals 1:2000 fee 0% stop-out 0%;
  chart 22.54 WIB bid 3697,78 ask 3698,13 = spread nyata $0,35 (iklan
  "from 0.1" bukan bukti); riwayat 7 Des 5 buy 0,01 lot PERSIS 1 USC
  per $1 => 1 lot cent = 1 ons TERBUKTI (uji lewat `pnlHarga` bot),
  sell 0,00 vs model 0,15 = anomali jujur tak dikarang. Spread efektif
  `spreadEfektif` = maks(biquote, lantai $0,35) simetris dari mid untuk
  gerbang 0,15xATR (butuh ATR >=2,33, tidak dilonggarkan)/buffer/
  entry/TP-SL/stop-out; mentah+efektif+lantai disimpan per posisi.
  Ukuran DASAR 0,10 lot = 0,1 ons tetap tanpa martingale ($1 SL = 10
  USC; khas M1 +-43 USC, M5 +-83 USC); pagar keras terbuka: risiko
  baru+terbuka <= sisa jatah rugi harian, kelewat = dilewati berlabel,
  lot tidak dikecilkan. Panel bukti MT5 + ukuran/risiko (ATR hidup).
  Lebar RAK 16c: tepi .app 10/14px maks 1180, HP 1 kolom, >=760 dua,
  >=1200 tiga (panel >=340px), kartu atas/grafik/posisi/tabel sebaris.
  Grafik canvas ringan sendiri: candle tertutup cache bot
  (`/api/pemilik/bot/grafik`, pemilik saja 404 tamu, muat 15 dtk),
  M1/M5, zona hijau/merah tembus pandang, garis entry/TP/SL berlabel,
  skala kanan, level jauh = penanda tepi, harga hidup tick efektif.
  Tabel 49 kolom. Uji unit 21/21 + lipat/lebar/grafik 58/58
  (320/390/768/980/1280, tangkapan rak28d-*).

### RAK 16b — Menu samping profesional (11 Des 2026 malam, Restu dari tangkapan layar)
- Fungsi: "tampilan menu itu bentuknya rapikan seperti profesional dan
  warna sesuaikan". Referensi bilah samping Apple (HIG: sasaran sentuh
  >=44pt, satu aksen, hierarki bobot+jarak) + palet 7 OLED RAK 11g +
  Geist RAK 11h. Ikon huruf campur (◈ ₿ ◎ ▥ ✦ ▩ ?) jadi SATU keluarga
  garis buatan kita (petak 24, goresan 1,7, ujung bundar; Analisis/
  Kalender/Jurnal persis menu bawah); sampanye keluar dari menu, ikon
  redup #AEAEB2, aktif saja lavender (latar #3A3A3C + bilah kiri 3px).
  Laci #1C1C1E radius 20 lebar min(356, 100vw-36), baris 62px, judul
  15,5/650, keterangan 12 dipendekkan agar SEBARIS di 320 pun (panah
  sembunyi <=360), kelompok 11px tanpa garis hias, tutup/keluar 44px.
  Laci terbuka menyembunyikan menu bawah + balon AI (dulu menimpa
  tombol Keluar); tulisan kecil merek tampil lagi di laci.
- Berkas: `index.html` blok CSS `RAK 16b` TERAKHIR + isi `<aside
  id="rgjLaci">` (ikon SVG + `.rgj-menu-teks`); skrip RAK 16 identik.
- Jangan disentuh: ID, `data-tujuan`, `hidden` undangan/pemilik, rute;
  ikon baru wajib keluarga garis yang sama, warna baru wajib RAK 11g.
- Uji: `~/workspace/tools/playwright-shots/uji-menu-samping-16b.mjs`
  40/40 di 320+390 (18 butir SVG, baris 62, keterangan sebaris, aktif,
  rute tekanan, Escape, tamu, nol error); 8 skrip `node --check` OK,
  ID sama seperti sebelum (kembar lama `panduInput` bukan dari sini).
  Tangkapan `uji/rak16b-menu-*.png` diperiksa mata.
- Perintah: "rapikan menu", "seperti profesional", "warna sesuaikan".

### RAK 16c — Menu lebar seperti halaman utama (11 Des 2026 malam)
- Fungsi: Restu "masih panjang dan kurang lebar, buat lebar seperti menu
  utama kita" (di HP mode lebar laci 356px hanya sepertiga layar).
  Panel selebar isi halaman (tepi 10px HP / 14px lebar, maks 1180),
  ubin alat berkelompok: 2 kolom HP (judul saja, kaki slogan sembunyi),
  3 kolom >=641 (keterangan tampil), 4 kolom >=1080; ubin #2C2C2E
  radius 15, aktif #3A3A3C + lavender RAK 16b, panah pensiun.
  Di 980 semua 18 muat tanpa gulir; HP tetap gulir pendek (isi 959
  vs tampak 678 di 390) karena ubin jempol 66px dipertahankan.
  CELAH KETEMU+DITUTUP: `display:flex` butir mengalahkan `hidden`,
  Undangan/Ruang Pemilik dulu IKUT TERLIHAT tamu (rute tetap 404);
  kini `.rgj-isi-menu[hidden]{display:none!important}`.
- Berkas: `index.html` blok CSS `RAK 16c` TERAKHIR saja; 8 skrip
  identik huruf per huruf, ID/data-tujuan/peran sama.
- Jangan disentuh: aturan `[hidden]` itu, ID, rute, ikon/palet 16b.
- Uji: `~/workspace/tools/playwright-shots/uji-menu-lebar-16c.mjs`
  76/76 di 320/390/768/980/1280 (lebar, kolom, jempol, judul utuh,
  tamu computed sembunyi, aktif, rute tekanan, Escape, nol error);
  tangkapan `uji/rak16c-menu-*.png` diperiksa mata.
- Perintah: "panjang", "kurang lebar", "lebar seperti menu utama".

### RAK 28e — Pagar pisah bot + aturan tetap naik aman (11 Des 2026 23.15 WIB, aturan tetap Restu)
- Kejadian: email Railway "deployment crashed" ±23.05 WIB, sesudah
  commit bot RAK 28d (23.04). Produksi dicek 23.10-23.16 WIB sudah
  membalas lagi: /healthz 200 {"ok":true} berulang, /login 200 utuh,
  /pemilik tanpa sesi 401. SEBAB crash 23.05 TIDAK TERBUKTI: log
  Railway tidak bisa dibaca dari sini, dan reproduksi lokal TIDAK
  jatuh (server penuh + volume disimulasikan + keadaan bot model lama
  dengan posisi M1 long terbuka menunggu migrasi seperti tangkapan
  produksi 22.58 + bot otomatis + halaman/API/grafik pemilik
  berulang, RSS ~138 MB; bot dengan tick hidup bergerak, posisi lama
  tutup batas waktu, migrasi ke cent-2000-mt5 bersih). Jangan pernah
  menyebut sebabnya ketemu tanpa log Railway; yang di bawah ini
  penguatan pagar, bukan vonis sebab.
- Celah nyata yang ketemu saat memeriksa: require+buatBotKertas
  telanjang di tingkat atas server.js SEBELUM listen — galat bot di
  situ fatal bagi seluruh website (penjaga proses exit 1 sebelum
  listen); galat tangani() bisa menggantung permintaan. Kini PAGAR
  PISAH: pembuatan bot dibungkus (gagal = bot mati berlabel log+diag,
  website naik; pemilik di rute bot 503 berlabel, tamu 404, tanpa
  sesi 401), tiap panggilan rute bot lewat tanganiBotKertasAman
  (galat = 500 hanya pemilik di rute bot, selebihnya 404), timer
  evaluasi/tick sudah menangkap galat sendiri. Akses tidak berubah.
- Berkas: `server.js` penanda "PAGAR PISAH BOT" + RUTE_BOT_KERTAS +
  tanganiBotKertasAman; bot-kertas.js tidak disentuh paket ini.
- Uji: bot meledak saat dimuat -> website naik, healthz/login 200,
  pemilik 503, tamu 404, tanpa sesi 401; bot galat tiap rute ->
  pemilik 500, tamu 404, website tetap hidup; keadaan produksi
  sungguhan (posisi lama terbuka) jalan normal sesudah pagar.
- ATURAN TETAP RESTU (11 Des 2026 23.15 WIB), berlaku tiap naik:
  1. Uji keadaan produksi sungguhan sebelum naik, termasuk posisi
     terbuka dan data/keadaan lama yang akan ditemui kode baru —
     bukan hanya keadaan kosong/sintetis.
  2. Bot (atau mesin sampingan mana pun) jatuh TIDAK BOLEH
     menjatuhkan website: pagar pisah wajib, website inti didahulukan.
  3. Sesudah naik langsung cek kesehatan produksi (/healthz, /login,
     rute yang disentuh); jatuh = kembali ke versi sehat terakhir
     dulu, baru bedah sebabnya.
  4. Satu perubahan besar sekali naik, supaya biang crash langsung
     ketahuan dan kembali versi sehat itu murah.
- Perintah: "bagus, aturan tetap".


### RAK 28f — Ruang Pemilik secepat tick (11 Des 2026 23.26 WIB, Restu: gerak nya masih sangat lambat, PnL dan naik turun harganya)
- Sebelumnya: laporan penuh tiap 5 detik, grafik 15 detik candle
  tertutup saja, garis harga dari tick laporan 5 detik. Kini SSE
  khusus pemilik `GET /api/pemilik/bot/hidup` mendorong payload
  kecil yang dihitung SERVER: tick efektif+mentah+receivedAt+segar,
  per posisi {hargaKini, PnL jalan, R}, PnL jalan total, ekuitas
  realisasi + ekuitas hidup, tanda tangan keadaan (putaran,
  hidup/selesai, id posisi terbuka, entryTotal, jumlah tertutup),
  waktu server. Rumus PnL jalan DIEKSTRAK jadi satu `pnlJalanPosisi`
  yang dipakai `laporan()` DAN `potretHidup` — tidak ada rumus ganda.
- Dorong hanya saat tick berubah (receivedAt/bid/ask mentah) atau
  tanda tangan berubah. Satu interval bersama ±50 ms HANYA selama
  ada klien tersambung (berhenti saat klien terakhir putus, unref,
  galat ditangkap sendiri), heartbeat komentar ±25 detik, maks 8
  klien (ke-9 429), header sama /events (no-store, X-Accel-Buffering
  no). Jalur tick Beranda TIDAK disentuh: tidak ada hook ke
  acceptPrice/broadcast, bot hanya membaca ulang deps.tick().
  Rute baru masuk RUTE_BOT_KERTAS server.js: bot mati = 503 pemilik /
  404 tamu, tanpa sesi 401, pagar pisah RAK 28e utuh.
- Halaman: EventSource, per tick hanya simpul ber-id/data-atribut
  (#hidup-tick + label basi, #hidup-ekuitas, harga kini + PnL/R tiap
  posisi, hitungan kepala panel posisi), BUKAN render() penuh. Warna
  ikut tanda. Ekuitas besar tetap REALISASI berlabel; baris baru
  "Ekuitas hidup $X = Y USC (realisasi ± PnL jalan, belum terkunci)";
  tanpa posisi harga tetap bergerak + PnL jalan $0; tanpa tick PnL
  null berlabel, tidak dikarang. Tick yang menua di layar (sumber
  diam) dilabeli basi lagi dari jam server payload (pagar 30 dtk
  yang sama); sambungan putus berlabel merah, tidak beku terlihat
  segar. Sesudah render() penuh angka hidup terakhir diterapkan lagi.
- Candle berjalan grafik pemilik (pola ember RAK 03b skala kecil):
  dari tick SSE (mid), ember berjangkar waktu buka candle terakhir
  sumber per TF (M1 60 dtk, M5 300 dtk; jangkar kedua TF dimuat sejak
  awal dari cache bot), tick tua ditolak, gap = satu candle baru tanpa
  karangan, digambar lebih terang + sumbu/tepi putus-putus + legenda.
  Candle tertutup resmi yang dimuat (15 dtk) membuang candle berjalan
  embernya — data resmi menang. Gambar digabung maks ±20x/detik, tiap
  tick tetap masuk H/L, tidak menggambar saat document.hidden.
  EventSource sengaja tetap tersambung saat tersembunyi (payload kecil
  hanya saat berubah, H/L utuh saat kembali, tanpa kedip sambung
  ulang); yang berhenti hanya gambar canvas.
- Laporan penuh 5 detik -> ±15 detik, tetapi SEGERA saat tanda tangan
  keadaan SSE berubah (entry/posisi tutup/status; pagar 1 dtk +
  antrean satu muat ulang) dan saat halaman kembali terlihat.
- BATAS JUJUR: jeda sampai ±50 ms interval + jaringan ke HP; terukur
  lokal 8 sampel suntik tick -> DOM berubah 17-53 ms (SSE 18-53 ms).
  Candle berjalan hanya dari tick yang diterima halaman SEJAK DIBUKA,
  ekor resmi menyusul saat tertutup. Tick tetap biquote secepat sumber
  mengirim — biquote diam = harga diam, itu sumbernya bukan halaman,
  dan tidak ada gerak karangan. TP/SL bot sendiri tetap dipantau
  pantauTick 250 ms di server, TIDAK berubah; strategi, gerbang,
  ukuran, spread, entry tidak disentuh paket ini (satu perubahan
  besar sekali naik, aturan tetap RAK 28e).
- Berkas: `bot-kertas.js` penanda `RAK 28f` (server: tickPublik,
  pnlJalanPosisi, tandaKeadaan, potretHidup, tanganiHidup; halaman:
  mulaiHidup, terapkanHidup, masukkanTickJalan, mintaGambarGrafik);
  `server.js` satu baris rute di RUTE_BOT_KERTAS saja; index.html
  tidak disentuh.
- Jangan disentuh: rumus PnL satu fungsi (jangan salin ke halaman),
  pagar pemilik/404 tamu, interval hanya selama ada klien, label
  basi/putus, data resmi menang atas candle berjalan.
- Uji: `~/workspace/tools/playwright-shots/uji-pemilik-hidup-28f.mjs`
  38/38 (keadaan produksi cent-2000-mt5 M1 long + M5 short terbuka +
  tertutup + arsip; jeda terukur; PnL DOM = server persis; ekuitas
  hidup = realisasi + PnL; tick diam nol dorongan; render tidak
  mundur; tanda tangan -> laporan segera; basi; tanpa posisi; putus
  berlabel + sambung ulang; interval berhenti; 429 klien ke-9; candle
  H/L/C, tick tua, gap, resmi menggantikan lewat interval 15 dtk
  sungguhan, M5; server.js sungguhan volume simulasi + login + bot
  otomatis, tamu 404, tanpa sesi 401, /events jalan; bot diledakkan
  saat dimuat = website naik, hidup 503/404). Uji lama: unit bot
  21/21, pemilik lipat 58/58. Tangkapan `uji/rak28f-pemilik-*.png`
  diperiksa mata.
- Perintah Restu: "gerak nya masih sangat lambat", "pnl dan naik
  turun harga nya".

### RAK 28g — Banyak rencana bersenjata, semua arah (11 Des 2026 malam, Restu: bisakah membuat rencana banyak, gunakan analisis ganda di setiap kemungkinan arah)
- PAKET KEDUA TERPISAH di atas RAK 28f (potret 28f utuh di
  `paket-28f-kecepatan-tick/`, tidak disentuh; naik satu-satu aturan
  RAK 28e: 28f dulu, cek kesehatan, baru 28g). Berkas paket ini:
  `bot-kertas.js` penanda `RAK 28g` + berkas ini + uji baru; server.js
  dan index.html TIDAK disentuh, jalur tick Beranda tidak disentuh.
- Fungsi: per jalur maks 6 rencana bersenjata dari zona NYATA
  (`MAKS_RENCANA_JALUR`): retest 2 zona terdekat per sisi + jebol-lalu-
  retest 1 per sisi (`a.kandidat` di `hitungAnalisis`, satu
  `buatSkenario` parametrik — rumus entry/SL/TP/RR/gerbang persis
  sama, tidak ada salinan). Alasan 6: zona ketiga hampir selalu di
  luar pagar 3xATR/di balik zona kedua, jebolan kedua searah sudah
  tertinggal jauh. Jebol (`cariJebol`) = candle TERTUTUP menembus tepi
  jauh zona + buffer maks(0,1xATR, spread efektif) dalam 6 candle
  terakhir, lintasan baru, belum dibatalkan tutup balik; sumbu saja
  BUKAN jebolan. Zona berbalik peran, ditunggu retest + candle pemicu
  tertutup SEARAH jebolan (tutup >= buka long). Gerbang RR>=1,3 /
  jarak <=3xATR / spread 0,15xATR / berita / jatah harian / margin /
  jeda SL / stop-out TIDAK dilonggarkan.
- Yang datanya muncul duluan yang masuk. Urutan satu candle
  deterministik tertulis: RR lebih tinggi -> sentuhan lebih banyak ->
  retest sebelum jebol-lalu-retest -> id; dicoba berurutan sampai satu
  masuk (gagal gerbang = dilewati berlabel), pemicu lain dicatat
  "kalah urutan candle sama" dan tetap bersenjata butuh pemicu BARU.
- ATURAN BERLAWANAN TEGAS (`sebabDitahan`): ada posisi terbuka =
  rencana berlawanan arah DITAHAN berlabel di jalur mana pun (tanpa
  hedging kertas yang mengaburkan rapor + menggandakan spread);
  searah jalur lain boleh bila pagar lolos; jalur terisi/2 posisi
  ditahan. Ditahan bukan dibuang; pemicu yang lewat selama ditahan
  tidak disimpan (entry butuh candle pemicu baru, bukan basi).
  Posisi terbuka tidak menghentikan persenjataan.
- Basi gugur berlabel: kedaluwarsa, pembatal tutup (jebolan itu
  sendiri boleh melahirkan jebol-lalu-retest di candle yang sama),
  harga >3xATR, RR zona sama dinilai segar <1,3, zona hilang 3 candle
  tertutup berturut (3 supaya kedip klaster tidak membunuh). Dedup
  zona+jenis+sisi (`zonaSama` 0,35xATR/tumpang tindih): rencana lama
  dipertahankan beku, kedaluwarsa TIDAK direset tiap evaluasi.
- Corong per jenis (`perJenis` retest vs jebol-retest:
  dinilai/layak/bersenjata/terpicu/masuk/dilewati/ditahan/
  kedaluwarsa/gugur) + potongan rapor "Per jenis rencana" + kolom
  Jenis rencana tabel tertutup (50 kolom; uji lipat diperbarui dengan
  alasan tertulis). Panel rencana terkelompok per jalur, terdekat ke
  harga kini di atas (jarak dihitung server), lencana DITAHAN, bukti
  jebolan, pemicu/pembatal/kedaluwarsa. Grafik: posisi garis penuh,
  rencana maks 3 terdekat tipis/redup label entry ringkas jenis+sisi
  (TP/SL tipis tanpa label, angkanya di panel), sisanya disebut
  jumlahnya di keterangan. Candle berjalan + SSE 28f utuh.
- Keadaan lama: rencana/posisi tanpa kolom jenis = warisan `retest`
  berpenanda (memang itu strategi sebelum 28g), level/kedaluwarsa/
  rapor tidak diubah; corong per jenis mulai kosong, angka lama tidak
  ditebak ke jenis mana pun. Posisi lama selesai aturannya.
- BATAS JUJUR: rencana banyak = lebih sedikit menunggu skenario yang
  lewat, BUKAN janji lebih untung; lebih banyak entry = lebih banyak
  biaya spread + lebih cepat menyentuh pagar rugi harian. Sampel
  jebol-lalu-retest BELUM ADA, belum terbukti akurat (n<20 belum
  divonis seperti semua potongan). Pemicu tetap secepat candle
  tertutup + cache sumber; jebolan yang ketahuan >6 candle sesudah
  tutupnya tidak dilahirkan lagi (datanya sudah basi). Zona kedua
  sering gugur jarak/RR — itu gerbang bekerja, bukan kerusakan.
- Uji: `uji-bot-multi-rencana-28g.js` 11/11 (4 rencana nyata
  sekaligus 2 sisi+jebol+zona kedua; a retest terpicu; b jebol tutup
  -> short gugur + jebol-retest lahir -> entry + rapor; c sumbu palsu;
  d dua pemicu RR 3,5 mengalahkan 2 + kalah berlabel; e berlawanan
  ditahan; f kedaluwarsa/jauh; g 11 evaluasi nol duplikat + kedaluwarsa
  utuh; h jatah harian + berita menolak jenis baru; i RR 0,42 tidak
  bersenjata; keadaan lama) + `uji-pemilik-multi-rencana-28g.mjs`
  15/15 (390/1280 panel+grafik maks 3+2 tidak digambar disebut, nol
  error JS, tangkapan `uji/rak28g-*.png` diperiksa mata; server.js
  sungguhan volume simulasi cent-2000-mt5 posisi terbuka + rencana
  format lama + arsip, bot otomatis, tamu 404 semua rute bot, SSE 28f
  hidup, sehat sesudah evaluasi otomatis). Uji lama: unit bot 21/21,
  pemilik lipat 58/58 (50 kolom), hidup 28f 38/38.
- Jangan disentuh: gerbang jangan dilonggarkan demi banyak rencana;
  aturan berlawanan/urutan tertulis; pemicu basi tidak pernah dipakai;
  kedaluwarsa tidak direset; sumbu bukan jebolan.
- Perintah Restu: "bisakah membuat rencana banyak", "analisis ganda
  di setiap kemungkinan arah", "order akan lama terpicu".

### RAK 28h — Maks 6 posisi jalan (11 Des 2026 23.45 WIB, Restu: jalan maksimal dua ya, ga bisa lebih, 6)
- SATU perubahan kecil di atas RAK 28g, berkas `bot-kertas.js`
  penanda `RAK 28h` + berkas ini + uji baru; server.js/index.html dan
  jalur tick Beranda tidak disentuh. `MAKS_POSISI_TERBUKA = 6` total;
  batas lama 2 total DAN 1 per jalur pensiun (1 per jalur membuat 6
  tidak mungkin tercapai), jadi searah boleh di jalur mana pun.
  Laporan memajang `maksPosisiTerbuka`, halaman tidak menulis angka
  sendiri.
- Pagar lain TIDAK disentuh sedikit pun: risiko baru + terbuka <=
  sisa jatah rugi harian, margin bebas, berlawanan arah ditahan,
  berita USD, RR, spread/ATR, jeda 4 SL, stop-out, satu entry per
  candle per jalur menurut urutan tertulis RAK 28g. Satu-satunya
  penahan pengganti "jalur terisi" di `sebabDitahan`: zona+jenis yang
  SAMA di jalur yang sama tidak dibuka dua kali bersamaan (enam
  posisi = enam analisis berbeda, bukan rencana sama dipersenjatai
  ulang candle berikutnya lalu ditumpuk); jenis/jalur beda boleh.
  Ke-7 ditahan berlabel dan tetap bersenjata.
- KEJUJURAN DIPAJANG (panel ukuran `kotakEnam`, angka server): 6 itu
  pagar, bukan janji tercapai. Sekarang berapa/6, sisa jatah, risiko
  terbuka, ruang risiko tersisa. Jatah awal hari 200 USC; 6 x 0,10
  lot = 0,6 ons, $1 gerak = 60 USC, 6 SL $4,3 = 258 USC (25,8%
  modal awal), 6 SL $8,3 = 498 USC (49,8%) — pagar harian biasanya
  menahan jauh sebelum 6 (kira-kira 4 posisi SL $4,3 atau 2 posisi
  SL $8,3 di awal hari), kecuali SL sempit atau untung hari itu
  menambah jatah. Margin 6 posisi hanya +- $1,14, bukan yang
  menahan. Berlawanan ditahan = yang menumpuk selalu searah, risiko
  menumpuk satu arah bukan tersebar; tiap posisi bayar spread
  sendiri; gap bisa melompati SL; bukan janji lebih untung.
- Uji: `uji-bot-maks-enam-28h.js` 5/5 (6 posisi berbeda masuk
  sungguhan lewat evaluasi, semua M1, risiko gabungan 169,5/200 USC,
  ke-7 ditahan berlabel + tetap bersenjata; 2 posisi SL lebar 166 USC
  + 88 USC ditolak pagar harian walau slot kosong, 4x43 muat/5 tidak,
  2x83 muat/3 tidak; berlawanan + zona sama ditahan; berita/RR
  nyata/margin menolak; angka 0,6 ons/60/258/498 persis) +
  `uji-pemilik-maks-enam-28h.mjs` 11/11 (390/1280 teks jujur 3/6 nol
  error JS nol luber, tangkapan `uji/rak28h-ukuran-*.png` diperiksa
  mata; server.js sungguhan volume simulasi cent-2000-mt5 posisi
  produksi terbuka + arsip, bot otomatis, maks 6, tamu 404, sehat
  sesudah evaluasi otomatis). Uji lama: unit bot 21/21, multi-rencana
  28g 11/11 (satu asersi "jalur terisi" diperbarui dengan alasan
  tertulis RAK 28h).
- Jangan disentuh: pagar jatah harian jangan dilonggarkan supaya 6
  tercapai; berlawanan tetap ditahan; zona sama tidak ditumpuk; angka
  halaman dari server.
- Perintah Restu: "Jalan maksimal dua ya", "Ga bisa lebih", "6".

### RAK 28i — Bukan crash: SIGTERM deploy + MetaApi cadangan diredam (11 Des 2026 23.51 WIB, log Railway dari Restu)
- KOREKSI RAK 28e/L854: log Railway membuktikan TIDAK ada deployment
  berstatus CRASHED malam ini. Dua email "crashed" 23.04 (1ce713c,
  jalan ±11 menit) dan 23.44 (d70ac90, ±4 menit) adalah SIGTERM
  deploy lama saat deploy berikutnya menggantikannya (23.15 0eb8223
  dan 23.48 970cea9); yang tampak menakutkan hanya "npm error signal
  SIGTERM / command failed / sh -c node server.js" karena start lewat
  pembungkus npm yang tidak meneruskan sinyal bersih. Handler SIGTERM
  RAK 24 sudah benar sejak awal. Aturan tetap naik aman RAK 28e TETAP
  berlaku penuh — koreksi ini soal sebab, bukan pencabutan pagar.
- Perbaikan 1: `railway.json` baru, deploy.startCommand
  "node server.js" langsung tanpa npm (config-as-code resmi Railway,
  menimpa dashboard hanya untuk deployment itu; healthcheck/volume/
  CDN dashboard tidak disentuh). Log SIGTERM kini menulis terang
  "pergantian deploy biasa, bukan crash — menutup anggun, keluar 0"
  dan menutup MetaApi sekalian. Bila email crashed masih datang
  sesudah ini, itu sinyal BARU yang harus dibedah, bukan diabaikan.
- Galat nyata di log hanya MetaApi (lost connection/transport close,
  resynchronized did not finish, Failed to subscribe TimeoutError
  berulang 16:46/16:47/16:49 UTC) — bukan process exit. Sebab
  spamnya: SDK dinyalakan sejak boot walau biquote sehat, gagalnya
  jatuh ke socket mentah yang menyambung ulang <=30 detik selamanya.
- Perbaikan 2, `server.js` penanda RAK 28i: biquote UTAMA, MetaApi
  cadangan murni. Penjaga 10 detik; cadangan hanya menyala bila tick
  tidak ada/basi >30 detik; satu percobaan sekali jalan; gagal =
  api.close() (retry dalam SDK ikut berhenti) + jeda mundur
  1/2/5/10/15 menit + satu baris log berlabel tanpa stack; harga
  MetaApi tidak menimpa tick biquote segar (<=10 dtk); biquote segar
  lagi 5 menit = cadangan mati berlabel; snapshot memajang
  `cadanganMetaApi`. Socket mentah tidak lagi dipanggil otomatis.
  Akhir pekan pasar tutup: paling sering satu percobaan/15 menit.
  Tukarannya jujur: bila biquote mati sejak boot, harga cadangan
  paling cepat mulai di detik ke-30 + waktu sinkron SDK, bukan
  seketika; dan log DALAM SDK selama satu percobaan yang menggantung
  (maks 45 dtk waitSynchronized) masih bisa menulis beberapa baris
  sendiri — yang dihapus spam tanpa hentinya, bukan dijanjikan nol.
- Uji server sungguhan, data bot produksi disalin, biquote/MetaApi
  tiruan terkendali: (A) biquote sehat 23 dtk = MetaApi NOL disentuh,
  log 2 baris; (B) biquote diam + MetaApi TimeoutError 58 dtk =
  tepat 1 percobaan, ditutup, 1 baris gagal, healthz 200; (C)
  biquote diam + MetaApi hidup = cadangan tersambung, tick berlabel
  MT5 PrimeXBT via MetaApi. Ketiganya SIGTERM sungguhan exit 0, nol
  "npm error". Belum terbukti di Railway sungguhan sampai deploy
  berikutnya menggantikan yang ini tanpa email crashed.
- Jangan disentuh: jangan nyalakan MetaApi saat boot lagi; jangan
  hidupkan socket mentah otomatis; startCommand jangan kembali ke
  npm start.


### RAK 28j — Tambahan searah + satu lawan-pendek (11 Des 2026 23.58 WIB, Restu: harga turun sesudah entry dan minus, analisis lagi, masuk lagi posisi sama atau short pendek lalu balik arah lagi, pendek-pendek saja)

- Satu paket di atas 28h, hanya `bot-kertas.js` penanda `RAK 28j` +
  berkas ini + uji; server.js/index.html/jalur tick tidak disentuh.
  Aturan "berlawanan ditahan" 28g/28h DIGANTI, bukan ditumpuk.
- Prinsip keras: PnL/minus TIDAK PERNAH dibaca gerbang entry. Minus
  saja tanpa pemicu = nol entry; lot tetap 0,10 sesudah rugi (bukan
  martingale, bukan averaging-down berjadwal, bukan grid). Konteks
  buku (`pnlBukuSaatBuka`, `posisiTerbukaSaatBuka`) hanya dicatat.
- `peranEntryDari`: inti = posisi bukan lawan-pendek (warisan
  termasuk); searah inti = `tambahan`, berlawanan = `lawan-pendek`,
  tanpa inti = `awal`. Tambahan hanya zona BERBEDA dari semua posisi
  searah terbuka (jalur/jenis apa pun, `sebabDitahan` diperketat) +
  pemicu candle tertutup baru + gerbang pemicu-telat lama.
- Lawan-pendek maks `MAKS_LAWAN_PENDEK` 1, hanya rencana berlawanan
  bersenjata dari zona nyata yang terpicu sungguhan (biasanya
  jebol-lalu-retest zona awal yang tembus — zona lawan boleh sama
  dengan zona awal; atau retest tembok lawan). SL struktural sendiri,
  TP lebih dekat antara TP rencana dan `TP_LAWAN_MAKS_ATR` 1,5xATR
  (`tpRencana` + `dasarTpLawan` dicatat; RR nyata <1,0 ditolak
  berlabel), `BATAS_LAWAN_PENDEK` M1 15 menit/M5 60 menit, tutup juga
  `pembatal lawan-pendek` saat candle tertutup jalurnya menembus
  `pembatalLevel` (tick segar saja). Sesudah selesai, rencana searah
  awal berjalan lagi bila datanya muncul — bukan tombol balik.
- Pagar nol dilonggarkan: maks 6, risiko baru + SEMUA terbuka KOTOR
  (hedge tidak menambah jatah) <= sisa jatah harian, margin, berita
  USD, RR, spread/ATR, jeda 4 SL, stop-out, satu entry/candle/jalur.
  Lawan-pendek sering ditolak pagar harian bila risiko awal besar.
- Rapor: potongan per peran entry (warisan "sebelum 28j" tidak
  ditebak), tabel 52 kolom (+Peran entry +Buku saat buka; kolom lama
  Peran jadi Tren), label peran di posisi jalan + `labelPeranBilaMasuk`
  di rencana, kejujuran halaman: bisa mempercepat RUGI (tambahan
  menumpuk arah salah, spread kedua, whipsaw dua sisi kena), n<20
  belum vonis.
- Uji: `uji-bot-tambahan-lawan-28j.js` 5/5 (minus saja nol entry;
  tambahan zona baru saat buku -$0,4425 lot 0,10 + zona sama ditahan;
  lawan jebol-retest TP 1,5xATR/15 menit/maks 1/pembatal/balik
  searah; jatah kotor+berita+RR+maks 6 menolak; rapor peran) +
  `uji-pemilik-tambahan-lawan-28j.mjs` 21/21 (390/1280 label peran,
  kejujuran rugi, tabel 52 kolom, nol error JS, tangkapan
  `uji/rak28j-*.png`; server.js sungguhan keadaan produksi posisi
  awal minus+tambahan+lawan utuh, tamu 404, tanpa sesi 401, evaluasi
  otomatis sehat — tick SignalR lokal tidak ada di VM, pola lama).
  Uji lama: unit 21/21, 28g 11/11 + 28h 5/5 (asersi berlawanan/zona
  sama diperbarui dengan alasan tertulis 28j), lipat tabel 52 kolom lolos (52/58 pukul 00.03 WIB: 6 cek tabel harian 2-hari gagal karena fixture relatif-jam menyeberang tengah malam, bukan 28j — laporanHarian 1 hari saat itu).
- Jangan disentuh: jangan baca PnL/minus di gerbang mana pun; jangan
  naikkan lot/maks lawan/jatah diam-diam; SL lawan jangan disempitkan
  karangan ke dalam derau; posisi awal/tambahan jangan ditutup
  pembatal (hanya lawan-pendek).

### RAK 28k — Kesimpulan floating tanpa hindsight (12 Des 2026 00.03 WIB, Restu: floating berakhir profit tarik kesimpulan + timpa lot; SL terburuk tarik kesimpulan + data entry lagi)

- Menempel 28j, hanya `bot-kertas.js` penanda `RAK 28k` + berkas ini
  + uji. TP/SL baru diketahui sesudahnya, jadi hasil akhir TIDAK
  pernah jadi sinyal mundur; "seandainya tadi ditimpa" tidak dihitung
  strategi. Timpa tetap hanya pemicu data saat itu juga (28j).
- Perjalanan floating dicatat saat kejadian: `mfeAt`/`maeAt` di
  pantauTick; `catatPemicuFloating` menulis tiap pemicu lain ke
  posisi yang sedang floating SEBELUM pemicu diproses (tf/sisi/jenis/
  peran/hasil masuk-ditahan-dilewati/PnL+R jalan posisi itu/MFE-MAE
  saat itu; rincian 30 terakhir, `pemicuFloatingTotal` utuh).
- Sesudah SL: tidak ada balas otomatis dan tidak ada larangan baru —
  analisis segar boleh entry lagi hanya pemicu baru; jeda 4 SL 2 jam
  + pagar harian + semua gerbang tetap. `tutupTerakhirSebelumBuka`
  konteks rapor saja, lot tetap 0,10.
- `kesimpulanFloating` di laporan + `isiKesimpulanFloating` di panel
  Diagnostik: tambahan/lawan-pendek/entry-sesudah-SL membantu vs
  menyakiti (untung bersih posisi itu sendiri, bukan klaim dunia
  tanpa timpa), TP/SL yang sempat ada pemicu lain saat floating
  (masuk/ditahan/dilewati; warisan tanpa catatan disebut), n<20
  catatan bukan pola, aturan tidak diubah otomatis dari rapor.
- Uji: `uji-bot-floating-28k.js` 4/4 (pemicu tambahan dicatat saat
  PnL jalan +$0,3575 sebelum TP diketahui lalu TP masuk rapor;
  SL tanpa pemicu nol balas, pemicu baru masuk berlabel; jeda 4 SL +
  pagar harian menahan; membantu/menyakiti) +
  `uji-pemilik-floating-28k.mjs` 12/12 (API persis, 390/1280 tanpa
  hindsight, nol error JS, `uji/rak28k-*.png`). Regresi 28j 5/5,
  28h 5/5, 28g 11/11, unit 21/21.
- Jangan disentuh: jangan jadikan TP/SL akhir, MFE, atau rapor ini
  gerbang entry; jangan ubah aturan otomatis dari n kecil.

### RAK 29a — Tick panik berlabel + mode volatilitas bot (12 Des 2026, PAKET 1; satu perubahan besar sekali naik)
- Masalah: pagar lama server membuang SEMUA tick spread >$10, jadi
  persis saat volatilitas meledak grafik + TP/SL bot buta (tick normal
  terakhir membeku). Berkas: `server.js` penanda `RAK 29a` (blok
  `nilaiTick`/`acceptPrice`, snapshot `kualitasTick`/`pagarTick`) +
  `bot-kertas.js` penanda `RAK 29a` + berkas ini. index.html tidak
  disentuh; paket cache candle/jam pasar/sensitivitas tidak disentuh.
- Pagar tick berdasar bukti, bukan dihapus: (1) RUSAK MUTLAK tetap
  ditolak — bukan simbol/angka, nol/negatif, ask<bid, luar 500–20.000,
  spread absurd > maks($25, 2% tengah; ±$74 di 3.700). (2) LOMPATAN
  vs tick terakhir segar ≤120 dtk: jatah gerak tengah = harga x
  min(5%, 0,8% + 0,05%/detik) (±$30 seketika, tumbuh ±$1,85/dtk);
  spread lebar TIDAK menambah jatah, yang dinilai tengahnya — spread
  $15 tengah wajar MASUK berlabel `spread lebar/panik`, tengah
  melompat $200/sedetik ditolak. (3) KARANTINA: lompatan kelewat jatah
  diterima `lompatan terkonfirmasi` hanya bila sumber sama mengulang
  tingkat sama (dalam 0,4%) ≥3 tick membentang ≥1 dtk; kembali wajar
  menghapus kandidat. (4) Tick terakhir basi >120 dtk = hanya pagar
  rusak, berlabel `tick pertama sesudah basi`. Label di tick/snapshot/
  diag teredam (hitungan utuh `state.pagarTick`)/Ruang Pemilik; tutup
  posisi mencatat `kualitasTickKeluar`. Jujur: SL long MT5 kena di BID,
  spread panik memang bisa mengenai SL walau tengah belum sampai.
- Mode volatilitas per jalur (`ukurVolatilitas` di `hitungAnalisis`,
  candle yang sama dengan pemicu): aktif bila ATR14 kini ≥1,6x ATR khas
  jalurnya (khas = median maks 100 ATR14 bergeser yang berakhir
  SEBELUM 14 candle kini; sampel <20 = belum bisa dinilai) ATAU spread
  efektif tick segar ≥$1,05 (3x lantai $0,35 bukti MT5). KALIBRASI
  forensik biquote 12 Des (`uji/forensik-volatil-20261212/`): hari
  11 Des turun ±2,95% rentang $99 (3.641,31–3.740,17) rasio maks hanya
  1,869 M1/1,800 M5 — 2x TIDAK PERNAH kena; p90 1,393/1,521; ≥1,6x
  11/240 M1 + 12/228 M5, semuanya satu episode 15.00–15.55 UTC (ATR
  M1 5,38 vs khas 2,88, M5 9,67 vs 5,37; SL lantai M5 ±87 USC = 43%
  pagar harian). Satu hari kalibrasi; spread $1,05 belum terekam
  (tick hidup awal maks $0,140, lompatan tengah maks ±$0,75).
- Akibat HANYA posisi BARU jalur itu ditahan berlabel di evaluasi
  (rencana tetap bersenjata, butuh pemicu BARU sesudah lepas; bukan
  dibunuh gerbang spread). Posisi jalan TP/SL/pembatal/waktu persis
  semula, SL tidak dipersempit, lot 0,10 tetap, gerbang lama (berita,
  RR, spread 0,15xATR, jatah harian 200 USC, margin, jeda SL, maks 6,
  lawan-pendek) utuh. Rencana baru tetap dipersenjatai selama mode —
  gerbang risiko/RR yang memvonisnya saat pemicu. Tampil Ruang Pemilik:
  peringatan aktif + panel `Mode volatilitas & tick panik` (ATR kini/
  khas/rasio/spread/sebab per jalur) + label tick di baris harga.
- Uji: `uji-volatilitas-29a.js` 7/7 (blok pagar PERSIS dari server.js
  di vm: spread $15 masuk + SL 3.696 kena bid 3.692,5 gap $3,50
  berlabel; 9 tick rusak ditolak tick utuh; karantina nyasar vs
  terkonfirmasi; jatah umur/basi; ATR 12 vs khas 2,14 = 5,613x entry
  ditahan TP jalan tetap tutup; spread $1,20 ditahan lalu pemicu baru
  masuk; tenang 1,114x mati + gerbang 0,15xATR lama tetap) +
  `uji-pemilik-volatilitas-29a.mjs` 15/15 (server sungguhan, volume
  simulasi posisi terbuka+rencana+arsip, tamu 404 empat rute, tanpa
  sesi 401, 390/1280 nol luber/error `uji/rak29a-*.png` diperiksa mata;
  bot otomatis evaluasi candle nyata ATR M1 1,70 vs khas 2,75 =
  0,618x, posisi+arsip utuh). Lama: unit 21/21, 28g 11/11, 28h 5/5,
  28j 5/5, 28k 4/4.
- Jangan disentuh: jangan hapus pagar rusak/lompatan demi tick selalu
  masuk; jangan jadikan mode ini sinyal arah, pengecil lot, atau
  penggeser SL; ambang 1,6x hanya digeser dengan rekaman baru.
- Perintah: "tick panik", "spread lebar", "mode volatilitas", "ATR
  melonjak", "SL buta".

### RAK 29b — Cache sadar batas tutup + jam pasar + harga basi tidak masuk (12 Des 2026, PAKET 2; satu perubahan besar sekali naik)
- Di atas RAK 29a (potret `paket-29a-volatilitas/` tidak disentuh).
  Berkas: `server.js` penanda `RAK 29b` (blok `buatCacheCandleCepat`
  + `cacheCandleCepat`, deps `keadaanCacheCandle`) + `bot-kertas.js`
  penanda `RAK 29b` + berkas ini. index.html tidak disentuh;
  sensitivitas/uji beban paket berikutnya tidak disentuh.
- (a) CACHE CANDLE TERUKUR, hanya jalur bot M1/M5 (M15/M30/H1/D1 tetap
  futProxy 30 dtk, satu cache bersama grafik/agen/bot, digerakkan
  permintaan — bot menilai tiap 2 dtk, tidak ada timer polling
  sendiri). Masa berlaku = yang lebih dulu antara pagar umur LAMA
  (M1 15 dtk/M5 30 dtk, jadi grafik Beranda tidak pernah lebih basi
  dari dulu) dan batas tutup candle berikutnya + jeda sumber 1,5 dtk
  (jangkar epoch UTC terbukti rekaman forensik; sumber menutup tepat
  waktu, poll +3,2 dtk sudah tertutup, latensi VM median 1.340/p90
  4.434/maks 27.281 ms). Isi diperiksa: candle barusan tutup hilang
  persis satu = ulangan cepat 2 dtk maks 3x/batas; tertinggal jauh
  (akhir pekan) = tidak dikejar. Single-flight per jalur, jarak
  antar-ambelan sukses >=2 dtk, galat = jeda 5 dtk + cache lama
  berlabel stale (dulu tiap evaluasi 2 dtk menghantam sumber mati).
  Jeda tutup->cache candle berurutan DICATAT kejadian sungguhan.
  Simulasi jam palsu (evaluasi 2 dtk, 8/6 fase jam, latensi median
  terekam): jeda tutup->evaluasi M1 median 8,74/maks 18,74 dtk jadi
  4,54/4,74; M5 16,74/32,74 jadi 4,54/4,74. Latensi p90 4,43 dtk:
  maks 7,83 dua-duanya (lama 23,83/39,83). Umur cache dilayani maks
  14,66/28,66 dtk <= TTL lama. Laju terburuk terhitung: normal M1
  maks 5 ambelan/menit bergeser + M5 3/menit (lama 4+2, satu ambelan
  batas per jalur = harga pemicu tepat waktu); sumber telat 9 dtk
  jeda 11,34 dtk pada 6/menit, telat 50 dtk terus maks 7/menit,
  Sabtu beku 41/10 menit, mati 8 percobaan/menit. Nyata di uji
  server lokal: candle M1 tutup->cache 4.602 ms.
- (b) JAM PASAR (`jadwalPasarEmas`, Intl America/New_York, DST ikut
  sendiri): jadwal umum emas spot/CFD Minggu 18.00-Jumat 17.00 New
  York, jeda harian Senin-Kamis 17.00-18.00 New York — sama CME
  Globex emas GC (diperiksa 12 Des 2026). Dingin: tutup Sabtu 05.00
  WIB, buka Senin 06.00, jeda 05.00-06.00; panas semuanya 1 jam
  lebih awal. JUJUR di kode+halaman: jadwal persis XAUUSD cent MT5
  PrimeXBT Restu BELUM terbukti dari MT5-nya (spesifikasi instrumen
  di HP-nya yang memvonis; GOLD 24/7 PrimeXBT instrumen terpisah di
  PXTrader 2.0, bukan cent MT5 ini; data bot biquote spot biasa);
  hari libur tidak ada di jadwal, yang menangkapnya gerbang
  kesegaran. Saat tutup entry baru DITAHAN berlabel (jenis, jam New
  York, buka lagi WIB, umur persis), rencana tetap bersenjata butuh
  pemicu baru, posisi jalan tetap dipantau tick yang ada, rencana
  baru tidak dipersenjatai dari candle basi (candle tertutup terakhir
  wajib <=1 langkah + ambang jalurnya; restart Sabtu dari candle
  Jumat = 0 rencana, teruji). BUKTI HIDUP MENGALAHKAN JADWAL hanya
  bila candle pemicu segar DAN mulai sesudah jam tutup jadwal DAN
  tick segar — tick segar sendirian bisa kutipan beku yang diulang
  feed, candle terakhir yang tutup persis di batas + tick terakhir
  segar cuma ekor sesi (dua-duanya teruji ditahan); yang lolos
  dicatat sinyal "jadwal dikalahkan bukti hidup", gerbang biasa
  tetap jalan.
- (c) HARGA BASI TIDAK MASUK (`gerbangSegarEntry` sebelum volatilitas,
  `AMBANG_SEGAR_ENTRY`): M1 candle pemicu <=30 dtk sesudah tutup +
  tick <=10 dtk; M5 <=90 + <=15 dtk. Dasar terukur: 737 tick hidup
  forensik celah maks 1.644 ms, tickVolume tersepi terekam 335/5
  menit; cache baru mengantar candle ±2-8 dtk pada latensi terekam,
  jadi 30 dtk = setengah candle M1/±4x p90, 90 dtk = 30% M5. Basi =
  DITAHAN berlabel umur persis (dulu tick 30 dtk dan pemicu telat 2
  candle penuh MEMBUNUH rencana; jaring terakhir cobaEntry kini
  ambang jalur yang sama). Posisi jalan tidak disentuh: TP/SL/
  pembatal/batas waktu dari tick yang ada, pagar pantau 30 dtk semula
  (teruji tick umur 20 dtk: entry ditahan, TP jalan tetap kena).
  Lot 0,10, maks 6, pagar harian 200 USC, spread efektif, berita,
  RR, volatilitas 29a, lawan-pendek utuh. Tampil Ruang Pemilik:
  banner saat tutup + panel `Jam pasar, kesegaran & jeda cache`
  (status, jam New York, berubah WIB, umur tick, per jalur umur
  candle/ambang/bukti hidup, umur+sebab berlaku cache, jeda
  tutup->cache terakhir/median/maks+sampel, ambelan biquote);
  rencana berlabel ditahan pasar tutup; teks asumsi diperbarui.
- BATAS JUJUR: latensi sumber yang meledak (poll VM maks 27,3 dtk)
  masih bisa membuat pemicu M1 lewat ambang 30 dtk — ditahan
  berlabel, bukan dipaksa masuk; produksi Railway belum terukur
  sampai panel jeda cache-nya terisi di sana. Jadwal libur dan
  jadwal persis PrimeXBT seperti di atas. Tick SignalR tidak ada di
  VM uji lokal (pola lama), jadi tick nyata server lokal tidak
  teruji; gerbang tick teruji unit/evaluasi suntikan.
- Uji: `uji-cache-jam-pasar-29b.js` 7/7 (blok cache PERSIS server.js
  di vm: jeda lama vs baru di atas, laju telat/mati/beku/single-flight
  6 permintaan 1 ambelan; 15 kasus jam dingin/panas/jeda/dua
  peralihan DST 2026; Sabtu tick beku + ekor sesi 22.00.10 + jeda
  Senin ditahan, TP jalan tutup; candle 22.02 sesudah tutup masuk
  berlabel, spread $0,60 tetap ditolak; candle 45,00 dtk/tick 20,00
  dtk ditahan umur persis, pemicu baru masuk; Sabtu 0 rencana vs
  Jumat 1) + `uji-pemilik-cache-jam-pasar-29b.mjs` 19/19 (server
  sungguhan volume simulasi posisi+rencana+arsip warisan 29a, cache
  diisi endpoint grafik Beranda nyata lalu potret bot ambelan yang
  SAMA, Beranda 200, tamu 404 empat rute, tanpa sesi 401, 390/1280
  nol luber/error `uji/rak29b-*.png` diperiksa mata; bot otomatis
  candle M1 nyata jeda 4.602 ms, posisi+arsip utuh). Lama: unit
  21/21, 28g 11/11, 28h 5/5, 28j 5/5, 28k 4/4, 29a 7/7 + server 29a
  15/15, hidup 28f 38/38, lipat 58/58 (panel 17: uji sempat basi di
  15 sejak panel volatilitas 29a, diperbarui beralasan tertulis).
- Jangan disentuh: jangan perkecil TTL membabi buta atau naikkan
  ulangan cepat tanpa hitungan laju baru; jangan longgarkan bukti
  hidup jadi tick sendirian; jangan jadikan jadwal umum ini klaim
  jadwal PrimeXBT; ambang segar hanya digeser dengan rekaman baru.
- Perintah: "pemicu telat", "cache candle", "pasar tutup", "akhir
  pekan", "harga basi", "jam pasar".

### RAK 29c — Uji beban bot + rencana mustahil masuk (12 Des 2026, PAKET 3; satu perubahan besar sekali naik)
- Di atas RAK 29b (potret `paket-29b-cache-jam-pasar/` tidak
  disentuh). Berkas: `bot-kertas.js` penanda `RAK 29c` + `server.js`
  penanda `RAK 29c` (`pendengarTickDiterima` di blok pagar tick 29a +
  pemasangannya sesudah bot dibuat) + berkas ini. index.html tidak
  disentuh; rapor sensitivitas paket 4 tidak disentuh. Uji beban
  LOGIKA SUNGGUHAN (bot asli diimpor, hanya deps/jam diganti, pola
  replay forensik): data NYATA `uji/forensik-volatil-20261212/`
  (1.452 tick hidup + candle M1/M5 semalam) + sintetis BERLABEL
  untuk yang tidak ada di rekaman. Diperbaiki HANYA empat yang
  terbukti rusak (merah dulu, lalu hijau); strategi, lot 0,10, maks
  6, pagar 200 USC, RR, berita, volatilitas 29a, jam
  pasar/kesegaran 29b, lawan-pendek utuh. Kertas saja.
- (1) FORENSIK #3 TUTUP. Vonis dari kode: `cobaEntry` menilai
  `t.spread > 0,15 x r.atr` dan `r.atr` DIBEKUKAN `rencanaDari` saat
  rencana dibuat, bukan ATR kini; spread efektif cent >= lantai
  $0,35, jadi ATR beku <2,333 mustahil masuk SELAMANYA (bukan
  "belum bisa"), dan rencana itu ikut memblokir zona yang sama
  dipersenjatai ulang saat ATR pulih. Kini kandidat layak yang
  mustahil TIDAK dipersenjatai tapi berjejak: corong
  `mustahilSpread` total+per jenis, satu sinyal per episode
  ATR-rendah per jalur, label `gerbangSpread` di analisis/halaman
  (ATR vs ambang 2,33); warisan yang sudah bersenjata dilabeli
  merah MUSTAHIL MASUK di laporan/halaman lalu digugurkan berlabel
  evaluasi pertama. `FRAKSI_SPREAD_ATR` satu tetapan untuk gerbang
  DAN label; gerbang/lantai tidak dilonggarkan (spread $0,60 tetap
  ditolak teruji). Hanya model cent. NYATA semalam: 93 kandidat M1
  mustahil tidak dipersenjatai, nol rencana mustahil bersenjata di
  212 evaluasi; di uji server ATR M1 hidup 1,97-2,11 pun sedang di
  bawah ambang dan berlabel apa adanya.
- (2) Candle OHLC rusak dulu lolos (nol menggelembungkan ATR ke
  273,6; high<low TERBUKTI melahirkan entry). Kini OHLC wajib sah
  (500-20.000 sama pagar tick, high>=buka/tutup/low, low<=buka/
  tutup), yang dibuang dihitung `dataDibuang`
  (rusak/dobel/belumTutup) dan tampil di kartu analisis; lubang 10
  candle tidak ditambal, dobel satu, acak diurutkan, masa depan di
  luar, pemicu rusak nol entry lalu pemicu sah berikutnya masuk.
  Rentang lebar yang OHLC-nya sah tidak dibuang ambang karangan —
  mode volatilitas 29a yang menahan.
- (3) Spike TP/SL di antara poll 250 ms dulu hilang (pantauTick
  hanya membaca tick terakhir). Server memanggil `bot.tickBaru()`
  pada TIAP tick lolos pagar 29a (galat bot ditangkap + diag
  teredam, jalur tick tidak ikut jatuh; env bot mati = pendengar
  tidak dipasang); interval 250 ms tetap jaring batas
  waktu/restart. Teruji blok server persis di vm: 3700 -> spike
  3692 (80 ms) -> 3701 (160 ms) = SL kena 3691,825 gap $3,175.
- (4) Stop-out gap raksasa dulu `gapDariLevel` null; kini tutup apa
  pun yang tick-nya melewati TP/SL mencatat gap + `levelTerlewati`.
- TERBUKTI SEHAT, tidak disentuh (angka uji): 1.452 tick nyata nol
  hilang, MFE $8,052/MAE $0,588 persis ekstrem bid efektif; banjir
  sintetis 60.000 tick 1.000/dtk (rekaman 121/menit) 0,074 ms/tick
  rata, terburuk ±20 ms (simpan berkala), 6 posisi + 1.000
  tertutup, keadaan +475 byte, heap +0,5 MB, spike TP 1 tick kena
  6/6; evaluasi nyata rata 1,41/maks 17,20 ms, sintetis 300
  candle-baru rata 0,43/maks 15,80 ms. Gap $15-20 TP/SL long+short
  keluar di tick pertama (-202,25/+247,75 USC, gap tercatat, pagar
  harian tertembus berlabel bukan dipotong); 6 SL gap $10 =
  -613,5 USC utuh + jeda 4 SL 2 jam, 6 TP $21,865 target, gap $25
  stop-out 6/6 ekuitas -$5,135 berlabel modal habis. Buta 20 menit
  nol karangan -> SL di tick kembali berlabel basi 1200 dtk, entry
  basi ditahan 29b. Restart posisi/rencana/arsip/jatah 120 USC utuh
  + TP kena; warisan cent-2000 tutup bid mentah lalu arsip+migrasi.
  Dobel nol: 5 evaluasi ulang + 200 tick sama + 2 restart = 1
  entry, 1 tutup, PnL sekali.
- BATAS JUJUR: sintetis membuktikan logika, BUKAN broker/feed nyata
  (gap/slip PrimeXBT, spread panik, laju tick SignalR sungguhan
  belum terukur; tick SignalR tidak ada di VM uji lokal, pendengar
  teruji blok persis di vm + server naik tanpa crash). Ekuitas
  replay nyata bukan bukti untung (kalender kosong, deteksi kasus
  terbaik). Simpan berkala sinkron bisa ±20 ms pada tick yang
  kebetulan menyimpan — jauh di bawah irama feed terekam, tapi
  bukan nol. Candle sah-OHLC yang harganya nyasar jauh masih bisa
  menggelembungkan ATR sampai mode volatilitas lepas.
- Uji: `uji-beban-29c.js` 11/11 + `uji-pemilik-beban-29c.mjs` 19/19
  (server sungguhan volume simulasi posisi+rencana sah+mustahil
  warisan+arsip, tamu 404 empat rute, tanpa sesi 401, 390/1280 nol
  luber/error `uji/rak29c-*.png` diperiksa mata, bot otomatis
  menggugurkan mustahil + analisis nyata berlabel). Lama: unit
  21/21, 28g 11/11, 28h 5/5, 28j 5/5, 28k 4/4, 29a 7/7 + server
  15/15, 29b 7/7 + server 19/19, hidup 28f 38/38, lipat 58/58.
  Dua fikstur lama diperbarui beralasan tertulis: unit ATR 2,00 kini
  gugur mustahil di evaluasi pertama (gerbang sama), 28g sumbu
  +$0,20/sisi (ATR 2,029 -> 2,429, struktur/zona sama) karena
  keempat rencana lamanya memang mustahil masuk.
- Jangan disentuh: jangan longgarkan 0,15xATR/lantai $0,35 supaya
  M1 sepi bisa masuk (itu keputusan strategi Restu, bukan
  perbaikan); jangan buang candle sah dengan ambang rentang
  karangan; jangan lepas pendengar tick demi hemat CPU tanpa
  hitungan baru; ekuitas negatif jangan dipotong rapi.
- Perintah: "uji beban", "banjir tick", "gap", "stop-out", "candle
  rusak", "rencana mustahil", "ATR kecil", "spike hilang".

### RAK 29d — Rapor sensitivitas L461, sengaja dibuat lebih buruk (12 Des 2026, PAKET 4; satu perubahan besar sekali naik)
- Di atas RAK 29c (potret `paket-29c-uji-beban/` tidak disentuh;
  berkas utama diverifikasi identik potret itu sebelum mulai).
  Berkas: `bot-kertas.js` penanda `RAK 29d` + berkas ini saja;
  `server.js`/`index.html` tidak disentuh paket ini. Pelajaran L461
  Trenches: kertas $100 -> $1.152,50 lulus, harga masuk 2x harga
  lahir membalik jadi -$2.063,75. Bot ini masuk bid/ask biquote
  lantai $0,35 + selisih $0,05/ons/sisi PERKIRAAN, harga PrimeXBT
  belum pernah dibayar; Restu setuju rapor yang dibuat lebih buruk.
  RAPOR SAJA: strategi, lot 0,10, maks 6, pagar, gerbang, jam
  pasar/volatilitas/mustahil 29a-29c tidak diubah sama sekali (diff
  vs 29c hanya tambahan rapor + urutan panel + pengait uji), dan
  rapor tidak pernah jadi gerbang entry/pengubah aturan otomatis.
  Kertas saja.
- `sensitivitasL461(tertutup, modalAwal)` murni, di laporan sebagai
  `sensitivitas.kini` + `sensitivitas.arsip[]`, panel lipat ke-18
  `Rapor sensitivitas — andaikata harganya lebih buruk (L461)`
  sesudah diagnostik (`isiSensitivitas`, baris kartu bukan tabel
  gulir — tangkapan pertama membuktikan tabel detail menyembunyikan
  angka PnL di luar layar 390px). Skenario: asli (nol), entry lebih
  buruk $0,20/$0,50/$1,00 per ons (long lebih mahal, short lebih
  murah, TAMBAHAN di atas selisih $0,05 yang sudah dipotong; di 0,1
  ons 2/5/10 USC per posisi), spread 2x dua sisi, gabungan
  $0,50 + spread 2x berlabel. Per skenario: PnL USC + $, ekuitas
  andaikata (modal awal putaran + PnL tertutup tersimpan, simpanan
  berpagar 1.000), menang/kalah/impas + berubahnya (termasuk untung
  tipis berbalik rugi/jadi impas), R rata/total, arah angka + vonis.
  n<20 = catatan bukan vonis; kalimat Restu per putaran, termasuk
  pagarnya: n>=20 dan $0,20 saja berbalik negatif = BELUM LAYAK
  UANG NYATA apa pun angka kertasnya.
- RUMUS TANPA PnL KEDUA: entry/hargaKeluar tercatat sudah memuat
  bid/ask efektif + selisih merugikan tiap sisi, jadi skenario
  menggeser harga tercatat lalu `pnl' = pnl tercatat +
  [pnlHarga(entry',keluar') - pnlHarga(entry,keluar)]` dengan
  `pnlHarga` yang sama; komisi lama tidak dihitung ulang dari kolom
  bulat, skenario nol persis `ringkasPosisi` asli (teruji PnL/
  menang/R tercatat), menang/kalah ambang ±$0,005 yang sama. R' =
  pnl' / risikoDolar terencana ASLI (pembagi tetap supaya sebanding,
  berlabel). SPREAD 2x tidak dobel/tidak setengah: PnL asli sudah
  membayar setengah spread entry + setengah spread keluar, 2x dua
  sisi harga tengah tetap = entry digeser spreadEntry/2 dan keluar
  spreadKeluar/2 lagi, tambahan (spreadEntry+spreadKeluar)/2 x ons
  — dua-duanya $0,35 berarti +$0,35/ons, persis `biayaSpread`
  tercatat (terbukti di posisi yang ditutup bot sungguhan: TP 47,25
  USC, biaya spread 3,50, spread 2x 43,75; bukan $0,70/ons, bukan
  $0,175). Spread keluar panik dipakai apa adanya dari kolomnya.
- KEJUJURAN TERTULIS DI HALAMAN: hitung ulang posisi yang SAMA,
  bukan simulasi broker — harga nyata yang lebih buruk juga mengubah
  entry yang lolos RR/spread/pagar, kapan SL/TP kena, gap, dan
  posisi yang lahir; ini pagar bawah kasar. Posisi JALAN tidak ikut
  (jumlahnya disebut). Skenario hanya dihitung bila SEMUA tertutup
  punya kolomnya: warisan tanpa spread keluar = spread 2x/gabungan
  berlabel tidak bisa (entry tetap bisa), tanpa kolom dasar = semua
  tidak bisa, tanpa risikoDolar = R tidak bisa, total sebagian tidak
  dipajang dan tidak ada nol karangan. Arsip: `riwayatTertutup`
  memang dibekukan utuh sejak ringkasan putaran, jadi arsip ber-
  riwayat dihitung terpisah per putaran dengan model/lot/spread
  tercatatnya (cent-2000 mentah bukan lantai MT5, tidak dicampur);
  arsip ringkasan-saja berlabel tidak bisa.
- Uji: `uji-sensitivitas-29d.js` 6/6 (tangan persis long+short:
  asli 51 USC, $0,20 43 dengan 1 tipis berbalik, $0,50 31, $1,00 11,
  spread 2x 32,75 termasuk keluar panik $1,20, gabungan 12,75, R
  0,875 -> 0,668; nol = asli; TP bot sungguhan di atas; warisan/
  risiko/modal; n<20, pagar $0,20 n=20 +20 -> -20 USC, tipis
  80/40/-20/-120/10/-90, kuat, negatif, kosong; laporan jalan tidak
  ikut + arsip + keadaan tidak diubah) +
  `uji-pemilik-sensitivitas-29d.mjs` 17/17 (server sungguhan volume
  simulasi jalan+4 tertutup+rencana+2 arsip, API persis, tamu 404
  empat rute, tanpa sesi 401, 390/1280 nol luber/error
  `uji/rak29d-*.png` diperiksa mata, bot otomatis evaluasi nyata
  rapor utuh). Lama: unit 21/21, 28g 11/11, 28h 5/5, 28j 5/5, 28k
  4/4, 29a 7/7 + server 15/15, 29b 7/7 + server 18/18 lari ini
  (cek bersyarat candle nyata tidak dituntut lari ini), 29c 11/11 +
  server 19/19, hidup 28f 38/38, lipat 58/58 (panel 17 -> 18,
  diperbarui beralasan tertulis).
- Jangan disentuh: jangan jadikan rapor ini gerbang entry, pengecil
  lot, atau pengubah aturan otomatis; jangan campur putaran/arsip
  atau tebak kolom warisan supaya skenario "bisa"; jangan hitung
  spread 2x sebagai spread penuh dua kali atau satu sisi saja;
  lolos semua skenario bukan janji hasil broker.
- Perintah: "sensitivitas", "L461", "harga masuk lebih buruk",
  "spread 2x", "layak uang nyata", "pagar $0,20".

### RAK 30 — Jam pasar Beranda + libur (12 Des 2026 02.23 WIB, Restu)
- Fungsi: panel kelihatan di Beranda sebelum menu panel/grafik:
  status BUKA/TUTUP/JEDA HARIAN, peristiwa berikutnya + hitung
  mundur, jam WIB dan New York hidup, rincian terlipat 10 peristiwa
  sepekan dalam WIB, libur akhir pekan, dan enam libur khusus
  terdekat acuan CME. Jadwal umum Minggu 18.00-Jumat 17.00
  America/New_York, jeda 17.00-18.00 Senin-Kamis; batas jam dinding
  New York diubah lewat Intl, jadi DST otomatis (EST buka Senin
  06.00 WIB, EDT 05.00 WIB).
- Berkas: hanya `index.html`, cari persis
  `RAK 30 — JAM PASAR BERANDA` (CSS, HTML `jamPasar`, skrip mandiri
  di akhir). Uji `uji/uji-jam-pasar-rak30.js` +
  `~/workspace/tools/playwright-shots/uji-jam-pasar-rak30.mjs`,
  gambar `uji/rak30-jam-pasar-{320,390,1280}.png`.
- Kunci uji bot: hitungan tampilan murni, nol fetch/EventSource;
  `bot-kertas.js`, `server.js`, strategi, tick/candle, cache,
  logika jam pasar bot, dan Ruang Pemilik tidak disentuh
  (hash server/bot sama dengan main sebelum naik).
- Gaya tetap Restu: hanya Geist/Geist Mono dan variabel Apple OLED
  yang sudah ada; uji menolak hex/rgba/gradien baru di CSS rak ini.
- Libur jujur: tanggal 25 Des 2026 sampai 24 Des 2027 dari catatan
  libur resmi CME Group yang dibaca 12 Des 2026. CME bilang jam
  libur bisa berubah/dipastikan kira-kira dua minggu sebelumnya dan
  sebagian hanya dipersingkat, jadi libur khusus hanya peringatan
  acuan dan TIDAK mengubah status umum. Bukan jadwal spot/PrimeXBT;
  jadwal persis PrimeXBT MT5 belum terbukti dari MT5 Restu. Daftar
  habis sesudah 2027 = panel bilang perlu dibaca ulang, bukan karang.
- Uji: unit 13/13 (EST/EDT, DST mulai 8 Mar + selesai 1 Nov 2026,
  Sabtu, batas Minggu, jeda Senin/Kamis, Jumat tutup, 10 peristiwa,
  Natal, sumber, gaya, nol fetch), browser 27/27 di 320/390/1280
  (kelihatan sebelum grafik, terlipat, rincian, nol luber/pageerror),
  server lokal sungguhan bot mati di data sementara: / 200 berisi
  panel, /healthz 200. Vonis HP Restu belum ada.
- Jangan disentuh: jangan jadikan panel ini gerbang bot/entry,
  jangan klaim CME = PrimeXBT, jangan tebak jam persis libur khusus.
- Perintah: "jam pasar", "pasar tutup", "jadwal buka tutup", "libur".


## Aturan menambah rak baru

1. Fitur baru yang punya wilayah sendiri = rak baru, nomor berikutnya (RAK 29, 30, …).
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

## Pengingat Restu — jembatan MT5 (12 Desember 2026, 02.18 WIB)

> Website kita menganalisis → bot memutuskan → jembatan MT5 meneruskan order → MT5/broker mengeksekusi → hasilnya kembali ke website. Jembatan tidak menganalisis. Ia hanya kurir perintah.

Istilah tetap untuk Restu: penyedia seperti MetaApi/MetaRPC disebut
**jembatan MT5**; VPS adalah rumah sewaan tempat MT5 hidup. Jembatan
tidak pintar sendiri dan tidak mengambil keputusan trading. Catatan ini
pengingat saja, bukan izin menyalakan trading, mengubah bot, atau
deploy selama kunci uji kertas sampai penilaian 19 Desember 2026.

## ATURAN TETAP — gaya website tidak berubah-ubah (perintah Restu 12 Desember 2026, 02.24 WIB)

> "Gaya website jadi aturan tetap agar tidak berubah ubah font dan warna"

Gaya website Terminal XAU yang sudah ada adalah **aturan tetap**, bukan
pilihan per fitur. Setiap fitur baru — termasuk panel jam pasar Beranda
yang sedang dikerjakan saat aturan ini lahir — wajib mengikuti font,
warna, panel, garis, dan aksen yang sudah ada. Jangan memperkenalkan
font baru, palet baru, gradien baru, atau warna aksen baru diam-diam.
Satu-satunya pengecualian: Restu sendiri memerintahkan perubahan gaya.

Font tetap (lokal, sudah dimuat halaman):

- **Geist** untuk teks (`/merek/geist.woff2`)
- **Geist Mono** untuk angka/harga (`/merek/geist-mono.woff2`)

Palet tetap Apple OLED (variabel CSS yang sudah ada di `index.html` —
pakai variabelnya, jangan tulis warna lepas baru):

- Latar `#000000` (`--bg`), panel `#1C1C1E` (`--panel`), panel kedua
  `#2C2C2E`, garis `#3A3A3C` (`--line`)
- Teks `#FFFFFF` (`--text`), redup `#AEAEB2` (`--muted`)
- Aksen kecil saja: lavender `#B0A0C0` (`--lav`), sampanye/emas
  `#D6B25E` (`--gold`) — ungu jangan kebanyakan
- Naik `#30D158` (`--green`), turun `#FF453A` (`--red`), peringatan
  `#FF9F0A`, EMA21 `#0A84FF`

Panel, sudut, garis, ukuran sentuh, dan kepadatan mengikuti panel yang
sudah ada. Bila sebuah fitur terasa butuh warna di luar palet ini,
berhenti dan tanyakan ke Restu — jangan putuskan sendiri.
