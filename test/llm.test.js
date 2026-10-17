import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AnthropicProvider, OllamaProvider, RETRY_WAITS, extractJson } from '../src/llm/index.js';

const ok = (content) => new Response(JSON.stringify({ content }), { status: 200, headers: { 'content-type': 'application/json' } });

test('Claude: geçmiş asistan mesajıyla başlasa da ilk mesaj kullanıcıdan', async () => {
  let sent;
  const p = new AnthropicProvider({ apiKey: 'k', fetchImpl: async (_u, init) => { sent = JSON.parse(init.body); return ok([{ type: 'text', text: 'merhaba' }]); } });
  const r = await p.chat({ system: 's', messages: [{ role: 'assistant', content: 'Sınavın yarın.' }, { role: 'user', content: 'biliyorum' }] });
  assert.equal(r.content, 'merhaba');
  assert.equal(sent.messages[0].role, 'user');
  assert.deepEqual(sent.messages.map((m) => m.role), ['user', 'assistant', 'user']);
});

test('Claude: araç çağrısı ve sonucu doğru eşlenir', async () => {
  let sent;
  const p = new AnthropicProvider({ apiKey: 'k', fetchImpl: async (_u, init) => { sent = JSON.parse(init.body); return ok([{ type: 'tool_use', id: 't1', name: 'hatirla', input: { bilgi: 'x' } }]); } });
  const r = await p.chat({ system: 's', messages: [
    { role: 'user', content: 'a' },
    { role: 'assistant', content: '', toolCalls: [{ id: 't0', name: 'unut', args: { id: 1 } }] },
    { role: 'tool', toolCallId: 't0', name: 'unut', content: 'ok' },
  ], tools: [{ name: 'hatirla', description: 'd', parameters: { type: 'object', properties: {} } }] });
  assert.deepEqual(r.toolCalls, [{ id: 't1', name: 'hatirla', args: { bilgi: 'x' } }]);
  assert.equal(sent.messages[1].content[0].type, 'tool_use');
  assert.equal(sent.messages[2].content[0].type, 'tool_result');
  assert.equal(sent.tools[0].input_schema.type, 'object');
});

test('Claude: geçici hatada yeniden dener, kalıcı hatada denemez', async () => {
  const saved = [...RETRY_WAITS];
  RETRY_WAITS.fill(1);
  try {
    let n = 0;
    const p = new AnthropicProvider({ apiKey: 'k', fetchImpl: async () => (++n < 3 ? new Response('meşgul', { status: 529 }) : ok([{ type: 'text', text: 'tamam' }])) });
    assert.equal((await p.chat({ system: 's', messages: [{ role: 'user', content: 'x' }] })).content, 'tamam');
    assert.equal(n, 3);

    let m = 0;
    const q = new AnthropicProvider({ apiKey: 'k', fetchImpl: async () => { m++; return new Response('anahtar yok', { status: 401 }); } });
    await assert.rejects(q.chat({ system: 's', messages: [{ role: 'user', content: 'x' }] }), /401/);
    assert.equal(m, 1);
  } finally { RETRY_WAITS.splice(0, RETRY_WAITS.length, ...saved); }
});

test('Ollama: akışın son satırı yeni satırsız bitse de okunur', async () => {
  const realFetch = globalThis.fetch;
  const lines = [JSON.stringify({ message: { content: 'Mer' } }), JSON.stringify({ message: { content: 'haba' }, done: true })].join('\n');
  globalThis.fetch = async () => new Response(lines, { status: 200 });
  try {
    const parts = [];
    const r = await new OllamaProvider().chat({ system: 's', messages: [{ role: 'user', content: 'x' }], onText: (d) => parts.push(d) });
    assert.equal(r.content, 'Merhaba');
    assert.deepEqual(parts, ['Mer', 'haba']);
  } finally { globalThis.fetch = realFetch; }
});

test('Ollama: bulut geçidinden gelen geçici 502\'de yeniden dener', async () => {
  const saved = [...RETRY_WAITS];
  RETRY_WAITS.fill(1);
  const realFetch = globalThis.fetch;
  let n = 0;
  globalThis.fetch = async () => (++n < 2 ? new Response('{"error":"connection forcibly closed"}', { status: 502 }) : new Response(JSON.stringify({ message: { content: 'tamam' } }), { status: 200 }));
  try {
    const r = await new OllamaProvider().chat({ system: 's', messages: [{ role: 'user', content: 'x' }] });
    assert.equal(r.content, 'tamam');
    assert.equal(n, 2);
  } finally { globalThis.fetch = realFetch; RETRY_WAITS.splice(0, RETRY_WAITS.length, ...saved); }
});

test('extractJson: kod bloğu ve metin içinden', () => {
  assert.deepEqual(extractJson('Tamam:\n```json\n[{"id":1,"onem":7}]\n```'), [{ id: 1, onem: 7 }]);
  assert.deepEqual(extractJson('önce {"a":"} değil"} sonra'), { a: '} değil' });
  assert.equal(extractJson('json yok'), null);
});
