// Sahip turunda aracin yazdigi mesaj sorunun sorulduğu oturuma gider; kendiliginden turda aktif oturum.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { seedMemory } from '../src/memory/index.js';
import { Gate } from '../src/hands/gate.js';
import { nameSelf } from '../src/core/identity.js';
import { think } from '../src/mind/think.js';

function dunya() {
  const store = openDb(':memory:');
  seedMemory(store);
  nameSelf(store, 'Timur', 'test');
  const said = [];
  const gate = new Gate({ store, say: async (t, o = {}) => { said.push({ t, ...o }); } });
  return { store, gate, said };
}
const llmOf = (script) => ({ name: 's', chat: async () => script.shift() });
const CAGRI = () => [{ content: '', toolCalls: [{ id: 'c1', name: 'sahibine_soyle', args: { mesaj: 'selam', aciliyet: 'normal' } }] }, { content: 'bitti', toolCalls: [] }];

test('sahip turu: sahibine_soyle oturum ile yazar', async () => {
  const w = dunya();
  await think({ llm: llmOf(CAGRI()), store: w.store, gate: w.gate, events: [{ id: null, source: 'web', kind: 'sahip_mesaji', text: 'x' }], trigger: 'sahip', userText: 'x', oturum: 7 });
  const m = w.said.find((s) => s.t === 'selam');
  assert.ok(m, 'mesaj gitti');
  assert.equal(m.oturum, 7);
});

test('kendiliginden tur: oturum verilmez (aktif oturum)', async () => {
  const w = dunya();
  await think({ llm: llmOf(CAGRI()), store: w.store, gate: w.gate, events: [{ id: 1, source: 'saat', kind: 'nabiz', text: 'x' }], trigger: 'olay' });
  const m = w.said.find((s) => s.t === 'selam');
  assert.ok(m);
  assert.ok(m.oturum == null);
});

test('sahip turu ama oturum yok: oturum alani eklenmez', async () => {
  const w = dunya();
  await think({ llm: llmOf(CAGRI()), store: w.store, gate: w.gate, events: [{ id: null, source: 'web', kind: 'sahip_mesaji', text: 'x' }], trigger: 'sahip', userText: 'x' });
  const m = w.said.find((s) => s.t === 'selam');
  assert.ok(m.oturum == null);
});

test('gate: sahip turunda onay isteyen aracta say oturum alir; kendiliginden turda almaz', async () => {
  const w = dunya();
  w.gate.setPerm('komut_calistir', 'sor');
  await w.gate.execute('komut_calistir', { komut: 'del x.txt' }, { trigger: 'sahip', oturum: 9 });
  const m = w.said.find((s) => s.kind === 'onay');
  assert.ok(m, 'izin sorusu soylendi');
  assert.equal(m.oturum, 9);
  const w2 = dunya();
  await w2.gate.execute('komut_calistir', { komut: 'del x.txt' }, { trigger: 'olay', oturum: 9 });
  assert.ok(w2.said.find((s) => s.kind === 'onay').oturum == null);
  const w3 = dunya();
  w3.gate.setPerm('komut_calistir', 'golge');
  await w3.gate.execute('komut_calistir', { komut: 'del x.txt' }, { trigger: 'sahip', oturum: 4 });
  assert.equal(w3.said.find((s) => s.kind === 'rapor').oturum, 4);
});

// Persona 15 (2026-12-08): "emoji kullanma" diyen sahibe izin ve golge mesajlari ❓ ve 👤 ile gitti; sablon kendisi emoji koymaz
test('gate: izin ve golge sablonunda emoji yok', async () => {
  const w = dunya();
  w.gate.setPerm('komut_calistir', 'sor');
  await w.gate.execute('komut_calistir', { komut: 'del x.txt' }, { trigger: 'sahip', oturum: 1 });
  const w2 = dunya();
  w2.gate.setPerm('komut_calistir', 'golge');
  await w2.gate.execute('komut_calistir', { komut: 'del x.txt' }, { trigger: 'sahip', oturum: 1 });
  for (const s of [...w.said, ...w2.said]) assert.doesNotMatch(String(s.t), /\p{Extended_Pictographic}/u);
});
