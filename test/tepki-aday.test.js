// Tepki dersi aday baslar (Efe, 2026-12-05): tek seferlik bir duzeltme ("bu modelde saplari duz yap") kalici kural olmasin.
// Ayni ders ikinci kez cikinca yerlesir; aday ders bir sure muhakemeye girer, sonra soner ve uykuda silinebilir.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { memoryContext, vitality } from '../src/memory/index.js';
import { isProtected } from '../src/mind/reflect.js';
import { tools } from '../src/hands/tools.js';

const GUN = 86400e3;

test('tepki: ilk ders aday, ayni (ya da cok benzer) ders tekrar edince yerlesik', () => {
  const store = openDb(':memory:');
  const id = store.remember({ kind: 'tepki', subject: 'gece bildirimi', text: 'Gece yarısından sonra bildirim gönderme.' });
  const m = () => store.allMemories().find((x) => x.id === id);
  assert.equal(m().durum, 'gecici');
  assert.equal(isProtected(store, { name: 'unut', args: { id } }), true, 'taze aday ders uykuda silinmez');
  const id2 = store.remember({ kind: 'tepki', subject: 'gece bildirimi', text: 'Gece yarısından sonra bildirim gönderme, sabahı bekle.' });
  assert.equal(id2, id, 'benzer ders birlesti');
  assert.equal(m().durum, 'yerlesik');
  assert.equal(isProtected(store, { name: 'unut', args: { id } }), true);
});

test('tepki: ayni ders baska baslikla gelince birlesir; sahibin acik kurali hemen yerlesir; aday ders 30 gun uykuda silinmez', () => {
  const store = openDb(':memory:');
  let simdi = 1.8e12;
  store.now = () => simdi;
  // Persona 14'teki gercek metinler: ikinci ders tekrar_id ile birinciye baglanir
  const ders = tools.find((t) => t.name === 'tepki_kaydet');
  ders.run({ tepki: 'olumsuz', konu: 'cevap uzunluğu', ders: 'Cevaplarım fazla uzundu. Varsayılan olarak kısa ve doğrudan yaz; ayrıntıyı istendiğinde ver.' }, { store });
  const a = store.memoriesByKind('tepki', 1)[0].id;
  assert.equal(store.allMemories().find((x) => x.id === a).durum, 'gecici');
  assert.equal(ders.run({ tepki: 'olumsuz', konu: 'uzun cevaplar', ders: 'Cevapları varsayılan olarak kısa tut; ana cevabı 1-2 cümlede ver.', tekrar_id: a }, { store }), 'Ders pekişti.');
  assert.equal(store.memoriesByKind('tepki', 5).length, 1, 'iki "kısa yaz" dersi birlesti');
  assert.equal(store.allMemories().find((x) => x.id === a).durum, 'yerlesik');
  ders.run({ tepki: 'olumsuz', konu: 'emoji', ders: 'Emoji kullanma.', acik: true }, { store });
  assert.equal(store.memoriesByKind('tepki', 5).find((x) => x.subject === 'emoji').durum, 'yerlesik', 'sahibin acik kurali hemen yerlesir');
  const g = store.remember({ kind: 'tepki', subject: 'gece bildirimleri', text: 'Gece 00:00’dan sabaha kadar acil olmayan bildirimleri gönderme; sabaha bırak.' });
  assert.notEqual(g, a, 'farkli ders birlesmez');
  assert.equal(isProtected(store, { name: 'unut', args: { id: g } }), true, 'taze aday ders korunur');
  simdi += 31 * GUN;
  assert.equal(isProtected(store, { name: 'unut', args: { id: g } }), false, 'bayat aday ders silinebilir');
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
