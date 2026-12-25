// Aylik duzen: bakim ham veriyi 30 gunde siler, "kimden, hangi gun" izi kalir (mind/beklenti.js izSakla)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { gunlukOgren } from '../src/mind/beklenti.js';
import { tidy } from '../src/core/maintenance.js';

const GUN = 86400e3;
function kur() {
  const store = openDb(':memory:');
  let t = Date.parse('2026-07-01T09:00:00Z');
  store.now = () => t;
  return { store, ileri: () => { t += GUN; return new Date(t).getUTCDate(); }, now: () => t };
}

test('her ay gelen fatura, eski olaylar temizlense de ogrenilir', () => {
  const w = kur();
  const o = [];
  for (let i = 0; i < 150; i++) {
    if (w.ileri() === 5) w.store.addEvent({ source: 'eposta', kind: 'yeni_posta', text: 'Fatura', data: { kimden: 'Elektrik <a@ornek.test>' }, ts: w.now() });
    tidy(w.store, w.now());
    o.push(...gunlukOgren(w.store));
  }
  assert.equal(o.length, 1);
});

test('iz yalniz gonderen ve gunu tutar, grup mesajini tutmaz, 125 gunde silinir', () => {
  const w = kur();
  w.store.addEvent({ source: 'whatsapp', kind: 'mesaj', text: 'gizli metin', data: { kimden: 'Kisi', metin: 'gizli metin' }, ts: w.now() });
  w.store.addEvent({ source: 'whatsapp', kind: 'mesaj', text: 'x', data: { kimden: 'Uye', grup: 'Grup' }, ts: w.now() });
  for (let i = 0; i < 40; i++) w.ileri();
  tidy(w.store, w.now());
  const izler = () => w.store.db.prepare('SELECT * FROM duzen_izi').all();
  assert.deepEqual(izler().map((r) => r.kimden), ['Kisi']);
  assert.doesNotMatch(JSON.stringify(izler()), /gizli/);
  for (let i = 0; i < 90; i++) w.ileri();
  tidy(w.store, w.now());
  assert.equal(izler().length, 0);
});
