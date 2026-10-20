import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OpenAICompatProvider, createProvider } from '../src/llm/index.js';
import { Settings } from '../src/core/settings.js';

// OpenAI uyumlu API taklidi: istekleri kaydeder, sirayla cevap verir
function fakeApi(replies, models = ['gpt-5.5', 'gpt-5.5-mini']) {
  const reqs = [];
  const fetchImpl = async (url, opt = {}) => {
    reqs.push({ url, headers: opt.headers, body: opt.body ? JSON.parse(opt.body) : null });
    if (url.endsWith('/models')) return { ok: true, status: 200, json: async () => ({ data: models.map((id) => ({ id })) }) };
    const r = replies.shift();
    return { ok: r.status ? r.status < 400 : true, status: r.status || 200, headers: new Map(), text: async () => JSON.stringify(r), json: async () => r };
  };
  return { reqs, fetchImpl };
}

test('OpenAI uyumlu: mesaj, araç çağrısı, araç sonucu ve görsel doğru biçime çevrilir; cevap ortak biçime döner', async () => {
  const { reqs, fetchImpl } = fakeApi([{ choices: [{ message: { content: null, tool_calls: [{ id: 'call_1', type: 'function', function: { name: 'hatirla', arguments: '{"bilgi":"x"}' } }] } }] }]);
  const p = new OpenAICompatProvider({ kind: 'openai', apiKey: 'sk-test', fastModel: 'gpt-5.5-mini', fetchImpl });
  const r = await p.chat({
    system: 'sistem', role: 'sohbet',
    tools: [{ name: 'hatirla', description: 'd', parameters: { type: 'object', properties: {} } }],
    messages: [
      { role: 'user', content: 'bak', images: [{ mime: 'image/png', data: 'QUJD' }] },
      { role: 'assistant', content: '', toolCalls: [{ id: 'call_0', name: 'saat', args: {} }] },
      { role: 'tool', toolCallId: 'call_0', name: 'saat', content: '12:00' },
    ],
  });
  const b = reqs[0].body;
  assert.equal(reqs[0].url, 'https://api.openai.com/v1/chat/completions');
  assert.equal(reqs[0].headers.Authorization, 'Bearer sk-test');
  assert.equal(b.model, 'gpt-5.5');
  assert.deepEqual(b.messages[0], { role: 'system', content: 'sistem' });
  assert.equal(b.messages[1].content[1].image_url.url, 'data:image/png;base64,QUJD');
  assert.deepEqual(b.messages[2].tool_calls[0], { id: 'call_0', type: 'function', function: { name: 'saat', arguments: '{}' } });
  assert.equal(b.messages[2].content, null);
  assert.deepEqual(b.messages[3], { role: 'tool', tool_call_id: 'call_0', content: '12:00' });
  assert.equal(b.tools[0].function.name, 'hatirla');
  assert.equal(b.temperature, undefined, 'akıl yürüten modeller sıcaklığı reddedebilir');
  assert.deepEqual(r.toolCalls, [{ id: 'call_1', name: 'hatirla', args: { bilgi: 'x' } }]);
  assert.equal(r.content, '');
});

test('OpenAI uyumlu: model rolleri; araç yoksa tools alanı gönderilmez; Gemini adresi', async () => {
  const { reqs, fetchImpl } = fakeApi([{ choices: [{ message: { content: 'tamam' } }] }]);
  const g = new OpenAICompatProvider({ kind: 'gemini', apiKey: 'k', fastModel: 'gemini-3.1-flash-lite', fetchImpl });
  assert.equal(g.modelFor('sohbet'), 'gemini-3.6-flash');
  assert.equal(g.modelFor('arka'), 'gemini-3.1-flash-lite');
  assert.equal(g.modelFor('gorsel'), 'gemini-3.6-flash');
  assert.equal(g.modelFor('kod'), 'gemini-3.6-flash');
  const r = await g.chat({ system: 's', messages: [{ role: 'user', content: 'selam' }], role: 'arka' });
  assert.equal(r.content, 'tamam');
  assert.equal(reqs[0].url, 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions');
  assert.equal(reqs[0].body.model, 'gemini-3.1-flash-lite');
  assert.equal('tools' in reqs[0].body, false);
});

test('OpenAI uyumlu: bağlantı kontrolü gerçek model listesini döner; olmayan modeli açıkça söyler', async () => {
  const ok = new OpenAICompatProvider({ kind: 'gemini', apiKey: 'k', fetchImpl: fakeApi([], ['models/gemini-3.6-flash', 'models/gemini-3.1-pro-preview']).fetchImpl });
  const h = await ok.health();
  assert.equal(h.ok, true);
  assert.deepEqual(h.models, ['gemini-3.1-pro-preview', 'gemini-3.6-flash'], '"models/" öneki atılır');
  const bad = new OpenAICompatProvider({ kind: 'openai', apiKey: 'k', model: 'gpt-9', fetchImpl: fakeApi([]).fetchImpl });
  const h2 = await bad.health();
  assert.equal(h2.ok, false);
  assert.match(h2.error, /"gpt-9" modeli yok/);
  assert.deepEqual(h2.models, ['gpt-5.5', 'gpt-5.5-mini']);
  const denied = new OpenAICompatProvider({ kind: 'openai', apiKey: 'k', fetchImpl: async () => ({ ok: false, status: 401 }) });
  assert.match((await denied.health()).error, /anahtarı geçersiz/);
});

test('OpenAI uyumlu: API hatası anlaşılır, düşünce etiketi cevaptan ayrılır', async () => {
  const p = new OpenAICompatProvider({ kind: 'openai', apiKey: 'k', fetchImpl: fakeApi([{ status: 400, error: { message: 'kötü istek' } }]).fetchImpl });
  await assert.rejects(p.chat({ system: 's', messages: [{ role: 'user', content: 'x' }] }), /OpenAI HTTP 400/);
  const q = new OpenAICompatProvider({ kind: 'gemini', apiKey: 'k', fetchImpl: fakeApi([{ choices: [{ message: { content: '<think>plan</think>Cevap' } }] }]).fetchImpl });
  const r = await q.chat({ system: 's', messages: [{ role: 'user', content: 'x' }] });
  assert.equal(r.content, 'Cevap');
  assert.equal(r.thinking, 'plan');
});

test('sağlayıcı seçimi ve ayarlar: anahtar yoksa açık hata; anahtarlar gizli', async () => {
  const miss = createProvider({ provider: 'gemini' });
  assert.match((await miss.health()).error, /Gemini API anahtarı girilmemiş/);
  const p = createProvider({ provider: 'openai', openaiKey: 'sk', openaiModel: 'gpt-5.5', openaiFastModel: 'gpt-5.5-mini' });
  assert.equal(p.name, 'openai:gpt-5.5');
  assert.equal(p.modelFor('hizli'), 'gpt-5.5-mini');
  const s = new Settings({ secure: false, env: {} });
  s.update({ llm: { provider: 'gemini', geminiKey: 'AIza-gizli' } });
  assert.equal(s.get().llm.geminiKey, 'AIza-gizli');
  assert.doesNotMatch(JSON.stringify(s.view()), /AIza-gizli/);
  assert.throws(() => s.update({ llm: { provider: 'baska' } }), /Bilinmeyen/);
  const e = new Settings({ secure: false, env: { OPENAI_API_KEY: 'sk-env' } });
  assert.equal(e.get().llm.openaiKey, 'sk-env');
});
