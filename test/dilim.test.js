import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { dilimeTasi } from '../src/core/dilim.js';

const an = (s) => Date.parse(s);
test('saat dilimi degisince: tekrarlayan ve saatsiz kayitlar duvar saatini korur, tek seferlik saatli ayni anda kalir', () => {
  const s = openDb(':memory:');
  const now = an('2027-01-10T12:00:00+03:00');
  const sabah = s.addIntention({ due: an('2027-01-11T08:00:00+03:00'), text: 'a', sahibine: 'Uyan', tekrar: 'gunluk' });
  const tek = s.addIntention({ due: an('2027-01-11T15:00:00+03:00'), text: 'b', sahibine: 'Toplantı' });
  const saatsiz = s.addAgenda({ title: 'Kira', due: an('2027-01-15T23:59:59+03:00') });
  const saatli = s.addAgenda({ title: 'Uçuş', due: an('2027-01-15T10:00:00+03:00') });
  const no = (x) => Number(x?.id ?? x);
  const due = (t, id) => s.db.prepare(`SELECT due FROM ${t} WHERE id = ?`).get(no(id)).due;
  assert.equal(dilimeTasi(s, 'Europe/Istanbul', 'Europe/London', now), 2);
  assert.equal(due('intentions', sabah), an('2027-01-11T08:00:00Z'));
  assert.equal(due('intentions', tek), an('2027-01-11T15:00:00+03:00'));
  assert.equal(due('agenda', saatsiz), an('2027-01-15T23:59:59Z'));
  assert.equal(due('agenda', saatli), an('2027-01-15T10:00:00+03:00'));
  assert.equal(dilimeTasi(s, 'Europe/London', 'Europe/London', now), 0);
});

test('saat dilimi: doguya gidince gecmise dusen tekrar calmaz, sonrakine gecer', () => {
  const s = openDb(':memory:');
  s.addIntention({ due: an('2027-01-11T08:00:00+03:00'), text: 'a', sahibine: 'Uyan', tekrar: 'gunluk' });
  dilimeTasi(s, 'Europe/Istanbul', 'Asia/Tokyo', an('2027-01-11T05:00:00+03:00')); // Tokyo'da 11:00
  assert.equal(s.db.prepare('SELECT due FROM intentions').get().due, an('2027-01-12T08:00:00+09:00'));
});
