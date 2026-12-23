// Baglam olcumu: toplam token saglayicinin kendi sayisidir (4 saglayici), bolum dagilimi karakter payidir ve
// toplama birebir esittir; saglayici bildirmezse "tahmin" diye isaretlenir; Ollama penceresi dolunca uyarir.
import { bosPort } from './bos-port.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { AnthropicProvider, OpenAICompatProvider, OllamaProvider, SwitchableLLM, kullanimAnthropic, kullanimOpenAI, kullanimOllama, OLLAMA_PENCERE } from '../src/llm/index.js';
import { baglamKaydet, baglamOzet, baglamSifirla, baglamParcalari } from '../src/core/olcum.js';

const yanit = (j) => ({ ok: true, status: 200, headers: new Headers(), json: async () => j, text: async () => JSON.stringify(j) });

test('Anthropic: girdi = input + önbelleğe yazılan + önbellekten okunan (belgelenen alanlar)', async () => {
  assert.deepEqual(kullanimAnthropic({ input_tokens: 120, cache_creation_input_tokens: 3000, cache_read_input_tokens: 9000, output_tokens: 40 }), { girdi: 12120, cikti: 40, onbellek: 9000 });
  assert.deepEqual(kullanimAnthropic({ input_tokens: 500, output_tokens: 10 }), { girdi: 500, cikti: 10, onbellek: 0 });
  assert.equal(kullanimAnthropic(undefined), null);
  const p = new AnthropicProvider({ apiKey: 'k', fetchImpl: async () => yanit({ content: [{ type: 'text', text: 'ok' }], usage: { input_tokens: 7, cache_read_input_tokens: 93, output_tokens: 2 } }) });
  const r = await p.chat({ system: 's', messages: [{ role: 'user', content: 'x' }] });
  assert.deepEqual(r.kullanim, { girdi: 100, cikti: 2, onbellek: 93 });
});

test('OpenAI ve Gemini (OpenAI uyumlu): girdi = prompt_tokens (önbellek içinde)', async () => {
  assert.deepEqual(kullanimOpenAI({ prompt_tokens: 2048, completion_tokens: 30, prompt_tokens_details: { cached_tokens: 1024 } }), { girdi: 2048, cikti: 30, onbellek: 1024 });
  for (const kind of ['openai', 'gemini']) {
    const p = new OpenAICompatProvider({ kind, apiKey: 'k', fetchImpl: async () => yanit({ choices: [{ message: { content: 'ok' } }], usage: { prompt_tokens: 321, completion_tokens: 5 } }) });
    const r = await p.chat({ system: 's', messages: [{ role: 'user', content: 'x' }] });
    assert.deepEqual(r.kullanim, { girdi: 321, cikti: 5, onbellek: 0 }, kind);
  }
  assert.equal(kullanimOpenAI({}), null);
});

