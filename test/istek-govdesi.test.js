// Persona 17: kesilen emoji (yalniz vekil karakter) ChatGPT isteğini 400'e düşürdü; arka plan zihni iki gün durdu
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { istekGovdesi } from '../src/llm/govde.js';

test('istekGovdesi: yarim emoji duzgun karaktere cevrilir, saglam metin degismez', () => {
  const metin = 'abla deneme 92 net 🎉 Sohbetin öncesi';
  const kesik = metin.slice(0, metin.indexOf('🎉') + 1); // 🎉'nin yalniz ilk yarisi
  assert.match(JSON.stringify({ t: kesik }), /\\ud83c/);
  const g = istekGovdesi({ input: [{ content: [{ text: kesik }] }], n: 3 });
  assert.doesNotMatch(g, /\\ud8/);
  assert.equal(JSON.parse(g).n, 3);
  assert.equal(JSON.parse(istekGovdesi({ t: 'tamam 🎉' })).t, 'tamam 🎉');
});
