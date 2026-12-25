// Gunluk hafiza taramasi (Efe, 2026-12-05): ayarlanabilir gun araligi ve saat; kopya kayit (baska baslikta ayni metin) taramada silinebilir.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { taramaZamani, taramaYapildi, isProtected } from '../src/mind/reflect.js';

const ist = (s) => Date.parse(`${s}+03:00`);

test('tarama: saat gelmeden calismaz, gelince bir kez; ertesi gun yine; bir sey olmadiysa atlanir', () => {
  const store = openDb(':memory:');
  store.now = () => ist('2027-02-01T02:00:00');
  store.addMessage({ role: 'sahip', text: 'merhaba' });
  assert.equal(taramaZamani(store, ist('2027-02-01T03:00:00')), false, '04:00 olmadan');
  assert.equal(taramaZamani(store, ist('2027-02-01T04:10:00')), true);
  store.set('reflect_at', ist('2027-02-01T04:10:00'));
  taramaYapildi(store, ist('2027-02-01T04:10:00'));
  assert.equal(taramaZamani(store, ist('2027-02-01T22:00:00')), false, 'ayni gun ikinci kez yok');
  assert.equal(taramaZamani(store, ist('2027-02-02T05:00:00')), false, 'o gunden beri bir sey olmadi');
});

test('tarama: baska baslikta birebir ayni metin kopya sayilir, uykuda silinebilir', () => {
  const store = openDb(':memory:');
  const a = store.remember({ kind: 'aliskanlik', subject: 'Staj', text: 'Arda haftada iki gün staj yapıyor.', kaynak: 'sahip_sohbet' });
  const b = store.remember({ kind: 'gercek', subject: 'Üniversite', text: 'Arda haftada iki gün staj yapıyor.', kaynak: 'sahip_sohbet' });
  assert.notEqual(a, b);
  assert.equal(isProtected(store, { name: 'unut', args: { id: b } }), false);
  const c = store.remember({ kind: 'gercek', subject: 'Okul', text: 'Arda üçüncü sınıfta.', kaynak: 'sahip_sohbet' });
  assert.equal(isProtected(store, { name: 'unut', args: { id: c } }), true, 'kopyasi olmayan sahip kaydi korunur');
});
