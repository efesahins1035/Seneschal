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
  assert.deepEqual(own.meta.adimlar, [{ ad: 'hafizada_ara', ok: true, ozet: 'sınav', insan: 'Hafızasında aradı', ic: true }]);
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

test('Ollama: akışta belirli süre parça gelmezse ya da toplam süre dolarsa keser (zihin kilitlenmez)', async () => {
  const { OllamaProvider } = await import('../src/llm/index.js');
  const orig = globalThis.fetch;
  // Bir parca gonderip susan sunucu
  globalThis.fetch = async (_u, { signal }) => new Response(new ReadableStream({
    start(c) {
      c.enqueue(new TextEncoder().encode(JSON.stringify({ message: { content: 'Mer' } }) + '\n'));
      signal.addEventListener('abort', () => c.error(signal.reason));
    },
  }));
  try {
    const p = new OllamaProvider({ idleMs: 80, streamMs: 5000 });
    const t0 = Date.now();
    await assert.rejects(p.chat({ system: 's', messages: [{ role: 'user', content: 'x' }], onText: () => {} }), /80 sn yanıt vermedi|0.08 sn yanıt vermedi/);
    assert.ok(Date.now() - t0 < 1000);
    // Akissiz hizli cagri (suzme) toplam sinirla
    globalThis.fetch = async (_u, { signal }) => new Promise((_r, rej) => signal.addEventListener('abort', () => rej(signal.reason)));
    const q = new OllamaProvider({ fastMs: 60 });
    await assert.rejects(q.chat({ system: 's', messages: [{ role: 'user', content: 'x' }], deep: false }), /bitiremedi/);
  } finally { globalThis.fetch = orig; }
});

test('cevap: yetenek kullanmadan önce yazılan metin kaybolmaz, tekrar da edilmez', async () => {
  const { think } = await import('../src/mind/think.js');
  const store = openDb(':memory:');
  seedMemory(store);
  nameSelf(store, 'Timur', 'test');
  const script = [
    { content: 'En yakını Diferansiyel: Pazartesi 14:00, B-204.', toolCalls: [{ id: 'c1', name: 'gundem_ekle', args: { baslik: 'Diferansiyel vizesi', ne_zaman: '+2d' } }] },
    { content: 'Gündeme ekledim.', toolCalls: [] },
  ];
  const llm = { name: 'sahte', chat: async () => script.shift() };
  const r = await think({ llm, store, gate: new Gate({ store, say: async () => {} }), events: [{ id: null, source: 'web', kind: 'sahip_mesaji', text: 'x' }], trigger: 'sahip', userText: 'hangisi en yakın, ekler misin' });
  assert.equal(r.text, 'En yakını Diferansiyel: Pazartesi 14:00, B-204.\n\nGündeme ekledim.');
  const tekrar = [
    { content: 'Bakıyorum.', toolCalls: [{ id: 'c1', name: 'hafizada_ara', args: { sorgu: 'x' } }] },
    { content: 'Bakıyorum. Bulamadım.', toolCalls: [] },
  ];
  const r2 = await think({ llm: { name: 's', chat: async () => tekrar.shift() }, store, gate: new Gate({ store, say: async () => {} }), events: [{ id: null, source: 'web', kind: 'sahip_mesaji', text: 'x' }], trigger: 'sahip', userText: 'y' });
  assert.equal(r2.text, 'Bakıyorum. Bulamadım.', 'son cevapta zaten varsa tekrarlanmaz');
});
