'use strict';
/* =====================================================================
   BOT KERTAS XAU — Ruang Pemilik (khusus Restu, tamu 404)
   Uang BOHONGAN saja. Tidak ada perintah ke bursa, dompet, MT5, atau
   kunci apa pun di berkas ini — hanya baca candle/tick/kalender dari
   deps, catat rencana/posisi kertas, dan buat rapor zona.

   Strategi = porting Analisis AI grafik RAK 06b di index.html:
   candle TERTUTUP saja, swing 3-kiri-3-kanan berprominensi 0,3xATR
   (mundur ke 2-2 bila swing <2, sama seperti UI), klaster 0,35xATR,
   sentuhan terpisah jeda 3 candle, zona +-0,08xATR dibatasi 0,6xATR,
   ATR14, EMA9/21, RSI14, skor tren (+ konteks 5xTF), entry tepi zona,
   layak = RR>=1,3 dan jarak<=3xATR, pemicu = candle tertutup menyentuh
   zona lalu tertutup kembali melewati entry, pembatal = candle tertutup
   jebol zona+0,1xATR. Long di support DAN short di resisten dicatat.

   Bedanya dari UI (dasar tertulis tiap angka, disimpan per posisi):
   - Buffer SL = maks(0,2xATR, 2,5xspread efektif, 1xderau sumbu median
     50 candle), lantai jarak 0,9xATR (dicatat bila lantai yang menang).
   - TP SEBELUM tembok lawan dikurangi maks(0,1xATR, 2xspread), atau
     1,8xrisiko bila tanpa tembok (berlabel bukan tembok teruji).
   - Berita USD berdampak tinggi 30 mnt sebelum / 15 mnt sesudah =
     entry DITAHAN dan dicatat (SL tidak dilebarkan pura-pura).
     Kalender tidak terbaca juga menahan entry (tidak tahu != aman).
   - Spread > 0,15xATR = entry dilewati berlabel.
   - Likuiditas/tekanan kripto TIDAK dipakai: tidak ada buku order XAU
     dari sumber kita, jadi tidak dikarang.

   MODEL AKUN CENT 1:2000 BUKTI MT5 (11 Des 2026 22.54 WIB, tiga
   tangkapan layar MT5 Restu sendiri; model 'cent-2000-mt5').
   BUKTI 1 layar akun: Cent, Metals 1:2000, Fee 0%, "Spreads from 0.1",
   Stop-out 0%. BUKTI 2 chart XAUUSD M1 22.54 WIB sesi New York:
   SELL/bid 3697,78, BUY/ask 3698,13 = spread NYATA $0,35 (biquote kita
   saat itu +-0,14); volume terpilih 0.01. "Spreads from 0.1" itu iklan
   mulai-dari (satuannya tidak kita tafsirkan), bukti layarnya 0,35.
   BUKTI 3 riwayat 7 Des 2026 (USC): lima baris buy 0,01 lot PERSIS
   1 USC per $1 gerak (3759,24->3762,89=3,65; 3758,20->3762,89=4,69;
   3758,26->3762,89=4,63; 3763,66->3763,81=0,15; 3763,65->3763,87=0,22)
   => 0,01 lot = 0,01 ons, 1 lot cent = 1 ons TERBUKTI, bukan lagi
   perkiraan dan tidak meleset 100x. Lot 0,01 terbukti dipakai;
   langkah 0,01 tetap konvensi (bukti hanya menunjukkan 0,01 dipakai).
   Baris sell 0,01 3763,81->3763,66 tercatat 0,00 USC padahal gerak
   $0,15 searah seharusnya 0,15 USC seperti cermin buy-nya: ANOMALI
   tak terjelaskan (sebabnya tidak terlihat di tangkapan, tidak
   dikarang); model mengikuti lima baris yang konsisten.
   SPREAD JUJUR: harga tetap tick biquote (kita tidak punya feed
   PrimeXBT), spread efektif = MAKS(spread biquote hidup, lantai $0,35
   bukti 22.54 WIB), dilebarkan simetris dari mid bila lantai menang.
   Lantai itu SATU tangkapan sesi New York; spread PrimeXBT sungguhan
   berubah per sesi/berita dan tidak kita karang. Gerbang 0,15xATR,
   buffer SL/TP, entry, TP/SL, stop-out, PnL jalan semua memakai spread
   EFEKTIF; mentah+efektif+lantai-dipakai disimpan per posisi. Dampak
   terang-terangan: lantai 0,35 butuh ATR >= 2,33 supaya gerbang
   0,15xATR lolos — M1 sepi akan sering dilewati, gerbang TIDAK
   dilonggarkan, corong yang menunjukkan.
   UKURAN 0,1 LOT (keputusan Restu 11 Des 2026 malam, uang kertas:
   cent ini kecil, 0,01 lambat mengejar target). 0,1 lot cent = 0,1
   ons TETAP tiap entry, tanpa martingale, tidak dikecilkan diam-diam;
   risiko ikut jarak SL ($1 jarak = 10 USC): SL $4,3 = 43 USC (4,3%
   modal), SL $8,3 = 83 USC (8,3%), SL $20 = 200 USC (20%). PAGAR
   KERAS TERBUKA (pilihan b): risiko terencana posisi baru + risiko
   posisi terbuka tidak boleh melebihi SISA jatah rugi harian itu
   sendiri (ekuitas - 80% modal awal hari); kelewat = entry DILEWATI
   berlabel angkanya, lot tidak diturunkan. Margin 1:2000 (+-$0,19)
   wajib muat margin bebas, kurang = dilewati juga. Gap bisa membuat
   rugi nyata melewati risiko terencana; itu dicatat apa adanya.
   Resmi PrimeXBT (dicek 11 Des 2026): saldo USC ($10 = 1.000 USC),
   leverage s.d. 1:2000 XAU/USD selama ekuitas < $1.000. Selisih
   eksekusi $0,05/ons/sisi tetap PERKIRAAN berlabel (tidak ada di bukti).
   Modal kertas $10 = 1.000 USC BERSAMA M1+M5, target $20 = 2.000 USC
   (= $100 gerak harga bersih kumulatif di 0,1 ons).
   Pagar: rugi harian WIB 20% modal awal hari = berhenti sisa hari;
   4 SL beruntun = jeda 2 jam; stop-out 0%; ekuitas <=$0,50 = modal
   habis; ekuitas >=$20 = target tercapai. Sesudah target/habis bot
   TIDAK hidup sendiri — hanya ketukan saklar Restu yang membuka
   putaran baru, putaran lama dibekukan di arsip.
   Gerbang tidak dilonggarkan demi banyak entry; corong sinyal
   (dinilai/layak/terpicu/masuk/dilewati+sebab) ditampilkan apa adanya.

   Ini bukan saran investasi, harap lakukan riset sendiri.
   ===================================================================== */
const fs = require('fs');
const path = require('path');

const MODAL_AWAL = 100; /* MODE 5 kata Restu 14 Des 2026 18.40 WIB: saldo dinaikkan $100 */
const TARGET = 200;
const LANTAI_HABIS = 5; /* 5% saldo Mode 5, sebanding lantai lama $0,50 dari $10 */
const MODEL_AKUN = 'cent-2000-mt5';
const LEVERAGE = 2000;              /* bukti layar akun Restu: Metals 1:2000 (resmi: selama ekuitas < $1.000) */
const ONS_PER_LOT_CENT = 1;         /* TERBUKTI riwayat MT5 Restu 7 Des 2026: 0,01 lot = 1 USC per $1 gerak = 0,01 ons (5 baris buy persis) */
const LOT_MIN = 0.01;               /* TERBUKTI dipakai Restu (riwayat + volume chart 22.54 WIB) */
const LOT_LANGKAH = 0.01;           /* konvensi; bukti hanya menunjukkan 0,01 dipakai */
const LOT_DASAR = 2;                /* MODE 5 kata Restu 14 Des 2026 18.40 WIB: lot 2 tetap = 2 ons, $1 gerak = $2, tanpa martingale. Biaya spread+selisih $0,45/ons x 2 = $0,90/entry */
const LANTAI_SPREAD = 0.35;         /* $ bukti MT5 22.54 WIB: bid 3697,78 ask 3698,13; SATU tangkapan sesi New York */
const STOP_OUT_PERSEN = 0;          /* bukti layar akun: Stop-out 0% */
const SELISIH_PER_ONS = 0.05;       /* $/ons per sisi, PERKIRAAN (tidak ada di bukti MT5) */
const KOMISI_PERSEN = 0;            /* bukti layar akun: Fee 0% */
/* MODE BRUTAL (ketukan eksplisit Restu 14 Des 2026 14.26 WIB:
   "Ubah bot utama jadi brutal, uji 19 Des batal", sesudah meminta
   naikkan pagar harian + TP/SL ketat sampai saldo habis atau untung).
   Uji kertas seminggu DIBATALKAN atas kata Restu; vonis 19 Des tidak
   berlaku. Saldo/riwayat putaran 2 LANJUT, tidak direset.
   Parameter brutal terukur:
   - Pagar rugi harian 20% DIHAPUS: jatah risiko = ekuitas - $0,50
     (lantai modal habis), jadi bot jalan sampai modal habis (<= $0,50)
     atau target $20. Stop-out 0% tetap.
   - Jeda 4 SL beruntun 2 jam DIHAPUS (0 menit).
   - SL ketat: jarak SL = min(struktur zona+buffer, 0,55xATR),
     lantai 0,60 (di atas spread efektif 0,35 + selisih 0,10).
     Dulu lantai MINIMUM 0,9xATR, sekarang batas MAKSIMUM 0,55xATR.
   - TP ketat: jarak TP = min(tembok lawan, 0,85xATR), lantai 0,80
     (>2x spread efektif 0,70, TP tidak pernah di bawah biaya).
     Tanpa tembok: 1,55x risiko (dulu 1,8x), tetap dibatasi 0,85xATR.
   - Buffer SL dirapatkan: maks(0,1xATR, 1,2xspread, 0,5xderau).
   - Lot tetap 0,10, maks 6 posisi, TANPA martingale, pemicu tetap
     candle tertutup di zona nyata, gerbang berita/spread/volatilitas
     tetap. Brutal = pagar+TP/SL, bukan tebakan arah. */
const MODE_BRUTAL = true;
/* MODE 5 BRUTAL LEBAR (kata Restu 14 Des 2026 18.40 WIB: saldo $100,
   brutal lagi, TP/SL lebih lebar, sebrutal mungkin; lot 2 tetap).
   Kalibrasi simulasi candle M1 nyata hari ini 13.41-18.41 WIB,
   momentum candle tertutup brutal, biaya spread efektif $0,35 +
   selisih, maks 6 posisi/4 searah, jeda 30 dtk, batas 45 mnt,
   berhenti entry di lantai $5: SL2/TP3,2 habis 15.50; SL2,5/TP4
   habis 15.31; SL3/TP4,8 habis 15.06; SL maks(2,5;1,2xATR)/TP1,6xSL
   habis 15.50. Dengan jeda 2 menit pasangan ATR itu bertahan paling
   lama (habis 16.32, 108 entry simulasi, menang 37/105 tertutup).
   Menang simulasi hanya 28-35% sedangkan impas RR1,6 butuh 38,5% —
   lebar TP/SL membuat biaya kecil (0,45/ons = 11% jarak TP lantai
   4,00) tetapi TIDAK membuat momentum mengejar ujung jadi akurat.
   Dipilih pasangan ATR paling lama bertahan itu. Risiko SL lantai:
   (2,50+0,05)x2 ons = $5,10 = 5,1% saldo per posisi; maks 6 terbuka
   = $30,60 satu gelombang (tidak langsung menghabiskan $100);
   19 SL lantai beruntun tanpa TP menghabiskan saldo ke lantai. */
const BRUTAL_SL_MAKS_ATR = 1.2; /* Mode 5: SL momentum = maks(2,50, 1,2xATR) */
const BRUTAL_SL_MIN = 2.50; /* Mode 5 lebar: dulu 1,00 */
const BRUTAL_SL_MAKS = 3.00; /* CAP SL $3 (audit celah SL+biaya 15 Des 12.46 WIB, kandidat audit 11.45): putaran 8 82 tertutup 48/34 PnL -$89,08, biaya $73,80. SL>$3 n12 PnL -$25,47; 7 kalah SL lebar MFE<$0,50 trailing tak pernah aktif dibayar -$6,43..-$7,34, 5 menang SL lebar MAE maks $1,94 jadi cap $3 tidak membunuh satu kemenangan pun. Kontrafaktual MAE tick nyata cap3: PnL -$84,01 (delta +$5,08, paruh1 membaik paruh2 sama); simulasi candle sama M5 dua jalur cap3 membaik +$2,28/+$5,23, M1 subset netral. Cap $2,50 memburuk paruh2+M1, SL rapat tetap <=$2,25 hancur M1/jalur OLHC — lantai $2,50 TIDAK diturunkan. Risiko maks per posisi kini ±$6,20. Dinilai audit berikut, dicabut bila cap membunuh kemenangan beruntun. */
const BRUTAL_TP_MAKS_ATR = 1.92; /* Mode 5: 1,6 x 1,2xATR, TP momentum = maks(4,00, min(1,6xSL, 1,92xATR)) = 1,6xSL */
const BRUTAL_TP_MIN = 4.00; /* Mode 5 lebar: dulu 1,60; biaya 0,45/ons tinggal 11% jarak TP */
const BRUTAL_RR_TANPA_TEMBOK = 1.60;
/* KUNCI PROFIT TRAILING Mode 5 (ketukan Restu 14 Des 2026 19.17 WIB).
   Kalibrasi simulasi candle M1 nyata hari ini 14.18-19.17 WIB (300
   candle biquote, momentum Mode 5, spread lantai $0,35+selisih, lot 2,
   jeda 2 mnt, maks 6/4, batas 45 mnt, jalur intra-candle O-L-H-C/O-H-L-C):
   tanpa trailing 103 tertutup 39/64 PnL -$18,96; aktif $1,50 jarak $1
   -$57,37; aktif $2 jarak $1 -$16,90; aktif $2,50 jarak $1 107 tertutup
   53/54 PnL +$5,72; aktif $2,50 jarak $1,50 -$17,18; aktif $3 jarak $1
   -$12,49. Jarak $0,75 sempat lebih baik (+$25,24) tetapi dipilih $1,00
   yang tidak seketat itu agar tidak overfit satu hari/jalur candle.
   Satu hari bukan vonis; trailing hanya mengunci, tidak menambah entry. */
const TRAILING_AKTIF_JARAK = 0.50; /* PERINTAH Restu 15 Des 2026 14.46 WIB: amankan trailing mengikuti tick seminimal mungkin $0,50 untuk SEMUA metode (dulu momentum/WPR-AO $1,00, balik/zona/sweep sudah $0,50). Kasus pemicu: short sweep WPR-AO entry 3703,23 MFE $0,76 tidak pernah mengunci lalu SL penuh -$5,198, padahal TP lawan sebelum SL long terdekat 3701,67 bisa mengamankan +$2,02 dan aktivasi $0,50 mengunci di ask 3702,73 jauh sebelum SL long itu. Jurnal putaran 9: 4 posisi MFE $0,50-1,00 belum trailing semuanya SL penuh total -$20,66. JUJUR simulasi candle sama 160 bar M1+M5 dua jalur entry sama: aktivasi $0,50 memburuk M1 (-$38,42/-$49,49 vs $1,00 -$29,11/-$34,32), M5 campuran (+$118,94/+$128,35 vs +$125,06/+$99,67) — dipasang atas perintah eksplisit sebagai uji kertas berlabel, dinilai jurnal nyata per metode, dicabut/dinaikkan lagi bila memotong pemenang lebih besar dari yang diamankan. Lantai kunci adaptif min $0,55 tetap: tutup di lantai bersih >=$1 lot 2 walau spread lebar. Riwayat aktivasi $1: PERINTAH Restu 15 Des 2026 00.57 WIB: trailing SL wajib muncul saat profit jarak $1, ikut tick cepat amankan profit, lalu hajar lagi posisi (re-entry cepat sesudah tutup). Simulasi entry nyata sama 31 posisi M1 dua jalur: aktivasi $1 jarak $0,50+TP geser -$29,17/-$26,65 vs berjalan aktivasi $2,50 -$2,19/-$18,42 — terbukti merusak di M1, membaik di M5; dipasang atas perintah eksplisit Restu sebagai uji kertas brutal, dinilai audit 05.07, bukan vonis terbukti. */
const TRAILING_JARAK = 0.50; /* rapat atas perintah Restu 00.57 WIB: SL mengejar $0,50 di belakang harga sisi keluar terbaik, digeser tiap tick */
const TP_GESER_SISA = 0.50; /* TP hampir terpicu (sisa <=$0,50) digeser mengikuti arah */
const TP_GESER_DEPAN = 1.00; /* TP dijaga $1,00 di depan harga, cap entry+/-$100 sejak 15 Des 16.05 */
const TP_GESER_CAP = 100.00; /* TP BERGERAK PENUH (perintah Restu 15 Des 2026 16.05 WIB: "Tp kamu buat bergerak penuh ya maksimal 100 utc cent atau 1$ di akun nyata dengan skala 0.01 lot kamu hitung pips atau poin naik aku turun nya"). Tafsir: akun nyata lot 0,01 cent profit maks 100 UTC=$1 setara jarak harga ±$100,05 termasuk spread/biaya; metode kertas memakai JARAK HARGA sama, jadi cap TP-geser entry+/-$8 diganti entry+/-$100 (10.000 poin, 1 poin=$0,01; pip $0,10 = 1.000 pip). BUKAN cap profit $1 total di lot 2 kertas (sudah diuji memburuk audit trailing-tetap 15.50). Simulasi replay jurnal putaran 9 n48 candle M1+M5 dua jalur: cap $8 vs $100 IDENTIK 4/4 sel (M1 +$22,66/+$15,03 TP kena 0; M5 -$6,23/+$17,74 TP kena 1) karena MFE maks jurnal $2,09 dan TP awal $4 tidak pernah didekati — yang menutup trailing/SL. TP potong tembok + sweep-lawan tetap tercap di tempatnya (pengaman tempat, tidak dilebarkan). Uji kertas berlabel tp-bergerak-penuh, dinilai jurnal; cap $100 praktis tidak pernah kena intraday. */
const TRAILING_LANTAI_PROFIT = 0.10; /* SL minimal entry+/-0,10: tutup di SL tetap profit bersih sesudah selisih keluar $0,05 */ /* mode ketiga: ikut TP naik */
const SL_MENYUSUT_AMBANG_MFE = 0.30; /* BAYANGAN SL MENYUSUT (celah temuan Restu 15 Des 2026 16.26 WIB: SL penuh harus bergerak membaca profit, hijau sedikit SL naik menyusutkan risiko, trailing $0,50 mengambil alih bila terbang; patokan 16.27 total profit + rata menang, kalah banyak boleh). Diuji replay jurnal putaran 9 candle M1 n51 + M5 n55 dua jalur intra-candle: (a) SL=puncak MFE-jarak 1,50/1,00/0,80 sejak MFE>0 SEMUA memburuk total 4/4 sel (menang terbunuh 2-14/sel); (b) bertahap MFE 0,10/0,25/0,40 -> risiko maks 2,00/1,50/1,00 memburuk 4/4; (c) break-even cepat MFE>=0,30 -> SL entry+/-0,05 TERBAIK tetapi tidak konsisten (M1 HL -$25,26 vs jalan -$20,37 memburuk, M1 LH -$6,13 vs -$6,55 membaik, M5 HL -$11,90 vs -$17,18 membaik, M5 LH identik; paruh campuran). Trailing longgar 0,80/1,00/1,50 + bertahap 0,50/0,80/1,20 sesudah profit $1/$2: rata menang naik sebagian tetapi TOTAL profit memburuk 4/4 sel di semua kombinasi, kemenangan terbesar kadang lebih besar (M1 LH $8,34 vs $7,53) tidak menutup yang terpotong — trailing tetap $0,50. Batas jujur: 11 dari 19 kalah jurnal MFE=0 persis, tidak pernah hijau, ratchet tidak menolong kelompok itu; hanya 6/19 kalah pernah MFE>=0,30. Karena tidak konsisten, varian (c) dipasang BAYANGAN berlabel sl-menyusut saja: dicatat per tick, SL nyata tidak diubah, dinilai dari delta PnL bayangan vs nyata di jurnal; naik jadi nyata hanya bila delta konsisten positif di data segar. */
const BRUTAL_ENTRY_PER_CANDLE = 2; /* dulu 1 per candle per jalur */
/* MOMENTUM CANDLE BRUTAL (kata Restu 14 Des 2026 14.38 WIB: "Posisi
   yang sedang jalan tidak ada katanya mode brutal ngikutin candle
   naik turun tp sl ketat"). Sebab kosong sesudah f64a022: pemicu
   masih zona retest/jebol-retest (harga harus datang ke zona +
   candle pemicu menyentuhnya) DAN gerbang spread 0,15xATR membuat
   M1 mustahil masuk selama ATR14 < 2,333 (spread efektif lantai
   0,35) — rencana bahkan tidak dipersenjatai (RAK 29c). Jadi brutal
   kemarin hanya melonggarkan pagar/TP-SL, bukan pemicunya.
   Sekarang: tiap candle M1 TERTUTUP yang badannya jelas langsung
   entry searah candle itu (naik=long, turun=short), tanpa zona.
   Ambang jelas: badan >= maks($0,20, 0,15xATR14) DAN badan >= 40%
   rentang candle. Doji/badan kecil dilewati berlabel, tidak entry
   buta tiap tick. TP/SL jarak brutal yang sama, dihitung dari
   harga tick nyata (ASK/BID + selisih) supaya RR tidak dimakan
   spread: SL = maks(0,50, 0,40xATR), TP = maks(0,65,
   min(1,5xSL, 0,60xATR)) — TP selalu di atas biaya 0,45.
   Gerbang yang TETAP: berita USD tinggi, kalender tak terbaca,
   tick/candle basi + jam pasar, mode volatilitas ledakan
   (ATR>=2,2x khas atau spread>=1,05), maks 10 posisi, lot 0,10,
   tanpa martingale/grid. Gerbang spread momentum: spread efektif
   > $0,70 (2x lantai bukti MT5) ditolak berlabel — gerbang lama
   0,15xATR tetap berlaku untuk rencana zona. Lawan arah candle
   berikut boleh masuk sebagai lawan-pendek maks 1 (RAK 28j);
   searah berikutnya = tambahan. Satu momentum per candle M1,
   candle yang sama tidak pernah dobel (state.momentumCandleTerakhir). */
const MOMENTUM_BADAN_MIN = 0.20; /* Mode 5 brutal lagi: ambang brutal pertama */ /* cepat 15.52: minim-kalah 0,30 terlalu jarang; brutal lama 0,20 */
const MOMENTUM_BADAN_ATR = 0.15; /* cepat 15.52: dulu 0,35 selektif, brutal lama 0,15 */
const MOMENTUM_BADAN_RANGE = 0.40; /* cepat 15.52: dulu 0,55, brutal lama 0,40 */
const MOMENTUM_SPREAD_MAKS = 0.70; /* 2x lantai spread bukti MT5 */
/* BATAS UJUNG (perbaikan langsung Restu 14 Des 22.57 WIB, audit pisau
   jatuh/entry telat 22.55 + audit penuh 22.48): sinyal momentum yang
   badannya sudah >0,8xATR dari buka = entry di ujung gerakan, sumber
   rugi utama (M1 -20,73 / M5 -23,26 vs entry awal -2,67 / -5,03).
   Sinyal begitu KEDALUWARSA berlabel, tunggu candle segar/retest —
   bukan saringan arah, bukan anti-pisau. Simulasi candle sama dua
   model terpisah: membaik M1+M5; sensitivitas tajam dicatat jujur,
   dipantau audit streaming, saldo tidak direset. */
const MOMENTUM_UJUNG_MAKS_ATR = 0.8;
const UJUNG_KUMULATIF_MAKS_ATR = 1.2; /* Audit tangkap atas 15 Des 14.07 WIB: entry long wpr-ao 3703,74 badan candle berjalan cuma $0,23 lolos gerbang ujung dari buka berjalan, padahal candle sebelumnya badan +$2,284 (sinyal 14.05 3700,52 + 14.06 3701,62 ditahan TP tembok PIVOT, lalu masuk di ujung sesudah tembus). Gerbang kumulatif di sebabDitahan: jarak entryMid dari buka rangkaian searah candle tertutup sebelumnya >1,2xATR DAN entry melewati tutup rangkaian = ditahan berlabel, semua metode momentum kecuali zona-pantulan (konfirmasi tempat) dan engulfing pembalikan sungguhan. Simulasi candle sama snapshot 160 bar M1+M5 dua jalur biaya $0,90: ambang 1,2 membaik 4/4 sel (delta +29,9/+28,6/+19,6/+10,0), subset ditahan beracun dua TF; 0,8/1,0 membunuh kelanjutan tren M5. Entry tengah tarikan (belum melewati tutup rangkaian) tetap bebas. Dinilai sinyal tertahan berlabel. */
const TP_TEMBOK_POTONG_MIN = 2.0; /* Buy candle sebelumnya terlewat 15 Des 14.05: entry 3700,52 ditahan TP tembus PIVOT padahal jarak tembok $2,56. TP dipotong di tembok-0,15 (jarak $2,41) bila jarak potong >=$2,00: simulasi TP-potong min2,0 delta mandiri M1 +$1,96 dua jalur, M5 portofolio +23,20/+1,20; min1,0/1,5 ditolak. TP-geser dicap di TP potong, RR gerbang dilonggarkan khusus jalur berlabel ini (exit utama trailing $1). Dinilai audit berikut, cabut bila delta M1 tetap negatif. */
/* MOMENTUM BERJALAN CEPAT (kata Restu 14 Des 15.52 WIB: "Masih kurang
   cepat kawan ya"). Bedah 15 candle M1 15.37-15.51 WIB sesudah
   minim-kalah hidup: badan selektif lolos 7/15, EMA21 M5 ketat
   menahan 4 long, tinggal 3 short; ketiganya SL dan sesudah SL
   ke-2 jeda searah 10 mnt menutup short sementara EMA menutup
   long — dua arah terkunci, bot kosong lama. Entry di tutup candle
   juga = entry di ekstrem (simulasi menang 0-17%). Obatnya bukan
   TP/SL rapat lagi (jarak minim-kalah TETAP), tapi entry LEBIH AWAL:
   candle M1 BERJALAN dinilai tiap tick, badan berjalan >=
   maks($0,25, 0,22xATR) dan >=45% rentang berjalan + umur candle
   >=8 dtk + tick terakhir searah = entry saat itu juga, harga
   lebih baik dari tutup ekstrem (simulasi pendekatan monoton
   jendela sama: 10 entry, menang 44% dari yang tertutup).
   Sekali masuk per candle; candle yang sama tidak di-entry lagi
   saat tutup. EMA M5 dilunakkan: hanya lawan arus KUAT yang
   ditahan (harga >0,20xATR M5 di sisi lawan EMA21) dan badan
   sangat kuat >=0,45xATR M1 tetap boleh melawan (balik kuat). */
const MOMENTUM_BERJALAN_BADAN_MIN = 0.20;
const MOMENTUM_BERJALAN_BADAN_ATR = 0.15;
const MOMENTUM_BERJALAN_BADAN_RANGE = 0.40;
const MOMENTUM_BERJALAN_UMUR_MIN_MS = 1500; /* Dini per tick Restu 15 Des 14.09: tangkap arah awal candle per tick. Umur min 5dtk -> 1,5dtk + persistensi 3 tick searah di ember; ambang badan maks($0,20,0,15ATR) TIDAK diturunkan (simulasi badan 0,10/0,15 = derau spread, M1 memburuk dua jalur; umur 0 netral). Multi-metode tetap 5dtk di bawah. */
const MULTI_METODE_UMUR_MIN_MS = 5000;
const EMA_LAWAN_KUAT_ATR_M5 = 0.20; /* lawan arus hanya ditahan bila sejauh ini dari EMA21 M5 */
const EMA_BALIK_KUAT_ATR_M1 = 0.45; /* badan sekuat ini boleh melawan arus (balik arah sungguhan) */
/* RE-ENTRY CEPAT BRUTAL (kata Restu 14 Des 2026 14.49-14.50 WIB:
   "Entry setelah terkena SL lambat kawan bisa lebih cepat" +
   "Begitu juga dengan TP, atur secepat mungkin apabila terjadi TP
   atau SL brutal itu"). Sebab lambat: momentum e0700d5 hanya dinilai
   saat candle M1 TERTUTUP di evaluasi 2 dtk, jadi posisi yang kena
   TP/SL/batas waktu di tengah candle menunggu tutup candle berikut
   (bisa hampir semenit kosong), padahal pantauTick sudah menilai
   tick tiap tick server + poll 250 ms dan penutupan terdeteksi di
   situ juga. Sekarang tiap penutupan TP/SL/waktu habis mengantre
   SATU re-entry (state.reentryCepat.antre, anti-dobel per posisi
   tertutup); pada tick segar berikutnya arah candle M1 BERJALAN
   dinilai dari ember tick bot sendiri (harga kini vs buka menit
   berjalan; buka disemai candle berjalan sumber bila ada, selain
   itu tick pertama menit itu yang diterima bot, berlabel).
   Arah jelas = badan berjalan >= maks($0,15, 0,10xATR14) DAN
   >=35% rentang berjalan -> entry searah saat itu juga, TP/SL
   ketat brutal yang sama dari tick nyata. Belum jelas = dinilai
   ulang TIAP tick (bukan menunggu candle tutup), antre kedaluwarsa
   berlabel sesudah 2 menit. Jeda minimum 1 dtk antar re-entry
   cepat anti-loop; maks 10 posisi, lot 0,10, gerbang berita/
   spread panik 0,70/data basi/volatilitas ledakan tetap di
   cobaEntry + jalur ini. Tidak entry buta tiap tick. */
const REENTRY_CEPAT_BADAN_MIN = 0.15; /* Mode 5: re-entry langsung, ambang brutal pertama */ /* cepat 15.52: samakan momentum berjalan, minim-kalah 0,30 */
const REENTRY_CEPAT_BADAN_ATR = 0.10; /* cepat 15.52: minim-kalah 0,35 */
const REENTRY_CEPAT_BADAN_RANGE = 0.35; /* cepat 15.52: minim-kalah 0,55 */
const REENTRY_CEPAT_JEDA_MS = 1000;
const REENTRY_CEPAT_ANTRE_MAKS_MS = 6 * 60000; /* frekuensi 16.46: antre menunggu jeda antar-entry, kedaluwarsa 6 mnt */
const REENTRY_JEDA_SESUDAH_TUTUP_MS = 0; /* Mode 5: re-entry langsung sesudah TP/SL (anti-loop 1 dtk tetap) */ /* frekuensi 16.46: re-entry tidak seketika sesudah TP/SL */
/* Balik arah cepat (kata Restu 14.51 WIB: "turun cepat lalu balik
   naik cepat begitu"): arah re-entry mengikuti gerak TERKINI, bukan
   badan candle keseluruhan. Bila titik ekstrem intra-candle yang
   paling baru adalah lembah dan harga sudah memantul naik >=
   maks($0,25, 0,20xATR) dari lembah itu dalam 15 dtk terakhir
   dengan tick terakhir bergerak naik, arahnya LONG walau badan
   candle keseluruhan masih turun; cerminnya untuk SHORT. Ambang
   balik lebih besar dari ambang badan supaya pantulan derau di
   dalam spread 0,35 tidak dibaca sebagai balikan. */
const REENTRY_BALIK_MIN = 0.25; /* cepat 15.52: minim-kalah 0,45 */
const REENTRY_BALIK_ATR = 0.20; /* cepat 15.52: minim-kalah 0,35 */
const REENTRY_BALIK_UMUR_MAKS_MS = 15000;
/* UJI BAYANGAN H1 (ketukan Restu 14 Des 2026 17.29 WIB: "Uji
   bayangan H1 dulu, bot jangan diubah"). H1 HANYA DICATAT: tidak
   menahan, tidak meloloskan, tidak mengubah lot/TP/SL/jeda apa pun.
   Tiap entry dicatat arah H1 saat itu (harga vs EMA21 H1 candle
   tertutup + kemiringan EMA21 3 candle), searah/melawan/netral
   terhadap posisi, jarak ke EMA21 dalam $ dan xATR14 H1. Rapor
   bayangan membandingkan hasil ketiganya; n<20 belum vonis.
   Netral = harga dalam 0,10xATR H1 dari EMA21 (terlalu dekat untuk
   disebut arah) atau harga dan kemiringan EMA berlawanan tanda. */
const BAYANGAN_H1_LANGKAH_MS = 3600000;
const BAYANGAN_H1_NETRAL_ATR = 0.10;
const BAYANGAN_H1_SEGAR_MS = 60000; /* ambil ulang candle H1 maks 1x/menit, di latar */
/* Tiga bukti MT5 Restu, satu sumber untuk komentar/API/halaman/uji.
   Riwayat dalam USC persis tangkapan; baris sell anomali apa adanya. */
const BUKTI_MT5 = {
  akun: 'Cent · Metals 1:2000 · Fee 0% · "Spreads from 0.1" · Stop-out 0%',
  spread: { kapan: '11 Des 2026 22.54 WIB, sesi New York', bid: 3697.78, ask: 3698.13,
    spread: 0.35, volume: 0.01, biquoteSaatItu: 0.14 },
  riwayatTanggal: '7 Des 2026',
  riwayat: [
    { sisi: 'buy', lot: 0.01, dari: 3759.24, ke: 3762.89, usc: 3.65 },
    { sisi: 'buy', lot: 0.01, dari: 3758.20, ke: 3762.89, usc: 4.69 },
    { sisi: 'buy', lot: 0.01, dari: 3758.26, ke: 3762.89, usc: 4.63 },
    { sisi: 'buy', lot: 0.01, dari: 3763.66, ke: 3763.81, usc: 0.15 },
    { sisi: 'buy', lot: 0.01, dari: 3763.65, ke: 3763.87, usc: 0.22 },
    { sisi: 'sell', lot: 0.01, dari: 3763.81, ke: 3763.66, usc: 0.00, anomali: true },
  ],
  anomali: 'Baris sell 3763,81 → 3763,66 tercatat 0,00 USC, padahal gerak $0,15 searah seharusnya 0,15 USC seperti baris buy cerminnya. Sebabnya tidak terlihat di tangkapan layar dan tidak kami karang; model mengikuti lima baris buy yang konsisten persis.',
};
const TICK_SEGAR_MS = 30000;
const SAMPEL_MIN = 20;
const JALUR = {
  M1: { langkah: 60000, batasPosisi: 45 * 60000, /* Mode 5 TP/SL lebar butuh waktu */ rencanaHidup: 60 * 60000 }, /* brutal: batas waktu M1 60->15 mnt */
  M5: { langkah: 300000, batasPosisi: 180 * 60000, rencanaHidup: 3 * 3600000 }, /* brutal: M5 4 jam->60 mnt */
};
/* RAK 28g — BANYAK RENCANA BERSENJATA (11 Des 2026 malam, Restu:
   "bisakah membuat rencana banyak, misal mau posisi short tapi candle
   sudah di bawah, order akan lama terpicu — gunakan analisis ganda di
   setiap kemungkinan arah"). Bot menyiapkan rencana dari zona NYATA
   yang ada untuk tiap kemungkinan arah; yang datanya muncul duluan
   yang eksekusi. Bukan ramalan, bukan tebakan, bukan memaksa entry:
   gerbang RR/spread/berita/jarak TIDAK dilonggarkan sedikit pun.
   Batas 6 rencana per jalur: retest 2 zona terdekat per sisi (4) +
   jebol-lalu-retest 1 per sisi (2). Alasannya: zona ketiga per sisi
   hampir selalu di luar pagar jarak 3xATR atau di balik zona kedua
   (harga harus menembus dua zona dulu, strukturnya sudah lain), dan
   jebolan kedua searah berarti zona pertama sudah jauh tertinggal —
   menambahnya hanya menumpuk rencana yang datanya tidak mungkin
   muncul duluan. Zona tidak pernah dikarang supaya jumlahnya banyak.
   Jebol = candle TERTUTUP menembus tepi jauh zona + buffer
   maks(0,1xATR, spread efektif); sumbu saja yang tutup kembali di
   dalam BUKAN jebolan. Zona lalu berbalik peran dan ditunggu
   retest-nya + candle pemicu tertutup searah jebolan.
   ATURAN BERLAWANAN TEGAS (DIGANTI RAK 28j: maks 1 lawan-pendek
   dari pemicu sungguhan): selama ada posisi terbuka, rencana
   berlawanan arah DITAHAN berlabel di jalur mana pun (tidak ada
   hedging kertas yang mengaburkan rapor dan menggandakan biaya
   spread untuk arah yang saling membatalkan); rencana searah di
   jalur lain tetap boleh bila semua pagar lolos; rencana di jalur
   yang posisinya sedang terbuka juga ditahan berlabel (maks 1 per
   jalur — DIGANTI RAK 28h: maks 6 total, tanpa batas per jalur,
   zona+jenis yang sama tidak dibuka dua kali). Ditahan bukan dibuang: rencananya tetap bersenjata sampai
   kedaluwarsa/gugur, tetapi pemicu yang lewat selama ditahan TIDAK
   disimpan — entry butuh candle pemicu BARU sesudah pagar lepas,
   harga entry jujur tidak pernah memakai pemicu basi.
   URUTAN SATU CANDLE (deterministik, tertulis): RR rencana lebih
   tinggi dulu, lalu sentuhan zona lebih banyak, lalu retest sebelum
   jebol-lalu-retest (jenis yang lebih dulu punya riwayat), lalu id.
   Dicoba berurutan sampai satu benar-benar masuk (yang gagal gerbang
   dicatat dilewati seperti biasa); pemicu lain di candle yang sama
   dicatat "kalah urutan candle sama" dan tetap bersenjata menunggu
   candle pemicu baru — tidak ada yang hilang diam-diam.
   Kejujuran: rencana banyak = lebih sedikit menunggu skenario yang
   sudah lewat, BUKAN janji lebih untung. Lebih banyak entry juga
   berarti lebih banyak biaya spread dan lebih cepat menyentuh pagar
   rugi harian; jenis jebol-lalu-retest belum punya sampel dan belum
   terbukti akurat. Corong + rapor per jenis yang akan memvonisnya. */
const MAKS_RENCANA_JALUR = 6;
/* RAK 28h — MAKS 6 POSISI JALAN (11 Des 2026 23.45 WIB, Restu:
   "Jalan maksimal dua ya" -> "Ga bisa lebih" -> "6"). Satu perubahan
   kecil ini saja di atas RAK 28g: batas total 2 (dan 1 per jalur yang
   membuat 6 tidak mungkin tercapai) diganti maks 6 posisi terbuka
   TOTAL, tanpa batas per jalur. Semua pagar lain TIDAK disentuh:
   risiko baru + terbuka <= sisa jatah rugi harian, margin bebas,
   berlawanan arah ditahan (diganti RAK 28j), berita USD, RR,
   spread/ATR, jeda SL,
   stop-out, satu entry per candle per jalur menurut urutan tertulis.
   Satu-satunya penahan yang menggantikan "jalur terisi": zona+jenis
   yang SAMA di jalur yang sama tidak dibuka dua kali bersamaan —
   enam posisi harus enam analisis yang berbeda, bukan rencana yang
   sama dipersenjatai ulang candle berikutnya lalu ditumpuk.
   KEJUJURAN (juga dipajang di halaman): 6 adalah PAGAR, bukan janji
   tercapai. Jatah rugi awal hari 200 USC; 6 x 0,1 lot = 0,6 ons,
   $1 gerak = 60 USC, 6 SL $4,3 = 258 USC dan 6 SL $8,3 = 498 USC —
   pagar harian menolak berlabel JAUH sebelum 6, kecuali SL-nya
   sempit atau untung hari itu sudah menambah jatah. Berlawanan arah
   tetap ditahan, jadi posisi yang menumpuk selalu SEARAH: risikonya
   menumpuk satu arah, bukan tersebar. Gap bisa melewati SL. */
const MAKS_POSISI_TERBUKA = 3; /* Restu 15 Des 14.01 WIB: hajar 2-3 posisi kesempatan cepat — maks total 3, searah tetap maks 2, posisi ke-3 wajib lawan arah (balik-engulfing/zona-pantulan/WPR-AO) */ /* AUDIT STREAMING 14 Des 22.41 WIB: saldo Mode 5 $100->puncak $138,49->$17,62, 107 tertutup 52/55 akurat 48,6% tetapi rata menang $5,62 < rata kalah $6,81 (trailing memotong menang, SL lebar penuh). Simulasi candle nyata sama snapshot pantau (M1+M5 160 bar, dua jalur intra-candle, biaya sama): maks6 M1 +$24,57 M5 -$23,85; maks2 M1 +$30,57 M5 +$11,02 — satu-satunya kandidat membaik di dua timeframe; lawan-arah ditahan M1 memburuk, trailing longgar/SL cap memburuk di M5. Maks 2 memotong gelombang berkorelasi/lawan berdekatan, risiko gelombang SL lantai $10,20 (maks $20,20), saldo TIDAK direset. */ /* frekuensi 16.46: bedah video 54 entry 7/44; maks 6->3, posisi bergerombol berkorelasi dipotong */
const MAKS_SEARAH_TERBUKA = 2; /* audit streaming 22.41: searah mengikuti maks total 2 */ /* frekuensi 16.46: maks searah 3->2 */
const JEDA_SL_SEARAH_MS = 0; /* Mode 5: jeda kalah dicabut */ /* frekuensi 16.46: 2 SL searah jeda 3->5 mnt */
/* KURANGI FREKUENSI (ketukan Restu 14 Des 16.46 WIB sesudah bedah
   video MT5: 54 entry hari ini 7 menang/44 kalah, 12 entry dalam
   ±9 menit rekaman hanya 1 menang). Simulasi candle M1 hari ini
   14.26-16.46 WIB (pendekatan candle tertutup, biaya sama):
   cara kini 52 entry PnL -$4,74; jeda antar-entry 5 mnt 24 entry
   -$1,98; ambang lebih selektif TIDAK membantu (31 entry -$3,00).
   Jadi tuasnya jeda + batas gerombol, bukan ambang: jeda minimum
   5 menit antar-entry SEMUA jalur, maks 3 posisi/2 searah, re-entry
   jeda 2 menit sesudah tutup, jeda SL searah 5 menit. TP/SL cepat
   dan jarak minim-kalah TIDAK berubah, lot 0,10, saldo lanjut. */
const JEDA_ANTAR_ENTRY_MS = 2 * 60000; /* Mode 5: jeda sangat pendek; simulasi jeda 30-60 dtk habis lebih cepat, 2 mnt paling lama bertahan */
const LOGIKA_PUTARAN = 'mode5-brutal-lebar-isi-ulang-20261219-1049'; /* ISI ULANG kata Restu 19 Des 10.49 WIB: putaran 9 (89 tertutup 57 menang/32 kalah, ekuitas akhir $5,568 dari $100, PnL -$94,432, zona mati ekuitas hari ketiga nol entry sejak 16 Des 08.02 WIB) diarsip utuh pembanding, putaran baru $100 target $200. Parameter TIDAK berubah dari putaran 9: lot 2 brutal tetap, CAP SL $3, maks 2 posisi/2 searah, jeda antar-entry 2 menit, TP maks(4,00, 1,6xSL), trailing $1/$0,50 + TP geser, sinyal momentum badan >0,8xATR dari buka kedaluwarsa, momentum melawan EMA21 M5 + melawan H1 ditahan, rem tarikan balik jauh EMA, TP tembus tembok zona ditahan, re-entry kedipan searah sesudah kalah ditahan, gerbang berita/spread, isi ulang otomatis. Ini isi ulang saja, bukan perbaikan strategi. */
/* REM FLIP + SARINGAN RANGE (ketukan Restu 14 Des 2026 17.51 WIB,
   sesudah bedah bingung-arah 17.47: 63% sinyal berbalik dari sinyal
   sebelumnya, kelompok flip menang 17,2% paling rugi; pasar siang
   efisiensi gerak 0,089 tanpa arah). Kalibrasi simulasi candle nyata
   hari ini 13.08-17.52 WIB, logika kini persis (momentum M1 tertutup,
   EMA M5 lunak, jeda 5 mnt, TP/SL mode ketiga, biaya sama):
   dasar 47 entry 11/36 PnL -$10,19; rem flip 10 mnt 37 entry -$6,01;
   rem flip 15 mnt 38 entry 13/25 -$2,45; saringan range saja
   (efisiensi 12 candle M5 <0,08) 42 entry -$8,15; gabungan flip
   15 mnt + range <0,08 = 35 entry 12/23 -$2,15. Ambang range
   SENSITIF (0,10 gabungan -$7,67) jadi dipilih konservatif 0,08:
   hanya pasar benar-benar tanpa arah yang membuat bot diam.
   Ini data SEHARI, bukan vonis; bot tidak dimatikan total (35/47
   entry simulasi tetap jalan). Berlaku jalur momentum (sumber
   bingung arah); rencana zona struktural tidak disaring rem ini.
   Parameter lain TIDAK berubah; uji bayangan H1 tetap dicatat saja. */
const REM_FLIP_JEDA_MS = 15 * 60000; /* sinyal momentum berbalik dari entry terakhir wajib menunggu 15 mnt sejak entry itu */
const RANGE_EFISIENSI_MIN = 0.08; /* di bawah ini pasar M5 1 jam terakhir dianggap tanpa arah */
const RANGE_CANDLE_M5 = 12; /* jendela efisiensi: 12 candle M5 tertutup = 1 jam */
/* RAK 28j — TAMBAHAN SEARAH + SATU LAWAN-PENDEK (11 Des 2026 23.58
   WIB, Restu: "bisakah jika harga turun setelah entry dan minus kita
   tarik kesimpulan dan analisis lagi untuk masuk lagi dengan posisi
   sama atau short pendek lalu balik arah lagi setelah terpicu,
   pendek-pendek saja"). Bisa, TETAPI dari DATA, bukan dari minus:
   PnL/minus TIDAK PERNAH dibaca gerbang entry (minus saja tanpa
   pemicu = tidak ada entry apa pun), lot tetap 0,10 sesudah rugi
   (bukan martingale, bukan averaging-down berjadwal, bukan grid).
   (1) TAMBAHAN searah: hanya rencana yang zonanya BERBEDA dari semua
   posisi searah yang terbuka (jalur/jenis apa pun — zona yang sama
   di M5 bukan analisis baru) DAN candle pemicu TERTUTUP BARU-nya
   benar-benar muncul sesudah rencana dibuat (gerbang pemicu +
   pemicu-telat lama). Zona sama = ditahan berlabel.
   (2) LAWAN-PENDEK (hedge scalp): aturan "berlawanan ditahan" RAK
   28g/28h diganti maks SATU posisi lawan-pendek bersamaan, dan
   hanya bila rencana berlawanan yang sudah bersenjata dari zona
   nyata TERPICU sungguhan (biasanya jebol-lalu-retest sesudah zona
   awal tembus, atau retest tembok lawan — harga yang sekadar turun
   membuat minus TIDAK melahirkan short karangan di tengah jalan).
   SL-nya struktural rencana sendiri (tidak disempitkan karangan ke
   dalam derau), TP yang LEBIH DEKAT antara TP rencana (sebelum
   tembok) dan 1,5xATR dari entry nyata, batas waktu pendek (M1 15
   menit, M5 60 menit, bukan 60 menit/4 jam), dan TUTUP juga saat
   candle tertutup jalur itu menembus level pembatal rencananya —
   pendek-pendek saja. Bila TP pendek itu membuat RR nyata <1,0,
   gerbang RR lama menolaknya berlabel. Sesudah lawan-pendek selesai,
   rencana searah awal yang masih bersenjata/baru lahir dari analisis
   segar berjalan seperti biasa ("balik arah lagi" = datanya muncul
   lagi, bukan tombol balik).
   PAGAR TIDAK ADA YANG DILONGGARKAN: maks 6 total, risiko baru +
   risiko SEMUA posisi terbuka (termasuk lawan-pendek, dihitung
   KOTOR — hedge tidak pernah menambah jatah) <= sisa jatah rugi
   harian 200 USC awal hari, margin, berita USD, RR, spread/ATR,
   jeda 4 SL, stop-out, satu entry per candle per jalur. Akibat
   jujurnya: lawan-pendek sering DITOLAK pagar harian bila risiko
   posisi awal sudah besar — itu pagar bekerja, bukan kerusakan.
   KEJUJURAN (juga di halaman): ini bisa mempercepat RUGI juga.
   Tambahan searah menumpuk satu arah yang mungkin memang salah;
   lawan-pendek membayar spread kedua untuk arah yang sebagian
   membatalkan buku, dan di pasar bolak-balik (whipsaw) kedua sisi
   bisa kena SL/pembatal bergantian. Belum ada sampel, belum
   terbukti membantu — peran tiap posisi (awal/tambahan/lawan-
   pendek) dicatat dan diraporkan terpisah supaya seminggu ketahuan
   membantu atau menyakiti; n<20 tetap belum vonis. */
const MAKS_LAWAN_PENDEK = 1;
const BATAS_LAWAN_PENDEK = { M1: 15 * 60000, M5: 60 * 60000 };
const TP_LAWAN_MAKS_ATR = 1.92; /* Mode 5: ikut TP lebar */ /* mode ketiga: ikut TP baru */
function labelPeranEntry(p) {
  return p === 'tambahan' ? 'tambahan searah (zona baru)'
    : p === 'lawan-pendek' ? 'lawan-pendek (hedge scalp)'
    : p === 'awal' ? 'awal' : 'sebelum 28j (tanpa label peran)';
}
const JENIS_RENCANA = ['retest', 'jebol-retest', 'momentum'];
function jenisRencanaDari(r) {
  return r && (r.jenisRencana === 'jebol-retest' || r.jenisRencana === 'momentum') ? r.jenisRencana : 'retest';
}
function labelJenisRencana(jenis, sisi) {
  if (jenis === 'momentum') return sisi === 'long' ? 'momentum candle naik' : 'momentum candle turun';
  if (jenis === 'jebol-retest') return sisi === 'long' ? 'jebol resisten lalu retest' : 'jebol support lalu retest';
  return sisi === 'long' ? 'retest support' : 'retest resisten';
}
/* RAK 28k — KESIMPULAN FLOATING TANPA HINDSIGHT (12 Des 2026 00.03
   WIB, Restu menambah: entry yang floating dan berakhir profit tarik
   kesimpulan — saat floating ada lagi posisi yang harus diambil buy
   atau sell karena terbukti benar-benar TP, timpa lot lagi posisi
   sama atau berlawanan; SL terpicu/sebaliknya terburuk, tarik lagi
   kesimpulan dan data entry lagi). Terjemahan jujurnya: TP/SL baru
   DIKETAHUI SESUDAHNYA, jadi hasil akhir TIDAK PERNAH jadi sinyal
   mundur ("seandainya tadi ditimpa" bukan strategi, itu hindsight).
   Yang dilakukan mesin: (1) perjalanan floating tiap posisi DICATAT
   saat kejadian — MFE/MAE + waktunya, dan tiap pemicu lain yang
   muncul selama posisi itu floating (jalur/sisi/jenis/hasil
   masuk-ditahan-dilewati/PnL jalan posisi itu saat itu juga);
   (2) timpa searah/lawan HANYA pemicu data saat itu juga (RAK 28j,
   tidak ada gerbang baru yang membaca masa depan atau PnL);
   (3) sesudah SL tidak ada larangan balas-dendam maupun perintah
   balas: analisis segar candle tertutup boleh mempersenjatai dan
   entry lagi HANYA bila pemicu baru benar-benar muncul, jeda 4 SL
   beruntun 2 jam + pagar harian + semua gerbang tetap; konteks
   tutup terakhir sebelum buka dicatat supaya entry-sesudah-SL bisa
   diraporkan; (4) rapor kesimpulan dari data nyata: timpa membantu
   vs menyakiti, TP/SL yang selama floating sempat ada pemicu lain,
   entry sesudah SL. Sampel kecil (n<20) = catatan, BUKAN pola, dan
   aturan tidak diubah otomatis dari rapor ini. */
/* RAK 29a — MODE VOLATILITAS (12 Des 2026). Pasangan pagar tick panik
   server.js: harga panik sekarang TERLIHAT (TP/SL tidak buta), tapi
   bot tidak membuka posisi BARU di tengah ledakan. Dua pemicu, dua-
   duanya terukur dari data jalur itu sendiri, bukan ramalan:
   (1) ATR14 kini >= 1,6x ATR khas jalurnya. Khas = MEDIAN ATR14 bergeser
       (maks 100 nilai terakhir) dari candle tertutup yang SAMA, dengan
       jendela 14 candle kini DIKELUARKAN dari pembandingnya supaya
       ledakan yang sedang dinilai tidak menaikkan khasnya sendiri.
       Kenapa 1,6x, DIKALIBRASI data biquote sungguhan forensik
       12 Des 2026 (uji/forensik-volatil-20261212/, candle awal):
       hari ekstrem 11 Des (turun ±2,95%, rentang hari $99 dari tick
       hidup 3.641,31-3.740,17) rasio ATR14/khas MAKS hanya 1,869 M1
       dan 1,800 M5 — ambang 2x yang sempat dirancang TIDAK PERNAH
       kena bahkan hari itu, karena ATR14 rata-rata 14 candle dan
       khasnya ikut naik. Ekornya: p90 1,393 M1 / 1,521 M5; >=1,6x
       hanya 11/240 candle M1 dan 12/228 M5, SEMUANYA mengelompok di
       satu episode ledakan 15.00-15.55 UTC (ATR M1 5,38 vs khas
       2,88; M5 9,67 vs 5,37). Jadi 1,6x = ekor ledakan hari ekstrem,
       bukan keramaian sesi biasa; lot tetap 0,10 + lantai SL 0,9xATR
       berarti risiko terencana saat itu ikut ±1,6x khas (M5 episode
       itu: SL lantai ±87 USC, 43% pagar harian 200 USC satu posisi).
       Satu hari kalibrasi, bukan hukum pasar: rekaman forensik yang
       lebih panjang boleh menggeser angka ini dengan bukti baru.
   (2) Spread efektif tick segar >= $1,05 = 3x lantai $0,35 bukti MT5
       Restu. Spread tiga kali yang pernah terbukti itu tanda pasar
       stres dari sumbernya sendiri, dan biaya masuk-keluar 0,1 ons
       saja sudah ±10,5 USC sebelum harga bergerak.
   Akibatnya HANYA satu: pemicu posisi baru jalur itu DITAHAN berlabel
   (rencana tetap bersenjata, butuh candle pemicu BARU sesudah mode
   lepas — pemicu basi tidak dipakai). Posisi jalan tetap dipantau
   TP/SL/pembatal/batas waktu persis semula, SL tidak dipersempit
   maupun dilebarkan, lot tidak berubah, dan semua gerbang lama
   (berita, RR, spread 0,15xATR, jatah harian, margin, jeda SL,
   maks 6, lawan-pendek) tidak dilonggarkan sehuruf pun. Sampel khas
   <20 nilai = ATR belum bisa dinilai (ditulis apa adanya, pemicu
   spread tetap jalan). Ambang spread 3x lantai belum pernah terlihat
   di tick hidup forensik (spread biquote maks $0,140 pada rekaman
   awal, lompatan tengah antar-tick maks ±$0,75) — itu pagar untuk
   keadaan yang belum terekam, ditulis apa adanya. */
const AMBANG_RASIO_ATR_VOLATIL = 2.2; /* brutal gaya video: entry tetap di volatil moderat, ledakan ekstrem tetap ditahan */ /* kalibrasi forensik 12 Des 2026, lihat atas */
const AMBANG_SPREAD_VOLATIL = Math.round(3 * LANTAI_SPREAD * 100) / 100; /* $1,05 */
const SAMPEL_KHAS_MIN = 20;
const SAMPEL_KHAS_MAKS = 100;
/* RAK 29b — JAM PASAR + HARGA BASI TIDAK MASUK (12 Des 2026, PAKET 2,
   pasangan cache sadar batas tutup server.js). Sebelumnya bot tidak
   tahu pasar tutup sama sekali: akhir pekan/jeda harian ia hanya
   kebetulan tidak entry karena candle baru tidak datang, restart di
   hari Sabtu bisa mempersenjatai rencana dari candle Jumat, dan
   gerbang kesegarannya longgar (tick <=30 dtk, pemicu telat baru
   ditolak sesudah 2 candle penuh = M1 2 menit, M5 10 menit).
   JADWAL UMUM emas spot/CFD yang dipakai, dari dokumentasi yang
   diperiksa 12 Des 2026: Minggu 18.00 - Jumat 17.00 waktu New York
   (America/New_York), jeda harian Senin-Kamis 17.00-18.00 New York.
   Persis jadwal CME Globex emas GC (Minggu 17.00 CT - Jumat 16.00
   CT, jeda 60 menit mulai 16.00 CT) dan konvensi XAUUSD broker
   umum. Jam dihitung di zona America/New_York lewat Intl, jadi DST
   AS ikut sendiri: musim dingin (EST) tutup Jumat 22.00 UTC =
   Sabtu 05.00 WIB, buka Minggu 23.00 UTC = Senin 06.00 WIB, jeda
   harian 05.00-06.00 WIB; musim panas (EDT) semuanya 1 jam lebih
   awal (Sabtu 04.00 / Senin 05.00 / jeda 04.00-05.00 WIB).
   BATAS JUJUR JADWAL: jadwal persis XAUUSD cent MT5 PrimeXBT Restu
   BELUM terbukti dari MT5-nya (spesifikasi instrumen di HP-nya yang
   memvonis; PrimeXBT juga punya instrumen GOLD 24/7 TERPISAH di
   PXTrader 2.0 sejak Jul 2026, bukan cent MT5 ini, dan data bot
   biquote spot biasa). Hari libur/penutupan awal (Natal, Tahun
   Baru, Thanksgiving) TIDAK ada di jadwal ini — yang menangkapnya
   gerbang kesegaran di bawah: pasar libur tidak mencetak tick dan
   candle segar, jadi entry tetap tertahan berlabel umur persisnya.
   BUKTI HIDUP MENGALAHKAN JADWAL, tapi buktinya harus dua-duanya:
   tick segar SAJA tidak cukup (feed bisa mengulang kutipan beku
   akhir pekan dengan jam terima yang selalu baru), candle segar
   saja juga tidak (harga masuknya basi). Jadwal tutup + candle
   pemicu yang barusan tutup dalam ambang jalurnya + tick dalam
   ambang jalurnya DAN candle itu mulai sesudah jam tutup jadwal (candle
   terakhir yang tutup persis di batas jeda/akhir pekan + tick
   terakhir yang masih segar BUKAN bukti — itu ekor sesi biasa)
   = pasar sungguhan sedang mencetak (broker buka lebih awal atau
   tutup lebih lambat, jadwal kita yang meleset) — entry jalan dengan
   gerbang biasa dan dicatat berlabel "jadwal dikalahkan bukti
   hidup", tidak buta dan tidak diam-diam.
   AMBANG SEGAR ENTRY per jalur, terukur rekaman forensik 12 Des 2026
   (uji/forensik-volatil-20261212/): 737 tick hidup dalam 336 dtk,
   celah antar-tick maks 1.644 ms; tickVolume candle tersepi yang
   terekam pun 335/5 menit (21.55 UTC) = ±1 tick/detik. Tick lebih
   tua dari 10 dtk (M1) / 15 dtk (M5, ATR-nya ±2x M1) bukan lagi
   harga yang boleh dibayar, itu feed tersendat. Candle pemicu:
   cache RAK 29b mengantar candle tertutup ±2-8 dtk sesudah batas
   pada latensi terekam (jeda sumber 1,5 + evaluasi <=2 + latensi
   median 1,3/p90 4,4 dtk), jadi M1 30 dtk = setengah candle dan
   ±4x p90 — lebih tua dari itu pemicunya sudah lewat separuh candle
   berikutnya; M5 90 dtk = 30% candle-nya. Ambang ini MENAHAN
   berlabel umur persis (rencana tetap bersenjata, butuh pemicu
   BARU), bukan membunuh rencana seperti gerbang lama. Posisi jalan
   TIDAK disentuh: TP/SL/pembatal/batas waktu tetap dari tick yang
   ada (pagar tick pantau 30 dtk semula), termasuk gap buka pasar
   apa adanya. Rencana baru juga tidak dipersenjatai dari candle
   basi: candle tertutup terakhir wajib berumur <= 1 langkah +
   ambang candle jalurnya (restart Sabtu dari candle Jumat = nol
   rencana karangan; tengah sesi candle terakhir memang selalu
   berumur <1 langkah + jeda cache). */
const AMBANG_SEGAR_ENTRY = {
  M1: { tickMs: 10000, candleMs: 30000 },
  M5: { tickMs: 15000, candleMs: 90000 },
};
const BUKTI_HIDUP_TICK_MS = 10000; /* tick segar untuk label keadaan pasar (ambang M1) */
const DEFINISI_JAM_PASAR = 'Jadwal umum emas spot/CFD: Minggu 18.00 – Jumat 17.00 waktu New York, jeda harian Senin–Kamis 17.00–18.00 New York (sama dengan CME Globex emas GC; DST AS dihitung otomatis, jadi jam WIB-nya bergeser 1 jam antara musim dingin dan panas).';
const CATATAN_JAM_PRIMEXBT = 'Jadwal persis XAUUSD cent MT5 PrimeXBT Restu belum terbukti dari MT5-nya — spesifikasi instrumen di HP Restu yang memvonis. PrimeXBT juga punya instrumen GOLD 24/7 terpisah di PXTrader 2.0, bukan cent MT5 ini; data bot biquote spot biasa. Hari libur tidak ada di jadwal ini: yang menangkapnya gerbang kesegaran tick + candle.';
const FMT_NEW_YORK = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York',
  weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
function bagianNewYork(now) {
  const o = {};
  FMT_NEW_YORK.formatToParts(new Date(now)).forEach((x) => { o[x.type] = x.value; });
  const hari = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(o.weekday);
  const jam = Number(o.hour) % 24, menit = Number(o.minute), detik = Number(o.second);
  return { hari, jam, menit, detik, menitHari: jam * 60 + menit,
    tahun: Number(o.year), bulan: Number(o.month), tanggal: Number(o.day),
    /* Jam dinding New York sebagai epoch UTC semu, untuk aritmetika
       jadwal; selisihnya ke jam sungguhan = offset zona saat itu. */
    dinding: Date.UTC(Number(o.year), Number(o.month) - 1, Number(o.day), jam, menit, detik) };
}
function offsetNewYork(now) { return bagianNewYork(now).dinding - Math.floor(now / 1000) * 1000; }
/* Jam dinding New York -> jam sungguhan, offset diulang supaya
   peralihan DST di antara sekarang dan sasarannya ikut benar. */
function dariDindingNewYork(dinding, acuan) {
  let nyata = dinding - offsetNewYork(acuan);
  for (let i = 0; i < 3; i++) nyata = dinding - offsetNewYork(nyata);
  return nyata;
}
function jadwalPasarEmas(now) {
  const b = bagianNewYork(now);
  const m = b.menitHari;
  let buka, jenis;
  if (b.hari === 0) { buka = m >= 18 * 60; jenis = buka ? 'buka' : 'akhir pekan'; }
  else if (b.hari >= 1 && b.hari <= 4) { buka = !(m >= 17 * 60 && m < 18 * 60); jenis = buka ? 'buka' : 'jeda harian'; }
  else if (b.hari === 5) { buka = m < 17 * 60; jenis = buka ? 'buka' : 'akhir pekan'; }
  else { buka = false; jenis = 'akhir pekan'; }
  /* Peralihan berikutnya dari daftar batas jadwal itu sendiri
     (Minggu 18.00, Senin-Kamis 17.00+18.00, Jumat 17.00 New York),
     bukan memindai menit demi menit. */
  const batas = [];
  for (let d = -4; d <= 6; d++) { /* -4: Minggu pagi batas tutupnya Jumat */
    const hariDinding = Date.UTC(b.tahun, b.bulan - 1, b.tanggal + d);
    const wd = new Date(hariDinding).getUTCDay();
    (wd === 0 ? [18] : wd >= 1 && wd <= 4 ? [17, 18] : wd === 5 ? [17] : [])
      .forEach((h) => batas.push(hariDinding + h * 3600000));
  }
  const berikutDinding = batas.filter((x) => x > b.dinding).sort((x, y) => x - y)[0];
  const berubahAt = berikutDinding == null ? null : dariDindingNewYork(berikutDinding, now);
  const sebelumDinding = batas.filter((x) => x <= b.dinding).sort((x, y) => y - x)[0];
  const sejakAt = sebelumDinding == null ? null : dariDindingNewYork(sebelumDinding, now);
  const namaHari = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'][b.hari];
  const jamNy = String(b.jam).padStart(2, '0') + '.' + String(b.menit).padStart(2, '0');
  return { buka, jenis, jamNewYork: namaHari + ' ' + jamNy + ' New York',
    sejakAt, berubahAt, berubahJadi: buka ? 'tutup' : 'buka', berubahWib: berubahAt == null ? null : jamWib(berubahAt),
    sebab: buka ? 'di dalam jam pasar umum (Minggu 18.00 – Jumat 17.00 New York, di luar jeda harian 17.00–18.00)'
      : jenis === 'jeda harian' ? 'jeda harian 17.00–18.00 New York'
      : 'akhir pekan (Jumat 17.00 – Minggu 18.00 New York)' };
}
function umurTeks(ms) {
  if (ms == null || !Number.isFinite(ms)) return 'tidak diketahui';
  const dtk = ms / 1000;
  if (Math.abs(dtk) < 120) return f2(dtk) + ' dtk';
  if (Math.abs(dtk) < 7200) return f2(dtk / 60) + ' menit';
  return f2(dtk / 3600) + ' jam';
}
/* Vonis kesegaran satu pemicu: null ditahan = boleh ke gerbang biasa.
   Urutan label: pasar tutup dulu (sebab utamanya), baru candle basi,
   baru tick basi — umur persisnya selalu ikut. */
function gerbangSegarEntry(tf, candle, now, t) {
  const ambang = AMBANG_SEGAR_ENTRY[tf] || AMBANG_SEGAR_ENTRY.M1;
  const umurCandleMs = candle && Number.isFinite(candle.t) ? now - (candle.t + JALUR[tf].langkah) : null;
  const umurTickMs = t && Number.isFinite(t.umurMs) ? t.umurMs : null;
  const candleSegar = umurCandleMs != null && umurCandleMs >= -5000 && umurCandleMs <= ambang.candleMs;
  const tickSegarEntry = umurTickMs != null && umurTickMs >= -5000 && umurTickMs <= ambang.tickMs;
  const pasar = jadwalPasarEmas(now);
  const dasar = { pasar, umurCandleMs, umurTickMs, candleSegar, tickSegarEntry,
    ambangCandleMs: ambang.candleMs, ambangTickMs: ambang.tickMs, dikalahkanJadwal: false, ditahan: null };
  /* Candle bukti wajib MULAI sesudah jam tutup jadwal: candle
     terakhir sesi biasa yang tutup persis di batas + tick terakhir
     yang masih segar adalah ekor sesi, bukan pasar yang jalan. */
  const candleBuktiHidup = candleSegar && pasar.sejakAt != null && candle && candle.t >= pasar.sejakAt;
  dasar.candleBuktiHidup = !!candleBuktiHidup;
  if (!pasar.buka && !(candleBuktiHidup && tickSegarEntry)) {
    dasar.ditahan = 'ditahan pasar tutup (' + pasar.jenis + ') — ' + pasar.sebab + '; sekarang ' + pasar.jamNewYork
      + (pasar.berubahWib ? ', buka lagi ' + pasar.berubahWib + ' menurut jadwal umum' : '')
      + '. Bukti hidup tidak cukup untuk mengalahkan jadwal: candle pemicu berumur ' + umurTeks(umurCandleMs)
      + ' sesudah tutupnya (ambang ' + tf + ' ' + umurTeks(ambang.candleMs) + '), tick berumur ' + umurTeks(umurTickMs)
      + ' (ambang ' + umurTeks(ambang.tickMs) + ') — dua-duanya wajib segar dan candle-nya wajib mulai sesudah jam tutup jadwal; tick segar sendirian bisa kutipan beku yang diulang feed, candle terakhir sesi biasa cuma ekor sesi';
    return dasar;
  }
  if (!pasar.buka) dasar.dikalahkanJadwal = true; /* candle + tick segar: pasar sungguhan mencetak */
  if (!candleSegar) {
    dasar.ditahan = 'ditahan candle basi — candle pemicu ' + tf + ' ketahuan ' + umurTeks(umurCandleMs)
      + ' sesudah tutupnya (ambang ' + umurTeks(ambang.candleMs) + '); harga entry jujurnya sudah lewat, pemicu lama tidak dipakai';
    return dasar;
  }
  if (!tickSegarEntry) {
    dasar.ditahan = 'ditahan tick basi — tick terakhir berumur ' + umurTeks(umurTickMs)
      + ' (ambang entry ' + tf + ' ' + umurTeks(ambang.tickMs) + '; rekaman tick hidup celahnya maks 1,6 dtk, jadi setua ini feed tersendat atau pasar diam). Entry tidak dikarang dari harga lama';
    return dasar;
  }
  return dasar;
}
/* RAK 29c — UJI BEBAN + RENCANA MUSTAHIL MASUK (12 Des 2026, PAKET 3).
   Uji beban logika bot sungguhan (uji-beban-29c.js: 1.452 tick +
   candle semalam NYATA forensik, sisanya sintetis berlabel) membuktikan
   empat yang rusak, dan hanya itu yang diperbaiki paket ini:
   (1) TEMUAN FORENSIK #3. Vonis dari kode, bukan tebakan: gerbang
       spread cobaEntry menilai t.spread > 0,15 x r.atr, dan r.atr
       adalah ATR yang DIBEKUKAN rencanaDari saat rencana dibuat —
       bukan ATR kini. Spread efektif model cent tidak pernah di bawah
       lantai bukti MT5 $0,35, jadi rencana ber-ATR beku < $0,35/0,15
       = 2,333 MUSTAHIL masuk selamanya, bukan "belum bisa" (31/153
       rencana M1 malam forensik; halaman menampilkannya bersenjata).
       Lebih buruk: rencana mustahil itu MEMBLOKIR zona yang sama
       dipersenjatai ulang saat ATR pulih (zonaSama) sampai ia
       kedaluwarsa/gugur. Rancangan: kandidat layak yang mustahil
       TIDAK dipersenjatai, tetapi berjejak penuh — corong
       mustahilSpread (total + per jenis), satu sinyal per EPISODE
       ATR-rendah per jalur (bukan banjir per candle yang mengusir
       sinyal lain dari pagar 600), dan label gerbangSpread di
       analisis/halaman dengan angka ATR vs ambang. Rencana warisan
       yang sudah bersenjata mustahil dilabeli di laporan apa adanya
       dan digugurkan berlabel pada evaluasi pertama. Gerbang spread
       0,15xATR dan lantai $0,35 TIDAK dilonggarkan sehuruf pun —
       ekspresi ambangnya satu fungsi ini, dipakai gerbang DAN label,
       supaya tidak pernah bisa meleset satu sama lain. Hanya model
       cent: putaran lama yang menunggu migrasi selesai dengan spread
       mentahnya sendiri.
   (2) Candle OHLC rusak lolos: hitungAnalisis dulu hanya menyaring
       bukan-angka/belum tutup, jadi candle nol menggelembungkan ATR
       ke 273,6 dan candle high<low TERBUKTI melahirkan entry.
       Sekarang OHLC wajib sah (500-20.000 sama pagar tick server,
       high >= buka/tutup/low, low <= buka/tutup); yang dibuang
       DIHITUNG berlabel (dataDibuang), lubang waktu tidak ditambal,
       dobel persis satu, urutan acak diurutkan, masa depan/belum
       tutup tetap di luar. Rentang lebar yang OHLC-nya sah TIDAK
       dibuang dengan ambang karangan — mode volatilitas 29a yang
       menahan entry-nya.
   (3) Tick spike di antara poll 250 ms hilang: pantauTick membaca
       tick TERAKHIR saja, jadi SL yang kena lalu kembali dalam
       <250 ms tidak pernah terlihat. Server kini memanggil
       bot.tickBaru() pada TIAP tick yang lolos pagar 29a
       (pendengarTickDiterima di server.js); interval 250 ms tetap
       sebagai jaring batas-waktu/restart. Terukur uji banjir
       60.000 tick: jauh di bawah 1 ms/tick walau 6 posisi + 1.000
       tertutup, jadi tidak ada alasan melewatkan tick.
   (4) Stop-out gap raksasa mencatat gapDariLevel null. Kini tutup
       apa pun yang tick-nya sudah melewati TP/SL mencatat gap dari
       level yang terlewati itu; ekuitas negatif tetap apa adanya
       berlabel modal habis, tidak dipotong rapi ke $0.
   Yang TERBUKTI SEHAT dan tidak disentuh: gap TP/SL keluar di tick
   pertama sesudah gap (pagar harian boleh tertembus satu tick,
   tercatat utuh), jeda 4 SL dari 6 SL setick, putus-nyambung
   berlabel basi, restart/warisan, dobel nol. Strategi, lot 0,10,
   maks 6, pagar 200 USC, RR, berita, volatilitas 29a, jam
   pasar/kesegaran 29b, lawan-pendek utuh. Kertas saja. */
const FRAKSI_SPREAD_ATR = 0.15;             /* gerbang spread lama, tidak berubah */
const ATR_MIN_SPREAD = LANTAI_SPREAD / FRAKSI_SPREAD_ATR; /* 2,333... */
function mustahilMasukSpread(atr) {
  return !(Number.isFinite(atr) && LANTAI_SPREAD <= FRAKSI_SPREAD_ATR * atr);
}
function sebabMustahilSpread(atr) {
  return 'mustahil masuk — ATR beku rencana ' + f2(atr) + ' < ' + f2(ATR_MIN_SPREAD)
    + ' (lantai spread bukti MT5 $0,35 / 0,15): gerbang spread 0,15×ATR = '
    + f2(FRAKSI_SPREAD_ATR * atr) + ' tidak akan pernah lolos spread efektif minimal $0,35,'
    + ' dan ATR rencana tidak berubah sesudah dibuat. Gerbang tidak dilonggarkan';
}
const MAKS_TERTUTUP = 1000;
const MAKS_SINYAL = 600;

/* ---------- util murni ---------- */
function bulat(x, n) { if (!Number.isFinite(x)) return null; const k = 10 ** (n == null ? 4 : n); return Math.round(x * k) / k; }
function median(a) {
  if (!a.length) return 0;
  const s = a.slice().sort((x, y) => x - y); const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
function tanggalWib(t) {
  return new Date(t).toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' }); /* YYYY-MM-DD */
}
function jamWib(t) {
  return t == null ? '—' : new Date(t).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) + ' WIB';
}
/* Aturan sesi persis RAK 06b index.html: Asia 06–15, London 15–24,
   New York 20–05 WIB. Tumpang tindih dinamai terus terang. */
function sesiWib(t) {
  const h = +new Date(t).toLocaleString('en-GB', { timeZone: 'Asia/Jakarta', hour: '2-digit', hour12: false }) % 24;
  const hidup = [];
  if (h >= 6 && h < 15) hidup.push('Asia');
  if (h >= 15 && h < 24) hidup.push('London');
  if (h >= 20 || h < 5) hidup.push('New York');
  if (!hidup.length) return 'antar sesi';
  return hidup.length > 1 ? 'tumpang tindih ' + hidup.join(' + ') : hidup[0];
}
function emaArr(arr, period) {
  const k = 2 / (period + 1); let prev = null, out = null;
  arr.forEach((c, i) => { prev = prev == null ? c.c : c.c * k + prev * (1 - k); if (i + 1 >= period) out = prev; });
  return out;
}
function atrArr(arr) {
  if (arr.length < 15) return null; let sum = 0;
  for (let i = arr.length - 14; i < arr.length; i++) {
    const c = arr[i], pc = arr[i - 1].c;
    sum += Math.max(c.h - c.l, Math.abs(c.h - pc), Math.abs(c.l - pc));
  }
  return sum / 14;
}
function rsiArr(arr) {
  if (arr.length < 15) return null; let g = 0, l = 0;
  for (let i = arr.length - 14; i < arr.length; i++) { const d = arr[i].c - arr[i - 1].c; if (d > 0) g += d; else l -= d; }
  return l === 0 ? 100 : 100 - 100 / (1 + g / l);
}
/* Derau sumbu: median dari rata-rata dua sumbu per candle, 50 candle
   tertutup terakhir. Ini ukuran "seberapa jauh sumbu biasa menyapu"
   yang terukur dari data sendiri, bukan angka karangan. */
function derauSumbu(arr) {
  return median(arr.slice(-50).map((c) => ((c.h - Math.max(c.o, c.c)) + (Math.min(c.o, c.c) - c.l)) / 2));
}
function klaster(titik, data, atr, bawah) {
  const urut = titik.slice().sort((a, b) => a.p - b.p), hasil = [];
  urut.forEach((x) => {
    const k = hasil[hasil.length - 1];
    if (k && x.p - k.atas <= 0.35 * atr) { k.titik.push(x); k.atas = Math.max(k.atas, x.p); k.bawah = Math.min(k.bawah, x.p); }
    else hasil.push({ titik: [x], bawah: x.p, atas: x.p });
  });
  hasil.forEach((k) => {
    k.p = k.titik.reduce((a, x) => a + x.p, 0) / k.titik.length;
    k.t = k.titik[k.titik.length - 1].t;
    k.prom = Math.max.apply(null, k.titik.map((x) => x.prom || 0));
    let n = 0, terakhir = -99;
    data.forEach((c, i) => {
      const kena = bawah ? (c.l <= k.atas + 0.2 * atr && c.l >= k.bawah - 0.35 * atr)
        : (c.h >= k.bawah - 0.2 * atr && c.h <= k.atas + 0.35 * atr);
      if (kena && i - terakhir >= 3) { n++; terakhir = i; }
    });
    k.sentuh = Math.max(n, k.titik.length);
    k.zona = { a: k.bawah - 0.08 * atr, b: k.atas + 0.08 * atr };
    if (k.zona.b - k.zona.a > 0.6 * atr) { const m = (k.zona.a + k.zona.b) / 2; k.zona = { a: m - 0.3 * atr, b: m + 0.3 * atr }; }
  });
  return hasil;
}
const f2 = (x) => (x == null || !Number.isFinite(x) ? '—' : Number(x).toFixed(2).replace('.', ','));
function onsDariLotCent(lot) { return lot * ONS_PER_LOT_CENT; }
/* PnL harga murni (tanpa komisi/selisih): fungsi yang sama menutup
   posisi bot dan meniru baris riwayat MT5 Restu di uji. */
function pnlHarga(sisi, entry, keluar, ons) {
  return (sisi === 'long' || sisi === 'buy' ? keluar - entry : entry - keluar) * ons;
}
/* Spread efektif jujur PrimeXBT dari tick biquote: MAKS(mentah, lantai
   bukti $0,35). Lantai menang = bid/ask dilebarkan SIMETRIS dari mid
   hitungan (bid+ask)/2, harga tengah biquote tidak digeser. Mentah
   lebih lebar = bid/ask asli apa adanya. */
function spreadEfektif(bid, ask) {
  const mid = (bid + ask) / 2, mentah = Math.round((ask - bid) * 1e6) / 1e6; /* debu float: 3698,13-3697,78 harus 0,35 persis */
  const lantaiDipakai = mentah < LANTAI_SPREAD;
  const spread = lantaiDipakai ? LANTAI_SPREAD : mentah;
  return { bid: lantaiDipakai ? mid - spread / 2 : bid,
    ask: lantaiDipakai ? mid + spread / 2 : ask, mid, spread,
    bidMentah: bid, askMentah: ask, spreadMentah: mentah, lantaiDipakai };
}

/* RAK 29a: ATR14 yang berakhir di candle indeks e (14 true range,
   rumus persis atrArr). */
function atrPada(arr, e) {
  if (e < 14 || e >= arr.length) return null; let sum = 0;
  for (let i = e - 13; i <= e; i++) {
    const c = arr[i], pc = arr[i - 1].c;
    sum += Math.max(c.h - c.l, Math.abs(c.h - pc), Math.abs(c.l - pc));
  }
  return sum / 14;
}
/* RAK 29a: ATR kini vs khas jalurnya dari candle tertutup yang sama.
   Khas = median maks 100 ATR14 bergeser terakhir yang jendelanya
   berakhir SEBELUM 14 candle kini mulai, jadi ledakan kini tidak
   ikut menaikkan pembandingnya. */
function ukurVolatilitas(data) {
  const n = data.length, atrKini = atrPada(data, n - 1);
  const akhirKhas = n - 15; /* candle kini = n-14..n-1 */
  const nilai = [];
  for (let e = Math.max(14, akhirKhas - SAMPEL_KHAS_MAKS + 1); e <= akhirKhas; e++) {
    const v = atrPada(data, e); if (v != null && v > 0) nilai.push(v);
  }
  const atrKhas = nilai.length >= SAMPEL_KHAS_MIN ? median(nilai) : null;
  return { atrKini: bulat(atrKini, 4), atrKhas: atrKhas == null ? null : bulat(atrKhas, 4),
    rasio: atrKini != null && atrKhas > 0 ? bulat(atrKini / atrKhas, 3) : null,
    sampelKhas: nilai.length, candleDinilai: n,
    catatanKhas: atrKhas == null
      ? 'ATR khas belum bisa dinilai: baru ' + nilai.length + '/' + SAMPEL_KHAS_MIN + ' nilai ATR14 pembanding dari ' + n + ' candle tertutup'
      : 'khas = median ' + nilai.length + ' ATR14 bergeser sebelum 14 candle kini' };
}
/* RAK 29a: vonis mode volatilitas satu jalur dari ukuran ATR-nya +
   tick efektif yang sama yang dinilai gerbang entry. Tick tidak segar
   = spread tidak dinilai (gerbang tick-segar lama tetap menahan entry
   sendiri); ATR khas belum ada = hanya pemicu spread yang jalan. */
function modeVolatilitasDari(vol, t) {
  const rasio = vol ? vol.rasio : null;
  const atrMelonjak = rasio != null && rasio >= AMBANG_RASIO_ATR_VOLATIL;
  const spread = t && t.segar && Number.isFinite(t.spread) ? t.spread : null;
  const spreadSangatLebar = spread != null && spread >= AMBANG_SPREAD_VOLATIL - 1e-9;
  const sebab = [];
  if (atrMelonjak) sebab.push('ATR14 kini ' + f2(vol.atrKini) + ' = ' + f2(rasio) + '× ATR khas jalurnya '
    + f2(vol.atrKhas) + ' (ambang ' + f2(AMBANG_RASIO_ATR_VOLATIL) + '×, ' + vol.catatanKhas
    + '; lot tetap 0,10 + lantai SL 0,9×ATR berarti risiko terencana ikut ±' + f2(rasio) + '× khas)');
  if (spreadSangatLebar) sebab.push('spread efektif $' + f2(spread) + ' ≥ $' + f2(AMBANG_SPREAD_VOLATIL)
    + ' (3× lantai $0,35 bukti MT5' + (t.spreadMentah != null ? ', biquote mentah $' + f2(t.spreadMentah) : '')
    + (t.kualitas && t.kualitas !== 'normal' ? ', tick berlabel ' + t.kualitas : '') + ')');
  return { aktif: sebab.length > 0, atrMelonjak, spreadSangatLebar,
    atrKini: vol ? vol.atrKini : null, atrKhas: vol ? vol.atrKhas : null, rasio,
    sampelKhas: vol ? vol.sampelKhas : 0, catatanKhas: vol ? vol.catatanKhas : 'jalur belum dievaluasi',
    ambangRasio: AMBANG_RASIO_ATR_VOLATIL,
    spreadEfektif: spread == null ? null : bulat(spread, 4), ambangSpread: AMBANG_SPREAD_VOLATIL,
    sebab: sebab.length ? sebab.join('; ') : null };
}

/* Analisis satu jalur dari candle (yang terbuka dibuang di sini juga,
   berjaga-jaga walau pemanggil sudah menyaring). spread boleh null:
   buffer lalu hanya dari ATR/sumbu dan itu ditulis di dasarnya. */
function hitungAnalisis(bars, tf, now, spread) {
  const step = (JALUR[tf] || JALUR.M1).langkah;
  const terlihat = new Map();
  /* RAK 29c: OHLC wajib sah, bukan hanya angka. Rusak = bukan angka,
     di luar rentang wajar XAUUSD yang sama dengan pagar tick server
     (500-20.000), atau high/low yang mustahil terhadap buka/tutup.
     Candle rusak pada t yang sama tidak menimpa yang sah (disaring
     sebelum peta); dobel sah = yang terakhir dari sumber, dihitung.
     Belum tutup/masa depan bukan "rusak", dihitung terpisah. */
  const dataDibuang = { rusak: 0, dobel: 0, belumTutup: 0 };
  (Array.isArray(bars) ? bars : []).forEach((c) => {
    if (!c || ![c.t, c.o, c.h, c.l, c.c].every(Number.isFinite)
        || [c.o, c.h, c.l, c.c].some((x) => x < 500 || x > 20000)
        || c.h < Math.max(c.o, c.c, c.l) || c.l > Math.min(c.o, c.c)) { dataDibuang.rusak++; return; }
    if (c.open || c.t + step > now) { dataDibuang.belumTutup++; return; }
    if (terlihat.has(c.t)) dataDibuang.dobel++;
    terlihat.set(c.t, c);
  });
  const tutup = [...terlihat.values()].sort((a, b) => a.t - b.t);
  if (tutup.length < 30) return { tf, galat: 'Candle tertutup ' + tf + ' baru ' + tutup.length + '/30. Menunggu data asli cukup, tidak dikarang.', jumlah: tutup.length, dataDibuang };
  const data = tutup.slice(-180), atr = atrArr(data);
  if (atr == null || !(atr > 0)) return { tf, galat: 'ATR14 belum bisa dihitung dari candle tertutup ini.', jumlah: data.length };
  const akhir = data[data.length - 1], price = akhir.c;
  const derau = derauSumbu(data);
  const spr = Number.isFinite(spread) && spread >= 0 ? spread : null;
  function swing(leb) {
    const H = [], L = [];
    for (let i = leb; i < data.length - leb; i++) {
      const c = data[i]; let hi = true, lo = true, minL = 1e18, maxH = -1e18;
      for (let j = i - leb; j <= i + leb; j++) {
        if (j === i) continue;
        if (data[j].h > c.h) hi = false; if (data[j].l < c.l) lo = false;
        minL = Math.min(minL, data[j].l); maxH = Math.max(maxH, data[j].h);
      }
      if (hi && c.h > data[i - 1].h && c.h - minL >= 0.3 * atr) H.push({ p: c.h, t: c.t, i, prom: c.h - minL });
      if (lo && c.l < data[i - 1].l && maxH - c.l >= 0.3 * atr) L.push({ p: c.l, t: c.t, i, prom: maxH - c.l });
    }
    return { H, L };
  }
  const sw = swing(3);
  if (sw.H.length < 2 || sw.L.length < 2) { const s2 = swing(2); if (sw.H.length < 2) sw.H = s2.H; if (sw.L.length < 2) sw.L = s2.L; }
  const sups = klaster(sw.L, data, atr, true), ress = klaster(sw.H, data, atr, false);
  const sup = sups.filter((x) => x.zona.b < price + 0.3 * atr).sort((a, b) => b.p - a.p)[0] || null;
  const res = ress.filter((x) => x.zona.a > price - 0.3 * atr).sort((a, b) => a.p - b.p)[0] || null;
  const e9 = emaArr(data, 9), e21 = emaArr(data, 21), rsi = rsiArr(data);
  const h2 = sw.H.slice(-2), l2 = sw.L.slice(-2); let struktur = 'campuran / sideways', skor = 0;
  if (h2.length === 2 && l2.length === 2 && h2[1].p > h2[0].p && l2[1].p > l2[0].p) { struktur = 'puncak dan lembah menaik'; skor += 2; }
  else if (h2.length === 2 && l2.length === 2 && h2[1].p < h2[0].p && l2[1].p < l2[0].p) { struktur = 'puncak dan lembah menurun'; skor -= 2; }
  if (e9 != null && e21 != null && Math.abs(e9 - e21) > 0.05 * atr) skor += e9 > e21 ? 1 : -1;
  if (e21 != null && Math.abs(price - e21) > 0.1 * atr) skor += price > e21 ? 1 : -1;
  const besar = [];
  for (let b = 0; b + 5 <= data.length; b += 5) {
    const g = data.slice(b, b + 5);
    besar.push({ t: g[0].t, o: g[0].o, h: Math.max(...g.map((c) => c.h)), l: Math.min(...g.map((c) => c.l)), c: g[4].c });
  }
  let htf = null;
  if (besar.length >= 22) {
    const be9 = emaArr(besar, 9), be21 = emaArr(besar, 21);
    htf = { n: besar.length, e9: be9, e21: be21, naik: be9 > be21 && price > be21, turun: be9 < be21 && price < be21 };
    skor += htf.naik ? 1 : htf.turun ? -1 : 0;
  }
  const diTengah = !!(sup && res && res.p > sup.p && price > sup.p + 0.3 * (res.p - sup.p) && price < sup.p + 0.7 * (res.p - sup.p));

  /* RAK 28g: satu pembuat skenario untuk retest DAN jebol-lalu-retest,
     zona terdekat maupun kedua — rumus entry/SL/TP/RR/gerbangnya
     PERSIS sama, tidak ada salinan rumus yang bisa meleset. Jebol
     long: zona penawaran yang ditembus tutup, entry tepi atasnya
     (retest dari atas), SL di bawah zona + buffer yang sama, TP
     sebelum tembok penawaran berikutnya. */
  function buatSkenario(sisi, zonaPilihan, lawanPilihan, jenis, buktiJebol) {
    const long = sisi === 'long';
    const jenisRencana = jenis === 'jebol-retest' ? 'jebol-retest' : 'retest';
    const zona = zonaPilihan !== undefined ? zonaPilihan : (long ? sup : res);
    const lawan = lawanPilihan !== undefined ? lawanPilihan : (long ? res : sup);
    const labelJenis = labelJenisRencana(jenisRencana, sisi);
    const nama = jenisRencana === 'jebol-retest'
      ? (long ? 'Skenario long jebol resisten lalu retest' : 'Skenario short jebol support lalu retest')
      : (long ? 'Skenario long di support' : 'Skenario short pendek di resisten');
    if (!zona) return { sisi, nama, jenisRencana, labelJenis, ada: false, layak: false, entry: null, tp: null, sl: null, rr: null,
      status: 'TIDAK LAYAK — TANPA ZONA',
      alasanStatus: 'Tidak ada zona ' + (long ? 'permintaan (support swing) di bawah' : 'penawaran (resisten swing) di atas') + ' harga pada ' + data.length + ' candle tertutup ini, jadi level sisi ini tidak dikarang dari ATR saja.' };
    const bufSL = Math.max(0.1 * atr, spr == null ? 0 : 1.2 * spr, 0.5 * derau); /* brutal 14 Des: buffer dirapatkan */
    const bufSLNama = bufSL === 0.5 * derau && 0.5 * derau >= 0.1 * atr && (spr == null || 0.5 * derau >= 1.2 * spr) ? '0,5×derau sumbu median 50 candle (' + f2(0.5 * derau) + ')'
      : (spr != null && 1.2 * spr >= 0.1 * atr ? '1,2×spread efektif (' + f2(spr) + ')' : '0,1×ATR');
    const jarakTembok = Math.max(0.1 * atr, spr == null ? 0 : 2 * spr);
    let entry, slStruktur, tp, dasarEntry, dasarTP, tembokTeruji = false;
    if (long) {
      entry = zona.zona.b;
      dasarEntry = jenisRencana === 'jebol-retest'
        ? 'tepi atas zona penawaran yang SUDAH dijebol candle tertutup ' + f2(buktiJebol.c) + ' (buffer ' + f2(buktiJebol.buffer) + ' = maks(0,1×ATR, spread efektif); zona ' + zona.sentuh + ' sentuhan berbalik jadi permintaan), retest dari atas, bukan harga live'
        : 'tepi atas zona permintaan terklaster (' + zona.sentuh + ' sentuhan), bukan harga live';
      slStruktur = zona.zona.a - bufSL;
      if (lawan) { tp = lawan.zona.a - jarakTembok; tembokTeruji = true;
        dasarTP = 'SEBELUM tembok penawaran ' + f2(lawan.zona.a) + '–' + f2(lawan.zona.b) + ' (' + lawan.sentuh + ' sentuhan), dikurangi maks(0,1×ATR, 2×spread) = ' + f2(jarakTembok); }
    } else {
      entry = zona.zona.a;
      dasarEntry = jenisRencana === 'jebol-retest'
        ? 'tepi bawah zona permintaan yang SUDAH dijebol candle tertutup ' + f2(buktiJebol.c) + ' (buffer ' + f2(buktiJebol.buffer) + ' = maks(0,1×ATR, spread efektif); zona ' + zona.sentuh + ' sentuhan berbalik jadi penawaran), retest dari bawah, bukan harga live'
        : 'tepi bawah zona penawaran terklaster (' + zona.sentuh + ' sentuhan), bukan harga live';
      slStruktur = zona.zona.b + bufSL;
      if (lawan) { tp = lawan.zona.b + jarakTembok; tembokTeruji = true;
        dasarTP = 'SEBELUM tembok permintaan ' + f2(lawan.zona.a) + '–' + f2(lawan.zona.b) + ' (' + lawan.sentuh + ' sentuhan), ditambah maks(0,1×ATR, 2×spread) = ' + f2(jarakTembok); }
    }
    /* Brutal: SL dibatasi MAKS 0,55xATR (dulu lantai min 0,9xATR),
       lantai jarak 0,60 di atas spread+selisih. */
    const jarakSlStruktur = Math.abs(entry - slStruktur);
    const jarakSlBrutal = Math.max(BRUTAL_SL_MIN, Math.min(jarakSlStruktur, BRUTAL_SL_MAKS_ATR * atr, BRUTAL_SL_MAKS));
    const lantaiMenang = jarakSlBrutal < jarakSlStruktur;
    const sl = long ? entry - jarakSlBrutal : entry + jarakSlBrutal;
    const dasarSL = 'di luar zona ' + (jenisRencana === 'jebol-retest' ? (long ? 'penawaran jebol (berbalik permintaan)' : 'permintaan jebol (berbalik penawaran)') : (long ? 'permintaan' : 'penawaran')) + ' ' + f2(zona.zona.a) + '–' + f2(zona.zona.b)
      + ' (' + zona.sentuh + ' sentuhan) + buffer ' + f2(bufSL) + ' = maks(0,1×ATR ' + f2(0.1 * atr)
      + (spr == null ? ', spread tidak tersedia saat rencana dibuat' : ', 1,2×spread ' + f2(1.2 * spr))
      + ', 0,5×derau sumbu ' + f2(0.5 * derau) + ') — yang menang ' + bufSLNama
      + (lantaiMenang ? '; MODE 5 LEBAR: jarak SL ' + f2(jarakSlBrutal) + ' (lantai 2,50, maks 1,2×ATR)' : '; jarak SL struktur ' + f2(jarakSlBrutal) + ' sudah di dalam batas Mode 5 1,2×ATR');
    if (!lawan) {
      tp = long ? entry + BRUTAL_RR_TANPA_TEMBOK * (entry - sl) : entry - BRUTAL_RR_TANPA_TEMBOK * (sl - entry);
      dasarTP = 'tidak ada tembok ' + (long ? 'atas' : 'bawah') + ' pada ' + data.length + ' candle tertutup, target brutal 1,55× risiko (BUKAN tembok teruji)';
    }
    /* Brutal: TP dibatasi MAKS 0,85xATR, lantai 0,80 (>2x spread). */
    const jarakTpAwal = Math.abs(tp - entry);
    const jarakTpBrutal = Math.max(BRUTAL_TP_MIN, Math.min(jarakTpAwal, BRUTAL_TP_MAKS_ATR * atr));
    if (jarakTpBrutal < jarakTpAwal) {
      tp = long ? entry + jarakTpBrutal : entry - jarakTpBrutal;
      dasarTP += '; MODE 5 LEBAR: jarak TP ' + f2(jarakTpBrutal) + ' (lantai 4,00, maks 1,92×ATR, biaya spread tinggal 11% jarak TP lantai)';
    }
    const risiko = Math.abs(entry - sl), imbalan = long ? tp - entry : entry - tp;
    const rr = risiko > 0 ? imbalan / risiko : null;
    const jarakZona = Math.abs(price - entry);
    let status, alasanStatus;
    if (jarakZona > 3 * atr && !diTengah) { status = 'TUNGGU — ZONA TERLALU JAUH';
      alasanStatus = 'Zona retest ' + f2(jarakZona / atr) + '×ATR dari harga; struktur sudah berubah bila harga sampai sana, jadi bukan rencana hidup.'; }
    else if (rr == null || rr < 1.3) { status = 'TUNGGU — TIDAK LAYAK';
      alasanStatus = 'RR jujur ' + (rr == null ? '—' : '1 : ' + f2(rr)) + ' di bawah 1,3 sesudah TP sebelum tembok dan SL diberi ruang terukur.'; }
    else if (jarakZona <= 0.3 * atr) { status = 'DI ZONA RETEST';
      alasanStatus = 'Tutup terakhir dalam 0,3×ATR dari entry acuan; tetap butuh candle pemicu tertutup.'; }
    else { status = diTengah ? 'TUNGGU — HARGA DI TENGAH' : 'TUNGGU RETEST';
      alasanStatus = 'Harga ' + f2(jarakZona / atr) + '×ATR dari entry zona' + (diTengah ? ' dan di tengah support–resisten' : '') + '. Rencana bersyarat di zona, jangan kejar harga.'; }
    return { sisi, nama, ada: true, entry, tp, sl, rr, risiko, imbalan, jarakZona, status, alasanStatus,
      layak: rr != null && rr >= 1.3 && jarakZona <= 3 * atr,
      dasarEntry, dasarTP, dasarSL, tembokTeruji, lantaiSLMenang: lantaiMenang, bufferSL: bufSL,
      jenisRencana, labelJenis, buktiJebol: buktiJebol || null,
      jenisZona: jenisRencana === 'jebol-retest' ? (long ? 'penawaran jebol → permintaan' : 'permintaan jebol → penawaran') : (long ? 'permintaan' : 'penawaran'),
      zonaA: zona.zona.a, zonaB: zona.zona.b, zonaP: zona.p, sentuhan: zona.sentuh,
      prominensiAtr: bulat(zona.prom / atr, 3), lebarZonaAtr: bulat((zona.zona.b - zona.zona.a) / atr, 3),
      jarakZonaAtr: bulat(jarakZona / atr, 3),
      pembatalLevel: long ? zona.zona.a - 0.1 * atr : zona.zona.b + 0.1 * atr,
      pemicu: jenisRencana === 'jebol-retest'
        ? (long ? 'retest dari atas: candle ' + tf + ' tertutup turun menyentuh zona jebol ' + f2(zona.zona.a) + '–' + f2(zona.zona.b) + ' lalu tertutup NAIK (tutup ≥ buka) kembali di atas ' + f2(entry)
          : 'retest dari bawah: candle ' + tf + ' tertutup naik menyentuh zona jebol ' + f2(zona.zona.a) + '–' + f2(zona.zona.b) + ' lalu tertutup TURUN (tutup ≤ buka) kembali di bawah ' + f2(entry))
        : (long ? 'candle ' + tf + ' tertutup menyentuh zona permintaan lalu tertutup kembali di atas ' + f2(entry)
          : 'candle ' + tf + ' tertutup menyentuh zona penawaran lalu tertutup kembali di bawah ' + f2(entry)),
      pembatal: long ? 'candle tertutup di bawah ' + f2(zona.zona.a - 0.1 * atr) + (jenisRencana === 'jebol-retest' ? ' (harga kembali menembus zona jebol + 0,1×ATR — jebolan gagal)' : ' (zona jebol + 0,1×ATR)')
        : 'candle tertutup di atas ' + f2(zona.zona.b + 0.1 * atr) + (jenisRencana === 'jebol-retest' ? ' (harga kembali menembus zona jebol + 0,1×ATR — jebolan gagal)' : ' (zona jebol + 0,1×ATR)') };
  }
  const skenario = { long: buatSkenario('long'), short: buatSkenario('short') };
  let utama;
  if (skenario.long.ada && !skenario.short.ada) utama = 'long';
  else if (skenario.short.ada && !skenario.long.ada) utama = 'short';
  else if (skor > 0) utama = 'long';
  else if (skor < 0) utama = 'short';
  else if (skenario.long.ada && skenario.short.ada) {
    const beda = skenario.long.jarakZona - skenario.short.jarakZona;
    utama = Math.abs(beda) <= 0.05 * atr ? ((skenario.short.rr || 0) > (skenario.long.rr || 0) ? 'short' : 'long') : (beda < 0 ? 'long' : 'short');
  } else utama = 'long';
  skenario.long.utama = utama === 'long'; skenario.short.utama = utama === 'short';
  /* RAK 28g: semua kandidat nyata per jalur. Retest: 2 zona terdekat
     per sisi yang benar-benar ada. Jebol-lalu-retest: 1 per sisi,
     zona yang ditembus TUTUP candle dalam 6 candle tertutup terakhir
     (lintasan baru: tutup sebelumnya belum melewati level jebol,
     sumbu saja tidak pernah dihitung), belum dibatalkan tutup balik,
     dan harga belum lari dari zonanya (gerbang jarak yang sama di
     buatSkenario yang memvonis layak/tidak). Urutan kandidat =
     prioritas bila pagar 6 rencana/jalur menyentuh: retest terdekat,
     jebol-lalu-retest, baru zona kedua. */
  const supUrut = sups.filter((x) => x.zona.b < price + 0.3 * atr).sort((x, y) => y.p - x.p);
  const resUrut = ress.filter((x) => x.zona.a > price - 0.3 * atr).sort((x, y) => x.p - y.p);
  const bufferJebol = Math.max(0.1 * atr, spr == null ? 0 : spr);
  function cariJebol(sisi) {
    const long = sisi === 'long';
    const daftar = (long ? ress : sups).slice().sort((x, y) => Math.abs(x.p - price) - Math.abs(y.p - price));
    for (const z of daftar) {
      const level = long ? z.zona.b + bufferJebol : z.zona.a - bufferJebol;
      const batal = long ? z.zona.a - 0.1 * atr : z.zona.b + 0.1 * atr;
      for (let i = Math.max(1, data.length - 6); i < data.length; i++) {
        const c = data[i], sebelum = data[i - 1];
        const menembus = long ? (c.c > level && sebelum.c <= level) : (c.c < level && sebelum.c >= level);
        if (!menembus) continue;
        const sesudah = data.slice(i + 1);
        if (sesudah.some((x) => (long ? x.c < batal : x.c > batal))) break; /* jebolan sudah gagal */
        if (long ? price < z.zona.a : price > z.zona.b) break; /* harga sudah kembali ke dalam/di balik zona */
        const lawan = long ? (resUrut.find((x) => x !== z && x.zona.a > z.zona.b) || null)
          : (supUrut.find((x) => x !== z && x.zona.b < z.zona.a) || null);
        return buatSkenario(sisi, z, lawan, 'jebol-retest',
          { t: c.t, o: bulat(c.o, 2), h: bulat(c.h, 2), l: bulat(c.l, 2), c: bulat(c.c, 2),
            level: bulat(level, 2), buffer: bulat(bufferJebol, 3) });
      }
    }
    return null;
  }
  const kandidat = [skenario.long, skenario.short];
  ['long', 'short'].forEach((sisi) => { const j = cariJebol(sisi); if (j) kandidat.push(j); });
  if (supUrut[1]) kandidat.push(buatSkenario('long', supUrut[1], res, 'retest'));
  if (resUrut[1]) kandidat.push(buatSkenario('short', resUrut[1], sup, 'retest'));
  kandidat.forEach((k) => { k.utama = k.sisi === utama; });
  const zonaRingkas = (z) => ({ p: bulat(z.p, 3), zonaA: bulat(z.zona.a, 3), zonaB: bulat(z.zona.b, 3), sentuhan: z.sentuh });
  return { tf, dibuat: now, jumlah: data.length, price, atr, volatilitas: ukurVolatilitas(data), derauSumbu: derau, spreadDipakai: spr,
    dataDibuang, /* RAK 29c: candle rusak/dobel/belum tutup dihitung, bukan diam-diam */
    /* RAK 29c: vonis gerbang spread untuk ATR candle ini, angka yang
       sama dengan cobaEntry — skenario di bawah tetap analisis jujur,
       tapi halaman wajib bilang bila tidak ada yang dipersenjatai. */
    gerbangSpread: { atr: bulat(atr, 4), ambangAtr: bulat(ATR_MIN_SPREAD, 4),
      lantaiSpread: LANTAI_SPREAD, fraksiAtr: FRAKSI_SPREAD_ATR,
      mustahil: mustahilMasukSpread(atr),
      sebab: mustahilMasukSpread(atr)
        ? 'ATR14 ' + tf + ' kini ' + f2(atr) + ' < ' + f2(ATR_MIN_SPREAD) + ' (lantai spread $0,35 / 0,15) — rencana yang dibuat dari candle ini mustahil lolos gerbang spread 0,15×ATR selamanya (ATR-nya beku), jadi tidak dipersenjatai; corong menghitungnya, zona bebas dipersenjatai lagi begitu ATR pulih'
        : 'ATR14 ' + tf + ' kini ' + f2(atr) + ' >= ' + f2(ATR_MIN_SPREAD) + ' — gerbang spread 0,15×ATR bisa lolos pada spread lantai $0,35 (spread hidup yang lebih lebar tetap bisa menolak saat pemicu)' },
    e9, e21, rsi, struktur, skor, sideways: skor === 0, htf, skenario, utama, diTengah,
    kandidat, zonaSemua: { permintaan: sups.map(zonaRingkas), penawaran: ress.map(zonaRingkas) },
    sesi: sesiWib(now), candleTerakhir: akhir.t, tutup };
}

/* HAJAR PPI SATU MALAM (ketukan Restu 15 Des 2026 15.52 WIB:
   "Hajar PPI malam ini, uji kertas"): pengecualian gerbang berita
   HANYA jendela PPI 15 Des 2026 20.00-20.45 WIB (rilis 20.30 WIB
   = 13.30 UTC). Entry baru boleh masuk mengikuti 5 metode/
   konfirmasi yang ada, berlabel news-hajar/PPI di posisi/jurnal/
   snapshot supaya hasilnya diaudit terpisah. Di luar jendela itu
   dan news lain (termasuk Retail Sales 16 Des) gerbang 30/15
   tetap persis dan otomatis kembali tanpa deploy ulang (jendela
   berstempel waktu mutlak, kedaluwarsa sendiri). Pagar lain tidak
   dilonggarkan: spread panik, ujung kumulatif, maks 3/2 searah,
   SL cap $3 + SL utama tidak melebar, trailing $0,50, lot 2.
   Tidak memaksa entry bila tidak ada sinyal/konfirmasi. */
const NEWS_HAJAR_PPI = { mulaiAt: Date.UTC(2026, 11, 15, 13, 0),
  selesaiAt: Date.UTC(2026, 11, 15, 13, 45), rilisAt: Date.UTC(2026, 11, 15, 13, 30),
  label: 'news-hajar/PPI', jendelaWib: '15 Des 2026 20.00-20.45 WIB', rilisWib: '20.30 WIB' };
function hajarPpiAktif(now) {
  return now >= NEWS_HAJAR_PPI.mulaiAt && now <= NEWS_HAJAR_PPI.selesaiAt;
}
function labelNewsHajar(now, spreadEntry) {
  if (!hajarPpiAktif(now)) return null;
  return { label: NEWS_HAJAR_PPI.label, jendelaWib: NEWS_HAJAR_PPI.jendelaWib,
    rilisWib: NEWS_HAJAR_PPI.rilisWib,
    spreadEntry: spreadEntry != null ? bulat(spreadEntry, 3) : null,
    catatan: 'Uji kertas satu malam atas ketukan Restu 15 Des 15.52 WIB: entry di jendela PPI yang biasanya ditahan gerbang berita 30/15; pagar spread panik/ujung kumulatif/maks posisi/SL cap tetap. Dinilai terpisah dari label ini, bukan bukti permanen.' };
}
/* Berita USD berdampak tinggi yang menghalangi entry sekarang:
   30 menit sebelum sampai 15 menit sesudah. Satu pengecualian:
   peristiwa PPI pada rilis 15 Des 20.30 WIB di dalam jendela
   hajar tidak menghadang; peristiwa tinggi lain pada jam yang
   sama tetap menghadang. */
function beritaMenghadang(events, now) {
  return (Array.isArray(events) ? events : []).find((e) => {
    const t = Date.parse(e && e.time);
    if (!(Number.isFinite(t) && /usd/i.test(String(e.currency || '')) && /high|tinggi/i.test(String(e.importance || ''))
      && t - now <= 30 * 60000 && now - t <= 15 * 60000)) return false;
    if (hajarPpiAktif(now) && Math.abs(t - NEWS_HAJAR_PPI.rilisAt) <= 5 * 60000
      && /ppi|producer price/i.test(String(e.name || ''))) return false;
    return true;
  }) || null;
}
function beritaDekat(events, now) {
  return (Array.isArray(events) ? events : []).find((e) => {
    const t = Date.parse(e && e.time);
    return Number.isFinite(t) && /usd/i.test(String(e.currency || '')) && /high|tinggi/i.test(String(e.importance || ''))
      && t >= now - 15 * 60000 && t <= now + 2 * 3600000;
  }) || null;
}

/* Ukuran DASAR 0,1 lot cent = 0,1 ons (keputusan Restu, kertas):
   TETAP tiap entry, tidak dikecilkan diam-diam dan tidak digandakan
   sesudah kalah. Risiko terencana = jarak SL x 0,1 ons ($1 jarak =
   10 USC). Dua pagar keras terbuka, kelewat = DITOLAK berlabel:
   (1) risiko posisi baru + risiko posisi terbuka <= sisa jatah rugi
   harian (pagar 20% itu sendiri); (2) margin 1:2000 muat margin
   bebas. Gap saat SL bisa melewati risiko terencana — dicatat. */
function ukuranPosisi(jarakSL, hargaEntry, ekuitas, marginTerpakai, sisaJatahRugi, risikoTerbuka) {
  if (!(jarakSL > 0) || !(hargaEntry > 0) || !(ekuitas > 0)) return null;
  const ons = onsDariLotCent(LOT_DASAR);
  const risikoNyata = ons * jarakSL;
  const margin = (ons * hargaEntry) / LEVERAGE;
  const bebas = ekuitas - (marginTerpakai || 0);
  if (Number.isFinite(sisaJatahRugi) && risikoNyata + (risikoTerbuka || 0) > sisaJatahRugi + 1e-9)
    return { risikoKelewatPagar: true, lotCent: LOT_DASAR, ons,
      risikoNyata: bulat(risikoNyata, 4), risikoTerbuka: bulat(risikoTerbuka || 0, 4),
      sisaJatahRugi: bulat(sisaJatahRugi, 4), jarakSL: bulat(jarakSL, 2) };
  if (margin > bebas + 1e-9)
    return { marginKurang: true, marginBebas: bulat(bebas, 4), marginButuh: bulat(margin, 4) };
  return { lotCent: LOT_DASAR, ons, risikoNyata, nilaiPosisi: ons * hargaEntry, margin,
    leverage: LEVERAGE, leverageEfektif: bulat((ons * hargaEntry) / ekuitas, 2),
    pagarUkuran: [] };
}
/* Angka risiko 0,1 lot untuk halaman/laporan: contoh jarak SL + jalur
   hidup dari ATR analisis terakhir (SL bot minimal lantai 0,9xATR,
   entry nyata biasanya sedikit lebih jauh). Modal acuan 1.000 USC,
   pagar harian acuan 200 USC (20% hari bermodal 1.000). */
function risikoLotDasar(analisis) {
  const ons = onsDariLotCent(LOT_DASAR);
  const baris = (jarakSl) => { const usc = jarakSl * ons * 100;
    return { jarakSl: bulat(jarakSl, 2), risikoUsc: bulat(usc, 1),
      persenModal: bulat(usc / (MODAL_AWAL * 100) * 100, 1),
      slSampaiPagarHarian: bulat(0.20 * MODAL_AWAL * 100 / usc, 1),
      slSampaiModalHabis: bulat(MODAL_AWAL * 100 / usc, 1) }; };
  const perJalur = {};
  Object.keys(JALUR).forEach((tf) => {
    const a = analisis && analisis[tf];
    perJalur[tf] = a && a.atr > 0 ? Object.assign({ atr: bulat(a.atr, 2),
      gerbangSpreadLolos: LANTAI_SPREAD <= 0.15 * a.atr }, baris(0.9 * a.atr)) : null;
  });
  return { lotCent: LOT_DASAR, ons, lantaiSpread: LANTAI_SPREAD,
    atrMinGerbangSpread: bulat(LANTAI_SPREAD / 0.15, 2),
    uscPerDolarJarak: ons * 100,
    gerakBersihKeTarget: bulat((TARGET - MODAL_AWAL) / ons, 0),
    contoh: [2.1, 4.3, 8.3, 12, 20].map(baris), perJalur };
}
/* ---------- statistik murni ---------- */
function ringkasPosisi(daftar) {
  const n = daftar.length;
  const menang = daftar.filter((p) => p.pnl > 0.005).length;
  const kalah = daftar.filter((p) => p.pnl < -0.005).length;
  const untung = daftar.filter((p) => p.pnl > 0).reduce((a, p) => a + p.pnl, 0);
  const rugi = Math.abs(daftar.filter((p) => p.pnl < 0).reduce((a, p) => a + p.pnl, 0));
  return { n, menang, kalah, impas: n - menang - kalah,
    persenAkurat: n ? bulat(menang / n * 100, 1) : null,
    pnlBersih: bulat(daftar.reduce((a, p) => a + p.pnl, 0), 4),
    profitFactor: rugi > 0 ? bulat(untung / rugi, 3) : (untung > 0 ? null : null),
    profitFactorCatatan: rugi === 0 && untung > 0 ? 'belum ada posisi rugi, profit factor belum terdefinisi' : '',
    rataR: n ? bulat(daftar.reduce((a, p) => a + (p.r || 0), 0) / n, 3) : null,
    totalR: bulat(daftar.reduce((a, p) => a + (p.r || 0), 0), 3),
    sampelKecil: n < SAMPEL_MIN };
}
/* Uji bayangan H1: nilai keadaan H1 pada satu saat dari candle H1
   TERTUTUP sebelum saat itu saja (candle berjalan tidak dipakai,
   supaya backfill entry lama dan catatan entry baru sebanding).
   Murni pencatatan — tidak ada gerbang yang membaca hasil ini. */
function nilaiBayanganH1(bars, sisi, harga, at, sumber) {
  const terlihat = new Map();
  (Array.isArray(bars) ? bars : []).forEach((c) => {
    if (!c || ![c.t, c.o, c.h, c.l, c.c].every(Number.isFinite)
        || [c.o, c.h, c.l, c.c].some((x) => x < 500 || x > 20000)
        || c.h < Math.max(c.o, c.c, c.l) || c.l > Math.min(c.o, c.c)) return;
    if (c.open || c.t + BAYANGAN_H1_LANGKAH_MS > at) return;
    terlihat.set(c.t, c);
  });
  const tutup = [...terlihat.values()].sort((a, b) => a.t - b.t);
  if (tutup.length < 30 || !Number.isFinite(harga)) return null;
  const k = 2 / (21 + 1); let prev = null; const ema = [];
  tutup.forEach((c) => { prev = prev == null ? c.c : c.c * k + prev * (1 - k); ema.push(prev); });
  const ema21 = ema[ema.length - 1];
  const kemiringan = ema21 - ema[ema.length - 4]; /* gerak EMA21 dalam 3 candle H1 terakhir */
  const atr = atrArr(tutup);
  if (!(atr > 0) || !Number.isFinite(ema21)) return null;
  const jarak = harga - ema21, jarakAtr = jarak / atr;
  let arah, sebabArah;
  if (Math.abs(jarakAtr) <= BAYANGAN_H1_NETRAL_ATR) { arah = 'netral'; sebabArah = 'harga dekat EMA21 H1 (dalam 0,10×ATR)'; }
  else if (jarak > 0 && kemiringan > 0) { arah = 'naik'; sebabArah = 'harga di atas EMA21 H1 dan EMA21 menanjak'; }
  else if (jarak < 0 && kemiringan < 0) { arah = 'turun'; sebabArah = 'harga di bawah EMA21 H1 dan EMA21 menurun'; }
  else { arah = 'netral'; sebabArah = 'harga dan kemiringan EMA21 H1 berlawanan tanda (campuran)'; }
  const hubungan = arah === 'netral' ? 'netral'
    : ((sisi === 'long') === (arah === 'naik') ? 'searah' : 'melawan');
  const teks = 'Keadaan H1 (melawan H1 ditahan gerbang sejak 15 Des 11.45 WIB, searah/netral dicatat): arah H1 ' + arah.toUpperCase()
    + ' — ' + sebabArah + '; harga ' + f2(harga) + ' vs EMA21 H1 ' + f2(ema21)
    + ', jarak ' + (jarak >= 0 ? '+' : '') + f2(jarak) + ' (' + (jarakAtr >= 0 ? '+' : '') + f2(jarakAtr)
    + '×ATR H1 ' + f2(atr) + '), kemiringan EMA21 ' + (kemiringan >= 0 ? '+' : '') + f2(kemiringan)
    + '/3 candle — ' + hubungan.toUpperCase() + ' posisi ' + sisi + '.';
  return { tf: 'H1', arah, sebabArah, hubungan, sisi,
    harga: bulat(harga, 2), ema21: bulat(ema21, 2),
    jarak: bulat(jarak, 2), jarakAtr: bulat(jarakAtr, 3), atr: bulat(atr, 2),
    kemiringan3Candle: bulat(kemiringan, 3), kemiringanAtr: bulat(kemiringan / atr, 3),
    candleTertutupTerakhirT: tutup[tutup.length - 1].t, jumlahCandle: tutup.length,
    sumber: sumber || 'entry langsung', dicatatAt: at, teks };
}
function raporBayanganH1(tertutup, posisi) {
  const kelompok = {};
  ['searah', 'melawan', 'netral', 'tanpa-data'].forEach((kunci) => {
    const daftar = (tertutup || []).filter((x) => ((x.bayanganH1 && x.bayanganH1.hubungan) || 'tanpa-data') === kunci);
    const r = ringkasPosisi(daftar);
    kelompok[kunci] = { kunci, n: r.n, menang: r.menang, kalah: r.kalah, impas: r.impas,
      persenAkurat: r.persenAkurat, pnlBersih: r.pnlBersih, rataR: r.rataR, totalR: r.totalR,
      sampelKecil: r.n < SAMPEL_MIN,
      terbuka: (posisi || []).filter((x) => ((x.bayanganH1 && x.bayanganH1.hubungan) || 'tanpa-data') === kunci).length };
  });
  const tercatat = (tertutup || []).filter((x) => x.bayanganH1).length;
  return { kelompok, tertutupTercatat: tercatat,
    tertutupTanpaData: (tertutup || []).length - tercatat,
    terbukaTercatat: (posisi || []).filter((x) => x.bayanganH1).length,
    sampelMin: SAMPEL_MIN,
    catatan: 'Keadaan H1 dicatat sejak kata Restu 14 Des 2026 17.29 WIB; gerbang melawan H1 terpasang 15 Des 11.45 WIB sesudah putaran 8 melawan H1 n23 PnL -$55,16 dua paruh sama-sama buruk. Searah/netral H1 tetap brutal, tanpa data H1 tidak menahan buta. Kelompok n<20 = sampel kecil, belum vonis.' };
}
/* Pencatat bayangan ZONA BEDAH (perintah Restu 14 Des 2026 21.04 WIB):
   bot tidak buta zona penting hasil bedah makro+teknikal, tetapi
   buktinya belum cukup mengubah entry (simulasi candle hari ini:
   saring tembok zona lama memperbaiki PnL simulasi -58,16 -> -40,58
   tetapi tetap negatif, satu hari, pendekatan intra-candle) — jadi
   HANYA DICATAT: hubungan entry vs zona bedah, tembok searah
   terdekat, apakah TP menembus tembok. Tidak dibaca gerbang. */
function nilaiBayanganZona(zb, sisi, entry, tp) {
  if (!zb || !zb.zona || !isFinite(entry)) return null;
  const long = sisi === 'long';
  const diDalam = zb.zona.find((z) => entry >= z.a && entry <= z.b) || null;
  const tembok = zb.zona.filter((z) => long ? z.a > entry : z.b < entry)
    .sort((x, y) => long ? x.a - y.a : y.b - x.b)[0] || null;
  const jarakTembok = tembok ? Math.abs((long ? tembok.a : tembok.b) - entry) : null;
  const tpMenembus = tembok && isFinite(tp) ? (long ? tp > tembok.a : tp < tembok.b) : false;
  const hubungan = tpMenembus ? 'tp-menembus-tembok'
    : (jarakTembok != null && jarakTembok <= 2.5 ? 'dekat-tembok' : 'bebas');
  const teks = 'Bayangan zona bedah (' + zb.waktu + '): entry ' + (diDalam ? 'di dalam ' + diDalam.nama + ' ' + f2(diDalam.a) + '-' + f2(diDalam.b) : 'di luar zona bedah')
    + (tembok ? ', tembok searah ' + tembok.nama + ' ' + f2(tembok.a) + '-' + f2(tembok.b) + ' jarak $' + f2(jarakTembok) + (tpMenembus ? ' — TP MENEMBUS tembok itu' : ', TP sebelum tembok') : ', tanpa tembok searah')
    + ' [' + hubungan + ']. Dicatat saja, entry tidak diubah.';
  return { hubungan, diDalam: diDalam ? diDalam.nama : null,
    tembok: tembok ? { nama: tembok.nama, a: tembok.a, b: tembok.b } : null,
    jarakTembok: jarakTembok == null ? null : bulat(jarakTembok, 2),
    tpMenembus: !!tpMenembus, waktuBedah: zb.waktu, teks };
}
function raporBayanganZona(tertutup, posisi) {
  const kelompok = {};
  ['tp-menembus-tembok', 'dekat-tembok', 'bebas', 'tanpa-data'].forEach((kunci) => {
    const daftar = (tertutup || []).filter((x) => ((x.bayanganZona && x.bayanganZona.hubungan) || 'tanpa-data') === kunci);
    const r = ringkasPosisi(daftar);
    kelompok[kunci] = { kunci, n: r.n, menang: r.menang, kalah: r.kalah, impas: r.impas,
      persenAkurat: r.persenAkurat, pnlBersih: r.pnlBersih, rataR: r.rataR, totalR: r.totalR,
      sampelKecil: r.n < SAMPEL_MIN,
      terbuka: (posisi || []).filter((x) => ((x.bayanganZona && x.bayanganZona.hubungan) || 'tanpa-data') === kunci).length };
  });
  return { kelompok, sampelMin: SAMPEL_MIN,
    catatan: 'Bayangan zona bedah sejak 14 Des 2026 21.04 WIB: zona hasil bedah makro+teknikal dicatat hubungannya dengan tiap entry, entry TIDAK diubah karena bukti simulasi satu hari belum cukup (saring tembok -40,58 vs dasar -58,16, tetap negatif). Saringan zona sungguhan hanya bila kelompok tp-menembus-tembok terbukti lebih buruk pada sampel cukup + audit tutup pasar memperbarui zona.' };
}
/* Bacaan struktur candle bayangan (Restu 14 Des 21.33-21.36 WIB,
   dipelajari dulu): badan=|C-O|, sumbu atas=H-maks(O,C), sumbu
   bawah=min(O,C)-L. Doji badan<=10% rentang, pin bar sumbu dominan
   >=2x badan dan >=50% rentang, engulfing badan menelan badan
   sebelumnya, badan kuat >=60% rentang. Pola=fakta periode itu,
   bukan ramalan; pola candle kalah di turnamen metode 21.13.
   HANYA DICATAT di analisis singkat + rapor, entry tidak diubah. */
function bacaStrukturCandle(c, prev) {
  if (!c || ![c.o,c.h,c.l,c.c].every(Number.isFinite)) return null;
  const rentang = Math.max(c.h - c.l, 0.0001), badan = Math.abs(c.c - c.o);
  const sumbuAtas = c.h - Math.max(c.o, c.c), sumbuBawah = Math.min(c.o, c.c) - c.l;
  const naik = c.c > c.o, persen = badan / rentang * 100;
  let pola;
  if (prev && naik && prev.c < prev.o && c.o <= prev.c && c.c >= prev.o) pola = 'engulfing naik';
  else if (prev && c.c < c.o && prev.c > prev.o && c.o >= prev.c && c.c <= prev.o) pola = 'engulfing turun';
  else if (sumbuBawah >= 2 * Math.max(badan, 0.01) && sumbuBawah >= rentang * 0.5 && sumbuAtas <= Math.max(badan, rentang * 0.15)) pola = 'pin bar penolakan bawah';
  else if (sumbuAtas >= 2 * Math.max(badan, 0.01) && sumbuAtas >= rentang * 0.5 && sumbuBawah <= Math.max(badan, rentang * 0.15)) pola = 'pin bar penolakan atas';
  else if (persen <= 10) pola = 'doji';
  else if (persen >= 60) pola = naik ? 'badan kuat naik' : 'badan kuat turun';
  else if (sumbuAtas >= rentang * 0.35 && sumbuBawah >= rentang * 0.35) pola = 'sumbu dua sisi';
  else if (sumbuAtas >= rentang * 0.4) pola = 'penolakan sumbu atas';
  else if (sumbuBawah >= rentang * 0.4) pola = 'penolakan sumbu bawah';
  else pola = naik ? 'candle naik biasa' : 'candle turun biasa';
  return { pola, badan: bulat(badan, 2), persen: bulat(persen, 1), rentang: bulat(rentang, 2),
    sumbuAtas: bulat(sumbuAtas, 2), sumbuBawah: bulat(sumbuBawah, 2), naik };
}
function nilaiBayanganCandle(bars, candlePemicu, sisi) {
  const daftar = Array.isArray(bars) ? bars.filter((b) => b && b.t <= candlePemicu.t) : [];
  const idx = daftar.findIndex((b) => b.t === candlePemicu.t);
  const prev = idx > 0 ? daftar[idx - 1] : null;
  const baca = bacaStrukturCandle(candlePemicu, prev);
  if (!baca) return null;
  const jendela = (idx >= 0 ? daftar.slice(Math.max(0, idx - 35), idx + 1) : [candlePemicu]);
  let hijau = 0, merah = 0, doji = 0, badanHijau = 0, badanMerah = 0;
  jendela.forEach((c) => {
    const b = Math.abs(c.c - c.o), r = Math.max(c.h - c.l, 0.0001);
    if (b / r <= 0.10) doji++;
    else if (c.c > c.o) { hijau++; badanHijau += b; }
    else { merah++; badanMerah += b; }
  });
  const searah = (sisi === 'long') === baca.naik && baca.pola !== 'doji';
  const kelompok = baca.pola === 'doji' ? 'doji' : searah ? 'pola-searah-entry' : 'pola-melawan-entry';
  const teks = 'Bayangan struktur candle: candle pemicu ' + baca.pola + ' badan $' + f2(baca.badan)
    + ' (' + f2(baca.persen) + '% rentang), ' + jendela.length + ' candle terakhir ' + hijau + ' hijau/'
    + merah + ' merah/' + doji + ' doji, total badan hijau $' + f2(badanHijau) + ' vs merah $' + f2(badanMerah)
    + ' (proksi candle, bukan jumlah buyer/seller) [' + kelompok + ']. Dicatat saja, entry tidak diubah.';
  return { pola: baca.pola, badan: baca.badan, persen: baca.persen, kelompok,
    hitungan: { jendela: jendela.length, hijau, merah, doji,
      badanHijau: bulat(badanHijau, 2), badanMerah: bulat(badanMerah, 2) }, teks };
}
function raporBayanganCandle(tertutup, posisi) {
  const kelompok = {};
  ['pola-searah-entry', 'pola-melawan-entry', 'doji', 'tanpa-data'].forEach((kunci) => {
    const daftar = (tertutup || []).filter((x) => ((x.bayanganCandle && x.bayanganCandle.kelompok) || 'tanpa-data') === kunci);
    const r = ringkasPosisi(daftar);
    kelompok[kunci] = { kunci, n: r.n, menang: r.menang, kalah: r.kalah, impas: r.impas,
      persenAkurat: r.persenAkurat, pnlBersih: r.pnlBersih, rataR: r.rataR, totalR: r.totalR,
      sampelKecil: r.n < SAMPEL_MIN,
      terbuka: (posisi || []).filter((x) => ((x.bayanganCandle && x.bayanganCandle.kelompok) || 'tanpa-data') === kunci).length };
  });
  return { kelompok, sampelMin: SAMPEL_MIN,
    catatan: 'Bayangan struktur candle sejak 14 Des 2026 21.36 WIB: pola candle pemicu + hitungan hijau/merah/doji dicatat di analisis singkat, entry TIDAK diubah. Pola candle kalah di turnamen metode; saringan pola hanya bila kelompok melawan terbukti lebih buruk pada sampel cukup.' };
}
/* Pencatat bayangan sesi + kalender makro (ketukan Restu 14 Des 2026
   18.39 WIB). HANYA DICATAT seperti bayangan H1: tidak menahan,
   tidak meloloskan, tidak mengubah lot/TP/SL/jeda. Gerbang berita
   lama (tahan 30 mnt sebelum-15 mnt sesudah USD berdampak tinggi)
   tetap persis dan tidak membaca hasil pencatatan ini.
   Batas sesi sadar DST dari jam kota sesi (pola server ASK_SESSION_DEFS):
   London 08.00-17.00 Europe/London, New York 08.00-17.00
   America/New_York, Asia 06.00-15.00 WIB sebelum London hidup.
   Musim dingin WIB: Asia 06-15, London 15-20, tumpang tindih
   London+New York 20-24, New York 00-05, malam sepi 05-06.
   Musim panas WIB: Asia 06-14, London 14-19, tumpang tindih 19-23,
   New York 23-04, malam sepi 04-06. */
function menitLokalKota(tz, t) {
  const bagian = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date(t));
  const o = {}; bagian.forEach((p) => { o[p.type] = p.value; });
  return (Number(o.hour) % 24) * 60 + Number(o.minute);
}
const SESI_BAYANGAN = [
  { kunci: 'asia', label: 'Asia' },
  { kunci: 'london', label: 'London' },
  { kunci: 'tumpang-tindih', label: 'Tumpang tindih London–New York' },
  { kunci: 'new-york', label: 'New York' },
  { kunci: 'malam-sepi', label: 'Malam sepi' },
];
function sesiBayanganDari(t) {
  const london = menitLokalKota('Europe/London', t);
  const newYork = menitLokalKota('America/New_York', t);
  const wib = menitLokalKota('Asia/Jakarta', t);
  const londonHidup = london >= 8 * 60 && london < 17 * 60;
  const newYorkHidup = newYork >= 8 * 60 && newYork < 17 * 60;
  let kunci;
  if (londonHidup && newYorkHidup) kunci = 'tumpang-tindih';
  else if (londonHidup) kunci = 'london';
  else if (newYorkHidup) kunci = 'new-york';
  else if (wib >= 6 * 60 && wib < 15 * 60) kunci = 'asia';
  else kunci = 'malam-sepi';
  const def = SESI_BAYANGAN.find((s) => s.kunci === kunci);
  return { kunci, label: def.label, menitWib: wib,
    jamWibTeks: String(Math.floor(wib / 60)).padStart(2, '0') + '.' + String(wib % 60).padStart(2, '0') + ' WIB',
    londonHidup, newYorkHidup };
}
function peristiwaUsdTinggi(events) {
  const terlihat = new Map();
  (Array.isArray(events) ? events : []).forEach((e) => {
    const t = Date.parse(e && e.time);
    if (!Number.isFinite(t) || !/usd/i.test(String(e.currency || ''))
        || !/high|tinggi/i.test(String(e.importance || ''))) return;
    const nama = String(e.name || 'peristiwa USD berdampak tinggi').slice(0, 120);
    terlihat.set(t + '|' + nama, { nama, at: t });
  });
  return [...terlihat.values()].sort((a, b) => a.at - b.at);
}
/* Kelompok dekat berita, definisi tertulis di panel:
   dekat-sebelum = rilis 31-60 menit lagi (di luar jendela tahan 30);
   dekat-sesudah = rilis 16-75 menit lalu (<=60 menit sesudah jendela
   tahan lepas di menit ke-15); jauh = keduanya terbukti di luar;
   tanpa-data = kalender/ingatan belum cukup membuktikan. */
function nilaiBayanganSesiKalender(o) {
  const at = o.at;
  const sesi = sesiBayanganDari(at);
  const dariKalender = peristiwaUsdTinggi(o.events);
  const dariIngatan = (Array.isArray(o.ingatan) ? o.ingatan : [])
    .filter((e) => e && Number.isFinite(e.at) && e.nama)
    .map((e) => ({ nama: String(e.nama).slice(0, 120), at: e.at }));
  const gabung = new Map();
  dariIngatan.concat(dariKalender).forEach((e) => gabung.set(e.at + '|' + e.nama, e));
  const semua = [...gabung.values()].sort((a, b) => a.at - b.at);
  const berikutMentah = semua.find((e) => e.at > at) || null;
  const terakhirMentah = semua.filter((e) => e.at <= at && at - e.at <= 2 * 3600000).pop() || null;
  const berikut = berikutMentah ? { nama: berikutMentah.nama, at: berikutMentah.at,
    jamWib: jamWib(berikutMentah.at), menitLagi: bulat((berikutMentah.at - at) / 60000, 1) } : null;
  const terakhir = terakhirMentah ? { nama: terakhirMentah.nama, at: terakhirMentah.at,
    jamWib: jamWib(terakhirMentah.at), menitLalu: bulat((at - terakhirMentah.at) / 60000, 1) } : null;
  const ingatanCukup = (o.ingatanMulaiAt != null && o.ingatanMulaiAt <= at - 2 * 3600000)
    || (o.kalenderLengkapSejak != null && o.kalenderLengkapSejak <= at - 2 * 3600000);
  const dekatSebelum = berikut && berikut.menitLagi > 30 && berikut.menitLagi <= 60;
  const dekatSesudah = terakhir && terakhir.menitLalu > 15 && terakhir.menitLalu <= 75;
  let kelompokBerita;
  if (dekatSebelum && dekatSesudah)
    kelompokBerita = (berikut.menitLagi - 30) <= (terakhir.menitLalu - 15) ? 'dekat-sebelum' : 'dekat-sesudah';
  else if (dekatSebelum) kelompokBerita = 'dekat-sebelum';
  else if (dekatSesudah) kelompokBerita = 'dekat-sesudah';
  else if (berikut && berikut.menitLagi > 60 && (terakhir || ingatanCukup)) kelompokBerita = 'jauh';
  else kelompokBerita = 'tanpa-data';
  const labelKelompok = { 'dekat-sebelum': 'DEKAT SEBELUM rilis besar', 'dekat-sesudah': 'DEKAT SESUDAH jendela tahan lepas',
    jauh: 'JAUH dari berita besar', 'tanpa-data': 'kelompok berita TANPA DATA cukup' }[kelompokBerita];
  /* Faktor mau tutup pasar (kata Restu 15 Des 2026 03.29 WIB: mau
     tutup biasanya kenceng). HANYA DICATAT: menit ke tutup/jeda
     berikut dari jadwal pasar emas yang sama (17.00 New York,
     sadar DST), kelompok <=60/61-120/121-180/>180 menit. Simulasi
     rapat zona 15 Des 03.33 WIB: segmen <=120 menit ke tutup
     n12 jurnal -$22,42 dan 120-180 n16 -$25,03, tetapi satu malam
     saja dan SL rapat 2/1 justru memburuk di semua sel M1+M5 —
     belum bukti gerbang jam tutup; dicatat agar audit tutup pasar
     memvonis dari banyak malam, entry tidak diubah. */
  const jadwalTutup = jadwalPasarEmas(at);
  const menitKeTutup = jadwalTutup.buka && jadwalTutup.berubahAt != null
    ? bulat((jadwalTutup.berubahAt - at) / 60000, 1) : null;
  const kelompokTutup = menitKeTutup == null ? 'pasar-tutup'
    : menitKeTutup <= 60 ? 'tutup-<=60'
    : menitKeTutup <= 120 ? 'tutup-61-120'
    : menitKeTutup <= 180 ? 'tutup-121-180' : 'tutup->180';
  const teks = 'Bayangan sesi/kalender (dicatat saja, tidak menahan entry): sesi ' + sesi.label
    + ' jam ' + sesi.jamWibTeks + ', ATR ' + (o.atrTf || 'M1') + ' ' + (Number.isFinite(o.atr) ? f2(o.atr) : '—')
    + ', spread efektif ' + (Number.isFinite(o.spread) ? f2(o.spread) : '—')
    + (o.lantaiDipakai ? ' (lantai $0,35)' : '') + '; kalender USD berdampak tinggi: '
    + (berikut ? 'berikutnya "' + berikut.nama + '" ' + berikut.jamWib + ' (' + f2(berikut.menitLagi) + ' menit lagi)' : 'berikutnya tidak terbaca di kalender yang ada')
    + (terakhir ? ', terakhir lewat "' + terakhir.nama + '" ' + terakhir.jamWib + ' (' + f2(terakhir.menitLalu) + ' menit lalu)' : ', tidak ada yang baru lewat dalam 2 jam yang terbaca')
    + ' — ' + labelKelompok + '; mau tutup pasar: '
    + (menitKeTutup != null ? f2(menitKeTutup) + ' menit lagi (' + jadwalTutup.berubahWib + ') [' + kelompokTutup + ']' : 'pasar sedang tutup/jeda')
    + ', dicatat saja.';
  return { sesi: sesi.kunci, labelSesi: sesi.label, jamWibTeks: sesi.jamWibTeks, menitWib: sesi.menitWib,
    londonHidup: sesi.londonHidup, newYorkHidup: sesi.newYorkHidup,
    atr: Number.isFinite(o.atr) ? bulat(o.atr, 3) : null, atrTf: o.atrTf || 'M1',
    spread: Number.isFinite(o.spread) ? bulat(o.spread, 3) : null,
    spreadMentah: Number.isFinite(o.spreadMentah) ? bulat(o.spreadMentah, 3) : null,
    lantaiDipakai: !!o.lantaiDipakai,
    kalender: { berikut, terakhir, kelompokBerita, ingatanCukup: !!ingatanCukup },
    tutupPasar: { menitKeTutup, kelompokTutup, tutupWib: jadwalTutup.berubahWib },
    sumber: o.sumber || 'entry langsung', dicatatAt: at, teks };
}
function raporBayanganSesiKalender(tertutup, posisi) {
  const buat = (daftarKunci, kunciDari) => {
    const kelompok = {};
    daftarKunci.forEach((kunci) => {
      const daftar = (tertutup || []).filter((x) => kunciDari(x) === kunci);
      const r = ringkasPosisi(daftar);
      kelompok[kunci] = { kunci, n: r.n, menang: r.menang, kalah: r.kalah, impas: r.impas,
        persenAkurat: r.persenAkurat, pnlBersih: r.pnlBersih, rataR: r.rataR, totalR: r.totalR,
        sampelKecil: r.n < SAMPEL_MIN,
        terbuka: (posisi || []).filter((x) => kunciDari(x) === kunci).length };
    });
    return kelompok;
  };
  const perSesi = buat(SESI_BAYANGAN.map((s) => s.kunci).concat(['tanpa-data']),
    (x) => (x.bayanganSesiKalender && x.bayanganSesiKalender.sesi) || 'tanpa-data');
  const perBerita = buat(['dekat-sebelum', 'dekat-sesudah', 'jauh', 'tanpa-data'],
    (x) => (x.bayanganSesiKalender && x.bayanganSesiKalender.kalender
      && x.bayanganSesiKalender.kalender.kelompokBerita) || 'tanpa-data');
  const perTutup = buat(['tutup-<=60', 'tutup-61-120', 'tutup-121-180', 'tutup->180', 'pasar-tutup', 'tanpa-data'],
    (x) => {
      const tersimpan = x.bayanganSesiKalender && x.bayanganSesiKalender.tutupPasar
        && x.bayanganSesiKalender.tutupPasar.kelompokTutup;
      if (tersimpan) return tersimpan;
      if (!Number.isFinite(x.bukaAt)) return 'tanpa-data';
      const j = jadwalPasarEmas(x.bukaAt);
      if (!j.buka || j.berubahAt == null) return 'pasar-tutup';
      const m = (j.berubahAt - x.bukaAt) / 60000;
      return m <= 60 ? 'tutup-<=60' : m <= 120 ? 'tutup-61-120' : m <= 180 ? 'tutup-121-180' : 'tutup->180';
    });
  const tercatat = (tertutup || []).filter((x) => x.bayanganSesiKalender).length;
  return { perSesi, perBerita, perTutup, tertutupTercatat: tercatat,
    tertutupTanpaData: (tertutup || []).length - tercatat,
    terbukaTercatat: (posisi || []).filter((x) => x.bayanganSesiKalender).length,
    sampelMin: SAMPEL_MIN,
    definisiSesi: 'Sesi sadar DST dari jam kota: London 08.00–17.00 Europe/London, New York 08.00–17.00 America/New_York, Asia 06.00–15.00 WIB sebelum London hidup, sisanya malam sepi. Musim dingin WIB: Asia 06–15, London 15–20, tumpang tindih 20–24, New York 00–05, malam sepi 05–06. Musim panas WIB: Asia 06–14, London 14–19, tumpang tindih 19–23, New York 23–04, malam sepi 04–06.',
    definisiBerita: 'Dekat sebelum = rilis USD berdampak tinggi 31–60 menit lagi (di luar jendela tahan 30 menit). Dekat sesudah = rilis 16–75 menit lalu (≤60 menit sesudah jendela tahan lepas di menit ke-15). Jauh = berikutnya >60 menit lagi dan tidak ada rilis ≤75 menit lalu yang terbaca. Tanpa data = kalender/ingatan belum cukup membuktikan (kalender sumber hanya berisi peristiwa mendatang; bot mengingat peristiwa yang pernah terlihat sejak pencatat ini hidup).',
    definisiTutup: 'Mau tutup pasar (kata Restu 15 Des 2026 03.29 WIB, mau tutup biasanya kenceng): menit ke tutup/jeda berikut 17.00 New York sadar DST, kelompok <=60/61-120/121-180/>180 menit. Hanya dicatat; gerbang jam tutup hanya bila kelompok dekat tutup terbukti lebih buruk pada banyak malam, bukan satu malam.',
    catatan: 'Pencatat bayangan sesi+kalender sejak kata Restu 14 Des 2026 18.39 WIB: hanya dicatat, tidak menahan entry; gerbang berita lama tetap persis. Entry hari ini sebelum pencatat dimulai diisi mundur (backfill) sesinya dari jam entry dan kalender berikutnya dari daftar mendatang yang masih terbaca, berlabel sumbernya; peristiwa yang sudah lewat sebelum pencatat hidup tidak bisa dibuktikan, jadi kelompok beritanya bisa tanpa-data — jujur, tidak dikarang. Kelompok n<20 = sampel kecil, belum vonis.' };
}
function potongan(tertutup) {
  const kelompok = (nama, kunci) => {
    const peta = {};
    tertutup.forEach((p) => { const k = kunci(p); if (k == null) return; (peta[k] = peta[k] || []).push(p); });
    return { nama, baris: Object.entries(peta).map(([k, d]) => {
      const s = ringkasPosisi(d);
      return { kunci: k, n: s.n, persenAkurat: s.persenAkurat, rataR: s.rataR, pnlBersih: s.pnlBersih,
        sampelKecil: s.sampelKecil, peringatan: s.sampelKecil ? 'sampel kecil (n<20) — belum bisa divonis' : '' };
    }).sort((a, b) => b.n - a.n) };
  };
  return [
    kelompok('Per jalur', (p) => p.tf),
    kelompok('Per sisi', (p) => p.sisi),
    /* RAK 28g: jenis mana yang akurat/meleset. Posisi lama tanpa kolom
       jenis memang strategi retest, jadi dihitung retest (bukan dibuang). */
    kelompok('Per jenis rencana', (p) => labelJenisRencana(jenisRencanaDari(p), p.sisi) + ' (' + jenisRencanaDari(p) + ')'),
    kelompok('Per jenis zona', (p) => p.jenisZona),
    kelompok('Per sentuhan zona', (p) => (p.sentuhan >= 3 ? '3+ sentuhan' : '1–2 sentuhan')),
    kelompok('Per sesi WIB', (p) => p.sesi),
    kelompok('Utama vs lawan', (p) => (p.utama ? 'utama' : 'lawan')),
    /* RAK 28j: tambahan/lawan-pendek membantu atau menyakiti — peran
       dicatat saat entry; posisi sebelum 28j tidak ditebak perannya. */
    kelompok('Per peran entry (awal / tambahan / lawan-pendek)', (p) => labelPeranEntry(p.peranEntry)),
    kelompok('Per RSI saat rencana', (p) => (p.rsi == null ? null : p.rsi <= 30 ? 'RSI ≤30' : p.rsi >= 70 ? 'RSI ≥70' : 'RSI 30–70')),
  ];
}
function diagnostik(tertutup) {
  const sl = tertutup.filter((p) => p.sebabTutup === 'SL');
  const slSelesaiBayangan = sl.filter((p) => !p.bayanganAktif);
  const slLaluTp = sl.filter((p) => p.bayanganTpAt != null);
  const kalahAtauWaktu = tertutup.filter((p) => p.sebabTutup !== 'TP');
  const nyaris = kalahAtauWaktu.filter((p) => p.jarakTp > 0 && p.mfeJarak >= 0.8 * p.jarakTp);
  return {
    slTotal: sl.length, slBayanganSelesai: slSelesaiBayangan.length,
    slBayanganJalan: sl.length - slSelesaiBayangan.length,
    slLaluTpTersentuh: slLaluTp.length,
    persenSlLaluTp: slSelesaiBayangan.length ? bulat(slLaluTp.filter((p) => !p.bayanganAktif).length / slSelesaiBayangan.length * 100, 1) : null,
    nyarisTp: nyaris.length, kalahAtauWaktu: kalahAtauWaktu.length,
    persenNyarisTp: kalahAtauWaktu.length ? bulat(nyaris.length / kalahAtauWaktu.length * 100, 1) : null,
    rataMfeR: tertutup.length ? bulat(tertutup.reduce((a, p) => a + (p.jarakSl > 0 ? p.mfeJarak / p.jarakSl : 0), 0) / tertutup.length, 3) : null,
    rataMaeR: tertutup.length ? bulat(tertutup.reduce((a, p) => a + (p.jarakSl > 0 ? p.maeJarak / p.jarakSl : 0), 0) / tertutup.length, 3) : null,
    catatan: 'Bayangan = sesudah SL kena, harga tetap dipantau sampai batas waktu posisi aslinya; TP yang kemudian tersentuh adalah bukti SL mungkin terlalu sempit. Nyaris TP = MFE ≥80% jarak TP tetapi akhirnya kalah/waktu habis; bukti TP mungkin terlalu jauh. Keduanya baru vonis bila sampelnya cukup.',
  };
}
/* RAK 28k: kesimpulan floating/timpa dari data yang dicatat SAAT
   kejadian. "Membantu" = posisi timpa itu sendiri tutup untung
   bersih; bukan klaim buku keseluruhan lebih baik daripada dunia
   tanpa timpa (itu tidak teramati). TP/SL di sini label sesudah
   kejadian untuk rapor, tidak pernah umpan gerbang. */
function kesimpulanFloating(tertutup) {
  const peran = (nama, daftar) => { const r = ringkasPosisi(daftar);
    return { nama, n: r.n, membantu: r.menang, menyakiti: r.kalah, impas: r.impas,
      pnlBersih: r.pnlBersih, rataR: r.rataR, totalR: r.totalR, sampelKecil: r.sampelKecil }; };
  const pemicu = (p) => Array.isArray(p.pemicuSaatFloating) ? p.pemicuSaatFloating : [];
  const sisi = (sebab) => { const d = tertutup.filter((p) => p.sebabTutup === sebab);
    return { n: d.length,
      adaPemicuLain: d.filter((p) => pemicu(p).length).length,
      pemicuMasuk: d.reduce((a, p) => a + pemicu(p).filter((x) => x.hasil === 'masuk').length, 0),
      pemicuDitahan: d.reduce((a, p) => a + pemicu(p).filter((x) => x.hasil === 'ditahan').length, 0),
      pemicuDilewati: d.reduce((a, p) => a + pemicu(p).filter((x) => x.hasil === 'dilewati').length, 0),
      tanpaCatatanFloating: d.filter((p) => !Array.isArray(p.pemicuSaatFloating)).length }; };
  return {
    tambahan: peran('tambahan searah', tertutup.filter((p) => p.peranEntry === 'tambahan')),
    lawanPendek: peran('lawan-pendek', tertutup.filter((p) => p.peranEntry === 'lawan-pendek')),
    sesudahSl: peran('entry sesudah SL terakhir', tertutup.filter((p) => p.tutupTerakhirSebelumBuka && p.tutupTerakhirSebelumBuka.sebabTutup === 'SL')),
    tp: sisi('TP'), sl: sisi('SL'),
    catatan: 'TP/SL baru diketahui sesudahnya: baris ini rapor perjalanan yang dicatat saat floating, bukan sinyal mundur dan bukan bukti menimpa saat itu pasti untung. Timpa hanya pernah terjadi dari pemicu candle tertutup saat itu juga. n<20 = catatan, bukan pola; aturan tidak diubah otomatis dari sampel kecil.',
  };
}
/* RAK 29d — RAPOR SENSITIVITAS L461 (12 Des 2026, PAKET 4; Restu setuju
   rapor yang sengaja dibuat lebih buruk). Pelajaran L461 Trenches:
   kertas pump.fun $100 -> $1.152,50 lulus, tapi harga masuk 2x harga
   lahir membalik jadi -$2.063,75 — yang membunuh harga masuk yang tak
   akan pernah didapat nyata. Bot ini masuk di bid/ask biquote yang
   dilebarkan lantai $0,35 + selisih eksekusi $0,05/ons/sisi PERKIRAAN;
   harga PrimeXBT sungguhan belum pernah dibayar. Jadi posisi tertutup
   yang SAMA dihitung ulang lebih buruk: entry $0,20/$0,50/$1,00 per ons
   merugikan (long lebih mahal, short lebih murah; ini TAMBAHAN di atas
   selisih $0,05 yang sudah dipotong), spread 2x, dan gabungan
   $0,50 + spread 2x. RAPOR SAJA: tidak pernah jadi gerbang entry,
   pengubah lot/pagar/aturan otomatis, atau sinyal.

   RUMUS PERSIS, tanpa rumus PnL kedua. tutupPosisi mencatat
   pnl = pnlHarga(sisi, entry, hargaKeluar, ons) - komisi, dan entry/
   hargaKeluar tercatat SUDAH memuat sisi bid/ask efektif + selisih
   $0,05/ons merugikan di tiap sisi. Skenario hanya menggeser harga
   tercatat itu ke arah merugikan lalu memakai pnlHarga yang SAMA:
     pnl' = pnl tercatat + [pnlHarga(entry', keluar') - pnlHarga(entry, keluar)]
   Jadi komisi/biaya lama tidak dihitung ulang dari kolom bulat, dan
   skenario nol = angka asli PERSIS (teruji kesetaraannya dengan
   ringkasPosisi). Menang/kalah/impas juga ringkasPosisi yang sama
   (ambang ±$0,005). R' = pnl' / risikoDolar terencana ASLI (pembaginya
   sengaja tetap supaya sebanding; di dunia nyata entry lebih buruk
   ikut mengubah jarak SL — lihat batas jujur). Ekuitas andaikata =
   modal awal putaran + PnL skenario posisi tertutup yang tersimpan.

   SPREAD 2x TIDAK DOBEL, TIDAK SETENGAH. PnL asli sudah membayar
   SETENGAH spread efektif di entry (long di ask = mid + spread/2,
   short di bid = mid - spread/2) dan SETENGAH spread keluar di sisi
   keluar. Spread 2x di dua sisi dengan harga tengah tetap berarti
   entry digeser merugikan spreadEntry/2 lagi dan keluar
   spreadKeluar/2 lagi: tambahan biaya = (spreadEntry+spreadKeluar)/2
   x ons. Bila dua-duanya $0,35, tambahannya $0,35/ons — persis biaya
   spread total yang sudah tercatat (biayaSpread), bukan $0,70 (itu
   mendobel dua kali) dan bukan $0,175 (itu cuma satu sisi). Spread
   keluar yang panik ikut apa adanya dari kolomnya, tidak diganti
   spread entry.

   YANG TIDAK BISA BERLABEL TIDAK BISA. Skenario hanya dihitung bila
   SEMUA posisi tertutup punya kolomnya (dasar: sisi/entry/hargaKeluar/
   ons/pnl; spread: spread efektif entry + spread keluar tercatat).
   Jumlah sebagian tidak dipajang sebagai total putaran, kolom warisan
   yang hilang tidak ditebak nol/lantai. R tidak bisa bila ada posisi
   tanpa risikoDolar. Posisi JALAN tidak ikut sama sekali. n<20 =
   catatan, bukan vonis (SAMPEL_MIN yang sama). */
const SKENARIO_SENSITIVITAS = [
  { kunci: 'asli', nama: 'Asli tercatat (skenario nol)', entryBuruk: 0, spread2x: false,
    penjelasan: 'Harga yang benar-benar dicatat bot: bid/ask efektif + selisih perkiraan $0,05/ons per sisi.' },
  { kunci: 'entry-020', nama: 'Entry lebih buruk $0,20/ons', entryBuruk: 0.20, spread2x: false,
    penjelasan: 'Pagar Restu: long masuk $0,20/ons lebih mahal, short $0,20/ons lebih murah, di atas selisih yang sudah dipotong. Di 0,1 ons = 2 USC per posisi.' },
  { kunci: 'entry-050', nama: 'Entry lebih buruk $0,50/ons', entryBuruk: 0.50, spread2x: false,
    penjelasan: 'Selisih masuk yang lebih kasar, mis. harga broker/eksekusi meleset lebih jauh dari biquote. Di 0,1 ons = 5 USC per posisi.' },
  { kunci: 'entry-100', nama: 'Entry lebih buruk $1,00/ons', entryBuruk: 1.00, spread2x: false,
    penjelasan: 'Ujung kasar: $1,00/ons lebih buruk tiap entry. Di 0,1 ons = 10 USC per posisi.' },
  { kunci: 'spread-2x', nama: 'Spread 2× di dua sisi', entryBuruk: 0, spread2x: true,
    penjelasan: 'Spread efektif tercatat tiap posisi digandakan di entry DAN keluar, harga tengah tetap: tambahan (spread entry + spread keluar)/2 × ons.' },
  { kunci: 'gabungan-050-spread-2x', nama: 'Gabungan: entry $0,50/ons + spread 2×', entryBuruk: 0.50, spread2x: true,
    penjelasan: 'Dua keburukan sekaligus. Berlabel gabungan supaya tidak dibaca sebagai skenario tunggal.' },
];
const RUMUS_SENSITIVITAS = 'PnL asli sudah membayar setengah spread efektif di entry (long di ask, short di bid) dan setengah spread keluar di sisi keluar, plus selisih perkiraan $0,05/ons per sisi. Skenario entry menggeser entry tercatat merugikan sebesar angkanya (long lebih mahal, short lebih murah). Spread 2× dengan harga tengah tetap menggeser entry spread-entry/2 dan keluar spread-keluar/2 lagi, jadi tambahan biayanya (spread entry + spread keluar)/2 × ons — bila dua-duanya $0,35, tambahannya $0,35/ons, persis biaya spread total yang sudah tercatat, bukan $0,70 dan bukan $0,175. Hitungannya memakai fungsi PnL bot yang sama di atas PnL tercatat, jadi skenario nol persis angka asli. R memakai risiko terencana asli sebagai pembagi. Ekuitas andaikata = modal awal putaran + PnL skenario posisi tertutup yang tersimpan (simpanan berpagar 1.000 posisi).';
const CATATAN_JUJUR_SENSITIVITAS = 'Ini hitung ulang posisi yang SAMA, bukan simulasi broker: di dunia nyata harga yang lebih buruk juga mengubah entry mana yang lolos gerbang RR/spread/pagar, kapan SL/TP kena, gap, dan posisi mana yang lahir sama sekali. Jadi ini pagar bawah kasar untuk melihat seberapa tipis tepinya, bukan ramalan hasil PrimeXBT. Posisi yang sedang jalan tidak ikut (hanya tertutup). Rapor ini tidak mengubah gerbang, lot, pagar, atau aturan apa pun secara otomatis.';
function sensitivitasL461(daftar, modalAwal) {
  const semua = Array.isArray(daftar) ? daftar : [];
  const n = semua.length;
  const spreadEntryDari = (p) => (Number.isFinite(p.spreadEfektifEntry) ? p.spreadEfektifEntry : p.spreadEntry);
  const dasarBisa = (p) => p && (p.sisi === 'long' || p.sisi === 'short')
    && Number.isFinite(p.entry) && Number.isFinite(p.hargaKeluar)
    && Number.isFinite(p.ons) && p.ons > 0 && Number.isFinite(p.pnl);
  const spreadBisa = (p) => dasarBisa(p)
    && Number.isFinite(spreadEntryDari(p)) && spreadEntryDari(p) >= 0
    && Number.isFinite(p.spreadKeluar) && p.spreadKeluar >= 0;
  const nDasar = semua.filter(dasarBisa).length;
  const nSpread = semua.filter(spreadBisa).length;
  const rBisa = n > 0 && semua.every((p) => Number.isFinite(p.risikoDolar) && p.risikoDolar > 0);
  const pnlSkenario = (p, s) => {
    const long = p.sisi === 'long';
    const geserEntry = s.entryBuruk + (s.spread2x ? spreadEntryDari(p) / 2 : 0);
    const geserKeluar = s.spread2x ? p.spreadKeluar / 2 : 0;
    const entryBaru = long ? p.entry + geserEntry : p.entry - geserEntry;
    const keluarBaru = long ? p.hargaKeluar - geserKeluar : p.hargaKeluar + geserKeluar;
    return bulat(p.pnl + pnlHarga(p.sisi, entryBaru, keluarBaru, p.ons)
      - pnlHarga(p.sisi, p.entry, p.hargaKeluar, p.ons), 4);
  };
  const asliPnl = nDasar === n && n > 0 ? bulat(semua.reduce((a, p) => a + p.pnl, 0), 4) : null;
  let ringkasAsli = null;
  const skenario = SKENARIO_SENSITIVITAS.map((s) => {
    const nBisa = s.spread2x ? nSpread : nDasar;
    const dasar = { kunci: s.kunci, nama: s.nama, penjelasan: s.penjelasan,
      entryBurukPerOns: s.entryBuruk, spread2x: s.spread2x, n, nBisa, nTidakBisa: n - nBisa };
    if (!n) return Object.assign(dasar, { bisa: false,
      sebabTidakBisa: 'belum ada posisi tertutup', vonis: 'belum ada posisi tertutup' });
    if (nBisa < n) return Object.assign(dasar, { bisa: false,
      sebabTidakBisa: (n - nBisa) + ' dari ' + n + ' posisi tertutup tidak punya kolom '
        + (s.spread2x && nDasar === n ? 'spread efektif entry/keluar tercatat' : 'dasar (sisi/entry/harga keluar/ons/PnL)')
        + ' — total putaran tidak dikarang dari sebagian',
      vonis: 'tidak bisa dihitung' });
    const baris = semua.map((p) => {
      const pnl = pnlSkenario(p, s);
      return { pnl, pnlAsli: p.pnl,
        /* Skenario nol memakai R tercatat bila ada, supaya persis asli. */
        r: !rBisa ? null : (s.kunci === 'asli' && Number.isFinite(p.r) ? p.r : bulat(pnl / p.risikoDolar, 3)) };
    });
    const r = ringkasPosisi(baris);
    if (s.kunci === 'asli') ringkasAsli = r;
    const a = ringkasAsli || r;
    const arahAngka = s.kunci === 'asli'
      ? (r.pnlBersih > 0 ? 'positif tercatat' : r.pnlBersih < 0 ? 'negatif tercatat' : 'nol tercatat')
      : (asliPnl > 0 && r.pnlBersih < 0 ? 'berbalik negatif'
        : asliPnl > 0 && r.pnlBersih === 0 ? 'untung habis ke nol'
        : r.pnlBersih > 0 ? 'tetap positif'
        : 'asli sudah ' + (asliPnl < 0 ? 'negatif' : 'nol') + ', skenario ini hanya lebih buruk');
    return Object.assign(dasar, { bisa: true, sebabTidakBisa: '',
      pnlBersih: r.pnlBersih, pnlUsc: bulat(r.pnlBersih * 100, 2),
      ekuitasAndaikan: Number.isFinite(modalAwal) ? bulat(modalAwal + r.pnlBersih, 4) : null,
      ekuitasAndaikanUsc: Number.isFinite(modalAwal) ? bulat((modalAwal + r.pnlBersih) * 100, 2) : null,
      menang: r.menang, kalah: r.kalah, impas: r.impas, persenAkurat: r.persenAkurat,
      berubah: { menang: r.menang - a.menang, kalah: r.kalah - a.kalah, impas: r.impas - a.impas,
        menangJadiKalah: baris.filter((x) => x.pnlAsli > 0.005 && x.pnl < -0.005).length,
        menangJadiImpas: baris.filter((x) => x.pnlAsli > 0.005 && x.pnl >= -0.005 && x.pnl <= 0.005).length },
      rataR: rBisa ? r.rataR : null, totalR: rBisa ? r.totalR : null,
      rSebab: rBisa ? '' : 'R tidak bisa: ada posisi tertutup tanpa risikoDolar terencana tercatat',
      arahAngka,
      vonis: n < SAMPEL_MIN ? 'sampel terlalu kecil (n<' + SAMPEL_MIN + ') — catatan, bukan vonis' : arahAngka });
  });
  const cari = (k) => skenario.find((x) => x.kunci === k);
  const s020 = cari('entry-020');
  let kalimatRestu;
  if (!n) kalimatRestu = 'Belum ada posisi tertutup, jadi belum ada yang bisa dibuat lebih buruk. Rapor ini terisi sendiri begitu posisi pertama tutup.';
  else if (!s020.bisa) kalimatRestu = 'Rapor sensitivitas putaran ini tidak bisa dihitung utuh: ' + s020.sebabTidakBisa + '. Angka yang kurang tidak ditebak.';
  else if (asliPnl <= 0) kalimatRestu = 'Rapor aslinya sendiri belum untung (' + f2(asliPnl * 100) + ' USC dari ' + n + ' posisi tertutup) — belum layak uang nyata; skenario buruk di bawah hanya menunjukkan seberapa lebih dalam bila harga nyata lebih jelek.';
  else if (n < SAMPEL_MIN) kalimatRestu = 'Baru ' + n + ' posisi tertutup (butuh ' + SAMPEL_MIN + ') — ini catatan, bukan vonis, dan belum layak uang nyata.'
    + (s020.pnlBersih < 0 ? ' Tanda bahaya awal: entry $0,20/ons lebih buruk saja sudah membalik catatannya jadi negatif (' + f2(s020.pnlUsc) + ' USC).'
      : s020.pnlBersih === 0 ? ' Entry $0,20/ons lebih buruk saja sudah menghabiskan catatannya ke nol.'
      : ' Catatan sementaranya masih positif sesudah entry $0,20/ons lebih buruk (' + f2(s020.pnlUsc) + ' USC), tapi sampel sekecil ini belum membuktikan apa-apa.');
  else if (s020.pnlBersih < 0) kalimatRestu = 'BELUM LAYAK UANG NYATA: entry $0,20/ons lebih buruk saja sudah membalik hasilnya jadi negatif (' + f2(asliPnl * 100) + ' USC asli menjadi ' + f2(s020.pnlUsc) + ' USC), apa pun angka kertas aslinya. Tepi setipis itu hilang di selisih harga broker yang belum pernah kita bayar.';
  else if (s020.pnlBersih === 0) kalimatRestu = 'BELUM LAYAK UANG NYATA: entry $0,20/ons lebih buruk saja menghabiskan seluruh untung kertasnya ke nol.';
  else {
    const berbalik = skenario.filter((x) => x.bisa && x.kunci !== 'asli' && x.kunci !== 'entry-020' && x.pnlBersih < 0);
    const takBisa = skenario.filter((x) => !x.bisa);
    kalimatRestu = 'Lolos pagar $0,20/ons (masih ' + f2(s020.pnlUsc) + ' USC dari ' + f2(asliPnl * 100) + ' USC asli, n=' + n + ')'
      + (berbalik.length ? ', tapi berbalik negatif di: ' + berbalik.map((x) => x.nama.toLowerCase() + ' (' + f2(x.pnlUsc) + ' USC)').join(', ') + '. Tepinya ada, tapi tipis di skenario itu.'
        : ' dan tetap positif di semua skenario yang bisa dihitung di bawah. Itu pagar bawah kasar yang lolos, bukan jaminan hasil broker.')
      + (takBisa.length ? ' Skenario yang tidak bisa dihitung berlabel apa adanya, tidak dianggap lolos.' : '');
  }
  return { n, sampelKecil: n < SAMPEL_MIN, sampelMin: SAMPEL_MIN,
    modalAwal: Number.isFinite(modalAwal) ? modalAwal : null,
    skenario, kalimatRestu, rumus: RUMUS_SENSITIVITAS, catatanJujur: CATATAN_JUJUR_SENSITIVITAS };
}
/* Pelajaran HANYA dari sampel cukup (n>=20). n kecil tidak dikarang. */
function pelajaran(tertutup) {
  const hasil = [];
  if (tertutup.length < SAMPEL_MIN) {
    return ['Belum ada pelajaran yang jujur: posisi tertutup baru ' + tertutup.length + '/' + SAMPEL_MIN
      + '. Butuh ' + (SAMPEL_MIN - tertutup.length) + ' posisi tertutup lagi sebelum potongan mana pun boleh divonis — angka di bawah ini baru catatan, bukan kesimpulan.'];
  }
  potongan(tertutup).forEach((g) => {
    const cukup = g.baris.filter((b) => !b.sampelKecil);
    cukup.forEach((b) => {
      if (b.rataR != null && b.rataR <= -0.15) hasil.push(g.nama + ' "' + b.kunci + '" merugi rata-rata ' + b.rataR + 'R dari ' + b.n + ' posisi (' + b.persenAkurat + '% akurat) — kandidat pertama untuk diperketat atau dilewati.');
      else if (b.rataR != null && b.rataR >= 0.15) hasil.push(g.nama + ' "' + b.kunci + '" menghasilkan rata-rata +' + b.rataR + 'R dari ' + b.n + ' posisi (' + b.persenAkurat + '% akurat) — pola yang layak dipertahankan.');
    });
  });
  const d = diagnostik(tertutup);
  if (d.slBayanganSelesai >= SAMPEL_MIN && d.persenSlLaluTp >= 40)
    hasil.push(d.persenSlLaluTp + '% posisi yang kena SL kemudian menyentuh TP-nya sebelum batas waktu (' + d.slBayanganSelesai + ' bayangan selesai) — SL kemungkinan terlalu sempit untuk derau jalur ini.');
  if (d.kalahAtauWaktu >= SAMPEL_MIN && d.persenNyarisTp >= 30)
    hasil.push(d.persenNyarisTp + '% posisi kalah/waktu sempat mencapai ≥80% jarak TP (' + d.kalahAtauWaktu + ' posisi) — TP sebelum tembok mungkin masih terlalu jauh.');
  if (!hasil.length) hasil.push('Sampel total sudah ' + tertutup.length + ', tetapi belum ada potongan n≥20 yang rata-rata R-nya menjauh cukup dari nol (±0,15R) untuk jadi pelajaran. Terus kumpulkan, jangan ubah aturan dari derau.');
  return hasil;
}

function corongJenisKosong() {
  return { dinilai: 0, layak: 0, bersenjata: 0, terpicu: 0, masuk: 0, dilewati: 0, ditahan: 0, kedaluwarsa: 0, gugur: 0, dibatalkan: 0,
    mustahilSpread: 0 /* RAK 29c: layak tapi ATR beku mustahil lolos gerbang spread */ };
}
function corongKosong() {
  return { dinilai: 0, layak: 0, rencanaDibuat: 0, terpicu: 0, masuk: 0, dilewati: 0, kedaluwarsa: 0, gugur: 0, dibatalkan: 0, sebabDilewati: {},
    mustahilSpread: 0,
    perJenis: { retest: corongJenisKosong(), 'jebol-retest': corongJenisKosong(), momentum: corongJenisKosong() } };
}
/* Keadaan lama (sebelum RAK 28g) tidak punya corong per jenis: diisi
   kosong mulai sekarang, angka lama TIDAK ditebak ke jenis mana pun
   (corong total lama tetap utuh apa adanya). */
function pastikanCorong(c) {
  /* RAK 29c: kolom total baru (mustahilSpread) juga diisi kosong untuk
     keadaan lama — tanpa ini hitungan pertamanya NaN. */
  const perJenisLama = c.perJenis, sebabLama = c.sebabDilewati;
  Object.assign(c, Object.assign(corongKosong(), c));
  c.perJenis = perJenisLama || { retest: corongJenisKosong(), 'jebol-retest': corongJenisKosong(), momentum: corongJenisKosong() };
  c.sebabDilewati = sebabLama || {};
  JENIS_RENCANA.forEach((j) => { c.perJenis[j] = Object.assign(corongJenisKosong(), c.perJenis[j] || {}); });
  return c;
}
/* ISI ULANG OTOMATIS + ARSIP PEMBANDING (kata Restu 15 Des 2026
   03.38 WIB: "Setiap saldo yang habis kamu langsung isi ulang dan
   selalu simpan arsip nya model yang sudah untuk pembanding").
   Potret parameter model dibekukan di tiap putaran sejak lahir dan
   ikut masuk arsip, supaya putaran yang sudah jalan bisa
   dibandingkan modelnya walau parameter berubah sesudahnya. */
function potretParameterModel() {
  return { logika: LOGIKA_PUTARAN, modelAkun: MODEL_AKUN,
    modalAwal: MODAL_AWAL, target: TARGET, lantaiHabis: LANTAI_HABIS,
    lotDasar: LOT_DASAR, onsPerLotCent: ONS_PER_LOT_CENT,
    slMin: BRUTAL_SL_MIN, slMaks: BRUTAL_SL_MAKS, slMaksAtr: BRUTAL_SL_MAKS_ATR,
    tpMin: BRUTAL_TP_MIN, tpMaksAtr: BRUTAL_TP_MAKS_ATR, rrTanpaTembok: BRUTAL_RR_TANPA_TEMBOK,
    trailingAktifJarak: TRAILING_AKTIF_JARAK, trailingJarak: TRAILING_JARAK,
    trailingLantaiProfit: TRAILING_LANTAI_PROFIT,
    tpGeserSisa: TP_GESER_SISA, tpGeserDepan: TP_GESER_DEPAN, tpGeserCap: TP_GESER_CAP,
    maksPosisiTerbuka: MAKS_POSISI_TERBUKA, maksSearahTerbuka: MAKS_SEARAH_TERBUKA,
    jedaAntarEntryMenit: JEDA_ANTAR_ENTRY_MS / 60000,
    momentumBadanMin: MOMENTUM_BADAN_MIN, momentumBadanAtr: MOMENTUM_BADAN_ATR,
    momentumBadanRange: MOMENTUM_BADAN_RANGE, momentumUjungMaksAtr: MOMENTUM_UJUNG_MAKS_ATR,
    momentumSpreadMaks: MOMENTUM_SPREAD_MAKS,
    lantaiSpread: LANTAI_SPREAD, selisihPerOns: SELISIH_PER_ONS, komisiPersen: KOMISI_PERSEN,
    batasPosisiMenit: { M1: JALUR.M1.batasPosisi / 60000, M5: JALUR.M5.batasPosisi / 60000 },
    gerbang: 'momentum melawan EMA21 M5 ditahan; momentum melawan arah H1 ditahan (audit 15 Des 11.45, putaran 8 n23 PnL -$55,16); short di dalam zona demand/batal wajib konfirmasi H1 turun, H1 naik/netral/belum terbaca ditahan (audit konfirmasi demand 15 Des 12.59); long di dalam zona supply hanya BAYANGAN berlabel belum gerbang (uji cermin 15 Des 13.13 ditolak: M1 tertahan n0, M5 n2 keduanya menang, sampel kecil membunuh kemenangan); label gerbang + sinyal tertahan terakhir ikut laporanPantau token-gated sejak 15 Des 13.13; tarikan balik kuat jauh EMA ditahan; TP menembus tembok zona bedah ditahan; re-entry searah badan kedipan <$0,80 sesudah kalah ditahan (tetap brutal: flip/badan kuat/sesudah menang bebas); berita USD berdampak tinggi tahan 30 mnt sebelum-15 mnt sesudah; spread panik/volatilitas ledakan ditahan; sinyal ujung >0,8xATR kedaluwarsa; UJUNG KUMULATIF 15 Des 14.07: jarak dari buka rangkaian searah candle sebelumnya >1,2xATR + melewati tutup rangkaian ditahan berlabel semua metode kecuali zona-pantulan (kasus tangkap atas 3703,74, simulasi membaik 4/4); TP POTONG TEMBOK min $2,00: entry awal TP dipotong tembok-0,15 berlabel supaya buy candle sebelumnya tidak terlewat lalu mengejar ujung; DINI PER TICK: momentum berjalan umur min 1,5dtk + persistensi 3 tick searah, ambang badan tetap; MULTI-METODE paralel 15 Des 13.57: balik-engulfing>=0,80 + zona-pantulan + WPR/AO jalur mandiri tiap tick (konfirmasi sendiri, bebas gerbang arah M5/H1, pagar bersama tetap), exit sama trailing aktif $0,50/jarak $0,50 semua metode (Restu 14.46 amankan seminimal $0,50); lawan-arah balik/zona trailing aktif jarak $0,50 ambil $1 kotor cepat + jeda lawan 30 detik; maks 3 posisi/2 searah posisi ke-3 wajib lawan (Restu 15 Des 14.01); lantai kunci trailing adaptif spread entry+0,20 min 0,55 supaya spread lebar tetap untung bersih >=$1 (Restu 14.03); RE-ENTRY SEARAH SESUDAH MENANG TRAILING jeda 30 detik badan kuat >=$0,80 (audit candle turun besar 14.18, simulasi M5 membaik dua jalur M1 netral, ujung kumulatif tetap menahan); SWEEP-LAWAN overbought/oversold RSI/WPR tarikan ekstrem >=$0,80 TP dekat entry pertama lawan sebelum SL pertama SL ketat maks $1,50 trailing aktif $0,50 (Restu 14.18-14.25, uji kertas berlabel per metode); TP POTONG/SWEEP TIDAK DITIMPA lantai TP $4 lawan-pendek dan TP-geser dicap di TP potong/entry pertama (audit 15 Des 14.40 kasus 3700,04->3699,23, ketukan Restu 15.22); NEWS-HAJAR/PPI SATU MALAM 15 Des 20.00-20.45 WIB (ketukan Restu 15.52): pengecualian gerbang berita hanya jendela PPI itu, entry berlabel news-hajar/PPI, pagar spread panik/ujung kumulatif/maks posisi/SL cap tetap, di luar jendela gerbang 30/15 otomatis kembali; TP BERGERAK PENUH 15 Des 16.05 WIB (perintah Restu): cap TP-geser entry+/-$8 menjadi entry+/-$100 (10.000 poin, setara profit maks 100 UTC=$1 lot 0,01 cent), berlabel tp-bergerak-penuh, TP potong tembok/sweep-lawan tetap tercap di tempatnya, simulasi replay jurnal M1+M5 dua jalur identik cap lama karena TP tidak pernah kena; GERBANG TUMPUKAN MOMENTUM 15 Des 16.22: momentum wajib tumpukan EMA20/50+RSI50 searah candle tertutup, tanpa/belum terbaca ditahan berlabel (jurnal searah n10 +$9,85 vs tidak n15 -$26,81, replay M1+M5 dua jalur membaik 4/4), jalur metode lain tetap brutal; BAYANGAN SL MENYUSUT 15 Des 16.26 (celah Restu): MFE>=$0,30 SL bayangan entry+/-0,05, trailing $0,50 ambil alih, SL nyata tidak diubah (replay tidak konsisten, trailing longgar memburuk total 4/4), dinilai delta bayangan',
    isiUlangOtomatis: 'saldo habis (ekuitas <= lantai $' + LANTAI_HABIS + ') atau target $' + TARGET + ' tercapai: posisi jalan diselesaikan dulu, putaran diarsip utuh, putaran baru $' + MODAL_AWAL + ' mulai sendiri tanpa ketukan (saklar berhenti Restu tetap menang)' };
}
function labelModelDari(logika, parameter) {
  if (logika === LOGIKA_PUTARAN || (typeof logika === 'string' && logika.indexOf('mode5-brutal-lebar') === 0))
    return 'Mode 5 · BRUTAL LEBAR saldo $100 · lot 2 · TP lantai 4,00 · SL lantai 2,50 · trailing $0,50/$0,50';
  if (logika === 'mode-rem-flip-range-20261214')
    return 'Mode 4 · rem flip 15 mnt + saringan range · lot 0,50 · TP lantai 1,60 · SL 1,00';
  if (logika === 'mode-ketiga-lot05-20261214')
    return 'Mode 3 · lot 0,50 · TP lantai 1,60 · SL 1,00 · analisis singkat';
  if (logika === 'minim-kalah-v2-20261214')
    return 'Mode 2 · minim-kalah cepat + frekuensi dikurangi · lot 0,10 · TP lantai 1,30 · SL 1,00';
  if (parameter && parameter.logika) return labelModelDari(parameter.logika, null);
  return 'Mode 1 · brutal awal (termasuk sebelum brutal) · lot 0,10 · TP lantai 0,65→1,30';
}
function keadaanAwal(now) {
  return { versi: 1, hidup: true, urutan: 0,
    putaran: { nomor: 1, mulaiAt: now, modalAwal: MODAL_AWAL, target: TARGET, selesai: null, model: MODEL_AKUN, logika: LOGIKA_PUTARAN, lotDasar: LOT_DASAR, tpMin: BRUTAL_TP_MIN, slMin: BRUTAL_SL_MIN,
      parameterModel: potretParameterModel(), isiUlangOtomatis: true },
    arsip: [], ekuitas: MODAL_AWAL, puncakEkuitas: MODAL_AWAL, drawdownTerbesar: 0,
    hari: { tanggal: tanggalWib(now), modalAwal: MODAL_AWAL },
    jedaSampai: null, jedaSebab: '', slBeruntun: 0,
    rencana: [], posisi: [], tertutup: [], sinyal: [],
    corong: { M1: corongKosong(), M5: corongKosong() },
    entryTotal: { M1: 0, M5: 0 }, terakhirCandle: {}, jedaRencana: {}, terakhirEntryAt: null, entryTerakhirSisi: null, /* rem flip 17.51: sisi entry terakhir */
    analisis: {}, galat: {}, evaluasiTerakhir: null, kalenderGalat: '', migrasiCentMenunggu: false,
    kalenderIngatan: [], kalenderIngatanMulaiAt: null, /* bayangan sesi/kalender: peristiwa USD tinggi yang pernah terlihat (sumber kalender hanya mendatang) */
    reentryCepat: { antre: [], terakhirEntryAt: null,
      statistik: { antre: 0, masuk: 0, dilewati: 0, kedaluwarsa: 0 } }, /* antre re-entry sesudah TP/SL/waktu, 14 Des 14.49 WIB */
    mustahilSpreadAktif: {} /* RAK 29c: episode ATR-rendah per jalur, sinyal sekali per episode */ };
}

function buatBotKertas(deps) {
  const berkas = path.join(deps.dataDir, 'bot-kertas-xau.json');
  let state = keadaanAwal(Date.now());
  let berkasPeringatan = '';
  try {
    const j = JSON.parse(fs.readFileSync(berkas, 'utf8'));
    if (j && j.versi === 1 && Array.isArray(j.tertutup) && Array.isArray(j.posisi) && j.putaran) state = Object.assign(keadaanAwal(Date.now()), j);
    else throw new Error('bentuk tidak dikenal');
  } catch (e) {
    if (e.code !== 'ENOENT') {
      try { fs.renameSync(berkas, berkas + '.rusak-' + Date.now()); } catch (_) {}
      berkasPeringatan = 'Berkas bot kertas lama rusak dan disingkirkan utuh (tidak ditimpa); bot mulai dari putaran kosong.';
      console.log('[bot-kertas] berkas rusak disingkirkan:', e.message);
    }
  }
  /* RAK 28g keadaan lama: rencana tanpa kolom jenis diberi jenis
     warisan yang jujur — strategi sebelum 28g memang HANYA retest
     zona, jadi 'retest' + penanda warisan, level/kedaluwarsa/rapornya
     tidak diubah sehuruf pun. Posisi terbuka lama selesai dengan
     aturannya sendiri (jenisnya ikut dilabeli retest untuk rapor,
     itu memang asalnya). Corong per jenis mulai kosong. */
  if (state.putaran && !state.putaran.parameterModel) {
    state.putaran.parameterModel = potretParameterModel();
    state.putaran.parameterModelDicatatAt = Date.now();
    state.putaran.parameterModelCatatan = 'Potret parameter dicatat 15 Des 2026 saat isi ulang otomatis dipasang di tengah putaran ini; gerbang/parameter bisa berubah selama putaran berjalan, bukti per entry tetap di riwayat posisi.';
    state.putaran.isiUlangOtomatis = true;
  }
  Object.values(state.corong || {}).forEach(pastikanCorong);
  (state.rencana || []).concat(state.posisi || []).forEach((r) => {
    if (!r.jenisRencana) { r.jenisRencana = 'retest'; r.labelJenis = labelJenisRencana('retest', r.sisi); r.warisan = true; }
    if (r.zonaP == null && Number.isFinite(r.zonaA) && Number.isFinite(r.zonaB)) r.zonaP = (r.zonaA + r.zonaB) / 2;
  });
  /* MODE BRUTAL mulai sekali: rencana bersenjata lama (TP/SL lama)
     dibatalkan berlabel supaya parameter brutal berlaku bersih;
     saldo, riwayat tertutup, corong TIDAK direset. */
  if (!state.modeBrutal) {
    state.modeBrutal = { mulaiAt: Date.now(), mulaiWib: jamWib(Date.now()),
      ekuitasAwal: bulat(state.ekuitas, 4),
      catatan: 'Ketukan eksplisit Restu 14 Des 2026 14.26 WIB: bot utama jadi brutal, uji 19 Des batal. Pagar harian 20% + jeda 4 SL dihapus, SL maks 0,40xATR, TP maks 0,60xATR, maks 10 posisi, 2 entry/candle/jalur, lot tetap 0,10, tanpa martingale. Saldo/riwayat lanjut.' };
    (state.rencana || []).forEach((r) => (state.sinyal = state.sinyal || []).push(
      { at: Date.now(), tf: r.tf, sisi: r.sisi, hasil: 'dibatalkan', sebab: 'mode brutal mulai — rencana TP/SL lama dibatalkan, analisis segar mempersenjatai ulang', rencanaId: r.id }));
    state.rencana = []; state.jedaSampai = null; state.jedaSebab = '';
  }
  let simpanTerakhir = 0;
  function simpan(paksa) {
    const now = Date.now();
    if (!paksa && now - simpanTerakhir < 5000) return true;
    try {
      fs.mkdirSync(deps.dataDir, { recursive: true, mode: 0o700 });
      const tmp = berkas + '.tmp-' + process.pid;
      fs.writeFileSync(tmp, JSON.stringify(state, null, 1), { mode: 0o600 });
      fs.renameSync(tmp, berkas);
      simpanTerakhir = now; return true;
    } catch (e) { console.log('[bot-kertas] gagal menyimpan:', e.message); return false; }
  }
  const idBaru = (awalan) => awalan + '-' + (++state.urutan) + '-' + Date.now().toString(36);
  function catatSinyal(s) {
    state.sinyal.push(s);
    if (state.sinyal.length > MAKS_SINYAL) state.sinyal = state.sinyal.slice(-MAKS_SINYAL);
  }
  function tickSegar(now) {
    let t = null;
    try { t = deps.tick(); } catch (_) { t = null; }
    if (!t || !Number.isFinite(t.bid) || !Number.isFinite(t.ask) || t.ask < t.bid) return null;
    const umur = now - (t.receivedAt || 0);
    /* Lantai bukti MT5 hanya untuk putaran model ini; putaran lama yang
       masih menunggu migrasi selesai dengan spread mentah model lamanya,
       rapornya tidak diubah di tengah jalan. */
    const e = state.putaran.model === MODEL_AKUN ? spreadEfektif(t.bid, t.ask)
      : { bid: t.bid, ask: t.ask, mid: (t.bid + t.ask) / 2, spread: t.ask - t.bid,
          bidMentah: t.bid, askMentah: t.ask, spreadMentah: t.ask - t.bid, lantaiDipakai: false };
    return Object.assign({}, t, e, { umurMs: umur, segar: umur >= -5000 && umur <= TICK_SEGAR_MS });
  }
  let kalenderCache = { at: 0, events: null, galat: '' };
  /* Cache candle di memori saja (tidak ikut berkas keadaan): grafik
     Ruang Pemilik menggambar data PERSIS yang dinilai bot, tanpa
     menambah beban sumber harga. */
  const cacheCandle = {};
  /* Ember candle M1 berjalan dari tick yang diterima bot (memori
     saja): jangkar arah re-entry cepat. Buka menit disemai candle
     berjalan sumber dari cacheCandle bila menitnya sama; selain itu
     tick pertama menit itu, sumbernya dicatat apa adanya. */
  let emberM1 = null;
  let kalenderMintaTerakhir = 0;
  function perbaruiEmberM1(t, now) {
    const tMulai = Math.floor(now / JALUR.M1.langkah) * JALUR.M1.langkah;
    if (emberM1 && emberM1.t === tMulai && emberM1.terakhirTickAt === now && emberM1.c === t.mid)
      return emberM1; /* tick yang sama dinilai ulang: midSebelumnya tidak boleh tertimpa */
    if (!emberM1 || emberM1.t !== tMulai) {
      const bar = cacheCandle.M1 && Array.isArray(cacheCandle.M1.bars)
        ? cacheCandle.M1.bars.find((b) => b.t === tMulai && Number.isFinite(b.o)) : null;
      emberM1 = bar
        ? { t: tMulai, o: bar.o, h: Math.max(bar.h, t.mid), l: Math.min(bar.l, t.mid), c: t.mid,
            hAt: now, lAt: now, midSebelumnya: t.mid, terakhirTickAt: now, disemaiAt: now,
            tickSearah: 1, tickSearahDari: now, arahTick: 0,
            tickSearah: 1, tickSearahDari: now, arahTick: 0,
            bukaPasti: true, sumberBuka: 'candle berjalan sumber' }
        : { t: tMulai, o: t.mid, h: t.mid, l: t.mid, c: t.mid,
            hAt: now, lAt: now, midSebelumnya: t.mid, terakhirTickAt: now, disemaiAt: now,
            tickSearah: 1, tickSearahDari: now, arahTick: 0,
            /* Audit ujung pisau 15 Des 13.51 WIB: sesudah deploy bot
               menyemai buka dari tick pertama di tengah candle
               (entry long 3698,94 badan terbaca 0,84 padahal candle
               asli buka 3697,50 badan 1,82 di ujung, lalu SL
               -$5,16). Buka semaian telat >10 dtk BUKAN buka asli:
               badan keseluruhan tidak boleh dinilai darinya. */
            bukaPasti: now - tMulai <= 10000,
            sumberBuka: 'tick pertama menit ini yang diterima bot' };
    } else {
      /* Persistensi tick dini: hitung tick beruntun bergerak searah
         badan dari buka; tick berbalik melewati buka mereset. */
      const arahKini = t.mid > emberM1.o ? 1 : t.mid < emberM1.o ? -1 : 0;
      if (arahKini !== 0 && arahKini === emberM1.arahTick && t.mid !== emberM1.c
          && (arahKini > 0 ? t.mid >= emberM1.c : t.mid <= emberM1.c)) emberM1.tickSearah = (emberM1.tickSearah || 1) + 1;
      else if (arahKini !== emberM1.arahTick) { emberM1.arahTick = arahKini; emberM1.tickSearah = 1; emberM1.tickSearahDari = now; }
      emberM1.midSebelumnya = emberM1.c;
      if (t.mid > emberM1.h) { emberM1.h = t.mid; emberM1.hAt = now; }
      if (t.mid < emberM1.l) { emberM1.l = t.mid; emberM1.lAt = now; }
      emberM1.c = t.mid;
      emberM1.terakhirTickAt = now;
    }
    return emberM1;
  }
  function pastikanReentryCepat() {
    if (!state.reentryCepat || !Array.isArray(state.reentryCepat.antre))
      state.reentryCepat = { antre: [], terakhirEntryAt: null,
        statistik: { antre: 0, masuk: 0, dilewati: 0, kedaluwarsa: 0 } };
    if (!state.reentryCepat.statistik)
      state.reentryCepat.statistik = { antre: 0, masuk: 0, dilewati: 0, kedaluwarsa: 0 };
    return state.reentryCepat;
  }
  /* RAK 29a: ukuran volatilitas evaluasi TERAKHIR per jalur di memori
     (analisis negara baru ditulis di akhir evaluasi jalur itu, padahal
     pemicu dinilai di tengahnya — mode wajib dari candle yang sama
     dengan pemicunya). Sesudah restart, laporan memakai volatilitas
     analisis tersimpan sampai evaluasi pertama jalan. */
  const volatilitasTerkini = {};
  function modeVolatilitas(tf, now, t) {
    const vol = volatilitasTerkini[tf]
      || (state.analisis[tf] && state.analisis[tf].volatilitas) || null;
    return modeVolatilitasDari(vol, t === undefined ? tickSegar(now) : t);
  }
  /* Cache candle H1 khusus uji bayangan (memori saja). Diambil di
     latar maks 1x/menit dari sumber candle yang sama; gagal ambil
     tidak pernah menahan evaluasi/entry — bayangan entry itu
     berlabel tanpa-data dan backfill berikutnya mengisinya. */
  let cacheBayanganH1 = { at: 0, bars: null, galat: '', jalan: false };
  function backfillBayanganH1(now) {
    if (!cacheBayanganH1.bars) return 0;
    const hariIni = tanggalWib(now);
    let diisi = 0;
    state.posisi.concat(state.tertutup).forEach((x) => {
      if (x.bayanganH1 || tanggalWib(x.bukaAt) !== hariIni) return;
      const b = nilaiBayanganH1(cacheBayanganH1.bars, x.sisi,
        Number.isFinite(x.midEntry) ? x.midEntry : x.entry, x.bukaAt,
        'backfill candle H1 tertutup sebelum entry (entry sebelum uji bayangan dimulai)');
      if (!b) return;
      x.bayanganH1 = b; diisi++;
      if (x.analisisSingkat && x.analisisSingkat.indexOf('Bayangan H1') < 0)
        x.analisisSingkat += ' ' + b.teks;
    });
    if (diisi) simpan(true);
    return diisi;
  }
  function segarkanBayanganH1(now) {
    if (cacheBayanganH1.jalan || now - cacheBayanganH1.at < BAYANGAN_H1_SEGAR_MS) return;
    cacheBayanganH1.jalan = true;
    Promise.resolve().then(() => deps.ambilCandle('H1')).then((hasil) => {
      if (hasil && Array.isArray(hasil.bars) && hasil.bars.length) {
        cacheBayanganH1 = { at: Date.now(), bars: hasil.bars, galat: '', jalan: false };
        backfillBayanganH1(Date.now());
      } else cacheBayanganH1 = { at: Date.now(), bars: cacheBayanganH1.bars, galat: 'candle H1 kosong', jalan: false };
    }).catch((e) => {
      cacheBayanganH1 = { at: Date.now(), bars: cacheBayanganH1.bars,
        galat: String(e && e.message || e).slice(0, 160), jalan: false };
    });
  }
  async function ambilKalender(now) {
    if (kalenderCache.events && now - kalenderCache.at < 60000) return kalenderCache;
    try {
      const k = await deps.kalender();
      kalenderCache = { at: now, events: (k && k.events) || [], galat: '',
        cakupanDari: k && Number.isFinite(k.cakupanDari) ? k.cakupanDari : null,
        sumberKalender: k && k.sumberKalender ? k.sumberKalender : null };
      ingatKalender(kalenderCache.events, now);
      backfillBayanganSesiKalender(now);
    } catch (e) {
      /* Cache lama <30 mnt masih dipakai; lebih tua dari itu = tidak tahu. */
      if (!(kalenderCache.events && now - kalenderCache.at < 30 * 60000))
        kalenderCache = { at: now, events: null, galat: String(e && e.message || e).slice(0, 160) };
    }
    state.kalenderGalat = kalenderCache.galat || '';
    return kalenderCache;
  }
  /* Ingatan kalender bayangan: sumber kalender lama hanya berisi
     peristiwa mendatang, ekspor mingguan sumber kedua berisi
     seminggu penuh termasuk yang sudah lewat. Peristiwa USD
     berdampak tinggi yang pernah terlihat disimpan (maks 200,
     dibuang sesudah 3 hari) supaya "terakhir lewat" entry berikut
     bisa dibuktikan; tidak dibaca gerbang mana pun. */
  function ingatKalender(events, now) {
    if (!Array.isArray(state.kalenderIngatan)) state.kalenderIngatan = [];
    if (state.kalenderIngatanMulaiAt == null) state.kalenderIngatanMulaiAt = now;
    const peta = new Map(state.kalenderIngatan.map((e) => [e.at + '|' + e.nama, e]));
    peristiwaUsdTinggi(events).forEach((e) => peta.set(e.at + '|' + e.nama, e));
    const baru = [...peta.values()].filter((e) => e.at >= now - 3 * 86400000)
      .sort((a, b) => a.at - b.at).slice(-200);
    if (JSON.stringify(baru) !== JSON.stringify(state.kalenderIngatan)) {
      state.kalenderIngatan = baru; simpan(false);
    }
  }
  /* Backfill bayangan sesi/kalender entry HARI INI (putaran jalan +
     arsip) dari jam entry; kalender dari daftar yang masih terbaca
     + ingatan. Berlabel backfill; yang tidak terbukti tetap
     tanpa-data, tidak dikarang. */
  function backfillBayanganSesiKalender(now) {
    const hariIni = tanggalWib(now);
    let diisi = 0;
    const daftar = state.posisi.concat(state.tertutup)
      .concat((state.arsip || []).flatMap((a) => Array.isArray(a.riwayatTertutup) ? a.riwayatTertutup : []));
    daftar.forEach((x) => {
      if (!x || x.bayanganSesiKalender || x.bukaAt == null || tanggalWib(x.bukaAt) !== hariIni) return;
      const b = nilaiBayanganSesiKalender({ at: x.bukaAt, atr: x.atr, atrTf: x.tf,
        spread: x.spreadEntry, spreadMentah: x.spreadMentahEntry, lantaiDipakai: x.lantaiSpreadDipakai,
        events: kalenderCache.events, ingatan: state.kalenderIngatan,
        ingatanMulaiAt: state.kalenderIngatanMulaiAt, kalenderLengkapSejak: kalenderCache.cakupanDari,
        sumber: 'backfill jam entry hari ini (entry sebelum pencatat sesi/kalender dimulai)' });
      x.bayanganSesiKalender = b; diisi++;
      if (x.analisisSingkat && x.analisisSingkat.indexOf('Bayangan sesi/kalender') < 0)
        x.analisisSingkat += ' ' + b.teks;
    });
    if (diisi) simpan(true);
    return diisi;
  }

  function segarkanHari(now) {
    const tgl = tanggalWib(now);
    if (!state.hari || state.hari.tanggal !== tgl) state.hari = { tanggal: tgl, modalAwal: state.ekuitas };
  }
  function rugiHarianKena() {
    return false; /* MODE BRUTAL 14 Des: pagar rugi harian 20% dihapus atas kata Restu, jalan sampai modal habis/target */
  }
  /* Jarak ekuitas ke garis pagar rugi harian (80% modal awal hari):
     jatah rugi yang benar-benar tersisa hari ini, untung hari ini ikut
     menambahnya. Pagar ukuran 0,1 lot memakai angka ini apa adanya. */
  function sisaJatahRugiHarian() {
    return Math.max(0, state.ekuitas - LANTAI_HABIS); /* brutal: jatah = seluruh ekuitas di atas lantai habis $0,50 */
  }
  function pagarAktif(now) {
    segarkanHari(now);
    const p = [];
    if (!state.hidup) p.push({ nama: 'saklar berhenti', sebab: 'Restu menghentikan bot: tidak ada sinyal/entry baru; posisi yang sudah jalan tetap dipantau sampai TP/SL/waktu supaya rapornya utuh.' });
    if (state.putaran.selesai) p.push({ nama: state.putaran.selesai.jenis, sebab: state.putaran.selesai.sebab
      + ((state.putaran.selesai.jenis === 'modal habis' || state.putaran.selesai.jenis === 'target tercapai')
        ? (state.posisi.length
          ? ' Isi ulang otomatis menunggu ' + state.posisi.length + ' posisi jalan selesai dengan TP/SL-nya, lalu putaran ini diarsip utuh sebagai pembanding dan putaran baru $' + MODAL_AWAL + ' mulai sendiri.'
          : ' Isi ulang otomatis: putaran ini diarsip utuh sebagai pembanding dan putaran baru $' + MODAL_AWAL + ' mulai sendiri.')
        : '') });
    if (state.migrasiMinimKalahMenunggu) p.push({ nama: 'menunggu isi ulang Mode 5 brutal lebar $100', sebab: 'Posisi putaran lama masih terbuka dan diselesaikan dengan aturannya; entry baru ditahan sampai selesai, lalu putaran lama diarsip utuh dan putaran baru $100 Mode 5 brutal lebar (lot 2, SL lantai 2,50 maks $3 (cap SL audit 15 Des), TP lantai 4,00, maks 2 posisi) mulai (kata Restu 14 Des 23.25 WIB).' });
    if (state.migrasiCentMenunggu) p.push({ nama: 'menunggu ganti model cent', sebab: 'Posisi model lama masih terbuka dan diselesaikan dengan model lamanya; entry baru ditahan sampai selesai, lalu putaran lama diarsip utuh dan putaran cent bukti MT5 + 0,1 lot mulai.' });
    if (rugiHarianKena()) p.push({ nama: 'pagar rugi harian', sebab: 'Rugi hari ini (WIB) sudah mencapai 20% modal awal hari ($' + f2(state.hari.modalAwal) + ' → $' + f2(state.ekuitas) + '); entry berhenti sisa hari ini.' });
    if (state.jedaSampai && now < state.jedaSampai) p.push({ nama: 'jeda 4 SL beruntun', sebab: state.jedaSebab + ' Jeda sampai ' + jamWib(state.jedaSampai) + '.' });
    return p;
  }
  /* ISI ULANG OTOMATIS (kata Restu 15 Des 2026 03.38 WIB): saldo
     habis (modal habis) atau target tercapai -> entry berhenti,
     posisi yang jalan diselesaikan dulu dengan TP/SL-nya (tidak
     dipotong), begitu kosong putaran lama diarsip UTUH (riwayat +
     potret parameter model, untuk pembanding) dan putaran baru
     $100 mulai sendiri tanpa ketukan. Saklar berhenti Restu tetap
     menang: selama berhenti, isi ulang menunggu saklar dinyalakan.
     Putaran yang selesai karena migrasi/pembekuan manual TIDAK
     diisi ulang jalur ini (jalurnya sendiri). */
  function isiUlangOtomatisBilaSiap(now) {
    const selesai = state.putaran.selesai;
    if (!selesai || (selesai.jenis !== 'modal habis' && selesai.jenis !== 'target tercapai')) return false;
    if (!state.hidup) return false; /* saklar berhenti Restu menang */
    if (state.posisi.length) return false; /* posisi jalan diselesaikan dulu */
    const nomorLama = state.putaran.nomor;
    const ekuitasAkhir = bulat(state.ekuitas, 4);
    selesai.isiUlangOtomatis = { at: now, jamWib: jamWib(now),
      sebab: 'Isi ulang otomatis kata Restu 15 Des 2026 03.38 WIB: putaran ' + nomorLama
        + ' (' + selesai.jenis + ', ekuitas akhir $' + f2(ekuitasAkhir) + ') diarsip utuh '
        + 'beserta potret parameter modelnya untuk pembanding; putaran baru $' + MODAL_AWAL
        + ' target $' + TARGET + ' mulai sendiri. Kertas saja.' };
    selesai.sebab += ' ' + selesai.isiUlangOtomatis.sebab;
    mulaiPutaranBaru(now);
    state.isiUlangTotal = (state.isiUlangTotal || 0) + 1;
    state.isiUlangTerakhir = { at: now, jamWib: jamWib(now), dariPutaran: nomorLama,
      kePutaran: state.putaran.nomor, jenisSelesai: selesai.jenis, ekuitasAkhir,
      modalBaru: MODAL_AWAL, targetBaru: TARGET };
    catatSinyal({ at: now, jamWib: jamWib(now), tf: 'M1', sisi: 'long',
      jenisZona: 'isi ulang otomatis', jenisRencana: 'momentum', labelJenis: 'isi ulang otomatis',
      hasil: 'isi ulang otomatis',
      sebab: state.isiUlangTerakhir.jamWib + ' putaran ' + nomorLama + ' selesai (' + selesai.jenis
        + ', ekuitas akhir $' + f2(ekuitasAkhir) + ') diarsip utuh untuk pembanding; putaran '
        + state.putaran.nomor + ' mulai $' + MODAL_AWAL + ' target $' + TARGET + ' sendiri tanpa ketukan.' });
    simpan(true);
    return true;
  }
  /* Akhir putaran dicatat sekali, lengkap; entry berhenti, posisi jalan
     tetap dipantau, lalu isi ulang otomatis begitu kosong. */
  function periksaAkhir(now) {
    if (state.putaran.selesai) { isiUlangOtomatisBilaSiap(now); return state.putaran.selesai; }
    let jenis = null, sebab = '';
    if (state.ekuitas >= TARGET) { jenis = 'target tercapai'; sebab = 'Ekuitas kertas $' + f2(state.ekuitas) + ' mencapai target $' + TARGET + '. Entry berhenti; posisi yang jalan tetap dipantau sampai selesai, lalu arsip + isi ulang otomatis $' + MODAL_AWAL + '.'; }
    else if (state.ekuitas <= LANTAI_HABIS) { jenis = 'modal habis'; sebab = 'Ekuitas kertas $' + f2(state.ekuitas) + ' turun ke ≤$' + f2(LANTAI_HABIS) + ' (saldo habis). Entry berhenti; posisi yang jalan tetap dipantau sampai selesai, lalu arsip + isi ulang otomatis $' + MODAL_AWAL + '.'; }
    if (!jenis) return null;
    state.putaran.selesai = { jenis, sebab, at: now, jamWib: jamWib(now),
      ekuitasSaatItu: bulat(state.ekuitas, 4),
      entryTotal: state.entryTotal.M1 + state.entryTotal.M5,
      entryPerJalur: Object.assign({}, state.entryTotal),
      lamaMs: now - state.putaran.mulaiAt };
    state.rencana.forEach((r) => catatSinyal({ at: now, tf: r.tf, sisi: r.sisi, hasil: 'dibatalkan', sebab: jenis, rencanaId: r.id }));
    state.rencana = [];
    simpan(true);
    isiUlangOtomatisBilaSiap(now); /* kosong = langsung arsip + putaran baru */
    return state.putaran.selesai;
  }
  function ringkasanPutaran() {
    const s = ringkasPosisi(state.tertutup);
    return { nomor: state.putaran.nomor, mulaiAt: state.putaran.mulaiAt, mulaiWib: jamWib(state.putaran.mulaiAt),
      modalAwal: state.putaran.modalAwal != null ? state.putaran.modalAwal : MODAL_AWAL,
      target: state.putaran.target != null ? state.putaran.target : TARGET, ekuitasAkhir: bulat(state.ekuitas, 4),
      selesai: state.putaran.selesai, entryTotal: state.entryTotal.M1 + state.entryTotal.M5,
      entryPerJalur: Object.assign({}, state.entryTotal), tertutup: s.n, menang: s.menang, kalah: s.kalah,
      impas: s.impas, persenAkurat: s.persenAkurat, rataR: s.rataR, totalR: s.totalR,
      pnlBersih: s.pnlBersih, drawdownTerbesar: bulat(state.drawdownTerbesar, 4),
      corong: JSON.parse(JSON.stringify(state.corong)),
      logika: state.putaran.logika || null,
      lotDasar: state.putaran.lotDasar != null ? state.putaran.lotDasar
        : (state.tertutup.length ? state.tertutup[state.tertutup.length - 1].lotCent : null),
      tpMin: state.putaran.tpMin != null ? state.putaran.tpMin : null,
      slMin: state.putaran.slMin != null ? state.putaran.slMin : null,
      biayaTotal: bulat(state.tertutup.reduce((a, x) => a + (x.biayaSpread || 0) + (x.biayaSelisih || 0) + (x.biayaKomisi || 0), 0), 4),
      jarakTpRata: state.tertutup.length ? bulat(state.tertutup.reduce((a, x) => a + (x.jarakTp || 0), 0) / state.tertutup.length, 2) : null,
      jarakSlRata: state.tertutup.length ? bulat(state.tertutup.reduce((a, x) => a + (x.jarakSl || 0), 0) / state.tertutup.length, 2) : null,
      model: state.putaran.model || 'ons-desimal-lama',
      /* Arsip pembanding (kata Restu 15 Des 03.38 WIB): label model,
         potret parameter persis putaran ini, puncak, rata menang/kalah */
      labelModel: labelModelDari(state.putaran.logika, state.putaran.parameterModel),
      parameterModel: state.putaran.parameterModel || potretParameterModel(),
      parameterModelDicatatAt: state.putaran.parameterModelDicatatAt || null,
      parameterModelCatatan: state.putaran.parameterModelCatatan || null,
      puncakEkuitas: bulat(state.puncakEkuitas, 4),
      profitFactor: s.profitFactor,
      rataMenang: s.menang ? bulat(state.tertutup.filter((x) => x.pnl > 0.005).reduce((a, x) => a + x.pnl, 0) / s.menang, 4) : null,
      rataKalah: s.kalah ? bulat(Math.abs(state.tertutup.filter((x) => x.pnl < -0.005).reduce((a, x) => a + x.pnl, 0)) / s.kalah, 4) : null,
      lamaMs: (state.putaran.selesai ? state.putaran.selesai.at : Date.now()) - state.putaran.mulaiAt,
      /* Riwayat utuh ikut dibekukan, tidak pernah dihapus ganti putaran */
      riwayatTertutup: state.tertutup, riwayatSinyal: state.sinyal };
  }
  function mulaiPutaranBaru(now) {
    state.arsip.push(ringkasanPutaran());
    const nomor = state.putaran.nomor + 1, arsip = state.arsip, urutan = state.urutan;
    const analisis = state.analisis, terakhirCandle = state.terakhirCandle;
    const modeBrutal = state.modeBrutal;
    const kalenderIngatan = state.kalenderIngatan, kalenderIngatanMulaiAt = state.kalenderIngatanMulaiAt;
    const isiUlangTotal = state.isiUlangTotal || 0, isiUlangTerakhir = state.isiUlangTerakhir || null;
    state = keadaanAwal(now);
    state.isiUlangTotal = isiUlangTotal; state.isiUlangTerakhir = isiUlangTerakhir;
    state.putaran.nomor = nomor; state.arsip = arsip; state.urutan = urutan;
    if (modeBrutal) state.modeBrutal = modeBrutal; /* label brutal + statistik sebelum/sesudah tidak hilang ganti putaran */
    state.analisis = analisis; state.terakhirCandle = terakhirCandle; state.hidup = true;
    state.kalenderIngatan = kalenderIngatan || []; state.kalenderIngatanMulaiAt = kalenderIngatanMulaiAt || null;
    simpan(true);
  }
  /* Ganti model (ons-desimal lama ATAU cent-2000 -> cent-2000-mt5):
     putaran lama dibekukan UTUH di arsip (riwayat tidak dihapus), satu
     migrasi saja untuk bukti MT5 + 0,1 lot, putaran baru $10 = 1.000
     USC. Bila masih ada posisi model lama terbuka, migrasi MENUNGGU
     posisinya selesai dengan model lamanya (entry baru ditahan pagar). */
  function migrasiBilaSiap(now) {
    if (state.putaran.model === MODEL_AKUN) { state.migrasiCentMenunggu = false; return false; }
    if (state.posisi.length) { state.migrasiCentMenunggu = true; return false; }
    state.migrasiCentMenunggu = false;
    if (!state.putaran.selesai) {
      const lama = state.putaran.model === 'cent-2000' ? 'cent 1:2000 perkiraan (spread biquote apa adanya, lot dari risiko $0,20)'
        : 'ons-desimal lama';
      state.putaran.selesai = { jenis: 'model diganti ke cent bukti MT5 + 0,1 lot',
        sebab: 'Restu 11 Des 2026 mengirim bukti MT5-nya (kontrak 1 lot cent = 1 ons terbukti dari riwayat 7 Des; spread nyata $0,35 pada 22.54 WIB jadi lantai spread) dan memutuskan ukuran dasar 0,1 lot cent supaya target tidak lambat. Putaran ' + lama + ' ini dibekukan utuh di arsip; putaran baru mulai $10 = 1.000 USC.',
        at: now, jamWib: jamWib(now), ekuitasSaatItu: bulat(state.ekuitas, 4),
        entryTotal: state.entryTotal.M1 + state.entryTotal.M5,
        entryPerJalur: Object.assign({}, state.entryTotal), lamaMs: now - state.putaran.mulaiAt };
    }
    mulaiPutaranBaru(now);
    return true;
  }
  /* HAJAR LAGI $10 (kata Restu 14 Des 2026 15.33 WIB: "setelah bedah
     dari hasil posisi dan logika kita buat minim kekalahan dan hajar
     lagi 10$"): putaran lama (sebelum logika minim-kalah) dibekukan
     UTUH di arsip berlabel sebab, putaran baru modal $10 target $20
     mulai sekali. Posisi lama yang masih jalan diselesaikan dulu
     dengan aturannya (entry baru ditahan pagar), tidak dipotong. */
  function migrasiMinimKalahBilaSiap(now) {
    if (state.putaran.logika === LOGIKA_PUTARAN) { state.migrasiMinimKalahMenunggu = false; return false; }
    if (state.posisi.length) { state.migrasiMinimKalahMenunggu = true; return false; }
    state.migrasiMinimKalahMenunggu = false;
    if (!state.putaran.selesai) {
      state.putaran.selesai = { jenis: 'dibekukan untuk isi ulang Mode 5 brutal lebar $100',
        sebab: 'Restu 19 Des 2026 10.49 WIB: perintah eksplisit isi ulang putaran kertas $100, arsip putaran 9 utuh. Putaran 9 dibekukan utuh di arsip pembanding (89 tertutup 57 menang/32 kalah, ekuitas akhir $5,568 dari $100, PnL -$94,432, zona mati ekuitas hari ketiga nol entry sejak 16 Des 08.02 WIB karena sisa jatah risiko di bawah risiko satu posisi lot 2); putaran baru $100 target $200. Parameter lain TIDAK berubah (isi ulang saja, bukan perbaikan strategi): lot 2 tetap brutal, CAP SL $3 (SL maks(2,50, 1,2xATR) dipotong maks $3), maks 2 posisi/2 searah, jeda antar-entry 2 menit, TP maks(4,00, 1,6xSL), trailing $1/$0,50 + TP geser, sinyal momentum badan >0,8xATR dari buka kedaluwarsa, momentum melawan EMA21 M5 + melawan H1 ditahan, rem tarikan balik jauh EMA, TP menembus tembok zona ditahan, re-entry kedipan searah sesudah kalah ditahan, isi ulang otomatis. Gerbang berita USD tinggi + spread panik tetap. Kertas saja.',
        at: now, jamWib: jamWib(now), ekuitasSaatItu: bulat(state.ekuitas, 4),
        entryTotal: state.entryTotal.M1 + state.entryTotal.M5,
        entryPerJalur: Object.assign({}, state.entryTotal), lamaMs: now - state.putaran.mulaiAt };
    }
    mulaiPutaranBaru(now);
    return true;
  }
  function rencanaDari(a, sisi, now, events, skenarioPilihan) {
    const S = skenarioPilihan || a.skenario[sisi];
    const dekat = events ? beritaDekat(events, now) : null;
    return { id: idBaru('rencana'), tf: a.tf, sisi: S.sisi || sisi, jenisZona: S.jenisZona, utama: !!S.utama,
      jenisRencana: jenisRencanaDari(S), labelJenis: S.labelJenis || labelJenisRencana(jenisRencanaDari(S), S.sisi || sisi),
      buktiJebol: S.buktiJebol || null, zonaP: S.zonaP, zonaHilangBeruntun: 0,
      dibuatAt: now, candleTerakhirT: a.candleTerakhir,
      kedaluwarsaAt: now + JALUR[a.tf].rencanaHidup,
      entry: S.entry, sl: S.sl, tp: S.tp, rrRencana: bulat(S.rr, 3),
      zonaA: S.zonaA, zonaB: S.zonaB, sentuhan: S.sentuhan,
      prominensiAtr: S.prominensiAtr, lebarZonaAtr: S.lebarZonaAtr, jarakZonaAtr: S.jarakZonaAtr,
      sesi: sesiWib(now), skorTren: a.skor, struktur: a.struktur, rsi: bulat(a.rsi, 1),
      atr: a.atr, spreadSaatRencana: a.spreadDipakai, derauSumbu: a.derauSumbu,
      beritaDekat: !!dekat, beritaNama: dekat ? String(dekat.name || '').slice(0, 120) : '',
      dasarEntry: S.dasarEntry, dasarSL: S.dasarSL, dasarTP: S.dasarTP,
      tembokTeruji: S.tembokTeruji, lantaiSLMenang: S.lantaiSLMenang,
      pembatalLevel: S.pembatalLevel, pemicu: S.pemicu, pembatal: S.pembatal, status: S.status,
      analisisSingkat: analisisSingkat(a, S.sisi || sisi,
        'menunggu candle pemicu tertutup ' + a.tf + ' di zona',
        (S.jenisZona || 'zona') + ' ' + f2(S.zonaA) + '–' + f2(S.zonaB) + ' (' + S.sentuhan + ' sentuhan), entry ' + f2(S.entry) + ', SL ' + f2(S.sl) + ', TP ' + f2(S.tp)) };
  }
  /* RAK 28g: zona+jenis+sisi yang sama = SATU rencana. Zona klaster
     bergeser tipis tiap candle (ATR berubah), jadi kecocokan = pusat
     zona dalam 0,35xATR ATAU rentangnya tumpang tindih, bukan huruf
     per huruf. Rencana yang sudah bersenjata DIPERTAHANKAN apa adanya
     (level beku, kedaluwarsa TIDAK direset diam-diam tiap evaluasi —
     rencana tidak bisa abadi); kandidat segar hanya untuk zona/jenis
     yang belum punya rencana. */
  function zonaSama(a, b, atr) {
    const pa = a.zonaP != null ? a.zonaP : (a.zonaA + a.zonaB) / 2;
    const pb = b.zonaP != null ? b.zonaP : (b.zonaA + b.zonaB) / 2;
    return Math.abs(pa - pb) <= 0.35 * (atr || a.atr || 1) || (a.zonaA <= b.zonaB && b.zonaA <= a.zonaB);
  }
  function kunciJedaRencana(tf, x) {
    const pusat = x.zonaP != null ? x.zonaP : (x.zonaA + x.zonaB) / 2;
    return tf + '|' + jenisRencanaDari(x) + '|' + x.sisi + '|' + Math.round(pusat * 2) / 2;
  }
  /* RAK 28j peran entry dari buku yang sedang terbuka: INTI =
     posisi bukan lawan-pendek (awal/tambahan, termasuk warisan tanpa
     label — buku lama memang selalu searah). Ada inti: searah =
     tambahan, berlawanan = lawan-pendek. Tidak ada inti (kosong,
     atau tinggal lawan-pendek yang menyelesaikan levelnya sendiri):
     entry berikutnya = awal buku baru, lawan-pendek lama tidak
     diubah perannya di tengah jalan. PnL/minus tidak dibaca di sini
     maupun di gerbang mana pun. */
  function peranEntryDari(r) {
    const inti = state.posisi.filter((x) => x.peranEntry !== 'lawan-pendek');
    if (!inti.length) return 'awal';
    return r.sisi === inti[0].sisi ? 'tambahan' : 'lawan-pendek';
  }
  /* Batas RAK 28h + RAK 28j (lihat kepala berkas): maks 6 total;
     lawan-pendek maks 1 bersamaan; zona yang sama dengan posisi
     SEARAH yang terbuka tidak dibuka dua kali (jalur/jenis apa pun —
     tambahan harus zona BARU yang berbeda; zona lawan boleh sama
     dengan zona awal yang dijebol, itu justru jebol-lalu-retest-nya).
     Pagar jatah rugi harian/margin/berita/RR/spread ada di cobaEntry
     dan tidak berubah. Null = boleh dicoba masuk. */
  /* Efisiensi gerak M5 (Kaufman): |tutup kini - tutup 12 candle lalu|
     dibagi total jalan tutup-ke-tutup. Mendekati 1 = searah lurus,
     mendekati 0 = bolak-balik tanpa hasil (range/derau). Null bila
     candle tertutup belum cukup — saringan tidak menahan buta. */
  function efisiensiRangeM5(now) {
    const bars = cacheCandle.M5 && Array.isArray(cacheCandle.M5.bars) ? cacheCandle.M5.bars : null;
    if (!bars) return null;
    const tutup = bars.filter((b) => b && Number.isFinite(b.c) && b.t + JALUR.M5.langkah <= now)
      .sort((a, b) => a.t - b.t);
    if (tutup.length < RANGE_CANDLE_M5 + 1) return null;
    const w = tutup.slice(-(RANGE_CANDLE_M5 + 1));
    let jalan = 0;
    for (let i = 1; i < w.length; i++) jalan += Math.abs(w[i].c - w[i - 1].c);
    if (!(jalan > 0)) return null;
    return { efisiensi: Math.abs(w[w.length - 1].c - w[0].c) / jalan,
      net: w[w.length - 1].c - w[0].c, jalan, candle: RANGE_CANDLE_M5 };
  }
  function sisiEntryTerakhir() {
    if (state.entryTerakhirSisi) return state.entryTerakhirSisi;
    const semua = state.posisi.concat(state.tertutup).filter((x) => x && x.bukaAt != null);
    if (!semua.length) return null;
    return semua.reduce((a, x) => (x.bukaAt > a.bukaAt ? x : a)).sisi || null;
  }
  /* BAYANGAN CERMIN LONG-DI-SUPPLY (audit lanjutan 15 Des 13.13 WIB):
     kandidat long momentum di dalam zona supply wajib konfirmasi H1
     naik DIUJI candle sama snapshot 160 bar M1+M5 dua jalur
     intra-candle, biaya $0,90, trailing $1/$0,50 + TP geser, cap SL
     $3: M1 tidak ada long-di-supply yang lolos gerbang lain (n0,
     PnL tidak berubah +$1,05/+$4,35); M5 long di SUPPLY REAKSI
     3667,11-3669,90 n2 keduanya MENANG +$1,11/+$0,30, menahannya
     memburuk M5 +$2,79->+$1,38 dan -$23,12->-$24,53 dua jalur.
     Varian literal supply+batal membaik M5 hanya karena menahan long
     di lantai DEMAND BAWAH/BATAL (bukan supply, dan H1 turun di sana
     sudah ditahan gerbang melawan H1) sambil ikut membunuh
     kemenangan. Sampel kecil + membunuh kemenangan = DITOLAK
     dipasang (anti-overfit). Yang dipasang hanya pencatat bayangan
     berlabel ini: tiap sinyal/posisi long momentum di dalam supply
     dicatat arah H1-nya dan apakah kandidat cermin AKAN menahannya,
     supaya audit berikut punya data nyata. Entry TIDAK diubah. */
  function bayanganLongSupply(r) {
    if (!r || jenisRencanaDari(r) !== 'momentum' || r.sisi !== 'long'
        || !deps.zonaBedah || !Array.isArray(deps.zonaBedah.zona)
        || !Number.isFinite(r.entry)) return null;
    const zs = deps.zonaBedah.zona.find((z) => z.jenis === 'supply'
      && r.entry >= z.a && r.entry <= z.b);
    if (!zs) return null;
    const bh = cacheBayanganH1.bars
      ? nilaiBayanganH1(cacheBayanganH1.bars, r.sisi, r.entry - 0.225,
          Date.now(), 'bayangan konfirmasi supply')
      : null;
    const akanDitahan = !bh || bh.arah !== 'naik';
    return { zona: zs.nama, zonaA: zs.a, zonaB: zs.b, entry: bulat(r.entry, 2),
      arahH1: bh ? bh.arah : 'belum-terbaca',
      ema21H1: bh ? bh.ema21 : null, hargaH1: bh ? bh.harga : null,
      akanDitahanKandidat: akanDitahan,
      label: 'bayangan konfirmasi zona supply (BELUM gerbang) — long '
        + f2(r.entry) + ' di dalam ' + zs.nama + ' ' + f2(zs.a) + '-' + f2(zs.b)
        + ', H1 ' + (bh ? bh.arah : 'belum terbaca sesudah restart')
        + '; kandidat cermin wajib H1 naik akan ' + (akanDitahan ? 'MENAHAN' : 'meloloskan')
        + ' sinyal ini (uji 15 Des 13.13 ditolak dipasang, dicatat saja)' };
  }
  /* BAYANGAN KANDIDAT EA (audit kandidat EA 15 Des 13.49 WIB, kata
     Restu "kenapa tidak langsung audit siapa tau ada yang berguna"):
     9 EA gratis berlisensi diaudit source-nya (XAUUSD Bot Apache-2.0,
     Golden Structure/Trillex/GoldScalperM15/FvgGold/YANSTD/Bakome
     MIT, Gold Breakout + Retest MQL5 CodeBase) lalu idenya diuji di
     candle nyata biquote M1 300/M5 288/M15 192 dua jalur intra-
     candle, lot 2, biaya $0,90, exit bot kita. Hasil: TIDAK ada
     gerbang kandidat yang membaik konsisten M1+M5 dua jalur+paruh
     (body/range>=0,5 dan EMA20/50+RSI50 membaik M1, memburuk total
     M5; jarak entry>=0,5ATR campur; FVG langsung M1 -$49,94/-$68,43;
     wick Golden persis M1 -$27,79 M5 +$105,68; semua varian exit
     kandidat partial/BE-1R/kunci bertahap lebih buruk dari trailing
     $1/$0,50 kita di dua timeframe). Jadi tidak ada gerbang baru
     dipasang (anti-overfit). Yang dipasang pencatat bayangan ini:
     tiap sinyal/posisi momentum dilabeli 4 ide kandidat terkuat
     (body/range>=0,5 XAUUSD Bot; tumpukan EMA20>EMA50+RSI50 searah
     XAUUSD Bot; wick penolakan >1,5x body dan >$0,30 Golden;
     jarak dari entry terakhir >=0,5xATR YANSTD) supaya audit
     berikut menilai dari jurnal nyata mana yang memisahkan menang
     dari kalah. Entry TIDAK diubah bayangan ini. */
  function bayanganKandidatEa(r) {
    if (!r || jenisRencanaDari(r) !== 'momentum' || !Number.isFinite(r.entry)) return null;
    const a = state.analisis && state.analisis[r.tf];
    /* tutup dihapus dari state.analisis sebelum disimpan (ringkas);
       candle tertutup nyata ada di cacheCandle — audit ujung 15 Des
       13.55 membuktikan label kandidat kosong di produksi karenanya. */
    const langkahTf = (JALUR[r.tf] || JALUR.M1).langkah;
    const dariCache = cacheCandle[r.tf] && Array.isArray(cacheCandle[r.tf].bars)
      ? cacheCandle[r.tf].bars.filter((c) => c && c.t + langkahTf <= Date.now()) : null;
    const bars = (dariCache && dariCache.length >= 55) ? dariCache
      : (a && Array.isArray(a.tutup) ? a.tutup : null);
    if (!bars || bars.length < 55) return null;
    const b = bars[bars.length - 1];
    const long = r.sisi === 'long';
    const rng = b.h - b.l, badan = Math.abs(b.c - b.o);
    const bodyRange = rng > 0 ? badan / rng : null;
    const e20 = emaArr(bars, 20), e50 = emaArr(bars, 50), rsi = rsiArr(bars);
    const tumpukan = (e20 != null && e50 != null && rsi != null)
      ? (long ? (e20 > e50 && rsi > 50) : (e20 < e50 && rsi < 50)) : null;
    const wick = long ? Math.min(b.o, b.c) - b.l : b.h - Math.max(b.o, b.c);
    const wickPenolakan = wick > 1.5 * badan && wick > 0.30;
    const semua = state.posisi.concat(state.tertutup).filter((x) => x && x.bukaAt != null);
    const terakhir = semua.length
      ? semua.reduce((x, y) => (y.bukaAt > x.bukaAt ? y : x)) : null;
    const jarakEntryAtr = (terakhir && r.atr > 0)
      ? Math.abs(r.entry - terakhir.entry) / r.atr : null;
    const label = {
      bodyRangeKuat: bodyRange != null ? bodyRange >= 0.5 : null,
      tumpukanEmaRsi: tumpukan,
      wickPenolakan,
      jarakEntryCukup: jarakEntryAtr != null ? jarakEntryAtr >= 0.5 : null,
    };
    const skor = Object.values(label).filter((x) => x === true).length;
    /* Tarikan per tick + timpa bawah entry lama (kata Restu 15 Des
       13.52-13.53: entry tengah tarikan bukan ujung, timpa di bawah
       entry lama saat tarikan kuat, konfirmasi hijau kuat): dicatat
       berlabel dulu — uji candle tarikan tengah M1 -$18,65/-$18,84
       n9, M5 +$34,47/+$9,82 n14, belum konsisten jadi gerbang.
       tarikanDariEkstrem = seberapa jauh harga sudah menarik balik
       dari ekstrem searah candle berjalan; posisiRangeEntry 0=dasar
       1=puncak range berjalan; timpaLebihBaik = ada posisi searah
       jalan dan entry ini >=0,5xATR lebih murah (long)/mahal (short)
       dari entry lama. */
    const ember = (r.tf === 'M1' && emberM1) ? emberM1 : null;
    const rangeBerjalan = ember ? ember.h - ember.l : null;
    const tarikanDariEkstrem = ember
      ? (long ? ember.h - r.entry : r.entry - ember.l) : null;
    const posisiRangeEntry = (ember && rangeBerjalan > 0)
      ? (r.entry - ember.l) / rangeBerjalan : null;
    const searahJalan = state.posisi.filter((p) => p.sisi === r.sisi);
    const timpaLebihBaik = searahJalan.length && r.atr > 0
      ? searahJalan.some((p) => (long ? p.entry - r.entry : r.entry - p.entry) >= 0.5 * r.atr)
      : false;
    return { skor, label,
      tarikanDariEkstrem: tarikanDariEkstrem != null ? bulat(tarikanDariEkstrem, 3) : null,
      posisiRangeEntry: posisiRangeEntry != null ? bulat(posisiRangeEntry, 3) : null,
      bukaPasti: ember ? ember.bukaPasti !== false : null,
      timpaLebihBaik,
      bodyRange: bodyRange != null ? bulat(bodyRange, 3) : null,
      ema20: e20 != null ? bulat(e20, 2) : null,
      ema50: e50 != null ? bulat(e50, 2) : null,
      rsi14: rsi != null ? bulat(rsi, 1) : null,
      wick: bulat(wick, 3), badan: bulat(badan, 3),
      jarakEntryAtr: jarakEntryAtr != null ? bulat(jarakEntryAtr, 3) : null,
      teks: 'Bayangan kandidat EA (audit 15 Des 13.49, BELUM gerbang): skor ' + skor + '/4'
        + ' [body/range ' + (bodyRange != null ? bulat(bodyRange, 2) : '?')
        + (label.bodyRangeKuat ? ' kuat' : ' lemah')
        + ', tumpukan EMA20/50+RSI50 ' + (tumpukan == null ? 'belum terbaca' : tumpukan ? 'searah' : 'tidak searah')
        + ', wick penolakan ' + (wickPenolakan ? 'ada' : 'tidak ada')
        + ', jarak entry terakhir ' + (jarakEntryAtr != null ? bulat(jarakEntryAtr, 2) + 'xATR' : 'belum ada')
        + ']. Dicatat saja, entry tidak diubah.' };
  }
  function sebabDitahan(r) {
    /* MULTI-METODE BRUTAL (kata Restu 15 Des 13.57 WIB: brutal tidak
       hanya satu kemungkinan, konfirmasi berbalik arah kuat =
       keuntungan cepat walau $1, mode brutal memakai banyak metode
       sekaligus). Jalur paralel balik-engulfing/zona-pantulan/WPR-AO
       punya konfirmasi sendiri, jadi gerbang arah momentum (lawan
       M5/H1, tarikan balik, kedipan, konfirmasi demand) tidak
       menahannya — kalau ditahan, multi-metode lumpuh dua sisi
       seperti 13.17 WIB. Pagar bersama tetap: TP tembok zona,
       jeda 2 menit, maks 2 posisi, berita, spread panik. */
    const metodeLain = r.metode && r.metode !== 'momentum';
    /* GERBANG UJUNG KUMULATIF (audit tangkap atas 15 Des 14.07 WIB,
       Restu: selalu tangkap atas, buy candle sebelumnya terlewat,
       entry 3703,74 bahaya pisau). Jangkar ujung lama reset tiap
       candle: badan berjalan $0,23 lolos padahal candle sebelumnya
       +$2,284. Sekarang jarak entryMid dari buka rangkaian searah
       candle tertutup sebelumnya (prev2 bila prev1+prev2 searah,
       prev1 bila hanya prev1 searah; engulfing kelanjutan memakai
       prev2) >1,2xATR DAN entry melewati tutup terjauh rangkaian
       = ditahan berlabel. Semua metode momentum kecuali
       zona-pantulan (konfirmasi tempat); engulfing pembalikan
       sungguhan bebas dengan sendirinya. Entry tengah tarikan
       (belum melewati tutup rangkaian) + timpa lebih baik di bawah
       entry lama tetap bebas. Simulasi 1,2 membaik 4/4 sel. */
    if (jenisRencanaDari(r) === 'momentum' && r.metode !== 'zona-pantulan' && r.metode !== 'sweep-lawan'
        && Number.isFinite(r.entry) && Number.isFinite(r.atr) && r.atr > 0
        && Number.isFinite(r.candleTerakhirT) && cacheCandle.M1 && Array.isArray(cacheCandle.M1.bars)) {
      const s = r.sisi === 'long' ? 1 : -1;
      const entryMid = r.entry - s * (Math.max(r.spreadSaatRencana || 0, LANTAI_SPREAD) / 2 + SELISIH_PER_ONS);
      const barsK = cacheCandle.M1.bars.filter((b) => b && Number.isFinite(b.o) && Number.isFinite(b.c)
        && b.t < r.candleTerakhirT && b.t + JALUR.M1.langkah <= Date.now()).sort((a, b) => a.t - b.t);
      const prev1 = barsK.length ? barsK[barsK.length - 1] : null;
      const prev2 = barsK.length > 1 ? barsK[barsK.length - 2] : null;
      if (prev1 && prev1.t === r.candleTerakhirT - JALUR.M1.langkah) {
        const searah = (b) => b && s * (b.c - b.o) > 0;
        let jangkar = null, puncak = null;
        if (r.metode === 'balik-engulfing') {
          if (searah(prev2) && prev2.t === prev1.t - JALUR.M1.langkah) { jangkar = prev2.o; puncak = prev2.c; }
        } else if (searah(prev1) && searah(prev2) && prev2.t === prev1.t - JALUR.M1.langkah) {
          jangkar = prev2.o; puncak = s > 0 ? Math.max(prev1.c, prev2.c) : Math.min(prev1.c, prev2.c);
        } else if (searah(prev1)) { jangkar = prev1.o; puncak = prev1.c; }
        if (jangkar != null) {
          const jarakKum = s * (entryMid - jangkar);
          const lewatPuncak = s * (entryMid - puncak);
          const timpaBaik = state.posisi.some((x) => x.sisi === r.sisi
            && s * (x.entry - r.entry) >= 0.5 * r.atr) && lewatPuncak <= 0.2 * r.atr;
          if (jarakKum > UJUNG_KUMULATIF_MAKS_ATR * r.atr && lewatPuncak > 0 && !timpaBaik)
            return 'ditahan ujung kumulatif — entry ' + r.sisi + ' ' + f2(r.entry)
              + ' sudah $' + f2(jarakKum) + ' (' + f2(jarakKum / r.atr) + 'xATR) dari buka rangkaian searah '
              + f2(jangkar) + ' dan melewati tutup rangkaian ' + f2(puncak)
              + '; tangkap atas/pisau tidak dikejar (kasus 3703,74), tunggu tarikan ke tengah candle atau candle segar, awal atau lewatkan';
        }
      }
    }
    /* MODE 5 BRUTAL LEBAR 18.40: rem flip, saringan range, saringan
       lawan arus EMA M5, dan jeda kalah DICABUT atas kata Restu.
       Yang tersisa hanya jeda antar-entry 2 menit (simulasi jeda
       lebih pendek menghabiskan saldo lebih cepat), maks posisi,
       dan pagar keselamatan di cobaEntry (berita USD tinggi,
       spread panik, data basi, jatah/margin). */
    /* AUDIT ULANG 14 Des 23.09 WIB (teguran Restu: vonis 5 celah
       kurang, ada melawan candle/tren kuat): jurnal utuh 116 posisi
       diklasifikasi satu-satu — entry melawan arah M5 (harga vs
       EMA21 M5) n50 menang 19 PnL -$113,44 rata -$2,27, sedangkan
       searah M5 n66 menang 37 PnL +$20,15. Melawan M5+H1 n24
       -$79,28. Ini celah dolar terbesar, di atas biaya frekuensi.
       Simulasi candle sama snapshot 160 bar (maks2+batas ujung 0,8,
       biaya $0,90, trailing sama, adverse-first): dasar M1 -$47,58
       n37, M5 -$1,12 n54; tahan lawan M5 M1 -$2,13 n24, M5 +$32,18
       n36 — membaik dua timeframe, 3/4 paruh membaik, dan membaik
       di semua periode EMA 9/13/21/34/50 yang diuji. SATU perubahan:
       momentum melawan EMA21 M5 ditahan berlabel (pisau jatuh dan
       short melawan candle naik kuat sama-sama tertahan); searah
       tetap brutal. Saldo tidak direset, kertas saja. */
    if (!metodeLain && jenisRencanaDari(r) === 'momentum' && state.analisis && state.analisis.M5
        && Number.isFinite(state.analisis.M5.e21) && Number.isFinite(r.entry)) {
      const atasEma = r.entry >= state.analisis.M5.e21;
      if ((r.sisi === 'long') !== atasEma)
        return 'ditahan melawan arah M5 — entry ' + r.sisi + ' ' + f2(r.entry)
          + (atasEma ? ' di atas' : ' di bawah') + ' EMA21 M5 ' + f2(state.analisis.M5.e21)
          + '; audit ulang 116 posisi: melawan M5 n50 PnL -$113,44 vs searah n66 +$20,15, momentum lawan tren tidak masuk';
    }
    /* PEMBACA TARIKAN BALIK (15 Des 00.43 WIB, Restu: pembalikan arah
       harus ada, semua short pasti ada yang gagal; audit per entry
       00.04/00.34/00.39 + hedge 00.37 + long lantai 00.42): celah
       putaran isi ulang bukan lawan tren, tapi short searah tren di
       dasar pantulan dihajar tarikan balik kuat (6 SL beruntun
       -$33,19). Hedge long kecil dan long reclaim belum konsisten,
       jadi perbaikan teraman = TAHAN entry momentum searah tren bila
       tarikan balik 3 candle M1 tertutup terakhir berlawanan arah
       entry >=0,8xATR M1 DAN entry jauh dari EMA21 M5 >=1,5xATR M1
       (ujung bawah/atas jauh dari rata-rata, tempat pantulan lahir).
       Simulasi candle sama 160 bar M1+M5 dua jalur biaya $0,90:
       dasar M1 +20,09/+8,68 M5 +68,45/+86,84; aturan ini M1
       +30,76/+19,35 M5 tetap +68,45/+86,84 — membaik M1 dua jalur,
       M5 tidak memburuk, paruh sampel tidak ada yang memburuk,
       sensitivitas ambang 0,6-1,0xATR dan jarak 1,5-3,0xATR tetap
       membaik M1. Di jurnal nyata 28 entry putaran ini aturan
       menahan 4 entry yang totalnya -$10,65. Bukan long baru, bukan
       hedge, tanpa biaya/risiko tambahan; sinyal berikutnya dinilai
       ulang apa adanya. Saldo tidak direset, kertas saja. */
    if (!metodeLain && jenisRencanaDari(r) === 'momentum' && state.analisis && state.analisis.M5
        && Number.isFinite(state.analisis.M5.e21) && Number.isFinite(r.entry)
        && Number.isFinite(r.atr) && r.atr > 0
        && Math.abs(r.entry - state.analisis.M5.e21) >= 1.5 * r.atr) {
      const barsM1 = cacheCandle.M1 && Array.isArray(cacheCandle.M1.bars)
        ? cacheCandle.M1.bars.filter((b) => b && Number.isFinite(b.o) && Number.isFinite(b.c)
            && b.t + JALUR.M1.langkah <= Date.now()).sort((a, b) => a.t - b.t)
        : [];
      if (barsM1.length >= 3) {
        const tiga = barsM1.slice(-3);
        const tarikan = tiga[2].c - tiga[0].o;
        const lawanTarikan = r.sisi === 'short' ? tarikan > 0 : tarikan < 0;
        if (lawanTarikan && Math.abs(tarikan) >= 0.8 * r.atr)
          return 'ditahan tarikan balik kuat — 3 candle M1 tertutup terakhir bergerak '
            + (tarikan > 0 ? 'naik' : 'turun') + ' $' + f2(Math.abs(tarikan))
            + ' (' + f2(Math.abs(tarikan) / r.atr) + 'xATR M1) melawan entry ' + r.sisi
            + ' yang jauh dari EMA21 M5 (' + f2(Math.abs(r.entry - state.analisis.M5.e21) / r.atr)
            + 'xATR); short di dasar pantulan/long di puncak penolakan tidak dikejar, tunggu tarikan reda atau konfirmasi searah yang bersih';
      }
    }
    /* GERBANG TEMBOK ZONA (audit segar 15 Des 03.19 WIB, mandat
       audit Restu): bayangan zona sejak 21.04 kini sampel cukup —
       jurnal isi ulang 75 tertutup: TP menembus tembok zona searah
       n22 menang 7 PnL -$50,00 (dua paruh waktu sama-sama buruk
       -$19,27/-$30,73), TP bebas tembok n53 PnL -$7,81; di dalam
       zona +$30,34. Simulasi candle sama snapshot 160 bar, 48 entry
       jendela M1, trailing berjalan, dua jalur intra-candle:
       semua M1 -$27,55/-$29,64 M5 -$54,49/-$26,51; tahan yang
       TP-nya menembus tembok M1 +$7,84/+$5,74 M5 -$12,39/+$15,59 —
       membaik 4/4 sel dan dua paruh sampel 8/8 sel. Logika pasar:
       TP di seberang tembok demand/supply hasil bedah berarti harga
       harus menembus lantai/atap dulu sebelum TP; pantulan tembok
       memotong menang jadi trailing kecil lalu SL penuh. SATU
       perubahan: entry momentum yang TP rencananya menembus tembok
       zona bedah searah ditahan berlabel; zona diperbarui audit
       tutup pasar, tanpa zona data gerbang tidak menahan buta.
       Saldo tidak direset, kertas saja. */
    if (jenisRencanaDari(r) === 'momentum' && deps.zonaBedah
        && Number.isFinite(r.entry) && Number.isFinite(r.tp)) {
      const bz = nilaiBayanganZona(deps.zonaBedah, r.sisi, r.entry, r.tp);
      if (bz && bz.tpMenembus) {
        /* TP POTONG TEMBOK (15 Des 14.07): buy awal 3700,52
           terlewat ditahan tembok PIVOT, lalu bot mengejar ujung
           3703,74 sesudah tembus. Bila jarak TP potong di
           tembok-0,15 masih >=$2,00, entry AWAL diambil dengan TP
           dipotong sebelum tembok (berlabel, TP-geser dicap di
           situ); jarak potong <$2,00 tetap ditahan seperti semula. */
        const jarakPotong = bz.jarakTembok - 0.15;
        if (jarakPotong >= TP_TEMBOK_POTONG_MIN && !r.tpTembokPotong) {
          const tpLama = r.tp;
          r.tp = bulat(r.sisi === 'long' ? bz.tembok.a - 0.15 : bz.tembok.b + 0.15, 4);
          r.tpTembokPotong = { tembok: bz.tembok.nama, a: bz.tembok.a, b: bz.tembok.b,
            tpLama, tpPotong: r.tp, jarakPotong: bulat(jarakPotong, 3) };
          r.dasarEntry = (r.dasarEntry || '') + ' TP DIPOTONG SEBELUM TEMBOK ' + bz.tembok.nama
            + ' ' + f2(bz.tembok.a) + '-' + f2(bz.tembok.b) + ': TP ' + f2(tpLama) + ' -> ' + f2(r.tp)
            + ' (jarak $' + f2(jarakPotong) + ' >= $2,00) supaya buy/sell awal tertangkap, bukan mengejar ujung sesudah tembus.';
          if (r.analisisSingkat) r.analisisSingkat += ' TP potong sebelum tembok ' + bz.tembok.nama + ' ke ' + f2(r.tp) + '.';
        } else if (!r.tpTembokPotong)
          return 'ditahan TP menembus tembok zona — TP rencana ' + f2(r.tp)
            + ' di seberang tembok ' + bz.tembok.nama + ' ' + f2(bz.tembok.a) + '-' + f2(bz.tembok.b)
            + ' (jarak $' + f2(bz.jarakTembok) + ' dari entry ' + f2(r.entry)
            + ', TP potong $' + f2(jarakPotong) + ' < $2,00); audit 15 Des: kelompok ini n22 PnL -$50,00, pantulan tembok tidak dikejar';
      }
    }
    /* TUTUP CELAH TETAP BRUTAL (kata Restu 15 Des 03.57-03.58 WIB:
       tutup celah tapi tetap mode brutal, hajar pasar mau tutup).
       Audit kekalahan putaran 7 utuh 87 tertutup 44/43 PnL -$94,73:
       entry SEARAH sesudah posisi terakhir kalah n33 menang 10 PnL
       -$90,67 (dua paruh jurnal sama-sama buruk -$33,22/-$57,45),
       sedangkan sesudah menang PnL -$0,35 dan flip sesudah kalah
       hanya -$3,71. Di dalam kelompok searah-sesudah-kalah, badan
       candle pemicu < $0,80 (kedipan, bukan dorongan) n28 menang 9
       PnL -$78,35 (paruh -$44,27/-$34,08); menahannya menyisakan
       jurnal n59 PnL -$16,37 menang 35. SATU gerbang sempit: entry
       momentum searah dengan posisi terakhir yang kalah DAN badan
       pemicu < $0,80 ditahan berlabel. Tetap brutal: lot 2, maks 2,
       jeda 2 menit, flip/balik arah bebas, badan kuat >= $0,80
       searah tetap hajar, sesudah menang bebas, menjelang tutup
       pasar tidak dimatikan. Bukti jurnal nyata satu putaran, bukan
       simulasi candle penuh — dinilai dari sinyal tertahan berlabel
       audit mau tutup 04.30 + forensik 05.07 WIB. Kertas saja. */
    if (!metodeLain && jenisRencanaDari(r) === 'momentum' && state.tertutup && state.tertutup.length
        && Number.isFinite(r.momentumBadan) && Math.abs(r.momentumBadan) < 0.8) {
      const terakhir = state.tertutup[state.tertutup.length - 1];
      if (terakhir && terakhir.pnl < 0 && terakhir.sisi === r.sisi)
        return 'ditahan re-entry searah kedipan sesudah kalah — posisi terakhir ' + r.sisi
          + ' kalah $' + f2(Math.abs(terakhir.pnl)) + ', badan candle pemicu hanya $'
          + f2(Math.abs(r.momentumBadan)) + ' (< $0,80); audit putaran 7: kelompok ini n28 PnL -$78,35, '
          + 'tunggu badan kuat >= $0,80 atau balik arah, tetap brutal lot 2';
    }
    /* GERBANG H1 MELAWAN (audit menang-kalah 15 Des 11.45 WIB,
       kata Restu: mengapa minus padahal kemenangan banyak, tutup
       celah terbukti tetap brutal). Putaran 8 snapshot beku 11.46:
       72 tertutup 43 menang/29 kalah (59,7%) tetapi PnL -$70,34
       karena rata menang $2,18 melawan rata kalah -$5,66 (impas
       butuh akurasi 71,7%, bukan 38,5% RR rencana — menang semua
       trailing kecil, kalah SL penuh, biaya $64,80). Klasifikasi
       satu-satu: entry momentum MELAWAN arah H1 (harga vs EMA21 H1
       + kemiringan, definisi bayangan sejak 14 Des) n23 semua long
       melawan H1 turun, menang 10, PnL -$55,16, dua paruh jurnal
       sama-sama buruk -$19,30/-$35,86; searah H1 n24 -$20,17,
       netral n25 +$4,99. Menahan kelompok melawan menyisakan
       jurnal n49 PnL -$15,18; simulasi candle sama M5 dua jalur
       membaik (fav +$10,28->+$22,10, adv -$142,06->-$82,38).
       Riwayat lama H1 saja tidak membedakan SEBELUM gerbang M5;
       kini entry sudah searah M5, jadi melawan H1 = pantulan M5
       melawan tren besar H1, kelompok yang berbeda. SATU gerbang
       sempit: momentum melawan H1 ditahan berlabel; searah/netral
       H1 tetap brutal lot 2, tanpa data H1 tidak menahan buta,
       trailing $1/$0,50 tidak dilonggarkan (simulasi longgar
       memburuk semua sel). Dinilai dari sinyal tertahan berlabel
       audit berikut; dicabut bila tertahan mayoritas akan menang. */
    if (!metodeLain && jenisRencanaDari(r) === 'momentum' && cacheBayanganH1.bars
        && Number.isFinite(r.entry)) {
      const hargaMid = r.sisi === 'long' ? r.entry - 0.225 : r.entry + 0.225;
      const bh = nilaiBayanganH1(cacheBayanganH1.bars, r.sisi, hargaMid,
        Date.now(), 'gerbang H1 melawan');
      if (bh && bh.hubungan === 'melawan')
        return 'ditahan melawan arah H1 — entry ' + r.sisi + ' ' + f2(r.entry)
          + ' melawan H1 ' + bh.arah + ' (harga ' + f2(bh.harga)
          + ' vs EMA21 H1 ' + f2(bh.ema21) + ', jarak ' + f2(bh.jarakAtr)
          + 'xATR); audit 15 Des putaran 8: melawan H1 n23 PnL -$55,16, '
          + 'pantulan M5 melawan tren besar tidak dikejar, searah/netral H1 tetap brutal';
    }
    /* KONFIRMASI ZONA DEMAND (audit 15 Des 12.59 WIB, Restu: mengapa
       bot tidak mengambil posisi saat zona di area demand, selalu di
       atas/bawah menentukan arah, tidak adakah konfirmasi entry di
       zona demand). Jawaban jujur: BELUM ADA. Arah bot ditentukan
       momentum candle M1 + posisi harga vs EMA21 M5/H1 (di atas =
       long, di bawah = short); zona bedah hanya dicatat bayangan +
       gerbang TP-tembus-tembok, bukan konfirmasi tempat. Bukti
       nyata: entry pertama putaran 9 12.49 WIB short 3.695,22 DI
       DALAM DEMAND 3.694,34-3.699,89 melawan H1 naik, kena SL
       -$5,47 — lolos karena cache H1 kosong sesudah restart deploy
       (gerbang H1 tidak menahan buta) dan tidak ada gerbang tempat.
       Simulasi candle sama snapshot 160 bar, biaya $0,90, trailing
       berjalan, dua jalur intra-candle: M1 dasar -$11,98/-$15,28,
       short di dalam demand n3 PnL -$10,40 (semua H1 naik/melawan);
       menahannya M1 -$1,58/-$4,88 membaik dua jalur + dua paruh.
       M5 short di DEMAND BARU n2 PnL +$9,23 saat H1 turun searah
       (jebol lantai berlanjut) — larangan mutlak short-di-demand
       memburuk M5, DITOLAK. Long di dalam demand hari ini M1 n7
       semua menang +$16,77 (momentum hijau searah), reclaim long
       khusus sudah diuji 00.42 tidak konsisten M1/M5, tidak
       dipasang. SATU gerbang sempit konfirmasi tiga lapis tempat:
       short momentum DI DALAM zona demand/batal bedah wajib
       konfirmasi arah besar H1 TURUN searah (jebol lantai); H1
       naik/netral/data H1 belum terbaca = ditahan berlabel, tunggu
       tutup jebol di bawah tepi bawah demand atau pantulan
       terkonfirmasi long. Di luar demand brutal tetap, long di
       demand tetap, saldo tidak direset, kertas saja. Dinilai dari
       sinyal tertahan berlabel audit berikut; dicabut bila tertahan
       mayoritas akan menang. */
    if (!metodeLain && jenisRencanaDari(r) === 'momentum' && r.sisi === 'short'
        && deps.zonaBedah && Array.isArray(deps.zonaBedah.zona)
        && Number.isFinite(r.entry)) {
      const zd = deps.zonaBedah.zona.find((z) => (z.jenis === 'demand' || z.jenis === 'batal')
        && r.entry >= z.a && r.entry <= z.b);
      if (zd) {
        const bh = cacheBayanganH1.bars
          ? nilaiBayanganH1(cacheBayanganH1.bars, r.sisi, r.entry + 0.225,
              Date.now(), 'gerbang konfirmasi demand')
          : null;
        if (!bh || bh.arah !== 'turun')
          return 'ditahan konfirmasi zona demand — short ' + f2(r.entry)
            + ' di dalam ' + zd.nama + ' ' + f2(zd.a) + '-' + f2(zd.b)
            + ' tanpa konfirmasi jebol H1 turun (H1 '
            + (bh ? bh.arah + ', harga ' + f2(bh.harga) + ' vs EMA21 H1 ' + f2(bh.ema21)
                  : 'belum terbaca sesudah restart')
            + '); short menembus lantai demand wajib arah besar turun, '
            + 'tunggu tutup jebol di bawah ' + f2(zd.a) + ' atau long pantulan terkonfirmasi, tetap brutal di luar demand';
      }
    }
    /* GERBANG TUMPUKAN MOMENTUM (audit celah uji skala 15 Des
       16.22 WIB, Restu: ya berarti apa celahnya, bedah jangan
       terlewatkan karena ini uji logika akun nyata). Putaran 9
       snapshot 16.22: 54 tertutup 35/19 PnL -$53,80; momentum
       n31 18/13 PnL -$43,28 = 80% minus (setara -21,64 UTC lot
       0,01), semua kalah SL penuh -$69,36, menang trailing
       +$26,08, MFE kalah median $0,011 (entry langsung melawan,
       tidak pernah menguntungkan), biaya momentum $27,90 dari
       total $48,60. Label bayangan kandidat EA sejak 13.49
       memisahkan: momentum tumpukan EMA20/50+RSI50 SEARAH n10
       menang 9 PnL +$9,85, tidak searah n15 menang 8 PnL
       -$26,81, dua paruh kelompok tidak searah sama buruk
       -$9,57/-$17,23. Replay jurnal candle snapshot M1+M5 dua
       jalur: mewajibkan tumpukan membaik 4/4 sel (M1
       +$26,15/+$24,58, M5 +$13,07/+$38,85). Kandidat lain
       ditolak: maks 1 searah, jeda sesudah SL, badan >=$0,80,
       trailing longgar/hibrida semua tidak konsisten atau
       memburuk. SATU gerbang sempit: momentum wajib tumpukan
       EMA20>EMA50+RSI>50 (long) / EMA20<EMA50+RSI<50 (short)
       candle tertutup tf rencana; belum terbaca = ditahan
       berlabel (momentum tanpa bukti tren tidak masuk, jalur
       balik/zona/WPR-AO/sweep tetap brutal dengan konfirmasi
       sendiri). Lot 2, saldo tidak direset, hajar PPI dan TP
       bergerak penuh tetap. Dinilai sinyal tertahan berlabel;
       dicabut bila tertahan mayoritas akan menang. */
    if (!metodeLain && jenisRencanaDari(r) === 'momentum') {
      const bk = bayanganKandidatEa(r);
      if (!bk || !bk.label || bk.label.tumpukanEmaRsi !== true)
        return 'ditahan momentum tanpa tumpukan EMA/RSI — entry ' + r.sisi + ' ' + f2(r.entry)
          + ' tanpa tumpukan EMA20/50+RSI50 searah (' + (bk
            ? 'EMA20 ' + bk.ema20 + ' EMA50 ' + bk.ema50 + ' RSI14 ' + bk.rsi14
            : 'label belum terbaca, candle tertutup <55')
          + '); audit celah 15 Des 16.22: momentum tanpa tumpukan n15 PnL -$26,81 vs searah n10 +$9,85, '
          + 'momentum adalah kelanjutan tren, tunggu tumpukan searah atau jalur metode lain yang berkonfirmasi sendiri';
    }
    /* Kesempatan cepat lawan arah (Restu 15 Des 14.01): jalur
       multi-metode yang LAWAN sisi entry terakhir jeda 30 detik
       saja supaya 2-3 posisi bisa hajar berdekatan; searah tetap
       jeda 2 menit (simulasi jeda pendek searah menghabiskan saldo).
       RE-ENTRY SEARAH SESUDAH MENANG TRAILING (audit candle turun
       besar 15 Des 14.18 WIB): short balik-engulfing 3705,59 tutup
       trailing +$0,99 dalam 11 detik, lalu jeda searah 2 menit
       menutup kelanjutan jatuh ke 3704,171 + candle 14.19 badan
       -0,935 — bot terbaca tidak membaca candle besar itu.
       Simulasi candle snapshot 160 bar M1+M5 dua jalur biaya $0,90:
       re-entry searah sesudah menang trailing badan kuat >=$0,80
       bukan ujung kumulatif membaik M5 +$8,83/+$31,75, M1
       0/+$0,61; trailing longgar 0,80/1,00 memburuk 4/4 sel,
       TP/SL ketat umum TP2-3/SL2 hancur M5. Jadi SATU longgar
       sempit: posisi terakhir searah MENANG trailing + badan
       pemicu >=$0,80 = jeda 30 detik; sesudah kalah/searah badan
       kedipan tetap 2 menit + gerbang kedipan. Ujung kumulatif di
       atas tetap menahan kejar pisau. */
    const lawanCepat = metodeLain && state.entryTerakhirSisi && r.sisi !== state.entryTerakhirSisi;
    const tutupTerakhir = state.tertutup && state.tertutup.length
      ? state.tertutup[state.tertutup.length - 1] : null;
    const menangCepat = !!(tutupTerakhir && tutupTerakhir.sisi === r.sisi
      && tutupTerakhir.pnl > 0 && tutupTerakhir.trailingAktif
      && Date.now() - tutupTerakhir.tutupAt <= 3 * 60000
      && Number.isFinite(r.momentumBadan) && Math.abs(r.momentumBadan) >= 0.8);
    const jedaMs = (lawanCepat || menangCepat) ? 30000 : JEDA_ANTAR_ENTRY_MS;
    if (state.terakhirEntryAt != null && Date.now() - state.terakhirEntryAt < jedaMs)
      return 'ditahan jeda antar-entry Mode 5 — entry terakhir ' + jamWib(state.terakhirEntryAt)
        + ', entry berikut paling cepat ' + jamWib(state.terakhirEntryAt + jedaMs)
        + (lawanCepat ? ' (jeda lawan-arah cepat 30 detik)'
          : menangCepat ? ' (jeda re-entry searah sesudah menang trailing 30 detik)'
          : ' (jeda 2 menit searah)');
    const searahJalan = state.posisi.filter((x) => x.sisi === r.sisi).length;
    if (searahJalan >= MAKS_SEARAH_TERBUKA)
      return 'ditahan maks ' + MAKS_SEARAH_TERBUKA + ' posisi searah Mode 5 — sudah ' + searahJalan + ' posisi ' + r.sisi
        + ' jalan, risiko satu arah dibatasi supaya satu gelombang tidak menghabiskan saldo $100';
    if (state.posisi.length >= MAKS_POSISI_TERBUKA)
      return 'ditahan ' + MAKS_POSISI_TERBUKA + ' posisi terbuka Mode 5 — batas total ' + MAKS_POSISI_TERBUKA + ' tercapai (risiko terbuka maks ±$10,20 di SL lantai); rencana tetap bersenjata menunggu satu posisi selesai';
    const peran = peranEntryDari(r);
    const lawanJalan = state.posisi.filter((x) => x.peranEntry === 'lawan-pendek');
    if (peran === 'lawan-pendek' && lawanJalan.length >= MAKS_LAWAN_PENDEK)
      return 'ditahan lawan-pendek sudah jalan — maks ' + MAKS_LAWAN_PENDEK + ' hedge scalp bersamaan (' + lawanJalan[0].tf + ' ' + lawanJalan[0].sisi + ' sedang menyelesaikan TP/SL/pembatalnya sendiri); rencana berlawanan kedua tidak ditumpuk';
    const sama = Number.isFinite(r.zonaA) && Number.isFinite(r.zonaB)
      ? state.posisi.find((x) => x.sisi === r.sisi
          && Number.isFinite(x.zonaA) && Number.isFinite(x.zonaB) && zonaSama(x, r, r.atr))
      : null;
    if (sama) return 'ditahan zona sama sudah terbuka — posisi ' + sama.tf + ' ' + sama.sisi + ' dari zona ' + f2(sama.zonaA) + '–' + f2(sama.zonaB) + ' sedang jalan; tambahan hanya dari zona BARU yang berbeda + pemicu candle tertutup baru, bukan zona yang sama ditumpuk karena minus';
    return null;
  }
  function akhiriRencana(r, hasil, sebab, now, ekstra) {
    state.rencana = state.rencana.filter((x) => x.id !== r.id);
    state.jedaRencana[kunciJedaRencana(r.tf, r)] = state.terakhirCandle[r.tf] || r.candleTerakhirT;
    const c = pastikanCorong(state.corong[r.tf]);
    const cj = c.perJenis[jenisRencanaDari(r)];
    if (hasil === 'dilewati') { c.dilewati++; cj.dilewati++; const k = sebab.split(' — ')[0].split(':')[0].slice(0, 60); c.sebabDilewati[k] = (c.sebabDilewati[k] || 0) + 1; }
    else if (hasil !== 'masuk' && c[hasil] != null) { c[hasil]++; if (cj[hasil] != null) cj[hasil]++; } /* 'masuk' dihitung pemanggil saat posisi benar-benar dibuka */
    catatSinyal(Object.assign({ at: now, jamWib: jamWib(now), tf: r.tf, sisi: r.sisi, jenisZona: r.jenisZona,
      jenisRencana: jenisRencanaDari(r), labelJenis: r.labelJenis || labelJenisRencana(jenisRencanaDari(r), r.sisi),
      utama: r.utama, hasil, sebab, rencanaId: r.id, entry: bulat(r.entry, 2), sl: bulat(r.sl, 2), tp: bulat(r.tp, 2),
      rrRencana: r.rrRencana, sentuhan: r.sentuhan, sesi: r.sesi,
      bayanganSupply: bayanganLongSupply(r),
      bayanganKandidatEa: bayanganKandidatEa(r) }, ekstra || {}));
  }

  /* Rencana momentum brutal dari SATU candle M1 tertutup yang badannya
     jelas. TP/SL dihitung dari harga tick nyata saat candle tutup
     (ASK/BID + selisih perkiraan), bukan dari tutup candle, supaya
     jarak TP/SL sesudah spread persis parameter brutal. */
  /* ANALISIS SINGKAT mode ketiga (kata Restu 14 Des 16.58 WIB):
     cepat, singkat, eksekusi — arah besar + momentum + zona ringkas,
     satu-dua kalimat terbaca Restu, tercatat di rencana/posisi/panel. */
  function analisisSingkat(a, sisi, momentumTeks, zonaTeks) {
    const m5 = state.analisis && state.analisis.M5;
    let arahBesar = 'arah besar M5 belum terbaca';
    if (m5 && m5.e21 && a && a.price) {
      const atas = a.price >= m5.e21;
      arahBesar = 'arah besar M5 ' + (atas ? 'NAIK' : 'TURUN') + ' (harga ' + f2(a.price)
        + (atas ? ' di atas' : ' di bawah') + ' EMA21 M5 ' + f2(m5.e21) + ')'
        + ((sisi === 'long') === atas ? ' — searah entry' : ' — melawan entry, hanya lolos bila bukan lawan arus kuat/balik kuat');
    }
    return 'Analisis singkat: ' + arahBesar + '; momentum: ' + momentumTeks
      + '; zona ringkas: ' + zonaTeks + '; kesimpulan: ' + (sisi === 'long' ? 'LONG' : 'SHORT')
      + ' lot 2 Mode 5 brutal lebar, SL lantai 2,50, TP lantai 4,00.';
  }
  function rencanaMomentum(a, candle, now, events, opsi) {
    opsi = opsi || {};
    const badan = candle.c - candle.o;
    const rentang = Math.max(0, candle.h - candle.l);
    const ambangBadan = opsi.ambangBadan != null ? opsi.ambangBadan
      : Math.max(MOMENTUM_BADAN_MIN, MOMENTUM_BADAN_ATR * a.atr);
    const rasioRange = opsi.rasioRange != null ? opsi.rasioRange : MOMENTUM_BADAN_RANGE;
    const jelas = Math.abs(badan) >= ambangBadan && rentang > 0 && Math.abs(badan) >= rasioRange * rentang;
    if (!jelas) return { jelas: false, badan, rentang, ambangBadan };
    if (!opsi.ujungBebas && Math.abs(badan) > MOMENTUM_UJUNG_MAKS_ATR * a.atr)
      return { jelas: false, ujung: true, badan, rentang, ambangBadan };
    const sisi = badan > 0 ? 'long' : 'short';
    const long = sisi === 'long';
    const t = tickSegar(now);
    const entryAcuan = t ? (long ? t.ask + SELISIH_PER_ONS : t.bid - SELISIH_PER_ONS) : candle.c;
    /* Ujung NYATA (audit 15 Des 13.55): yang dibayar entry tick
       ask/bid+selisih, bukan mid candle. Bila entry nyata sudah
       >0,8xATR dari buka candle, itu mengejar ujung walau badan
       mid lolos — kedaluwarsa, tunggu tarikan/candle segar. */
    if (!opsi.ujungBebas && Math.abs(entryAcuan - candle.o) > MOMENTUM_UJUNG_MAKS_ATR * a.atr)
      return { jelas: false, ujung: true, badan, rentang, ambangBadan, entryUjung: entryAcuan };
    const jarakSl = Math.min(BRUTAL_SL_MAKS, Math.max(BRUTAL_SL_MIN, BRUTAL_SL_MAKS_ATR * a.atr));
    const jarakTp = Math.max(BRUTAL_TP_MIN, Math.min(BRUTAL_RR_TANPA_TEMBOK * jarakSl, BRUTAL_TP_MAKS_ATR * a.atr));
    const sl = long ? entryAcuan - jarakSl : entryAcuan + jarakSl;
    const tp = long ? entryAcuan + jarakTp : entryAcuan - jarakTp;
    const dekat = events ? beritaDekat(events, now) : null;
    return { jelas: true, badan, rentang, ambangBadan, rencana: {
      id: idBaru('momentum'), tf: 'M1', sisi, jenisZona: opsi.jenisZona || 'momentum candle', utama: true,
      jenisRencana: 'momentum', metode: opsi.metode || 'momentum',
      labelJenis: opsi.labelJenis || labelJenisRencana('momentum', sisi),
      buktiJebol: null, zonaP: candle.c, zonaA: null, zonaB: null, sentuhan: 0, zonaHilangBeruntun: 0,
      dibuatAt: now, candleTerakhirT: candle.t, kedaluwarsaAt: now + JALUR.M1.langkah,
      entry: entryAcuan, sl, tp, rrRencana: bulat(jarakTp / jarakSl, 3),
      prominensiAtr: null, lebarZonaAtr: null, jarakZonaAtr: 0,
      sesi: sesiWib(now), skorTren: a.skor, struktur: a.struktur, rsi: bulat(a.rsi, 1),
      atr: a.atr, spreadSaatRencana: a.spreadDipakai, derauSumbu: a.derauSumbu,
      beritaDekat: !!dekat, beritaNama: dekat ? String(dekat.name || '').slice(0, 120) : '',
      dasarEntry: opsi.berjalan
        ? 'MOMENTUM BERJALAN CEPAT: candle M1 berjalan ' + (long ? 'NAIK' : 'TURUN') + ' badan ' + f2(Math.abs(badan))
          + ' dari buka ' + f2(candle.o) + ' (' + (candle.sumberBuka || 'ember tick bot') + ') ke harga kini ' + f2(candle.c)
          + ' (ambang maks($0,20, 0,15×ATR) = ' + f2(ambangBadan) + ', badan ' + f2(100 * Math.abs(badan) / rentang)
          + '% rentang berjalan, wajib ≥40%) — entry di tengah candle pada tick ini juga, tidak menunggu tutup ekstrem'
        : opsi.cepat
        ? 'RE-ENTRY CEPAT sesudah ' + opsi.antre.sebabTutup + ' (jeda ' + (now - opsi.antre.tutupAt) + ' ms dari penutupan): '
          + (opsi.balik
            ? 'BALIK ARAH CEPAT — harga berbalik ' + (long ? 'NAIK dari lembah intra-candle ' : 'TURUN dari puncak intra-candle ')
              + f2(candle.o) + ' ke harga kini ' + f2(candle.c) + ', gerak balik ' + f2(Math.abs(badan))
              + ' (ambang balik maks($0,35, 0,28×ATR) = ' + f2(ambangBadan) + ') — arah mengikuti gerak terkini, bukan badan candle keseluruhan'
            : 'candle M1 BERJALAN ' + (long ? 'NAIK' : 'TURUN') + ' badan ' + f2(Math.abs(badan)) + ' dari buka ' + f2(candle.o)
              + ' (' + (candle.sumberBuka || 'ember tick bot') + ') ke harga kini ' + f2(candle.c)
              + ' (ambang maks($0,25, 0,22×ATR) = ' + f2(ambangBadan) + ', badan ' + f2(100 * Math.abs(badan) / rentang)
              + '% rentang berjalan, wajib ≥45%)')
          + ' — entry searah pada tick ini juga, tidak menunggu candle tutup'
        : 'momentum candle M1 tertutup ' + (long ? 'NAIK' : 'TURUN') + ' badan ' + f2(Math.abs(badan))
          + ' (ambang maks($0,20, 0,15×ATR) = ' + f2(ambangBadan) + ', badan ' + f2(100 * Math.abs(badan) / rentang)
          + '% rentang) — entry searah candle di harga tick nyata, tanpa menunggu zona',
      dasarSL: 'MODE 5 BRUTAL LEBAR momentum: jarak SL ' + f2(jarakSl) + ' = maks(2,50, 1,2×ATR ' + f2(BRUTAL_SL_MAKS_ATR * a.atr) + ') dari entry tick nyata',
      dasarTP: 'MODE 5 BRUTAL LEBAR momentum: jarak TP ' + f2(jarakTp) + ' = maks(4,00, min(1,6×SL, 1,92×ATR)) dari entry tick nyata, biaya spread+selisih 0,45/ons tinggal 11% jarak TP lantai',
      tembokTeruji: false, lantaiSLMenang: false,
      pembatalLevel: sl,
      pemicu: opsi.cepat
        ? 're-entry cepat sesudah ' + opsi.antre.sebabTutup + ': ' + (opsi.balik
          ? 'balik arah cepat ' + (long ? 'naik dari lembah' : 'turun dari puncak') + ' intra-candle ≥' + f2(ambangBadan)
          : 'candle M1 berjalan ' + (long ? 'naik' : 'turun') + ' badan (≥' + f2(ambangBadan) + ' dan ≥45% rentang berjalan)')
          + ' pada tick segar'
        : 'candle M1 tertutup ' + (long ? 'naik' : 'turun') + ' badan jelas (≥' + f2(ambangBadan) + ' dan ≥48% rentang)',
      pembatal: 'TP/SL lebar Mode 5 atau batas waktu 45 menit',
      status: (opsi.berjalan ? 'MOMENTUM BERJALAN ' : opsi.cepat ? 'RE-ENTRY CEPAT ' : 'MOMENTUM ') + (long ? 'NAIK' : 'TURUN'),
      momentumBadan: bulat(badan, 3), momentumRentang: bulat(rentang, 3), momentumAmbang: bulat(ambangBadan, 3),
      analisisSingkat: analisisSingkat(a, sisi,
        'candle M1 ' + (opsi.berjalan ? 'berjalan ' : opsi.cepat ? 're-entry ' : '') + (long ? 'naik' : 'turun')
          + ' badan ' + f2(Math.abs(badan)) + ' (' + (rentang > 0 ? f2(100 * Math.abs(badan) / rentang) : '—') + '% rentang, ambang ' + f2(ambangBadan) + ')',
        'tanpa menunggu zona, entry tick nyata ' + f2(entryAcuan) + ', SL ' + f2(sl) + ', TP ' + f2(tp)),
      reentryCepat: opsi.cepat ? { dariPosisiId: opsi.antre.dariPosisiId, sebabTutup: opsi.antre.sebabTutup,
        tutupAt: opsi.antre.tutupAt, jedaMs: now - opsi.antre.tutupAt,
        sumberBukaCandle: candle.sumberBuka || null } : null,
    } };
  }

  /* Entry kertas jujur dari pemicu candle tertutup. Semua gerbang yang
     gagal = sinyal dilewati berlabel, bukan diam-diam hilang. */
  function cobaEntry(r, candlePemicu, now, kal) {
    const c = pastikanCorong(state.corong[r.tf]); /* terpicu dihitung evaluasi, termasuk yang ditahan/kalah urutan */
    const lewati = (sebab) => { akhiriRencana(r, 'dilewati', sebab, now, { candlePemicuT: candlePemicu.t,
      candlePemicu: { t: candlePemicu.t, o: bulat(candlePemicu.o, 2), h: bulat(candlePemicu.h, 2), l: bulat(candlePemicu.l, 2), c: bulat(candlePemicu.c, 2) } }); return null; };
    const pagar = pagarAktif(now);
    if (pagar.length) return lewati('pagar aktif — ' + pagar[0].nama + ': ' + pagar[0].sebab);
    const langkah = JALUR[r.tf].langkah;
    if (now - (candlePemicu.t + langkah) > 2 * langkah)
      return lewati('pemicu telat — candle pemicu ketahuan lebih dari 2 candle sesudah tutupnya, harga entry jujurnya sudah lewat');
    const ditahan = sebabDitahan(r); /* pengaman RAK 28g: evaluasi menahan lebih dulu, ini jaring terakhir */
    if (ditahan) return lewati(ditahan);
    if (!kal.events) return lewati('kalender tidak terbaca — berita USD tidak bisa dipastikan aman, entry ditahan (' + (kal.galat || 'galat') + ')');
    const berita = beritaMenghadang(kal.events, now);
    if (berita) return lewati('berita USD berdampak tinggi — "' + String(berita.name || '').slice(0, 100) + '" ' + jamWib(Date.parse(berita.time)) + '; entry ditahan 30 mnt sebelum / 15 mnt sesudah, SL tidak dilebarkan pura-pura');
    const t = tickSegar(now);
    /* RAK 29b jaring terakhir: evaluasi menahan berlabel lebih dulu
       (gerbangSegarEntry), ini pagar yang sama bila jalur lain sampai
       sini. TP/SL posisi jalan tetap pagar pantau 30 dtk semula. */
    if (!t || t.umurMs < -5000 || t.umurMs > AMBANG_SEGAR_ENTRY[r.tf].tickMs)
      return lewati('tick basi — tick terakhir berumur ' + umurTeks(t ? t.umurMs : null)
        + ' (ambang entry ' + r.tf + ' ' + umurTeks(AMBANG_SEGAR_ENTRY[r.tf].tickMs) + '), entry tidak dikarang dari harga lama');
    /* Momentum brutal: gerbang spreadnya panik saja (>2x lantai
       bukti MT5); gerbang 0,15xATR di bawah tetap untuk rencana zona
       (di M1 gerbang itu yang membuat entry mustahil, lihat kepala). */
    if (jenisRencanaDari(r) === 'momentum' && t.spread > MOMENTUM_SPREAD_MAKS)
      return lewati('spread panik momentum — spread efektif ' + f2(t.spread) + ' > ' + f2(MOMENTUM_SPREAD_MAKS)
        + ' (2x lantai bukti MT5 $0,35); entry momentum ditahan, TP ketat tidak menutup biaya selebar itu');
    /* RAK 29c: FRAKSI_SPREAD_ATR tetapan yang sama dengan label mustahil */
    if (jenisRencanaDari(r) !== 'momentum' && t.spread > FRAKSI_SPREAD_ATR * r.atr) return lewati('spread terlalu lebar — spread efektif ' + f2(t.spread)
      + (t.lantaiDipakai ? ' (lantai bukti MT5 $0,35; biquote mentah ' + f2(t.spreadMentah) + ')' : ' (biquote mentah, di atas lantai $0,35)')
      + ' > 0,15×ATR (' + f2(FRAKSI_SPREAD_ATR * r.atr) + ', ATR ' + f2(r.atr) + ' butuh ≥' + f2(t.spread / FRAKSI_SPREAD_ATR) + ')');
    const long = r.sisi === 'long';
    const hargaTick = long ? t.ask : t.bid;               /* long bayar ASK, short jual BID */
    const entry = long ? hargaTick + SELISIH_PER_ONS : hargaTick - SELISIH_PER_ONS;
    const peranEntry = peranEntryDari(r); /* RAK 28j, dari buku terbuka — bukan dari minus */
    const lawanPendek = peranEntry === 'lawan-pendek';
    /* TP lawan-pendek = yang LEBIH DEKAT: TP rencana (sebelum tembok)
       atau 1,5xATR dari entry nyata. SL tetap struktural rencana
       sendiri. Posisi lain: TP rencana persis seperti semula. */
    /* Lantai TP brutal minim-kalah 1,30 tetap berlaku untuk lawan-pendek:
       potongan 0,6xATR tidak boleh menurunkannya ke bawah biaya
       (itu yang membuat momentum lawan ditolak RR <1,0). */
    /* TP POTONG/SWEEP TIDAK DITIMPA LANTAI $4 (audit 15 Des 14.40,
       ketukan Restu 15.22): short sweep entry 3703,23 TP potong
       tembok DEMAND 3700,04 (nilai +$6,28) hilang jadi 3699,23
       karena lantai TP lawan-pendek BRUTAL_TP_MIN $4,00 menimpa
       TP yang sengaja dipotong dekat. Pola sama mengancam TP
       sweep-lawan dekat entry pertama bila posisi pertama masih
       jalan (peran lawan-pendek). TP berlabel potong/sweep =
       keputusan tempat yang disengaja, dipakai persis; lantai
       $4 dan cap 1,92xATR hanya untuk lawan-pendek biasa. RR
       nyata tetap pagar (potong >=0,8, sweep >=1,0). */
    const tpDilindungi = !!(r.tpTembokPotong || r.sweepLawan);
    const tpEfektif = tpDilindungi ? r.tp
      : lawanPendek
      ? (long ? Math.max(entry + BRUTAL_TP_MIN, Math.min(r.tp, entry + TP_LAWAN_MAKS_ATR * r.atr))
              : Math.min(entry - BRUTAL_TP_MIN, Math.max(r.tp, entry - TP_LAWAN_MAKS_ATR * r.atr)))
      : r.tp;
    const jarakSl = long ? entry - r.sl : r.sl - entry;
    const jarakTp = long ? tpEfektif - entry : entry - tpEfektif;
    if (!(jarakSl > 0)) return lewati('harga sudah melewati SL rencana — entry nyata ' + f2(entry) + ' di luar SL ' + f2(r.sl));
    /* Pagar anti-melebar 14 Des 22.03 WIB: jarak SL nyata tidak boleh
       lebih lebar dari rencana (entry bergeser menjauh) dan tidak
       boleh menembus pagar keras cap SL. Rencana lama sebelum pagar
       ini ikut tertahan di sini. */
    const jarakSlRencana = Math.abs(r.entry - r.sl);
    if (jarakSl > BRUTAL_SL_MAKS + 0.01) return lewati('SL terlalu lebar — jarak SL nyata $' + f2(jarakSl) + ' menembus pagar keras $' + f2(BRUTAL_SL_MAKS) + ' (risiko lot 2 $' + f2((jarakSl + SELISIH_PER_ONS) * 2) + '); entry dilewati, SL tidak dilebarkan');
    if (jarakSl > jarakSlRencana + 0.01) return lewati('SL melebar dari rencana — jarak rencana $' + f2(jarakSlRencana) + ' menjadi $' + f2(jarakSl) + ' karena entry nyata bergeser; entry dilewati, risiko tidak ditambah diam-diam');
    const rrNyata = jarakTp / jarakSl;
    if (!(rrNyata >= (r.tpTembokPotong ? 0.8 : 1.0))) return lewati('RR nyata menyusut — sesudah harga entry sungguhan ' + f2(entry) + ' (spread+selisih'
      + (lawanPendek && tpEfektif !== r.tp ? ', TP lawan-pendek dipotong ke 1,5×ATR = ' + f2(tpEfektif) + ' dari TP rencana ' + f2(r.tp) : '')
      + ') RR tinggal 1 : ' + f2(rrNyata) + ' (<1,0)');
    const marginTerpakai = state.posisi.reduce((a, x) => a + (x.margin || 0), 0);
    const risikoTerbuka = state.posisi.reduce((a, x) => a + (x.risikoDolar || 0), 0);
    const u = ukuranPosisi(jarakSl, entry, state.ekuitas, marginTerpakai, sisaJatahRugiHarian(), risikoTerbuka);
    if (u && u.risikoKelewatPagar) return lewati('risiko 2 lot kelewat pagar — jarak SL $' + f2(u.jarakSL)
      + ' di 0,1 ons risikonya ' + f2(u.risikoNyata * 100) + ' USC'
      + (u.risikoTerbuka > 0 ? ' + posisi terbuka ' + f2(u.risikoTerbuka * 100) + ' USC' : '')
      + ', sisa jatah hanya ' + f2(u.sisaJatahRugi * 100) + ' USC (ekuitas-$0,50); entry dilewati, lot TIDAK dikecilkan diam-diam');
    if (u && u.marginKurang) return lewati('margin bebas kurang — bebas $' + f2(u.marginBebas) + ', 2 lot cent 1:2000 butuh $' + f2(u.marginButuh));
    if (!u || !(u.ons > 0)) return lewati('ukuran tidak bisa dihitung — ekuitas/jarak SL tidak sah');
    /* Konteks buku saat buka, HANYA dicatat untuk rapor (berapa posisi
       jalan, PnL jalan buku di tick yang sama) — tidak pernah jadi
       syarat entry; minus/plus tidak membuka dan tidak menahan. */
    const pnlBukuSaatBuka = bulat(state.posisi.reduce((a, x) => {
      const harga = x.sisi === 'long' ? t.bid : t.ask;
      const keluar = x.sisi === 'long' ? harga - SELISIH_PER_ONS : harga + SELISIH_PER_ONS;
      return a + (x.sisi === 'long' ? keluar - x.entry : x.entry - keluar) * x.ons - (x.komisiEntry || 0);
    }, 0), 4);
    const posisi = Object.assign({}, r, {
      peranEntry, labelPeranEntry: labelPeranEntry(peranEntry),
      tp: tpEfektif, tpRencana: r.tp,
      dasarTpLawan: tpDilindungi
        ? 'TP ' + (r.sweepLawan ? 'sweep-lawan dekat entry pertama' : 'potong sebelum tembok')
          + ' ' + f2(r.tp) + ' dipertahankan persis — lantai TP $4,00 lawan-pendek tidak menimpanya (audit 15 Des 14.40)'
        : lawanPendek ? (tpEfektif === r.tp
        ? 'TP rencana sendiri ' + f2(r.tp) + ' sudah dalam 1,5×ATR dari entry — tidak dipotong'
        : 'TP lawan-pendek dipotong ke 1,5×ATR dari entry nyata (' + f2(tpEfektif) + '), lebih dekat dari TP rencana ' + f2(r.tp) + ' — pendek-pendek saja, SL tetap struktural') : null,
      posisiTerbukaSaatBuka: state.posisi.length, pnlBukuSaatBuka,
      id: idBaru('posisi'), rencanaId: r.id, entryRencana: r.entry, entry,
      entryTick: hargaTick, bidEntry: t.bid, askEntry: t.ask, midEntry: t.mid,
      spreadEntry: t.spread, spreadEfektifEntry: t.spread, spreadMentahEntry: t.spreadMentah,
      bidMentahEntry: t.bidMentah, askMentahEntry: t.askMentah, lantaiSpreadDipakai: !!t.lantaiDipakai,
      sumberTick: t.source || '', tickAt: t.receivedAt,
      bukaAt: now, bukaWib: jamWib(now), candlePemicuT: candlePemicu.t,
      /* Bukti data pemicu nyata untuk halaman (11 Des 2026, Restu: bot
         bersampingan data, bukan tebakan) — OHLC candle tertutup yang
         benar-benar memicu; hanya dicatat, gerbangnya tidak berubah. */
      candlePemicu: { t: candlePemicu.t, o: bulat(candlePemicu.o, 2), h: bulat(candlePemicu.h, 2), l: bulat(candlePemicu.l, 2), c: bulat(candlePemicu.c, 2) },
      batasWaktuAt: now + (lawanPendek ? BATAS_LAWAN_PENDEK[r.tf] : JALUR[r.tf].batasPosisi),
      jarakSl, jarakTp, rrNyata: bulat(rrNyata, 3),
      ons: u.ons, lotCent: u.lotCent, margin: bulat(u.margin, 4),
      leverage: u.leverage, leverageEfektif: u.leverageEfektif, modelAkun: MODEL_AKUN,
      risikoDolar: u.risikoNyata, nilaiPosisi: u.nilaiPosisi, pagarUkuran: u.pagarUkuran,
      sisaJatahRugiSaatBuka: bulat(sisaJatahRugiHarian(), 4), ekuitasSaatBuka: state.ekuitas,
      mfeJarak: 0, maeJarak: 0, hargaTerbaik: entry, hargaTerburuk: entry,
      /* Ambil $1 cepat lawan arah (Restu 15 Des 14.01): jalur
         balik-engulfing/zona-pantulan trailing aktif jarak $0,50
         = profit kotor $1 di lot 2, SL langsung mengunci tiap
         tick; TP lebar tetap (TP tetap $1 ditolak simulasi:
         M1 +$0,10, M5 -$2,80/-$18,60 vs standar +$9,84/+$12,20;
         trailing aktif 0,50: M1 +$13,27/+$16,57, M5 +$9,79/+$1,74). */
      trailingAktifJarak: TRAILING_AKTIF_JARAK, /* $0,50 semua metode sejak 15 Des 14.46 WIB (perintah Restu amankan trailing seminimal $0,50) */
      slAwal: r.sl, trailingAktif: false, trailingGeser: 0, profitTerkunci: null, trailingAktifAt: null,
      mfeAt: null, maeAt: null, pemicuSaatFloating: [], pemicuFloatingTotal: 0,
      /* RAK 28k: konteks saja, bukan syarat — entry sesudah SL boleh
         hanya karena pemicu barunya muncul, pagar tetap yang bicara. */
      tutupTerakhirSebelumBuka: state.tertutup.length ? (() => { const x = state.tertutup[state.tertutup.length - 1];
        return { sebabTutup: x.sebabTutup, tutupAt: x.tutupAt, tf: x.tf, sisi: x.sisi,
          peranEntry: x.peranEntry || null, pnl: x.pnl, jedaMs: now - x.tutupAt }; })() : null,
      biayaSpreadEntry: Math.abs(hargaTick - t.mid) * u.ons,
      biayaSelisihEntry: SELISIH_PER_ONS * u.ons,
      komisiEntry: (KOMISI_PERSEN / 100) * entry * u.ons,
    });
    delete posisi.kedaluwarsaAt;
    /* Uji bayangan H1: dicatat pada tick entry yang sama, sesudah
       semua gerbang lolos — hasil ini tidak dibaca gerbang mana pun. */
    posisi.bayanganH1 = cacheBayanganH1.bars
      ? nilaiBayanganH1(cacheBayanganH1.bars, r.sisi, t.mid, now, 'entry langsung')
      : null;
    if (posisi.bayanganH1 && posisi.analisisSingkat
        && posisi.analisisSingkat.indexOf('Bayangan H1') < 0)
      posisi.analisisSingkat += ' ' + posisi.bayanganH1.teks;
    /* Pencatat bayangan sesi/kalender: dicatat pada tick entry yang
       sama, sesudah semua gerbang lolos — tidak dibaca gerbang. */
    posisi.bayanganSesiKalender = nilaiBayanganSesiKalender({ at: now, atr: r.atr, atrTf: r.tf,
      spread: t.spread, spreadMentah: t.spreadMentah, lantaiDipakai: t.lantaiDipakai,
      events: kal.events, ingatan: state.kalenderIngatan,
      ingatanMulaiAt: state.kalenderIngatanMulaiAt, kalenderLengkapSejak: kal.cakupanDari,
      sumber: 'entry langsung' });
    if (posisi.analisisSingkat && posisi.analisisSingkat.indexOf('Bayangan sesi/kalender') < 0)
      posisi.analisisSingkat += ' ' + posisi.bayanganSesiKalender.teks;
    posisi.bayanganZona = nilaiBayanganZona(deps.zonaBedah, r.sisi, entry, posisi.tp);
    posisi.bayanganSupply = bayanganLongSupply(r); /* bayangan saja, entry tidak diubah */
    posisi.bayanganKandidatEa = bayanganKandidatEa(r); /* bayangan kandidat EA, entry tidak diubah */
    posisi.bayanganCandle = nilaiBayanganCandle(
      cacheCandle[r.tf] && cacheCandle[r.tf].bars, candlePemicu, r.sisi);
    if (posisi.bayanganCandle && posisi.analisisSingkat
        && posisi.analisisSingkat.indexOf('Bayangan struktur candle') < 0)
      posisi.analisisSingkat += ' ' + posisi.bayanganCandle.teks;
    if (posisi.bayanganZona && posisi.analisisSingkat
        && posisi.analisisSingkat.indexOf('Bayangan zona bedah') < 0)
      posisi.analisisSingkat += ' ' + posisi.bayanganZona.teks;
    posisi.tpBergerakPenuh = tpDilindungi ? null
      : { label: 'tp-bergerak-penuh', capJarak: TP_GESER_CAP, capPoin: TP_GESER_CAP * 100,
          dasar: 'perintah Restu 15 Des 16.05 WIB: TP utama bergerak penuh mengikuti harga, cap jarak entry+/-$100 = 10.000 poin (setara profit maks 100 UTC=$1 di lot 0,01 cent akun nyata); TP potong tembok/sweep-lawan tidak ikut dilebarkan' };
    if (posisi.tpBergerakPenuh && posisi.analisisSingkat
        && posisi.analisisSingkat.indexOf('tp-bergerak-penuh') < 0)
      posisi.analisisSingkat += ' [tp-bergerak-penuh cap $100/10.000 poin]';
    pastikanSlMenyusut(posisi); /* bayangan sl-menyusut sejak entry, SL nyata tidak diubah */
    if (posisi.analisisSingkat && posisi.analisisSingkat.indexOf('sl-menyusut') < 0)
      posisi.analisisSingkat += ' [sl-menyusut bayangan: MFE>=$0,30 SL bayangan naik entry+/-0,05, trailing $0,50 ambil alih]';
    posisi.newsHajar = labelNewsHajar(now, t.spread);
    if (posisi.newsHajar && posisi.analisisSingkat
        && posisi.analisisSingkat.indexOf('news-hajar/PPI') < 0)
      posisi.analisisSingkat += ' [news-hajar/PPI uji kertas satu malam ketukan Restu 15.52 WIB: entry jendela 20.00-20.45 yang biasanya ditahan gerbang berita; spread entry ' + f2(t.spread) + ', pagar lain tetap.]';
    state.posisi.push(posisi);
    state.terakhirEntryAt = now;
    state.entryTerakhirSisi = r.sisi; /* rem flip: acuan sinyal berikut */
    state.entryTotal[r.tf]++; c.masuk++; c.perJenis[jenisRencanaDari(r)].masuk++;
    akhiriRencana(r, 'masuk', 'masuk kertas 2 lot Mode 5 [' + labelPeranEntry(peranEntry) + '] di ' + f2(entry) + ' (' + (long ? 'ASK' : 'BID') + ' efektif ' + f2(hargaTick)
      + (posisi.newsHajar ? ' [news-hajar/PPI]' : '')
      + ', spread efektif ' + f2(t.spread) + (t.lantaiDipakai ? ' lantai MT5 (mentah ' + f2(t.spreadMentah) + ')' : ' mentah')
      + ' + selisih perkiraan $0,05/ons), risiko $' + f2(u.risikoNyata) + ' (' + f2(u.risikoNyata / MODAL_AWAL * 100) + '% saldo $100), RR nyata 1 : ' + f2(rrNyata) + '. ' + (posisi.analisisSingkat || ''), now, { posisiId: posisi.id, peranEntry, metode: r.metode || 'momentum', newsHajar: posisi.newsHajar, tpBergerakPenuh: posisi.tpBergerakPenuh, bayanganH1: posisi.bayanganH1, bayanganSesiKalender: posisi.bayanganSesiKalender, bayanganZona: posisi.bayanganZona, bayanganCandle: posisi.bayanganCandle });
    simpan(true);
    return posisi;
  }

  /* Kunci profit trailing: SL hanya bergerak searah mengunci profit,
     tidak pernah mundur. harga = sisi keluar nyata (long bid, short ask). */
  /* Penjaga invariant: SL posisi terbuka tidak pernah lebih lebar
     dari SL awal; satu-satunya geser sah trailing mengunci. */
  function jagaSlTidakMelebar(p) {
    if (p.slAwal == null) { p.slAwal = p.sl; return false; }
    if (p.sisi === 'long' && p.sl < p.slAwal - 0.001) { p.sl = p.slAwal; return true; }
    if (p.sisi !== 'long' && p.sl > p.slAwal + 0.001) { p.sl = p.slAwal; return true; }
    return false;
  }
  function geserTrailing(p, harga, now) {
    const long = p.sisi === 'long';
    const profitJarak = long ? harga - p.entry : p.entry - harga;
    /* Aktivasi efektif seminimal $0,50 (Restu 15 Des 14.46): posisi
       lama yang tersimpan trailingAktifJarak $1,00 ikut diamankan
       sesudah deploy, tidak menunggu entry baru. */
    const aktifJarak = Math.min(p.trailingAktifJarak || TRAILING_AKTIF_JARAK, TRAILING_AKTIF_JARAK);
    if (!(profitJarak >= aktifJarak)) return false;
    if (p.slAwal == null) p.slAwal = p.sl;
    let kandidat = long ? harga - TRAILING_JARAK : harga + TRAILING_JARAK;
    /* Spread lebar tetap untung bersih (Restu 15 Des 14.03):
       lantai kunci trailing adaptif spread entry — SL lantai
       entry+/-(spreadEntry+0,20), minimum 0,55, supaya tutup di
       lantai selalu bersih >=$1 total lot 2 sesudah selisih
       keluar, walau spread entry lebar. Simulasi lantai 0,55 vs
       0,10 aktif 0,50: M1 +$9,06/+$12,36 vs +$7,37/+$10,67,
       M5 +$10,80/+$2,76 vs +$9,90/+$1,86 — membaik 4/4 sel. */
    const lantaiJarak = Math.max(0.55, (p.spreadEntry || LANTAI_SPREAD) + 0.20, TRAILING_LANTAI_PROFIT);
    const lantai = long ? p.entry + lantaiJarak : p.entry - lantaiJarak;
    kandidat = long ? Math.max(kandidat, lantai) : Math.min(kandidat, lantai);
    const membaik = long ? kandidat > p.sl + 0.001 : kandidat < p.sl - 0.001;
    if (!membaik) return false;
    const pertama = !p.trailingAktif;
    p.sl = bulat(kandidat, 4);
    p.trailingAktif = true;
    if (pertama) p.trailingAktifAt = now;
    p.trailingGeser = (p.trailingGeser || 0) + 1;
    const keluarTerkunci = long ? p.sl - SELISIH_PER_ONS : p.sl + SELISIH_PER_ONS;
    p.profitTerkunci = bulat((long ? keluarTerkunci - p.entry : p.entry - keluarTerkunci) * p.ons - (p.komisiEntry || 0), 4);
    if (pertama) catatSinyal({ at: now, jamWib: jamWib(now), tf: p.tf, sisi: p.sisi,
      jenisZona: 'kunci profit trailing', jenisRencana: 'momentum', labelJenis: 'kunci profit trailing',
      hasil: 'SL digeser mengunci profit',
      sebab: 'posisi ' + p.sisi + ' profit jarak $' + f2(profitJarak) + ' >= $' + f2(aktifJarak)
        + ' — SL digeser dari ' + f2(p.slAwal) + ' ke ' + f2(p.sl) + ' (jarak trailing $' + f2(TRAILING_JARAK)
        + ' di belakang harga sisi keluar, lantai entry' + (long ? '+' : '-') + f2(TRAILING_LANTAI_PROFIT)
        + '), profit bersih terkunci $' + f2(p.profitTerkunci) + ' bila SL itu kena; SL tidak pernah mundur' });
    return true;
  }

  /* BAYANGAN SL MENYUSUT (celah Restu 15 Des 16.26 WIB, varian
     break-even cepat): begitu MFE >= $0,30 SL bayangan naik ke
     entry+/-0,05 (impas bersih sesudah selisih keluar) dan bertahan;
     trailing nyata $0,50 mengambil alih bila terbang. SL NYATA
     tidak diubah bayangan ini — replay jurnal tidak konsisten
     (lihat tetapan SL_MENYUSUT_AMBANG_MFE). Dinilai dari
     pnlBayangan vs pnl nyata tiap posisi tertutup. */
  function pastikanSlMenyusut(p) {
    if (!p.slMenyusut) p.slMenyusut = { label: 'sl-menyusut', varian: 'break-even-cepat',
      ambangMfe: SL_MENYUSUT_AMBANG_MFE, aktif: false, slBayangan: null,
      aktifAt: null, kenaAt: null, pnlBayangan: null, deltaPnl: null,
      status: 'menunggu-hijau' };
    return p.slMenyusut;
  }
  function nilaiSlMenyusut(p, harga, now) {
    const b = pastikanSlMenyusut(p);
    if (b.kenaAt != null || b.status === 'trailing-ambil-alih') return false;
    const long = p.sisi === 'long';
    let berubah = false;
    if (!b.aktif && p.mfeJarak >= SL_MENYUSUT_AMBANG_MFE) {
      b.aktif = true; b.aktifAt = now;
      b.slBayangan = bulat(long ? p.entry + SELISIH_PER_ONS : p.entry - SELISIH_PER_ONS, 4);
      b.status = 'menyusut-bertahan';
      berubah = true;
    }
    if (b.aktif && (long ? harga <= b.slBayangan : harga >= b.slBayangan)) {
      b.kenaAt = now; b.status = 'kena-bayangan';
      const keluar = long ? b.slBayangan - SELISIH_PER_ONS : b.slBayangan + SELISIH_PER_ONS;
      b.pnlBayangan = bulat((long ? keluar - p.entry : p.entry - keluar) * p.ons
        - (p.komisiEntry || 0), 4);
      berubah = true;
    } else if (p.trailingAktif) {
      b.status = 'trailing-ambil-alih';
      berubah = true;
    }
    return berubah;
  }

  function geserTpDekatPicu(p, harga) {
    const long = p.sisi === 'long';
    const sisa = long ? p.tp - harga : harga - p.tp;
    if (!(sisa <= TP_GESER_SISA)) return false;
    if (p.tpAwal == null) p.tpAwal = p.tp;
    let kandidat = long ? harga + TP_GESER_DEPAN : harga - TP_GESER_DEPAN;
    /* TP potong tembok / sweep-lawan tidak boleh digeser menembus
       tembok / melewati entry pertama lawan (TP dekatnya justru
       maksudnya: kena sebelum SL pertama). Cap = yang lebih dekat. */
    const capKandidat = [long ? p.entry + TP_GESER_CAP : p.entry - TP_GESER_CAP];
    if (p.tpTembokPotong) capKandidat.push(p.tpTembokPotong.tpPotong);
    if (p.sweepLawan) capKandidat.push(p.sweepLawan.tpLawan);
    const cap = long ? Math.min(...capKandidat) : Math.max(...capKandidat);
    kandidat = long ? Math.min(kandidat, cap) : Math.max(kandidat, cap);
    const membaik = long ? kandidat > p.tp + 0.001 : kandidat < p.tp - 0.001;
    if (!membaik) return false;
    p.tp = bulat(kandidat, 4); p.tpGeser = (p.tpGeser || 0) + 1;
    if (!p.tpTembokPotong && !p.sweepLawan && !p.tpBergerakPenuh
        && Math.abs(p.tp - p.entry) > 8)
      p.tpBergerakPenuh = { label: 'tp-bergerak-penuh', capJarak: TP_GESER_CAP, capPoin: TP_GESER_CAP * 100,
        dasar: 'TP digeser melewati cap lama $8 sesudah deploy 15 Des 16.05 WIB, cap kini entry+/-$100' };
    return true;
  }
  function tutupPosisi(p, hargaTickKeluar, t, sebab, now) {
    const long = p.sisi === 'long';
    const keluar = long ? hargaTickKeluar - SELISIH_PER_ONS : hargaTickKeluar + SELISIH_PER_ONS;
    const komisiKeluar = (KOMISI_PERSEN / 100) * keluar * p.ons;
    const kotor = pnlHarga(p.sisi, p.entry, keluar, p.ons);
    const pnl = kotor - p.komisiEntry - komisiKeluar;
    const tertutup = Object.assign({}, p, {
      tutupAt: now, tutupWib: jamWib(now), sebabTutup: sebab,
      sebabTutupRinci: sebab === 'SL' && p.trailingAktif ? 'SL trailing — profit terkunci (SL awal ' + f2(p.slAwal != null ? p.slAwal : p.sl) + ' digeser ' + (p.trailingGeser || 0) + 'x ke ' + f2(p.sl) + ')' : sebab,
      hargaKeluar: keluar, keluarTick: hargaTickKeluar,
      bidKeluar: t ? t.bid : null, askKeluar: t ? t.ask : null, spreadKeluar: t ? t.spread : null,
      spreadMentahKeluar: t ? t.spreadMentah : null, lantaiSpreadKeluar: t ? !!t.lantaiDipakai : null,
      /* RAK 29a: TP/SL yang kena di tick panik berlabel apa adanya. */
      kualitasTickKeluar: t ? (t.kualitas || 'normal') : null,
      catatanTickKeluar: t ? (t.catatanTick || null) : null,
      /* RAK 29c: stop-out/pembatal/waktu yang tick-nya sudah melewati
         TP/SL juga mencatat gap dari level yang terlewati itu — gap
         raksasa tidak boleh tercatat null. */
      gapDariLevel: sebab === 'TP' ? bulat(Math.abs(hargaTickKeluar - p.tp), 4)
        : sebab === 'SL' ? bulat(Math.abs(hargaTickKeluar - p.sl), 4)
        : (long ? hargaTickKeluar <= p.sl : hargaTickKeluar >= p.sl) ? bulat(Math.abs(hargaTickKeluar - p.sl), 4)
        : (long ? hargaTickKeluar >= p.tp : hargaTickKeluar <= p.tp) ? bulat(Math.abs(hargaTickKeluar - p.tp), 4) : null,
      levelTerlewati: sebab === 'TP' || sebab === 'SL' ? sebab
        : (long ? hargaTickKeluar <= p.sl : hargaTickKeluar >= p.sl) ? 'SL'
        : (long ? hargaTickKeluar >= p.tp : hargaTickKeluar <= p.tp) ? 'TP' : null,
      pnlKotorHarga: bulat(kotor, 4), pnl: bulat(pnl, 4),
      r: p.risikoDolar > 0 ? bulat(pnl / p.risikoDolar, 3) : null,
      biayaSpread: bulat(p.biayaSpreadEntry + (t ? Math.abs(hargaTickKeluar - t.mid) * p.ons : 0), 4),
      biayaSelisih: bulat(p.biayaSelisihEntry + SELISIH_PER_ONS * p.ons, 4),
      biayaKomisi: bulat(p.komisiEntry + komisiKeluar, 4),
      bayanganAktif: sebab === 'SL' && now < p.batasWaktuAt, bayanganTpAt: null,
      lamaMs: now - p.bukaAt,
    });
    /* Finalisasi bayangan sl-menyusut: tidak kena = hasil bayangan
       sama dengan nyata; kena = pnlBayangan impas tercatat, delta
       menunjukkan apa yang diselamatkan/dibunuh mekanisme ini. */
    const bMenyusut = pastikanSlMenyusut(tertutup);
    if (bMenyusut.pnlBayangan == null) bMenyusut.pnlBayangan = tertutup.pnl;
    bMenyusut.deltaPnl = bulat(bMenyusut.pnlBayangan - tertutup.pnl, 4);
    if (bMenyusut.status === 'menunggu-hijau') bMenyusut.status = 'tidak-pernah-hijau';
    else if (bMenyusut.status === 'menyusut-bertahan') bMenyusut.status = 'bertahan-sampai-tutup';
    state.posisi = state.posisi.filter((x) => x.id !== p.id);
    state.tertutup.push(tertutup);
    if (state.tertutup.length > MAKS_TERTUTUP) state.tertutup = state.tertutup.slice(-MAKS_TERTUTUP);
    state.ekuitas = bulat(state.ekuitas + pnl, 4);
    state.puncakEkuitas = Math.max(state.puncakEkuitas, state.ekuitas);
    state.drawdownTerbesar = Math.max(state.drawdownTerbesar, state.puncakEkuitas - state.ekuitas);
    if (sebab === 'SL') {
      /* MINIM-KALAH: 2 SL beruntun searah = jeda arah itu 10 menit */
      const js = state.jedaSlSearah && state.jedaSlSearah.sisi === p.sisi
        ? state.jedaSlSearah : { sisi: p.sisi, n: 0, sampai: 0 };
      js.n++;
      if (js.n >= 2) { js.sampai = now + JEDA_SL_SEARAH_MS; js.n = 0; }
      state.jedaSlSearah = js;
      state.slBeruntun++;
      if (state.slBeruntun >= 4) {
        state.jedaSampai = null; /* MODE BRUTAL: jeda 4 SL dihapus */
        state.jedaSebab = '4 SL beruntun — mode brutal tanpa jeda, ukuran TIDAK digandakan (tanpa martingale).';
        state.slBeruntun = 0;
      }
    } else { state.slBeruntun = 0; if (sebab === 'TP') state.jedaSlSearah = null; }
    periksaAkhir(now);
    /* RE-ENTRY CEPAT: TP, SL, dan batas waktu sama-sama mengantre
       satu re-entry (kata Restu 14.49-14.50 WIB). Dinilai pada tick
       segar berikutnya di pantauTick, bukan menunggu candle tutup.
       Saklar berhenti / putaran selesai / stop-out tidak mengantre. */
    if ((sebab === 'TP' || sebab === 'SL' || sebab === 'waktu habis')
        && state.hidup && !state.putaran.selesai) {
      const rc = pastikanReentryCepat();
      if (!rc.antre.some((x) => x.dariPosisiId === p.id)) {
        rc.antre.push({ dariPosisiId: p.id, sebabTutup: sebab, sisiTutup: p.sisi,
          tutupAt: now, tungguSebab: null });
        rc.statistik.antre++;
        catatSinyal({ at: now, jamWib: jamWib(now), tf: 'M1', sisi: p.sisi,
          jenisZona: 're-entry cepat', jenisRencana: 'momentum', labelJenis: 're-entry cepat',
          hasil: 're-entry cepat antre',
          sebab: 'posisi ' + p.sisi + ' tertutup ' + sebab + ' — satu re-entry diantre, dinilai pada tick segar berikutnya dari arah candle M1 berjalan (badan ≥ maks($0,25, 0,22×ATR) dan ≥45% rentang berjalan, atau balik arah ≥ maks($0,35, 0,28×ATR)), tidak menunggu candle tutup' });
      }
    }
    simpan(true);
    return tertutup;
  }

  /* Penilai re-entry cepat, dipanggil pantauTick tiap tick segar
     sesudah penutupan TP/SL/waktu diproses. Satu antre = satu
     percobaan entry; arah belum jelas = tetap antre dinilai tick
     berikutnya (kedaluwarsa berlabel 6 menit), gerbang yang menolak
     di cobaEntry/sebabDitahan = antre selesai berlabel, tidak
     diulang buta. Jeda 1 dtk antar re-entry cepat anti-loop. */
  function cobaReentryCepat(now, t) {
    const rc = pastikanReentryCepat();
    if (!rc.antre.length) return null;
    const buang = (item, hasil, sebab) => {
      rc.antre = rc.antre.filter((x) => x !== item);
      if (hasil === 'kedaluwarsa') rc.statistik.kedaluwarsa++; else rc.statistik.dilewati++;
      catatSinyal({ at: now, jamWib: jamWib(now), tf: 'M1', sisi: item.sisiTutup,
        jenisZona: 're-entry cepat', jenisRencana: 'momentum', labelJenis: 're-entry cepat',
        hasil: 're-entry cepat ' + hasil, sebab });
    };
    rc.antre.slice().forEach((item) => {
      if (now - item.tutupAt > REENTRY_CEPAT_ANTRE_MAKS_MS)
        buang(item, 'kedaluwarsa', 'antre re-entry sesudah ' + item.sebabTutup + ' kedaluwarsa 6 menit — arah candle berjalan tidak pernah jelas melewati ambang, momentum candle tertutup berikutnya yang menilai segar');
    });
    if (!rc.antre.length) return null;
    const pagar = pagarAktif(now);
    if (pagar.length) {
      rc.antre.slice().forEach((item) => buang(item, 'dilewati',
        'pagar aktif — ' + pagar[0].nama + ': ' + pagar[0].sebab));
      simpan(true);
      return null;
    }
    if (rc.terakhirEntryAt != null && now - rc.terakhirEntryAt < REENTRY_CEPAT_JEDA_MS)
      return { tunggu: 'jeda anti-loop 1 dtk antar re-entry cepat' };
    const item = rc.antre[0];
    /* FREKUENSI 16.46: re-entry menunggu jeda sesudah tutup +
       jeda antar-entry; antre tetap hidup, tidak dibuang. */
    if (now - item.tutupAt < REENTRY_JEDA_SESUDAH_TUTUP_MS) {
      item.tungguSebab = 'jeda re-entry 2 menit sesudah ' + item.sebabTutup + ' (kurangi frekuensi), dinilai lagi sesudah ' + jamWib(item.tutupAt + REENTRY_JEDA_SESUDAH_TUTUP_MS);
      return { tunggu: item.tungguSebab };
    }
    /* Re-entry searah sesudah menang trailing jeda 30 detik (audit
       14.18 WIB, simulasi M5 membaik dua jalur M1 netral); antre
       dari posisi kalah tetap jeda antar-entry 2 menit. Syarat
       badan kuat >=$0,80 + ujung kumulatif tetap dinilai di
       sebabDitahan sesudah rencana terbentuk. */
    const dariPosisi = state.tertutup.find((x) => x.id === item.dariPosisiId);
    const jedaReentryMs = dariPosisi && dariPosisi.pnl > 0 && dariPosisi.trailingAktif
      ? 30000 : JEDA_ANTAR_ENTRY_MS;
    if (state.terakhirEntryAt != null && now - state.terakhirEntryAt < jedaReentryMs) {
      item.tungguSebab = 'jeda antar-entry ' + (jedaReentryMs === 30000
        ? '30 detik sesudah menang trailing' : '2 menit')
        + ', re-entry dinilai lagi sesudah ' + jamWib(state.terakhirEntryAt + jedaReentryMs);
      return { tunggu: item.tungguSebab };
    }
    if (!kalenderCache.events || now - kalenderCache.at > 30 * 60000) {
      item.tungguSebab = 'kalender berita belum terbaca segar — re-entry ditahan, dinilai tick berikutnya';
      if (now - kalenderMintaTerakhir >= 5000) {
        kalenderMintaTerakhir = now;
        ambilKalender(now).catch(() => {});
      }
      return { tunggu: item.tungguSebab };
    }
    const a = state.analisis && state.analisis.M1;
    if (!a || !(a.atr > 0)) {
      item.tungguSebab = 'analisis M1/ATR belum ada — re-entry ditahan, dinilai tick berikutnya';
      return { tunggu: item.tungguSebab };
    }
    const ember = perbaruiEmberM1(t, now);
    const ambangBadan = Math.max(REENTRY_CEPAT_BADAN_MIN, REENTRY_CEPAT_BADAN_ATR * a.atr);
    /* Balik arah cepat didahulukan dari badan candle keseluruhan:
       ekstrem intra-candle paling baru + pantulan melewati ambang
       balik + tick terakhir bergerak searah pantulan. */
    const ambangBalik = Math.max(REENTRY_BALIK_MIN, REENTRY_BALIK_ATR * a.atr);
    let candleArah = ember, opsiArah = { cepat: true, antre: item, ambangBadan, rasioRange: REENTRY_CEPAT_BADAN_RANGE };
    if (ember.lAt > ember.hAt && now - ember.lAt <= REENTRY_BALIK_UMUR_MAKS_MS
        && t.mid - ember.l >= ambangBalik && t.mid > ember.midSebelumnya) {
      candleArah = { t: ember.t, o: ember.l, h: ember.h, l: ember.l, c: t.mid,
        sumberBuka: 'lembah intra-candle' };
      opsiArah = { cepat: true, antre: item, balik: true, ambangBadan: ambangBalik, rasioRange: 0 };
    } else if (ember.hAt > ember.lAt && now - ember.hAt <= REENTRY_BALIK_UMUR_MAKS_MS
        && ember.h - t.mid >= ambangBalik && t.mid < ember.midSebelumnya) {
      candleArah = { t: ember.t, o: ember.h, h: ember.h, l: ember.l, c: t.mid,
        sumberBuka: 'puncak intra-candle' };
      opsiArah = { cepat: true, antre: item, balik: true, ambangBadan: ambangBalik, rasioRange: 0 };
    }
    if (ember.bukaPasti === false && !opsiArah.balik) {
      item.tungguSebab = 'buka candle M1 tidak pasti (bot baru menyemai ember di tengah menit, audit ujung 15 Des 13.51) — badan keseluruhan tidak dinilai, hanya balik ekstrem intra-candle yang sah; dinilai lagi tick/candle berikut';
      return { tunggu: item.tungguSebab };
    }
    const mom = rencanaMomentum(a, candleArah, now, kalenderCache.events, opsiArah);
    if (!mom.jelas) {
      item.tungguSebab = 'arah terkini belum jelas — badan candle berjalan ' + f2(Math.abs(ember.c - ember.o))
        + ' (ambang ' + f2(ambangBadan) + ' dan ≥45% rentang ' + f2(ember.h - ember.l)
        + '), balik dari ekstrem terbaru belum ≥' + f2(ambangBalik)
        + '; dinilai ulang tick berikutnya, bukan menunggu candle tutup';
      return { tunggu: item.tungguSebab };
    }
    const modeVol = modeVolatilitas('M1', now, t);
    if (modeVol.aktif) {
      item.tungguSebab = 'ditahan mode volatilitas ledakan — ' + modeVol.sebab
        + '; antre tetap dinilai tick berikutnya sampai kedaluwarsa 6 menit';
      return { tunggu: item.tungguSebab };
    }
    const r = mom.rencana;
    const cm = pastikanCorong(state.corong.M1);
    cm.dinilai++; cm.perJenis.momentum.dinilai++;
    cm.layak++; cm.perJenis.momentum.layak++;
    cm.terpicu++; cm.perJenis.momentum.terpicu++;
    state.rencana.push(r);
    const floatingSebelum = state.posisi.slice();
    const tahan = sebabDitahan(r);
    let posisi = null;
    if (tahan) {
      akhiriRencana(r, 'ditahan', tahan + '; re-entry cepat sesudah ' + item.sebabTutup + ' selesai, penutupan berikutnya mengantre lagi', now,
        { candlePemicuT: ember.t });
      rc.antre = rc.antre.filter((x) => x !== item);
      rc.statistik.dilewati++;
    } else {
      posisi = cobaEntry(r, candleArah, now, kalenderCache);
      rc.antre = rc.antre.filter((x) => x !== item);
      if (posisi) { rc.statistik.masuk++; rc.terakhirEntryAt = now; }
      else rc.statistik.dilewati++;
    }
    catatPemicuFloating(floatingSebelum, r, posisi ? 'masuk' : (tahan ? 'ditahan' : 'dilewati'), candleArah, now);
    simpan(true);
    return { masuk: !!posisi, posisiId: posisi ? posisi.id : null,
      jedaMs: now - item.tutupAt, sebabTutup: item.sebabTutup };
  }


  /* MOMENTUM BERJALAN CEPAT (kata Restu 15.52 WIB): candle M1 yang
     sedang berjalan dinilai TIAP tick, entry di tengah candle begitu
     badan jelas — tidak menunggu tutup (tutup = ekstrem, entry paling
     mahal). Sekali masuk per candle; ditahan gerbang = dicatat sekali
     lalu tetap dinilai tick berikut (jeda/EMA bisa lepas di candle
     yang sama); gerbang entry menolak = candle ini selesai, tidak
     spam sinyal tiap tick. TP/SL jarak minim-kalah yang sama. */
  function cobaMomentumBerjalan(now, t) {
    if (!state.hidup || state.putaran.selesai) return null;
    if (pagarAktif(now).length) return null;
    const ember = perbaruiEmberM1(t, now);
    if (ember.bukaPasti === false) return null; /* buka semaian telat: badan tidak jujur, tunggu candle berikut */
    if (state.momentumBerjalanMasukT === ember.t || state.momentumBerjalanSelesaiT === ember.t) return null;
    if (now - ember.t < MOMENTUM_BERJALAN_UMUR_MIN_MS) return null;
    /* Dini per tick: arah awal wajib persisten >=3 tick searah
       berentang >=500ms, bukan satu tick loncat (derau spread). */
    if (!((ember.tickSearah || 0) >= 3 && now - (ember.tickSearahDari || now) >= 500)) return null;
    if (!kalenderCache.events || now - kalenderCache.at > 30 * 60000) {
      if (now - kalenderMintaTerakhir >= 5000) { kalenderMintaTerakhir = now; ambilKalender(now).catch(() => {}); }
      return null;
    }
    const a = state.analisis && state.analisis.M1;
    if (!a || !(a.atr > 0)) return null;
    const badan = ember.c - ember.o;
    /* tick terakhir wajib searah badan (bukan entry saat harga sudah berbalik) */
    if (badan > 0 ? t.mid < ember.midSebelumnya : t.mid > ember.midSebelumnya) return null;
    const ambangBadan = Math.max(MOMENTUM_BERJALAN_BADAN_MIN, MOMENTUM_BERJALAN_BADAN_ATR * a.atr);
    const mom = rencanaMomentum(a, ember, now, kalenderCache.events,
      { berjalan: true, ambangBadan, rasioRange: MOMENTUM_BERJALAN_BADAN_RANGE });
    if (!mom.jelas) return null;
    if (modeVolatilitas('M1', now, t).aktif) return null;
    const r = mom.rencana;
    const cm = pastikanCorong(state.corong.M1);
    const tahan = sebabDitahan(r);
    if (tahan) {
      if (state.momentumBerjalanCatatT !== ember.t) {
        state.momentumBerjalanCatatT = ember.t;
        cm.dinilai++; cm.perJenis.momentum.dinilai++; cm.layak++; cm.perJenis.momentum.layak++;
        cm.terpicu++; cm.perJenis.momentum.terpicu++;
        catatSinyal({ at: now, jamWib: jamWib(now), tf: 'M1', sisi: r.sisi,
          jenisZona: 'momentum berjalan', jenisRencana: 'momentum', labelJenis: 'momentum berjalan',
          hasil: 'ditahan', sebab: tahan + '; momentum berjalan dinilai lagi tick berikut di candle yang sama',
          entry: bulat(r.entry, 2), sl: bulat(r.sl, 2), tp: bulat(r.tp, 2),
          bayanganSupply: bayanganLongSupply(r),
          bayanganKandidatEa: bayanganKandidatEa(r),
          candlePemicuT: ember.t });
        simpan(false);
      }
      return { ditahan: tahan };
    }
    cm.dinilai++; cm.perJenis.momentum.dinilai++; cm.layak++; cm.perJenis.momentum.layak++;
    cm.terpicu++; cm.perJenis.momentum.terpicu++;
    state.rencana.push(r);
    const floatingSebelum = state.posisi.slice();
    const posisi = cobaEntry(r, ember, now, kalenderCache);
    state.momentumBerjalanSelesaiT = ember.t;
    if (posisi) state.momentumBerjalanMasukT = ember.t;
    catatPemicuFloating(floatingSebelum, r, posisi ? 'masuk' : 'dilewati', ember, now);
    simpan(true);
    return { masuk: !!posisi, posisiId: posisi ? posisi.id : null };
  }


  /* MULTI-METODE BRUTAL PARALEL (kata Restu 15 Des 13.57 WIB).
     Simulasi candle nyata snapshot 160 bar M1+M5, lot 2, biaya
     $0,90, exit standar bot (SL lantai 2,50 cap 3, TP lantai 4,
     trailing $1/$0,50 + TP geser), dua jalur intra-candle, maks 2,
     jeda 2 candle: momentum saja M1 -$41,51/-$40,51, M5
     -$1,56/-$19,49; momentum+engulfing-balik>=0,80+zona-pantulan
     M1 -$16,53/-$9,62, M5 +$31,17/+$1,06; +WPR/AO M1
     -$16,06/-$9,15, M5 +$40,94/-$7,54 — membaik 4/4 sel vs
     momentum saja. TP cepat jarak $0,50/$1,00 untuk balik arah
     DITOLAK lagi (menang 45-78% tetap PnL negatif besar: menang
     bersih kecil lawan SL penuh); keuntungan cepat $1 diambil
     lewat trailing $1/$0,50 yang mengunci profit begitu gerak
     $1 searah, TP lebar tetap memberi ruang menang besar.
     Tiga jalur baru dinilai TIAP tick dari ember M1 berjalan +
     candle tertutup terakhir, sekali masuk per candle:
     (1) balik-engulfing: badan berjalan >=$0,80 menelan badan
         candle tertutup sebelumnya yang berlawanan;
     (2) zona-pantulan: ember menyentuh demand + badan hijau
         >$0,30 = long, menyentuh supply + badan merah >$0,30
         = short (konfirmasi tempat, bukan arah EMA);
     (3) wpr-ao: WPR14 keluar jenuh (-80/-20) candle tertutup
         terakhir + AO bergerak searah + badan berjalan searah.
     Pagar bersama tetap semua (berita, spread panik,
     volatilitas, TP tembok, jeda, maks 2). Saldo tidak direset. */
  function nilaiWprAo(bars) {
    if (!bars || bars.length < 40) return null;
    const wpr = (i) => { const w = bars.slice(i - 13, i + 1);
      const hh = Math.max(...w.map((b) => b.h)), ll = Math.min(...w.map((b) => b.l));
      return hh > ll ? -100 * (hh - bars[i].c) / (hh - ll) : -50; };
    const ao = (i) => { const sma = (n) => bars.slice(i - n + 1, i + 1)
        .reduce((s, b) => s + (b.h + b.l) / 2, 0) / n; return sma(5) - sma(34); };
    const i = bars.length - 1;
    return { wpr: wpr(i), wprPrev: wpr(i - 1), ao: ao(i), aoPrev: ao(i - 1) };
  }
  function cobaMultiMetode(now, t) {
    if (!state.hidup || state.putaran.selesai) return null;
    if (pagarAktif(now).length) return null;
    const ember = perbaruiEmberM1(t, now);
    if (ember.bukaPasti === false) return null;
    if (state.multiMetodeMasukT === ember.t || state.multiMetodeSelesaiT === ember.t) return null;
    if (now - ember.t < MULTI_METODE_UMUR_MIN_MS) return null;
    if (!kalenderCache.events || now - kalenderCache.at > 30 * 60000) return null;
    const a = state.analisis && state.analisis.M1;
    if (!a || !(a.atr > 0)) return null;
    const badan = ember.c - ember.o;
    if (badan > 0 ? t.mid < ember.midSebelumnya : t.mid > ember.midSebelumnya) return null;
    const bars = cacheCandle.M1 && Array.isArray(cacheCandle.M1.bars)
      ? cacheCandle.M1.bars.filter((b) => b && b.t + JALUR.M1.langkah <= now) : [];
    const prev = bars.length ? bars[bars.length - 1] : null;
    let metode = null, sisi = null, bukti = '', candlePemicu = ember, sweep = null;
    /* SWEEP-LAWAN OVERBOUGHT/OVERSOLD (Restu 15 Des 14.18-14.25 WIB:
       naik bagus TP SL ketat, koreksi sweep cepat, baca overbought
       oversold, TP lawan sebelum SL pertama dekat entry pertama,
       cegah balik tak terduga). Kasus: tutup 14.17 RSI14 M1 81,0
       WPR14 -1,1 overbought ekstrem, long pertama entry 3706,51;
       candle 14.18 sweep ke 3709,137 lalu jatuh, bot baru short
       engulfing 3705,59 di bawah entry pertama dan keluar +$0,99.
       Jalur ini membaca koreksi DINI per tick: tarikan dari ekstrem
       candle berjalan >=$0,80 melawan posisi/entry pertama lawan
       + harga sudah melewati tutup candle jenuh >=$0,35 + tick
       searah tarikan. TP lawan dipotong dekat entry pertama lawan
       (+/-$0,15, jarak >=$0,55) supaya kena sebelum SL pertama;
       SL ketat maks $1,50 dan tidak lebih lebar dari jarak TP
       (RR>=1, cegah balik tak terduga), trailing aktif $0,50.
       Simulasi candle-close varian TP/SL ketat khusus balik
       overbought tidak konsisten M5 favorable, jadi jalur sempit
       ini uji kertas berlabel per metode, dicabut bila rapor
       sweep-lawan membunuh; TP/SL ketat umum tetap ditolak. */
    if (prev && bars.length >= 15) {
      const ch = [];
      for (let j = bars.length - 14; j < bars.length; j++)
        ch.push(bars[j].c - bars[j - 1].c);
      const gain = ch.reduce((s, x) => s + Math.max(x, 0), 0) / 14;
      const loss = ch.reduce((s, x) => s + Math.max(-x, 0), 0) / 14;
      const rsi = loss === 0 ? 100 : 100 - 100 / (1 + gain / loss);
      const w14 = bars.slice(-14);
      const hh = Math.max(...w14.map((b) => b.h));
      const ll = Math.min(...w14.map((b) => b.l));
      const wpr = hh > ll ? -100 * (hh - prev.c) / (hh - ll) : -50;
      const entryPertamaLawan = (sisiLawan) => {
        const terbuka = state.posisi.filter((x) => x.sisi === sisiLawan)
          .sort((x, y) => x.bukaAt - y.bukaAt)[0];
        if (terbuka) return terbuka;
        const tertutup = state.tertutup.filter((x) => x.sisi === sisiLawan
          && now - x.tutupAt <= 5 * 60000).sort((x, y) => x.bukaAt - y.bukaAt)[0];
        return tertutup || null;
      };
      const overbought = rsi >= 70 || wpr >= -20;
      const oversold = rsi <= 30 || wpr <= -80;
      if (overbought && ember.h - t.mid >= 0.8 && t.mid <= prev.c - 0.35
          && t.mid <= ember.midSebelumnya) {
        const pertama = entryPertamaLawan('long');
        const tpLawan = pertama ? pertama.entry + 0.15 : null;
        if (pertama && t.bid - SELISIH_PER_ONS - tpLawan >= 0.55) {
          metode = 'sweep-lawan'; sisi = 'short';
          candlePemicu = { t: ember.t, o: ember.h, h: ember.h, l: ember.l, c: t.mid,
            sumberBuka: 'puncak sweep intra-candle' };
          sweep = { tpLawan, entryPertama: pertama.entry, rsi, wpr };
          bukti = 'overbought RSI ' + f2(rsi) + ' WPR ' + f2(wpr)
            + ', sweep turun $' + f2(ember.h - t.mid) + ' dari puncak ' + f2(ember.h)
            + ', TP lawan dekat entry pertama long ' + f2(pertama.entry)
            + ' sebelum SL pertamanya';
        }
      } else if (oversold && t.mid - ember.l >= 0.8 && t.mid >= prev.c + 0.35
          && t.mid >= ember.midSebelumnya) {
        const pertama = entryPertamaLawan('short');
        const tpLawan = pertama ? pertama.entry - 0.15 : null;
        if (pertama && tpLawan - (t.ask + SELISIH_PER_ONS) >= 0.55) {
          metode = 'sweep-lawan'; sisi = 'long';
          candlePemicu = { t: ember.t, o: ember.l, h: ember.h, l: ember.l, c: t.mid,
            sumberBuka: 'lembah sweep intra-candle' };
          sweep = { tpLawan, entryPertama: pertama.entry, rsi, wpr };
          bukti = 'oversold RSI ' + f2(rsi) + ' WPR ' + f2(wpr)
            + ', sweep naik $' + f2(t.mid - ember.l) + ' dari lembah ' + f2(ember.l)
            + ', TP lawan dekat entry pertama short ' + f2(pertama.entry)
            + ' sebelum SL pertamanya';
        }
      }
    }
    if (!metode && prev && Math.abs(badan) >= 0.8) {
      const pb = prev.c - prev.o;
      if (pb < 0 && badan > 0 && ember.c >= prev.o && ember.o <= prev.c) {
        metode = 'balik-engulfing'; sisi = 'long';
        bukti = 'badan hijau berjalan $' + f2(badan) + ' menelan badan merah candle sebelumnya $' + f2(Math.abs(pb));
      } else if (pb > 0 && badan < 0 && ember.c <= prev.o && ember.o >= prev.c) {
        metode = 'balik-engulfing'; sisi = 'short';
        bukti = 'badan merah berjalan $' + f2(Math.abs(badan)) + ' menelan badan hijau candle sebelumnya $' + f2(pb);
      }
    }
    if (!metode && deps.zonaBedah && Array.isArray(deps.zonaBedah.zona) && Math.abs(badan) > 0.3) {
      /* Definisi ketat audit anak: sentuh paruh bawah demand +
         tutup di atas tepi bawah + sumbu penolakan >= maks(badan,
         0,35xrentang); cermin supply. Uji definisi ini: M1 n8
         +$3,69 dua jalur, M5 n17 +$37,98/+$32,28 — satu-satunya
         metode positif dua TF dua jalur. */
      const rentangE = ember.h - ember.l;
      const zd = deps.zonaBedah.zona.find((z) => z.jenis === 'demand'
        && ember.l >= z.a && ember.l <= (z.a + z.b) / 2 && ember.c >= z.a);
      const zs = deps.zonaBedah.zona.find((z) => z.jenis === 'supply'
        && ember.h <= z.b && ember.h >= (z.a + z.b) / 2 && ember.c <= z.b);
      const sumbuBawah = Math.min(ember.o, ember.c) - ember.l;
      const sumbuAtas = ember.h - Math.max(ember.o, ember.c);
      if (zd && badan > 0 && sumbuBawah >= Math.max(badan, 0.35 * rentangE)) {
        metode = 'zona-pantulan'; sisi = 'long';
        bukti = 'sumbu bawah $' + f2(sumbuBawah) + ' menolak ' + zd.nama + ' ' + f2(zd.a) + '-' + f2(zd.b) + ', badan hijau $' + f2(badan);
      } else if (zs && badan < 0 && sumbuAtas >= Math.max(Math.abs(badan), 0.35 * rentangE)) {
        metode = 'zona-pantulan'; sisi = 'short';
        bukti = 'sumbu atas $' + f2(sumbuAtas) + ' menolak ' + zs.nama + ' ' + f2(zs.a) + '-' + f2(zs.b) + ', badan merah $' + f2(Math.abs(badan));
      }
    }
    if (!metode && Math.abs(badan) >= 0.2) {
      const w = nilaiWprAo(bars);
      /* WPR/AO momentum jenuh searah (audit anak: bacaan reversal
         keluar-jenuh n0 M1/n1 M5 ditolak; bacaan momentum M5 n15
         +$35,45/+$45,63 dua jalur, M1 impas +$6,43/-$0,14). */
      if (w && badan > 0 && w.wpr >= -20 && w.ao > 0 && w.ao > w.aoPrev) {
        metode = 'wpr-ao'; sisi = 'long';
        bukti = 'WPR jenuh beli searah ' + f2(w.wpr) + ' + AO positif naik, badan hijau $' + f2(badan);
      } else if (w && badan < 0 && w.wpr <= -80 && w.ao < 0 && w.ao < w.aoPrev) {
        metode = 'wpr-ao'; sisi = 'short';
        bukti = 'WPR jenuh jual searah ' + f2(w.wpr) + ' + AO negatif turun, badan merah $' + f2(Math.abs(badan));
      }
    }
    if (!metode) return null;
    if (modeVolatilitas('M1', now, t).aktif) return null;
    const mom = rencanaMomentum(a, candlePemicu, now, kalenderCache.events,
      { berjalan: true, metode,
        ujungBebas: metode === 'balik-engulfing' || metode === 'sweep-lawan',
        jenisZona: metode, labelJenis: metode + ' ' + sisi,
        ambangBadan: (metode === 'balik-engulfing' || metode === 'sweep-lawan') ? 0.8 : 0.2,
        rasioRange: metode === 'balik-engulfing' ? 0.4 : 0 });
    if (!mom.jelas || mom.rencana.sisi !== sisi) return null;
    const r = mom.rencana;
    if (sweep) {
      const s = sisi === 'long' ? 1 : -1;
      const jarakTpSweep = s * (sweep.tpLawan - r.entry);
      const jarakSlSweep = Math.min(1.5, jarakTpSweep);
      r.tp = bulat(sweep.tpLawan, 4);
      r.sl = bulat(r.entry - s * jarakSlSweep, 4);
      r.rrRencana = bulat(jarakTpSweep / jarakSlSweep, 3);
      r.sweepLawan = { entryPertama: sweep.entryPertama, tpLawan: r.tp,
        jarakTp: bulat(jarakTpSweep, 3), jarakSlKetat: bulat(jarakSlSweep, 3),
        rsi: bulat(sweep.rsi, 1), wpr: bulat(sweep.wpr, 1) };
      r.dasarSL = 'SWEEP-LAWAN SL ketat $' + f2(jarakSlSweep)
        + ' (maks $1,50, tidak lebih lebar dari jarak TP) cegah balik tak terduga';
      r.dasarTP = 'SWEEP-LAWAN TP dekat entry pertama lawan ' + f2(sweep.entryPertama)
        + ' -> TP ' + f2(r.tp) + ' jarak $' + f2(jarakTpSweep)
        + ', kena sebelum SL pertama';
    }
    r.dasarEntry = 'MULTI-METODE ' + metode.toUpperCase() + ' ' + sisi.toUpperCase()
      + ': ' + bukti + ' — entry tick nyata, exit standar brutal (SL lantai 2,50 cap 3, '
      + 'TP lantai 4, trailing $1/$0,50 mengunci keuntungan cepat $1, TP geser)';
    r.analisisSingkat += ' Metode: ' + metode + ' (' + bukti + ').';
    const cm = pastikanCorong(state.corong.M1);
    const tahan = sebabDitahan(r);
    if (tahan) {
      if (state.multiMetodeCatatT !== ember.t + ':' + metode) {
        state.multiMetodeCatatT = ember.t + ':' + metode;
        cm.dinilai++; cm.perJenis.momentum.dinilai++; cm.layak++; cm.perJenis.momentum.layak++;
        cm.terpicu++; cm.perJenis.momentum.terpicu++;
        catatSinyal({ at: now, jamWib: jamWib(now), tf: 'M1', sisi: r.sisi,
          jenisZona: metode, jenisRencana: 'momentum', metode, labelJenis: r.labelJenis,
          hasil: 'ditahan', sebab: tahan + '; metode ' + metode + ' dinilai lagi tick berikut',
          entry: bulat(r.entry, 2), sl: bulat(r.sl, 2), tp: bulat(r.tp, 2),
          bayanganKandidatEa: bayanganKandidatEa(r), candlePemicuT: ember.t });
        simpan(false);
      }
      return { ditahan: tahan, metode };
    }
    cm.dinilai++; cm.perJenis.momentum.dinilai++; cm.layak++; cm.perJenis.momentum.layak++;
    cm.terpicu++; cm.perJenis.momentum.terpicu++;
    state.rencana.push(r);
    const floatingSebelum = state.posisi.slice();
    const posisi = cobaEntry(r, candlePemicu, now, kalenderCache);
    state.multiMetodeSelesaiT = ember.t;
    if (posisi) state.multiMetodeMasukT = ember.t;
    catatPemicuFloating(floatingSebelum, r, posisi ? 'masuk' : 'dilewati', candlePemicu, now);
    simpan(true);
    return { masuk: !!posisi, posisiId: posisi ? posisi.id : null, metode };
  }

  /* Pantau tick tiap 250 ms (tick server yang sama dibaca ulang; TP/SL kena secepat tick tiba, bukan menunggu detik berikutnya): TP/SL di sisi keluar nyata (long bid,
     short ask), MFE/MAE, batas waktu, dan bayangan sesudah SL.
     Jalan juga saat saklar berhenti — rapor harus utuh. */
  function pantauTick(now) {
    now = now || Date.now();
    segarkanHari(now);
    const t = tickSegar(now);
    if (!t || !t.segar) return { tick: false };
    perbaruiEmberM1(t, now); /* jangkar arah candle berjalan, tiap tick segar */
    let berubah = false;
    /* Zero Stop Out resmi cent: posisi hanya ditutup paksa bila ekuitas
       mengambang (realisasi + PnL jalan di sisi keluar nyata, sesudah
       selisih perkiraan) menyentuh $0. Risiko gabungan maks 6 posisi
       (RAK 28h) tetap dipagari sisa jatah rugi harian saat entry, jadi
       ini praktis hanya mungkin lewat gap raksasa yang melompati SL —
       dicatat apa adanya, bukan dijanjikan tidak bisa. */
    if (state.posisi.length) {
      const mengambang = state.ekuitas + state.posisi.reduce((a, p) => {
        const long = p.sisi === 'long', harga = long ? t.bid : t.ask;
        const keluar = long ? harga - SELISIH_PER_ONS : harga + SELISIH_PER_ONS;
        return a + (long ? keluar - p.entry : p.entry - keluar) * p.ons - (p.komisiEntry || 0);
      }, 0);
      if (mengambang <= 0) {
        pastikanReentryCepat().antre = []; /* stop-out: tidak ada re-entry */
        state.posisi.slice().forEach((p) => tutupPosisi(p, p.sisi === 'long' ? t.bid : t.ask, t, 'stop-out 0%', now));
        migrasiBilaSiap(now); migrasiMinimKalahBilaSiap(now); isiUlangOtomatisBilaSiap(now);
        return { tick: true, bid: t.bid, ask: t.ask, spread: t.spread, stopOut: true };
      }
    }
    state.posisi.slice().forEach((p) => {
      const long = p.sisi === 'long';
      const harga = long ? t.bid : t.ask;
      const gerak = long ? harga - p.entry : p.entry - harga;
      if (gerak > p.mfeJarak) { p.mfeJarak = gerak; p.hargaTerbaik = harga; p.mfeAt = now; berubah = true; }
      if (-gerak > p.maeJarak) { p.maeJarak = -gerak; p.hargaTerburuk = harga; p.maeAt = now; berubah = true; }
      if (nilaiSlMenyusut(p, harga, now)) berubah = true; /* bayangan saja, SL nyata utuh */
      if (geserTpDekatPicu(p, harga)) berubah = true;
      if (long ? harga >= p.tp : harga <= p.tp) tutupPosisi(p, harga, t, 'TP', now);
      else {
        if (jagaSlTidakMelebar(p)) berubah = true;
        if (geserTrailing(p, harga, now)) berubah = true;
        if (long ? harga <= p.sl : harga >= p.sl) tutupPosisi(p, harga, t, 'SL', now);
        else if (now >= p.batasWaktuAt) tutupPosisi(p, harga, t, 'waktu habis', now);
      }
    });
    state.tertutup.forEach((p) => {
      if (!p.bayanganAktif) return;
      const long = p.sisi === 'long';
      const harga = long ? t.bid : t.ask;
      if (p.bayanganTpAt == null && (long ? harga >= p.tp : harga <= p.tp)) { p.bayanganTpAt = now; berubah = true; }
      if (now >= p.batasWaktuAt) { p.bayanganAktif = false; berubah = true; }
    });
    if (berubah) simpan(false);
    /* Re-entry cepat dinilai SESUDAH penutupan tick ini diproses,
       pada tick yang sama bila arah candle berjalan sudah jelas —
       jeda sesudah TP/SL/waktu bisa 0 tick tambahan, bukan semenit. */
    let reentry = null;
    try { reentry = cobaReentryCepat(now, t); }
    catch (e) { console.log('[bot-kertas] re-entry cepat:', e.message); }
    /* Momentum berjalan: tidak dobel dengan re-entry tick yang sama */
    let berjalan = null;
    if (!(reentry && reentry.masuk)) {
      try { berjalan = cobaMomentumBerjalan(now, t); }
      catch (e) { console.log('[bot-kertas] momentum berjalan:', e.message); }
    }
    /* Multi-metode paralel: momentum tidak masuk -> jalur balik/
       zona/WPR-AO dinilai tick yang sama, bukan menunggu candle. */
    let multi = null;
    if (!(reentry && reentry.masuk) && !(berjalan && berjalan.masuk)) {
      try { multi = cobaMultiMetode(now, t); }
      catch (e) { console.log('[bot-kertas] multi-metode:', e.message); }
    }
    migrasiBilaSiap(now); migrasiMinimKalahBilaSiap(now); isiUlangOtomatisBilaSiap(now);
    return { tick: true, bid: t.bid, ask: t.ask, spread: t.spread, reentry, berjalan, multi };
  }

  /* RAK 28k: tiap pemicu lain dicatat ke posisi yang SEDANG floating
     sebelum pemicu itu diproses (posisi yang baru lahir dari pemicu
     ini tidak mencatat kelahirannya sendiri), lengkap dengan PnL
     jalan posisi itu di tick yang sama. Wadah dibatasi 30 rincian
     terakhir, totalnya tetap dihitung utuh. */
  function catatPemicuFloating(sebelum, r, hasil, candle, now) {
    if (!sebelum.length) return;
    const t = tickSegar(now);
    sebelum.forEach((p) => {
      if (!Array.isArray(p.pemicuSaatFloating)) p.pemicuSaatFloating = [];
      p.pemicuFloatingTotal = (p.pemicuFloatingTotal || 0) + 1;
      const j = t ? pnlJalanPosisi(p, t) : { pnlJalan: null, rJalan: null, hargaKini: null };
      p.pemicuSaatFloating.push({ at: now, candleT: candle.t, tf: r.tf, sisi: r.sisi,
        jenisRencana: jenisRencanaDari(r), labelJenis: r.labelJenis || labelJenisRencana(jenisRencanaDari(r), r.sisi),
        peranBilaMasuk: peranEntryDari(r), hasil, rencanaId: r.id,
        pnlJalanPosisiIni: j.pnlJalan, rJalanPosisiIni: j.rJalan, hargaKini: j.hargaKini,
        mfeJarakSaatItu: bulat(p.mfeJarak, 4), maeJarakSaatItu: bulat(p.maeJarak, 4) });
      if (p.pemicuSaatFloating.length > 30) p.pemicuSaatFloating = p.pemicuSaatFloating.slice(-30);
    });
  }
  let evaluasiJalan = false;
  async function evaluasi(now) {
    now = now || Date.now();
    if (evaluasiJalan) return { dilewati: 'evaluasi sebelumnya masih jalan (single-flight)' };
    evaluasiJalan = true;
    try {
      segarkanHari(now); migrasiBilaSiap(now); migrasiMinimKalahBilaSiap(now); periksaAkhir(now); isiUlangOtomatisBilaSiap(now);
      segarkanBayanganH1(now); /* latar: cache H1 untuk gerbang melawan H1 + pencatat */
      /* RAK 29c: rencana warisan yang sudah bersenjata tapi ATR bekunya
         mustahil lolos gerbang spread digugurkan BERLABEL di sini
         (sebelum pemicu apa pun), corong + sinyal — bukan dibiarkan
         menyesatkan halaman, bukan hilang diam-diam. */
      if (state.putaran.model === MODEL_AKUN) {
        state.rencana.filter((r) => mustahilMasukSpread(r.atr)).slice().forEach((r) => {
          const c = pastikanCorong(state.corong[r.tf]);
          c.mustahilSpread++; c.perJenis[jenisRencanaDari(r)].mustahilSpread++;
          akhiriRencana(r, 'gugur', sebabMustahilSpread(r.atr)
            + '; rencana ini bersenjata sebelum RAK 29c, digugurkan supaya zonanya bebas dipersenjatai lagi saat ATR pulih', now);
        });
      }
      const kal = await ambilKalender(now);
      for (const tf of Object.keys(JALUR)) {
        try {
          const hasil = await deps.ambilCandle(tf);
          if (hasil && Array.isArray(hasil.bars) && hasil.bars.length)
            cacheCandle[tf] = { bars: hasil.bars, at: now, source: hasil.source || '' };
          const t = tickSegar(now);
          const a = hitungAnalisis(hasil && hasil.bars, tf, now, t && t.segar ? t.spread : null);
          if (a.galat) { state.analisis[tf] = { tf, galat: a.galat, dibuat: now, sumber: (hasil && hasil.source) || '' }; state.galat[tf] = a.galat; continue; }
          state.galat[tf] = '';
          volatilitasTerkini[tf] = a.volatilitas; /* RAK 29a, candle yang sama dengan pemicu di bawah */
          const candleBaru = state.terakhirCandle[tf] !== a.candleTerakhir;
          const sebelumnya = state.terakhirCandle[tf];
          /* Rencana kedaluwarsa diperiksa walau belum ada candle baru */
          state.rencana.filter((r) => r.tf === tf && now >= r.kedaluwarsaAt)
            .forEach((r) => akhiriRencana(r, 'kedaluwarsa', 'rencana kedaluwarsa (' + (tf === 'M1' ? '60 menit' : '3 jam') + ') tanpa pemicu — zona lama tidak dipakai terus', now));
          if (candleBaru && sebelumnya != null) {
            const baru = a.tutup.filter((c) => c.t > sebelumnya);
            for (const candle of baru) {
              state.terakhirCandle[tf] = candle.t;
              /* RAK 28g: SEMUA rencana bersenjata diperiksa tiap candle
                 tertutup. Pembatal dulu (jebolan itu sendiri boleh
                 melahirkan rencana jebol-lalu-retest di penilaian
                 candle yang sama di bawah — inti permintaan Restu),
                 baru pemicu dikumpulkan dan diurutkan deterministik. */
              /* RAK 28j: lawan-pendek jalur ini TUTUP juga saat candle
                 TERTUTUP menembus level pembatal rencananya (TP/SL tick
                 tetap pantauTick 250 ms). Keluar di tick hidup sisi
                 nyata; tick tidak segar = tidak dikarang, TP/SL/batas
                 waktu pendeknya yang menyelesaikan. Posisi awal/
                 tambahan TIDAK ditutup pembatal — aturannya tidak
                 berubah. */
              state.posisi.filter((x) => x.tf === tf && x.peranEntry === 'lawan-pendek'
                && x.candlePemicuT != null && candle.t > x.candlePemicuT
                && (x.sisi === 'long' ? candle.c < x.pembatalLevel : candle.c > x.pembatalLevel))
                .slice().forEach((x) => {
                  const tt = tickSegar(now);
                  if (tt && tt.segar) tutupPosisi(x, x.sisi === 'long' ? tt.bid : tt.ask, tt, 'pembatal lawan-pendek', now);
                });
              const hidupRencana = state.rencana.filter((x) => x.tf === tf && candle.t > x.candleTerakhirT);
              hidupRencana.forEach((r) => {
                const long = r.sisi === 'long';
                if (long ? candle.c < r.pembatalLevel : candle.c > r.pembatalLevel)
                  akhiriRencana(r, 'gugur', 'pembatal — candle tertutup ' + f2(candle.c) + ' ' + (jenisRencanaDari(r) === 'jebol-retest' ? 'kembali menembus zona jebol' : 'jebol zona') + '+0,1×ATR (' + f2(r.pembatalLevel) + ')', now,
                    { candlePemicuT: candle.t, candlePemicu: { t: candle.t, o: bulat(candle.o, 2), h: bulat(candle.h, 2), l: bulat(candle.l, 2), c: bulat(candle.c, 2) } });
              });
              const terpicu = state.rencana.filter((x) => x.tf === tf && candle.t > x.candleTerakhirT).filter((r) => {
                const long = r.sisi === 'long';
                if (jenisRencanaDari(r) === 'jebol-retest')
                  /* retest zona jebol + candle pemicu tertutup SEARAH jebolan */
                  return long ? (candle.l <= r.zonaB + 0.1 * r.atr && candle.c > r.entry && candle.c >= candle.o)
                    : (candle.h >= r.zonaA - 0.1 * r.atr && candle.c < r.entry && candle.c <= candle.o);
                return long ? (candle.l <= r.zonaB && candle.c > r.entry) : (candle.h >= r.zonaA && candle.c < r.entry);
              });
              if (terpicu.length && state.hidup) {
                const c = pastikanCorong(state.corong[tf]);
                terpicu.forEach((r) => { c.terpicu++; c.perJenis[jenisRencanaDari(r)].terpicu++; });
                /* Urutan tertulis RAK 28g: RR lebih tinggi, sentuhan
                   lebih banyak, retest sebelum jebol-retest, lalu id. */
                terpicu.sort((x, y) => (y.rrRencana - x.rrRencana) || (y.sentuhan - x.sentuhan)
                  || ((jenisRencanaDari(x) === 'retest' ? 0 : 1) - (jenisRencanaDari(y) === 'retest' ? 0 : 1))
                  || String(x.id).localeCompare(String(y.id)));
                let sudahMasuk = null; let jumlahMasukCandle = 0;
                for (const r of terpicu) {
                  if (!state.rencana.some((x) => x.id === r.id)) continue;
                  const floatingSebelum = state.posisi.slice(); /* RAK 28k */
                  const catatTahan = (sebab) => {
                    c.perJenis[jenisRencanaDari(r)].ditahan++;
                    r.ditahanTerakhir = { at: now, candleT: candle.t, sebab };
                    catatSinyal({ at: now, jamWib: jamWib(now), tf, sisi: r.sisi, jenisZona: r.jenisZona,
                      jenisRencana: jenisRencanaDari(r), labelJenis: r.labelJenis || labelJenisRencana(jenisRencanaDari(r), r.sisi),
                      utama: r.utama, hasil: 'ditahan', sebab, rencanaId: r.id, entry: bulat(r.entry, 2),
                      sl: bulat(r.sl, 2), tp: bulat(r.tp, 2), rrRencana: r.rrRencana, sentuhan: r.sentuhan, sesi: r.sesi,
                      candlePemicuT: candle.t,
                      candlePemicu: { t: candle.t, o: bulat(candle.o, 2), h: bulat(candle.h, 2), l: bulat(candle.l, 2), c: bulat(candle.c, 2) } });
                  };
                  if (jumlahMasukCandle >= BRUTAL_ENTRY_PER_CANDLE) {
                    catatTahan('kalah urutan candle sama — pemicu ' + (sudahMasuk.labelJenis || sudahMasuk.sisi) + ' (RR 1 : ' + f2(sudahMasuk.rrRencana) + ', ' + sudahMasuk.sentuhan + ' sentuhan) masuk duluan menurut urutan tertulis (RR → sentuhan → retest sebelum jebol-retest → id); rencana ini tetap bersenjata dan butuh candle pemicu BARU, pemicu basi tidak dipakai');
                    catatPemicuFloating(floatingSebelum, r, 'ditahan', candle, now);
                    continue;
                  }
                  /* RAK 29b: jam pasar + harga basi tidak masuk, SEBELUM
                     gerbang lain. Ditahan berlabel umur persisnya,
                     rencana tetap bersenjata butuh pemicu BARU; posisi
                     jalan tidak disentuh (TP/SL pantauTick semula).
                     Jadwal tutup yang dikalahkan candle+tick segar
                     dicatat terang-terangan di bawah, bukan diam. */
                  const segar = gerbangSegarEntry(tf, candle, now, tickSegar(now));
                  if (segar.ditahan) {
                    catatTahan(segar.ditahan + '. Posisi yang sudah jalan tetap dipantau TP/SL-nya dari tick yang ada. Rencana tetap bersenjata dan butuh candle pemicu BARU yang segar, pemicu basi tidak dipakai');
                    catatPemicuFloating(floatingSebelum, r, 'ditahan', candle, now);
                    continue;
                  }
                  /* RAK 29a: mode volatilitas menahan posisi BARU saja.
                     Rencana tetap bersenjata (bukan dilewati/dibunuh
                     seperti gerbang spread cobaEntry), posisi jalan
                     tidak disentuh sama sekali di sini — TP/SL-nya
                     pantauTick 250 ms seperti semula. */
                  const modeVol = modeVolatilitas(tf, now);
                  if (modeVol.aktif) {
                    catatTahan('ditahan mode volatilitas ' + tf + ' — ' + modeVol.sebab
                      + '. Posisi baru tidak dibuka di tengah ledakan; posisi yang sudah jalan tetap dipantau TP/SL-nya, SL tidak dipersempit, lot tidak berubah. Rencana tetap bersenjata dan butuh candle pemicu BARU sesudah mode lepas, pemicu basi tidak dipakai');
                    catatPemicuFloating(floatingSebelum, r, 'ditahan', candle, now);
                    continue;
                  }
                  const tahan = sebabDitahan(r);
                  if (tahan) { catatTahan(tahan + '; rencana tetap bersenjata sampai kedaluwarsa/gugur dan butuh candle pemicu BARU sesudah pagar lepas'); catatPemicuFloating(floatingSebelum, r, 'ditahan', candle, now); continue; }
                  if (segar.dikalahkanJadwal)
                    catatSinyal({ at: now, jamWib: jamWib(now), tf, sisi: r.sisi, jenisZona: r.jenisZona,
                      jenisRencana: jenisRencanaDari(r), labelJenis: r.labelJenis || labelJenisRencana(jenisRencanaDari(r), r.sisi),
                      utama: r.utama, hasil: 'jadwal dikalahkan bukti hidup',
                      sebab: 'jadwal umum bilang tutup (' + segar.pasar.jenis + ', ' + segar.pasar.jamNewYork + '), tapi candle pemicu barusan tutup '
                        + umurTeks(segar.umurCandleMs) + ' lalu dan tick berumur ' + umurTeks(segar.umurTickMs)
                        + ' — pasar sungguhan sedang mencetak, jadi jadwal tidak membutakan bot; semua gerbang biasa tetap jalan',
                      rencanaId: r.id, candlePemicuT: candle.t });
                  const posisi = cobaEntry(r, candle, now, kal);
                  catatPemicuFloating(floatingSebelum, r, posisi ? 'masuk' : 'dilewati', candle, now);
                  if (posisi) { sudahMasuk = r; jumlahMasukCandle++; } /* gagal gerbang = dilewati berlabel, urutan berikutnya boleh dicoba */
                }
              }
              /* MOMENTUM BRUTAL 14.38 WIB: tiap candle M1 tertutup
                 dinilai sekali (anti-dobel state.momentumCandleTerakhir).
                 Badan jelas = entry searah candle itu juga, sesudah
                 gerbang segar/volatilitas/ditahan yang sama; gerbang
                 berita/tick/spread-panik/RR/margin di cobaEntry.
                 Momentum tidak tinggal bersenjata: ditahan/dilewati
                 berlabel lalu selesai, candle berikut dinilai segar. */
              if (tf === 'M1' && state.hidup && !state.putaran.selesai
                  && state.momentumCandleTerakhir !== candle.t
                  && state.momentumBerjalanMasukT !== candle.t) {
                state.momentumCandleTerakhir = candle.t;
                const cm = pastikanCorong(state.corong[tf]);
                cm.dinilai++; cm.perJenis.momentum.dinilai++;
                const mom = rencanaMomentum(a, candle, now, kal.events);
                if (!mom.jelas) {
                  cm.perJenis.momentum.dilewati++;
                  catatSinyal({ at: now, jamWib: jamWib(now), tf, sisi: mom.badan >= 0 ? 'long' : 'short',
                    jenisZona: 'momentum candle', jenisRencana: 'momentum', labelJenis: 'momentum candle',
                    hasil: 'momentum dilewati — candle tidak jelas',
                    sebab: mom.ujung
                      ? 'sinyal kedaluwarsa di ujung — badan candle M1 ' + f2(Math.abs(mom.badan))
                        + ' sudah >0,8×ATR dari buka, entry di sini mengejar ujung lalu dibanting (audit 22.55: entry ujung rugi utama); tunggu candle segar atau retest'
                      : 'badan candle M1 ' + f2(Math.abs(mom.badan)) + ' belum jelas (ambang maks($0,25, 0,25×ATR) = '
                      + f2(mom.ambangBadan) + ' dan badan wajib ≥48% rentang ' + f2(mom.rentang) + ') — doji/badan kecil tidak di-entry buta, candle berikut dinilai segar',
                    candlePemicuT: candle.t,
                    candlePemicu: { t: candle.t, o: bulat(candle.o, 2), h: bulat(candle.h, 2), l: bulat(candle.l, 2), c: bulat(candle.c, 2) } });
                } else {
                  const r = mom.rencana;
                  cm.layak++; cm.perJenis.momentum.layak++;
                  cm.terpicu++; cm.perJenis.momentum.terpicu++;
                  state.rencana.push(r);
                  const floatingSebelum = state.posisi.slice();
                  const segarM = gerbangSegarEntry(tf, candle, now, tickSegar(now));
                  const modeVolM = modeVolatilitas(tf, now);
                  const tahanM = sebabDitahan(r);
                  let hasilM;
                  if (segarM.ditahan) {
                    akhiriRencana(r, 'ditahan', segarM.ditahan + '. Momentum tidak disimpan basi; candle berikut dinilai segar', now,
                      { candlePemicuT: candle.t });
                    hasilM = 'ditahan';
                  } else if (modeVolM.aktif) {
                    akhiriRencana(r, 'ditahan', 'ditahan mode volatilitas M1 — ' + modeVolM.sebab
                      + '. Momentum tidak disimpan basi; candle berikut dinilai segar', now, { candlePemicuT: candle.t });
                    hasilM = 'ditahan';
                  } else if (tahanM) {
                    akhiriRencana(r, 'ditahan', tahanM + '; momentum candle ini selesai, candle berikut dinilai segar', now,
                      { candlePemicuT: candle.t });
                    hasilM = 'ditahan';
                  } else {
                    const posisiM = cobaEntry(r, candle, now, kal);
                    hasilM = posisiM ? 'masuk' : 'dilewati';
                  }
                  catatPemicuFloating(floatingSebelum, r, hasilM, candle, now);
                }
              }
            }
          }
          state.terakhirCandle[tf] = a.candleTerakhir;
          /* RAK 28g rencana basi gugur BERLABEL (selain kedaluwarsa +
             pembatal di atas): harga sudah terlalu jauh (>3xATR kini,
             pagar jarak yang sama dengan saat bersenjata), RR kandidat
             segar zona yang sama menyusut <1,3, atau zonanya tidak lagi
             ada di analisis 3 candle tertutup berturut-turut (3, bukan
             1, supaya kedip klaster satu candle tidak membunuh rencana
             yang zonanya muncul lagi candle berikutnya). */
          if (candleBaru) {
            state.rencana.filter((r) => r.tf === tf).slice().forEach((r) => {
              const jarak = Math.abs(a.price - r.entry);
              if (jarak > 3 * a.atr) {
                akhiriRencana(r, 'gugur', 'harga terlalu jauh — tutup terakhir ' + f2(a.price) + ' berjarak ' + f2(jarak / a.atr) + '×ATR dari entry ' + f2(r.entry) + ' (>3×ATR); struktur sudah berubah bila harga sampai sana', now);
                return;
              }
              const segar = (a.kandidat || []).find((k) => k.ada && k.sisi === r.sisi && jenisRencanaDari(k) === jenisRencanaDari(r) && zonaSama(k, r, a.atr));
              if (segar && (segar.rr == null || segar.rr < 1.3)) {
                akhiriRencana(r, 'gugur', 'RR menyusut — zona yang sama dinilai segar RR-nya tinggal 1 : ' + f2(segar.rr) + ' (<1,3, tembok lawan/ATR berubah); rencana lama tidak dipertahankan demi banyak entry', now);
                return;
              }
              const daftarZona = (jenisRencanaDari(r) === 'jebol-retest' ? (r.sisi === 'long' ? a.zonaSemua.penawaran : a.zonaSemua.permintaan)
                : (r.sisi === 'long' ? a.zonaSemua.permintaan : a.zonaSemua.penawaran)) || [];
              if (daftarZona.some((z) => zonaSama({ zonaP: z.p, zonaA: z.zonaA, zonaB: z.zonaB }, r, a.atr))) r.zonaHilangBeruntun = 0;
              else if (++r.zonaHilangBeruntun >= 3)
                akhiriRencana(r, 'gugur', 'zona tidak lagi ada — zona ' + f2(r.zonaA) + '–' + f2(r.zonaB) + ' hilang dari analisis 3 candle tertutup berturut-turut (swing/klaster berubah)', now);
            });
          }
          /* Kandidat baru hanya dinilai per candle tertutup baru, dan
             hanya bila bot hidup + putaran belum selesai. RAK 28g:
             semua kandidat nyata (retest 2 zona/sisi + jebol-lalu-
             retest 1/sisi, pagar 6/jalur); yang sudah punya rencana
             zona+jenis+sisi sama dipertahankan beku (tanpa reset
             kedaluwarsa). Posisi terbuka TIDAK menghentikan
             persenjataan — rencananya ditahan berlabel saat terpicu
             (sebabDitahan), supaya Restu tetap melihat semua
             kemungkinan arah dan mana yang sedang ditahan. */
          /* RAK 29b: rencana tidak dikarang dari candle basi. Tengah
             sesi candle tertutup terakhir selalu berumur <1 langkah +
             jeda cache; restart akhir pekan dari candle Jumat atau
             sumber yang berhenti lama = nol persenjataan sampai
             candle segar sungguhan datang. */
          const umurCandleTerakhirMs = now - (a.candleTerakhir + JALUR[tf].langkah);
          const candleUntukRencanaSegar = umurCandleTerakhirMs >= -5000
            && umurCandleTerakhirMs <= JALUR[tf].langkah + AMBANG_SEGAR_ENTRY[tf].candleMs;
          if (candleBaru && state.hidup && !state.putaran.selesai && candleUntukRencanaSegar) {
            const c = pastikanCorong(state.corong[tf]);
            /* RAK 29c: ATR satu candle sama untuk semua kandidat jalur
               ini, jadi vonis mustahilnya sekali; sinyal hanya saat
               episode ATR-rendah MULAI, corong tetap menghitung tiap
               kandidat layak yang tidak dipersenjatai. */
            const mustahilCandleIni = state.putaran.model === MODEL_AKUN && mustahilMasukSpread(a.atr);
            let mustahilDihitung = 0;
            (a.kandidat || []).forEach((S) => {
              c.dinilai++; c.perJenis[jenisRencanaDari(S)].dinilai++;
              if (!S.layak) return;
              c.layak++; c.perJenis[jenisRencanaDari(S)].layak++;
              if (mustahilCandleIni) {
                c.mustahilSpread++; c.perJenis[jenisRencanaDari(S)].mustahilSpread++; mustahilDihitung++;
                return; /* tidak dipersenjatai: entry-nya mustahil, zonanya jangan terblokir */
              }
              if (state.rencana.some((r) => r.tf === tf && r.sisi === S.sisi && jenisRencanaDari(r) === jenisRencanaDari(S) && zonaSama(r, S, a.atr))) return;
              if (state.rencana.filter((r) => r.tf === tf).length >= MAKS_RENCANA_JALUR) return;
              if (state.jedaRencana[kunciJedaRencana(tf, S)] === a.candleTerakhir) return;
              if (pagarAktif(now).length) return; /* pagar: tidak mempersenjatai rencana baru */
              const r = rencanaDari(a, S.sisi, now, kal.events, S);
              state.rencana.push(r); c.rencanaDibuat++; c.perJenis[jenisRencanaDari(r)].bersenjata++;
              catatSinyal({ at: now, jamWib: jamWib(now), tf, sisi: r.sisi, jenisZona: r.jenisZona, utama: r.utama,
                jenisRencana: r.jenisRencana, labelJenis: r.labelJenis,
                hasil: 'rencana dibuat', sebab: r.labelJenis + ' · ' + S.status + ' — RR 1 : ' + f2(S.rr) + ', ' + r.sentuhan + ' sentuhan'
                  + (r.buktiJebol ? ', jebolan terbukti candle tertutup ' + f2(r.buktiJebol.c) + ' melewati ' + f2(r.buktiJebol.level) : '')
                  + ', menunggu candle pemicu tertutup',
                rencanaId: r.id, entry: bulat(r.entry, 2), sl: bulat(r.sl, 2), tp: bulat(r.tp, 2), rrRencana: r.rrRencana, sentuhan: r.sentuhan, sesi: r.sesi });
            });
            if (!state.mustahilSpreadAktif) state.mustahilSpreadAktif = {};
            if (mustahilCandleIni && mustahilDihitung && !state.mustahilSpreadAktif[tf]) {
              catatSinyal({ at: now, jamWib: jamWib(now), tf, sisi: null,
                hasil: 'mustahil masuk — tidak dipersenjatai',
                sebab: mustahilDihitung + ' kandidat ' + tf + ' layak dari candle ini tidak dipersenjatai: '
                  + sebabMustahilSpread(a.atr)
                  + '. Episode ATR rendah ini dicatat sekali; corong mustahilSpread terus menghitung tiap candle, dan zona yang sama bebas dipersenjatai lagi begitu ATR >= ' + f2(ATR_MIN_SPREAD),
                candlePemicuT: a.candleTerakhir });
            }
            if (!mustahilCandleIni) state.mustahilSpreadAktif[tf] = false;
            else if (mustahilDihitung) state.mustahilSpreadAktif[tf] = true;
          }
          const ringkas = Object.assign({}, a, { sumber: (hasil && hasil.source) || '', fetchedAt: (hasil && hasil.fetchedAt) || null });
          delete ringkas.tutup;
          state.analisis[tf] = ringkas;
        } catch (e) {
          state.galat[tf] = String(e && e.message || e).slice(0, 200); /* galat per jalur dicatat, tidak menjatuhkan jalur lain */
        }
      }
      state.evaluasiTerakhir = now;
      simpan(false);
      return { ok: true, at: now };
    } finally { evaluasiJalan = false; }
  }

  /* ---------- RAK 28f: tick hidup Ruang Pemilik ----------
     Restu 11 Des 2026 23.26 WIB: "Gerak nya masih sangat lambat ya
     kawan pnl dan naik turun harga nya" — halaman dulu muat ulang
     laporan penuh tiap 5 detik. Kini payload KECIL didorong SSE
     khusus pemilik secepat tick berubah. Rumus PnL jalan SATU fungsi
     ini, dipakai laporan() DAN potret hidup, supaya angka cepat dan
     angka laporan tidak pernah bisa meleset satu sama lain.
     Strategi/gerbang/ukuran/spread TIDAK disentuh paket ini; TP/SL
     bot sendiri tetap dipantau pantauTick 250 ms seperti semula.
     Jalur tick Beranda (/events, broadcast di server.js) juga tidak
     disentuh: di sini hanya deps.tick() yang dibaca ulang. */
  function tickPublik(t) {
    return t ? { bid: t.bid, ask: t.ask, spread: bulat(t.spread, 4), mid: t.mid,
      bidMentah: t.bidMentah, askMentah: t.askMentah, spreadMentah: bulat(t.spreadMentah, 4),
      lantaiDipakai: !!t.lantaiDipakai, receivedAt: t.receivedAt, segar: t.segar, source: t.source || '',
      kualitas: t.kualitas || 'normal', spreadLebar: !!t.spreadLebar, catatanTick: t.catatanTick || null } : null;
  }
  function pnlJalanPosisi(p, t) {
    let pnlJalan = null, hargaKini = null;
    if (t) {
      hargaKini = p.sisi === 'long' ? t.bid : t.ask;
      const keluar = p.sisi === 'long' ? hargaKini - SELISIH_PER_ONS : hargaKini + SELISIH_PER_ONS;
      pnlJalan = bulat((p.sisi === 'long' ? keluar - p.entry : p.entry - keluar) * p.ons
        - p.komisiEntry - (KOMISI_PERSEN / 100) * keluar * p.ons, 4);
    }
    return { hargaKini, pnlJalan,
      rJalan: pnlJalan != null && p.risikoDolar > 0 ? bulat(pnlJalan / p.risikoDolar, 3) : null };
  }
  /* Tanda tangan keadaan: berubah persis saat halaman wajib muat
     laporan penuh (entry baru, posisi tutup, saklar/status, putaran
     baru). Harga bergerak saja TIDAK mengubahnya. */
  function tandaKeadaan() {
    return [state.putaran.nomor, state.hidup ? 1 : 0,
      state.putaran.selesai ? state.putaran.selesai.jenis : '',
      state.posisi.map((p) => p.id + '@' + Number(p.sl).toFixed(2)).join(','),
      state.entryTotal.M1, state.entryTotal.M5, state.tertutup.length].join('|');
  }
  function potretHidup(now) {
    now = now || Date.now();
    const t = tickSegar(now);
    const posisi = state.posisi.map((p) => Object.assign(
      { id: p.id, tf: p.tf, sisi: p.sisi, sl: p.sl, slAwal: p.slAwal != null ? p.slAwal : p.sl, trailingAktif: !!p.trailingAktif, profitTerkunci: p.profitTerkunci != null ? p.profitTerkunci : null }, pnlJalanPosisi(p, t)));
    /* Tanpa tick PnL posisi tidak dikarang (null); tanpa posisi PnL
       jalan memang $0 dan ekuitas hidup = realisasi. */
    const pnlJalanTotal = posisi.length && posisi.some((p) => p.pnlJalan == null) ? null
      : bulat(posisi.reduce((a, p) => a + p.pnlJalan, 0), 4);
    const ekuitasRealisasi = bulat(state.ekuitas, 4);
    return { ok: true, waktuServer: now, tanda: tandaKeadaan(), tick: tickPublik(t),
      posisi, pnlJalanTotal, ekuitasRealisasi,
      ekuitasHidup: pnlJalanTotal == null ? null : bulat(ekuitasRealisasi + pnlJalanTotal, 4) };
  }
  /* Satu interval bersama +-50 ms HANYA selama ada klien SSE pemilik
     tersambung (berhenti saat klien terakhir putus, unref, galat
     ditangkap sendiri). Dorong hanya saat tick berubah
     (receivedAt/bid/ask mentah) atau tanda tangan keadaan berubah —
     tick diam = tidak ada lalu lintas selain heartbeat +-25 detik,
     dan harga tidak digerakkan karangan. Jeda jujurnya: sampai
     +-50 ms interval ini + jaringan; secepat sumber biquote
     mengirim, bukan lebih cepat dari sumbernya. */
  const klienHidup = new Set();
  let intervalHidup = null, kunciHidupTerakhir = null, heartbeatHidupAt = 0;
  function kunciHidup(j) {
    const t = j.tick;
    return (t ? [t.receivedAt, t.bidMentah, t.askMentah].join('|') : 'tanpa-tick') + '#' + j.tanda;
  }
  function kirimHidup(teks) {
    for (const res of [...klienHidup]) {
      try { res.write(teks); } catch (_) { klienHidup.delete(res); }
    }
    if (!klienHidup.size) berhentiIntervalHidup();
  }
  function berhentiIntervalHidup() {
    if (intervalHidup) { clearInterval(intervalHidup); intervalHidup = null; }
    kunciHidupTerakhir = null;
  }
  function denyutHidup() {
    try {
      const now = Date.now();
      const j = potretHidup(now), kunci = kunciHidup(j);
      if (kunci !== kunciHidupTerakhir) {
        kunciHidupTerakhir = kunci; heartbeatHidupAt = now;
        kirimHidup('data: ' + JSON.stringify(j) + '\n\n');
      } else if (now - heartbeatHidupAt >= 25000) {
        heartbeatHidupAt = now;
        kirimHidup(': ping\n\n');
      }
    } catch (e) { console.log('[bot-kertas] denyut hidup:', e && e.message); }
  }
  function tanganiHidup(req, res) {
    if (klienHidup.size >= 8) { /* ruang satu orang; pagar wajar */
      res.setHeader('Retry-After', '30');
      deps.sendJson(res, 429, { ok: false, error: 'terlalu banyak sambungan hidup Ruang Pemilik' });
      return true;
    }
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-store',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    const pertama = !klienHidup.size;
    klienHidup.add(res);
    const j = potretHidup(Date.now());
    /* Klien pertama menetapkan kunci (potret awalnya sudah terkirim);
       klien berikutnya TIDAK menyentuh kunci, supaya tick yang baru
       berubah tetap didorong ke klien yang sudah tersambung. */
    if (pertama) { kunciHidupTerakhir = kunciHidup(j); heartbeatHidupAt = Date.now(); }
    try { res.write('data: ' + JSON.stringify(j) + '\n\n'); } catch (_) {}
    if (!intervalHidup) {
      intervalHidup = setInterval(denyutHidup, 50);
      if (intervalHidup.unref) intervalHidup.unref();
    }
    const bersih = () => {
      klienHidup.delete(res);
      if (!klienHidup.size) berhentiIntervalHidup();
    };
    req.on('close', bersih);
    res.on('close', bersih);
    return true;
  }

  /* ---------- laporan / API ---------- */
  function laporan(now) {
    now = now || Date.now();
    segarkanHari(now);
    const t = tickSegar(now);
    const hariIniTgl = tanggalWib(now);
    const tutupHariIni = state.tertutup.filter((p) => tanggalWib(p.tutupAt) === hariIniTgl);
    const entryHariIni = state.posisi.concat(state.tertutup).filter((p) => tanggalWib(p.bukaAt) === hariIniTgl).length;
    const gab = ringkasPosisi(state.tertutup);
    const perJalur = {};
    Object.keys(JALUR).forEach((tf) => {
      perJalur[tf] = Object.assign(ringkasPosisi(state.tertutup.filter((p) => p.tf === tf)),
        { entryTotal: state.entryTotal[tf], corong: state.corong[tf] });
    });
    const corongGab = corongKosong();
    Object.values(state.corong).forEach((c) => {
      Object.keys(corongGab).forEach((k) => {
        if (k === 'sebabDilewati') Object.entries(c.sebabDilewati).forEach(([s, n]) => { corongGab.sebabDilewati[s] = (corongGab.sebabDilewati[s] || 0) + n; });
        else if (k === 'perJenis') JENIS_RENCANA.forEach((j) => Object.keys(corongGab.perJenis[j]).forEach((x) => { corongGab.perJenis[j][x] += ((pastikanCorong(c).perJenis[j]) || {})[x] || 0; }));
        else corongGab[k] += c[k] || 0;
      });
    });
    const urutPnl = state.tertutup.slice().sort((a, b) => b.pnl - a.pnl);
    /* RAK 29a: mode per jalur dari tick laporan yang sama, dipakai
       panel volatilitas DAN label ditahan rencana. */
    const modeVolJalur = {};
    Object.keys(JALUR).forEach((tf) => { modeVolJalur[tf] = modeVolatilitas(tf, now, t); });
    /* RAK 29b: keadaan jam pasar + kesegaran + jeda cache, dihitung
       server dari tick/analisis/cache yang sama dengan gerbangnya;
       halaman hanya menampilkan. Bukti hidup per jalur = candle
       tertutup terakhir DAN tick dalam ambang jalur itu. */
    const pasarJadwal = jadwalPasarEmas(now);
    let potretCache = null;
    try { potretCache = deps.keadaanCacheCandle ? deps.keadaanCacheCandle(now) : null; } catch (_) { potretCache = null; }
    const segarJalur = {};
    Object.keys(JALUR).forEach((tf) => {
      const a = state.analisis[tf] || {};
      const candleT = Number.isFinite(a.candleTerakhir) ? a.candleTerakhir : null;
      const umurCandleMs = candleT == null ? null : now - (candleT + JALUR[tf].langkah);
      const ambang = AMBANG_SEGAR_ENTRY[tf];
      const buktiHidup = umurCandleMs != null && umurCandleMs >= -5000 && umurCandleMs <= ambang.candleMs
        && (pasarJadwal.buka || (pasarJadwal.sejakAt != null && candleT >= pasarJadwal.sejakAt))
        && t != null && t.umurMs >= -5000 && t.umurMs <= ambang.tickMs;
      segarJalur[tf] = { candleTertutupTerakhirT: candleT, umurCandleMs,
        ambangCandleMs: ambang.candleMs, ambangTickMs: ambang.tickMs, buktiHidup,
        cache: potretCache ? (potretCache[tf] || null) : null };
    });
    const pasarDanKesegaran = { jadwal: pasarJadwal, definisi: DEFINISI_JAM_PASAR,
      catatanPrimeXbt: CATATAN_JAM_PRIMEXBT,
      umurTickMs: t ? t.umurMs : null,
      tickSegarBukti: !!(t && t.umurMs >= -5000 && t.umurMs <= BUKTI_HIDUP_TICK_MS),
      status: pasarJadwal.buka ? 'pasar buka menurut jadwal umum'
        : (segarJalur.M1.buktiHidup || segarJalur.M5.buktiHidup)
          ? 'jadwal umum tutup, tapi candle + tick segar — bukti hidup mengalahkan jadwal'
          : 'pasar tutup menurut jadwal umum (' + pasarJadwal.jenis + '), bukti hidup tidak cukup',
      jalur: segarJalur };
    const sebabPasarTutup = (tf) => (!pasarJadwal.buka && !segarJalur[tf].buktiHidup)
      ? 'pasar tutup (' + pasarJadwal.jenis + ') — ' + pasarJadwal.sebab + '; sekarang ' + pasarJadwal.jamNewYork
        + (pasarJadwal.berubahWib ? ', buka lagi ' + pasarJadwal.berubahWib + ' menurut jadwal umum' : '')
        + '. Entry baru ditahan; posisi jalan tetap dipantau tick yang ada'
      : null;
    const potret = (p) => p ? { kapan: p.tutupWib, tf: p.tf, sisi: p.sisi, jenisZona: p.jenisZona, sentuhan: p.sentuhan,
      sebabTutup: p.sebabTutup, r: p.r, pnl: p.pnl, entry: bulat(p.entry, 2), hargaKeluar: bulat(p.hargaKeluar, 2) } : null;
    const posisiJalan = state.posisi.map((p) => Object.assign({}, p, pnlJalanPosisi(p, t)));
    const terakhir = state.tertutup[state.tertutup.length - 1] || null;
    /* Ringkasan harian WIB (11 Des 2026, Restu: laporan lengkap tanpa
       celah) — dihitung dari semua posisi putaran ini, bukan potongan
       terakhir. Entry dihitung dari jam buka, hasil dari jam tutup;
       ekuitas akhir hari = modal awal + PnL tertutup kumulatif. */
    const petaHari = {};
    const hariDari = (tgl) => petaHari[tgl] || (petaHari[tgl] = { tanggal: tgl, entry: 0, tertutup: [] });
    state.posisi.concat(state.tertutup).forEach((x) => { hariDari(tanggalWib(x.bukaAt)).entry++; });
    state.tertutup.forEach((x) => hariDari(tanggalWib(x.tutupAt)).tertutup.push(x));
    let ekuitasJalan = MODAL_AWAL;
    const laporanHarian = Object.keys(petaHari).sort().map((tgl) => {
      const g = petaHari[tgl], r = ringkasPosisi(g.tertutup);
      ekuitasJalan = bulat(ekuitasJalan + r.pnlBersih, 4);
      return Object.assign({ tanggal: tgl, entry: g.entry, ekuitasAkhirHari: ekuitasJalan,
        biayaSpread: bulat(g.tertutup.reduce((a, x) => a + (x.biayaSpread || 0), 0), 4),
        biayaSelisih: bulat(g.tertutup.reduce((a, x) => a + (x.biayaSelisih || 0), 0), 4),
        biayaKomisi: bulat(g.tertutup.reduce((a, x) => a + (x.biayaKomisi || 0), 0), 4),
        entryM1: g.tertutup.filter((x) => x.tf === 'M1').length,
        entryM5: g.tertutup.filter((x) => x.tf === 'M5').length }, r);
    }).reverse();
    /* Perbandingan singkat antar-mode (kata Restu 16.57: analisis
       singkat disandingkan dengan mode sebelumnya). */
    const labelMode = (logika, nomor, parameter) => labelModelDari(logika, parameter);
    const barisMode = (nomor, logika, tertutup, entryTotal, lot, tpMin, slMin, ekstra) => {
      const r = ringkasPosisi(tertutup || []);
      return Object.assign({ nomor, label: (ekstra && ekstra.labelModel) || labelMode(logika, nomor, ekstra && ekstra.parameterModel), logika: logika || null,
        entry: entryTotal != null ? entryTotal : r.n, tertutup: r.n,
        menang: r.menang, kalah: r.kalah, impas: r.impas, persenAkurat: r.persenAkurat,
        pnlBersih: r.pnlBersih, rataR: r.rataR,
        biayaTotal: bulat((tertutup || []).reduce((a, x) => a + (x.biayaSpread || 0) + (x.biayaSelisih || 0) + (x.biayaKomisi || 0), 0), 4),
        lot: lot != null ? lot : ((tertutup || []).length ? tertutup[tertutup.length - 1].lotCent : null),
        tpMin: tpMin != null ? tpMin : null, slMin: slMin != null ? slMin : null,
        jarakTpRata: (tertutup || []).length ? bulat(tertutup.reduce((a, x) => a + (x.jarakTp || 0), 0) / tertutup.length, 2) : null,
        jarakSlRata: (tertutup || []).length ? bulat(tertutup.reduce((a, x) => a + (x.jarakSl || 0), 0) / tertutup.length, 2) : null },
        ekstra || {});
    };
    const perbandinganMode = state.arsip.map((a) => barisMode(a.nomor, a.logika,
        Array.isArray(a.riwayatTertutup) ? a.riwayatTertutup : [], a.entryTotal, a.lotDasar, a.tpMin, a.slMin,
        { labelModel: a.labelModel || null, parameterModel: a.parameterModel || null,
          modalAwal: a.modalAwal, target: a.target, ekuitasAkhir: a.ekuitasAkhir,
          puncakEkuitas: a.puncakEkuitas != null ? a.puncakEkuitas : null,
          rataMenang: a.rataMenang != null ? a.rataMenang : null,
          rataKalah: a.rataKalah != null ? a.rataKalah : null,
          profitFactor: a.profitFactor != null ? a.profitFactor : null,
          selesaiJenis: a.selesai ? a.selesai.jenis : null,
          mulaiWib: a.mulaiWib, selesaiWib: a.selesai ? a.selesai.jamWib : null, arsip: true }))
      .concat([barisMode(state.putaran.nomor, state.putaran.logika, state.tertutup,
        state.entryTotal.M1 + state.entryTotal.M5, LOT_DASAR, BRUTAL_TP_MIN, BRUTAL_SL_MIN,
        { parameterModel: state.putaran.parameterModel || potretParameterModel(),
          modalAwal: MODAL_AWAL, target: TARGET, ekuitasAkhir: bulat(state.ekuitas, 4),
          puncakEkuitas: bulat(state.puncakEkuitas, 4), arsip: false, berjalan: true })]);
    return {
      ok: true, hidup: state.hidup, awet: !!deps.awet, berkasPeringatan,
      isiUlangOtomatis: { aktif: true, lantaiHabis: LANTAI_HABIS, modalBaru: MODAL_AWAL, targetBaru: TARGET,
        total: state.isiUlangTotal || 0, terakhir: state.isiUlangTerakhir || null,
        catatan: 'Saldo habis (ekuitas <= $' + LANTAI_HABIS + ') atau target $' + TARGET + ' tercapai: posisi jalan diselesaikan dulu, putaran diarsip utuh beserta potret parameter modelnya untuk pembanding, putaran baru $' + MODAL_AWAL + ' mulai sendiri tanpa ketukan. Saklar berhenti tetap menang.' },
      perbandinganMode,
      mode5: { saldoAwal: MODAL_AWAL, target: TARGET, lantaiHabis: LANTAI_HABIS, lot: LOT_DASAR,
        ons: onsDariLotCent(LOT_DASAR), slMin: BRUTAL_SL_MIN, slAtr: BRUTAL_SL_MAKS_ATR,
        tpMin: BRUTAL_TP_MIN, rr: BRUTAL_RR_TANPA_TEMBOK, jedaAntarEntryMenit: JEDA_ANTAR_ENTRY_MS / 60000,
        maksPosisi: MAKS_POSISI_TERBUKA, maksSearah: MAKS_SEARAH_TERBUKA,
        risikoSlLantai: bulat((BRUTAL_SL_MIN + SELISIH_PER_ONS) * onsDariLotCent(LOT_DASAR), 2),
        risikoGelombangPenuh: bulat((BRUTAL_SL_MIN + SELISIH_PER_ONS) * onsDariLotCent(LOT_DASAR) * MAKS_POSISI_TERBUKA, 2),
        biayaPerEntry: bulat((LANTAI_SPREAD + 2 * SELISIH_PER_ONS) * onsDariLotCent(LOT_DASAR), 2),
        catatan: 'MODE 5 BRUTAL LEBAR (kata Restu 14 Des 18.40 WIB): saldo $100 target $200, lot 2 tetap ($1 gerak = $2), SL maks(2,50, 1,2xATR), TP maks(4,00, 1,6xSL), jeda antar-entry 2 menit, re-entry langsung sesudah TP/SL, maks 2 posisi/2 searah (audit streaming 22.41, dulu 6/4), rem flip + saringan range + jeda kalah dicabut, mengikuti candle naik/turun + balik arah cepat. Kunci profit trailing (perintah Restu 15 Des 00.57 WIB): sesudah profit jarak $1,00 SL digeser tiap tick $0,50 di belakang harga sisi keluar, lantai entry+/-$0,10, tidak pernah mundur; TP hampir terpicu (sisa <=$0,50) digeser menjaga $1,00 di depan harga cap entry+/-$8; re-entry cepat sesudah tutup hajar lagi posisi. Simulasi M1 memburuk, uji kertas atas perintah eksplisit, dinilai audit 05.07. Gerbang berita USD tinggi + spread panik tetap. Risiko SL lantai $5,10 = 5,1% saldo per posisi; 2 terbuka bersamaan $10,20 satu gelombang di SL lantai (maks $12,40 di SL cap $3 sejak audit 15 Des 12.46). Simulasi candle hari ini jujur: menang hanya 28-35% (impas RR1,6 butuh 38,5%), saldo simulasi habis ±2 jam — lebar TP/SL membuat biaya kecil (11% jarak TP) tetapi tidak membuat arah akurat. Kertas saja, tanpa martingale/grid.' },
      bayanganH1: Object.assign(raporBayanganH1(state.tertutup, state.posisi), {
        kini: cacheBayanganH1.bars && t ? (() => { const b = nilaiBayanganH1(cacheBayanganH1.bars, 'long', t.mid, now, 'keadaan kini');
          return b ? { arah: b.arah, sebabArah: b.sebabArah, harga: b.harga, ema21: b.ema21,
            jarak: b.jarak, jarakAtr: b.jarakAtr, atr: b.atr,
            kemiringan3Candle: b.kemiringan3Candle, candleTertutupTerakhirT: b.candleTertutupTerakhirT } : null; })() : null,
        diambilAt: cacheBayanganH1.at || null, galat: cacheBayanganH1.galat || '',
        definisi: 'Arah H1 dari candle H1 tertutup: harga vs EMA21 H1 + kemiringan EMA21 3 candle. Netral bila harga dalam 0,10×ATR H1 dari EMA21 atau tanda harga/kemiringan berlawanan. Jarak dicatat dalam $ dan ×ATR14 H1.' }),
      zonaBedah: deps.zonaBedah || null,
      bayanganZona: raporBayanganZona(state.tertutup, state.posisi),
      bayanganCandle: raporBayanganCandle(state.tertutup, state.posisi),
      bayanganSesiKalender: Object.assign(raporBayanganSesiKalender(state.tertutup, state.posisi), {
        kini: nilaiBayanganSesiKalender({ at: now,
          atr: state.analisis.M1 ? state.analisis.M1.atr : null, atrTf: 'M1',
          spread: t ? t.spread : null, spreadMentah: t ? t.spreadMentah : null,
          lantaiDipakai: t ? t.lantaiDipakai : false,
          events: kalenderCache.events, ingatan: state.kalenderIngatan,
          ingatanMulaiAt: state.kalenderIngatanMulaiAt, kalenderLengkapSejak: kalenderCache.cakupanDari,
          sumber: 'keadaan kini' }),
        sumberKalender: kalenderCache.sumberKalender || null,
        kalenderDiambilAt: kalenderCache.at || null }),
      risikoModeKetiga: { lot: LOT_DASAR, ons: onsDariLotCent(LOT_DASAR),
        biayaPerEntry: bulat((LANTAI_SPREAD + 2 * SELISIH_PER_ONS) * onsDariLotCent(LOT_DASAR), 4),
        risikoSlLantai: bulat((BRUTAL_SL_MIN + SELISIH_PER_ONS) * onsDariLotCent(LOT_DASAR), 4),
        risikoSlLantaiPersenModal: bulat((BRUTAL_SL_MIN + SELISIH_PER_ONS) * onsDariLotCent(LOT_DASAR) / MODAL_AWAL * 100, 1),
        untungTpLantai: bulat((BRUTAL_TP_MIN - SELISIH_PER_ONS) * onsDariLotCent(LOT_DASAR), 4),
        maksPosisi: MAKS_POSISI_TERBUKA,
        catatan: 'Lot 2 = 2 ons: $1 gerak = $2. SL lantai 2,50 kena = rugi ±$5,10 = 5,1% saldo $100 per posisi; 6 posisi kena SL bersamaan ±$30,60; TP lantai 4,00 kena = untung ±$7,90. Biaya spread+selisih $0,90/entry. Kertas saja, bukan uang nyata; stop-out 0% dan lantai modal habis $5 tetap jalan.' },
      status: state.putaran.selesai ? state.putaran.selesai.jenis : state.hidup ? 'jalan otomatis' : 'berhenti (saklar Restu)',
      pagarAktif: pagarAktif(now), kalenderGalat: state.kalenderGalat, galat: state.galat,
      volatilitas: modeVolJalur,
      pasarDanKesegaran,
      evaluasiTerakhir: state.evaluasiTerakhir,
      tick: tickPublik(t),
      tandaKeadaan: tandaKeadaan(),
      putaran: { nomor: state.putaran.nomor, mulaiAt: state.putaran.mulaiAt, mulaiWib: jamWib(state.putaran.mulaiAt),
        sudahBerjalanMs: (state.putaran.selesai ? state.putaran.selesai.at : now) - state.putaran.mulaiAt,
        selesai: state.putaran.selesai },
      arsip: state.arsip,
      modalAwal: MODAL_AWAL, target: TARGET, ekuitas: bulat(state.ekuitas, 4),
      sisaKeTarget: bulat(Math.max(0, TARGET - state.ekuitas), 4),
      kemajuanPersen: bulat(Math.max(0, Math.min(100, (state.ekuitas - MODAL_AWAL) / (TARGET - MODAL_AWAL) * 100)), 1),
      puncakEkuitas: bulat(state.puncakEkuitas, 4), drawdownTerbesar: bulat(state.drawdownTerbesar, 4),
      entryTotal: state.entryTotal.M1 + state.entryTotal.M5, entryPerJalur: state.entryTotal,
      hariIni: Object.assign(ringkasPosisi(tutupHariIni), { tanggal: hariIniTgl, entry: entryHariIni,
        modalAwalHari: bulat(state.hari.modalAwal, 4),
        akuratTerakhir: terakhir ? { kapan: terakhir.tutupWib, tf: terakhir.tf, sisi: terakhir.sisi,
          vonis: terakhir.pnl > 0.005 ? 'akurat' : terakhir.pnl < -0.005 ? 'meleset' : 'impas',
          sebabTutup: terakhir.sebabTutup, r: terakhir.r, pnl: terakhir.pnl } : null }),
      corong: { gabungan: corongGab, M1: state.corong.M1, M5: state.corong.M5 },
      posisiJalan,
      /* RAK 28g: jarak harga kini ke entry/zona + status ditahan
         dihitung SERVER dari tick yang sama, halaman hanya menampilkan */
      rencanaBersenjata: state.rencana.map((r) => Object.assign({}, r, {
        /* RAK 29c: warisan mustahil yang belum sempat digugurkan
           evaluasi dilabeli terus terang, bukan tampak bersenjata biasa */
        mustahilMasuk: state.putaran.model === MODEL_AKUN && mustahilMasukSpread(r.atr)
          ? sebabMustahilSpread(r.atr) + '; akan digugurkan berlabel pada evaluasi pertama' : null,
        jenisRencana: jenisRencanaDari(r),
        labelJenis: r.labelJenis || labelJenisRencana(jenisRencanaDari(r), r.sisi),
        ditahanSebab: (sebabPasarTutup(r.tf)
          || (modeVolJalur[r.tf] && modeVolJalur[r.tf].aktif
            ? 'mode volatilitas ' + r.tf + ' — ' + modeVolJalur[r.tf].sebab + '. Posisi baru ditahan; posisi jalan tetap dipantau TP/SL-nya'
            : sebabDitahan(r))),
        peranBilaMasuk: peranEntryDari(r), labelPeranBilaMasuk: labelPeranEntry(peranEntryDari(r)),
        jarakKeEntry: t ? bulat(Math.abs(t.mid - r.entry), 2) : null,
        jarakKeEntryAtr: t && r.atr > 0 ? bulat(Math.abs(t.mid - r.entry) / r.atr, 2) : null,
        hargaKiniMid: t ? bulat(t.mid, 2) : null,
      })).sort((x, y) => x.tf.localeCompare(y.tf) || ((x.jarakKeEntry == null ? 1e9 : x.jarakKeEntry) - (y.jarakKeEntry == null ? 1e9 : y.jarakKeEntry))),
      maksRencanaJalur: MAKS_RENCANA_JALUR, maksPosisiTerbuka: MAKS_POSISI_TERBUKA, maksLawanPendek: MAKS_LAWAN_PENDEK,
      analisis: state.analisis,
      statistik: { gabungan: Object.assign(gab, { ekuitas: bulat(state.ekuitas, 4), drawdownTerbesar: bulat(state.drawdownTerbesar, 4) }),
        perJalur, potongan: potongan(state.tertutup) },
      diagnostik: diagnostik(state.tertutup), kesimpulanFloating: kesimpulanFloating(state.tertutup),
      /* RAK 29d: rapor sensitivitas L461 putaran kini + tiap arsip yang
         riwayat tertutupnya memang tersimpan. Putaran tidak pernah
         dicampur (model/lot/spread arsip lama bisa lain); arsip tanpa
         riwayat berlabel tidak bisa, bukan nol. Posisi jalan tidak ikut. */
      sensitivitas: {
        kini: Object.assign(sensitivitasL461(state.tertutup, MODAL_AWAL),
          { nomor: state.putaran.nomor, model: state.putaran.model || 'ons-desimal-lama',
            posisiJalanTidakIkut: state.posisi.length }),
        arsip: state.arsip.map((a) => (Array.isArray(a.riwayatTertutup)
          ? Object.assign(sensitivitasL461(a.riwayatTertutup, Number.isFinite(a.modalAwal) ? a.modalAwal : null),
            { nomor: a.nomor, model: a.model || 'tidak tercatat', adaRiwayat: true, posisiJalanTidakIkut: 0 })
          : { nomor: a.nomor, model: a.model || 'tidak tercatat', adaRiwayat: false,
            sebab: 'arsip ini tidak menyimpan riwayat posisi tertutup, jadi skenarionya tidak bisa dihitung dari ringkasan saja' })),
      },
      pelajaran: pelajaran(state.tertutup),
      biayaTotal: {
        spread: bulat(state.tertutup.reduce((a, p) => a + (p.biayaSpread || 0), 0), 4),
        selisihPerkiraan: bulat(state.tertutup.reduce((a, p) => a + (p.biayaSelisih || 0), 0), 4),
        komisiPerkiraan: bulat(state.tertutup.reduce((a, p) => a + (p.biayaKomisi || 0), 0), 4),
        catatan: 'Spread = spread EFEKTIF yang dibayar di harga entry/keluar: maks(spread biquote hidup, lantai $0,35 bukti MT5 Restu 22.54 WIB). Harga tengahnya tetap biquote, bukan feed PrimeXBT. Fee 0% dari layar akun Restu. Selisih eksekusi $0,05/ons/sisi PERKIRAAN kami, tidak ada di bukti.',
      },
      terbaik: potret(urutPnl[0]), terburuk: potret(urutPnl[urutPnl.length - 1]),
      laporanHarian, jumlahTertutup: state.tertutup.length, jumlahSinyal: state.sinyal.length,
      /* Semua posisi tertutup putaran ini (bukan 30 terakhir) supaya tabel
         lengkapnya tanpa celah; simpanan sendiri berpagar 1.000 posisi. */
      riwayatPosisi: state.tertutup.slice().reverse(),
      riwayatSinyal: state.sinyal.slice(-40).reverse(),
      akun: { model: MODEL_AKUN, leverage: LEVERAGE, stopOutPersen: STOP_OUT_PERSEN,
        modalCent: MODAL_AWAL * 100, targetCent: TARGET * 100,
        ekuitasCent: bulat(state.ekuitas * 100, 2), lotDasar: LOT_DASAR, lantaiSpread: LANTAI_SPREAD,
        sisaJatahRugiHarian: bulat(sisaJatahRugiHarian(), 4),
        risikoTerbuka: bulat(state.posisi.reduce((a, x) => a + (x.risikoDolar || 0), 0), 4),
        marginTerpakai: bulat(state.posisi.reduce((a, x) => a + (x.margin || 0), 0), 4),
        marginBebas: bulat(state.ekuitas - state.posisi.reduce((a, x) => a + (x.margin || 0), 0), 4),
        onsPerLotCent: ONS_PER_LOT_CENT, lotMin: LOT_MIN, lotLangkah: LOT_LANGKAH,
        migrasiMenunggu: !!state.migrasiCentMenunggu },
      modeBrutal: state.modeBrutal ? Object.assign({}, state.modeBrutal, {
        statistikSesudah: (() => { const s = ringkasPosisi(state.tertutup.filter((x) => (x.tutupAt || 0) >= state.modeBrutal.mulaiAt));
          return { n: s.n, menang: s.menang, kalah: s.kalah, impas: s.impas, pnlBersih: s.pnlBersih, persenAkurat: s.persenAkurat }; })(),
        statistikSebelum: (() => { const s = ringkasPosisi(state.tertutup.filter((x) => (x.tutupAt || 0) < state.modeBrutal.mulaiAt));
          return { n: s.n, menang: s.menang, kalah: s.kalah, impas: s.impas, pnlBersih: s.pnlBersih, persenAkurat: s.persenAkurat }; })(),
        parameter: { pagarHarian: 'dihapus — jatah = ekuitas - $0,50 sampai modal habis/target $20',
          jeda4Sl: 'dihapus', slMaksAtr: BRUTAL_SL_MAKS_ATR, slMin: BRUTAL_SL_MIN,
          tpMaksAtr: BRUTAL_TP_MAKS_ATR, tpMin: BRUTAL_TP_MIN, lot: LOT_DASAR, maksPosisi: MAKS_POSISI_TERBUKA,
          pemicu: 'momentum candle M1 tertutup naik/turun badan jelas (>= maks($0,20, 0,15xATR) dan >=40% rentang), entry searah candle, TP/SL ketat dari tick nyata',
          reentryCepat: 'sesudah TP/SL/batas waktu satu re-entry diantre dan dinilai tiap tick segar dari candle M1 berjalan (badan >= maks($0,15, 0,10xATR) dan >=35% rentang berjalan), entry searah tick itu juga; balik arah cepat dari ekstrem intra-candle (>= maks($0,25, 0,20xATR) dalam 15 dtk) didahulukan dari badan candle keseluruhan; jeda anti-loop 1 dtk, antre kedaluwarsa 2 menit',
          reentryAntre: pastikanReentryCepat().antre.length,
          reentryStatistik: Object.assign({}, pastikanReentryCepat().statistik) },
      }) : null,
      asumsi: {
        lotDasar: LOT_DASAR, lantaiSpread: LANTAI_SPREAD, leverage: LEVERAGE, lotMin: LOT_MIN, lotLangkah: LOT_LANGKAH,
        onsPerLotCent: ONS_PER_LOT_CENT, stopOutPersen: STOP_OUT_PERSEN,
        selisihPerOns: SELISIH_PER_ONS, komisiPersen: KOMISI_PERSEN, sampelMin: SAMPEL_MIN,
      },
      risikoLotDasar: risikoLotDasar(state.analisis),
      buktiMt5: Object.assign({}, BUKTI_MT5, { riwayat: BUKTI_MT5.riwayat.map((x) => Object.assign({}, x, {
        gerak: bulat(Math.abs(x.ke - x.dari), 2),
        uscModel: bulat(pnlHarga(x.sisi, x.dari, x.ke, onsDariLotCent(x.lot)) * 100, 2) })) }),
      disclaimer: 'Ini bukan saran investasi, harap lakukan riset sendiri.',
    };
  }

  /* Ruang Pantau Muse (14 Des 22.14 WIB, kata Restu): ringkasan
     HANYA-BACA untuk ditarik Muse dari web ini, supaya Muse bisa
     menonton/meneliti bot sendiri tanpa tangkapan layar Restu.
     Bukan laporan penuh: arsip/riwayat utuh tidak ikut. Pintunya
     di server.js (/api/pantau, token env, GET saja). */
  function laporanPantau(now) {
    now = now || Date.now();
    const L = laporan(now);
    const ringkasPosisiJalan = (p) => ({ id: p.id, tf: p.tf, sisi: p.sisi, lot: p.lotCent,
      entry: bulat(p.entry, 2), sl: bulat(p.sl, 2), slAwal: bulat(p.slAwal != null ? p.slAwal : p.sl, 2),
      tp: bulat(p.tp, 2), trailingAktif: !!p.trailingAktif, trailingGeser: p.trailingGeser || 0,
      profitTerkunci: p.profitTerkunci != null ? bulat(p.profitTerkunci, 4) : null,
      pnlJalan: p.pnlJalan != null ? bulat(p.pnlJalan, 4) : (p.pnl != null ? bulat(p.pnl, 4) : null),
      bukaWib: p.bukaWib || null, jenisZona: p.jenisZona || null, metode: p.metode || 'momentum',
      bayanganSupply: p.bayanganSupply || null,
      bayanganKandidatEa: p.bayanganKandidatEa || null,
      tpTembokPotong: p.tpTembokPotong || null, sweepLawan: p.sweepLawan || null,
      tpBergerakPenuh: p.tpBergerakPenuh || null, tpGeser: p.tpGeser || 0,
      slMenyusut: p.slMenyusut || null,
      newsHajar: p.newsHajar || null,
      analisisSingkat: p.analisisSingkat || null });
    /* AUDIT PENUH 14 Des 22.48 WIB (teguran Restu: data dari awal
       $100 wajib bisa ditarik): jurnal tertutup UTUH ikut pantau,
       bukan 8 terakhir saja. Hanya-baca, token tetap pintunya. */
    const ringkasTertutup = (p) => ({
      id: p.id, tf: p.tf, sisi: p.sisi, lot: p.lotCent, entry: bulat(p.entry, 2),
      sl: bulat(p.sl, 2), slAwal: bulat(p.slAwal != null ? p.slAwal : p.sl, 2),
      tp: bulat(p.tp, 2), jarakSl: p.jarakSl != null ? bulat(p.jarakSl, 3) : null,
      jarakTp: p.jarakTp != null ? bulat(p.jarakTp, 3) : null,
      hargaKeluar: bulat(p.hargaKeluar, 2), sebabTutup: p.sebabTutup,
      sebabTutupRinci: p.sebabTutupRinci || null, pnl: bulat(p.pnl, 4),
      pnlKotorHarga: p.pnlKotorHarga != null ? bulat(p.pnlKotorHarga, 4) : null,
      r: p.r != null ? bulat(p.r, 3) : null, risikoDolar: p.risikoDolar != null ? bulat(p.risikoDolar, 4) : null,
      bukaAt: p.bukaAt || null, tutupAt: p.tutupAt || null,
      bukaWib: p.bukaWib || null, tutupWib: p.tutupWib || null, lamaMs: p.lamaMs != null ? p.lamaMs : null,
      ekuitasSaatBuka: p.ekuitasSaatBuka != null ? bulat(p.ekuitasSaatBuka, 4) : null,
      trailingAktif: !!p.trailingAktif, trailingGeser: p.trailingGeser || 0,
      profitTerkunci: p.profitTerkunci != null ? bulat(p.profitTerkunci, 4) : null,
      mfeJarak: p.mfeJarak != null ? bulat(p.mfeJarak, 3) : null,
      maeJarak: p.maeJarak != null ? bulat(p.maeJarak, 3) : null,
      biayaSpread: p.biayaSpread != null ? bulat(p.biayaSpread, 4) : null,
      biayaSelisih: p.biayaSelisih != null ? bulat(p.biayaSelisih, 4) : null,
      biayaKomisi: p.biayaKomisi != null ? bulat(p.biayaKomisi, 4) : null,
      spreadEntry: p.spreadEntry != null ? bulat(p.spreadEntry, 3) : null,
      spreadKeluar: p.spreadKeluar != null ? bulat(p.spreadKeluar, 3) : null,
      peranEntry: p.peranEntry || null, jenisZona: p.jenisZona || null, metode: p.metode || 'momentum',
      bayanganH1: p.bayanganH1 || null, bayanganSesiKalender: p.bayanganSesiKalender || null,
      bayanganZona: p.bayanganZona || null, bayanganCandle: p.bayanganCandle || null,
      bayanganSupply: p.bayanganSupply || null, bayanganKandidatEa: p.bayanganKandidatEa || null,
      tpTembokPotong: p.tpTembokPotong || null, sweepLawan: p.sweepLawan || null,
      tpBergerakPenuh: p.tpBergerakPenuh || null, tpGeser: p.tpGeser || 0,
      slMenyusut: p.slMenyusut || null,
      newsHajar: p.newsHajar || null,
      tutupTerakhirSebelumBuka: p.tutupTerakhirSebelumBuka || null,
      analisisSingkat: p.analisisSingkat || null });
    const tertutupSemua = state.tertutup.map(ringkasTertutup);
    const tertutupTerakhir = tertutupSemua.slice(-8).reverse();
    const analisisTerakhir = (L.posisiJalan.length && L.posisiJalan[L.posisiJalan.length - 1].analisisSingkat)
      || (tertutupTerakhir.length && tertutupTerakhir[0].analisisSingkat) || null;
    /* LABEL GERBANG DI PANTAU (audit lanjutan 15 Des 13.13 WIB):
       audit konfirmasi demand 12.59 menjanjikan gerbang dinilai dari
       sinyal tertahan berlabel, tetapi field gerbang tidak ikut
       laporanPantau sehingga snapshot Ruang Pantau buta label.
       Sekarang status gerbang aktif + sinyal tertahan terakhir/
       terbaru (label, alasan utuh, waktu) + bayangan long-di-supply
       ikut terkirim. Rute /api/pantau tetap token-gated di
       server.js, tamu tidak melihat apa pun; logika entry tidak
       diubah bagian ini. */
    const labelDariSebab = (sebab) => String(sebab || '').split(' — ')[0].split(':')[0].slice(0, 80);
    const ringkasSinyalPantau = (x) => ({ at: x.at || null, jamWib: x.jamWib || (x.at ? jamWib(x.at) : null),
      tf: x.tf || null, sisi: x.sisi || null, hasil: x.hasil || null,
      label: labelDariSebab(x.sebab), alasan: x.sebab || null,
      entry: x.entry != null ? x.entry : null, sl: x.sl != null ? x.sl : null,
      tp: x.tp != null ? x.tp : null, metode: x.metode || null,
      bayanganSupply: x.bayanganSupply || null,
      bayanganKandidatEa: x.bayanganKandidatEa || null });
    const sinyalSemua = Array.isArray(state.sinyal) ? state.sinyal : [];
    const tertahanSemua = sinyalSemua.filter((x) => x
      && (x.hasil === 'ditahan' || /^ditahan /.test(String(x.sebab || ''))));
    const hitungPerLabel = {};
    tertahanSemua.forEach((x) => { const k = labelDariSebab(x.sebab);
      hitungPerLabel[k] = (hitungPerLabel[k] || 0) + 1; });
    const bayanganSupplySemua = sinyalSemua.filter((x) => x && x.bayanganSupply);
    const gerbangPantau = {
      aktif: potretParameterModel().gerbang,
      catatan: 'Label gerbang + sinyal tertahan berlabel untuk audit streaming; hanya lewat /api/pantau token-gated, bukan untuk tamu. Gerbang dinilai dari tertahanTerbaru: dicabut bila tertahan mayoritas akan menang.',
      jumlahSinyal: sinyalSemua.length,
      jumlahTertahan: tertahanSemua.length,
      hitungPerLabel,
      tertahanTerakhir: tertahanSemua.length
        ? ringkasSinyalPantau(tertahanSemua[tertahanSemua.length - 1]) : null,
      tertahanTerbaru: tertahanSemua.slice(-20).reverse().map(ringkasSinyalPantau),
      bayanganSupply: {
        catatan: 'Cermin long-di-supply BELUM gerbang (uji candle sama 15 Des 13.13 ditolak: M1 n0, M5 n2 keduanya menang). Dicatat berlabel saja supaya audit berikut punya data; entry tidak ditahan oleh bayangan ini.',
        jumlah: bayanganSupplySemua.length,
        akanDitahanKandidat: bayanganSupplySemua.filter((x) => x.bayanganSupply.akanDitahanKandidat).length,
        lolosKandidat: bayanganSupplySemua.filter((x) => !x.bayanganSupply.akanDitahanKandidat).length,
        terakhir: bayanganSupplySemua.length
          ? ringkasSinyalPantau(bayanganSupplySemua[bayanganSupplySemua.length - 1]) : null,
        terbaru: bayanganSupplySemua.slice(-10).reverse().map(ringkasSinyalPantau),
      },
      bayanganKandidatEa: (() => {
        /* Rapor bayangan kandidat EA (audit 15 Des 13.49): hitungan
           sinyal berlabel + hasil posisi tertutup per label, supaya
           audit berikut menilai ide kandidat dari jurnal nyata.
           Bukan gerbang; entry tidak ditahan bayangan ini. */
        const berlabel = sinyalSemua.filter((x) => x && x.bayanganKandidatEa);
        const kunci = ['bodyRangeKuat', 'tumpukanEmaRsi', 'wickPenolakan', 'jarakEntryCukup'];
        const perLabel = {};
        kunci.forEach((k) => {
          const ya = state.tertutup.filter((p) => p.bayanganKandidatEa
            && p.bayanganKandidatEa.label && p.bayanganKandidatEa.label[k] === true);
          const tidak = state.tertutup.filter((p) => p.bayanganKandidatEa
            && p.bayanganKandidatEa.label && p.bayanganKandidatEa.label[k] === false);
          const ring = (d) => ({ n: d.length,
            menang: d.filter((p) => p.pnl > 0).length,
            pnl: bulat(d.reduce((s, p) => s + (p.pnl || 0), 0), 2) });
          perLabel[k] = { sinyalYa: berlabel.filter((x) => x.bayanganKandidatEa.label
              && x.bayanganKandidatEa.label[k] === true).length,
            tertutupYa: ring(ya), tertutupTidak: ring(tidak) };
        });
        return { catatan: 'Bayangan 4 ide kandidat EA (audit 15 Des 13.49); tumpukan EMA20/50+RSI50 NAIK JADI GERBANG momentum 15 Des 16.22 (searah n10 +$9,85 vs tidak n15 -$26,81), 3 label lain tetap bayangan: body/range>=0,5 + tumpukan EMA20/50+RSI50 (XAUUSD Bot Apache-2.0), wick penolakan >1,5x body (Golden Structure MIT), jarak entry >=0,5xATR (YANSTD MIT). Uji candle M1+M5 dua jalur tidak ada yang konsisten jadi gerbang; dinilai dari rapor ini di audit berikut.',
          jumlahSinyalBerlabel: berlabel.length, perLabel,
          terakhir: berlabel.length
            ? ringkasSinyalPantau(berlabel[berlabel.length - 1]) : null };
      })(),
      newsHajarPpi: (() => {
        const berlabelTertutup = state.tertutup.filter((x) => x && x.newsHajar);
        const berlabelJalan = state.posisi.filter((x) => x && x.newsHajar);
        return { label: NEWS_HAJAR_PPI.label, jendelaWib: NEWS_HAJAR_PPI.jendelaWib,
          rilisWib: NEWS_HAJAR_PPI.rilisWib, aktifSekarang: hajarPpiAktif(now),
          catatan: 'Pengecualian gerbang berita HANYA PPI 15 Des 2026 20.00-20.45 WIB atas ketukan Restu 15.52 WIB, uji kertas satu malam berlabel; di luar jendela/news lain gerbang 30/15 tetap dan otomatis kembali. Pagar spread panik/ujung kumulatif/maks 3 posisi/SL cap $3/trailing $0,50/lot 2 tetap; tidak memaksa entry tanpa sinyal.',
          entryBerlabelJalan: berlabelJalan.length,
          tertutupBerlabel: berlabelTertutup.length,
          menangBerlabel: berlabelTertutup.filter((x) => x.pnl > 0).length,
          pnlBerlabel: bulat(berlabelTertutup.reduce((s2, x) => s2 + (x.pnl || 0), 0), 2) };
      })(),
      tpBergerakPenuh: (() => {
        const berlabelTertutup = state.tertutup.filter((x) => x && x.tpBergerakPenuh);
        const berlabelJalan = state.posisi.filter((x) => x && x.tpBergerakPenuh);
        return { label: 'tp-bergerak-penuh', capJarak: TP_GESER_CAP, capPoin: TP_GESER_CAP * 100,
          tpGeserDepan: TP_GESER_DEPAN, tpGeserSisa: TP_GESER_SISA,
          catatan: 'Perintah Restu 15 Des 16.05 WIB: TP utama bergerak penuh cap jarak entry+/-$100 (10.000 poin; setara profit maks 100 UTC=$1 di lot 0,01 cent), menggantikan cap $8. TP potong tembok/sweep-lawan tidak dilebarkan. Simulasi replay jurnal M1+M5 dua jalur identik cap lama, TP praktis tidak pernah kena intraday, yang menutup trailing/SL.',
          entryBerlabelJalan: berlabelJalan.length,
          tertutupBerlabel: berlabelTertutup.length,
          menangBerlabel: berlabelTertutup.filter((x) => x.pnl > 0).length,
          tpKenaBerlabel: berlabelTertutup.filter((x) => x.sebabTutup === 'TP').length,
          pnlBerlabel: bulat(berlabelTertutup.reduce((s2, x) => s2 + (x.pnl || 0), 0), 2) };
      })(),
      slMenyusut: (() => {
        const berlabel = state.tertutup.filter((x) => x && x.slMenyusut);
        const aktif = berlabel.filter((x) => x.slMenyusut.aktif);
        const kena = berlabel.filter((x) => x.slMenyusut.kenaAt != null);
        const jalan = state.posisi.filter((x) => x && x.slMenyusut);
        return { label: 'sl-menyusut', varian: 'break-even-cepat', ambangMfe: SL_MENYUSUT_AMBANG_MFE,
          catatan: 'BAYANGAN celah Restu 15 Des 16.26 WIB: MFE>=$0,30 SL bayangan naik entry+/-0,05 bertahan, trailing $0,50 ambil alih bila terbang; SL nyata TIDAK diubah karena replay jurnal M1+M5 dua jalur varian ini terbaik tetapi tidak konsisten dan trailing longgar memburuk total 4/4 sel. Patokan Restu 16.27: total profit + rata menang. Dinilai dari deltaPnlBayangan; naik nyata hanya bila delta konsisten positif data segar.',
          jalanBerlabel: jalan.length,
          jalanAktif: jalan.filter((x) => x.slMenyusut.aktif).length,
          tertutupBerlabel: berlabel.length,
          pernahAktif: aktif.length,
          kenaBayangan: kena.length,
          tidakPernahHijau: berlabel.filter((x) => x.slMenyusut.status === 'tidak-pernah-hijau').length,
          trailingAmbilAlih: berlabel.filter((x) => x.slMenyusut.status === 'trailing-ambil-alih').length,
          deltaPnlBayangan: bulat(berlabel.reduce((s2, x) => s2 + (x.slMenyusut.deltaPnl || 0), 0), 2),
          deltaPnlBayanganUtc: bulat(berlabel.reduce((s2, x) => s2 + (x.slMenyusut.deltaPnl || 0), 0) * 0.5, 2) };
      })(),
      multiMetode: (() => {
        const nama = ['momentum', 'balik-engulfing', 'zona-pantulan', 'wpr-ao', 'sweep-lawan'];
        const perMetode = {};
        nama.forEach((m) => {
          const d = state.tertutup.filter((p) => (p.metode || 'momentum') === m);
          perMetode[m] = { sinyal: sinyalSemua.filter((x) => x && x.metode === m).length,
            tertutup: d.length, menang: d.filter((p) => p.pnl > 0).length,
            pnl: bulat(d.reduce((s, p) => s + (p.pnl || 0), 0), 2),
            jalan: state.posisi.filter((p) => (p.metode || 'momentum') === m).length };
        });
        return { catatan: 'Brutal multi-metode paralel sejak 15 Des 13.57 WIB (kata Restu): momentum + balik-engulfing>=0,80 + zona-pantulan + WPR/AO dinilai tiap tick, exit sama trailing aktif $0,50/jarak $0,50 semua metode sejak 15 Des 14.46 WIB (perintah Restu, simulasi M1 memburuk M5 campuran, uji kertas berlabel). Simulasi candle M1+M5 dua jalur membaik 4/4 sel vs momentum saja; TP cepat $1 ditolak angka. Dinilai per metode dari rapor ini, jalur yang membunuh dicabut.',
          perMetode };
      })(),
    };
    return { ok: true, sekarang: now, kertas: true,
      tick: L.tick, hidup: L.hidup, status: L.status,
      pasar: { status: L.pasarDanKesegaran.status, umurTickMs: L.pasarDanKesegaran.umurTickMs,
        tickSegarBukti: L.pasarDanKesegaran.tickSegarBukti },
      saldo: { modalAwal: L.modalAwal, target: L.target, ekuitas: L.ekuitas,
        puncakEkuitas: L.puncakEkuitas, drawdownTerbesar: L.drawdownTerbesar,
        kemajuanPersen: L.kemajuanPersen },
      /* BAYANGAN SKALA AKUN NYATA (pertanyaan Restu 15 Des 16.08 WIB
         "Apa perlu kita ubah skalanya di uji bot skarang lot nya"):
         lot kertas TIDAK diubah (tetap 2, perbandingan putaran utuh);
         hasil putaran berjalan dikonversi bayangan setara lot 0,01
         cent: lot 2 kertas = 200x skala, PnL $1 kertas = 0,5 UTC
         nyata (gerak $1 di 0,01 lot = 1 UTC; di lot 2 = $2).
         Entry/logika tidak diubah bayangan ini. */
      bayanganSkalaNyata: (() => {
        const menang = state.tertutup.filter((x) => x.pnl > 0);
        const kalah = state.tertutup.filter((x) => x.pnl < 0);
        const rata = (d) => d.length ? d.reduce((a, x) => a + x.pnl, 0) / d.length : null;
        const keUtc = (usd) => usd == null ? null : bulat(usd * 0.5, 3);
        return { label: 'bayangan-skala-nyata-001', lotKertas: LOT_DASAR, lotNyataSetara: 0.01,
          faktorSkala: 200, pnlSatuDolarKertasUtc: 0.5,
          catatan: 'Bayangan skala saja: lot bot kertas tetap 2 supaya perbandingan putaran utuh; angka UTC = hasil kertas setara lot 0,01 cent akun nyata (PnL $1 kertas = 0,5 UTC). Entry tidak diubah.',
          modalAwalSetaraUtc: keUtc(L.modalAwal), ekuitasSetaraUtc: keUtc(L.ekuitas),
          pnlBersihSetaraUtc: keUtc(L.statistik.gabungan.pnlBersih),
          tertutup: state.tertutup.length, menang: menang.length, kalah: kalah.length,
          rataMenangSetaraUtc: keUtc(rata(menang)), rataKalahSetaraUtc: keUtc(rata(kalah)),
          risikoSlCapSetaraUtc: bulat((BRUTAL_SL_MAKS + SELISIH_PER_ONS) * 1, 3),
          tpLantaiSetaraUtc: bulat((BRUTAL_TP_MIN - SELISIH_PER_ONS) * 1, 3) };
      })(),
      statistik: L.statistik.gabungan, hariIni: L.hariIni, entryTotal: L.entryTotal,
      posisiJalan: L.posisiJalan.map(ringkasPosisiJalan),
      rencanaBersenjata: L.rencanaBersenjata.length,
      tertutupTerakhir, tertutupSemua, analisisTerakhir,
      zonaBedah: L.zonaBedah, mode5: { lot: L.mode5.lot, slMin: L.mode5.slMin, slMaks: BRUTAL_SL_MAKS, tpMin: L.mode5.tpMin },
      /* Isi ulang otomatis + arsip pembanding ikut pantau audit streaming */
      isiUlangOtomatis: L.isiUlangOtomatis,
      putaran: L.putaran,
      perbandinganMode: L.perbandinganMode,
      arsipRingkas: (state.arsip || []).map((a) => ({ nomor: a.nomor, labelModel: a.labelModel || null,
        logika: a.logika, parameterModel: a.parameterModel || null, modalAwal: a.modalAwal,
        target: a.target, ekuitasAkhir: a.ekuitasAkhir, puncakEkuitas: a.puncakEkuitas != null ? a.puncakEkuitas : null,
        entryTotal: a.entryTotal, tertutup: a.tertutup, menang: a.menang, kalah: a.kalah,
        persenAkurat: a.persenAkurat, pnlBersih: a.pnlBersih, biayaTotal: a.biayaTotal,
        rataMenang: a.rataMenang != null ? a.rataMenang : null, rataKalah: a.rataKalah != null ? a.rataKalah : null,
        selesai: a.selesai, mulaiWib: a.mulaiWib })),
      gerbang: gerbangPantau,
      /* AUDIT TERTAHAN 15 Des 13.12 WIB (celah L955): label gerbang
         tertahan wajib ikut pantau, kalau tidak gerbang baru tidak
         bisa dinilai dari snapshot. Hanya-baca: corong per TF +
         60 sinyal dilewati terakhir utuh (entry/SL/TP + sebab penuh)
         supaya audit bisa menghitung tertahan yang akan menang.
         Gerbang, parameter, dan jalur tick tidak disentuh. */
      corong: JSON.parse(JSON.stringify(state.corong || {})),
      sinyalTertahanTerakhir: (state.sinyal || [])
        .filter((x) => x && x.hasil === 'dilewati').slice(-60)
        .map((x) => ({ at: x.at || null, jamWib: x.jamWib || null,
          tf: x.tf || null, sisi: x.sisi || null,
          jenisRencana: x.jenisRencana || null, hasil: x.hasil,
          entry: x.entry != null ? x.entry : null,
          sl: x.sl != null ? x.sl : null, tp: x.tp != null ? x.tp : null,
          sebab: x.sebab || null })),
      pagarAktif: L.pagarAktif };
  }

  /* ---------- halaman /pemilik (HP dulu; data dari API, semua di-escape) ---------- */
  function halamanPemilik() {
    const isi = `
<a class="kembali" href="/">‹ Kembali ke terminal</a>
<h1>Ruang Pemilik</h1>
<p class="sub">Bot <b>kertas</b> XAU akun <b>cent 1:2000 bukti MT5 Restu</b>, ukuran dasar <b>2 lot Mode 5 brutal lebar</b> — uang bohongan $100 menuju $200, diukur jujur supaya zonanya bisa diperbaiki. Tidak ada perintah ke bursa, MT5, dompet, atau kunci apa pun. <a href="/undangan">Panel undangan ›</a></p>
<div id="isi"><div class="kartu"><p class="kosong">Memuat rapor bot kertas…</p></div></div>
<p class="sub" style="font-size:13px">Ini bukan saran investasi, harap lakukan riset sendiri.</p>
<style>
.bilah{height:16px;border-radius:99px;background:#2C2C2E;border:1px solid #3A3A3C;overflow:hidden;margin:10px 0 6px}
.bilah i{display:block;height:100%;background:linear-gradient(90deg,#8A6D2F,#D6B25E);border-radius:99px;transition:width .6s}
.angka{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:12px 0}
.angka div{background:#000;border:1px solid #2C2C2E;border-radius:14px;padding:12px;min-width:0}
.angka span{display:block;color:#AEAEB2;font-size:11.5px;font-weight:800;letter-spacing:.06em;text-transform:uppercase}
.angka b{display:block;font-size:21px;margin-top:3px;overflow-wrap:anywhere;font-family:'Geist Mono',monospace}
.angka small{display:block;color:#AEAEB2;font-size:12.5px;line-height:1.45;margin-top:2px;overflow-wrap:anywhere}
table{width:100%;border-collapse:collapse;font-size:13.5px}
th,td{padding:8px 6px;border-top:1px solid #2C2C2E;text-align:right;overflow-wrap:anywhere}
th:first-child,td:first-child{text-align:left}th{color:#AEAEB2;font-size:11.5px;letter-spacing:.05em;text-transform:uppercase}
.gulir{overflow-x:auto;-webkit-overflow-scrolling:touch}
.saklar{width:100%;margin-top:14px}
.berhenti{background:#FF453A;color:#fff}.nyala{background:#30D158;color:#000}
.kecil2{color:#AEAEB2;font-size:13px;line-height:1.6}
li{color:#D1D1D6;font-size:14.5px;line-height:1.65;margin:0 0 8px}
ul{padding-left:20px;margin:8px 0}
/* Panel lipat pola RAK 23 halaman lain (11 Des 2026, Restu: ruangannya
   panjang banget). Tertutup hanya tampilan; hitungan tetap segar tiap
   muat, mesin bot tidak disentuh. Tombol 48px nyaman jempol. */
.ekuitas-besar{font-family:'Geist Mono',monospace;font-size:38px;font-weight:800;letter-spacing:-.02em;line-height:1.1;margin:4px 0 0}
.ekuitas-besar small{font-size:14px;color:#AEAEB2;font-family:Geist,system-ui,sans-serif;font-weight:600;letter-spacing:0}
.lipat-bar{display:flex;align-items:center;gap:10px;margin-top:9px}
.lipat-hitung{font-family:'Geist Mono',monospace;font-variant-numeric:tabular-nums;font-size:11.5px;font-weight:700;letter-spacing:.04em;color:#AEAEB2;border:1px solid #3A3A3C;background:#2C2C2E;border-radius:6px;padding:5px 9px;white-space:nowrap;min-width:0;overflow:hidden;text-overflow:ellipsis}
.lipat-bar .jarak{flex:1}
.lipat-tombol{display:inline-flex;align-items:center;gap:6px;min-height:48px;padding:8px 18px;border-radius:10px;border:1px solid #3A3A3C;background:#2C2C2E;color:#FFFFFF;cursor:pointer;font-size:14px;font-weight:800;letter-spacing:.02em;flex:0 0 auto}
.lipat-tombol:hover{border-color:#B0A0C0}
.lipat-tombol:active{transform:scale(.97)}
.lipat-tombol:focus-visible{outline:2px solid #B0A0C0;outline-offset:2px}
.lipat-tombol .lipat-panah{display:inline-block;transition:transform .18s ease;font-size:11px;color:#AEAEB2}
.kartu.lipat-tertutup{padding:15px 18px}
.kartu.lipat-tertutup .lipat-panah{transform:rotate(180deg)}
.kartu.lipat-tertutup .lipat-isi{display:none}
.lipat-isi{margin-top:10px}
@media(prefers-reduced-motion:reduce){.lipat-tombol:active{transform:none}.lipat-tombol .lipat-panah{transition:none}}
/* Tabel laporan detail: kolom sebanyak datanya, gulir mendatar di HP,
   angka Geist Mono tabular supaya kolomnya lurus. */
.tabel-gulir{overflow-x:auto;-webkit-overflow-scrolling:touch;border:1px solid #2C2C2E;border-radius:12px;background:#000}
table.detail{width:max-content;min-width:100%;font-size:13px;font-family:'Geist Mono',monospace;font-variant-numeric:tabular-nums}
table.detail th,table.detail td{white-space:nowrap;padding:9px 10px;border-top:1px solid #2C2C2E}
table.detail thead th{border-top:0;background:#2C2C2E;color:#D1D1D6;font-family:Geist,system-ui,sans-serif}
table.detail tbody tr:nth-child(even){background:rgba(255,255,255,.03)}
.geser{color:#AEAEB2;font-size:12.5px;margin:0 0 8px}
.bukti{background:#000;border:1px solid #3A3A3C;border-left:3px solid #D6B25E;border-radius:10px;padding:10px 12px;margin-top:8px;font-size:13px;line-height:1.65;color:#D1D1D6;overflow-wrap:anywhere}
.bukti b{color:#fff}
/* Angka PnL kanan tidak boleh terjepit tegak oleh kotak bukti */
.baris>div{min-width:0;flex:1}
.baris>b{flex:0 0 auto;text-align:right;font-family:'Geist Mono',monospace;white-space:nowrap}
/* Lebar seperti halaman utama/menu RAK 16c (11 Des 2026, Restu: masih
   panjang, kolom sempit di tengah). Tepi sama .app (10px HP, 14px
   lebar), maks 1180px; HP satu kolom besar, >=760 dua kolom, >=1200
   tiga kolom (panel +-380px, tidak sempit). Kartu atas, grafik, posisi
   jalan, dan tabel lebar tetap sebaris penuh. */
body{padding-left:10px;padding-right:10px}
main{max-width:1180px}
#isi{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;align-items:start}
#isi>.kartu,#isi>.awas,#isi>.galat{margin:0;min-width:0}
#isi>.awas,#isi>.galat,#isi>.kartu:not(.bisa-lipat),#isi>.sebaris{grid-column:1/-1}
@media(min-width:760px){
 body{padding-left:14px;padding-right:14px}
 #isi{grid-template-columns:repeat(2,minmax(0,1fr))}
 #isi>.kartu:not(.bisa-lipat) .angka{grid-template-columns:repeat(4,minmax(0,1fr))}
}
@media(min-width:1200px){#isi{grid-template-columns:repeat(3,minmax(0,1fr))}}
.grafik-kepala{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px}
.grafik-kepala h2{margin:0;flex:1;min-width:140px}
.tf-tombol{min-height:48px;padding:8px 20px;border-radius:10px;border:1px solid #3A3A3C;background:#2C2C2E;color:#AEAEB2;font-size:15px;font-weight:800;cursor:pointer}
.tf-tombol.aktif{background:#30D158;border-color:#30D158;color:#000}
.tf-tombol:focus-visible{outline:2px solid #B0A0C0;outline-offset:2px}
#grafik-bot{display:block;width:100%;height:440px;background:#000;border:1px solid #2C2C2E;border-radius:12px;touch-action:none;cursor:grab}
/* 14 Des 19.45 Restu: hitung mundur tutup candle di pojok grafik.
   Kapsul kecil pojok kanan atas AREA PLOT (right 106 = talang sumbu
   98 + 8, label ASK/SPREAD/BID tidak tertutup), pointer-events none
   supaya seret/cubit grafik tetap utuh. */
.grafik-bungkus{position:relative}
.hitung-mundur-candle{position:absolute;top:8px;right:106px;z-index:3;pointer-events:none;display:inline-flex;align-items:baseline;gap:5px;padding:4px 9px;border-radius:999px;border:1px solid rgba(255,255,255,.28);background:rgba(0,0,0,.72);white-space:nowrap}
.hitung-mundur-candle .hm-tf{color:#30D158;font-size:9.5px;font-weight:900;letter-spacing:.12em}
.hitung-mundur-candle b{font-family:'Geist Mono',monospace;font-size:13px;font-weight:800;color:#fff;font-variant-numeric:tabular-nums;min-width:42px;text-align:center}
.hitung-mundur-candle.hm-akhir{border-color:rgba(214,178,94,.95)}
.hitung-mundur-candle.hm-akhir b{color:#D6B25E}
.grafik-alat{display:flex;gap:8px;flex-wrap:wrap;width:100%}.grafik-alat button[data-grafik-zoom="mengambang"]{flex:1 1 100%;background:#0B7A43;border-color:#30D158}.grafik-alat button{flex:1;min-width:56px;min-height:48px;padding:8px 12px;border-radius:10px;border:1px solid #3A3A3C;background:#2C2C2E;color:#fff;font-size:15px;font-weight:800;cursor:pointer;touch-action:manipulation}.grafik-alat button.aktif{background:#30D158;border-color:#30D158;color:#000}
@media(min-width:760px){#grafik-bot{height:540px}}
/* 14 Des 21.31 Restu: zoom mengambang — chart besar hampir sepenuh
   layar HP, hanya chart + timeframe + hitung mundur + keterangan
   candle; bacaan luar chart tertutup di belakang. Bacaan DI DALAM
   chart (zona, S/R otomatis, entry/TP/SL, BID/ASK/SPREAD) ikut
   karena canvas overlay digambar fungsi yang sama. */
#zoom-mengambang{position:fixed;inset:0;z-index:9999;background:#000;display:none;flex-direction:column;padding:calc(8px + env(safe-area-inset-top)) calc(8px + env(safe-area-inset-right)) calc(8px + env(safe-area-inset-bottom)) calc(8px + env(safe-area-inset-left))}
#zoom-mengambang.buka{display:flex}
#zoom-mengambang .zm-kepala{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:8px}
#zoom-mengambang .zm-kepala .tf-tombol{flex:1;min-width:48px;min-height:48px;padding:8px 6px}
#zoom-mengambang .zm-alat{display:flex;gap:8px;width:100%}
#zoom-mengambang .zm-alat button{flex:1;min-height:48px;border-radius:10px;border:1px solid #3A3A3C;background:#2C2C2E;color:#fff;font-size:15px;font-weight:800;cursor:pointer;touch-action:manipulation}
#zoom-mengambang .zm-tutup{flex:0 0 auto!important;min-width:96px;background:#FF453A!important;border-color:#FF453A!important;color:#fff!important}
#zoom-mengambang .zm-bungkus{position:relative;flex:1;min-height:0}
#grafik-bot-zoom{display:block;width:100%;height:100%;background:#000;border:1px solid #2C2C2E;border-radius:12px;touch-action:none;cursor:grab}
#zoom-mengambang .zm-ket{color:#AEAEB2;font-size:12.5px;margin:6px 0 0;max-height:44px;overflow:hidden}
.tf-baris{display:flex;gap:8px;flex-wrap:wrap;width:100%}
.tf-baris .tf-tombol{flex:1;min-width:56px;min-height:52px;font-size:16px}
.legenda{display:flex;gap:14px;flex-wrap:wrap;color:#AEAEB2;font-size:12.5px;margin-top:8px}
.legenda i{display:inline-block;width:14px;height:10px;border-radius:3px;margin-right:5px;vertical-align:-1px}
/* RAK 28f: baris hidup secepat tick (angka tabular supaya tidak menari) */
.hidup-ekuitas{font-family:'Geist Mono',monospace;font-variant-numeric:tabular-nums;font-size:15.5px;line-height:1.55;margin:6px 0 0;overflow-wrap:anywhere}
.hidup-ekuitas small{display:block;color:#AEAEB2;font-family:Geist,system-ui,sans-serif;font-size:12.5px}
#hidup-tick{font-variant-numeric:tabular-nums}
.hidup-putus{color:#FF453A;font-weight:800}
</style>
<script>
(function(){
'use strict';
var el=document.getElementById('isi'), data=null, sibuk=false;
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function n(x,d){return x==null||!isFinite(x)?'—':Number(x).toFixed(d==null?2:d).replace('.',',');}
function u(x,d){return x==null||!isFinite(x)?'—':(x<0?'−$':'$')+n(Math.abs(x),d==null?2:d);}
function tanda(x,d){return x==null||!isFinite(x)?'—':(x>0?'+':'')+n(x,d==null?2:d);}
function warna(x){return x>0?'hijau':x<0?'merah':'';}
function lama(ms){if(ms==null)return '—';var m=Math.floor(ms/60000);if(m<60)return m+' menit';var j=Math.floor(m/60);if(j<48)return j+' jam '+(m%60)+' mnt';return Math.floor(j/24)+' hari '+(j%24)+' jam';}
function kotak(label,nilai,kecil,cls){return '<div><span>'+esc(label)+'</span><b class="'+(cls||'')+'">'+nilai+'</b>'+(kecil?'<small>'+kecil+'</small>':'')+'</div>';}
function kartu(judul,isi){return '<section class="kartu"><h2>'+esc(judul)+'</h2>'+isi+'</section>';}

/* Pilihan lipat diingat di HP ini saja; bawaan hanya untuk panel yang
   belum pernah diketuk. Render ulang tiap 10 detik membaca pilihan yang
   sama, jadi panel tidak membuka/menutup sendiri. */
var LIPAT_KUNCI='rgj-pemilik-lipat-v1', lipatPilihan={};
try{lipatPilihan=JSON.parse(localStorage.getItem(LIPAT_KUNCI)||'{}')||{};}catch(e){lipatPilihan={};}
function kartuLipat(kunci,hitungan,terbukaBawaan){
 return function(judul,isi){
  var terbuka=Object.prototype.hasOwnProperty.call(lipatPilihan,kunci)?!!lipatPilihan[kunci]:!!terbukaBawaan;
  return '<section class="kartu bisa-lipat'+(terbuka?'':' lipat-tertutup')+(['posisi','harian','tabel-posisi'].indexOf(kunci)>=0?' sebaris':'')+'" data-lipat="'+esc(kunci)+'"><h2>'+esc(judul)+'</h2>'
   +'<div class="lipat-bar"><span class="lipat-hitung">'+esc(hitungan)+'</span><span class="jarak"></span>'
   +'<button type="button" class="lipat-tombol" data-lipat-tombol="'+esc(kunci)+'" aria-expanded="'+terbuka+'" aria-label="'+(terbuka?'Tutup panel ':'Buka panel ')+esc(judul)+'"><span>'+(terbuka?'Tutup':'Buka')+'</span><span class="lipat-panah" aria-hidden="true">▴</span></button></div>'
   +'<div class="lipat-isi">'+isi+'</div></section>';
 };
}
function waktuWib(t){return t==null?'—':new Date(t).toLocaleString('id-ID',{timeZone:'Asia/Jakarta',day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'})+' WIB';}
function jumlah(daftar,k){return daftar.reduce(function(a,p){return a+(p[k]||0);},0);}
/* Bukti data di samping keputusan (Restu: tidak ada tebakan arah — data
   muncul, bot eksekusi). Menampilkan candle tertutup yang memicu, syarat
   persisnya dengan angkanya, tick yang dibayar, zona, ATR, dan spread. */
function buktiPemicu(p){
 var c=p.candlePemicu, long=p.sisi==='long', acuan=p.entryRencana!=null?p.entryRencana:p.entry;
 var candle=c?('<b>Candle '+esc(p.tf)+' tertutup '+waktuWib(c.t)+':</b> O '+n(c.o)+' · H '+n(c.h)+' · L '+n(c.l)+' · C '+n(c.c)
   +'<br>Syarat terpenuhi dari data itu: '+(long?('L '+n(c.l)+' ≤ tepi zona '+n(p.zonaB)+' dan C '+n(c.c)+' > entry rencana '+n(acuan))
     :('H '+n(c.h)+' ≥ tepi zona '+n(p.zonaA)+' dan C '+n(c.c)+' < entry rencana '+n(acuan)))+' ✓')
  :('<b>Candle pemicu '+waktuWib(p.candlePemicuT)+'.</b> OHLC-nya belum dicatat pada posisi lama ini; posisi baru mencatatnya utuh.');
 return '<div class="bukti">'+candle
  +'<br><b>Tick yang dibayar (efektif):</b> bid '+n(p.bidEntry)+' · ask '+n(p.askEntry)+' · spread '+n(p.spreadEntry,3)
  +(p.spreadMentahEntry!=null?(' · biquote mentah '+n(p.spreadMentahEntry,3)+(p.lantaiSpreadDipakai?' · <b>lantai MT5 $0,35 dipakai</b>':' · mentah di atas lantai')):'')+(p.sumberTick?' · '+esc(p.sumberTick):'')
  +'<br><b>Zona terukur:</b> '+esc(p.jenisZona)+' '+n(p.zonaA)+'–'+n(p.zonaB)+' · '+p.sentuhan+' sentuhan · ATR14 '+n(p.atr)+' · RSI14 '+n(p.rsi,1)
  +(p.atr>0&&p.spreadEntry!=null?' · spread efektif '+n(p.spreadEntry/p.atr,3)+'×ATR (pagar 0,15×)':'')
  +'<br>Bukan ramalan arah: rencana hanya bersenjata, entry terjadi sesudah candle tertutup ini benar-benar muncul.</div>';
}
function sel(x,cls){return '<td'+(cls?' class="'+cls+'"':'')+'>'+x+'</td>';}
/* Tabel semua posisi tertutup — setiap kolom yang benar-benar dicatat
   mesin, tidak ada yang dikarang; yang tidak ada ditulis —. */
function tabelPosisi(daftar){
 if(!daftar.length)return '<p class="kosong">Belum ada posisi tertutup. Begitu ada, setiap posisi masuk tabel ini dengan semua kolomnya.</p>';
 var kepala=['#','Buka','Tutup','Lama','Jalur','Sisi','Jenis rencana','Tren','Peran entry','Buku saat buka','Zona','Rentang zona','Sentuhan','Sesi','RSI','ATR','Candle pemicu (O/H/L/C)','Entry rencana','Entry nyata','Bid/Ask entry efektif','Spread entry','Spread mentah entry','Lantai MT5 entry','SL','TP','RR rencana','RR nyata','Jarak SL','Jarak TP','Lot cent','Ons','Margin 1:2000','Nilai posisi','Risiko','Harga keluar','Sebab','Gap dari level','Spread keluar','Spread mentah keluar','Lantai MT5 keluar','PnL kotor harga','Biaya spread','Biaya selisih','Biaya komisi','PnL bersih','R','MFE','MAE','Harga terbaik','Harga terburuk','Ekuitas saat buka','Bayangan sesudah SL'];
 var baris=daftar.map(function(p,i){
  var c=p.candlePemicu;
  return '<tr>'+sel(daftar.length-i)+sel(esc(p.bukaWib||waktuWib(p.bukaAt)))+sel(esc(p.tutupWib||waktuWib(p.tutupAt)))+sel(lama(p.lamaMs))
   +sel(esc(p.tf))+sel((p.sisi==='long'?'▲ long':'▼ short'),p.sisi==='long'?'hijau':'merah')+sel(esc(p.labelJenis||(p.jenisRencana==='jebol-retest'?'jebol-lalu-retest':'retest (warisan)')))+sel(p.utama?'utama':'lawan')+sel(esc(p.labelPeranEntry||(p.peranEntry==='tambahan'?'tambahan searah (zona baru)':p.peranEntry==='lawan-pendek'?'lawan-pendek (hedge scalp)':p.peranEntry==='awal'?'awal':'sebelum 28j (tanpa label peran)')))+sel(p.posisiTerbukaSaatBuka==null?'—':p.posisiTerbukaSaatBuka+' jalan · PnL buku '+u(p.pnlBukuSaatBuka,4))
   +sel(esc(p.jenisZona))+sel(n(p.zonaA)+'–'+n(p.zonaB))+sel(p.sentuhan)+sel(esc(p.sesi))+sel(n(p.rsi,1))+sel(n(p.atr))
   +sel(c?(n(c.o)+' / '+n(c.h)+' / '+n(c.l)+' / '+n(c.c)):'—')
   +sel(n(p.entryRencana))+sel(n(p.entry))+sel(n(p.bidEntry)+' / '+n(p.askEntry))+sel(n(p.spreadEntry,3))
   +sel(p.spreadMentahEntry==null?'—':n(p.spreadMentahEntry,3))+sel(p.lantaiSpreadDipakai==null?'—':p.lantaiSpreadDipakai?'ya':'tidak')
   +sel(n(p.sl))+sel(n(p.tp))+sel('1 : '+n(p.rrRencana))+sel('1 : '+n(p.rrNyata))+sel(n(p.jarakSl))+sel(n(p.jarakTp))
   +sel(p.lotCent==null?'—':n(p.lotCent,2))+sel(n(p.ons,4))+sel(p.margin==null?'—':u(p.margin,4))+sel(u(p.nilaiPosisi))+sel(u(p.risikoDolar,4))
   +sel(n(p.hargaKeluar))+sel(esc(p.sebabTutup))+sel(p.gapDariLevel==null?'—':n(p.gapDariLevel,3))+sel(n(p.spreadKeluar,3))
   +sel(p.spreadMentahKeluar==null?'—':n(p.spreadMentahKeluar,3))+sel(p.lantaiSpreadKeluar==null?'—':p.lantaiSpreadKeluar?'ya':'tidak')
   +sel(u(p.pnlKotorHarga,4))+sel(u(p.biayaSpread,4))+sel(u(p.biayaSelisih,4))+sel(u(p.biayaKomisi,4))
   +sel(u(p.pnl,4),warna(p.pnl))+sel(tanda(p.r,3)+'R',warna(p.r))
   +sel(n(p.mfeJarak))+sel(n(p.maeJarak))+sel(n(p.hargaTerbaik))+sel(n(p.hargaTerburuk))+sel(u(p.ekuitasSaatBuka,4))
   +sel(p.bayanganTpAt?'TP kemudian tersentuh':p.bayanganAktif?'masih dipantau':p.sebabTutup==='SL'?'TP tidak tersentuh':'—')+'</tr>';
 }).join('');
 return '<p class="geser">'+daftar.length+' posisi · '+kepala.length+' kolom · geser tabel ke samping untuk semua kolom. Terbaru di atas.</p>'
  +'<div class="tabel-gulir"><table class="detail"><thead><tr>'+kepala.map(function(k){return '<th>'+k+'</th>';}).join('')+'</tr></thead><tbody>'+baris+'</tbody></table></div>'
  +'<p class="kecil2">Lot nyata per posisi (mode ketiga dasar 0,50 lot cent = 0,5 ons; mode sebelumnya 0,10; 1 lot cent = 1 ons terbukti riwayat MT5 Restu); fee 0%, spread efektif = maks(biquote mentah, lantai $0,35), selisih perkiraan di panel asumsi. Kolom — berarti memang tidak dicatat pada posisi itu (mis. putaran lama), bukan nol.</p>';
}
function tabelHarian(d){
 var daftar=d.laporanHarian||[];
 if(!daftar.length)return '<p class="kosong">Belum ada hari dengan entry. Ringkasan harian WIB muncul begitu bot pertama kali masuk.</p>';
 var kepala=['Tanggal (WIB)','Entry','Tertutup','M1/M5 tertutup','Menang','Kalah','Impas','Akurat','Total R','Rata-rata R','Profit factor','PnL bersih','Biaya spread','Biaya selisih','Biaya komisi','Ekuitas akhir hari'];
 return '<p class="geser">'+daftar.length+' hari · geser ke samping. Entry dari jam buka, hasil dari jam tutup.</p>'
  +'<div class="tabel-gulir"><table class="detail"><thead><tr>'+kepala.map(function(k){return '<th>'+k+'</th>';}).join('')+'</tr></thead><tbody>'
  +daftar.map(function(g){return '<tr>'+sel(esc(g.tanggal))+sel(g.entry)+sel(g.n)+sel(g.entryM1+' / '+g.entryM5)
   +sel(g.menang)+sel(g.kalah)+sel(g.impas)+sel(g.persenAkurat==null?'—':n(g.persenAkurat,1)+'%')
   +sel(tanda(g.totalR,3)+'R',warna(g.totalR))+sel(g.rataR==null?'—':tanda(g.rataR,3)+'R',warna(g.rataR))
   +sel(g.profitFactor==null?'—':n(g.profitFactor,3))+sel(u(g.pnlBersih,4),warna(g.pnlBersih))
   +sel(u(g.biayaSpread,4))+sel(u(g.biayaSelisih,4))+sel(u(g.biayaKomisi,4))+sel(u(g.ekuitasAkhirHari,4))+'</tr>';}).join('')
  +'</tbody></table></div>';
}
/* Ringkasan total gabungan vs jalur — satu tabel, angka yang sama dengan
   statistik server; biaya per jalur dijumlah dari tabel posisi utuh. */
function tabelTotal(d){
 var semua=d.riwayatPosisi||[];
 var kolom=[['Gabungan',d.statistik.gabungan,semua,d.entryTotal],
  ['M1',d.statistik.perJalur.M1,semua.filter(function(p){return p.tf==='M1';}),d.entryPerJalur.M1],
  ['M5',d.statistik.perJalur.M5,semua.filter(function(p){return p.tf==='M5';}),d.entryPerJalur.M5]];
 var metrik=[
  ['Entry total',function(k){return k[3];}],
  ['Posisi tertutup',function(k){return k[1].n;}],
  ['Menang / kalah / impas',function(k){return k[1].menang+' / '+k[1].kalah+' / '+k[1].impas;}],
  ['Akurat',function(k){return k[1].persenAkurat==null?'—':n(k[1].persenAkurat,1)+'%';}],
  ['Total R',function(k){return tanda(k[1].totalR,3)+'R';}],
  ['Rata-rata R',function(k){return k[1].rataR==null?'—':tanda(k[1].rataR,3)+'R';}],
  ['Profit factor',function(k){return k[1].profitFactor==null?'—':n(k[1].profitFactor,3);}],
  ['PnL bersih',function(k){return u(k[1].pnlBersih,4);}],
  ['Biaya spread',function(k){return u(jumlah(k[2],'biayaSpread'),4);}],
  ['Biaya selisih (perkiraan)',function(k){return u(jumlah(k[2],'biayaSelisih'),4);}],
  ['Biaya komisi ($0 resmi)',function(k){return u(jumlah(k[2],'biayaKomisi'),4);}],
  ['Rata-rata lama posisi',function(k){return k[2].length?lama(jumlah(k[2],'lamaMs')/k[2].length):'—';}],
  ['Rata-rata spread entry',function(k){return k[2].length?n(jumlah(k[2],'spreadEntry')/k[2].length,3):'—';}],
  ['Sampel',function(k){return k[1].sampelKecil?'kecil (n<20)':'cukup';}]];
 return '<div class="tabel-gulir"><table class="detail"><thead><tr><th>Ukuran</th>'+kolom.map(function(k){return '<th>'+k[0]+'</th>';}).join('')+'</tr></thead><tbody>'
  +metrik.map(function(m){return '<tr><td>'+m[0]+'</td>'+kolom.map(function(k){return sel(m[1](k));}).join('')+'</tr>';}).join('')
  +'</tbody></table></div><p class="kecil2">Modal satu $10 bersama, target $20, puncak ekuitas '+u(d.puncakEkuitas,4)+', drawdown tertutup terbesar '+u(d.drawdownTerbesar,4)+'. Sampel kecil belum bisa divonis.</p>';
}
function corongBaris(nama,c){
 var sebab=Object.keys(c.sebabDilewati||{}).map(function(k){return esc(k)+' ×'+c.sebabDilewati[k];}).join(' · ');
 var perJenis='';
 if(c.perJenis){perJenis=['retest','jebol-retest'].map(function(j){var x=c.perJenis[j]||{};
   return '<br><b>'+(j==='retest'?'Retest zona':'Jebol-lalu-retest')+':</b> dinilai '+(x.dinilai||0)+' → layak '+(x.layak||0)+' → bersenjata '+(x.bersenjata||0)+' → terpicu '+(x.terpicu||0)+' → <b>masuk '+(x.masuk||0)+'</b> · dilewati '+(x.dilewati||0)+' · ditahan '+(x.ditahan||0)+' · kedaluwarsa '+(x.kedaluwarsa||0)+' · gugur '+(x.gugur||0)+((x.mustahilSpread||0)?' · <b>mustahil spread '+(x.mustahilSpread||0)+' tidak dipersenjatai</b>':'');}).join('');}
 return '<div class="baris"><div><b>'+esc(nama)+'</b><small>dinilai '+c.dinilai+' → layak '+c.layak+' → rencana '+c.rencanaDibuat+' → terpicu '+c.terpicu+' → <b>masuk '+c.masuk+'</b> · dilewati '+c.dilewati+' · kedaluwarsa '+c.kedaluwarsa+' · gugur '+c.gugur+((c.mustahilSpread||0)?' · <b>mustahil masuk '+(c.mustahilSpread||0)+' (ATR beku &lt;2,33 vs lantai spread $0,35/0,15 — tidak dipersenjatai, RAK 29c)</b>':'')+perJenis+(sebab?'<br>Sebab dilewati: '+sebab:'')+'</small></div></div>';
}
function analisisKartu(tf,a){
 if(!a)return '<p class="kosong">'+tf+': belum dievaluasi.</p>';
 if(a.galat)return '<div class="baris"><div><b>'+tf+'</b><small>'+esc(a.galat)+'</small></div><span class="lencana mati">DATA KURANG</span></div>';
 function sken(S){
  if(!S.ada)return '<small>'+esc(S.nama)+': '+esc(S.status)+' — '+esc(S.alasanStatus)+'</small>';
  return '<small><b>'+(S.sisi==='long'?'▲ Long':'▼ Short')+(S.utama?' · UTAMA':' · lawan')+'</b> — '+esc(S.status)+'<br>Zona '+esc(S.jenisZona)+' '+n(S.zonaA)+'–'+n(S.zonaB)+' ('+S.sentuhan+' sentuhan) · entry '+n(S.entry)+' · SL '+n(S.sl)+' · TP '+n(S.tp)+' · RR 1 : '+n(S.rr)+'<br>'+esc(S.alasanStatus)+'</small>';
 }
 return '<div class="baris"><div><b>'+tf+' · '+esc(a.struktur)+'</b><small>skor tren '+tanda(a.skor,0)+' · utama '+esc(a.utama)+' · sesi '+esc(a.sesi)+' · tutup terakhir '+n(a.price)+' · ATR14 '+n(a.atr)+' · RSI14 '+n(a.rsi,1)+' · EMA9 '+n(a.e9)+' / EMA21 '+n(a.e21)+' · '+a.jumlah+' candle tertutup'+(a.sumber?' · '+esc(a.sumber):'')+'</small>'
  +(a.gerbangSpread?'<small>'+(a.gerbangSpread.mustahil?'<b class="merah">Tidak ada rencana dipersenjatai dari candle ini:</b> ':'<b>Gerbang spread:</b> ')+esc(a.gerbangSpread.sebab)+'</small>':'')
  +((a.dataDibuang&&(a.dataDibuang.rusak||a.dataDibuang.dobel))?'<small>Data candle dibuang berlabel: rusak '+a.dataDibuang.rusak+' · dobel '+a.dataDibuang.dobel+' · belum tutup '+a.dataDibuang.belumTutup+' (lubang waktu tidak ditambal).</small>':'')
  +sken(a.skenario.long)+sken(a.skenario.short)+'</div></div>';
}
/* Dasar bukti MT5 Restu (11 Des 2026): tiga tangkapan, hitungan
   kontrak, anomali jujur, batas lantai spread. Angka dari server
   (BUKTI_MT5), hitungan model lewat fungsi PnL bot sendiri. */
function isiBuktiMt5(d){
 var b=d.buktiMt5; if(!b)return '<p class="kosong">Bukti belum terkirim server.</p>';
 var baris=b.riwayat.map(function(x){
  return '<tr><td>'+esc(x.sisi)+' '+n(x.lot,2)+'</td><td>'+n(x.dari)+' → '+n(x.ke)+'</td><td>$'+n(x.gerak)+'</td><td>'+n(x.usc)+'</td><td>'+n(x.uscModel)+(x.anomali?' <b class="merah">≠</b>':' ✓')+'</td></tr>';
 }).join('');
 return '<ul>'
  +'<li><b>Bukti 1 · layar akun:</b> '+esc(b.akun)+'.</li>'
  +'<li><b>Bukti 2 · chart XAUUSD M1 '+esc(b.spread.kapan)+':</b> SELL/bid '+n(b.spread.bid)+' · BUY/ask '+n(b.spread.ask)+' = spread <b>nyata $'+n(b.spread.spread)+'</b>, volume terpilih '+n(b.spread.volume,2)+'. Biquote kita saat itu ±'+n(b.spread.biquoteSaatItu)+'. "Spreads from 0.1" itu iklan mulai-dari — bukti layarnya $0,35.</li>'
  +'<li><b>Bukti 3 · riwayat '+esc(b.riwayatTanggal)+' (USC):</b> lima baris buy persis <b>1 USC per $1 gerak</b> pada 0,01 lot, jadi 0,01 lot = 0,01 ons dan <b>1 lot cent = 1 ons TERBUKTI</b> — bukan perkiraan lagi, tidak meleset 100×. Lot 0,01 terbukti dipakai; langkah 0,01 tetap konvensi.</li></ul>'
  +'<div class="tabel-gulir"><table class="detail"><thead><tr><th>Posisi</th><th>Harga</th><th>Gerak</th><th>MT5 (USC)</th><th>Hitungan bot</th></tr></thead><tbody>'+baris+'</tbody></table></div>'
  +'<div class="bukti"><b>Anomali jujur:</b> '+esc(b.anomali)+'</div>'
  +'<p class="kecil2"><b>Lantai spread $0,35 dan batasnya:</b> harga bot tetap tick biquote (kita tidak punya feed PrimeXBT), spread efektif = maks(biquote hidup, $0,35), dilebarkan simetris dari harga tengah. Lantai itu dari <b>satu</b> tangkapan 22.54 WIB sesi New York; spread PrimeXBT sungguhan berubah per sesi dan berita dan tidak kami karang — bisa lebih sempit di jam ramai lain, bisa jauh lebih lebar saat berita. Gerbang 0,15×ATR dan buffer SL/TP memakai spread efektif, jadi M1 butuh ATR ≥2,33 untuk lolos; gerbang tidak dilonggarkan, corong yang menunjukkan berapa yang gugur.</p>';
}
/* Risiko 0,1 lot apa adanya: jalur hidup dari ATR sekarang + contoh
   jarak SL, berapa SL menghabiskan pagar/modal, target dalam gerak. */
/* RAK 28k: rapor kesimpulan floating/timpa, angka server apa adanya. */
function isiKesimpulanFloating(d){
 var k=d.kesimpulanFloating; if(!k)return '';
 function baris(x){return '<div class="baris"><div><b>'+esc(x.nama)+'</b><small>'+x.n+' tertutup · <b>'+x.membantu+' membantu</b> (tutup untung bersih) · <b>'+x.menyakiti+' menyakiti</b> · '+x.impas+' impas · PnL '+u(x.pnlBersih,4)+' · total '+tanda(x.totalR,3)+'R'+(x.rataR==null?'':' · rata-rata '+tanda(x.rataR,3)+'R')+(x.sampelKecil?'<br><b>Sampel kecil (n&lt;20) — catatan, bukan pola.</b>':'')+'</small></div></div>';}
 function akhir(nama,x){return '<div class="baris"><div><b>Berakhir '+nama+'</b><small>'+x.n+' posisi · '+x.adaPemicuLain+' di antaranya <b>sempat ada pemicu lain saat floating</b> (masuk '+x.pemicuMasuk+' · ditahan pagar/urutan '+x.pemicuDitahan+' · dilewati gerbang '+x.pemicuDilewati+')'+(x.tanpaCatatanFloating?' · '+x.tanpaCatatanFloating+' dari sebelum pencatatan floating, tidak ditebak':'')+'</small></div></div>';}
 return '<p><b>Kesimpulan floating &amp; timpa — dicatat saat kejadian, tanpa hindsight</b></p>'
  +'<p class="kecil2">Perjalanan tiap posisi dicatat hidup: MFE/MAE + waktunya, dan tiap pemicu lain yang muncul selama ia floating lengkap dengan PnL jalannya saat itu juga. <b>Timpa searah/lawan hanya pernah dari pemicu data saat itu juga, bukan karena akhirnya TP</b> — TP baru diketahui sesudahnya, jadi "seandainya tadi ditimpa" tidak pernah dihitung sebagai strategi. Sesudah SL, analisis segar boleh entry lagi <b>hanya bila pemicu baru benar-benar muncul</b>; jeda 4 SL beruntun dan pagar harian tetap, tidak ada balas-dendam otomatis.</p>'
  +baris(k.tambahan)+baris(k.lawanPendek)+baris(k.sesudahSl)+akhir('TP',k.tp)+akhir('SL',k.sl)
  +'<p class="kecil2">'+esc(k.catatan)+'</p>';
}
/* RAK 29d: rapor sensitivitas L461 — semua angka + rumus + kalimat
   vonis dari server (sensitivitasL461), halaman hanya menampilkan.
   Yang tidak bisa dihitung tampil berlabel, bukan nol. */
function isiSensitivitas(d){
 var s=d.sensitivitas; if(!s||!s.kini)return '<p class="kosong">Rapor sensitivitas belum tersedia dari server ini.</p>';
 function usc(x){return x==null||!isFinite(x)?'—':(x>0?'+':x<0?'−':'')+n(Math.abs(x),2)+' USC';}
 function berubahTeks(x){
  if(!x.berubah||x.kunci==='asli')return '';
  var b=x.berubah, bagian=[];
  if(b.menang)bagian.push('menang '+(b.menang>0?'+':'−')+Math.abs(b.menang));
  if(b.kalah)bagian.push('kalah '+(b.kalah>0?'+':'−')+Math.abs(b.kalah));
  if(b.impas)bagian.push('impas '+(b.impas>0?'+':'−')+Math.abs(b.impas));
  if(b.menangJadiKalah)bagian.push('<b>'+b.menangJadiKalah+' untung tipis berbalik rugi</b>');
  if(b.menangJadiImpas)bagian.push(b.menangJadiImpas+' menang jadi impas');
  return bagian.length?' ('+bagian.join(' · ')+')':' (menang/kalah tidak berubah)';
 }
 /* Baris kartu, bukan tabel gulir: angka PnL wajib langsung terlihat
    di HP tanpa menggeser (tangkapan uji pertama membuktikan tabel
    detail menyembunyikan angkanya di luar layar 390px). */
 function tabel(p){
  return (p.skenario||[]).map(function(x){
   if(!x.bisa)return '<div class="baris"><div><b>'+esc(x.nama)+'</b><small>'+esc(x.penjelasan)
    +'<br><b class="merah">Tidak bisa dihitung:</b> '+esc(x.sebabTidakBisa)+'.</small></div>'
    +'<b class="merah">—</b></div>';
   return '<div class="baris"><div><b>'+esc(x.nama)+'</b><small>'+esc(x.penjelasan)
    +'<br>ekuitas andaikata <b>'+(x.ekuitasAndaikan==null?'— (modal awal putaran tidak tercatat)':n(x.ekuitasAndaikanUsc,2)+' USC ('+u(x.ekuitasAndaikan,4)+')')+'</b>'
    +' · menang/kalah/impas <b>'+x.menang+' / '+x.kalah+' / '+x.impas+'</b>'+berubahTeks(x)
    +'<br>'+(x.rataR==null?esc(x.rSebab||'R tidak bisa'):'R rata-rata <b>'+tanda(x.rataR,3)+'R</b> · total '+tanda(x.totalR,3)+'R')
    +' · <b class="'+(x.pnlBersih<0?'merah':x.pnlBersih>0?'hijau':'')+'">'+esc(x.arahAngka)+'</b>'
    +(x.vonis!==x.arahAngka?' · '+esc(x.vonis):'')
    +'</small></div><b class="'+warna(x.pnlBersih)+'">'+usc(x.pnlUsc)+'<br><small>'+u(x.pnlBersih,4)+'</small></b></div>';
  }).join('');
 }
 function putaran(p,judul){
  return '<p><b>'+esc(judul)+'</b> <span class="kecil2">'+p.n+' posisi tertutup'
   +(p.sampelKecil?' · <b>sampel kecil (n&lt;'+p.sampelMin+') — catatan, bukan vonis</b>':'')
   +(p.posisiJalanTidakIkut?' · '+p.posisiJalanTidakIkut+' posisi jalan tidak ikut':'')+'</span></p>'
   +(p.model&&p.model!=='cent-2000-mt5'?'<p class="kecil2">Model putaran ini <b>'+esc(p.model)+'</b>: spread dan lot yang dipakai persis yang tercatat model itu (bukan lantai bukti MT5 putaran kini), dan putarannya tidak dicampur dengan putaran lain.</p>':'')
   +'<div class="bukti"><b>Kalimat untuk Restu:</b> '+esc(p.kalimatRestu)+'</div>'+tabel(p);
 }
 var isi='<p class="kecil2">Pelajaran <b>L461 Trenches</b>: kertas $100 jadi $1.152,50 itu lulus, tapi harga masuk 2× harga lahir membaliknya jadi −$2.063,75 — yang membunuh <b>harga masuk yang tak akan pernah didapat nyata</b>. Bot ini masuk di bid/ask biquote dilebarkan lantai $0,35 + selisih eksekusi $0,05/ons <b>perkiraan</b>; harga PrimeXBT sungguhan <b>belum pernah dibayar</b>. Panel ini sengaja membuat rapornya lebih buruk sebelum ada yang percaya angkanya. <b>Pagarnya: bila entry $0,20/ons lebih buruk saja sudah berbalik negatif, belum layak uang nyata apa pun angka kertasnya.</b></p>'
  +putaran(s.kini,'Putaran kini '+s.kini.nomor)
  +'<p class="kecil2"><b>Rumus persis:</b> '+esc(s.kini.rumus)+'</p>'
  +'<div class="bukti"><b>Batas jujur:</b> '+esc(s.kini.catatanJujur)+'</div>';
 if(s.arsip&&s.arsip.length)isi+='<p><b>Putaran lama (arsip)</b></p>'+s.arsip.map(function(a){
   return a.adaRiwayat?putaran(a,'Arsip putaran '+a.nomor)
    :'<div class="baris"><div><b>Arsip putaran '+a.nomor+' — tidak bisa dihitung</b><small>'+esc(a.sebab)+' (model '+esc(a.model)+').</small></div></div>';
  }).join('');
 return isi;
}
function isiUkuran(d){
 var m=d.mode5||{};
 return '<p><b>2 lot cent = 2 ons tetap</b> tiap entry (Mode 5 keputusan Restu 18.40, uang kertas), tanpa martingale dan tidak dikecilkan diam-diam. <b>$1 gerak = $2.</b> SL lantai 2,50 kena = rugi ±$5,10 (5,1% saldo $100); TP lantai 4,00 kena = untung ±$7,90; biaya spread+selisih $0,90/entry (11% jarak TP lantai).</p>'
  +'<div class="bukti"><b>Maks 6 posisi terbuka / 4 searah:</b> risiko SL lantai satu gelombang penuh 6 × $5,10 = <b>$30,60</b>, tidak langsung menghabiskan saldo $100; 19 SL lantai beruntun tanpa TP menghabiskan saldo ke lantai $5. Risiko posisi baru + terbuka tidak boleh melewati ekuitas-$5; kelewat = entry dilewati berlabel, lot tidak diturunkan. Gap bisa melompati SL. Simulasi candle hari ini jujur: menang 28-35%, impas RR1,6 butuh 38,5%, saldo simulasi habis ±2 jam.</div>';
}
function teksTick(t,segar){
 if(!t)return 'tick belum ada';
 return 'Bid '+n(t.bid)+' · Ask '+n(t.ask)+' · spread efektif '+n(t.spread,3)
  +(t.spreadMentah!=null?' (biquote mentah '+n(t.spreadMentah,3)+(t.lantaiDipakai?', lantai MT5 dipakai':'')+')':'')
  +(t.kualitas&&t.kualitas!=='normal'?' · <b class="merah">'+esc(t.kualitas.toUpperCase())+'</b>':'')
  +(segar?'':' · <b class="merah">tick basi</b>');
}
function teksEkuitasHidup(realisasi,pnlTotal,ekuitasHidup,jumlahPosisi){
 if(!jumlahPosisi)return 'Ekuitas hidup <b>'+u(realisasi,4)+'</b> = '+n(realisasi*100,2)+' USC'
  +'<small>tidak ada posisi terbuka · PnL jalan $0 · harga di atas tetap bergerak secepat tick sumber</small>';
 if(pnlTotal==null||ekuitasHidup==null)return 'Ekuitas hidup belum bisa dihitung — tick belum ada, angka tidak dikarang.';
 return 'Ekuitas hidup <b class="'+warna(pnlTotal)+'">'+u(ekuitasHidup,4)+'</b> = '+n(ekuitasHidup*100,2)+' USC'
  +'<small>realisasi '+u(realisasi,4)+' '+(pnlTotal<0?'−':'+')+' PnL jalan <b class="'+warna(pnlTotal)+'">'+u(Math.abs(pnlTotal),4)+'</b> · '+jumlahPosisi+' posisi terbuka · secepat tick, belum terkunci sampai posisi tutup</small>';
}
/* Deklarasi keadaan hidup SSE — JANGAN hilang: gambarGrafik,
   terapkanHidup, dan onmessage membaca ketiganya; tanpa baris ini
   halaman melempar ReferenceError, chart hitam kosong dan ket
   macet di "Memuat candle" (bug 14 Des 19.29 WIB, tangkapan
   layar Restu; deklarasi terhapus edit mode hari itu). */
var hidupTerakhir=null, hidupDiterimaAt=0, hidupSambungan=null; /* null=menyambung */
function segarkanLabelSambungan(){
 var e=document.getElementById('hidup-sambungan'); if(!e)return;
 e.className=hidupSambungan===false?'hidup-putus':'';
 e.textContent=hidupSambungan===false?' · sambungan hidup putus, menyambung ulang…'
  :hidupSambungan===null?' · menyambung harga hidup…':'';
}
/* Tick yang segar saat didorong bisa menua di layar bila sumber diam
   (server hanya mendorong saat berubah): label basi dihitung ulang
   dari jam server payload + waktu berjalan di halaman, pagar 30
   detik yang sama dengan server. Beku tidak pernah terlihat segar. */
function tickMasihSegar(){
 var j=hidupTerakhir; if(!j||!j.tick)return false;
 var jamServerKini=j.waktuServer+(Date.now()-hidupDiterimaAt);
 return !!j.tick.segar&&jamServerKini-j.tick.receivedAt<=30000;
}
function terapkanHidup(){
 segarkanLabelSambungan();
 var j=hidupTerakhir; if(!j)return;
 var e=document.getElementById('hidup-tick');
 if(e)e.innerHTML=teksTick(j.tick,tickMasihSegar());
 e=document.getElementById('hidup-ekuitas');
 if(e)e.innerHTML=teksEkuitasHidup(j.ekuitasRealisasi,j.pnlJalanTotal,j.ekuitasHidup,(j.posisi||[]).length);
 (j.posisi||[]).forEach(function(p){
  Array.prototype.forEach.call(document.querySelectorAll('[data-hidup-harga]'),function(x){
   if(x.getAttribute('data-hidup-harga')===String(p.id))x.textContent=n(p.hargaKini);});
  Array.prototype.forEach.call(document.querySelectorAll('[data-hidup-pnl]'),function(x){
   if(x.getAttribute('data-hidup-pnl')!==String(p.id))return;
   x.className=warna(p.pnlJalan);
   x.innerHTML=p.pnlJalan==null?'—':u(p.pnlJalan,4)+'<br><small>'+tanda(p.rJalan,3)+'R</small>';});
 });
 var kepala=document.querySelector('[data-lipat="posisi"] .lipat-hitung');
 if(kepala&&data)kepala.textContent=(j.posisi||[]).length+' terbuka'
  +((j.posisi||[]).length&&j.pnlJalanTotal!=null?' · '+u(j.pnlJalanTotal,4):'');
}
setInterval(function(){
 if(!hidupTerakhir)return;
 var e=document.getElementById('hidup-tick');
 if(e)e.innerHTML=teksTick(hidupTerakhir.tick,tickMasihSegar());
},1000);
/* Candle berjalan dari tick SSE (pola ember RAK 03b Beranda, skala
   kecil): ember berjangkar waktu buka candle terakhir sumber per TF,
   tick tua ditolak, gap = satu candle baru tanpa karangan di tengah,
   data resmi menang saat candle tertutupnya dimuat. Kejujuran:
   candle ini hanya dari tick yang diterima halaman SEJAK DIBUKA —
   ekor sebelum halaman dibuka tidak ada, candle resmi menyusul saat
   tertutup. Kedua TF diisi tiap tick supaya ganti TF tidak bolong. */
var GRAFIK_TF=['M1','M5','M15','M30','H1'];
var GRAFIK_LANGKAH={M1:60000,M5:300000,M15:900000,M30:1800000,H1:3600000};
var candleJalan={M1:[],M5:[],M15:[],M30:[],H1:[]}, candleTickTerakhirAt=0;
function saringCandleJalan(tf){
 var g=grafikData[tf], bars=(g&&g.bars)||[], akhir=bars[bars.length-1];
 if(!akhir)return;
 var langkah=GRAFIK_LANGKAH[tf]||60000;
 candleJalan[tf]=(candleJalan[tf]||[]).filter(function(c){
  return c.t>akhir.t&&(c.t-akhir.t)%langkah===0;});
}
/* Semai candle berjalan dari OHLC resmi sumber (payload jalan
   server): buka/ekor menit ini utuh walau halaman baru dibuka atau
   di-refresh di tengah jatuhnya harga. Tick SSE sesudahnya hanya
   memperluas h/l dan menggerakkan c, tidak pernah mengecilkan ekor
   resmi. Tanpa semai ini candle berjalan mungil terpisah di dasar
   grafik (bug 14 Des 17.18 WIB, harga jatuh ±$2 dalam semenit). */
function semaiCandleJalanResmi(tf){
 var g=grafikData[tf], r=g&&g.jalan;
 if(!r||!isFinite(r.t)||!isFinite(r.o))return;
 saringCandleJalan(tf);
 var daftar=candleJalan[tf], ada=null;
 for(var i=0;i<daftar.length;i++)if(daftar[i].t===r.t)ada=daftar[i];
 if(ada){
  ada.o=r.o; ada.h=Math.max(ada.h,r.h); ada.l=Math.min(ada.l,r.l);
  if(!isFinite(ada.c))ada.c=r.c;
  ada.resmi=true;
 }else{
  daftar.push({t:r.t,o:r.o,h:r.h,l:r.l,c:r.c,jalan:true,resmi:true});
  daftar.sort(function(a,b){return a.t-b.t;});
  if(daftar.length>160)candleJalan[tf]=daftar.slice(-160);
 }
}
function masukkanTickJalan(t){
 if(!t||!isFinite(t.mid)||!isFinite(t.receivedAt)||t.receivedAt<=0)return;
 if(t.receivedAt<candleTickTerakhirAt)return; /* tick tua: jangan mundurkan candle */
 candleTickTerakhirAt=t.receivedAt;
 GRAFIK_TF.forEach(function(tf){
  var langkah=GRAFIK_LANGKAH[tf];
  saringCandleJalan(tf);
  var bars=(grafikData[tf]&&grafikData[tf].bars)||[], resmi=bars[bars.length-1];
  if(resmi&&t.receivedAt<resmi.t+langkah)return; /* ember itu sudah tertutup resmi */
  var daftar=candleJalan[tf], acuan=daftar[daftar.length-1]||resmi;
  if(!acuan){
   daftar.push({t:Math.floor(t.receivedAt/langkah)*langkah,o:t.mid,h:t.mid,l:t.mid,c:t.mid,jalan:true});
   return;
  }
  if(t.receivedAt<acuan.t)return;
  var ember=acuan.t+Math.floor((t.receivedAt-acuan.t)/langkah)*langkah;
  var akhir=daftar[daftar.length-1];
  if(akhir&&ember===akhir.t){
   akhir.h=Math.max(akhir.h,t.mid); akhir.l=Math.min(akhir.l,t.mid); akhir.c=t.mid;
  }else if(!akhir||ember>akhir.t){
   daftar.push({t:ember,o:t.mid,h:t.mid,l:t.mid,c:t.mid,jalan:true});
   if(daftar.length>160)candleJalan[tf]=daftar.slice(-160);
  }
 });
}
/* Gambar digabung maks +-20x/detik (tiap tick tetap masuk H/L di atas,
   jadi ekor tidak hilang); tidak menggambar saat halaman tersembunyi. */
var gambarTerakhirAt=0, gambarTimer=null;
function mintaGambarGrafik(){
 if(document.hidden||gambarTimer)return;
 var sisa=50-(Date.now()-gambarTerakhirAt);
 if(sisa<=0){gambarTerakhirAt=Date.now();gambarGrafik();return;}
 gambarTimer=setTimeout(function(){gambarTimer=null;
  if(document.hidden)return; gambarTerakhirAt=Date.now(); gambarGrafik();},sisa);
}
var muatSegeraAt=0;
function mulaiHidup(){
 if(!window.EventSource)return;
 var es=new EventSource('/api/pemilik/bot/hidup');
 es.onopen=function(){hidupSambungan=true;segarkanLabelSambungan();};
 es.onerror=function(){hidupSambungan=false;segarkanLabelSambungan();};
 es.onmessage=function(ev){
  var j; try{j=JSON.parse(ev.data);}catch(e){return;}
  if(!j||!j.ok)return;
  hidupTerakhir=j; hidupDiterimaAt=Date.now(); hidupSambungan=true;
  masukkanTickJalan(j.tick);
  terapkanHidup();
  mintaGambarGrafik();
  /* Keadaan berubah (entry/tutup/status): laporan penuh segera,
     berpagar 1 detik supaya galat muat tidak jadi badai permintaan. */
  if(data&&j.tanda!==data.tandaKeadaan&&Date.now()-muatSegeraAt>1000){
   muatSegeraAt=Date.now(); muat();
  }
 };
}
/* EventSource SENGAJA tetap tersambung saat halaman disembunyikan:
   payload-nya kecil dan hanya saat tick berubah, H/L candle berjalan
   tetap utuh saat Restu kembali, dan tidak ada kedip sambung-ulang
   yang membingungkan. Yang dihentikan saat tersembunyi hanya gambar
   canvas (bagian mahalnya); sambung ulang otomatis EventSource apa
   adanya bila jaringan putus, berlabel di layar. */

/* Grafik utama Ruang Pemilik (11 Des 2026, Restu: tambahkan chart
   utama beserta zona hijau merah TP SL biar aku bisa lihat juga).
   Canvas ringan sendiri: candle TERTUTUP persis yang dinilai bot
   (rute pemilik ber-cache, dimuat 15 detik sekali) + candle berjalan
   dan harga hidup dari tick SSE RAK 28f, zona+entry/TP/SL rencana dan posisi jalur
   terpilih. Skala menampung level yang wajar; yang jauh jadi penanda
   tepi, bukan memeras candle jadi garis. */
var grafikTf='M1', grafikData={M1:null,M5:null,M15:null,M30:null,H1:null}, grafikAt={M1:0,M5:0,M15:0,M30:0,H1:0};
try{var tfSimpan=localStorage.getItem('rgj-pemilik-grafik-tf');if(GRAFIK_TF.indexOf(tfSimpan)>=0)grafikTf=tfSimpan;}catch(e){}
var grafikCtrl={};
function muatGrafik(tfPilihan){
 var tf=tfPilihan||grafikTf;
 /* Batas waktu + batalkan yang lama (16 Des): respons jaringan
    tidak dijamin tiba berurutan — fetch grafik lama yang lambat
    bisa tiba sesudah yang baru dan menimpa candle segar dengan
    yang basi, dan fetch menggantung menumpuk tiap interval
    15 dtk/hitung mundur. GET idempoten, aman dibatalkan:
    permintaan baru tf sama membatalkan yang lama (abort membuat
    promise termasuk baca body reject, catch diam lama berlaku,
    data grafik terakhir tetap tampil), plus batas 10 dtk pola
    rapor muat(). Controller per tf supaya M1/M5 jangkar awal
    tidak saling membatalkan. */
 if(grafikCtrl[tf]){try{grafikCtrl[tf].abort();}catch(e){}}
 var ctrl=typeof AbortController!=='undefined'?new AbortController():null;
 grafikCtrl[tf]=ctrl;
 var timer=ctrl?setTimeout(function(){try{ctrl.abort();}catch(e){}},10000):null;
 fetch('/api/pemilik/bot/grafik?tf='+tf,ctrl?{headers:{'Accept':'application/json'},signal:ctrl.signal}:{headers:{'Accept':'application/json'}})
  .then(function(r){return r.json();})
  .then(function(j){if(j&&j.bars){grafikData[tf]=j;grafikAt[tf]=Date.now();semaiCandleJalanResmi(tf);gambarGrafik();perbaruiHitungMundur();}})
  .catch(function(){})
  .then(function(){if(timer)clearTimeout(timer);if(grafikCtrl[tf]===ctrl)grafikCtrl[tf]=null;});
}
/* 14 Des 19.45 Restu: hitung mundur tutup candle di pojok grafik,
   mengikuti timeframe aktif. Batas HANYA dari candle BERJALAN RESMI
   sumber (payload jalan server: t buka + lama timeframe) — bukan
   tebakan jam bulat. Jalan tidak ada / batas sudah lewat (pasar
   tutup, data basi, menunggu muatan baru) = "—", tidak dikarang;
   lewat batas memicu muatGrafik segar berpagar 2 detik supaya
   candle berjalan berikutnya cepat tampil. Format MM:SS. */
var hmMuatTerakhirAt=0;
function sisaTutupCandle(tf,now){
 var langkah=GRAFIK_LANGKAH[tf]||60000;
 var g=grafikData[tf], jalan=g&&g.jalan;
 if(!jalan||!isFinite(jalan.t))return null;
 var batas=jalan.t+langkah;
 if(now<jalan.t||now>=batas)return null;
 return batas-now;
}
function fmtHitungMundur(ms){
 if(ms==null||!isFinite(ms)||ms<0)return '—';
 var sec=Math.ceil(ms/1000);
 function pad(n){return String(n).padStart(2,'0');}
 return pad(Math.floor(sec/60))+':'+pad(sec%60);
}
function perbaruiHitungMundur(){
 var tf=grafikTf, now=Date.now(), sisa=sisaTutupCandle(tf,now);
 var teks=fmtHitungMundur(sisa);
 window.__hitungMundur={tf:tf,teks:teks,sisaMs:sisa};
 Array.prototype.forEach.call(document.querySelectorAll('.hitung-mundur-candle'),function(el){
  var tfEl=el.querySelector('.hm-tf'), valEl=el.querySelector('b');
  if(tfEl&&tfEl.textContent!==tf)tfEl.textContent=tf;
  if(valEl&&valEl.textContent!==teks)valEl.textContent=teks;
  el.classList.toggle('hm-akhir',sisa!=null&&sisa<=10000);
  el.setAttribute('aria-label','Candle '+tf+' tutup dalam '+teks);
 });
 if(sisa==null&&grafikData[tf]&&now-hmMuatTerakhirAt>2000&&now-grafikAt[tf]>2000){
  hmMuatTerakhirAt=now; muatGrafik();
 }
}
setInterval(perbaruiHitungMundur,250);
/* 14 Des 16.10 Restu: grafik panel bot bisa digeser+zoom seperti
   grafik utama/TradingView (pola RAK 04/04b): seret satu jari =
   waktu+harga, cubit dua jari = zoom candle sebanding jari, tombol
   +/- dan Kini. Pandangan masa lalu tidak direbut data baru. */
var grafikPandangan={jumlah:null,pan:0,geserHarga:0,skalaHarga:1};
var grafikGeom=null, grafikJumlahSemua={};
function resetPandanganGrafik(){grafikPandangan={jumlah:null,pan:0,geserHarga:0,skalaHarga:1};gambarGrafik();}
function zoomGrafik(faktor){
 var dasar=grafikPandangan.jumlah||(grafikGeom?grafikGeom.jumlah:80);
 grafikPandangan.jumlah=Math.max(12,Math.min(300,Math.round(dasar*faktor)));
 gambarGrafik();
}
function pasangSentuhGrafik(cv){
 if(!cv||cv.__sentuhBot)return; cv.__sentuhBot=true;
 var titik={}, seret=null, cubit=null;
 function jarak(){var a=Object.values(titik);return a.length<2?0:Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y);}
 cv.addEventListener('pointerdown',function(e){
  try{cv.setPointerCapture(e.pointerId);}catch(err){}
  titik[e.pointerId]={x:e.clientX,y:e.clientY};
  if(Object.keys(titik).length===2){cubit={jarak:jarak(),jumlah:grafikPandangan.jumlah||(grafikGeom?grafikGeom.jumlah:80)};seret=null;}
  else seret={x:e.clientX,y:e.clientY,pan:grafikPandangan.pan,geser:grafikPandangan.geserHarga};
  e.preventDefault();
 });
 cv.addEventListener('pointermove',function(e){
  if(!titik[e.pointerId])return;
  titik[e.pointerId]={x:e.clientX,y:e.clientY};
  if(cubit&&Object.keys(titik).length>=2){
   var d=jarak();
   if(d>8&&cubit.jarak>8){
    grafikPandangan.jumlah=Math.max(12,Math.min(300,Math.round(cubit.jumlah*cubit.jarak/d)));
    gambarGrafik();
   }
  }else if(seret&&grafikGeom){
   grafikPandangan.pan=Math.max(0,seret.pan+(e.clientX-seret.x)/grafikGeom.langkah);
   grafikPandangan.geserHarga=Math.max(-2,Math.min(2,seret.geser+(e.clientY-seret.y)/grafikGeom.tinggiPlot));
   gambarGrafik();
  }
  e.preventDefault();
 });
 function lepas(e){delete titik[e.pointerId];if(Object.keys(titik).length<2)cubit=null;if(!Object.keys(titik).length)seret=null;}
 cv.addEventListener('pointerup',lepas);
 cv.addEventListener('pointercancel',lepas);
 cv.addEventListener('wheel',function(e){e.preventDefault();zoomGrafik(e.deltaY<0?0.85:1.18);},{passive:false});
 cv.addEventListener('dblclick',function(){resetPandanganGrafik();});
}
/* 14 Des 21.31 Restu: overlay zoom mengambang hidup di body, DI LUAR
   #isi, supaya render() berkala panel tidak menghancurkannya dan
   bacaan lain tertutup di belakang. Canvas overlay digambar
   gambarGrafikSatu yang sama: zona bedah, S/R otomatis,
   entry/TP/SL, BID/ASK/SPREAD, candle berjalan ikut semua. */
var zoomMengambangTerbuka=false, gulirSebelumZoom=0;
function pastikanOverlayZoom(){
 var zm=document.getElementById('zoom-mengambang');
 if(zm)return zm;
 zm=document.createElement('div'); zm.id='zoom-mengambang';
 zm.setAttribute('role','dialog'); zm.setAttribute('aria-modal','true');
 zm.setAttribute('aria-label','Zoom mengambang grafik bot');
 zm.innerHTML='<div class="zm-kepala"><div class="tf-baris" role="group" aria-label="Ukuran menit grafik zoom mengambang">'
  +GRAFIK_TF.map(function(tf){return '<button type="button" class="tf-tombol" data-zm-tf="'+tf+'" aria-pressed="false">'+tf+'</button>';}).join('')
  +'</div><div class="zm-alat" role="group" aria-label="Zoom grafik mengambang">'
  +'<button type="button" data-zm-zoom="masuk" aria-label="Perbesar candle">＋ Zoom</button>'
  +'<button type="button" data-zm-zoom="keluar" aria-label="Perkecil candle">− Zoom</button>'
  +'<button type="button" data-zm-zoom="kini" aria-label="Kembali ke harga kini">⟲ Kini</button>'
  +'<button type="button" class="zm-tutup" id="zm-tutup" aria-label="Tutup zoom mengambang">✕ Tutup</button>'
  +'</div></div><div class="zm-bungkus"><canvas id="grafik-bot-zoom" aria-label="Grafik candle XAU zoom mengambang dengan zona, garis bid ask spread dan entry SL TP posisi bot"></canvas>'
  +'<div class="hitung-mundur-candle" title="Sisa waktu candle timeframe aktif sebelum tutup" aria-label="Hitung mundur penutupan candle"><span class="hm-tf">'+grafikTf+'</span><b>—</b></div></div>'
  +'<p class="zm-ket" id="grafik-ket-zoom">Memuat candle dari cache bot…</p>';
 document.body.appendChild(zm);
 Array.prototype.forEach.call(zm.querySelectorAll('[data-zm-tf]'),function(t){
  t.addEventListener('click',function(){
   grafikTf=t.getAttribute('data-zm-tf');
   grafikPandangan={jumlah:null,pan:0,geserHarga:0,skalaHarga:1};
   try{localStorage.setItem('rgj-pemilik-grafik-tf',grafikTf);}catch(e){}
   sinkronTombolZoom(); render();
   if(Date.now()-grafikAt[grafikTf]>15000)muatGrafik();
  });
 });
 Array.prototype.forEach.call(zm.querySelectorAll('[data-zm-zoom]'),function(t){
  t.addEventListener('click',function(){
   var a=t.getAttribute('data-zm-zoom');
   if(a==='masuk')zoomGrafik(0.7); else if(a==='keluar')zoomGrafik(1.45); else resetPandanganGrafik();
  });
 });
 zm.querySelector('#zm-tutup').addEventListener('click',tutupZoomMengambang);
 pasangSentuhGrafik(zm.querySelector('#grafik-bot-zoom'));
 return zm;
}
function sinkronTombolZoom(){
 var zm=document.getElementById('zoom-mengambang'); if(!zm)return;
 Array.prototype.forEach.call(zm.querySelectorAll('[data-zm-tf]'),function(t){
  var aktif=t.getAttribute('data-zm-tf')===grafikTf;
  t.classList.toggle('aktif',aktif); t.setAttribute('aria-pressed',String(aktif));
 });
}
function bukaZoomMengambang(){
 var zm=pastikanOverlayZoom();
 gulirSebelumZoom=window.scrollY||0;
 zm.classList.add('buka'); zoomMengambangTerbuka=true;
 document.documentElement.style.overflow='hidden';
 window.__zoomMengambang={terbuka:true};
 sinkronTombolZoom(); gambarGrafik(); perbaruiHitungMundur();
 var tutup=zm.querySelector('#zm-tutup'); if(tutup)tutup.focus();
}
function tutupZoomMengambang(){
 var zm=document.getElementById('zoom-mengambang'); if(!zm)return;
 zm.classList.remove('buka'); zoomMengambangTerbuka=false;
 document.documentElement.style.overflow='';
 window.__zoomMengambang={terbuka:false};
 window.scrollTo(0,gulirSebelumZoom);
 gambarGrafik();
 var b=document.querySelector('[data-grafik-zoom="mengambang"]'); if(b)b.focus();
}
document.addEventListener('keydown',function(e){
 if(e.key==='Escape'&&zoomMengambangTerbuka)tutupZoomMengambang();
});
/* 14 Des 21.33-21.34 Restu: bacaan candle terbentuk. Dipelajari
   dulu: badan=|C-O|, sumbu atas=H-maks(O,C), sumbu bawah=min(O,C)-L,
   rentang=H-L. Doji badan<=10% rentang; pin bar sumbu satu sisi
   >=2x badan dan sumbu lawan kecil; engulfing badan menelan badan
   candle sebelumnya berlawanan warna; badan kuat >=60% rentang.
   Pola = fakta periode itu (badan yang selesai, sumbu yang
   ditolak), BUKAN ramalan candle berikut; konteks zona/S/R yang
   memberi bobot. Pola candle kalah di turnamen metode 21.13,
   jadi ini bacaan saja, entry bot tidak diubah. Kode sendiri. */
function bacaCandle(c,prev){
 if(!c||!isFinite(c.o)||!isFinite(c.h)||!isFinite(c.l)||!isFinite(c.c))return null;
 var rentang=Math.max(c.h-c.l,0.0001), badan=Math.abs(c.c-c.o);
 var sumbuAtas=c.h-Math.max(c.o,c.c), sumbuBawah=Math.min(c.o,c.c)-c.l;
 var naik=c.c>c.o, turun=c.c<c.o, persen=badan/rentang*100;
 var pola, arti;
 if(prev&&naik&&prev.c<prev.o&&c.o<=prev.c&&c.c>=prev.o){
  pola='engulfing naik'; arti='badan menelan badan turun sebelumnya, kendali periode ini berpindah ke pembeli';
 }else if(prev&&turun&&prev.c>prev.o&&c.o>=prev.c&&c.c<=prev.o){
  pola='engulfing turun'; arti='badan menelan badan naik sebelumnya, kendali periode ini berpindah ke penjual';
 }else if(sumbuBawah>=2*Math.max(badan,0.01)&&sumbuBawah>=rentang*0.5&&sumbuAtas<=Math.max(badan,rentang*0.15)){
  pola='pin bar penolakan bawah'; arti='harga sempat ditekan ke bawah lalu ditolak kembali naik';
 }else if(sumbuAtas>=2*Math.max(badan,0.01)&&sumbuAtas>=rentang*0.5&&sumbuBawah<=Math.max(badan,rentang*0.15)){
  pola='pin bar penolakan atas'; arti='harga sempat didorong ke atas lalu ditolak kembali turun';
 }else if(persen<=10){
  pola='doji'; arti='buka dan tutup nyaris sama, dua sisi imbang, belum ada arah dari candle ini';
 }else if(persen>=60){
  pola=naik?'badan kuat naik':'badan kuat turun';
  arti=naik?'pembeli dominan sepanjang periode ini':'penjual dominan sepanjang periode ini';
 }else if(sumbuAtas>=rentang*0.35&&sumbuBawah>=rentang*0.35){
  pola='sumbu dua sisi'; arti='dua sisi sama-sama mendorong lalu ditolak, belum selesai';
 }else if(sumbuAtas>=rentang*0.4){
  pola='penolakan sumbu atas'; arti='dorongan ke atas banyak yang ditolak sebelum tutup';
 }else if(sumbuBawah>=rentang*0.4){
  pola='penolakan sumbu bawah'; arti='tekanan ke bawah banyak yang ditolak sebelum tutup';
 }else{
  pola=naik?'candle naik biasa':'candle turun biasa';
  arti=naik?'tutup di atas buka tanpa pola khusus':'tutup di bawah buka tanpa pola khusus';
 }
 return {pola:pola,arti:arti,badan:badan,persen:persen,rentang:rentang,
  sumbuAtas:sumbuAtas,sumbuBawah:sumbuBawah,naik:naik};
}
function konteksCandle(harga,d,srLevel){
 var bagian=[];
 if(d.zonaBedah&&d.zonaBedah.zona){
  var di=null,dekat=null;
  d.zonaBedah.zona.forEach(function(z){
   if(harga>=z.a&&harga<=z.b)di=z;
   var jarak=harga<z.a?z.a-harga:harga-z.b;
   if(!dekat||jarak<dekat.jarak)dekat={z:z,jarak:jarak};
  });
  if(di)bagian.push('di zona '+di.nama);
  else if(dekat)bagian.push('dekat '+dekat.z.nama+' ($'+n(Math.abs(dekat.jarak))+')');
 }
 if(srLevel&&srLevel.length){
  var sr=srLevel.slice().sort(function(a,b){return Math.abs(a.harga-harga)-Math.abs(b.harga-harga);})[0];
  if(sr)bagian.push('S/R otomatis terdekat '+n(sr.harga)+' (×'+sr.n+')');
 }
 return bagian.join(' · ');
}
function gambarGrafik(){
 gambarGrafikSatu(document.getElementById('grafik-bot'),document.getElementById('grafik-ket'));
 var zm=document.getElementById('zoom-mengambang');
 if(zm&&zm.classList.contains('buka'))
  gambarGrafikSatu(document.getElementById('grafik-bot-zoom'),document.getElementById('grafik-ket-zoom'));
}
function gambarGrafikSatu(cv,ket){
 if(!cv||!data)return;
 var d=data, tf=grafikTf, g=grafikData[tf];
 var W=cv.clientWidth,H=cv.clientHeight; if(!W||!H)return;
 var dpr=Math.min(2,window.devicePixelRatio||1);
 cv.width=Math.round(W*dpr); cv.height=Math.round(H*dpr);
 var x=cv.getContext('2d'); x.setTransform(dpr,0,0,dpr,0,0);
 x.fillStyle='#000'; x.fillRect(0,0,W,H);
 var tick=hidupTerakhir?hidupTerakhir.tick:d.tick;
 saringCandleJalan(tf);
 var resmi=(g&&g.bars)||[];
 var semua=resmi.concat(candleJalan[tf]);
 var kanan=98,bawah=24,atas=10,kiri=6, lebarPlot=W-kiri-kanan, tinggiPlot=H-atas-bawah; /* kanan 98: label ASK/SPREAD/BID hidup di talang sumbu, tidak menimpa angka sumbu (bedah video 16.43) */
 var muatBawaan=36; /* zoom bawaan ±36 candle kata bedah video: 11 candle terlalu besar, Restu sendiri menggeser ke 36-37 */
 if(grafikJumlahSemua[tf]!=null&&semua.length>grafikJumlahSemua[tf]&&grafikPandangan.pan>0)
  grafikPandangan.pan+=semua.length-grafikJumlahSemua[tf]; /* pandangan masa lalu tidak terseret data baru */
 grafikJumlahSemua[tf]=semua.length;
 var jumlah=Math.max(12,Math.min(300,grafikPandangan.jumlah||muatBawaan));
 grafikPandangan.pan=Math.max(0,Math.min(Math.max(0,semua.length-12),grafikPandangan.pan));
 var akhirIdx=semua.length-Math.round(grafikPandangan.pan);
 var bars=semua.slice(Math.max(0,akhirIdx-jumlah),akhirIdx);
 if(bars.length<2){
  x.fillStyle='#AEAEB2'; x.font='600 14px Geist,system-ui,sans-serif'; x.textAlign='center';
  x.fillText(g?'Candle tertutup '+tf+' belum cukup dari sumber bot.':'Memuat candle '+tf+' dari cache bot…',W/2,H/2);
  window.__rgjGrafik={tf:tf,candle:bars.length,tertutup:0,candleJalan:[],zona:0,garis:[],tepi:0};
  if(ket)ket.textContent='Candle tertutup yang sama dengan yang dinilai bot; tidak ada harga karangan.';
  return;
 }
 var butir=[];
 /* 14 Des 16.04 Restu: garis posisi bot tampil di SEMUA timeframe
    grafik (M1/M5/M15/M30/H1), bukan hanya jalur posisi itu. */
 (d.posisiJalan||[]).forEach(function(p){
  butir.push({jenis:'POSISI',tfPosisi:p.tf,sisi:p.sisi,zonaA:p.zonaA,zonaB:p.zonaB,entry:p.entry,tp:p.tp,sl:p.sl,lot:p.lotCent});});
 /* RAK 28g: grafik tidak berantakan — posisi terbuka selalu garis
    penuh; rencana bersenjata maks 3 per jalur yang entry-nya TERDEKAT
    ke harga kini, lebih tipis/redup, label ringkas jenis+sisi. Yang
    tidak digambar disebut jumlahnya di keterangan bawah grafik. */
 var rencanaTf=(d.rencanaBersenjata||[]).filter(function(r){return r.tf===tf;});
 var acuanHarga=tick?tick.mid:(bars.length?bars[bars.length-1].c:0);
 var rencanaGambar=rencanaTf.slice().sort(function(a,b){return Math.abs(a.entry-acuanHarga)-Math.abs(b.entry-acuanHarga);}).slice(0,3);
 var rencanaTidakDigambar=rencanaTf.length-rencanaGambar.length;
 rencanaGambar.forEach(function(r){
  butir.push({jenis:'RENCANA',sisi:r.sisi,zonaA:r.zonaA,zonaB:r.zonaB,entry:r.entry,tp:r.tp,sl:r.sl,
   ringkas:(r.jenisRencana==='jebol-retest'?'jebol-retest':'retest')+' '+(r.sisi==='long'?'▲':'▼')+(r.ditahanSebab?' ditahan':'')});});
 var lo=Math.min.apply(null,bars.map(function(c){return c.l;}));
 var hi=Math.max.apply(null,bars.map(function(c){return c.h;}));
 if(tick&&grafikPandangan.pan<0.5){lo=Math.min(lo,tick.mid);hi=Math.max(hi,tick.mid); if(isFinite(tick.bid)&&isFinite(tick.ask)){lo=Math.min(lo,tick.bid);hi=Math.max(hi,tick.ask);}}
 var rentangCandle=Math.max(hi-lo,0.01), garis=[];
 butir.forEach(function(b){
  var panah=b.sisi==='long'?'▲ long':'▼ short';
  if(b.jenis==='RENCANA'){
   garis.push({harga:b.entry,warna:'rgba(214,178,94,.75)',teks:'ENTRY '+b.ringkas+' '+n(b.entry),putus:[2,3],tipis:true});
   garis.push({harga:b.tp,warna:'rgba(48,209,88,.55)',teks:'TP '+b.ringkas+' '+n(b.tp),putus:[2,4],tipis:true,tanpaLabel:true});
   garis.push({harga:b.sl,warna:'rgba(255,69,58,.55)',teks:'SL '+b.ringkas+' '+n(b.sl),putus:[2,4],tipis:true,tanpaLabel:true});
   return;
  }
  var asal=(b.tfPosisi||tf)+' '+panah+(b.lot!=null?' '+n(b.lot,2)+' lot':'');
  garis.push({harga:b.entry,warna:'#D6B25E',teks:'ENTRY '+asal+' '+n(b.entry),putus:[7,4]});
  garis.push({harga:b.tp,warna:'#30D158',teks:'TP '+asal+' '+n(b.tp),putus:[6,4]});
  garis.push({harga:b.sl,warna:'#FF453A',teks:'SL '+asal+' '+n(b.sl),putus:[6,4]});
 });
 /* Tampung zona+level sampai satu rentang candle di luar harga;
    selebihnya penanda tepi supaya candle tidak terpotong/terperas. */
 var tepi=[];
 function tampung(harga){
  if(harga==null||!isFinite(harga))return false;
  if(harga<lo-rentangCandle||harga>hi+rentangCandle)return false;
  lo=Math.min(lo,harga); hi=Math.max(hi,harga); return true;
 }
 butir.forEach(function(b){b.zonaTampil=tampung(b.zonaA)|tampung(b.zonaB);});
 garis.forEach(function(l){l.tampil=tampung(l.harga); if(!l.tampil)tepi.push(l);});
 var pad=(hi-lo)*0.07+0.01; lo-=pad; hi+=pad;
 if(grafikPandangan.geserHarga||grafikPandangan.skalaHarga!==1){
  var tengah=(lo+hi)/2+grafikPandangan.geserHarga*(hi-lo);
  var rentangManual=(hi-lo)/grafikPandangan.skalaHarga;
  lo=tengah-rentangManual/2; hi=tengah+rentangManual/2;
 }
 var Y=function(harga){return atas+(hi-harga)/(hi-lo)*tinggiPlot;};
 x.font='600 11px "Geist Mono",monospace';
 var yStackBA=(tick&&isFinite(tick.bid)&&isFinite(tick.ask))
  ? Math.max(atas+26,Math.min(atas+tinggiPlot-26,(Y(tick.bid)+Y(tick.ask))/2)) : null;
 for(var i=0;i<=5;i++){
  var harga=lo+(hi-lo)*i/5, y=Y(harga);
  x.strokeStyle='rgba(255,255,255,.08)'; x.setLineDash([]); x.beginPath();
  x.moveTo(kiri,y); x.lineTo(kiri+lebarPlot,y); x.stroke();
  if(yStackBA!=null&&Math.abs(y-yStackBA)<34)continue; /* angka sumbu mengalah ke label ASK/SPREAD/BID, tidak bertumpuk */
  x.fillStyle='#AEAEB2'; x.textAlign='left'; x.fillText(n(harga),kiri+lebarPlot+6,y+4);
 }
 /* zona dulu, di bawah candle */
 var zonaDigambar=0;
 butir.forEach(function(b){
  if(!b.zonaTampil)return;
  var hijau=b.sisi==='long', y1=Y(Math.min(hi,b.zonaB)), y2=Y(Math.max(lo,b.zonaA));
  x.fillStyle=b.jenis==='RENCANA'?(hijau?'rgba(48,209,88,.06)':'rgba(255,69,58,.06)'):(hijau?'rgba(48,209,88,.14)':'rgba(255,69,58,.14)');
  x.fillRect(kiri,y1,lebarPlot,Math.max(2,y2-y1));
  x.strokeStyle=hijau?'rgba(48,209,88,.6)':'rgba(255,69,58,.6)'; x.setLineDash([]);
  x.strokeRect(kiri+.5,y1+.5,lebarPlot-1,Math.max(2,y2-y1)-1);
  x.fillStyle=hijau?'#30D158':'#FF453A'; x.textAlign='right'; x.font='800 10.5px Geist,system-ui,sans-serif';
  if(b.jenis!=='RENCANA')x.fillText((hijau?'ZONA PERMINTAAN ':'ZONA PENAWARAN ')+b.jenis+' '+(b.tfPosisi||tf),kiri+lebarPlot-6,Math.min(H-bawah-4,Math.max(atas+11,y1+12)));
  x.font='600 11px "Geist Mono",monospace';
  zonaDigambar++;
 });
 /* Pita zona bedah forensik (data.zonaBedah dari zona-bedah.js) */
 var zonaBedahDigambar=0;
 if(d.zonaBedah&&d.zonaBedah.zona){
  var warnaZB={supply:'255,69,58',demand:'48,209,88',pivot:'214,178,94',batal:'255,159,10'};
  d.zonaBedah.zona.forEach(function(z){
   var y1=Y(z.b),y2=Y(z.a);
   if(y2<atas||y1>atas+tinggiPlot)return;
   var rgb=warnaZB[z.jenis]||'199,146,255';
   x.fillStyle='rgba('+rgb+',.08)';
   x.fillRect(kiri,Math.max(atas,y1),lebarPlot,Math.min(atas+tinggiPlot,y2)-Math.max(atas,y1));
   x.strokeStyle='rgba('+rgb+',.55)'; x.setLineDash([4,3]);
   x.beginPath(); x.moveTo(kiri,y1); x.lineTo(kiri+lebarPlot,y1); x.stroke();
   x.beginPath(); x.moveTo(kiri,y2); x.lineTo(kiri+lebarPlot,y2); x.stroke();
   x.setLineDash([]); x.fillStyle='rgba('+rgb+',.95)'; x.textAlign='left';
   x.font='800 9.5px Geist,system-ui,sans-serif';
   x.fillText(z.nama+' '+n(z.a)+'–'+n(z.b),kiri+4,Math.max(atas+10,Math.min(atas+tinggiPlot-3,y1+10)));
   x.font='600 11px "Geist Mono",monospace';
   zonaBedahDigambar++;
  });
 }
 /* S/R otomatis klaster ayunan (turnamen metode 14 Des 21.13, gambar saja) */
 var srOtomatisDigambar=0, srLevel=[];
 if(bars.length>30){
  var lvSR=[];
  for(var iSR=3;iSR<bars.length-3;iSR++){
   var hiSR=true,loSR=true;
   for(var jSR=iSR-3;jSR<=iSR+3;jSR++){
    if(bars[jSR].h>bars[iSR].h)hiSR=false;
    if(bars[jSR].l<bars[iSR].l)loSR=false;
   }
   if(hiSR)lvSR.push(bars[iSR].h);
   if(loSR)lvSR.push(bars[iSR].l);
  }
  var hargaSR=bars[bars.length-1].c, tolSR=Math.max(1.5,hargaSR*0.0006), klSR=[];
  lvSR.sort(function(a,b){return a-b;}).forEach(function(v){
   var k=klSR[klSR.length-1];
   if(k&&v-k.harga<=tolSR){k.harga=(k.harga*k.n+v)/(k.n+1);k.n++;}
   else klSR.push({harga:v,n:1});
  });
  klSR.filter(function(k){return k.n>=2;})
   .sort(function(a,b){return Math.abs(a.harga-hargaSR)-Math.abs(b.harga-hargaSR);})
   .slice(0,6).forEach(function(k){
    var ySR=Y(k.harga);
    if(ySR<atas||ySR>atas+tinggiPlot)return;
    x.strokeStyle='rgba(174,174,178,.5)'; x.setLineDash([2,4]);
    x.beginPath(); x.moveTo(kiri,ySR); x.lineTo(kiri+lebarPlot,ySR); x.stroke();
    x.setLineDash([]); x.fillStyle='rgba(174,174,178,.95)'; x.textAlign='right';
    x.font='600 9px Geist,system-ui,sans-serif';
    x.fillText('S/R otomatis \u00d7'+k.n+' '+n(k.harga),kiri+lebarPlot-4,ySR-3);
    x.font='600 11px "Geist Mono",monospace';
    srOtomatisDigambar++; srLevel.push({harga:k.harga,n:k.n});
   });
 }
 var langkah=lebarPlot/(bars.length+5), badan=Math.max(2,Math.min(16,langkah*0.66)); /* ruang kanan 5 candle seperti grafik utama */
 grafikGeom={langkah:langkah,tinggiPlot:tinggiPlot,lebarPlot:lebarPlot,jumlah:bars.length,pan:grafikPandangan.pan};
 x.save(); x.beginPath(); x.rect(kiri,atas,lebarPlot,tinggiPlot); x.clip();
 bars.forEach(function(c,i){
  var cx=kiri+langkah*(i+0.5), naik=c.c>=c.o;
  /* Candle berjalan RAK 28f: lebih terang + sumbu dan tepi badan
     putus-putus, supaya tidak pernah disangka candle tertutup resmi. */
  var warna=c.jalan?(naik?'#7DFFA8':'#FF8A80'):(naik?'#30D158':'#FF453A');
  x.strokeStyle=warna; x.setLineDash(c.jalan?[3,2]:[]); x.beginPath();
  x.moveTo(cx,Y(c.h)); x.lineTo(cx,Y(c.l)); x.stroke();
  x.fillStyle=warna;
  var y1=Y(Math.max(c.o,c.c)), y2=Y(Math.min(c.o,c.c));
  x.fillRect(cx-badan/2,y1,badan,Math.max(1.5,y2-y1));
  if(c.jalan){
   x.strokeStyle='#FFFFFF'; x.setLineDash([3,2]); x.lineWidth=1.2;
   x.strokeRect(cx-badan/2-1.5,y1-1.5,badan+3,Math.max(1.5,y2-y1)+3);
   x.lineWidth=1; x.setLineDash([]);
  }
 });
 /* 14 Des 16.19 Restu: garis BID biru + ASK merah hidup + pita
    spread di antaranya, bid/ask EFEKTIF yang sama dengan bot
    (lantai MT5 $0,35), supaya lebar spread terhadap entry terlihat.
    Pandangan masa lalu: garis tetap di harga KINI berlabel kini,
    tidak disembunyikan dan tidak dikarang mengikuti candle lama. */
 var bidAsk=null;
 if(tick&&isFinite(tick.bid)&&isFinite(tick.ask)&&tick.ask>=tick.bid){
  var segarBA=hidupTerakhir?tickMasihSegar():!!tick.segar;
  var yBid=Y(tick.bid), yAsk=Y(tick.ask), masaLalu=grafikPandangan.pan>=0.5;
  bidAsk={bid:tick.bid,ask:tick.ask,spread:tick.spread,spreadMentah:tick.spreadMentah,
   lantaiDipakai:!!tick.lantaiDipakai,segar:segarBA,masaLalu:masaLalu,
   bidDalam:yBid>=atas&&yBid<=atas+tinggiPlot,askDalam:yAsk>=atas&&yAsk<=atas+tinggiPlot};
  var yAtasPita=Math.max(atas,Math.min(atas+tinggiPlot,yAsk));
  var yBawahPita=Math.max(atas,Math.min(atas+tinggiPlot,yBid));
  if(yBawahPita>yAtasPita){x.fillStyle=segarBA?'rgba(10,132,255,.16)':'rgba(142,142,147,.10)';
   x.fillRect(kiri,yAtasPita,lebarPlot,yBawahPita-yAtasPita);}
  [[tick.ask,yAsk,segarBA?'#FF453A':'#8E8E93','ASK'],[tick.bid,yBid,segarBA?'#0A84FF':'#8E8E93','BID']].forEach(function(g){
   if(g[1]<atas||g[1]>atas+tinggiPlot)return;
   x.strokeStyle=g[2]; x.setLineDash(segarBA?[]:[4,3]); x.lineWidth=1.4; /* tegas solid kata Restu 16.20, tebal SAMA garis order 1.4 (16.21): beda hanya solid vs putus-putus + warna */ x.beginPath();
   x.moveTo(kiri,g[1]); x.lineTo(kiri+lebarPlot,g[1]); x.stroke(); x.lineWidth=1; x.setLineDash([]);
  });
 }
 x.fillStyle='#8E8E93'; x.textAlign='center'; x.font='600 10.5px "Geist Mono",monospace';
 [0,0.33,0.66,0.99].forEach(function(f){
  var i=Math.min(bars.length-1,Math.floor(f*bars.length));
  var jam=new Date(bars[i].t).toLocaleTimeString('id-ID',{timeZone:'Asia/Jakarta',hour:'2-digit',minute:'2-digit'});
  x.fillText(jam,Math.max(24,Math.min(kiri+lebarPlot-24,kiri+langkah*(i+0.5))),H-7);
 });
 /* garis level + label tidak bertumpuk */
 var label=[];
 garis.filter(function(l){return l.tampil;}).forEach(function(l){
  var y=Y(l.harga);
  x.strokeStyle=l.warna; x.setLineDash(l.putus); x.lineWidth=l.tipis?0.8:1.4; x.beginPath();
  x.moveTo(kiri,y); x.lineTo(kiri+lebarPlot,y); x.stroke(); x.lineWidth=1; x.setLineDash([]);
  if(!l.tanpaLabel)label.push({y:y,warna:l.warna,teks:l.teks}); /* RAK 28g: TP/SL rencana garis tipis tanpa label (angkanya di panel), label hanya entry ringkas supaya HP terbaca */
 });
 tepi.filter(function(l){return !l.tanpaLabel;}).forEach(function(l){
  var diAtas=l.harga>hi;
  label.push({y:diAtas?atas+8:H-bawah-8,warna:l.warna,teks:(diAtas?'▲ ':'▼ ')+l.teks+' (jauh di luar skala)'});
 });
 /* Anti-tumpang-tindih dua arah (bedah video 16.43): urut, dorong
    turun jarak 17, lalu tarik naik dari bawah supaya tidak keluar
    plot; label yang bergeser dari garisnya diberi garis penunjuk. */
 label.forEach(function(l){l.yAsli=l.y;});
 label.sort(function(a,b){return a.y-b.y;});
 for(var j=1;j<label.length;j++)if(label[j].y-label[j-1].y<17)label[j].y=label[j-1].y+17;
 var yBawahLabel=H-bawah-9;
 for(var j2=label.length-1;j2>=0;j2--){
  if(label[j2].y>yBawahLabel)label[j2].y=yBawahLabel;
  if(j2>0&&label[j2].y-label[j2-1].y<17)label[j2-1].y=label[j2].y-17;
 }
 for(var j3=0;j3<label.length;j3++)label[j3].y=Math.max(atas+9,label[j3].y);
 x.font='800 11px "Geist Mono",monospace'; x.textAlign='left';
 label.forEach(function(l){
  var w=x.measureText(l.teks).width+12, y=l.y;
  if(Math.abs(y-l.yAsli)>3){ /* garis penunjuk label -> garis harga aslinya */
   x.strokeStyle=l.warna; x.globalAlpha=.55; x.setLineDash([2,2]); x.lineWidth=1;
   x.beginPath(); x.moveTo(kiri+4+Math.min(w,lebarPlot-8),y);
   x.lineTo(kiri+lebarPlot-4,Math.max(atas,Math.min(atas+tinggiPlot,l.yAsli))); x.stroke();
   x.globalAlpha=1; x.setLineDash([]);
  }
  x.fillStyle='rgba(0,0,0,.85)'; x.fillRect(kiri+4,y-8,Math.min(w,lebarPlot-8),16);
  x.fillStyle=l.warna; x.fillText(l.teks,kiri+10,y+4,lebarPlot-16);
 });
 if(tick&&tick.mid>=lo&&tick.mid<=hi){
  var ym=Y(tick.mid);
  x.strokeStyle='rgba(255,255,255,.85)'; x.setLineDash([2,3]); x.beginPath();
  x.moveTo(kiri,ym); x.lineTo(kiri+lebarPlot,ym); x.stroke(); x.setLineDash([]);
  x.fillStyle='#FFFFFF'; x.fillRect(kiri+lebarPlot+2,ym-9,kanan-4,18);
  x.fillStyle='#000'; x.font='800 11px "Geist Mono",monospace';
  x.fillText(n(tick.mid),kiri+lebarPlot+6,ym+4);
 }
 if(bidAsk){
  /* Tiga label ditumpuk rapi di tepi kanan (ASK, SPREAD, BID)
     berpusat di harga tengah: jarak bid-ask di layar sering hanya
     beberapa piksel, label yang menempel persis garisnya bertumpuk. */
  /* Label ASK/SPREAD/BID di TALANG SUMBU kanan (di luar plot),
     angka sumbu di dekatnya disembunyikan di atas — tidak lagi
     menimpa sumbu/candle (bedah video 16.43). */
  x.font='800 10.5px "Geist Mono",monospace'; x.textAlign='right';
  var akhirBA=bidAsk.masaLalu?' kini':'', basiBA=bidAsk.segar?'':' basi';
  var yTengahBA=Math.max(atas+26,Math.min(atas+tinggiPlot-26,(Y(bidAsk.bid)+Y(bidAsk.ask))/2));
  [[bidAsk.segar?'#FF453A':'#8E8E93','ASK'+akhirBA+' '+n(bidAsk.ask)+basiBA,-18],
   ['#FFFFFF','SPREAD '+n(bidAsk.spread,3)+(bidAsk.lantaiDipakai?'·lantai':''),0],
   [bidAsk.segar?'#0A84FF':'#8E8E93','BID'+akhirBA+' '+n(bidAsk.bid)+basiBA,18]].forEach(function(g){
   var yLabel=yTengahBA+g[2], w=Math.min(kanan-4,x.measureText(g[1]).width+10);
   x.fillStyle='rgba(0,0,0,.88)'; x.fillRect(W-w-2,yLabel-8,w,16);
   x.strokeStyle=g[0]; x.globalAlpha=.6; x.setLineDash([]); x.lineWidth=1;
   x.beginPath(); x.moveTo(kiri+lebarPlot,yLabel); x.lineTo(W-w-2,yLabel); x.stroke(); x.globalAlpha=1;
   x.fillStyle=g[0]; x.fillText(g[1],W-7,yLabel+4,kanan-12);
  });
 }
 x.restore();
 /* Bacaan candle terbentuk di DALAM chart (ikut ke overlay zoom
    mengambang karena fungsi gambar yang sama): tertutup terakhir
    + berjalan, pola/badan/konteks zona-S/R/arti singkat. */
 var bacaanCandle=null;
 (function(){
  var tertutupBars=bars.filter(function(c){return !c.jalan;});
  var jalanBars=bars.filter(function(c){return c.jalan;});
  var akhirT=tertutupBars[tertutupBars.length-1], sebelumT=tertutupBars[tertutupBars.length-2];
  var jalanC=jalanBars[jalanBars.length-1];
  var bT=akhirT?bacaCandle(akhirT,sebelumT):null;
  var bJ=jalanC?bacaCandle(jalanC,akhirT):null;
  if(!bT&&!bJ)return;
  var baris=[];
  if(bT)baris.push('Tertutup '+tf+': '+bT.pola+' · badan $'+n(bT.badan)+' ('+n(bT.persen,0)+'% rentang)');
  if(bJ)baris.push('Berjalan: '+bJ.pola+' · badan $'+n(bJ.badan)+' ('+n(bJ.persen,0)+'% rentang, belum final)');
  var acuanBacaan=jalanC||akhirT, bAcuan=bJ||bT;
  var konteks=konteksCandle(acuanBacaan.c,d,srLevel);
  if(konteks)baris.push(konteks);
  /* Hitungan jendela candle tertutup terakhir: hijau/merah/doji,
     total badan, dominan, beruntun. PROKSI dari candle saja —
     bukan jumlah buyer/seller sungguhan, tidak ada volume tick
     di data candle kita. */
  var jendela=tertutupBars.slice(-36), hijau=0,merah=0,dojiN=0,badanHijau=0,badanMerah=0;
  jendela.forEach(function(c){
   var b=Math.abs(c.c-c.o), r=Math.max(c.h-c.l,0.0001);
   if(b/r<=0.10)dojiN++;
   else if(c.c>c.o){hijau++;badanHijau+=b;}
   else{merah++;badanMerah+=b;}
  });
  var beruntun=0, arahAkhir=null;
  for(var iB=jendela.length-1;iB>=0;iB--){
   var cB=jendela[iB], aB=cB.c>cB.o?'hijau':cB.c<cB.o?'merah':'doji';
   if(arahAkhir===null)arahAkhir=aB;
   if(aB!==arahAkhir)break;
   beruntun++;
  }
  var dominan=badanHijau>badanMerah?'badan hijau lebih besar':badanMerah>badanHijau?'badan merah lebih besar':'badan imbang';
  baris.push(jendela.length+' candle tertutup terakhir: '+hijau+' hijau · '+merah+' merah · '+dojiN+' doji');
  baris.push('Total badan hijau $'+n(badanHijau)+' vs merah $'+n(badanMerah)+' — '+dominan+'; beruntun terakhir '+beruntun+' '+arahAkhir);
  baris.push('(proksi candle, bukan jumlah buyer/seller sungguhan)');
  baris.push('Arti: '+bAcuan.arti+' — fakta periode ini, bukan ramalan.');
  bacaanCandle={tertutup:bT,berjalan:bJ,konteks:konteks,baris:baris,hitungan:{jendela:jendela.length,hijau:hijau,merah:merah,doji:dojiN,badanHijau:badanHijau,badanMerah:badanMerah,beruntun:beruntun,arahAkhir:arahAkhir}};
  x.font='600 11px Geist,system-ui,sans-serif';
  var lebarMaks=Math.min(252,Math.max(180,lebarPlot-16)), bungkus=function(t){
   var kata=t.split(' '), hasil=[], kini='';
   kata.forEach(function(k){
    var coba=kini?kini+' '+k:k;
    if(x.measureText(coba).width>lebarMaks-16&&kini){hasil.push(kini);kini=k;}
    else kini=coba;
   });
   if(kini)hasil.push(kini);
   return hasil;
  };
  baris=baris.reduce(function(a,t){return a.concat(bungkus(t));},[]);
  var lebarKotak=Math.min(lebarMaks,Math.max.apply(null,baris.map(function(t){return x.measureText(t).width;}))+16);
  var tinggiKotak=baris.length*15+12;
  x.fillStyle='rgba(0,0,0,.78)'; x.strokeStyle='rgba(214,178,94,.55)'; x.lineWidth=1;
  x.beginPath();
  if(x.roundRect)x.roundRect(kiri+6,atas+6,lebarKotak,tinggiKotak,8); else x.rect(kiri+6,atas+6,lebarKotak,tinggiKotak);
  x.fill(); x.stroke();
  x.textAlign='left';
  baris.forEach(function(t,i){
   x.fillStyle=i===0?'#FFFFFF':'#D1D1D6';
   x.fillText(t,kiri+14,atas+24+i*15);
  });
 })();
 var jalanTampil=bars.filter(function(c){return c.jalan;});
 window.__rgjGrafik={tf:tf,candle:bars.length,tertutup:bars.length-jalanTampil.length,
  candleJalan:jalanTampil.map(function(c){return {t:c.t,o:c.o,h:c.h,l:c.l,c:c.c,resmi:!!c.resmi};}),
  tickMid:tick?tick.mid:null,bidAsk:bidAsk,zona:zonaDigambar,
  garis:garis.map(function(l){return l.teks;}),tepi:tepi.length,lo:lo,hi:hi,
  posisi:butir.filter(function(b){return b.jenis==='POSISI';}).length,
  rencana:butir.filter(function(b){return b.jenis==='RENCANA';}).length,
  rencanaTotal:rencanaTf.length,rencanaTidakDigambar:rencanaTidakDigambar,
  pandangan:{jumlah:bars.length,pan:grafikPandangan.pan,geserHarga:grafikPandangan.geserHarga,langkah:langkah},labelY:label.map(function(l){return Math.round(l.y);}),kanan:kanan,bacaanCandle:bacaanCandle,srOtomatis:srOtomatisDigambar,zonaBedah:zonaBedahDigambar};
 if(ket)ket.textContent=(bars.length-jalanTampil.length)+' candle '+tf+' tertutup'+(g.sumber?' · '+g.sumber:'')
  +(jalanTampil.length?' · '+jalanTampil.length+' candle berjalan garis putus disemai OHLC resmi sumber lalu digerakkan tick halaman (data resmi menang saat tertutup)':'')
  +' · garis putih harga tengah hidup, garis biru BID dan merah ASK efektif '+(tick?n(tick.bid)+' / '+n(tick.ask)+' (spread '+n(tick.spread,3)+(tick.lantaiDipakai?', lantai MT5 $0,35 dipakai, mentah '+n(tick.spreadMentah,3):'')+')':'—')
  +' · '+zonaDigambar+' zona, '+garis.length+' garis entry/TP/SL posisi bot (semua jalur, di semua timeframe)'
  +(tepi.length?' · '+tepi.length+' level jauh jadi penanda tepi':'')
  +(rencanaTidakDigambar?' · '+rencanaTidakDigambar+' rencana lagi tidak digambar (grafik maks 3 terdekat ke harga; semua ada di panel rencana)':'')
  +'. Seret grafik untuk geser waktu/harga, cubit dua jari atau tombol +/− untuk zoom, tombol Kini kembali ke harga terbaru.';
}

/* RAK 29a: mode volatilitas per jalur, angka server apa adanya. */
function umurDtk(ms){if(ms==null||!isFinite(ms))return '—';var d=ms/1000;if(Math.abs(d)<120)return n(d,1)+' dtk';if(Math.abs(d)<7200)return n(d/60,1)+' menit';return n(d/3600,1)+' jam';}
function isiPasarKesegaran(d){
 var pk=d.pasarDanKesegaran; if(!pk)return '<p class="kosong">Keadaan jam pasar belum tersedia dari server ini.</p>';
 var j=pk.jadwal||{};
 return '<p class="kecil2">'+esc(pk.definisi)+' <b>'+esc(pk.catatanPrimeXbt)+'</b></p>'
  +'<div class="baris"><div><b>'+(j.buka?'Pasar buka':'<span class="merah">Pasar tutup menurut jadwal umum ('+esc(j.jenis)+')</span>')+'</b>'
  +'<small>'+esc(pk.status)+'.<br>Sekarang '+esc(j.jamNewYork)+' · '+esc(j.sebab)
  +(j.berubahWib?'<br>'+(j.berubahJadi==='buka'?'Buka lagi':'Tutup')+' <b>'+esc(j.berubahWib)+'</b> menurut jadwal umum.':'')
  +'<br>Tick terakhir berumur <b>'+umurDtk(pk.umurTickMs)+'</b>. Saat tutup entry baru ditahan berlabel dan rencana tidak dikarang dari candle basi; posisi yang jalan tetap dipantau TP/SL-nya dari tick yang ada. <b>Bukti hidup mengalahkan jadwal hanya bila candle pemicu yang barusan tutup DAN tick sama-sama segar</b> — tick segar sendirian bisa kutipan beku yang diulang feed akhir pekan.</small></div>'
  +(j.buka?'':'<span class="lencana mati">TUTUP</span>')+'</div>'
  +['M1','M5'].map(function(tf){
    var g=(pk.jalur||{})[tf]; if(!g)return '';
    var c=g.cache;
    return '<div class="baris"><div><b>'+tf+' · kesegaran entry</b><small>'
     +'candle tertutup terakhir '+(g.candleTertutupTerakhirT?waktuWib(g.candleTertutupTerakhirT):'—')+' · berumur <b>'+umurDtk(g.umurCandleMs)+'</b> sesudah tutupnya (pemicu wajib ≤'+umurDtk(g.ambangCandleMs)+') · tick wajib ≤'+umurDtk(g.ambangTickMs)+' · bukti hidup jalur ini <b>'+(g.buktiHidup?'ada':'tidak cukup')+'</b>'
     +(c?'<br>Cache candle bersama: diambil '+(c.diambilAt?waktuWib(c.diambilAt):'belum')+' · umur cache '+umurDtk(c.umurCacheMs)+' · berlaku sampai '+(c.berlakuSampai?waktuWib(c.berlakuSampai):'—')+' ('+esc(c.sebabBerlaku||'')+')'
       +'<br>Jeda tutup candle → cache yang <b>sungguhan terukur</b>: terakhir <b>'+umurDtk(c.jedaTutupKeCacheTerakhirMs)+'</b> · median '+umurDtk(c.jedaTutupKeCacheMedianMs)+' · maks '+umurDtk(c.jedaTutupKeCacheMaksMs)+' dari '+c.sampelJeda+' candle berurutan sejak server jalan'
       +' · ambelan ke biquote '+c.panggilanMenitTerakhir+' semenit terakhir, '+c.panggilan5Menit+' dalam 5 menit (satu cache bersama grafik, agen, dan bot; single-flight)'
       +(c.galatTerakhir?'<br><b>Galat sumber terakhir:</b> '+esc(c.galatTerakhir):'')
      :'<br>Jeda cache belum dipajang server ini.')
     +'</small></div></div>';}).join('')
  +'<p class="kecil2">Cache tidak lagi TTL buta: masa berlakunya pagar umur lama (M1 15 dtk, M5 30 dtk — grafik tidak pernah lebih basi dari dulu) <b>dipotong batas tutup candle berikutnya + jeda sumber 1,5 dtk</b>, isinya diperiksa (candle barusan tutup hilang persis satu = ulangan cepat maks 3×; tertinggal jauh akhir pekan = tidak dikejar), galat sumber diberi jeda 5 dtk. Ambang segar dari rekaman nyata: celah tick hidup maks 1,6 dtk, jadi tick belasan detik itu feed tersendat, bukan harga yang boleh dibayar.</p>';
}
function isiVolatilitas(d){
 var v=d.volatilitas||{};
 return '<p class="kecil2">Harga panik sekarang <b>tetap terlihat</b>: tick spread di atas $10 tidak lagi dibuang membabi buta — yang harga tengahnya masih masuk akal masuk <b>berlabel spread lebar/panik</b> supaya grafik dan TP/SL tidak buta, yang rusak sungguhan (harga nol/negatif, ask di bawah bid, lompatan mustahil dari tick terakhir, spread absurd) tetap ditolak. Tapi bot <b>tidak membuka posisi baru di tengah ledakan</b>: mode ini aktif per jalur bila ATR14 kini ≥1,6× ATR khas jalurnya sendiri (median ATR14 sebelum 14 candle kini; ambang dikalibrasi candle biquote sungguhan 11 Des 2026 — hari turun ±2,95% rentang $99 itu rasio maksnya 1,87, dan ≥1,6× hanya muncul di satu episode ledakan; lot tetap 0,10 berarti risiko SL ikut ±1,6×) <b>atau</b> spread efektif ≥$1,05 (3× lantai $0,35 bukti MT5). Posisi yang sudah jalan tetap dipantau TP/SL-nya persis semula, SL tidak dipersempit, lot tidak berubah, dan semua gerbang lama tetap. Di MT5 SL long kena di BID, jadi spread panik yang melebar memang bisa mengenai SL walau harga tengah belum sampai — dicatat berlabel, bukan disembunyikan.</p>'
  +['M1','M5'].map(function(tf){
   var m=v[tf]; if(!m)return '<p class="kosong">'+tf+': belum dinilai.</p>';
   return '<div class="baris"><div><b>'+tf+' · '+(m.aktif?'<span class="merah">MODE VOLATILITAS AKTIF — posisi baru ditahan</span>':'mode volatilitas tidak aktif')+'</b>'
    +'<small>ATR14 kini <b>'+n(m.atrKini)+'</b> · ATR khas <b>'+(m.atrKhas==null?'belum bisa dinilai':n(m.atrKhas))+'</b>'
    +(m.rasio==null?'':' · rasio <b>'+n(m.rasio)+'×</b> (ambang '+n(m.ambangRasio,1)+'×)')
    +' · '+esc(m.catatanKhas||'')
    +'<br>spread efektif tick segar '+(m.spreadEfektif==null?'— (tick tidak segar, spread tidak dinilai)':'<b>$'+n(m.spreadEfektif,3)+'</b>')+' · ambang $'+n(m.ambangSpread)+' (3× lantai MT5)'
    +(m.aktif?'<br><b>Sebab:</b> '+esc(m.sebab)+'. Rencana bersenjata tetap hidup dan butuh candle pemicu baru sesudah mode lepas.':'<br>Entry jalur ini jalan dengan gerbang biasa (berita, RR, spread 0,15×ATR, jatah harian, margin, jeda SL).')
    +'</small></div>'+(m.aktif?'<span class="lencana mati">DITAHAN</span>':'')+'</div>';}).join('')
  +(d.tick&&d.tick.catatanTick?'<div class="bukti"><b>Tick terakhir ('+esc(d.tick.kualitas||'normal')+'):</b> '+esc(d.tick.catatanTick)+'.</div>':'');
}
function render(){
 var d=data; if(!d)return;
 var h='';
 if(!d.awet)h+='<div class="awas"><b>Penyimpanan belum awet.</b> Tanpa volume data, riwayat bot kertas ini hilang saat deploy/restart. Rapor jangka panjang baru bisa dipercaya sesudah volume terpasang.</div>';
 if(d.berkasPeringatan)h+='<div class="awas">'+esc(d.berkasPeringatan)+'</div>';
 (d.pagarAktif||[]).forEach(function(p){h+='<div class="awas"><b>Pagar aktif — '+esc(p.nama)+'.</b> '+esc(p.sebab)+'</div>';});
 ['M1','M5'].forEach(function(tf){var m=(d.volatilitas||{})[tf];if(m&&m.aktif)h+='<div class="awas"><b>Mode volatilitas '+tf+' aktif — posisi baru jalur ini ditahan.</b> '+esc(m.sebab)+'. Posisi yang sudah jalan tetap dipantau TP/SL-nya; SL tidak dipersempit, lot tidak berubah.</div>';});
 var pkTop=d.pasarDanKesegaran;
 if(pkTop&&pkTop.jadwal&&!pkTop.jadwal.buka)h+='<div class="awas"><b>'+esc(pkTop.status)+'.</b> '+esc(pkTop.jadwal.jamNewYork)+(pkTop.jadwal.berubahWib?' · buka lagi '+esc(pkTop.jadwal.berubahWib)+' menurut jadwal umum':'')+'. Entry baru ditahan berlabel; posisi yang jalan tetap dipantau tick yang ada. Rinciannya di panel Jam pasar, kesegaran &amp; jeda cache.</div>';
 if(d.kalenderGalat)h+='<div class="awas">Kalender berita tidak terbaca ('+esc(d.kalenderGalat)+') — entry baru ditahan sampai kalender kembali, karena tidak tahu bukan berarti aman.</div>';
 var selesai=d.putaran.selesai;
 var tombol;
 if(selesai)tombol='<button class="saklar nyala" id="saklar" '+(d.posisiJalan.length?'disabled':'')+'>'+(d.posisiJalan.length?'Tunggu posisi jalan selesai dulu':'Mulai putaran baru $100')+'</button><p class="kecil2">Putaran lama dibekukan di arsip, tidak dihapus. <b>Isi ulang otomatis aktif:</b> saldo habis/target tercapai, posisi jalan diselesaikan dulu lalu putaran diarsip utuh untuk pembanding dan putaran baru $100 mulai sendiri — tombol ini hanya cadangan manual.</p>';
 else if(d.hidup)tombol='<button class="saklar berhenti" id="saklar">■ Berhenti — jangan entry baru</button><p class="kecil2">Berhenti = tidak ada sinyal/entry baru. Posisi kertas yang sudah jalan <b>tetap dipantau</b> sampai TP/SL/batas waktu supaya rapornya utuh.</p>';
 else tombol='<button class="saklar nyala" id="saklar">▶ Jalankan lagi bot kertas</button><p class="kecil2">Posisi yang masih jalan tetap dipantau selama berhenti.</p>';
 var hi=d.hariIni;
 var pnlJalanAwal=d.posisiJalan.length&&d.posisiJalan.some(function(p){return p.pnlJalan==null;})?null
  :Math.round(jumlah(d.posisiJalan,'pnlJalan')*10000)/10000;
 /* Yang penting selalu di atas dan tidak dilipat: ekuitas, kemajuan,
    hasil total, hasil hari ini, saklar. Paragraf panjangnya pindah ke
    panel asumsi di bawah, angkanya tidak berubah. */
 if(d.modeBrutal)h+='<div class="awas"><b>MODE 5 BRUTAL LEBAR saldo $100 (kata Restu 14 Des 18.40 WIB).</b> Lot <b>2 tetap</b> ($1 gerak = $2), SL maks(2,50, 1,2×ATR), TP maks(4,00, 1,6×SL), jeda antar-entry 2 menit, re-entry langsung sesudah TP/SL, maks 6 posisi/4 searah, mengikuti candle naik/turun + balik arah cepat. Rem flip, saringan range, dan jeda kalah dicabut; gerbang berita USD berdampak tinggi + spread panik tetap. Risiko SL lantai $5,10 = 5,1% saldo per posisi, 6 terbuka $30,60 satu gelombang, 19 SL lantai beruntun menghabiskan saldo. <b>Simulasi candle hari ini jujur: menang 28-35%, impas butuh 38,5%, saldo simulasi habis ±2 jam</b> — lebar TP/SL membuat biaya kecil (11% jarak TP), bukan membuat arah akurat. Melawan H1 ditahan gerbang (audit 15 Des), pencatat sesi/kalender hanya dicatat. Putaran lama beku di arsip. Kertas saja, tanpa martingale.</div>';
 h+=kartu('Bot kertas XAU · putaran '+d.putaran.nomor+' · MODE 5 BRUTAL LEBAR · LOT 2 · KUNCI PROFIT TRAILING',
  '<p><span class="lencana '+(d.hidup&&!selesai?'hidup':'mati')+'">'+esc(d.status.toUpperCase())+'</span> '
  +'<span id="hidup-tick">'+teksTick(d.tick,!!(d.tick&&d.tick.segar))+'</span><span id="hidup-sambungan"></span></p>'
  +'<div class="ekuitas-besar">'+u(d.ekuitas)+' <small>realisasi = '+n(d.akun?d.akun.ekuitasCent:d.ekuitas*100,0)+' USC · dari 10.000 · target 20.000 USC · cent 1:2000</small></div>'
  +'<div class="hidup-ekuitas" id="hidup-ekuitas">'+teksEkuitasHidup(d.ekuitas,pnlJalanAwal,pnlJalanAwal==null?null:Math.round((d.ekuitas+pnlJalanAwal)*10000)/10000,d.posisiJalan.length)+'</div>'
  +'<div class="bilah" role="progressbar" aria-valuenow="'+d.kemajuanPersen+'" aria-valuemin="0" aria-valuemax="100"><i style="width:'+Math.max(0,Math.min(100,d.kemajuanPersen))+'%"></i></div>'
  +'<p class="kecil2">Kemajuan '+n(d.kemajuanPersen,1)+'% · sisa '+u(d.sisaKeTarget)+' ke target · puncak '+u(d.puncakEkuitas)+'. Ukuran dasar <b>2 lot cent = 2 ons tetap</b> Mode 5 (keputusan Restu 18.40; leverage 1:2000 hanya mengecilkan margin), jadi risiko ikut jarak SL: $1 jarak = $2. Target butuh $50 gerak harga bersih kumulatif di 2 ons — bot mengikuti momentum candle M1, dan satu posisi tidak boleh melewati sisa jatah brutal sampai modal habis ('+n((d.akun?d.akun.sisaJatahRugiHarian:0)*100,0)+' USC sekarang). Margin terpakai '+u(d.akun?d.akun.marginTerpakai:0,4)+' · bebas '+u(d.akun?d.akun.marginBebas:d.ekuitas,4)+' · stop-out 0%.</p>'
  +'<div class="angka">'
  +kotak('PnL bersih',u(d.statistik.gabungan.pnlBersih,4),'sesudah spread efektif + biaya perkiraan · drawdown terbesar '+u(d.drawdownTerbesar,4),warna(d.statistik.gabungan.pnlBersih))
  +kotak('Menang / kalah / impas',d.statistik.gabungan.menang+' / '+d.statistik.gabungan.kalah+' / '+d.statistik.gabungan.impas,(d.statistik.gabungan.persenAkurat==null?'belum ada posisi tertutup':n(d.statistik.gabungan.persenAkurat,1)+'% akurat · rata-rata '+tanda(d.statistik.gabungan.rataR,3)+'R'))
  +kotak('Entry total',d.entryTotal,'M1 '+d.entryPerJalur.M1+' · M5 '+d.entryPerJalur.M5+' · maks '+(d.maksPosisiTerbuka||6)+' terbuka, sekarang '+d.posisiJalan.length+'/'+(d.maksPosisiTerbuka||6)+' (pagar harian bisa menahan sebelum itu)')
  +kotak('Hari ini (WIB)',u(hi.pnlBersih,4),hi.entry+' entry · '+hi.menang+' menang · '+hi.kalah+' kalah · '+hi.impas+' impas · modal awal hari '+u(hi.modalAwalHari),warna(hi.pnlBersih))
  +'</div>'
  +(hi.akuratTerakhir?'<p>Terakhir: <b class="'+(hi.akuratTerakhir.vonis==='akurat'?'hijau':hi.akuratTerakhir.vonis==='meleset'?'merah':'')+'">'+esc(hi.akuratTerakhir.vonis)+'</b> — '+esc(hi.akuratTerakhir.tf)+' '+esc(hi.akuratTerakhir.sisi)+' kena '+esc(hi.akuratTerakhir.sebabTutup)+', '+tanda(hi.akuratTerakhir.r,3)+'R ('+u(hi.akuratTerakhir.pnl,4)+'), '+esc(hi.akuratTerakhir.kapan)+'.</p>':'<p class="kosong">Belum ada posisi tertutup. Bot hanya masuk bila candle pemicu tertutup benar-benar muncul — bukan tebakan arah.</p>')
  +tombol);
 var blokMode=kartuLipat('perbandingan-mode',(d.perbandinganMode||[]).length+' mode · analisis singkat',true)('Perbandingan singkat antar-mode',
  '<div class="gulir"><table><tr><th>Mode</th><th>Entry</th><th>Menang/Kalah</th><th>PnL</th><th>Biaya</th><th>Lot</th><th>TP/SL lantai</th></tr>'
  +(d.perbandinganMode||[]).map(function(m){return '<tr><td>'+esc(m.label)+'<br><small class="kecil2">putaran '+m.nomor+' · '+m.tertutup+' tertutup'+(m.persenAkurat==null?'':' · '+n(m.persenAkurat,1)+'% akurat')+'</small></td><td>'+m.entry+'</td><td>'+m.menang+'/'+m.kalah+'</td><td class="'+warna(m.pnlBersih)+'">'+u(m.pnlBersih,4)+'</td><td>'+u(m.biayaTotal,4)+'</td><td>'+(m.lot==null?'—':n(m.lot,2))+'</td><td>'+(m.tpMin==null?'—':n(m.tpMin))+'/'+(m.slMin==null?'—':n(m.slMin))+(m.jarakTpRata==null?'':'<br><small class="kecil2">rata-rata '+n(m.jarakTpRata)+'/'+n(m.jarakSlRata)+'</small>')+'</td></tr>';}).join('')
  +'</table></div><p class="kecil2"><b>Isi ulang otomatis + arsip pembanding:</b> tiap saldo habis (ekuitas ≤$5) atau target $200 tercapai, posisi jalan diselesaikan dulu, putaran itu diarsip utuh beserta potret parameter modelnya (lot, SL/TP, trailing, maks posisi, jeda, gerbang) untuk dibandingkan dengan putaran berikutnya, lalu putaran baru $100 mulai sendiri tanpa ketukan. Saklar berhenti tetap menang. '+(d.isiUlangOtomatis&&d.isiUlangOtomatis.terakhir?'Isi ulang otomatis terakhir: putaran '+d.isiUlangOtomatis.terakhir.dariPutaran+' → '+d.isiUlangOtomatis.terakhir.kePutaran+' ('+esc(d.isiUlangOtomatis.terakhir.jenisSelesai)+', ekuitas akhir '+u(d.isiUlangOtomatis.terakhir.ekuitasAkhir,4)+') pada '+esc(d.isiUlangOtomatis.terakhir.jamWib)+'. ':'Belum pernah isi ulang otomatis sejak fitur ini dipasang. ')+esc(d.risikoModeKetiga?d.risikoModeKetiga.catatan:'')+' Metode analisis singkat: arah besar EMA21 M5 + momentum candle + zona ringkas; alasan singkat tiap entry tercatat di posisi jalan dan sinyal terakhir.</p>');
 var bh=d.bayanganH1||{kelompok:{}};
 var blokBayanganH1=kartuLipat('bayangan-h1','searah '+(bh.kelompok.searah?bh.kelompok.searah.n:0)+' · melawan '+(bh.kelompok.melawan?bh.kelompok.melawan.n:0)+' · netral '+(bh.kelompok.netral?bh.kelompok.netral.n:0)+' tertutup',true)('Keadaan H1 — melawan ditahan gerbang, searah/netral brutal',
  '<p class="kecil2">Sejak 14 Des 17.29 WIB tiap entry dicatat keadaan <b>H1</b>-nya: arah dari harga vs EMA21 H1 + kemiringan EMA21, jarak ke EMA21 dalam $ dan ×ATR H1. <b>Melawan H1 ditahan gerbang sejak 15 Des 11.45 WIB</b> (putaran 8 n23 PnL -$55,16); searah/netral tetap masuk brutal, tanpa data H1 tidak menahan buta.'
  +(bh.kini?'<br>Keadaan H1 kini: <b>'+esc(bh.kini.arah.toUpperCase())+'</b> — '+esc(bh.kini.sebabArah)+'; harga '+n(bh.kini.harga)+' vs EMA21 H1 '+n(bh.kini.ema21)+', jarak '+(bh.kini.jarak>=0?'+':'')+n(bh.kini.jarak)+' ('+(bh.kini.jarakAtr>=0?'+':'')+n(bh.kini.jarakAtr,2)+'×ATR H1 '+n(bh.kini.atr)+').':'<br>Keadaan H1 kini belum terbaca'+(bh.galat?' ('+esc(bh.galat)+')':'')+'.')
  +'</p><div class="gulir"><table><tr><th>Entry terhadap H1</th><th>Tertutup</th><th>Menang/Kalah</th><th>Akurat</th><th>PnL</th><th>Rata-rata R</th><th>Terbuka</th></tr>'
  +[['searah','Searah H1'],['melawan','Melawan H1'],['netral','Netral H1'],['tanpa-data','Tanpa data H1']].map(function(p){var g=bh.kelompok[p[0]]||{n:0,menang:0,kalah:0,pnlBersih:0,terbuka:0};return '<tr><td>'+p[1]+(g.sampelKecil?'<br><small class="kecil2">sampel kecil n&lt;20 — belum vonis</small>':'')+'</td><td>'+g.n+'</td><td>'+g.menang+'/'+g.kalah+'</td><td>'+(g.persenAkurat==null?'—':n(g.persenAkurat,1)+'%')+'</td><td class="'+warna(g.pnlBersih)+'">'+u(g.pnlBersih,4)+'</td><td class="'+warna(g.rataR)+'">'+(g.rataR==null?'—':tanda(g.rataR,3))+'</td><td>'+g.terbuka+'</td></tr>';}).join('')
  +'</table></div><p class="kecil2">'+esc(bh.catatan||'')+' Cara membaca: baris <b>Melawan H1</b> adalah riwayat sebelum gerbang; sesudah gerbang, yang dinilai sinyal tertahan berlabel di jurnal sinyal.</p>');
 var bz=d.bayanganZona||{kelompok:{}}, zb=d.zonaBedah;
 var blokZonaBedah=kartuLipat('zona-bedah',zb?zb.waktu+' · '+zb.zona.length+' zona':'belum ada',true)('Zona bedah forensik — patokan bot, dicatat saja',
  zb?('<p class="kecil2">'+esc(zb.dasar)+'</p>'
  +zb.zona.map(function(z){return '<div class="baris"><div><b>'+esc(z.nama)+' '+n(z.a)+'–'+n(z.b)+'</b><small>'+esc(z.dasar)+'</small></div></div>';}).join('')
  +zb.skenario.map(function(sk){return '<p class="kecil2"><b>'+esc(sk.nama)+':</b> '+esc(sk.kemungkinan)+' Pembatal: '+esc(sk.pembatal)+'</p>';}).join('')
  +'<div class="gulir"><table><tr><th>Entry terhadap zona bedah</th><th>Tertutup</th><th>Menang/Kalah</th><th>PnL</th><th>Rata-rata R</th><th>Terbuka</th></tr>'
  +[['tp-menembus-tembok','TP menembus tembok'],['dekat-tembok','Dekat tembok (≤$2,50)'],['bebas','Bebas tembok'],['tanpa-data','Tanpa data']].map(function(p){var g=bz.kelompok[p[0]]||{n:0,menang:0,kalah:0,pnlBersih:0,terbuka:0};return '<tr><td>'+p[1]+(g.sampelKecil?'<br><small class="kecil2">sampel kecil n&lt;20 — belum vonis</small>':'')+'</td><td>'+g.n+'</td><td>'+g.menang+'/'+g.kalah+'</td><td class="'+warna(g.pnlBersih)+'">'+u(g.pnlBersih,4)+'</td><td class="'+warna(g.rataR)+'">'+(g.rataR==null?'—':tanda(g.rataR,3))+'</td><td>'+g.terbuka+'</td></tr>';}).join('')
  +'</table></div><p class="kecil2">'+esc(bz.catatan||'')+'</p>')
  :'<p class="kosong">Zona bedah belum terbaca.</p>');
 var blokCorong=kartuLipat('corong',d.corong.gabungan.dinilai+' dinilai · '+d.corong.gabungan.masuk+' masuk',false)('Corong sinyal — berapa yang benar-benar layak',
  '<p>Gerbang RR/zona/pemicu/berita/spread tidak dilonggarkan demi banyak entry. Ini corong jujurnya, dinilai per candle tertutup baru:</p>'
  +corongBaris('Gabungan',d.corong.gabungan)+corongBaris('M1',d.corong.M1)+corongBaris('M5',d.corong.M5));
 var blokPosisi=kartuLipat('posisi',d.posisiJalan.length+' terbuka'+(d.posisiJalan.length?' · '+u(jumlah(d.posisiJalan,'pnlJalan'),4):''),true)('Posisi sedang jalan', d.posisiJalan.length?d.posisiJalan.map(function(p){
   return '<div class="baris"><div><b>'+esc(p.tf)+' '+(p.sisi==='long'?'▲ long':'▼ short')+' · '+(p.lotCent!=null?n(p.lotCent,2)+' lot cent ('+n(p.ons,2)+' ons)':n(p.ons,4)+' ons lama')+'</b><small>entry '+n(p.entry)+' ('+(p.sisi==='long'?'ASK':'BID')+' '+n(p.entryTick)+', spread '+n(p.spreadEntry,3)+') · harga kini <span data-hidup-harga="'+esc(p.id)+'">'+n(p.hargaKini)+'</span> · SL '+n(p.sl)+(p.trailingAktif?' <b>(trailing terkunci, SL awal '+n(p.slAwal)+' digeser '+(p.trailingGeser||0)+'x, profit terkunci '+u(p.profitTerkunci,4)+')</b>':' (SL awal '+n(p.slAwal!=null?p.slAwal:p.sl)+', trailing aktif sesudah profit jarak $0,50)')+' · TP '+n(p.tp)+' · RR nyata 1 : '+n(p.rrNyata)+'<br>zona '+esc(p.jenisZona)+' '+n(p.zonaA)+'–'+n(p.zonaB)+' · '+p.sentuhan+' sentuhan · '+(p.utama?'utama':'lawan')+(p.labelPeranEntry?' · <b>'+esc(p.labelPeranEntry)+'</b>':'')+' · '+esc(p.sesi)+' · dibuka '+esc(p.bukaWib)+' · batas waktu '+waktuWib(p.batasWaktuAt)+'<br>risiko '+u(p.risikoDolar,4)+' · nilai posisi '+u(p.nilaiPosisi)+(p.margin!=null?' · margin '+u(p.margin,4)+' (1:2000, efektif '+n(p.leverageEfektif,1)+'× modal)':'')+(p.pagarUkuran&&p.pagarUkuran.length?' (dipagari '+esc(p.pagarUkuran.join(', '))+')':'')+' · MFE '+n(p.mfeJarak)+(p.mfeAt?' ('+waktuWib(p.mfeAt)+')':'')+' · MAE '+n(p.maeJarak)+(p.maeAt?' ('+waktuWib(p.maeAt)+')':'')+(p.pemicuFloatingTotal?' · '+p.pemicuFloatingTotal+' pemicu lain saat floating ('+(p.pemicuSaatFloating||[]).map(function(x){return x.tf+' '+x.sisi+' '+x.hasil;}).join(', ')+')':'')+(p.analisisSingkat?'<br><b>'+esc(p.analisisSingkat)+'</b>':'')+'<br>Dasar SL: '+esc(p.dasarSL)+'<br>Dasar TP: '+esc(p.dasarTP)+(p.dasarTpLawan?'<br><b>Lawan-pendek:</b> '+esc(p.dasarTpLawan)+'; tutup juga di pembatal candle tertutup '+n(p.pembatalLevel)+'.':'')+'</small>'+buktiPemicu(p)+'</div><b data-hidup-pnl="'+esc(p.id)+'" class="'+warna(p.pnlJalan)+'">'+(p.pnlJalan==null?'—':u(p.pnlJalan,4)+'<br><small>'+tanda(p.rJalan,3)+'R</small>')+'</b></div>';
  }).join(''):'<p class="kosong">Tidak ada posisi terbuka. Bot menunggu data pemicu muncul, tidak menebak arah.</p>');
 /* RAK 28g: semua rencana bersenjata terkelompok per jalur, terdekat
    ke harga kini di atas (jarak dihitung server dari tick yang sama),
    yang ditahan pagar berlawanan/jalur berlabel terus terang. */
 var blokRencana=kartuLipat('rencana',d.rencanaBersenjata.length+' bersenjata · maks '+(d.maksRencanaJalur||6)+'/jalur',false)('Rencana bersenjata — semua arah, data yang ditunggu',
  '<p class="kecil2">Bot menyiapkan rencana untuk <b>setiap kemungkinan arah dari zona nyata</b>: retest 2 zona terdekat per sisi + jebol-lalu-retest 1 per sisi, maks '+(d.maksRencanaJalur||6)+' per jalur. <b>Yang datanya muncul duluan yang masuk</b> — bukan ramalan, dan gerbang RR 1,3/spread/berita/jarak tidak dilonggarkan. Dua pemicu di candle yang sama diurutkan tertulis: RR lebih tinggi → sentuhan lebih banyak → retest sebelum jebol-lalu-retest → id; yang kalah dicatat berlabel. Sesudah entry, bot <b>terus menganalisis dari data, bukan dari minus</b>: <b>tambahan searah</b> hanya bila zona BARU yang berbeda melahirkan pemicu candle tertutup baru (zona yang sama tidak ditumpuk, minus saja tidak membuka apa pun, lot tetap 0,50 — bukan martingale); <b>satu lawan-pendek</b> (hedge scalp, maks '+(d.maksLawanPendek||1)+' bersamaan) hanya bila rencana berlawanan dari zona nyata benar-benar terpicu, dengan SL strukturalnya sendiri, TP maks 1,5×ATR, batas waktu M1 15 menit/M5 60 menit, dan tutup juga di pembatal candle tertutup — pendek-pendek saja. Sesudahnya rencana searah awal bersenjata lagi bila datanya muncul. Semua sampai <b>maks '+(d.maksPosisiTerbuka||6)+' posisi jalan total</b>, dan pagar sisa jatah rugi harian menghitung risiko <b>semua</b> posisi kotor (hedge tidak menambah jatah), jadi biasanya pagar itu yang menolak jauh sebelum penuh.</p>'
  +'<p class="kecil2"><b>Jujur:</b> rencana banyak berarti lebih sedikit menunggu skenario yang harganya sudah lewat, <b>bukan janji lebih untung</b>. Lebih banyak entry juga berarti lebih banyak biaya spread dan lebih cepat menyentuh pagar rugi harian. Jenis jebol-lalu-retest belum punya sampel dan belum terbukti akurat — corong dan rapor per jenis yang akan memvonisnya. <b>Tambahan + lawan-pendek juga bisa mempercepat RUGI:</b> tambahan menumpuk arah yang mungkin memang salah, lawan-pendek membayar spread kedua, dan di pasar bolak-balik kedua sisi bisa kena SL/pembatal bergantian. Peran tiap posisi dicatat di rapor per peran entry supaya seminggu ketahuan membantu atau menyakiti; n&lt;20 belum vonis.</p>'
  +(d.rencanaBersenjata.length?['M1','M5'].map(function(tf){
    var daftar=d.rencanaBersenjata.filter(function(r){return r.tf===tf;});
    if(!daftar.length)return '<p><b>'+tf+':</b> <span class="kecil2">tidak ada rencana bersenjata — zona nyata yang lolos gerbang memang belum ada, tidak dikarang.</span></p>';
    return '<p><b>'+tf+' · '+daftar.length+' rencana</b> <span class="kecil2">(terdekat ke harga kini di atas)</span></p>'
     +daftar.map(function(r){
      return '<div class="baris"><div><b>'+(r.sisi==='long'?'▲ long':'▼ short')+' · '+esc(r.labelJenis||r.jenisRencana||'retest')+' · '+(r.utama?'utama':'lawan')+'</b>'
       +(r.labelPeranBilaMasuk?' <span class="lencana">'+esc(r.labelPeranBilaMasuk)+'</span>':'')+(r.mustahilMasuk?' <span class="lencana mati">MUSTAHIL MASUK</span>':(r.ditahanSebab?' <span class="lencana mati">DITAHAN</span>':''))
       +'<small>jarak harga kini ke entry <b>'+(r.jarakKeEntry==null?'— (tick belum ada)':'$'+n(r.jarakKeEntry)+' ('+n(r.jarakKeEntryAtr)+'×ATR, harga tengah '+n(r.hargaKiniMid)+')')+'</b> · zona '+esc(r.jenisZona)+' '+n(r.zonaA)+'–'+n(r.zonaB)+' · '+r.sentuhan+' sentuhan · entry '+n(r.entry)+' · SL '+n(r.sl)+' · TP '+n(r.tp)+' · RR 1 : '+n(r.rrRencana)
       +(r.buktiJebol?'<br>Jebolan terbukti: candle tertutup '+n(r.buktiJebol.c)+' melewati '+n(r.buktiJebol.level)+' (buffer '+n(r.buktiJebol.buffer,3)+' = maks(0,1×ATR, spread efektif)); sumbu saja tidak pernah dihitung jebolan.':'')
       +'<br>ATR14 '+n(r.atr)+' · RSI14 '+n(r.rsi,1)+' · spread saat rencana '+n(r.spreadSaatRencana,3)+' · '+esc(r.sesi)+' · dibuat '+waktuWib(r.dibuatAt)+' · kedaluwarsa '+waktuWib(r.kedaluwarsaAt)+(r.warisan?' · rencana warisan sebelum multi-rencana (memang retest)':'')+(r.beritaDekat?'<br>Berita dekat: '+esc(r.beritaNama):'')
       +(r.mustahilMasuk?'<br><b class="merah">Peringatan:</b> '+esc(r.mustahilMasuk)+'. Ini BUKAN rencana yang bisa masuk — jangan ditunggu.':(r.ditahanSebab?'<br><b>Ditahan:</b> '+esc(r.ditahanSebab)+'. Tetap bersenjata; entry butuh candle pemicu baru sesudah pagar lepas.':''))
       +(r.analisisSingkat?'<br><b>'+esc(r.analisisSingkat)+'</b>':'')+'<br>Dasar SL: '+esc(r.dasarSL)+'<br>Dasar TP: '+esc(r.dasarTP)+'</small>'
       +'<div class="bukti"><b>Data yang ditunggu, bukan ramalan:</b> '+esc(r.pemicu)+'.<br><b>Pembatal:</b> '+esc(r.pembatal)+'. Tanpa candle tertutup itu, tidak ada entry.</div></div></div>';}).join('');
   }).join('')
  :'<p class="kosong">Tidak ada rencana bersenjata sekarang.</p>'));
 var blokAnalisis=kartuLipat('analisis','M1 + M5 · candle tertutup',false)('Analisis singkat AI sekarang', analisisKartu('M1',d.analisis.M1)+analisisKartu('M5',d.analisis.M5)
  +'<p class="kecil2">Likuiditas/tekanan kripto sengaja tidak dipakai untuk XAU spot: tidak ada buku order XAU dari sumber kita, jadi tidak dikarang. Zona dari candle tertutup, ATR, spread efektif, dan kalender berita saja.</p>');
 var pj=d.statistik.perJalur;
 var blokJalur=kartuLipat('total',d.entryTotal+' entry · '+tanda(d.statistik.gabungan.totalR,3)+'R',false)('Ringkasan total & per jalur', tabelTotal(d)+'<p><b>Rincian per jalur</b></p>'+['M1','M5'].map(function(tf){var s=pj[tf];
   return '<div class="baris"><div><b>'+tf+'</b><small>'+s.n+' tertutup · '+s.menang+'/'+s.kalah+'/'+s.impas+' menang/kalah/impas · '+(s.persenAkurat==null?'—':n(s.persenAkurat,1)+'% akurat')+' · rata-rata '+tanda(s.rataR,3)+'R · total '+tanda(s.totalR,3)+'R · profit factor '+(s.profitFactor==null?'—':n(s.profitFactor,3))+(s.profitFactorCatatan?' ('+esc(s.profitFactorCatatan)+')':'')+' · PnL '+u(s.pnlBersih,4)+(s.sampelKecil?'<br><b>Sampel kecil (n&lt;20) — belum bisa divonis.</b>':'')+'</small></div></div>';}).join('')
  +'<p class="kecil2">Ekuitas satu modal bersama $10 supaya target $20 jelas; statistik jalur tetap terpisah. Drawdown tertutup terbesar '+u(d.drawdownTerbesar,4)+'.</p>');
 var blokZona=kartuLipat('zona',(d.jumlahTertutup||0)+' tertutup · '+(d.statistik.potongan||[]).length+' potongan',false)('Rapor zona — potongan untuk memperbaiki aturan', d.statistik.potongan.map(function(g){
   if(!g.baris.length)return '<p><b>'+esc(g.nama)+':</b> <span class="kecil2">belum ada posisi tertutup.</span></p>';
   return '<p><b>'+esc(g.nama)+'</b></p><div class="gulir"><table><tr><th>Kelompok</th><th>n</th><th>Akurat</th><th>Rata-rata R</th><th>PnL</th></tr>'
    +g.baris.map(function(b){return '<tr><td>'+esc(b.kunci)+(b.sampelKecil?'<br><small class="kecil2">sampel kecil — belum bisa divonis</small>':'')+'</td><td>'+b.n+'</td><td>'+(b.persenAkurat==null?'—':n(b.persenAkurat,1)+'%')+'</td><td class="'+warna(b.rataR)+'">'+tanda(b.rataR,3)+'</td><td>'+u(b.pnlBersih,4)+'</td></tr>';}).join('')+'</table></div>';
  }).join(''));
 var dg=d.diagnostik;
 var blokDiag=kartuLipat('diagnostik',dg.slTotal+' SL · '+dg.nyarisTp+' nyaris TP',false)('Diagnostik SL/TP',
  '<div class="angka">'
  +kotak('SL lalu TP tersentuh',dg.slLaluTpTersentuh+' / '+dg.slBayanganSelesai,(dg.persenSlLaluTp==null?'bayangan selesai belum ada':n(dg.persenSlLaluTp,1)+'% dari bayangan selesai')+' · '+dg.slBayanganJalan+' bayangan masih jalan')
  +kotak('Nyaris TP lalu kalah',dg.nyarisTp+' / '+dg.kalahAtauWaktu,dg.persenNyarisTp==null?'belum ada posisi kalah/waktu':n(dg.persenNyarisTp,1)+'% mencapai ≥80% jarak TP')
  +kotak('Rata-rata MFE',tanda(dg.rataMfeR,3)+'R','gerak menguntungkan terjauh per posisi')
  +kotak('Rata-rata MAE',n(dg.rataMaeR,3)+'R','gerak melawan terjauh per posisi')
  +'</div><p class="kecil2">'+esc(dg.catatan)+'</p>'
  +isiKesimpulanFloating(d));
 /* RAK 29d: hitungan lipat menyebut pagar $0,20 apa adanya. */
 var sensKini=(d.sensitivitas||{}).kini||{};
 var sens020=(sensKini.skenario||[]).filter(function(x){return x.kunci==='entry-020';})[0];
 var blokSensitivitas=kartuLipat('sensitivitas',(sensKini.n||0)+' tertutup · entry $0,20 lebih buruk: '
  +(sens020&&sens020.bisa?(sens020.pnlUsc>0?'+':sens020.pnlUsc<0?'−':'')+n(Math.abs(sens020.pnlUsc),2)+' USC':'belum bisa dihitung')
  +(sensKini.sampelKecil?' · n<20 catatan':''),false)('Rapor sensitivitas — andaikata harganya lebih buruk (L461)', isiSensitivitas(d));
 var blokPelajaran=kartuLipat('pelajaran',d.pelajaran.length+' catatan',false)('Pelajaran otomatis','<ul>'+d.pelajaran.map(function(p){return '<li>'+esc(p)+'</li>';}).join('')+'</ul>');
 function potret(judul,p){return p?'<div class="baris"><div><b>'+esc(judul)+'</b><small>'+esc(p.kapan)+' · '+esc(p.tf)+' '+esc(p.sisi)+' · zona '+esc(p.jenisZona)+' '+p.sentuhan+' sentuhan · kena '+esc(p.sebabTutup)+' · entry '+n(p.entry)+' → '+n(p.hargaKeluar)+'</small></div><b class="'+warna(p.pnl)+'">'+tanda(p.r,3)+'R<br><small>'+u(p.pnl,4)+'</small></b></div>':'';}
 var perjalanan='<p>Mulai <b>'+esc(d.putaran.mulaiWib)+'</b> · sudah berjalan <b>'+lama(d.putaran.sudahBerjalanMs)+'</b> · '+d.entryTotal+' entry (M1 '+d.entryPerJalur.M1+', M5 '+d.entryPerJalur.M5+') · modal $100 → ekuitas '+u(d.ekuitas)+' → target $200 (sisa '+u(d.sisaKeTarget)+').</p>';
 if(selesai)perjalanan+='<p><b>'+esc(selesai.jenis)+'</b> pada <b>'+esc(selesai.jamWib)+'</b> sesudah <b>'+selesai.entryTotal+' entry</b> dalam <b>'+lama(selesai.lamaMs)+'</b>, ekuitas saat itu '+u(selesai.ekuitasSaatItu,4)+'. '+esc(selesai.sebab)+'</p>';
 perjalanan+='<div class="angka">'
  +kotak('Spread dibayar total',u(d.biayaTotal.spread,4),'bid/ask nyata, sudah di harga')
  +kotak('Selisih perkiraan',u(d.biayaTotal.selisihPerkiraan,4),'$0,05/ons per sisi')
  +kotak('Komisi',u(d.biayaTotal.komisiPerkiraan,4),'$0 resmi MT5 PrimeXBT')
  +kotak('Semua biaya',u((d.biayaTotal.spread||0)+(d.biayaTotal.selisihPerkiraan||0)+(d.biayaTotal.komisiPerkiraan||0),4),'sudah dipotong dari PnL')
  +'</div><p class="kecil2">'+esc(d.biayaTotal.catatan)+'</p>'
  +potret('Posisi terbaik',d.terbaik)+potret('Posisi terburuk',d.terburuk);
 if(d.arsip.length)perjalanan+='<p><b>Putaran lama (dibekukan):</b></p>'+d.arsip.map(function(a){
   return '<div class="baris"><div><b>Putaran '+a.nomor+' — '+esc(a.selesai?a.selesai.jenis:'selesai')+'</b><small>'+esc(a.labelModel||'')+'<br>'+esc(a.mulaiWib)+' → '+esc(a.selesai?a.selesai.jamWib:'—')+' · '+a.entryTotal+' entry · '+a.menang+'/'+a.kalah+'/'+a.impas+' · '+(a.persenAkurat==null?'—':n(a.persenAkurat,1)+'% akurat')+' · total '+tanda(a.totalR,3)+'R · ekuitas akhir '+u(a.ekuitasAkhir,4)+(a.puncakEkuitas!=null?' · puncak '+u(a.puncakEkuitas,4):'')+(a.rataMenang!=null?' · rata menang '+u(a.rataMenang,4)+' vs rata kalah '+u(a.rataKalah,4):'')+(a.parameterModel?'<br>Model: lot '+n(a.parameterModel.lotDasar,2)+' · SL '+n(a.parameterModel.slMin)+'-'+n(a.parameterModel.slMaks)+' · TP lantai '+n(a.parameterModel.tpMin)+' · trailing $'+n(a.parameterModel.trailingAktifJarak)+'/'+n(a.parameterModel.trailingJarak)+' · maks '+a.parameterModel.maksPosisiTerbuka+' posisi · jeda '+n(a.parameterModel.jedaAntarEntryMenit,0)+' mnt':'')+(a.selesai?'<br>'+esc(a.selesai.sebab):'')+'</small></div></div>';}).join('');
 var blokPerjalanan=kartuLipat('perjalanan','putaran '+d.putaran.nomor+' · '+d.arsip.length+' arsip',false)('Laporan perjalanan & arsip',perjalanan);
 var blokTabel=kartuLipat('tabel-posisi',(d.riwayatPosisi||[]).length+' posisi · semua kolom',false)('Tabel semua posisi tertutup', tabelPosisi(d.riwayatPosisi||[])
  +(d.riwayatPosisi&&d.riwayatPosisi.length?'<p><b>Bukti pemicu posisi terakhir</b></p>'+buktiPemicu(d.riwayatPosisi[0]):''));
 var blokSinyal=kartuLipat('sinyal',(d.jumlahSinyal||d.riwayatSinyal.length)+' sinyal tercatat',false)('Sinyal terakhir',
  (d.riwayatSinyal.length?d.riwayatSinyal.map(function(sg){
   var c=sg.candlePemicu;
   return '<div class="baris"><div><b>'+esc(sg.tf)+' '+esc(sg.sisi)+' · '+esc(sg.hasil)+'</b><small>'+esc(sg.jamWib||'')+' · '+esc(sg.sebab||'')
    +(sg.entry!=null?'<br>entry rencana '+n(sg.entry)+' · SL '+n(sg.sl)+' · TP '+n(sg.tp)+' · RR 1 : '+n(sg.rrRencana)+' · '+sg.sentuhan+' sentuhan · '+esc(sg.sesi||''):'')
    +(c?'<br>Candle pemicu tertutup '+waktuWib(c.t)+': O '+n(c.o)+' · H '+n(c.h)+' · L '+n(c.l)+' · C '+n(c.c):'')
    +'</small></div></div>';
  }).join(''):'<p class="kosong">Belum ada sinyal.</p>')
  +'<p class="kecil2">Ditampilkan 40 sinyal terakhir dari '+(d.jumlahSinyal||d.riwayatSinyal.length)+' yang tercatat putaran ini; corong di atas menghitung semuanya.</p>');
 var blokBukti=kartuLipat('bukti-mt5','1 lot = 1 ons · lantai spread $0,35',false)('Dasar bukti MT5 Restu', isiBuktiMt5(d));
 var blokUkuran=kartuLipat('ukuran','2 lot · $1 gerak = $2',false)('Ukuran 2 lot Mode 5 & risikonya', isiUkuran(d));
 var blokAsumsi=kartuLipat('asumsi','aturan, biaya, pagar',false)('Aturan & asumsi jujur',
  '<ul><li><b>Terbukti dari MT5 Restu sendiri</b> (panel bukti): cent Metals 1:2000 · fee 0% · stop-out 0% · 1 lot cent = 1 ons · lot 0,01 dipakai · spread nyata $0,35 pada 22.54 WIB. Resmi PrimeXBT: $10 = 1.000 USC, 1:2000 XAU/USD selama ekuitas di bawah $1.000.</li>'
  +'<li><b>Yang masih perkiraan/konvensi, berlabel:</b> langkah lot 0,01 (bukti hanya menunjukkan 0,01 dipakai) dan selisih eksekusi $0,05/ons/sisi (tidak ada di bukti). Baris sell 0,00 USC anomali tak terjelaskan, tidak dikarang sebabnya.</li>'
  +'<li>Uang bohongan $100 bersama, target $200, ukuran <b>dasar 2 lot cent = 2 ons tetap</b> (Mode 5 keputusan Restu 18.40), <b>tanpa martingale</b>. Leverage 1:2000 hanya mengecilkan margin, <b>tidak</b> membesarkan untung atau risiko — risiko = jarak SL × 2 ons ($1 jarak = $2; biaya $0,90/entry), dan pagar ekuitas-$5 menolak entry yang kelewat (panel ukuran). Ini bukan anjuran ukuran uang sungguhan.</li>'
  +'<li>Cepat secepat data nyata: evaluasi candle tiap 2 detik, TP/SL dipantau tick tiap 250 ms di sisi keluar nyata, gap apa adanya. Entry tetap hanya candle pemicu <b>tertutup dan segar</b> (M1 ≤30 dtk, M5 ≤90 dtk sesudah tutupnya) di tick segar (M1 ≤10 dtk, M5 ≤15 dtk) pada jam pasar — long bayar ASK efektif, short jual BID efektif. Cache candle sadar batas tutup (panel jam pasar), jeda tutup→cache-nya terukur dan dipajang, tidak dikarang lebih cepat. TP/SL posisi jalan tetap dari tick yang ada dengan pagar pantau 30 detik.</li>'
  +'<li>Harga tengah tick biquote, spread efektif maks(mentah, lantai $0,35 bukti satu tangkapan New York) — bukan feed PrimeXBT, spread sungguhan berubah per sesi/berita. Swap/bunga inap tidak dimodelkan (M1 maks 60 menit, M5 maks 4 jam).</li>'
  +'<li>Berita USD berdampak tinggi menahan entry 30 menit sebelum / 15 menit sesudah. Spread efektif &gt;0,15×ATR dilewati (lantai $0,35 butuh ATR ≥2,33). Tidak ada buku order XAU dari sumber kita.</li>'
  +'<li>Pagar: maks '+(d.maksPosisiTerbuka||6)+' posisi jalan total (bukan janji tercapai) · tambahan searah hanya zona baru + pemicu baru (minus tidak dibaca gerbang) · maks 1 lawan-pendek TP maks 1,5×ATR + pembatal · zona searah sama tidak dibuka dua kali · risiko baru + terbuka ≤ sisa jatah rugi harian · margin bebas wajib cukup · stop-out 0% · rugi harian 20% berhenti sisa hari · 4 SL beruntun jeda 2 jam · ekuitas ≤$0,50 modal habis · ≥$20 target tercapai. Putaran lama dibekukan utuh di arsip. Tidak ada klaim profit atau jaminan.</li></ul>'
  +'<p><b>'+esc(d.disclaimer)+'</b></p>');
 var blokHarian=kartuLipat('harian',(d.laporanHarian||[]).length+' hari',false)('Laporan harian (WIB)', tabelHarian(d));
 var blokGrafik='<section class="kartu sebaris"><div class="grafik-kepala"><h2>Grafik utama XAU · naik-turun real, posisi, entry, SL &amp; TP bot</h2>'
  +'<div class="tf-baris" role="group" aria-label="Ukuran menit grafik">'
  +GRAFIK_TF.map(function(tf){return '<button type="button" class="tf-tombol'+(grafikTf===tf?' aktif':'')+'" data-grafik-tf="'+tf+'" aria-pressed="'+(grafikTf===tf)+'">'+tf+'</button>';}).join('')
  +'</div><div class="grafik-alat" role="group" aria-label="Zoom grafik">'
  +'<button type="button" data-grafik-zoom="masuk" aria-label="Perbesar candle">＋ Zoom</button>'
  +'<button type="button" data-grafik-zoom="keluar" aria-label="Perkecil candle">− Zoom</button>'
  +'<button type="button" data-grafik-zoom="kini" aria-label="Kembali ke harga kini">⟲ Kini</button>'
  +'<button type="button" data-grafik-zoom="mengambang" aria-label="Buka zoom mengambang, chart besar sepenuh layar">⛶ Zoom Mengambang</button>'
  +'</div></div><div class="grafik-bungkus"><canvas id="grafik-bot" aria-label="Grafik candle XAU besar dengan garis bid ask spread dan entry SL TP posisi bot yang sedang jalan"></canvas>'
  +'<div class="hitung-mundur-candle" id="hitung-mundur-candle" title="Sisa waktu candle timeframe aktif sebelum tutup" aria-label="Hitung mundur penutupan candle"><span class="hm-tf">'+grafikTf+'</span><b>—</b></div></div>'
  +'<div class="legenda"><span><i style="background:rgba(48,209,88,.35)"></i>zona permintaan / long</span><span><i style="background:rgba(255,69,58,.35)"></i>zona penawaran / short</span><span style="color:#D6B25E">- - entry</span><span style="color:#30D158">- - TP</span><span style="color:#FF453A">- - SL</span><span style="color:#0A84FF"><b>━ BID tegas</b></span><span style="color:#FF453A"><b>━ ASK tegas</b></span><span>▭ pita spread</span><span>┄ harga tengah hidup</span><span>▭ candle berjalan (putus-putus)</span></div>'
  +'<p class="kecil2" id="grafik-ket" style="margin:6px 0 0">Memuat candle dari cache bot…</p></section>';
 /* Urutan Restu: penting di atas, rincian dilipat di bawahnya. */
 var volAktif=['M1','M5'].filter(function(tf){return (d.volatilitas||{})[tf]&&(d.volatilitas||{})[tf].aktif;});
 var blokVolatil=kartuLipat('volatilitas',volAktif.length?('AKTIF '+volAktif.join(' + ')+' · posisi baru ditahan'):'tidak aktif · ATR kini vs khas',volAktif.length>0)('Mode volatilitas & tick panik', isiVolatilitas(d));
 var pkBlok=d.pasarDanKesegaran||{};
 var blokPasar=kartuLipat('jam-pasar',pkBlok.jadwal?(pkBlok.jadwal.buka?'pasar buka · tick '+umurDtk(pkBlok.umurTickMs):'TUTUP '+pkBlok.jadwal.jenis+' · entry ditahan'):'jam pasar + cache',!!(pkBlok.jadwal&&!pkBlok.jadwal.buka))('Jam pasar, kesegaran & jeda cache', isiPasarKesegaran(d));
 var m5=d.mode5||{};
 var blokMode5=kartu('Mode 5 brutal lebar · saldo $100 · lot 2',
   '<div class="baris"><div><b>SL maks(2,50, 1,2×ATR) · TP maks(4,00, 1,6×SL) · jeda 2 menit · maks 6 posisi/4 searah</b><small>'+esc(m5.catatan||'')+'</small></div></div>');
 var bs=d.bayanganSesiKalender||{perSesi:{},perBerita:{}};
 function tabelBayangan(judul,kelompok,baris){return '<p><b>'+judul+'</b></p><div class="gulir"><table><tr><th>Kelompok</th><th>Tertutup</th><th>Menang/Kalah</th><th>Akurat</th><th>PnL</th><th>Rata-rata R</th><th>Terbuka</th></tr>'
  +baris.map(function(p){var g=kelompok[p[0]]||{n:0,menang:0,kalah:0,pnlBersih:0,terbuka:0};return '<tr><td>'+p[1]+(g.sampelKecil?'<br><small class="kecil2">sampel kecil n&lt;20 — belum vonis</small>':'')+'</td><td>'+g.n+'</td><td>'+g.menang+'/'+g.kalah+'</td><td>'+(g.persenAkurat==null?'—':n(g.persenAkurat,1)+'%')+'</td><td class="'+warna(g.pnlBersih)+'">'+u(g.pnlBersih,4)+'</td><td class="'+warna(g.rataR)+'">'+(g.rataR==null?'—':tanda(g.rataR,3))+'</td><td>'+g.terbuka+'</td></tr>';}).join('')
  +'</table></div>';}
 var blokBayanganSesi=kartuLipat('bayangan-sesi-kalender','sesi + kalender makro · dicatat saja',true)('Bayangan sesi + kalender makro — dicatat saja, bot tidak diubah',
  '<p class="kecil2">Sejak 14 Des 18.39 WIB tiap entry dicatat <b>sesi pasar, jam WIB, ATR, spread, dan kalender USD berdampak tinggi</b> terdekat/terakhir lewat. <b>Tidak menahan entry apa pun</b>; gerbang berita lama (tahan 30 menit sebelum–15 menit sesudah rilis besar) tetap persis.'
  +(bs.kini?'<br>Keadaan kini: sesi <b>'+esc(bs.kini.labelSesi)+'</b> '+esc(bs.kini.jamWibTeks)+' · ATR M1 '+(bs.kini.atr==null?'—':n(bs.kini.atr))+' · spread '+(bs.kini.spread==null?'—':n(bs.kini.spread,3))+(bs.kini.kalender&&bs.kini.kalender.berikut?'<br>USD berdampak tinggi berikutnya: <b>'+esc(bs.kini.kalender.berikut.nama)+'</b> '+esc(bs.kini.kalender.berikut.jamWib)+' ('+n(bs.kini.kalender.berikut.menitLagi,0)+' menit lagi).':'<br>USD berdampak tinggi berikutnya tidak terbaca di kalender yang ada.')+(bs.kini.kalender&&bs.kini.kalender.terakhir?'<br>Terakhir lewat: '+esc(bs.kini.kalender.terakhir.nama)+' '+esc(bs.kini.kalender.terakhir.jamWib)+' ('+n(bs.kini.kalender.terakhir.menitLalu,0)+' menit lalu).':''):'')
  +(bs.sumberKalender?'<br>Sumber kalender: '+esc(bs.sumberKalender.label||'')+(bs.sumberKalender.catatan?' — '+esc(bs.sumberKalender.catatan):'')+'.':'')
  +'</p>'
  +tabelBayangan('Hasil per sesi',bs.perSesi,[['asia','Asia'],['london','London'],['tumpang-tindih','Tumpang tindih London–New York'],['new-york','New York'],['malam-sepi','Malam sepi'],['tanpa-data','Tanpa data sesi']])
  +tabelBayangan('Hasil per kedekatan berita besar',bs.perBerita,[['dekat-sebelum','Dekat sebelum rilis (31–60 mnt lagi)'],['dekat-sesudah','Dekat sesudah jendela tahan lepas (rilis 16–75 mnt lalu)'],['jauh','Jauh dari berita besar'],['tanpa-data','Tanpa data kalender cukup']])
  +'<p class="kecil2">'+esc(bs.definisiSesi||'')+'</p><p class="kecil2">'+esc(bs.definisiBerita||'')+'</p><p class="kecil2">'+esc(bs.catatan||'')+' Cara membaca: bandingkan akurasi dan rata-rata R antar sesi dan antara dekat berita vs jauh; saringan sesi/berita baru layak dipasang bila satu kelompok jelas lebih buruk sesudah sampel cukup (n≥20).</p>');
 h+=blokGrafik+blokMode+blokMode5+blokBayanganH1+blokZonaBedah+blokBayanganSesi+blokPosisi+blokRencana+blokPasar+blokVolatil+blokBukti+blokUkuran+blokHarian+blokTabel+blokJalur+blokCorong+blokAnalisis+blokZona+blokDiag+blokSensitivitas+blokPelajaran+blokPerjalanan+blokSinyal+blokAsumsi;
 el.innerHTML=h;
 Array.prototype.forEach.call(el.querySelectorAll('[data-grafik-tf]'),function(t){
  t.addEventListener('click',function(){
   grafikTf=t.getAttribute('data-grafik-tf');
   grafikPandangan={jumlah:null,pan:0,geserHarga:0,skalaHarga:1};
   try{localStorage.setItem('rgj-pemilik-grafik-tf',grafikTf);}catch(e){}
   render(); if(Date.now()-grafikAt[grafikTf]>15000)muatGrafik();
  });
 });
 Array.prototype.forEach.call(el.querySelectorAll('[data-grafik-zoom]'),function(t){
  t.addEventListener('click',function(){
   var a=t.getAttribute('data-grafik-zoom');
   if(a==='masuk')zoomGrafik(0.7); else if(a==='keluar')zoomGrafik(1.45); else if(a==='mengambang')bukaZoomMengambang(); else resetPandanganGrafik();
  });
 });
 pasangSentuhGrafik(document.getElementById('grafik-bot')); sinkronTombolZoom();
 /* RAK 28f: angka hidup terakhir langsung diterapkan lagi sesudah
    render penuh, supaya layar tidak mundur ke tick laporan yang
    lebih tua. */
 terapkanHidup();
 gambarGrafik();
 perbaruiHitungMundur();
 if(Date.now()-grafikAt[grafikTf]>15000)muatGrafik();
 Array.prototype.forEach.call(el.querySelectorAll('[data-lipat-tombol]'),function(t){
  t.addEventListener('click',function(){
   var kunci=t.getAttribute('data-lipat-tombol'), kartuEl=t.closest('.kartu');
   var terbuka=kartuEl.classList.contains('lipat-tertutup');
   lipatPilihan[kunci]=terbuka;
   try{localStorage.setItem(LIPAT_KUNCI,JSON.stringify(lipatPilihan));}catch(e){}
   render();
  });
 });
 var b=document.getElementById('saklar');
 if(b)b.addEventListener('click',function(){
  if(sibuk)return; sibuk=true; b.disabled=true;
  var hidupBaru=!!(selesai||!d.hidup);
  /* Batas waktu 10 dtk (16 Des, tinjauan hasil-tidak-diketahui):
     tanpa signal, POST menggantung mengunci sibuk selamanya —
     tombol mati dan interval rapor ikut berhenti (!sibuk) sampai
     refresh. Abort TIDAK membuktikan server belum menjalankan
     saklar, jadi tidak ada klaim gagal dan tidak ada kirim ulang
     otomatis: jalur catch lama membaca balik kebenaran lewat
     muat(). Aman karena badan mengirim keadaan MUTLAK
     {hidup:true/false}, bukan toggle — server menetapkannya apa
     adanya, dan ketukan ulang sesudah baca balik tidak membalik
     keadaan atau menggandakan putaran (putaran selesai yang
     sudah mulai lagi hanya ditegaskan hidup=true). Pola sama
     muat(), bukan AbortSignal.timeout demi HP lama. */
  var ctrl=typeof AbortController!=='undefined'?new AbortController():null;
  var timer=ctrl?setTimeout(function(){try{ctrl.abort();}catch(e){}},10000):null;
  fetch('/api/pemilik/bot/saklar',ctrl?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({hidup:hidupBaru}),signal:ctrl.signal}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({hidup:hidupBaru})})
   .then(function(r){return r.json();}).then(function(j){if(timer)clearTimeout(timer);sibuk=false;if(j&&j.ok){data=j;render();}else{muat();}})
   .catch(function(){if(timer)clearTimeout(timer);sibuk=false;muat();});
 });
}
var muatJalan=false, muatLagi=false;
function muat(){
 if(muatJalan){muatLagi=true;return;}
 muatJalan=true;
 /* Batas waktu 10 dtk (16 Des): fetch rapor tanpa signal bisa
    menggantung di jaringan HP dan mengunci muatJalan selamanya —
    interval 15 dtk dan tanda keadaan berubah sesudahnya hanya
    menumpuk muatLagi, rapor Ruang Pemilik basi sampai refresh.
    GET ini idempoten, aman dibatalkan; abort membuat promise
    (termasuk baca body) reject, jalur catch lama berlaku, dan
    bendera dilepas di then terakhir supaya muat berikutnya jalan.
    Pola sama bqFetchJson index.html, bukan AbortSignal.timeout
    demi HP lama. POST saklar ikut pola ini sejak 16 Des 16.12
    sesudah tinjauan hasil-tidak-diketahui: keadaan mutlak +
    baca balik muat() di catch, tanpa kirim ulang otomatis. */
 var ctrl=typeof AbortController!=='undefined'?new AbortController():null;
 var timer=ctrl?setTimeout(function(){try{ctrl.abort();}catch(e){}},10000):null;
 fetch('/api/pemilik/bot',ctrl?{headers:{'Accept':'application/json'},signal:ctrl.signal}:{headers:{'Accept':'application/json'}}).then(function(r){return r.json();})
 .then(function(j){if(j&&j.ok){data=j;render();}else if(!data)el.innerHTML='<div class="galat">Rapor tidak bisa dibaca.</div>';})
 .catch(function(){if(!data)el.innerHTML='<div class="galat">Server belum menjawab. Coba muat ulang.</div>';})
 .then(function(){if(timer)clearTimeout(timer);muatJalan=false;if(muatLagi){muatLagi=false;muat();}});
}
muat();
/* Jangkar ember kedua TF dimuat sejak awal (cache bot, murah) supaya
   candle berjalan M1 dan M5 sama-sama berjangkar candle sumber,
   bukan menebak menit bulat untuk TF yang belum pernah dibuka. */
muatGrafik('M1'); muatGrafik('M5');
mulaiHidup();
/* RAK 28f: laporan penuh 5 detik -> +-15 detik (hemat baterai dan
   jaringan); harga/PnL/candle berjalan datang dari SSE, dan laporan
   tetap segera dimuat saat tanda tangan keadaan berubah atau halaman
   kembali terlihat. */
setInterval(function(){if(!document.hidden&&!sibuk)muat();},15000);
setInterval(function(){if(!document.hidden)muatGrafik();},15000);
window.addEventListener('resize',function(){gambarGrafik();});
document.addEventListener('visibilitychange',function(){if(!document.hidden){muat();gambarGrafik();}});
})();
</script>`;
    return deps.halaman('Ruang Pemilik', isi);
  }

  /* Candle grafik pemilik: cache evaluasi bot dulu (<20 dtk), baru
     ambilCandle server (yang sendirinya ber-cache) bila kosong/basi.
     Candle TERTUTUP resmi + candle BERJALAN resmi sumber (isOpen)
     dikirim terpisah sebagai `jalan`: halaman menyemai candle
     berjalannya dari OHLC resmi itu lalu memperbaruinya dari tick
     SSE. Bug 14 Des 17.18 WIB: jalan resmi dulu DIBUANG di sini,
     halaman hanya punya tick sejak dibuka/refreshed — sesudah harga
     jatuh $2 dalam semenit, refresh menyisakan candle berjalan
     mungil terpisah jauh di dasar grafik, refresh tidak menyembuhkan
     karena ekor menit itu memang tidak pernah dikirim. */
  async function dataGrafik(tf, now) {
    let c = cacheCandle[tf];
    if (!c || now - c.at > 20000) {
      const hasil = await deps.ambilCandle(tf);
      if (hasil && Array.isArray(hasil.bars) && hasil.bars.length)
        c = cacheCandle[tf] = { bars: hasil.bars, at: now, source: hasil.source || '' };
    }
    const langkah = { M1: 60000, M5: 300000, M15: 900000, M30: 1800000, H1: 3600000 }[tf] || 60000;
    const sah = (x) => x && [x.t, x.o, x.h, x.l, x.c].every(Number.isFinite);
    const bars = ((c && c.bars) || [])
      .filter((x) => sah(x) && x.t + langkah <= now && !x.open)
      .sort((a, b) => a.t - b.t).slice(-160)
      .map((x) => ({ t: x.t, o: bulat(x.o, 3), h: bulat(x.h, 3), l: bulat(x.l, 3), c: bulat(x.c, 3) }));
    const akhirTertutup = bars.length ? bars[bars.length - 1].t : null;
    const jalanMentah = ((c && c.bars) || [])
      .filter((x) => sah(x) && x.t <= now && x.t + langkah > now && (akhirTertutup == null || x.t > akhirTertutup))
      .sort((a, b) => b.t - a.t)[0] || null;
    const jalan = jalanMentah
      ? { t: jalanMentah.t, o: bulat(jalanMentah.o, 3), h: bulat(jalanMentah.h, 3),
          l: bulat(jalanMentah.l, 3), c: bulat(jalanMentah.c, 3), jalan: true, resmi: true }
      : null;
    return { ok: true, tf, bars, jalan, sumber: (c && c.source) || '', diambilAt: c ? c.at : null, sekarang: now };
  }

  function tangani(req, res, url) {
    const p = url.pathname;
    const ruteKita = p === '/pemilik' || p === '/api/pemilik/bot' || p === '/api/pemilik/bot/grafik'
      || p === '/api/pemilik/bot/hidup'
      || p === '/api/pemilik/bot/saklar' || p === '/api/pemilik/bot/evaluasi';
    if (!ruteKita) return false;
    if (deps.sessionRole(req) !== 'pemilik') {
      req.resume(); deps.sendJson(res, 404, { ok: false, error: 'tidak ditemukan' }); return true;
    }
    if (p === '/pemilik' && req.method === 'GET') { deps.kirimHalaman(req, res, 200, halamanPemilik()); return true; }
    if (p === '/api/pemilik/bot' && req.method === 'GET') { deps.sendJson(res, 200, laporan(Date.now())); return true; }
    /* RAK 28f: SSE tick hidup. Pemeriksaan pemilik di atas berlaku
       persis sama: tamu 404, tanpa sesi tidak pernah sampai sini. */
    if (p === '/api/pemilik/bot/hidup' && req.method === 'GET') return tanganiHidup(req, res);
    if (p === '/api/pemilik/bot/grafik' && req.method === 'GET') {
      const tfMinta = url.searchParams.get('tf');
      const tf = ['M1', 'M5', 'M15', 'M30', 'H1'].includes(tfMinta) ? tfMinta : 'M1';
      dataGrafik(tf, Date.now())
        .then((j) => deps.sendJson(res, 200, j))
        .catch((e) => deps.sendJson(res, 200, { ok: false, tf, bars: [], galat: String(e && e.message || e).slice(0, 160) }));
      return true;
    }
    if ((p === '/api/pemilik/bot/saklar' || p === '/api/pemilik/bot/evaluasi') && req.method === 'POST') {
      if (!deps.sameOrigin(req)) { req.resume(); deps.sendJson(res, 403, { ok: false, error: 'hanya dari terminal ini' }); return true; }
      deps.bacaBadanKecil(req, res, async (mentah) => {
        const now = Date.now();
        if (p === '/api/pemilik/bot/evaluasi') {
          await evaluasi(now); pantauTick(Date.now());
          deps.sendJson(res, 200, laporan(Date.now())); return;
        }
        let j;
        try { j = JSON.parse(mentah || '{}') || {}; } catch (_) { deps.sendJson(res, 400, { ok: false, error: 'JSON rusak' }); return; }
        if (typeof j.hidup !== 'boolean') { deps.sendJson(res, 400, { ok: false, error: 'hidup wajib true/false' }); return; }
        if (j.hidup && state.putaran.selesai) {
          if (state.posisi.length) { deps.sendJson(res, 409, { ok: false, error: 'posisi kertas yang jalan belum selesai; putaran baru menunggu rapornya utuh' }); return; }
          mulaiPutaranBaru(now);
        } else if (!j.hidup) {
          state.hidup = false;
          state.rencana.slice().forEach((r) => akhiriRencana(r, 'dibatalkan', 'saklar berhenti Restu — rencana bersenjata dibatalkan, posisi jalan tetap dipantau', now));
          simpan(true);
        } else { state.hidup = true; simpan(true); }
        deps.sendJson(res, 200, laporan(now));
      });
      return true;
    }
    req.resume(); deps.sendJson(res, 404, { ok: false, error: 'tidak ditemukan' }); return true;
  }

  if (deps.otomatis) {
    const awal = setTimeout(() => { evaluasi(Date.now()).catch((e) => console.log('[bot-kertas] evaluasi awal:', e.message)); }, 5000);
    const tEval = setInterval(() => { evaluasi(Date.now()).catch((e) => console.log('[bot-kertas] evaluasi:', e.message)); }, 2000);
    const tTick = setInterval(() => { try { pantauTick(Date.now()); } catch (e) { console.log('[bot-kertas] pantau tick:', e.message); } }, 250);
    [awal, tEval, tTick].forEach((t) => t.unref && t.unref());
  }

  return {
    tangani,
    /* RAK 29c: dipanggil server pada TIAP tick yang lolos pagar 29a,
       supaya spike TP/SL yang kena lalu kembali di antara poll
       250 ms tidak hilang. Interval 250 ms tetap jaring pengaman
       batas waktu/restart; pantauTick idempoten untuk tick sama. */
    tickBaru: (now) => pantauTick(now),
    laporanPantau, dataGrafik,
    _uji: {
      hitungAnalisis, statistik: ringkasPosisi, potongan, diagnostik, kesimpulanFloating, sensitivitasL461, pelajaran,
      sesiWib, ukuranPosisi, beritaMenghadang, hajarPpiAktif, labelNewsHajar, NEWS_HAJAR_PPI, derauSumbu, rencanaDari, laporan,
      evaluasi, pantauTick, periksaAkhir, pagarAktif, mulaiPutaranBaru, isiUlangOtomatisBilaSiap,
      keadaan: () => state,
      aturKeadaan: (patch) => { Object.assign(state, patch || {}); return state; },
      suntikRencana: (r) => {
        state.rencana.push(r);
        if (state.terakhirCandle[r.tf] == null || state.terakhirCandle[r.tf] < r.candleTerakhirT)
          state.terakhirCandle[r.tf] = r.candleTerakhirT;
        return r;
      },
      lupakanKalender: () => { kalenderCache = { at: 0, events: null, galat: '' }; },
      spreadEfektif, pnlHarga, ukurVolatilitas, modeVolatilitasDari, modeVolatilitas, jadwalPasarEmas, gerbangSegarEntry, umurTeks, dataGrafik, cacheCandle, potretHidup, pnlJalanPosisi, tandaKeadaan, mustahilMasukSpread, sebabMustahilSpread,
      keadaanHidup: () => ({ klien: klienHidup.size, intervalJalan: !!intervalHidup }), onsDariLotCent, risikoLotDasar, sisaJatahRugiHarian, BUKTI_MT5,
      cobaReentryCepat, cobaMomentumBerjalan, cobaMultiMetode, cobaEntry, geserTpDekatPicu, nilaiSlMenyusut, pastikanSlMenyusut, nilaiWprAo, rencanaMomentum, geserTrailing, jagaSlTidakMelebar, nilaiBayanganH1, raporBayanganH1, backfillBayanganH1, segarkanBayanganH1, sesiBayanganDari, nilaiBayanganSesiKalender, raporBayanganSesiKalender, backfillBayanganSesiKalender, ingatKalender, ambilKalender, cacheBayanganH1: () => cacheBayanganH1, emberM1: () => emberM1, perbaruiEmberM1,
      tetapan: { MODAL_AWAL, TARGET, LANTAI_HABIS, BRUTAL_SL_MIN, BRUTAL_TP_MIN, BRUTAL_SL_MAKS_ATR, BRUTAL_TP_MAKS_ATR, LOT_DASAR, LANTAI_SPREAD, LEVERAGE, LOT_MIN, LOT_LANGKAH, ONS_PER_LOT_CENT, MODEL_AKUN, JALUR, MAKS_RENCANA_JALUR, MAKS_POSISI_TERBUKA, MAKS_SEARAH_TERBUKA, JEDA_ANTAR_ENTRY_MS, JEDA_SL_SEARAH_MS, REM_FLIP_JEDA_MS, RANGE_EFISIENSI_MIN, TRAILING_AKTIF_JARAK, TRAILING_JARAK, TRAILING_LANTAI_PROFIT, BRUTAL_SL_MAKS, RANGE_CANDLE_M5, LOGIKA_PUTARAN, REENTRY_JEDA_SESUDAH_TUTUP_MS, MAKS_LAWAN_PENDEK, BATAS_LAWAN_PENDEK, TP_LAWAN_MAKS_ATR, AMBANG_RASIO_ATR_VOLATIL, AMBANG_SPREAD_VOLATIL, SAMPEL_KHAS_MIN, SAMPEL_KHAS_MAKS, AMBANG_SEGAR_ENTRY, BUKTI_HIDUP_TICK_MS, TP_GESER_SISA, TP_GESER_DEPAN, TP_GESER_CAP, SL_MENYUSUT_AMBANG_MFE }, migrasiBilaSiap, migrasiMinimKalahBilaSiap, sebabDitahan, bayanganLongSupply, bayanganKandidatEa, zonaSama, peranEntryDari,
    },
  };
}

module.exports = { buatBotKertas };