test('Ollama: prompt_eval_count (akışsız ve akışlı son parça); pencereye dayanınca kırpıldı işareti', async () => {
  assert.deepEqual(kullanimOllama({ prompt_eval_count: 2719, eval_count: 4 }), { girdi: 2719, cikti: 4, onbellek: null, pencere: OLLAMA_PENCERE, kirpildi: false });
  assert.equal(kullanimOllama({ prompt_eval_count: OLLAMA_PENCERE }).kirpildi, true);
  assert.equal(kullanimOllama({}), null);
  const srv = http.createServer((req, res) => {
    let b = '';
    req.on('data', (d) => { b += d; });
    req.on('end', () => {
      const j = JSON.parse(b);
      if (!j.stream) { res.end(JSON.stringify({ message: { content: 'ok' }, done: true, prompt_eval_count: 1222, eval_count: 3 })); return; }
      res.write(`${JSON.stringify({ message: { content: 'o' }, done: false })}\n`);
      res.end(JSON.stringify({ message: { content: 'k' }, done: true, prompt_eval_count: 1229, eval_count: 2 }));
    });
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  try {
    const p = new OllamaProvider({ url: `http://127.0.0.1:${srv.address().port}` });
    assert.equal((await p.chat({ system: 's', messages: [{ role: 'user', content: 'x' }] })).kullanim.girdi, 1222);
    assert.equal((await p.chat({ system: 's', messages: [{ role: 'user', content: 'x' }], onText: () => {} })).kullanim.girdi, 1229);
  } finally { srv.close(); }
});

test('dağılım: bölümler sistem metnini birebir karşılar (ayraçlar ayrı), token toplamı sağlayıcının sayısına eşit', () => {
  const system = ['persona metni', 'kimlik', 'durum a\n\ndurum b'].join('\n\n---\n\n');
  const req = { system, bolumler: [{ ad: 'persona', karakter: 13 }, { ad: 'kimlik', karakter: 6 }, { ad: 'konuşma', karakter: 7 }, { ad: 'takvim', karakter: 7 }],
    messages: [{ role: 'user', content: 'merhaba' }, { role: 'assistant', content: 'a', toolCalls: [{ name: 'x', args: {} }] }, { role: 'tool', content: 'sonuç' }], tools: [{ name: 'x' }] };
  const { parca } = baglamParcalari(req);
  const sistemPayi = parca.filter((x) => !['mesaj / olay', 'kendi adımları', 'araç sonuçları', 'araç tanımları'].includes(x.ad)).reduce((a, b) => a + b.karakter, 0);
  assert.equal(sistemPayi, system.length, 'sistem metninin her karakteri bir bölüme düşer');
  assert.equal(parca.find((x) => x.ad === 'ayraçlar').karakter, system.length - 33);
  baglamSifirla();
  const k = baglamKaydet({ req, kullanim: { girdi: 1000, cikti: 5 }, model: 'm' });
  assert.equal(k.kaynak, 'sağlayıcı');
  const top = k.bolumler.reduce((a, b) => a + b.token, 0);
  assert.ok(Math.abs(top - 1000) <= k.bolumler.length, `yuvarlama dışında toplam = sağlayıcı (${top})`);
});

test('sağlayıcı sayı vermezse "tahmin" diye işaretlenir; özet medyan, kırpılma ve bölüm paylarını verir', () => {
  baglamSifirla();
  const k = baglamKaydet({ req: { system: 'x'.repeat(350), messages: [] }, kullanim: null });
  assert.equal(k.kaynak, 'tahmin');
  assert.equal(k.girdi, 125, '350 karakter / 2,8');
  baglamKaydet({ req: { system: 'y'.repeat(100), messages: [{ role: 'user', content: 'z', images: [{}] }] }, kullanim: { girdi: OLLAMA_PENCERE, kirpildi: true, pencere: OLLAMA_PENCERE } });
  const o = baglamOzet();
  assert.equal(o.n, 2);
  assert.equal(o.kirpilan, 1);
  assert.deepEqual(o.kaynak, { 'sağlayıcı': 1, tahmin: 1 });
  assert.equal(o.son[0].dagilim, 'görsel var: dağılım güvenilmez');
  assert.ok(o.bolum.length >= 1);
  baglamSifirla();
});

test('sarmalayıcı her çağrıyı ölçer (yedek dahil) ve cevabı değiştirmez', async () => {
  baglamSifirla();
  const ic = { name: 'sahte', chat: async () => ({ content: 'ok', toolCalls: [], kullanim: { girdi: 42, cikti: 1 } }) };
  const llm = new SwitchableLLM(ic);
  const r = await llm.chat({ system: 'abc', messages: [{ role: 'user', content: 'x' }], role: 'sohbet' });
  assert.equal(r.content, 'ok');
  const o = baglamOzet();
  assert.equal(o.n, 1);
  assert.equal(o.son[0].girdi, 42);
  assert.equal(o.son[0].rol, 'sohbet');
  baglamSifirla();
});

import { openDb } from '../src/core/db.js';
import { Gate } from '../src/hands/gate.js';
import { nameSelf, setOwnerName } from '../src/core/identity.js';
import { seedMemory } from '../src/memory/index.js';
import { think } from '../src/mind/think.js';

test('gerçek muhakeme: bölümler sistem metnini birebir karşılar; durum kendi parçalarına açılır', async () => {
  const store = openDb(':memory:');
  seedMemory(store);
  nameSelf(store, 'Nüra', 'test');
  setOwnerName(store, 'Efe');
  store.addAgenda?.({ title: 'Vize çalış', due: Date.now() + 86400e3 });
  store.addMessage({ role: 'sahip', text: 'merhaba', channel: 'web' });
  let istek = null;
  const llm = { chat: async (req) => { istek = req; return { content: 'tamam', toolCalls: [] }; } };
  const gate = new Gate({ store, say: async () => {} });
  await think({ llm, store, gate, events: [{ id: 1, source: 'web', kind: 'mesaj', text: 'yarın ne var' }], trigger: 'sahip', userText: 'yarın ne var' });
  const toplam = istek.bolumler.reduce((a, b) => a + b.karakter, 0);
  const ayrac = '\n\n---\n\n'.length;
  const ustSayisi = istek.system.split('\n\n---\n\n').length;
  // Fark yalniz ust ayraclar ve durumun kendi ic ayraclaridir (\n\n): hicbir metin bolumsuz kalmaz, hicbiri iki kez sayilmaz
  const durumParca = istek.bolumler.filter((b) => !['persona', 'kimlik', 'mod', 'kod modu', 'saat', 'hafıza', 'ilişkiler', 'kanal notu', 'ek not'].includes(b.ad)).length;
  assert.equal(istek.system.length - toplam, (ustSayisi - 1) * ayrac + Math.max(0, durumParca - 1) * 2);
  assert.ok(istek.bolumler.some((b) => b.ad === 'persona') && istek.bolumler.some((b) => b.ad === 'saat'));
  assert.ok(!istek.bolumler.some((b) => b.ad === 'durum'), 'durum parçalarına açıldı');
});

import { gosterge } from '../src/core/olcum.js';

test('gösterge: son sohbet düşüncesinin pencereye oranı, en büyük bölümler ve bugünkü toplam', () => {
  baglamSifirla();
  baglamKaydet({ req: { system: 'a'.repeat(100), messages: [] }, kullanim: { girdi: 500, cikti: 10 }, rol: 'arka' });
  baglamKaydet({ req: { system: 'b'.repeat(100), bolumler: [{ ad: 'persona', karakter: 60 }, { ad: 'hafıza', karakter: 40 }], messages: [] }, kullanim: { girdi: 16384, cikti: 50, pencere: 32768 }, rol: 'sohbet', model: 'm' });
  const g = gosterge();
  assert.equal(g.son.girdi, 16384);
  assert.equal(g.son.oran, 50);
  assert.equal(g.son.bolumler[0].ad, 'persona');
  assert.deepEqual(g.bugun, { cagri: 2, girdi: 16884, cikti: 60 });
  baglamSifirla();
  assert.equal(gosterge().son, null);
});

test('Ollama bulut modeli: num_ctx yok sayılır; pencere modelin kendi sınırı, kırpıldı uyarısı yok', () => {
  const k = kullanimOllama({ prompt_eval_count: 45019, eval_count: 3 }, { bulut: true, pencere: 1048576 });
  assert.deepEqual([k.pencere, k.kirpildi], [1048576, false]);
  assert.equal(kullanimOllama({ prompt_eval_count: 32768 }).kirpildi, true, 'yerelde 32.768 gerçek sınır');
});

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../src/app.js';

test('/api/gosterge: son ölçüm saklanır; yeniden başlayınca (bellek boş) saklanan gösterilir', async () => {
  baglamSifirla();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sen-gos-'));
  const port = await bosPort();
  const app = await createApp({ dataDir: dir, port, env: { LLM_PROVIDER: 'ollama', OLLAMA_URL: 'http://127.0.0.1:1', PULSE_MINUTES: '0', WATCH_DIRS: dir, SENESCHAL_RITIM: '0' }, notify: async () => {} });
  await app.start();
  const al = async () => (await fetch(`http://127.0.0.1:${port}/api/gosterge`)).json();
  try {
    assert.equal((await al()).son, null);
    baglamKaydet({ req: { system: 'x', messages: [] }, kullanim: { girdi: 1234, pencere: 1048576 }, rol: 'sohbet', model: 'glm-5.3:cloud' });
    assert.equal((await al()).son.girdi, 1234);
    baglamSifirla();
    assert.equal((await al()).son.girdi, 1234, 'saklanan');
  } finally { await app.stop(); fs.rmSync(dir, { recursive: true, force: true }); baglamSifirla(); }
});
