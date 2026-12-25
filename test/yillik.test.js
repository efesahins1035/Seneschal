// Persona 15 #4: dogum gunleri ve yildonumu yalniz hafizaya yazildi, gundeme eklenmedi; hicbiri hatirlatilmadi
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { yillikGunler, yillikDenetle } from '../src/mind/yillik.js';

const T = (s) => Date.parse(`${s}+03:00`);
function kur(simdi) {
  const store = openDb(':memory:');
  store.now = () => T(simdi);
  const olaylar = [];
  return { store, olaylar, bus: { publish: (e) => olaylar.push(e) } };
}

test('yillikGunler: bir kayittaki birden cok ozel gun ayri bulunur; tek seferlik tarih yillik sayilmaz', () => {
  const g = yillikGunler([
    { id: 13, text: 'Gizem’in doğum günü 14 Haziran, Emre’nin annesinin doğum günü 3 Ekim; Emre ile Gizem’in evlilik yıldönümü 22 Eylül.' },
    { id: 20, text: '20 Mayıs 2027’deki doktor kontrolü iyi geçti.' },
  ]);
  assert.deepEqual(g.map((x) => [x.gun, x.ay]), [[14, 6], [3, 10], [22, 9]]);
});

test('yillikDenetle: iki gun kala ve gunu gelince birer kez; ayni gun iki kayitta yaziliysa tek olay; sabah 8 oncesi sessiz', () => {
  const { store, olaylar, bus } = kur('2027-06-12T07:00:00');
  store.remember({ kind: 'iliski', subject: 'Özel günler', text: 'Gizem’in doğum günü 14 Haziran, annesinin doğum günü 3 Ekim.' });
  store.remember({ kind: 'olay', subject: 'Gizem', text: 'Gizem’in doğum günü 14 Haziran.' });
  assert.equal(yillikDenetle(store, bus), 0);
  store.now = () => T('2027-06-12T10:00:00');
  assert.equal(yillikDenetle(store, bus), 1);
  assert.equal(yillikDenetle(store, bus), 0);
  assert.match(olaylar[0].text, /^Yıllık gün 2 gün sonra: "Gizem’in doğum günü 14 Haziran" \(hafıza #\d+\)\. Sahibine/);
  store.now = () => T('2027-06-13T10:00:00');
  assert.equal(yillikDenetle(store, bus), 0, 'ara gun yok');
  store.now = () => T('2027-06-14T09:00:00');
  assert.equal(yillikDenetle(store, bus), 1);
  assert.equal(olaylar[1].kind, 'bugun');
  store.now = () => T('2028-06-12T10:00:00');
  assert.equal(yillikDenetle(store, bus), 1, 'ertesi yil yeniden');
});

test('yillikDenetle: yil donumu araliktan (31 Aralik -> 1 Ocak)', () => {
  const { store, olaylar, bus } = kur('2027-12-30T10:00:00');
  store.remember({ kind: 'gercek', subject: 'Anma', text: 'Dedesinin ölüm yıldönümü 1 Ocak.' });
  assert.equal(yillikDenetle(store, bus), 1);
  assert.match(olaylar[0].text, /2 gün sonra/);
});

// Persona 16 #1: "Kaan'in dogum gunu 9 Mart, Nurten'in 27 Kasim, Ozan'in 2 Agustos" -> yalniz ilk tarih taniniyordu
test('yillikGunler: liste halinde yazilan ozel gunlerin hepsi bulunur; baska cumledeki tarih sayilmaz', () => {
  const g = yillikGunler([
    { id: 10, text: 'Ailenin doğum günleri: Kaan’ın doğum günü 9 Mart, Nurten’in 27 Kasım, Ozan’ın 2 Ağustos.' },
    { id: 11, text: 'Toplantı 5 Mayıs. Yıldönümümüz 22 Eylül, ilk buluşmamız 3 Nisan.' },
    { id: 12, text: 'Annemin doğum günü 1 Ocak, 15 Şubat’ta da ameliyat oldu ve hastanede uzun süre kaldı.' },
  ]);
  assert.deepEqual(g.map((x) => [x.gun, x.ay]), [[9, 3], [27, 11], [2, 8], [22, 9], [3, 4], [1, 1]]);
  assert.match(g[2].metin, /Ozan’ın 2 Ağustos \(doğum günü\)/);
});

test('dogum tarihi yalniz iliskilerde yaziliysa da hatirlatilir; yilli ve sayili yazim taninir', async () => {
  const { tani } = await import('../src/memory/iliski.js');
  const { store, olaylar, bus } = kur('2027-03-07T10:00:00');
  tani(store, { ad: 'Derya', tur: 'kisi', bilgi: '9 Mart 1998 doğumlu' });
  tani(store, { ad: 'Cem', tur: 'kisi', bilgi: 'Emekli öğretmen' });
  assert.equal(yillikDenetle(store, bus), 1);
  assert.match(olaylar[0].text, /2 gün sonra.*Derya.*9 mart.*ilişkiler #\d+/i);
  const g = (text) => yillikGunler([{ id: 1, text }]).map((x) => [x.gun, x.ay]);
  assert.deepEqual(g('Doğum tarihi 09.03.1970'), [[9, 3]]);
  assert.deepEqual(g("Kızı 3 Mart'ta doğdu"), [[3, 3]]);
  assert.deepEqual(g('2 Eylül’de doğmuş'), [[2, 9]]);
  assert.deepEqual(g('5 Mart 2027’de sınavı var'), []);
  assert.deepEqual(g('1970 doğumlu'), []);
});

test('yıllık günler: İngilizce doğum günü ve yıldönümü de tanınır; belirsiz sayı ve tek seferlik tarih tanınmaz', async () => {
  const { yillikGunler } = await import('../src/mind/yillik.js');
  const g = (text) => yillikGunler([{ id: 1, text }]).map((y) => `${y.gun}/${y.ay}`);
  assert.deepEqual(g("Ayla's birthday is March 9"), ['9/3']);
  assert.deepEqual(g('Our wedding anniversary: 21st of June.'), ['21/6']);
  assert.deepEqual(g('Can was born on August 2nd, 1998'), ['2/8']);
  assert.deepEqual(g("Mina's birthday is 5 May, Deniz's 27 November"), ['5/5', '27/11']);
  assert.deepEqual(g('Born 3/9/1970'), [], 'ay mı gün mü belli değil');
  assert.deepEqual(g('Meeting on March 9 at 10:00'), []);
  assert.deepEqual(g("Ayla'nın doğum günü 9 Mart"), ['9/3']);
});

test('yıllık günler: İngilizce "birthday is today" yanlış günde denirse yakalanır', async () => {
  const { yanlisYillikGun } = await import('../src/mind/yillik.js');
  const { openDb } = await import('../src/core/db.js');
  const store = openDb(':memory:');
  store.db.prepare("INSERT INTO memories(ts, updated, kind, subject, text) VALUES (1, 1, 'gercek', 'x', 'Ayla''s birthday is March 9')").run();
  const de = (gun) => yanlisYillikGun(store, "It's Ayla's birthday today.", Date.parse(`2027-03-${gun}T12:00:00Z`));
  assert.ok(de('12'));
  assert.equal(de('09'), null);
});
