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
    waktu: '14 Des 2026 21.04 WIB',
    hargaAcuan: 3703.5,
    dasar: 'Bedah luas 14 Des 21.04 WIB: FOMC hawkish (naik 25bp, dot 2027 4,6%) menekan emas dari puncak 3.854,38 (9 Des) ke lantai 3.641,42 (11 Des); hari ini 3.747,74 ditolak turun ke 3.675,47 lalu pantul ke kisaran 3.703. DXY 105,5 + yield 10Y 4,90% jadi angin lawan; PPI besok + Retail Sales Rabu + ECB/BoE/BoJ pekan ini penentu arah berikut. Zona dari ayunan H1/M30, klaster Fibonacci, EMA21 H1/M30, dan sentuhan berulang.',
    skenario: [
      { nama: 'PPI lebih panas dari forecast (core di atas +0,2%)', kemungkinan: 'dolar/yield naik, emas tertekan menguji demand 3.694-3.700 lalu lantai klaster 3.682-3.688; tutup H1 di bawah 3.675 membuka 3.641-3.654.', pembatal: 'harga merebut kembali pivot 3.703-3.706 dan bertahan di atasnya.' },
      { nama: 'PPI lebih dingin (headline/core di bawah forecast)', kemungkinan: 'dolar/yield turun, pantulan menguji supply 3.714-3.718 lalu 3.723-3.728; tutup H1 di atas 3.728 membuka 3.737-3.748.', pembatal: 'penolakan berulang di 3.714-3.718 dan kembali di bawah pivot.' },
      { nama: 'PPI sesuai forecast', kemungkinan: 'range 3.682-3.728 berlanjut, sapuan dua tepi mungkin; penentu bergeser ke Retail Sales Rabu dan ECB/BoE Kamis.', pembatal: 'tutup H1 keluar range di salah satu sisi.' }
    ],
    zona: [
      { nama: 'SUPPLY DEKAT', jenis: 'supply', a: 3714.15, b: 3718.41, dasar: 'Fib 0,618 ayunan 3.831,81-3.641,42 + puncak 19.45 hari ini 3.718,41 + sentuhan 3.714-3.716 siang' },
      { nama: 'RESISTEN', jenis: 'supply', a: 3722.77, b: 3727.57, dasar: 'Fib 0,618 ayunan 3.854,38-3.641,42 + puncak 12 Des 3.727,57' },
      { nama: 'PIVOT', jenis: 'pivot', a: 3703.08, b: 3705.77, dasar: 'Fib 0,618 gerak hari ini 3.747,74-3.675,47 + EMA21 H1 3.705,77' },
      { nama: 'DEMAND', jenis: 'demand', a: 3694.34, b: 3699.89, dasar: 'lembah 20.00 hari ini 3.694,34 + klaster lembah 3.699,89-3.703,64 pagi-siang, EMA21 M30 3.701,69 di tepi atas' },
      { nama: 'LANTAI KLASTER', jenis: 'demand', a: 3682.16, b: 3688.04, dasar: 'Fib 0,786 dua ayunan (3.682,16 + 3.686,99) + Fib 0,382 Nov-Des 3.691,01 dekat + lembah 11 Des 3.683,65 + 15.30 hari ini 3.688,04' },
      { nama: 'DEMAND BAWAH / BATAL', jenis: 'batal', a: 3675.47, b: 3680.0, dasar: 'lembah hari ini 3.675,47; tutup H1 di bawahnya membatalkan pantulan, berikut 3.641-3.654' },
      { nama: 'TEMBOK ATAS', jenis: 'supply', a: 3736.61, b: 3747.74, dasar: 'Fib 0,5 ayunan 3.831,81-3.641,42 + EMA21 harian 3.737,52 + puncak hari ini 3.747,74' }
    ]
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = ZONA_BEDAH;
  akar.ZONA_BEDAH = ZONA_BEDAH;
})(typeof window !== 'undefined' ? window : globalThis);
