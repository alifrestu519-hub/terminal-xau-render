# Penguatan server RGJPROJECT — referensi resmi (11 Desember 2026)

Pertanyaan Restu ke Google AI ("cara memperkuat server website") ditelusuri
ke sumber aslinya, bukan diambil mentah. Server kita Node.js di Railway,
bukan PHP — jadi PHP/SSD/BBR/database dari jawaban umum itu tidak berlaku.

## Sumber tepercaya yang dipakai

1. **Railway CDN** — https://docs.railway.com/networking/cdn
   CDN tersedia di SEMUA paket tanpa biaya tambahan, termasuk domain
   bawaan Railway, tetapi mati secara bawaan dan dinyalakan per service
   (Settings → Edge → Enable CDN Caching). Cache hit tidak menyentuh
   server dan tidak kena egress. PENTING: cookie BUKAN kunci cache dan
   tidak mematikan caching — yang menahan respons pribadi adalah
   `Cache-Control: private/no-store` atau `Set-Cookie`. SSE tidak pernah
   di-cache/dibuffer. Edge mengompresi Brotli/gzip. ETag didukung (304
   dari edge).
2. **Railway WAF / Under Attack Mode** — https://docs.railway.com/networking/waf
   Pertahanan DDoS/banjir bot sesuai kebutuhan: Settings → Edge → Under
   Attack Mode → pilih durasi → Activate. Pengunjung baru dicek browser
   sebelum menyentuh server.
3. **Railway Specs & Limits** — https://docs.railway.com/networking/public-networking/specs-and-limits
   Edge sudah HTTP/1.1 + HTTP/2, TLS, ±11.000 permintaan/detik per domain,
   mitigasi serangan jaringan lapisan 4 ke bawah. HTTP modern TIDAK perlu
   dibangun sendiri di Node.
4. **Railway Pricing/Plans** — https://docs.railway.com/pricing/plans dan
   https://docs.railway.com/pricing
   Trial: hibah sekali $5, 2 vCPU/1 GB. Hobby $5/bulan termasuk $5
   pemakaian; lebih dari itu bayar selisihnya. RAM $10/GB/bulan, CPU
   $20/vCPU/bulan, egress $0,05/GB. Jadi yang paling menghemat: memori
   kecil + egress kecil (kompresi, 304, CDN), bukan CPU besar.
5. **Node.js HTTP resmi** — https://nodejs.org/docs/latest-v25.x/api/http.html
   `headersTimeout`, `requestTimeout`, `keepAliveTimeout`,
   `maxHeaderSize`, `connectionsCheckingInterval` (bawaan 30 detik —
   batas 10 detik kita bisa telat diperiksa sampai 30 detik).
6. **web.dev HTTP Cache** — https://web.dev/articles/http-cache dan
   https://web.dev/articles/http-cache-security
   HTML tanpa versi: `no-cache` + ETag (selalu validasi, 304 murah);
   respons pribadi/bersesi: `private`; aset bernama tetap yang diganti
   namanya bila berubah: umur panjang + immutable.
