import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dogalZaman, zamaniAyir } from '../src/core/dogal-zaman.js';
import { openDb } from '../src/core/db.js';
import { parseWhen } from '../src/hands/tools.js';

const TR = 'Europe/Istanbul';
const now = Date.UTC(2027, 0, 4, 9); // pazartesi 12:00
const yaz = (ms, tz = TR) => (ms == null ? null : new Date(ms).toLocaleString('sv-SE', { timeZone: tz }).slice(0, 16));
const z = (s, n = now, tz = TR) => yaz(dogalZaman(s, n, tz), tz);

test('dogal zaman: gun, saat, aksam, hafta gunu, ay (Turkce ve Ingilizce)', () => {
  const B = {
    'yarın 15:00': '2027-01-05 15:00', "Yarın 9'da": '2027-01-05 09:00', 'YARIN SAAT 15.30': '2027-01-05 15:30', 'yarın akşam 8': '2027-01-05 20:00', 'yarın sabah 8': '2027-01-05 08:00',
    'öbür gün 10:00': '2027-01-06 10:00', 'cuma 14:00': '2027-01-08 14:00', 'çarşamba günü 09:15': '2027-01-06 09:15', 'pazartesi 11:00': '2027-01-11 11:00', 'pazartesi 18:00': '2027-01-04 18:00',
    'haftaya salı 10:00': '2027-01-12 10:00', 'pazar 10:00': '2027-01-10 10:00', '15 Ocak 14:00': '2027-01-15 14:00', "15 Ocak'ta": '2027-01-15 23:59', '3 Ocak 10:00': '2028-01-03 10:00', '2 Şubat 2027 08:00': '2027-02-02 08:00',
    '18:00': '2027-01-04 18:00', '09:00': '2027-01-05 09:00', 'tomorrow 3pm': '2027-01-05 15:00', 'tomorrow at 3:30 pm': '2027-01-05 15:30', 'next monday 9am': '2027-01-11 09:00', 'January 15th 14:00': '2027-01-15 14:00',
    '12am': '2027-01-05 00:00', '2 saat sonra': '2027-01-04 14:00', 'yarım saat sonra': '2027-01-04 12:30', 'in 3 days': '2027-01-07 12:00', '1 hafta sonra': '2027-01-11 12:00', '1 ay sonra': '2027-02-04 12:00',
  };
  for (const [s, b] of Object.entries(B)) assert.equal(z(s), b, s);
});

test('dogal zaman: belirsiz ya da gecersiz metin tahmin edilmez', () => {
  for (const s of ['', 'bir ara', 'öğlen', 'yakında', '30 Şubat 10:00', '25:00', 'yarın 15:00-16:00', 'ayın sonu', 'cuma ya da cumartesi', 'gelecek ay 5', 'Mia tomorrow', '99', 'eylül']) assert.equal(dogalZaman(s, now, TR), null, s);
});

test('dogal zaman: yaz saati gecisinde duvar saati korunur', () => {
  const ny = 'America/New_York';
  assert.equal(z('tomorrow 9am', Date.UTC(2027, 2, 13, 17), ny), '2027-03-14 09:00');
  assert.equal(z('tomorrow 9am', Date.UTC(2027, 10, 6, 16), ny), '2027-11-07 09:00');
});

test('parseWhen: yilsiz metin 2001 olmaz, 30 Subat kaymaz, eski bicimler ayni', () => {
  assert.equal(yaz(parseWhen('yarin 9', now)), '2027-01-05 09:00');
  assert.equal(yaz(parseWhen('15 January 14:00', now)), '2027-01-15 14:00');
  assert.equal(parseWhen('2027-02-30', now), null);
  assert.equal(parseWhen('31.04.2027 10:00', now), null);
  assert.equal(parseWhen('2027-09', now), null);
  assert.equal(parseWhen('gelecek ay 5', now), null);
  assert.equal(yaz(parseWhen('2027-01-20T09:00:00Z', now)), '2027-01-20 12:00');
  assert.equal(parseWhen('+2h', now), now + 7200e3);
});

