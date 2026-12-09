// Persona 15 (2026-12-08): arka plan ayni kaydi 84 kez "duzeltti" (48'i ayni metin) ve iki kez kirpti;
// "Ev sahibi Sema Hanım" ve kira dustu, Ekim'de ev sahibinin adi bilinmedi.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb, dusenAyrintilar } from '../src/core/db.js';
import { tools } from '../src/hands/tools.js';

const guncelle = tools.find((t) => t.name === 'hafizayi_guncelle');
const hatirla = tools.find((t) => t.name === 'hatirla');
const EV = 'Emre Odunpazarı’nın Vişnelik Mahallesi’nde yaşıyor. Ev sahibi Sema Hanım; kira 18.500 TL, her ayın 10’unda.';

test('dusenAyrintilar: ozel ad ve sayi duser, ekli bicim dusmez', () => {
  assert.deepEqual(dusenAyrintilar(EV, 'Emre Odunpazarı’nda, Vişnelik Mahallesi’nde yaşıyor; kirası 18.500 TL, ayın 10’unda.'), ['Sema', 'Hanım']);
  assert.deepEqual(dusenAyrintilar(EV, `${EV} Taşınma 15 Temmuz’da oldu.`), []);
  assert.deepEqual(dusenAyrintilar('Taşınma 15 Temmuz.', 'Taşınma 16 Temmuz.'), ['15']);
});

test('hafizayi_guncelle: ayni metin yazilmaz', () => {
  const store = openDb(':memory:');
  const id = store.remember({ kind: 'gercek', subject: 'Yeni ev', text: EV, kaynak: 'sahip_sohbet' });
  const once = store.db.prepare('SELECT updated FROM memories WHERE id = ?').get(id).updated;
  store.now = () => once + 86400e3;
  assert.match(guncelle.run({ id, bilgi: `${EV} ` }, { store, trigger: 'icsel' }), /değişiklik yok/);
  assert.equal(store.db.prepare('SELECT updated FROM memories WHERE id = ?').get(id).updated, once);
});

test('hafizayi_guncelle: arka plan ozel adi ya da sayiyi dusuremez; sahip turu dusurebilir', () => {
  const store = openDb(':memory:');
  const id = store.remember({ kind: 'gercek', subject: 'Yeni ev', text: EV, kaynak: 'sahip_sohbet' });
  const kisa = 'Emre Odunpazarı’nın Vişnelik Mahallesi’nde yaşıyor.';
  assert.match(guncelle.run({ id, bilgi: kisa }, { store, trigger: 'icsel' }), /Güncellenmedi.*Sema/);
  assert.equal(store.db.prepare('SELECT text FROM memories WHERE id = ?').get(id).text, EV);
  // Ayrinti ekleyen duzeltme serbest
  assert.match(guncelle.run({ id, bilgi: `${EV} Taşınma 15 Temmuz’da.` }, { store, trigger: 'olay', event: { text: 'Taşındık, 15 Temmuz' } }), /güncellendi/);
  // Sahip "ev sahibi degisti" dediginde duzeltme yapilir
  assert.match(guncelle.run({ id, bilgi: 'Emre Vişnelik’te yaşıyor; ev sahibi artık Ali Bey, kira 18.500 TL.' }, { store, trigger: 'sahip' }), /güncellendi/);
});

test('hatirla birlesmesi: olaydan gelen kisa metin eski kaydin ayrintisini silmez', () => {
  const store = openDb(':memory:');
  const id = store.remember({ kind: 'gercek', subject: 'Yeni ev', text: EV, kaynak: 'sahip_sohbet' });
  hatirla.run({ tur: 'gercek', konu: 'Yeni ev', bilgi: 'Emre Odunpazarı’nın Vişnelik Mahallesi’nde yaşıyor, kira 18.500 TL her ayın 10’unda.' }, { store, trigger: 'icsel' });
  assert.equal(store.db.prepare('SELECT text FROM memories WHERE id = ?').get(id).text, EV);
});

// Persona 15: arka plan "Ada adi kesinlesti" kaydina "8 Haziran'da soylendi" ekledi (7'siydi): kaynakta olmayan sayi eklenmez
test('hafizayi_guncelle: arka plan kaynagi olmayan tarih ekleyemez', () => {
  const store = openDb(':memory:');
  const id = store.remember({ kind: 'olay', subject: 'Bebeğin adı', text: 'Bebeğin adı Ada olarak kesinleşti.', kaynak: 'sahip_sohbet' });
  assert.match(guncelle.run({ id, bilgi: 'Bebeğin adı Ada olarak kesinleşti; bu 8 Haziran 2027’de söylendi.' }, { store, trigger: 'icsel' }), /kaynağı olmayan.*8/);
  assert.match(guncelle.run({ id, bilgi: 'Bebeğin adı Ada olarak 7 Haziran’da kesinleşti.' }, { store, trigger: 'sahip' }), /güncellendi/);
});

// Persona 15 #4: tasininca arka plan "14.000 TL, Recep Bey" yerine sahibinin soyledigi "18.500 TL, Sema Hanim"i yazamadi (19 ret)
test('hafizayi_guncelle: sahibinin soyledigi yeni ayrinti eskisinin yerine gecebilir; kaynaksiz kirpma yine reddedilir', () => {
  const store = openDb(':memory:');
  const id = store.remember({ kind: 'gercek', subject: 'Ev', text: 'Kira 14.000 TL, her ayın 1’inde Recep Bey’e ödeniyor.', kaynak: 'sahip_sohbet' });
  assert.match(guncelle.run({ id, bilgi: 'Kira 18.500 TL, her ayın 10’unda Sema Hanım’a ödeniyor.' }, { store, trigger: 'icsel' }), /Güncellenmedi/);
  store.addMessage({ role: 'sahip', text: "Yeni evi tuttuk. Kira 18.500 TL, her ayın 10'unda, ev sahibi Sema Hanım." });
  assert.match(guncelle.run({ id, bilgi: 'Kira 18.500 TL, her ayın 10’unda Sema Hanım’a ödeniyor.' }, { store, trigger: 'icsel' }), /güncellendi/);
  assert.match(guncelle.run({ id, bilgi: 'Kira 18.500 TL.' }, { store, trigger: 'icsel' }), /düşürüyor: 10.*Sema/);
});
