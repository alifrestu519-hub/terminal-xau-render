# Forensik volatilitas XAU biquote — malam 11–12 Des 2026

Hanya-baca + tangkap data. Kode produksi tidak diubah; bot yang diuji =
snapshot beku `bot-kertas-snapshot-uji.js` (sha256 3c7389f0…, 12 Des
00.41.54 WIB, saat RAK 29a pekerja lain baru ada sebagai `ukurVolatilitas`
di analisis, gerbang mode volatilitas BELUM terpasang ke entry di snapshot
ini). Pagar tick server.js juga sedang diganti pekerja lain di tengah uji
(lama `ask-bid > 10` dibaca 00.40; 00.44 sudah ambang absurd/karantina).

## Data tertangkap
- Tick hidup SignalR `https://biquote.io/hubs/tick` ReceiveTick/Subscribe
  XAUUSD (kawat sama server.js, protokol JSON manual karena paket
  @microsoft/signalr tidak ada lokal): **1.452 tick, 00.41.35–00.53.33 WIB**
  (17.41.35–17.53.33Z), 121,4/menit, tanpa putus. `tick-hidup.jsonl`
- Candle `/api/XAUUSD/ohlc`: M1 301 bar (endpoint memotong di situ walau
  limit=1000), M5 289, M15 193, M30 193, H1 169, D1 61, diambil 00.41 dan
  diulang 00.53 (M1/M5/M15). Kalender high+medium upcoming.
- Poll candle M1 tiap 5 dtk selama rekaman (144 poll, 0 galat).

## Gerakan tajamnya (WIB)
- Hari itu sendiri raksasa: D1 3641,42–3740,24 (rentang $98,8), sehari
  sebelumnya tutup −$157,4. Tapi **saat Restu bilang tajam (±00.39) ATR
  justru rendah**: M1 ATR14 1,37 = **0,49× khas 2,81**, M5 5,02 = 0,84×
  khas 5,96. Ledakan sungguhannya 21.00–23.00; sesudahnya khas ikut
  terangkat (M1 khas sampai 3,69) sehingga gerak $5–7 pun rasionya <1.
- 21.00: 3720,19→3688,77 (−$31,4, rentang $44,9); ±30 menit 21.30–22.01
  rentang $46,3; 22.03 candle M1 terbesar **range $13,23, badan $10,47
  naik 3686,08→3696,55**; 23.00 +$27,1; 00.05 M1 $7,16 turun; **00.44
  terekam hidup: M1 $5,59 (3711,45→3717,04), mid naik $5,93 dalam 60 dtk**.
- ATR14 puncak: M1 **5,38 = 1,869× khas** (22.06), M5 **9,67 = 1,800×**
  (22.35), M15 dua hari (termasuk candle $66,7 pada 10 Des) maks **1,928×**.
  **Ambang 2,0× tidak pernah tersentuh di satu pun jalur/sampel.**
  Frekuensi: M1 ≥1,5 = 17/251 candle (6,8%), ≥1,6 4,4%, ≥1,75 2,4%;
  M5 ≥1,5 = 10,0%, ≥1,6 5,0%, ≥1,75 2,1%; M15 ≥1,5 5,6%, ≥1,75 2,8%.
- Gap antar-candle kecil: M1 median $0,115, maks **$0,648** (22.05), nol
  lubang waktu 5 jam; M5 maks kontigu $1,481, lubang harian 06.00 WIB
  $2,54. Sumbu M1 terpanjang $4,10 (20.20). Kecepatan tutup-ke-tutup M1
  median $1,23/menit, p99 $5,64, maks $10,51/menit.
- Tick hidup: **spread mentah $0,14 persis di 1.452/1.452 tick** (sumber
  ScoreCM.com) — tidak melebar sehuruf pun bahkan di menit $5,93. Jeda
  antar-tick median 366 ms, maks 2.195 ms; lompatan antar-tick median
  $0,077, p99 $0,361, maks **$0,754**. Candle = MID tick, terbukti persis
  (00.42 H/L 3711,821/3709,847 = mid tick). Pagar lama $10: 0 tick
  dibuang, jarak $9,86. Jatah karantina baru 0,8% ≈ $29,7 — range M1
  terbesar malam itu $13,23 pun tidak akan salah-karantina.