7. **OWASP Node.js Security Cheat Sheet** (lewat ringkasan terperiksa
   https://omnistu.com/blog/nodejs-app-security-checklist/): jangan
   blokir event loop, batas ukuran permintaan, batas laju login, header
   keamanan, cookie HttpOnly/Secure/SameSite, pantau beban.
8. **Cloudflare** — https://developers.cloudflare.com/fundamentals/manage-domains/
   Paket Free $0 (CDN, DDoS, SSL), TETAPI wajib punya domain sendiri dan
   nameserver dipindah ke Cloudflare. Domain bawaan `up.railway.app`
   tidak bisa dimasukkan. `.com` di Cloudflare Registrar $11,17/tahun
   per November 2026 (harga pokok registry+ICANN; cek lagi di kasir).

## Keadaan kita sebelum RAK 24 (sudah kuat)

Sudah ada: cache hulu + dedupe + stale jujur (futProxy), Brotli/gzip HTML
pra-hitung, aset immutable 7 hari, batas laju per IP, rem tebakan sandi,
batas badan/URL/header/metode, timeout kepala+badan, batas SSE, header
keamanan + CSP laporan, penjaga crash, whitelist proxy, login HMAC.

Celah nyata yang ketemu: HTML `no-store` (457 KB mentah / 99 KB Brotli
dikirim UTUH tiap buka, tidak pernah 304), aset `readFileSync` per
permintaan (blokir event loop), JSON besar tanpa kompresi, `/healthz`
terkunci login (healthcheck Railway akan kena 401), tidak ada mati
anggun saat deploy, pemeriksaan timeout bawaan 30 detik.

## Diterapkan di kode (RAK 24, gratis)

- HTML `private, no-cache` + ETag per varian kompresi → 304 tanpa badan
  bila tidak berubah; sesi tetap diperiksa dulu; tidak pernah masuk CDN.
- Aset merek + manifest di memori sekali saat naik + ETag/304.
- JSON ≥1 KB Brotli/gzip, badan payload cache hulu dikompresi sekali
  (WeakMap); API tetap `no-store` (data pasar tidak di-cache bersama).
- `/healthz` publik minimal `{ok:true}`; rincian (memori, uptime, SSE,
  versi halaman, Node) hanya bersesi.
- SIGTERM/SIGINT anggun: tutup SSE, berhenti menerima, pagar 8 detik.
- `connectionsCheckingInterval: 5000`.

Sengaja TIDAK diubah: `keepAliveTimeout` 5 detik (perilaku kolam
sambungan edge Railway tidak terukur dari sini; menaikkannya menahan
soket lebih lama tanpa bukti untung), Redis (cache memori satu server
sudah cukup; Redis = service + biaya baru), HTTP/2 di Node (edge Railway
sudah), service worker (risiko halaman basi untuk terminal live),
replica banyak (keadaan likuidasi/SSE di memori akan pecah antar-replica).

## Butuh tangan Restu (urutan untung)

1. **Nyalakan CDN Railway — $0.** Railway → proyek → service
   terminal-xau-render → Settings → Edge → Enable CDN Caching ON.
   HTML Caching biarkan Auto (HTML kita private, tidak akan di-cache),
   Purge on Deploy biarkan bawaan. Untung: logo/font/ikon dari edge
   terdekat, egress turun. Jujur: karena halaman dan data kita bersesi,
   CDN hanya menolong aset — bukan sulap untuk seluruh terminal.
2. **Healthcheck Railway — $0.** Service → Settings → Deploy →
   Healthcheck Path isi `/healthz`. Deploy rusak tidak menggantikan
   deploy yang hidup.
3. **Under Attack Mode — $0, hanya saat diserang.** Settings → Edge →
   Under Attack Mode → durasi → Activate. Jangan dinyalakan harian
   (cek browser mengganggu).
4. **Batas belanja + pantau Usage — $0.** Workspace Settings → Usage:
   lihat perkiraan; pasang batas/alert yang tersedia sebelum trial
   habis. Keputusan bayar tetap Restu: Hobby $5/bulan termasuk $5
   pemakaian, selisih pemakaian di atas itu ditagih.
5. **Domain sendiri + Cloudflare Free — ±$11,17/tahun untuk .com,
   Cloudflare-nya $0.** Baru layak saat nama produk final / mau dijual:
   beli domain (Cloudflare Registrar paling jujur harganya), akun
   Cloudflare Free, nameserver otomatis bila beli di sana, tambah
   domain khusus di Railway, CNAME proxied (awan oranye). Catatan:
   domain khusus mungkin butuh paket Railway berbayar — cek di layar
   Restu sebelum beli apa pun. Keuntungan di atas CDN Railway: nama
   profesional, WAF/DDoS Cloudflare, aturan cache. Bukan kebutuhan
   sekarang.

## Vonis biaya jujur

Server kita kecil (uji lokal RSS ±76 MB, heap ±10 MB). Musuh biaya
sebenarnya RAM menyala 24 jam + egress; RAK 24 memotong egress berulang
(304 + kompresi JSON) dan CDN aset memotong sisanya. Angka tagihan
sebenarnya hanya dari halaman Usage Railway Restu — jangan dikarang.
