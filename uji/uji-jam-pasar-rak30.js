'use strict';
const fs=require('fs'),assert=require('assert');
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(x=>x[1]);
scripts.forEach((s,i)=>new Function(s)); // sintaks semua blok
const ids=[...html.matchAll(/ id="([^"]+)"/g)].map(x=>x[1]);
/* panduInput x4 adalah bawaan sebelum RAK30; jangan sembunyikan,
   tetapi ID baru wajib unik dan tidak ada dobel lain. */
const hitung={}; ids.forEach(id=>hitung[id]=(hitung[id]||0)+1);
assert.deepEqual(Object.keys(hitung).filter(id=>hitung[id]>1),['panduInput']);
['jamPasar','jamPasarStatus','jamPasarBerikut','jamPasarKini','jamPasarLiburKini','jamPasarRinci','jamPasarMingguan','jamPasarLibur','jamPasarSumber'].forEach(id=>assert.equal(hitung[id],1,id));
const els={}; const buat=()=>({textContent:'',innerHTML:'',className:'',hidden:false});
global.document={getElementById:id=>els[id]||(els[id]=buat())};
global.window={}; const intervalAsli=setInterval; global.setInterval=()=>0;
eval(scripts.find(s=>s.includes('RAK 30 — JAM PASAR BERANDA (skrip')));
global.setInterval=intervalAsli;
const U=window.__rgjJamPasarUji, ny=U.nyKeEpoch;
let n=0; const cek=(nama,fn)=>{fn();n++;console.log('ok',nama);};
const wib=t=>new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Jakarta',weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(t));
cek('EST Minggu 18.00 NY = Senin 06.00 WIB',()=>assert.match(wib(ny(2026,12,13,18)),/Mon.*06:00/));
cek('EDT Minggu 18.00 NY = Senin 05.00 WIB',()=>assert.match(wib(ny(2026,7,12,18)),/Mon.*05:00/));
cek('DST mulai 8 Mar 2026: buka Minggu sudah EDT 05.00 WIB',()=>assert.match(wib(ny(2026,3,8,18)),/Mon.*05:00/));
cek('DST selesai 1 Nov 2026: buka Minggu EST 06.00 WIB',()=>assert.match(wib(ny(2026,11,1,18)),/Mon.*06:00/));
cek('Sabtu tutup, berikut buka Minggu',()=>{const k=U.keadaan(ny(2026,12,12,12));assert.equal(k.status,'TUTUP');assert.equal(k.berikut.t,ny(2026,12,13,18));});
cek('Minggu 17.59 tutup, 18.00 buka',()=>{assert.equal(U.keadaan(ny(2026,12,13,18)-60000).status,'TUTUP');assert.equal(U.keadaan(ny(2026,12,13,18)).status,'BUKA');});
cek('Senin 17.30 jeda, berikut 18.00',()=>{const k=U.keadaan(ny(2026,12,14,17)+1800000);assert.equal(k.status,'JEDA HARIAN');assert.equal(k.berikut.t,ny(2026,12,14,18));});
cek('Kamis jeda ada, Jumat 17.00 tutup bukan jeda',()=>{assert.equal(U.keadaan(ny(2026,12,17,17)+1).status,'JEDA HARIAN');assert.equal(U.keadaan(ny(2026,12,18,17)).status,'TUTUP');});
cek('10 peristiwa sepekan terurut',()=>{const e=U.keadaan(ny(2026,12,14,12)).peristiwa;assert.equal(e.length,10);assert.ok(e.every((x,i)=>!i||x.t>e[i-1].t));});
cek('Natal peringatan CME tanpa mengubah status umum',()=>{U.gambar(ny(2026,12,25,12));assert.equal(els.jamPasarStatus.textContent,'BUKA');assert.equal(els.jamPasarLiburKini.hidden,false);assert.match(els.jamPasarLiburKini.textContent,/PrimeXBT belum terbukti/);});
cek('daftar libur + sumber jujur',()=>{U.gambar(ny(2026,12,12,12));assert.match(els.jamPasarLibur.innerHTML,/Natal/);assert.match(els.jamPasarSumber.innerHTML,/bukan jadwal resmi spot atau PrimeXBT/);});
cek('gaya hanya variabel ada',()=>{const css=html.slice(html.indexOf('RAK 30'),html.indexOf('</style>'));assert.doesNotMatch(css,/#[0-9a-f]{3,8}|gradient|rgba?\(/i);assert.match(css,/var\(--sans\)/);assert.match(css,/var\(--mono\)/);});
cek('tanpa fetch/bot di skrip RAK30',()=>{const s=scripts.find(x=>x.includes('RAK 30 — JAM PASAR BERANDA (skrip'));assert.doesNotMatch(s,/fetch\(|EventSource|bot-kertas|\/api\/pemilik/);});
console.log(`RAK30 ${n}/${n} lolos; ${scripts.length} blok skrip sintaks ok; ${ids.length} ID, dobel lama panduInput saja`);
