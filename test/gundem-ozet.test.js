// Gundem kalemi degisince eski ozeti kalmaz; kayittaki "yarın" yazildigi gune baglanir
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { tools } from '../src/hands/tools.js';
import { mutlakGun } from '../src/core/zaman.js';

const T = (s) => Date.parse(`${s}+03:00`);
const now = T('2027-01-08T20:00:00');

test('mutlakGun: gun sozu tarihe cevrilir, ekli bicimler de', () => {
  const g = (t) => mutlakGun(t, now, 'Europe/Istanbul');
  assert.equal(g('Yarın 09:00 dişçidesin'), '9 Ocak 09:00 dişçidesin');
  assert.equal(g('Bugün 200 verdin, yarın 300'), '8 Ocak 200 verdin, 9 Ocak 300');
  assert.equal(g('Dentist tomorrow at 9'), 'Dentist 9 January at 9');
  assert.equal(g("Yarınki sınav, bugünkü ders, today's plan"), "9 Ocak günkü sınav, 8 Ocak günkü ders, 8 January's plan");
  assert.equal(g(null), null);
});

test('gundem: zaman ya da baslik degisince ozet duser, yalniz not degisince kalir', () => {
  const store = openDb(':memory:');
  store.now = () => now;
  const yap = (ad, a) => tools.find((t) => t.name === ad).run(a, { store, trigger: 'sahip' });
  const k = (id) => store.db.prepare('SELECT title, note, ozet FROM agenda WHERE id = ?').get(id);
  yap('gundem_ekle', { baslik: 'Dişçi randevusu', ne_zaman: '2027-01-09T09:00', ozet: 'Yarın 09:00 dişçidesin' });
  assert.equal(k(1).ozet, '9 Ocak 09:00 dişçidesin');
  yap('gundem_guncelle', { id: 1, not: 'Yarın röntgeni götür' });
  assert.deepEqual({ ...k(1) }, { title: 'Dişçi randevusu', note: '9 Ocak röntgeni götür', ozet: '9 Ocak 09:00 dişçidesin' });
  yap('gundem_guncelle', { id: 1, ne_zaman: '2027-01-09T10:00' });
  assert.equal(k(1).ozet, null);
  yap('gundem_ekle', { baslik: 'Borç: 500 lira', ne_zaman: '2027-01-31', ozet: '500 lira borcun var' });
  yap('gundem_guncelle', { id: 2, baslik: 'Borç: 300 lira' });
  assert.deepEqual({ ...k(2) }, { title: 'Borç: 300 lira', note: null, ozet: null });
});

test('goreli gun: ekli bicimler tarihe cevrilir, tarih iki kez yazilmaz; tekrarlayan hatirlatmada "bugün" kalir', async () => {
  const { mutlakGun } = await import('../src/core/zaman.js'); const { tools } = await import('../src/hands/tools.js'); const { openDb: ac } = await import('../src/core/db.js');
  const now = Date.parse('2026-12-25T19:30:00+03:00');
  const g = (s) => mutlakGun(s, now, 'Europe/Istanbul');
  assert.equal(g('Yarınki sınav'), '26 Aralık günkü sınav');
  assert.equal(g('yarına kadar bitir'), '26 Aralık gününe kadar bitir');
  assert.equal(g('bugünkü ders'), '25 Aralık günkü ders');
  assert.equal(g("tomorrow's exam"), "26 December's exam");
  assert.equal(g('Yarın 26 Aralık sınav'), 'Yarın 26 Aralık sınav');
  assert.equal(g('bugünlerde yorgun'), 'bugünlerde yorgun');
  const s = ac(':memory:'); s.now = () => now;
  tools.find((t) => t.name === 'kendime_not').run({ ne_zaman: '2026-12-26T09:00', dusunce: 'x', ozet: 'Bugün ilaç', sahibine: 'İlaç vakti', tekrar: 'gunluk' }, { store: s, trigger: 'sahip' });
  assert.equal(s.db.prepare('SELECT ozet FROM intentions').get().ozet, 'Bugün ilaç');
});
