// Ayni cumle iki baslikla iki kez yazilmaz: ne yeni kayitla ne de var olan kaydi duzelterek.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';

const kur = () => openDb(':memory:');
const METIN = 'Lale yedek parça dükkânı sahibi; işi sipariş ve ödeme takibi.';

test('ayni metin ilgili baska baslikla gelince ikinci kayit acilmaz', () => {
  const s = kur();
  const a = s.rememberDetay({ kind: 'gercek', subject: 'Lale', text: METIN });
  const b = s.rememberDetay({ kind: 'gercek', subject: 'Lale - işi', text: METIN.replace('dükkânı', 'dükkanı') });
  assert.equal(b.id, a.id);
  assert.equal(b.birlesti, true);
  assert.equal(s.allMemories().length, 1);
});

test('duzeltme bir kaydi digerinin aynisi yaparsa kopya birlesir, kaynagin guclusu kalir', () => {
  const s = kur();
  const a = s.rememberDetay({ kind: 'gercek', subject: 'Lale', text: 'Lale dükkân sahibi.' });
  const b = s.rememberDetay({ kind: 'gercek', subject: 'Lale - işi', text: METIN, kaynak: 'sahip_acik' });
  assert.notEqual(a.id, b.id);
  s.updateMemory(a.id, METIN);
  const l = s.allMemories();
  assert.deepEqual(l.map((m) => m.id), [a.id]);
  assert.equal(l[0].kaynak, 'sahip_acik');
  assert.equal(l[0].tekrar, 2);
  assert.equal(s.searchMemory('ödeme').length, 1);
});

test('ayni cumle iki ayri kisi icinse iki kayit kalir', () => {
  const s = kur();
  s.rememberDetay({ kind: 'gercek', subject: 'Lale', text: 'Doğum günü 5 Mart.' });
  const b = s.rememberDetay({ kind: 'gercek', subject: 'Deniz', text: 'Doğum günü 5 Mart.' });
  assert.equal(b.birlesti, false);
  s.updateMemory(b.id, 'Doğum günü 5 Mart');
  assert.equal(s.allMemories().length, 2);
});
