// Iliskiler ekrani: yakinlik halkasi, "baban" bicimi, yerlesimde cakisma olmamasi (public/iliski-gor.js) ve foto/halka kaydi.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../public/iliski-gor.js';
import { openDb } from '../src/core/db.js';
import * as I from '../src/memory/iliski.js';

const G = globalThis.IliskiGor;
const kisi = (tur, o = {}) => ({ id: 5, ad: 'Deneme', adlar: [], etiketler: [], baglar: tur ? [{ a: 5, b: 1, tur, b_tur: 'sahip' }] : [], ...o });

test('halka: aile içte, arkadaş ortada, iş ve diğerleri dışta; elle seçilen geçerli', () => {
  for (const t of ['babası', 'annesi', 'eşi', 'kız kardeşi', 'amcası', 'oğlu', 'kızı', 'teyzesi', 'kız arkadaşı', 'nişanlısı', 'father']) assert.equal(G.halka(kisi(t)), 0, t);
  for (const t of ['arkadaşı', 'yakın arkadaşı', 'sınıf arkadaşı', 'kankası', 'friend']) assert.equal(G.halka(kisi(t)), 1, t);
  for (const t of ['ev sahibi', 'muhasebecisi', 'müşterisi', 'iş arkadaşı', 'eski sevgilisi', 'hocası', 'karikatüristi', 'halaybaşı']) assert.equal(G.halka(kisi(t)), 2, t);
  assert.equal(G.halka(kisi(null, { etiketler: ['sınıf arkadaşı'] })), 1);
  assert.equal(G.halka(kisi(null, { ad: 'Babam' })), 0);
  assert.equal(G.halka(kisi(null, { ad: 'Kemal amca' })), 2, 'hitap aile sayılmaz');
  assert.equal(G.halka(kisi('babası', { halka: 2 })), 2, 'elle seçim');
  // Baskasinin babasi sahibinin ailesi degildir
  assert.equal(G.halka({ id: 5, ad: 'X', adlar: [], etiketler: [], baglar: [{ a: 5, b: 9, tur: 'babası', b_tur: 'kisi' }] }), 2);
});

test('öncelik: annesi, daha yeni konuşulan kuzenden önce gelir', () => {
  const l = [kisi('kuzeni', { id: 5, updated: 90 }), kisi('kız arkadaşının annesi', { id: 5, updated: 95, halka: null }), kisi('annesi', { id: 5, updated: 10 })];
  assert.equal(l.slice().sort(G.oncelik).find((v) => v.baglar[0].tur !== 'kız arkadaşının annesi').baglar[0].tur, 'annesi');
});

test('seninki: üçüncü kişi iyelik sahibine çevrilir', () => {
  const l = { babası: 'baban', annesi: 'annen', arkadaşı: 'arkadaşın', eşi: 'eşin', 'ev sahibi': 'ev sahibin', oğlu: 'oğlun', muhasebecisi: 'muhasebecin', polisi: 'polisin', çalışıyor: 'çalışıyor' };
  for (const [a, b] of Object.entries(l)) assert.equal(G.seninki(a), b);
  assert.equal(G.kim(kisi('babası'), 'en'), 'babası');
});

test('karşı taraf: eşi iki yönde de eşi; babanın sayfasında çocuk "çocuğu"', () => {
  assert.equal(G.karsi({ a: 2, b: 5, tur: 'eşi' }, 5), 'eşi');
  assert.equal(G.karsi({ a: 5, b: 2, tur: 'eşi' }, 5), 'eşi');
  assert.equal(G.karsi({ a: 5, b: 2, tur: 'babası' }, 5), 'çocuğu');
  assert.equal(G.karsi({ a: 5, b: 2, tur: 'hocası' }, 5), 'onun hocası');
});

test('yerleşim: portreler ve adlar birbirine ya da kenara binmez; kalabalıkta sığmayan düşer', () => {
  const uret = (n, b) => Array.from({ length: n }, (_, i) => ({ id: b + i, ad: ['Ece', 'Mehmet Usta', 'Aleksandra Nur', 'Can'][i % 4] }));
  for (const [w, h] of [[390, 740], [360, 560], [768, 900], [950, 720], [1600, 900], [700, 420]]) {
    for (const s of [[0, 0, 0], [1, 0, 0], [3, 3, 4], [5, 7, 9], [30, 30, 30]]) {
      const y = G.yerlestir(w, h, [uret(s[0], 0), uret(s[1], 100), uret(s[2], 200)]);
      const pw = y.ph * 20 / 27;
      const k = y.yer.map((p) => [p.x - pw / 2, p.y - y.ph / 2, p.x + pw / 2, p.y + y.ph / 2 + 20]);
      k.push([y.merkez[0] - y.sh * 10 / 27, y.merkez[1] - y.sh / 2, y.merkez[0] + y.sh * 10 / 27, y.merkez[1] + y.sh / 2 + 20]);
      k.forEach((a, i) => {
        if (i < y.yer.length) assert.ok(a[0] >= 0 && a[2] <= w && a[1] >= 0 && a[3] <= h, `${w}x${h} kenar`);
        for (let j = 0; j < i; j++) assert.ok(Math.max(a[0] - k[j][2], k[j][0] - a[2], a[1] - k[j][3], k[j][1] - a[3]) >= 0, `${w}x${h} ${s} çakışma`);
      });
      if (s[0] === 3 && h >= 720) assert.ok(y.yer.length >= 9, `${w}x${h}: ${y.yer.length}/10 kişi`);
    }
  }
});

test('foto ve halka: kaydedilir, geçersizi reddedilir, birleşince taşınır, silinince gider', () => {
  const s = openDb(':memory:');
  const a = I.tani(s, { ad: 'Aylin', tur: 'kisi' });
  const b = I.tani(s, { ad: 'Aylin Hanım', tur: 'kisi' });
  const veri = `data:image/jpeg;base64,${Buffer.from('x'.repeat(90)).toString('base64')}`;
  assert.throws(() => I.fotoYaz(s, b.id, 'data:text/html;base64,AAAA'), /Görsel/);
  assert.throws(() => I.fotoYaz(s, b.id, `data:image/jpeg;base64,${'A'.repeat(400_000)}`), /büyük/);
  assert.throws(() => I.fotoYaz(s, 9999, veri), /bulunamadı/);
  I.fotoYaz(s, b.id, veri);
  I.halkaYaz(s, b.id, 1);
  assert.throws(() => I.halkaYaz(s, b.id, 7), /Halka/);
  I.birlestir(s, a.id, b.id);
  assert.equal(I.fotolar(s)[a.id], veri);
  assert.equal(I.getir(s, a.id).halka, 1);
  assert.doesNotMatch(I.kart(s, a.id), /base64/, 'fotoğraf modele gitmez');
  I.halkaYaz(s, a.id, null);
  assert.equal(I.getir(s, a.id).halka, null);
  I.sil(s, { tur: 'varlik', id: a.id });
  assert.deepEqual(I.fotolar(s), {});
});
