// Persona 14 (2026-12-05): ic dusunce ertesi gece ayni haftalik lab hatirlatmasini baska sozcuklerle yeniden kurdu,
// 13 hafta ikiser mesaj gitti. Arka planda ayni saate ikinci sahip hatirlatmasi acilmaz; sahibinin istegi engellenmez.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { tools } from '../src/hands/tools.js';

const not = tools.find((t) => t.name === 'kendime_not');

test('kendime_not: arka planda ayni saate ikinci sahip hatirlatmasi kurulmaz (haftalik, farkli sozcuk)', () => {
  const store = openDb(':memory:');
  store.now = () => Date.parse('2027-02-01T20:05:00+03:00');
  const ilk = not.run({ ne_zaman: '2027-02-03T13:30', dusunce: 'Her çarşamba lab', sahibine: 'Ağ Laboratuvarı bugün 14:00’te, yarım saat kaldı.', tekrar: 'haftalik' }, { store, trigger: 'sahip' });
  assert.match(ilk, /Hatırlatma #1/);
  store.now = () => Date.parse('2027-02-02T23:30:00+03:00');
  const ikinci = not.run({ ne_zaman: '2027-02-03T13:30:00+03:00', dusunce: 'Lab için hatırlat', sahibine: 'Ağ Laboratuvarı 30 dakika sonra, 14:00\'te.', tekrar: 'haftalik' }, { store, trigger: 'icsel' });
  assert.match(ikinci, /zaten bir hatırlatma var \(#1/);
  // Bir hafta sonraki ayni saat de ayni hatirlatmadir
  const sonraki = not.run({ ne_zaman: '2027-02-10T13:30:00+03:00', dusunce: 'lab', sahibine: 'Lab yarım saat sonra.', tekrar: 'haftalik' }, { store, trigger: 'olay' });
  assert.match(sonraki, /zaten/);
  assert.equal(store.db.prepare('SELECT COUNT(*) n FROM intentions').get().n, 1);
  // Sahibin kendisi ayni saate baska bir sey isterse kurulur (ayni saatte iki ilac olabilir)
  assert.match(not.run({ ne_zaman: '2027-02-03T13:30', dusunce: 'ilaç', sahibine: 'Vitamin saatin.' }, { store, trigger: 'sahip' }), /Hatırlatma #2/);
});

// Persona 15 (2026-12-07): aylik kira hatirlatmasi (her ayin 1'i 09:00) ay icinde baska gunlerdeki 09:00 hatirlatmalarini
// engelledi (27 Mayis kargo, 25 Haziran doktor kontrolu). Aylik tekrar yalniz ayin ayni gununde cakisir.
test('kendime_not: aylik hatirlatma yalniz ayin ayni gununde cakisir', () => {
  const store = openDb(':memory:');
  store.now = () => Date.parse('2027-05-03T19:15:00+03:00');
  assert.match(not.run({ ne_zaman: '2027-06-01T09:00', dusunce: 'kira', sahibine: 'Bugün kira günü: 14.000 TL.', tekrar: 'aylik' }, { store, trigger: 'sahip' }), /Hatırlatma #1/);
  store.now = () => Date.parse('2027-05-27T02:30:00+03:00');
  assert.match(not.run({ ne_zaman: '2027-05-27T09:00:00+03:00', dusunce: 'kargo', sahibine: 'Bebek arabası bugün geliyor.' }, { store, trigger: 'olay' }), /Hatırlatma #2/);
  // Ayin 1'i 09:00: kira ile ayni an, kurulmaz
  assert.match(not.run({ ne_zaman: '2027-07-01T09:00:00+03:00', dusunce: 'kira', sahibine: 'Kira günü.', tekrar: 'aylik' }, { store, trigger: 'icsel' }), /zaten bir hatırlatma var \(#1/);
});
