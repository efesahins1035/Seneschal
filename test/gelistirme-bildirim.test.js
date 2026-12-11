// Gelistirme araci bildirimi (2026-12-11): basindayken yalniz kayit; uzaktaysa 15 dk sonra tek hatirlatma
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { gelistirmeBildirimi, gelistirmeHatirlat, basindaMi, BEKLE_MS } from '../src/mind/gelistirme.js';

const kur = () => {
  const store = openDb(':memory:');
  let now = Date.parse('2026-12-11T20:00:00+03:00');
  store.now = () => now;
  const giden = [];
  const say = async (t) => giden.push(t);
  const bildirim = () => store.addEvent({ source: 'bildirim', kind: 'bildirim', text: 'Bildirim — Claude [geliştirme aracı]: soru', data: { uygulama: 'Claude', gelistirme: true } });
  return { store, giden, say, bildirim, ileri: (ms) => { now += ms; } };
};

test('basindayken: olay dusunulmez, hatirlatma yok', async () => {
  const { store, giden, say, bildirim, ileri } = kur();
  const ev = bildirim();
  gelistirmeBildirimi(store, ev, { basinda: true });
  assert.equal(store.event(ev.id).status, 'not_edildi');
  assert.equal(store.pendingEvents().length, 0);
  ileri(BEKLE_MS * 2);
  assert.equal(await gelistirmeHatirlat(store, { basinda: true, say }), null);
  assert.equal(giden.length, 0);
});

test('uzaktayken: 15 dk dolmadan sus, dolunca tek hatirlatma; donunce sifirlanir', async () => {
  const { store, giden, say, bildirim, ileri } = kur();
  gelistirmeBildirimi(store, bildirim(), { basinda: false });
  ileri(5 * 60e3);
  gelistirmeBildirimi(store, bildirim(), { basinda: false }); // ikinci bildirim beklemeyi uzatmaz
  assert.equal(await gelistirmeHatirlat(store, { basinda: false, say }), null);
  ileri(10 * 60e3);
  assert.equal(await gelistirmeHatirlat(store, { basinda: false, say }), 'Claude seni bekliyor.');
  ileri(60 * 60e3);
  assert.equal(await gelistirmeHatirlat(store, { basinda: false, say }), null, 'ayni bekleme icin tekrar yok');
  assert.deepEqual(giden, ['Claude seni bekliyor.']);
  await gelistirmeHatirlat(store, { basinda: true, say });
  assert.equal(store.get('gelistirme_bekliyor', null), null);
});

test('basindaMi: 2 dakikadan az bosta ya da bilinmiyorsa basinda', () => {
  assert.equal(basindaMi(30), true);
  assert.equal(basindaMi(null), true);
  assert.equal(basindaMi(600), false);
});
