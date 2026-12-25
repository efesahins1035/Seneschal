import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parcala } from '../src/core/parcala.js';

test('parcala: kisa metin tek parca', () => {
  assert.deepEqual(parcala('selam', 10), ['selam']);
  assert.deepEqual(parcala('1234567890', 10), ['1234567890']);
});
test('parcala: satir sonundan, yoksa bosluktan boler; kelime bolunmez', () => {
  assert.deepEqual(parcala('birinci\nikinci', 10), ['birinci', 'ikinci']);
  assert.deepEqual(parcala('elma armut kiraz', 11), ['elma armut', 'kiraz']);
});
test('parcala: emoji ortadan kesilmez, hicbir sey kaybolmaz', () => {
  const t = 'a' + '😀'.repeat(50);
  const p = parcala(t, 10);
  assert.equal(p.join(''), t);
  assert.ok(p.every((x) => x.length <= 10 && x.isWellFormed()));
});
test('parcala: rastgele metinde kelimeler ve sinir korunur', () => {
  const t = Array.from({ length: 3000 }, (_, i) => `k${i}${i % 9 ? '' : '\n'}`).join(' ');
  const p = parcala(t, 1900);
  assert.ok(p.every((x) => x.length <= 1900));
  assert.deepEqual(p.join(' ').split(/\s+/), t.split(/\s+/));
});
