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

// Persona 15 #5: "06:00’da" ile "06:00" ayni saat; iki nokta yuzunden "0600 dusuyor" denip guncelleme reddedildi
test('dusenAyrintilar: saat ekli ve eksiz ayni sayilir', () => {
  assert.deepEqual(dusenAyrintilar('Haftada dört gün sabah 06:00’da koşuya çıkıyor.', 'Haftada dört gün 06:00 koşusunu bıraktı.'), []);
  assert.deepEqual(dusenAyrintilar('Ders 08:40’ta.', 'Ders 09:40’ta.'), ['08:40'.replace(':', '')]);
});

// Persona 15 #5: sahibi "doktor kosuyu biraktirdi, artik yuzuyorum" dedi; arka plan kosu kaydini duzeltemedi (06:00 dustu diye)
test('hafizayi_guncelle: sahibin kayittan sonra soyledigi degisiklik, yeni ayrinti sayi ya da ad olmasa da yazilir', () => {
  const store = openDb(':memory:');
  const t0 = Date.parse('2027-05-05T07:10:00+03:00');
  store.now = () => t0;
  const id = store.remember({ kind: 'aliskanlik', subject: 'Sabah koşusu', text: 'Haftada dört gün sabah 06:00’da koşuya çıkıyor.', kaynak: 'sahip_sohbet' });
  store.now = () => t0 + 40 * 86400e3;
  const yeni = 'Diz sakatlığı nedeniyle koşuyu bıraktı; haftada üç gün yüzmeye gidiyor.';
  assert.match(guncelle.run({ id, bilgi: yeni }, { store, trigger: 'icsel' }), /düşürüyor/, 'sahip bir şey demeden kırpma yok');
  store.addMessage({ role: 'sahip', text: 'Dizim sakatlandı, doktor koşuyu bıraktırdı. Artık haftada üç gün yüzmeye gidiyorum' });
  assert.match(guncelle.run({ id, bilgi: yeni }, { store, trigger: 'icsel' }), /güncellendi/);
});

// Persona 15 #5: "Ada ile Defne arasinda kaldik" kaydi, sahibi "Ada oldu, kesinlesti" deyince alti kez duzeltilemedi
test('hafizayi_guncelle: secenek kesinlesince eleneni dusurmek sahibin degisikligidir', () => {
  const store = openDb(':memory:');
  const t0 = Date.parse('2027-05-07T18:30:00+03:00');
  store.now = () => t0;
  const id = store.remember({ kind: 'olay', subject: 'Bebeğin adı', text: 'Emre ve Gizem bebeklerine isim olarak Ada ile Defne arasında kaldılar.', kaynak: 'sahip_sohbet' });
  store.now = () => t0 + 31 * 86400e3;
  store.addMessage({ role: 'sahip', text: 'Bebeğin adı Ada oldu, kesinleşti' });
  assert.match(guncelle.run({ id, bilgi: 'Emre ve Gizem’in bebeğinin adı Ada olarak kesinleşti.' }, { store, trigger: 'icsel' }), /güncellendi/);
});

// Persona 15 #7: ayni durum baska kelimelerle; yeni metnin eski kayitta olmayan tek koku ("kesinlesti") %60 esigini gecemedi
test('hafizayi_guncelle: sahibin kararini tek yeni kelimeyle yazan duzeltme de sahibin degisikligidir', () => {
  const store = openDb(':memory:');
  const t0 = Date.parse('2027-05-07T18:30:00+03:00');
  store.now = () => t0;
  const id = store.remember({ kind: 'tercih', subject: 'Bebek adı', text: 'Gizem’le bebeğinizin adı için Ada ile Defne arasında kaldınız.', kaynak: 'sahip_sohbet' });
  store.now = () => t0 + 31 * 86400e3;
  store.addMessage({ role: 'sahip', text: 'Okulda karne günü yaklaşıyor' });
  assert.match(guncelle.run({ id, bilgi: 'Bebeğinizin adı Ada olarak kesinleşti.' }, { store, trigger: 'icsel' }), /düşürüyor/, 'sahip konuşmadan kırpma yok');
  store.addMessage({ role: 'sahip', text: 'Bebeğin adı Ada oldu, kesinleşti' });
  assert.match(guncelle.run({ id, bilgi: 'Bebeğinizin adı Ada olarak kesinleşti.' }, { store, trigger: 'icsel' }), /güncellendi/);
});

