import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { Bus } from '../src/core/bus.js';
import { seedMemory } from '../src/memory/index.js';
import { Gate } from '../src/hands/gate.js';
import { Mind } from '../src/mind/index.js';
import { nameSelf } from '../src/core/identity.js';

test('düşünce kutusu: ham düşünce ve adımlar canlı akar, sahibinin mesajına kaydedilir', async () => {
  const store = openDb(':memory:');
  seedMemory(store);
  nameSelf(store, 'Timur', 'test');
  const bus = new Bus(store);
  const ui = [];
  bus.on('ui', (p) => ui.push(p));
  const say = async (text, o = {}) => store.addMessage({ role: 'seneschal', text, channel: o.channel || 'web', urgency: o.urgency });
  const gate = new Gate({ store, say });
  const script = [
    (req) => { req.onThink?.('The user asks about exams. '); return { content: '', toolCalls: [{ id: 'c1', name: 'hafizada_ara', args: { sorgu: 'sınav' } }] }; },
    (req) => { req.onThink?.('Nothing found.'); req.onText?.('Kayıtlı sınav yok.'); return { content: 'Kayıtlı sınav yok.', toolCalls: [] }; },
  ];
  const llm = { name: 'sahte', chat: async (req) => script.shift()(req) };
  const mind = new Mind({ store, bus, llm, gate, say, tickMs: 1e9 });
  await mind.hear('sınavım var mıydı?', 'web');
  const own = store.recentMessages(5).find((m) => m.role === 'sahip');
  assert.deepEqual(own.meta.adimlar, [{ ad: 'hafizada_ara', ok: true, ozet: 'sınav' }]);
  assert.match(own.meta.dusunce, /exams\.[\s\S]*Nothing found/);
  assert.ok(ui.some((p) => p.type === 'think' && /exams/.test(p.delta)), 'düşünce canlı akar');
  assert.ok(ui.some((p) => p.type === 'step' && p.ad === 'hafizada_ara'), 'adım canlı akar');
  assert.equal(store.recentMessages(5).at(-1).text, 'Kayıtlı sınav yok.');
});

test('Ollama: düşünce ayrı alandan ya da <think> etiketinden ayrılır', async () => {
  const { OllamaProvider } = await import('../src/llm/index.js');
  const lines = [{ message: { thinking: 'Let me ' } }, { message: { thinking: 'check.' } }, { message: { content: '<think>iç</think>Merhaba' } }, { done: true }];
  const orig = globalThis.fetch;
  globalThis.fetch = async () => new Response(lines.map((l) => JSON.stringify(l)).join('\n'));
  try {
    const got = [];
    const r = await new OllamaProvider({}).chat({ system: 's', messages: [{ role: 'user', content: 'x' }], onThink: (d) => got.push(d) });
    assert.equal(r.content, 'Merhaba');
    assert.equal(got.join(''), 'Let me check.');
    assert.equal(r.thinking, 'Let me check.iç');
  } finally { globalThis.fetch = orig; }
});