- Drift harga dalam jendela (tick hidup, jam relatif tenang): 15 dtk
  median $0,58 / p99 $2,50 / maks $3,47; 34 dtk median $0,88 / maks $5,21.
- Jeda deteksi candle: cache 15 dtk M1/30 dtk M5 + evaluasi 2 dtk.
  Simulasi TTL persis di segmen hidup: M1 terdeteksi **1,4–15,2 dtk**
  sesudah tutup, M5 12,3–25,1 dtk (belum latensi ambil). Latensi poll
  lokal median 1,3 dtk, p90 3,5 dtk, tapi **27,3/22,7/17,7/12,9 dtk tepat
  di menit tajam 00.43–00.44** dan 14,0 dtk 00.52 (VM lokal via proxy,
  bukan bukti Railway; timeout server 10 dtk akan memotongnya jadi cache
  basi + coba lagi evaluasi berikut, evaluasi single-flight bisa tertahan
  ±10 dtk per jalur; TP/SL tick tetap jalan terpisah).

## Replay bot apa adanya
Harness `replay-bot.js` mengimpor snapshot bot, mengganti hanya deps,
menggerakkan `_uji.evaluasi/pantauTick`. Batas jujur di kepala berkas:
urutan H/L dalam candle tidak diketahui (dua jalur O-H-L-C dan O-L-H-C,
interpolasi $0,10, gap antar-candle dipertahankan), evaluasi tutup+2 dtk
(kasus deteksi terbaik), kalender upcoming saja (berita yang sudah lewat
tidak ada → **gerbang berita tidak teruji di riwayat**), keadaan segar $10.

- **Malam 20.41–00.53** (M1 awal 60 candle, produksi 160): 188 rencana,
  38 terpicu, **12 masuk, 20 dilewati, 153 gugur**; ekuitas $13,65
  (H-dulu) / $13,64 (L-dulu) — ambiguitas OHLC cuma $0,003, tidak ada
  candle yang menyentuh TP+SL sekaligus menentukan nasib. DD $1,64,
  maks **2 posisi** bersamaan, maks risiko terbuka 123 USC.
- **Setia-160 22.21–00.53**: 125 rencana, 31 terpicu, 9 masuk, 17
  dilewati, 96 gugur, ekuitas $11,57, maks 2 posisi / 83,6 USC.
- Bot **rata di inti ledakan**: SL M5 21.49, lalu tanpa entry 21.49–22.17
  (puncak rasio 1,87) — pembatal/harga-terlalu-jauh/RR yang menahan, bukan
  mode volatilitas. Entry terburuk: **M5 long 21.45 di 3715,18 melawan
  jatuhnya, risiko 79,9 USC (40% pagar harian), SL ±4 menit −81,2 USC,
  rasio saat itu cuma 1,32** — mode volatilitas ambang berapa pun ≥1,4
  tidak akan menyelamatkannya. Entry terbaik: M1 long 22.17 rasio **1,56**,
  risiko 68,6 USC, +206,8 USC (waktu habis 60 mnt) — ambang 1,5 justru
  membunuh yang ini.
- Gerbang yang benar-benar bekerja malam itu: **RR nyata menyusut 17×**
  (drift entry nyata vs rencana median $2,10, maks $7,66 di M5 22.40 —
  candle pemicu tertutup sudah jauh melewati entry), spread/ATR 3×,
  zona-sama ditahan 5×, kalah urutan 1×, dan di setia-160 **pagar harian
  menolak M5 SL $15,74 = 157,4 USC** (sisa jatah 103,7). Maks 6, margin,
  jeda 4 SL, stop-out tidak pernah dekat.