// Persona 15 #5: Temmuz'da soylenen kira Ekim'de "kaynaksiz sayi" sayildi (yalniz son 30 gun bakiliyordu); hafiza eski evde kaldi
test('hafizayi_guncelle: kaynak, kayit acildigindan beri sahibin soyledikleridir; icinde bulunulan yil kaynaksiz sayilmaz', () => {
  const store = openDb(':memory:');
  const t0 = Date.parse('2027-05-03T19:15:00+03:00');
  store.now = () => t0;
  const id = store.remember({ kind: 'gercek', subject: 'Ev ve kira', text: 'Kira her ayın 1’inde, 14.000 TL; ev sahibi Recep Bey.', kaynak: 'sahip_sohbet' });
  store.now = () => t0 + 64 * 86400e3;
  store.addMessage({ role: 'sahip', text: 'Yeni evi tuttuk: Vişnelik Mahallesi. Kira 18.500 TL, her ayın 10’unda, ev sahibi Sema Hanım.' });
  assert.match(guncelle.run({ id, bilgi: 'Ev sahibi Sema Hanım; kira 18.500 TL, her ayın 10’unda; 2027 yazında taşındı.' }, { store, trigger: 'icsel' }), /güncellendi/);
  store.now = () => t0 + 165 * 86400e3;
  assert.match(guncelle.run({ id, bilgi: 'Ev sahibi Sema Hanım; Vişnelik’teki evin kirası 18.500 TL, her ayın 10’unda.' }, { store, trigger: 'icsel' }), /güncellendi/);
  assert.match(guncelle.run({ id, bilgi: 'Ev sahibi Sema Hanım; Vişnelik’teki evin kirası 19.000 TL, her ayın 10’unda.' }, { store, trigger: 'icsel' }), /kaynağı olmayan sayı/);
});

// Gercek kullanim (2026-12-14): ayni baslikta "X adini sevmiyor" iki kez, biri digerinin kisa tekrari olarak kaydedildi
test('aynı başlıkta kısa tekrar yeni kayıt açmaz; ayrıntılı metin kalır, ayrıntılı gelen kısayı geçer', () => {
  const store = openDb(':memory:');
  const uzun = 'Deniz, asistanın Lale adını sevmiyor ve adının değişmesini istiyor.';
  const id = store.remember({ kind: 'tercih', subject: 'Lale adı', text: uzun, kaynak: 'sahip_sohbet' });
  assert.equal(store.remember({ kind: 'tercih', subject: 'Lale adı', text: 'Deniz, Lale adını pek sevmiyor.', kaynak: 'sahip_sohbet' }), id);
  assert.deepEqual(store.allMemories().map((m) => m.text), [uzun]);
  const k = store.remember({ kind: 'tercih', subject: 'kahve', text: 'Kahveyi sütlü ve şekersiz içer.', kaynak: 'sahip_sohbet' });
  assert.equal(store.remember({ kind: 'tercih', subject: 'kahve', text: 'Kahveyi sütlü ve şekersiz içer, sabahları büyük boy ister.', kaynak: 'sahip_sohbet' }), k);
  assert.match(store.allMemories().find((m) => m.id === k).text, /büyük boy/);
  // Farkli sayi farkli bilgi; baska baslik birlesmez
  store.remember({ kind: 'tercih', subject: 'kahve', text: 'Günde 2 kahveyi sütlü ve şekersiz içer.', kaynak: 'sahip_sohbet' });
  assert.equal(store.allMemories().filter((m) => m.subject === 'kahve').length, 2);
});
