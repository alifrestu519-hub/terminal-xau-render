/* Zona hasil bedah forensik emas — satu sumber untuk grafik utama,
   grafik panel bot, dan pencatat bayangan zona bot. Diperbarui tiap
   audit tutup pasar (cron audit-forensik-bot-tutup-pasar 05.07 WIB).
   Bedah 14 Des 2026 21.04 WIB: candle nyata M1-harian, FOMC 9-10 Des
   (Fed naik 25bp ke 4,00-4,25%, dot 2027 median 4,6%), PPI 15 Des
   20.30 WIB (fc headline -0,2%, core +0,2%), Retail Sales 16 Des
   20.30 WIB (fc 0,0%/core -0,1%), ECB/BoE 17 Des + BoJ 18 Des
   diperkirakan naik 25bp, DXY +-105,5, yield 10Y +-4,90%, real
   yield +-2,8%, COT 8 Des spekulan net long 160.260 kontrak,
   bank sentral tetap membeli. Tanpa label buy/sell/wait: peta zona
   + skenario kemungkinan dengan pemicu/pembatal. */
(function (akar) {
  var ZONA_BEDAH = {
    waktu: '16 Des 2026 05.07 WIB audit tutup pasar (zona lama tetap riwayat)',
    hargaAcuan: 3705.3,
    dasar: 'Bedah luas 14 Des 21.04 WIB: FOMC hawkish (naik 25bp, dot 2027 4,6%) menekan emas dari puncak 3.854,38 (9 Des) ke lantai 3.641,42 (11 Des); DXY +-105,5-105,9 + yield 10Y +-4,88-4,90% angin lawan; PPI 15 Des 20.30 WIB (fc headline -0,2% s.d. -0,1%, core +0,2%, sebelumnya +0,3%/+0,3%) + Retail Sales 16 Des + ECB/BoE 17 Des + BoJ 18 Des penentu berikut. TAMBAHAN 23.33 WIB: DEMAND BAWAH/BATAL lama 3.675,47-3.680 tembus, jadi riwayat + supply retest. AUDIT TUTUP PASAR 15 Des 05.07 WIB: sesi New York tutup di 3.666,65; DEMAND BARU 3.663,12-3.665,70 ditembus sumbu ke 3.658,09 (04.27 WIB, menyentuh tepi atas LANTAI BERIKUT 3.653,54-3.658) lalu direbut kembali dan tutup jam 04 di 3.665,30, EMA21 M5 3.663,75 — demand baru bertahan sebagai reaksi, belum batal; H1 tetap turun (harga jauh di bawah EMA21 H1 3.686,78). Zona segar: PIVOT EMA21 M5 + SUPPLY REAKSI 3.667,11-3.669,90 dari puncak sapuan malam ini. Bot hanya mencatat bayangan zona + gerbang TP-tembus-tembok; tanpa label buy/sell/wait. AUDIT 16 Des 05.07 WIB: PPI Nov headline -0,1% m/m (fc -0,1/-0,2%), core +0,4% (fc +0,2%, panas); emas jatuh ke 3.672,33 (21 WIB) menembus DEMAND BAWAH/BATAL lama lalu direbut, naik menembus SUPPLY DEKAT 3.714-3.718, ditolak RESISTEN 3.722,77-3.727,57 di 3.726,80 (01 WIB), tutup 3.705,30 di dalam PIVOT lama 3.703,08-3.705,77. DEMAND 3.694,34-3.699,89 bertahan berulang. Zona segar: SUPPLY REAKSI 16.12 3.719,13-3.726,80 + DEMAND REAKSI PPI 3.672,33-3.683,96. Berikut: Retail Sales 16 Des 20.30 WIB, ECB/BoE 17 Des, BoJ 18 Des.',
    skenario: [
      { nama: 'PPI lebih panas dari forecast (core di atas +0,2%)', kemungkinan: 'dolar/yield naik, emas tertekan menguji demand 3.694-3.700 lalu lantai klaster 3.682-3.688; tutup H1 di bawah 3.675 membuka 3.641-3.654.', pembatal: 'harga merebut kembali pivot 3.703-3.706 dan bertahan di atasnya.' },
      { nama: 'PPI lebih dingin (headline/core di bawah forecast)', kemungkinan: 'dolar/yield turun, pantulan menguji supply 3.714-3.718 lalu 3.723-3.728; tutup H1 di atas 3.728 membuka 3.737-3.748.', pembatal: 'penolakan berulang di 3.714-3.718 dan kembali di bawah pivot.' },
      { nama: 'Lanjutan turun sesudah batal lama tembus (23.33 WIB)', kemungkinan: 'uji demand baru 3.663-3.666, tutup M5/H1 di bawahnya membuka lantai berikut 3.654-3.658 lalu demand dalam 3.641-3.648; pantulan retest supply lama 3.675-3.680.', pembatal: 'rebut kembali 3.680 dan bertahan di atasnya.' },
      { nama: 'PPI sesuai forecast', kemungkinan: 'range 3.682-3.728 berlanjut, sapuan dua tepi mungkin; penentu bergeser ke Retail Sales Rabu dan ECB/BoE Kamis.', pembatal: 'tutup H1 keluar range di salah satu sisi.' },
      { nama: 'Sesudah tutup 15 Des 05.07 WIB, sebelum PPI 20.30 WIB', kemungkinan: 'demand baru 3.663-3.666 bertahan sebagai reaksi sapuan 3.658,09; di atasnya supply reaksi 3.667-3.670 lalu supply retest lama 3.675-3.680; PPI panas membuka lagi lantai berikut 3.654-3.658 lalu demand dalam 3.641-3.648, PPI dingin membuka retest 3.675-3.680 lalu lantai klaster 3.682-3.688.', pembatal: 'tutup H1 di bawah 3.658 (reaksi demand gagal) atau tutup H1 di atas 3.680 (retest lama direbut).' }
      ,{ nama: 'Sesudah tutup 16 Des 05.07 WIB, sebelum Retail Sales 20.30 WIB', kemungkinan: 'tutup di pivot 3.703-3.706; di atas supply reaksi 3.719-3.727 lalu tembok atas 3.737-3.748, di bawah demand 3.694-3.700 lalu lantai klaster 3.682-3.688 dan demand reaksi PPI 3.672-3.684.', pembatal: 'tutup H1 di atas 3.727,57 atau di bawah 3.694,34.' }
    ],
    zona: [
      { nama: 'SUPPLY DEKAT', jenis: 'supply', a: 3714.15, b: 3718.41, dasar: 'Fib 0,618 ayunan 3.831,81-3.641,42 + puncak 19.45 hari ini 3.718,41 + sentuhan 3.714-3.716 siang' },
      { nama: 'RESISTEN', jenis: 'supply', a: 3722.77, b: 3727.57, dasar: 'Fib 0,618 ayunan 3.854,38-3.641,42 + puncak 12 Des 3.727,57' },
      { nama: 'PIVOT', jenis: 'pivot', a: 3703.08, b: 3705.77, dasar: 'Fib 0,618 gerak hari ini 3.747,74-3.675,47 + EMA21 H1 3.705,77' },
      { nama: 'DEMAND', jenis: 'demand', a: 3694.34, b: 3699.89, dasar: 'lembah 20.00 hari ini 3.694,34 + klaster lembah 3.699,89-3.703,64 pagi-siang, EMA21 M30 3.701,69 di tepi atas' },
      { nama: 'LANTAI KLASTER', jenis: 'demand', a: 3682.16, b: 3688.04, dasar: 'Fib 0,786 dua ayunan (3.682,16 + 3.686,99) + Fib 0,382 Nov-Des 3.691,01 dekat + lembah 11 Des 3.683,65 + 15.30 hari ini 3.688,04' },
      { nama: 'DEMAND BAWAH / BATAL', jenis: 'batal', a: 3675.47, b: 3680.0, dasar: 'lembah hari ini 3.675,47; tutup H1 di bawahnya membatalkan pantulan, berikut 3.641-3.654' },
      { nama: 'DEMAND BARU 23.33', jenis: 'demand', a: 3663.12, b: 3665.7, dasar: 'Fib 0,886 ayunan 3.854,38-3.641,42 = 3.665,70 + Fib 0,886 ayunan 3.831,81-3.641,42 = 3.663,12 + lembah nyata malam ini 3.664,98' },
      { nama: 'LANTAI BERIKUT 23.33', jenis: 'demand', a: 3653.54, b: 3658.0, dasar: 'Fib 0,886 ayunan hari ini 3.747,74-3.641,42 = 3.653,54 + skenario bedah lama 3.641-3.654 tepi atas' },
      { nama: 'DEMAND DALAM / BATAL BARU 23.33', jenis: 'batal', a: 3641.42, b: 3648.0, dasar: 'lantai 11 Des 3.641,42; tutup H1 di bawahnya membatalkan demand dalam, berikut ekstensi Fib 1,272 = 3.583,49' },
      { nama: 'TEMBOK ATAS', jenis: 'supply', a: 3736.61, b: 3747.74, dasar: 'Fib 0,5 ayunan 3.831,81-3.641,42 + EMA21 harian 3.737,52 + puncak hari ini 3.747,74' },
      { nama: 'PIVOT EMA21 M5 05.07', jenis: 'pivot', a: 3663.46, b: 3663.75, dasar: 'EMA21 M5 3.663,75 saat tutup pasar 15 Des 05.00 WIB + nilai EMA21 M5 3.663,46 pada entry 04.47-04.50 WIB; tutup jam 04 di 3.665,30 di atasnya' },
      { nama: 'SUPPLY REAKSI 16.12', jenis: 'supply', a: 3719.13, b: 3726.8, dasar: 'puncak NY 16 Des 01 WIB 3.726,80 di dalam RESISTEN lama lalu ditolak ke pivot; SUPPLY DEKAT lama 3.714-3.718 tembus' },
      { nama: 'DEMAND REAKSI PPI 16.12', jenis: 'demand', a: 3672.33, b: 3683.96, dasar: 'lembah sapuan PPI 15 Des 21 WIB 3.672,33 + lembah retest 22 WIB 3.683,96; direbut ke pivot dalam 3 jam' },
      { nama: 'SUPPLY REAKSI 05.07', jenis: 'supply', a: 3667.11, b: 3669.9, dasar: 'puncak sapuan 04.55 WIB 3.667,11 + puncak M5 01.55 WIB 3.669,90; dua long bot jalan 3.666,34/3.666,95 di tepi bawahnya saat pasar tutup' }
    ]
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = ZONA_BEDAH;
  akar.ZONA_BEDAH = ZONA_BEDAH;
})(typeof window !== 'undefined' ? window : globalThis);