- **Lawan-pendek muncul 4× dan menyakiti di sampel ini**: short berulang
  melawan long pemulihan 22.22/22.30/22.56/23.10 = −27,3 −55,1 +50,9
  −30,2 = **−61,7 USC** (2 pembatal, 1 SL dalam <1 menit, 1 TP).
  Tambahan searah 1× +65,7 USC. Timpa zona sama tidak lolos (ditahan 5×).
- SL/TP rapi: gap dari level maks $0,096 di replay — TAPI itu sebagian
  artefak interpolasi $0,10; bukti nyatanya gap candle maks $0,648 dan
  lompatan tick hidup maks $0,754, jadi selisih $0,05/ons perkiraan bisa
  kalah ±$0,7 di lompatan terburuk yang teramati, bukan gap raksasa.
- Segmen tick hidup (keadaan segar, TTL produksi): 13 rencana, **0
  terpicu, 0 entry**; candle 00.44 menggugurkan 5 rencana sekaligus
  (pembatal + harga 3,5–5,8×ATR terlalu jauh). Bot tidak mengejar.

## Celah terbukti vs teori
TERBUKTI malam ini:
1. **Ambang rasio 2,0× = pagar yang tidak pernah hidup** di data nyata
   terburuk yang kita punya (M1 1,869 / M5 1,800 / M15 1,928 termasuk
   10 Des). Saran dari data: **1,6×** bila tujuannya menahan ±5% candle
   terliar (M1 4,4%, M5 5,0%), **1,75×** bila hanya inti ledakan (2,1–2,8%,
   malam itu M1 6 menit 22.05–22.10 saat bot memang sudah rata). 1,5×
   terlalu rajin: membunuh entry pemulihan +206,8 USC di replay ini dan
   menahan M5 75 menit. Satu malam bukan vonis untung; ini kalibrasi
   frekuensi, bukan janji.
2. **Gerbang spread volatilitas $1,05 dan pagar $10 praktis mati di feed
   ini**: spread biquote tetap $0,14, efektif selalu lantai $0,35. Belum
   terbukti spread tidak melebar di inti ledakan 21.30–22.10 (rekaman
   mulai 00.41) — perlu satu rekaman saat rilis besar untuk memvonis.
3. **Rencana M1 mustahil masuk tetap dipersenjatai**: ATR rencana beku
   <2,333 tidak akan pernah lolos 0,15×ATR vs lantai $0,35. 31/153
   rencana M1 malam itu begitu (termasuk semua rencana M1 sesudah ±23.49,
   ATR 1,7–2,3); halaman menampilkannya bersenjata padahal entry-nya
   mustahil. Labeli/tahan saat persenjataan.
4. **Entry drift adalah biaya utama, bukan spread**: median $2,10 pada
   yang dilewati RR, $1,16 pada yang masuk; jeda cache 15–34 dtk di tick
   hidup menambah drift median $0,6–0,9 (maks $5,2). Memendekkan TTL
   candle M1 (atau ambil terjadwal tepat sesudah tutup) lebih bernilai
   daripada ambang baru.
5. Latensi endpoint candle bisa melonjak >10 dtk tepat saat tajam
   (lokal; verifikasi dari Railway sebelum menyalahkan biquote).
6. Lawan-pendek whipsaw nyata: 4 entry, −61,7 USC, sampel kecil.

MASIH TEORI / tidak teruji malam ini: gap melompati SL besar (maks $0,65),
spread panik, berita USD tinggi (kalender lewat tidak tertangkap; yang
dekat cuma medium Fed Waller/Cook 02.00/02.15 WIB, gerbang bot hanya
high), maks 6 posisi (maks nyata 2), stop-out, jeda 4 SL, tick basi/putus,
harga MT5 PrimeXBT vs mid ScoreCM (spread nyata Restu $0,35 satu
tangkapan; selisih level dua feed tidak diukur di sini).

Keuntungan replay ($10→$13,65) JANGAN dibaca sebagai bukti strategi
untung: deteksi kasus terbaik, tanpa gerbang berita riwayat, satu malam,
keadaan segar, dan +206,8 USC dari satu posisi.
