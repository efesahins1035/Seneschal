import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { Bus } from '../src/core/bus.js';
import { seedMemory } from '../src/memory/index.js';
import { Gate } from '../src/hands/gate.js';
import { Mind } from '../src/mind/index.js';
import { nameSelf } from '../src/core/identity.js';
import { isCoding } from '../src/mind/coding.js';
import { OllamaProvider } from '../src/llm/index.js';

test('kodlama algılama: kod, hata çıktısı, dosya, terimler; gündelik konuşma değil', () => {
  for (const t of ['bu python kodunda neden TypeError alıyorum', '```js\nconst a = 1\n```', 'app.js de bir fonksiyon yazdım çalışmıyor', 'git merge yapınca çakışma çıktı', 'px4 ile mavlink bağlantısı kuramıyorum', 'Traceback (most recent call last):\n  File "a.py"']) assert.equal(isCoding(t), true, t);
  for (const t of ['selam nasılsın', 'yarın vizem var hatırlat', 'bugün ne giysem', 'whatsapp notepadde token var mı', 'bu hata ne demek']) assert.equal(isCoding(t), false, t);
  assert.equal(isCoding('bu fonksiyon ne yapıyor', 'Visual Studio Code'), true, 'önde VS Code varken tek işaret yeter');
});

test('model rolleri: kodlama ve arka plan ayrı modele gidebilir; boşsa ana model', () => {
  const p = new OllamaProvider({ model: 'glm-5.3:cloud', fastModel: 'glm-5.3-flash:cloud', codeModel: 'kimi-k2.7-code:cloud' });
  assert.equal(p.modelFor('sohbet'), 'glm-5.3:cloud');
  assert.equal(p.modelFor('kod'), 'kimi-k2.7-code:cloud');
  assert.equal(p.modelFor('arka'), 'glm-5.3-flash:cloud');
  assert.equal(p.modelFor(undefined, false), 'glm-5.3-flash:cloud', 'rol yoksa eskisi gibi: hızlı iş');
  const q = new OllamaProvider({ model: 'glm-5.3:cloud' });
  assert.equal(q.modelFor('kod'), 'glm-5.3:cloud');
  assert.equal(q.modelFor('arka'), 'glm-5.3:cloud');
});

test('kodlama modu: kod sorusunda kod rolü, uzun cevap izni, düşünce kutusunda mod', async () => {
  const store = openDb(':memory:');
  seedMemory(store);
  nameSelf(store, 'Timur', 'test');
  const reqs = [];
  const llm = { name: 'sahte', modelFor: (r) => (r === 'kod' ? 'kod-modeli' : 'ana-model'), chat: async (r) => { reqs.push(r); return { content: 'cevap', toolCalls: [] }; } };
  const say = async (text, o = {}) => store.addMessage({ role: 'seneschal', text, channel: o.channel || 'web', urgency: o.urgency });
  const mind = new Mind({ store, bus: new Bus(store), llm, gate: new Gate({ store, say }), say, tickMs: 1e9 });
  await mind.hear('bu python kodunda neden TypeError alıyorum');
  assert.equal(reqs[0].role, 'kod');
  assert.match(reqs[0].system, /Kodlama modu/);
  const own = store.recentMessages(5).find((m) => m.role === 'sahip');
  assert.equal(own.meta.mod, 'kodlama');
  assert.equal(own.meta.model, 'kod-modeli');
  await mind.hear('selam');
  assert.equal(reqs[1].role, 'sohbet');
  assert.doesNotMatch(reqs[1].system, /Kodlama modu/);
});

test('kodlama algılama: blok olmadan yapıştırılmış kod satırı da yakalanır; gündelik noktalama değil', () => {
  for (const t of ['Bu JS kodu neden hata veriyor: const a = 1; a = 2;', 'def topla(a, b): return a+b neden çalışmıyor', 'print(x) yazınca bir şey çıkmıyor', 'arr.map(x => x*2) ne döner']) assert.equal(isCoding(t), true, t);
  for (const t of ['Zeynep: yarın 10 gibi; olur mu?', 'toplantı (15:00) olur mu', 'Cumartesi akşam 8 de Zeynep le sinemaya', 'fiyonklu kapüşon (pembe), kazak (krem)']) assert.equal(isCoding(t), false, t);
});