test('zamaniAyir: baslik ile zaman ayrilir; sure ve gun adi basligi bozmaz', () => {
  const a = (s) => { const r = zamaniAyir(s, now, TR); return [r.baslik, yaz(r.due)]; };
  const B = {
    'yarın 15:00 dişçi': ['dişçi', '2027-01-05 15:00'], 'Dişçi yarın saat 15:00': ['Dişçi', '2027-01-05 15:00'], 'dentist tomorrow 3pm': ['dentist', '2027-01-05 15:00'],
    '2 saat sonra ilacı al': ['ilacı al', '2027-01-04 14:00'], 'Proje teslimi, 15 Ocak': ['Proje teslimi', '2027-01-15 23:59'], 'cuma 14:00 - toplantı': ['toplantı', '2027-01-08 14:00'],
    'Cuma namazı': ['Cuma namazı', '2027-01-08 23:59'], 'gece 11 ilaç': ['ilaç', '2027-01-04 23:00'],
    '30 dk koşu': ['30 dk koşu', null], '1 hafta tatil': ['1 hafta tatil', null], 'bir saat ders': ['bir saat ders', null], 'Mart raporu': ['Mart raporu', null], 'gece 2 uçuş': ['gece 2 uçuş', null], 'dişçi': ['dişçi', null], '': ['', null],
  };
  for (const [s, b] of Object.entries(B)) assert.deepEqual(a(s), b, s);
});

test('panelden eklenen ayni adli kalem oncekinin tarihini ezmez; ayni zamanli kopya olusmaz', () => {
  const store = openDb(':memory:');
  const a = store.addAgenda({ title: 'Toplantı', due: 1000, ayri: true });
  const b = store.addAgenda({ title: 'Toplantı', due: 2000, ayri: true });
  assert.notEqual(a, b);
  assert.equal(store.addAgenda({ title: 'toplantı', due: 2000, ayri: true }), b);
  assert.equal(store.db.prepare('SELECT due FROM agenda WHERE id = ?').get(a).due, 1000);
});

test('dogal zaman: konusma dilindeki yazimlar', () => {
  const now = Date.parse('2026-12-25T19:30:00+03:00');
  const g = (s) => { const r = zamaniAyir(s, now, 'Europe/Istanbul'); return r.due == null ? null : [new Date(r.due + 3 * 3600e3).toISOString().slice(0, 16), r.baslik]; };
  const bekle = {
    'dişçi yarın 3te': ['2026-12-26T15:00', 'dişçi'], 'haftaya salı 10 da kargo': ['2026-12-29T10:00', 'kargo'],
    'yarın 9 buçukta ders': ['2026-12-26T09:30', 'ders'], 'akşam 9 buçuk dizi': ['2026-12-25T21:30', 'dizi'],
    'yarın 5e çeyrek kala otobüs': ['2026-12-26T16:45', 'otobüs'], "yarın 5'i 10 geçe tren": ['2026-12-26T17:10', 'tren'],
    'saat 5te toplantı': ['2026-12-26T17:00', 'toplantı'], 'sabah 6da kalk': ['2026-12-26T06:00', 'kalk'],
    '24.01.2027 14:00 sınav': ['2027-01-24T14:00', 'sınav'], '24/1 sınav': ['2027-01-24T23:59', 'sınav'],
    'ayın 5i kira': ['2027-01-05T23:59', 'kira'], 'ayın 31i kira': ['2026-12-31T23:59', 'kira'],
    'yarın öğlen yemek': ['2026-12-26T12:00', 'yemek'], '2 buçuk saat sonra çay': ['2026-12-25T22:00', 'çay'],
    'yarın gece yarısı yayın': ['2026-12-26T23:59', 'gece yarısı yayın'], 'tomorrow morning 8 run': ['2026-12-26T08:00', 'run'],
  };
  for (const [s, b] of Object.entries(bekle)) assert.deepEqual(g(s), b, s);
  for (const s of ['3 te 1 indirim', '15 de al', '30/2 olmaz', '45.13.2027 x', '24/7 nöbet']) assert.equal(g(s), null, s);
});

test('dogal zaman: yaz saati gecis gununde saatsiz tarih ayni gunun sonudur', () => {
  const g = (s, now, tz) => new Date(dogalZaman(s, Date.parse(now), tz)).toLocaleString('sv-SE', { timeZone: tz });
  assert.equal(g('yarın', '2027-03-27T12:00+01:00', 'Europe/Berlin'), '2027-03-28 23:59:59');
  assert.equal(g('tomorrow', '2027-03-13T12:00-05:00', 'America/New_York'), '2027-03-14 23:59:59');
  assert.equal(g('yarın', '2027-10-30T12:00+02:00', 'Europe/Berlin'), '2027-10-31 23:59:59');
  assert.equal(g('yarın 9:00', '2027-03-27T12:00+01:00', 'Europe/Berlin'), '2027-03-28 09:00:00');
});
