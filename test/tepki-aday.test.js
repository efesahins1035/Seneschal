// Tepki dersi aday baslar (Efe, 2026-12-05): tek seferlik bir duzeltme ("bu modelde saplari duz yap") kalici kural olmasin.
// Ayni ders ikinci kez cikinca yerlesir; aday ders bir sure muhakemeye girer, sonra soner ve uykuda silinebilir.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { memoryContext, vitality } from '../src/memory/index.js';
import { isProtected } from '../src/mind/reflect.js';

const GUN = 86400e3;

test('tepki: ilk ders aday, ayni (ya da cok benzer) ders tekrar edince yerlesik', () => {
  const store = openDb(':memory:');
  const id = store.remember({ kind: 'tepki', subject: 'gece bildirimi', text: 'Gece yarısından sonra bildirim gönderme.' });
  const m = () => store.allMemories().find((x) => x.id === id);
  assert.equal(m().durum, 'gecici');
  assert.equal(isProtected(store, { name: 'unut', args: { id } }), false, 'aday ders uykuda silinebilir');
  const id2 = store.remember({ kind: 'tepki', subject: 'gece bildirimi', text: 'Gece yarısından sonra bildirim gönderme, sabahı bekle.' });
  assert.equal(id2, id, 'benzer ders birlesti');
  assert.equal(m().durum, 'yerlesik');
  assert.equal(isProtected(store, { name: 'unut', args: { id } }), true);
});

test('tepki: aday ders taze iken baglama girer, 30 gun sonra girmez ve soner; yerlesik ders sonmez', () => {
  const store = openDb(':memory:');
  let simdi = 1.8e12;
  store.now = () => simdi;
  store.remember({ kind: 'tepki', subject: 'gözlük sapları', text: 'Bu modelde sapları düz yap.' });
  assert.match(memoryContext(store, 'merhaba'), /sapları düz/);
  simdi += 40 * GUN;
  assert.doesNotMatch(memoryContext(store, 'merhaba'), /sapları düz/);
  const aday = store.allMemories().find((x) => x.kind === 'tepki');
  assert.ok(vitality(aday, simdi) < 1);
  assert.equal(vitality({ ...aday, durum: 'yerlesik' }, simdi), aday.weight);
});
