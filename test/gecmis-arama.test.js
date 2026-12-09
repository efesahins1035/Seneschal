// Persona 15 (2026-12-08): Ekim'de "Haziran sonunda neredeydim?" sorusu cevapsiz kaldi: Antalya semineri hafizaya
// yazilmamisti, konusma 90 gun sinirinin disindaydi, biten gundem kalemi ve takvim aranmiyordu.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { tools } from '../src/hands/tools.js';

const ara = tools.find((t) => t.name === 'hafizada_ara');
const T = (s) => Date.parse(`${s}+03:00`);

test('hafizada_ara: eski konusma, biten gundem ve gecmis takvim bulunur', () => {
  const store = openDb(':memory:');
  store.now = () => T('2027-06-22T20:00:00');
  store.addMessage({ role: 'sahip', text: "28 Haziran - 2 Temmuz arası Antalya'da fizik semineri var, oradayım." });
  const g = store.addAgenda({ title: 'Antalya fizik semineri', due: T('2027-06-28T09:00:00'), note: '28 Haziran–2 Temmuz' });
  store.db.prepare("UPDATE agenda SET status = 'bitti' WHERE id = ?").run(g);
  store.set('takvim', { items: [{ title: 'Fizik öğretmenleri semineri', location: 'Antalya', start: T('2027-06-28T09:00:00'), end: T('2027-07-02T17:00:00') }] });
  store.now = () => T('2027-10-13T20:00:00');
  const r = ara.run({ sorgu: 'Haziran sonu neredeydim Antalya seminer' }, { store });
  assert.match(r, /Konuşmalardan:\n.*Antalya'da fizik semineri/);
  assert.match(r, /Gündemden \(bitenler dahil\):\n- Antalya fizik semineri .*\[bitti\]/);
  assert.match(r, /Takvimden:\n- .*Fizik öğretmenleri semineri · Antalya/);
});
