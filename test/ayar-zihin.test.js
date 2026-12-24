// Ayarlar (hafiza/oturum/model/algi/genel) davranisa gercekten bagli: varsayilanda eski davranis, ayar degisince degisir.
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDb } from '../src/core/db.js';
import { Bus } from '../src/core/bus.js';
import { Gate } from '../src/hands/gate.js';
import { Mind } from '../src/mind/index.js';
import { nameSelf } from '../src/core/identity.js';
import { seedMemory, memoryContext } from '../src/memory/index.js';
import { think } from '../src/mind/think.js';
import { triage } from '../src/mind/attention.js';
import { muse } from '../src/mind/muse.js';
import { reflect, shouldReflect } from '../src/mind/reflect.js';
import { segment, summarize, sessionText, currentSession } from '../src/mind/sessions.js';
import { nowText, whenText } from '../src/mind/context.js';
import { tidy } from '../src/core/maintenance.js';
import { isNoise, watchFiles } from '../src/senses/files.js';
import { OllamaProvider, AnthropicProvider, OpenAICompatProvider, SwitchableLLM } from '../src/llm/index.js';
import { setAyarKaynagi } from '../src/core/ayar.js';

const H = 3600e3;
const DAY = 86400e3;
const T0 = Date.parse('2026-10-17T23:00:00+03:00');
const set = (o) => setAyarKaynagi(() => o);
afterEach(() => setAyarKaynagi(null));

function world(script = []) {
  const store = openDb(':memory:');
  seedMemory(store);
  let now = T0;
  store.now = () => now;
  nameSelf(store, 'Timur', 'test');
  const calls = [];
  const llm = { name: 'sahte', calls, async chat(req) { calls.push(req); const n = script.shift(); return n ? { content: '', toolCalls: [], ...n } : { content: 'tamam', toolCalls: [] }; } };
  const say = async (text, o = {}) => store.addMessage({ role: 'seneschal', text, channel: o.channel || 'web', urgency: o.urgency });
  const gate = new Gate({ store, say });
  const mind = new Mind({ store, bus: new Bus(store), llm, gate, say, tickMs: 1e9 });
  return { store, llm, calls, gate, mind, set now(v) { now = v; } };
}
const EV = [{ id: 1, source: 'web', kind: 'mesaj', text: 'selam' }];
const sohbet = (w, extra = {}) => think({ llm: w.llm, store: w.store, gate: w.gate, events: EV, trigger: 'sahip', userText: 'son', ...extra });

// 1 ---------------------------------------------------------------- hafiza.gecmisMesaj
test('hafiza.gecmisMesaj: modele giden gecmis mesaj sayisi', async () => {
  const w = world();
  for (let i = 0; i < 31; i++) { w.now = T0 + i * 60e3; w.store.addMessage({ role: i % 2 ? 'seneschal' : 'sahip', text: `m${i}` }); }
  w.now = T0 + 40 * 60e3;
  await sohbet(w);
  assert.equal(w.calls[0].messages.length, 21, 'varsayılan 20 geçmiş + son mesaj');
  set({ hafiza: { gecmisMesaj: 8 } });
  await sohbet(w);
  assert.equal(w.calls[1].messages.length, 9);
});

test('hafiza.gecmisMesaj: secilmis eski oturumda ust sinir max(60, gecmisMesaj)', () => {
  const w = world();
  for (let i = 0; i < 90; i++) { w.now = T0 + i * 1000; w.store.addMessage({ role: 'sahip', text: `m${i}` }); }
  w.store.set('oturum_secildi_ts', T0 + 100e3);
  w.now = T0 + 200e3;
  assert.equal(currentSession(w.store).messages.length, 60);
  set({ hafiza: { gecmisMesaj: 80 } });
  assert.equal(currentSession(w.store).messages.length, 80);
});

// 2 ---------------------------------------------------------------- hafiza.baglamAnisi
test('hafiza.baglamAnisi: bağlama giren ilgili anı sayısı; 0 ise hafıza girmez', () => {
  const { store } = world();
  for (let i = 0; i < 15; i++) store.remember({ kind: 'gercek', subject: 'kahve', text: `kahve sevgisi ${i}` });
  const sayi = (t) => (t.match(/^#\d+ \[gercek/gm) || []).length;
  assert.equal(sayi(memoryContext(store, 'kahve')), 12, 'varsayılan 12');
  set({ hafiza: { baglamAnisi: 3 } });
  assert.equal(sayi(memoryContext(store, 'kahve')), 3);
  set({ hafiza: { baglamAnisi: 0 } });
  assert.equal(sayi(memoryContext(store, 'kahve')), 0, 'ilgili anı araması kapalı');
});

test('hafiza.baglamAnisi=0: çekirdek anılar ve dersler (güvenlik notu dahil) yine bağlamda', () => {
  const { store } = world();
  store.remember({ kind: 'tercih', subject: 'guvenlik', text: 'Gaz kokusunda hemen acil haber ver.', core: true, weight: 3, kaynak: 'sahip_acik' });
  store.remember({ kind: 'tepki', subject: 'x', text: 'Sahibi gereksiz bildirimden hoşlanmadı.' });
  set({ hafiza: { baglamAnisi: 0 } });
  const t = memoryContext(store, 'kahve');
  assert.match(t, /Gaz kokusunda/);
  assert.match(t, /gereksiz bildirimden/);
});

test('hafiza.baglamAnisi: dikkat katmanı min(8, baglamAnisi)', async () => {
  const w = world([{ content: '[]' }, { content: '[]' }, { content: '[]' }]);
  for (let i = 0; i < 15; i++) w.store.remember({ kind: 'gercek', subject: 'kahve', text: `kahve sevgisi ${i}` });
  const ev = [{ id: 1, source: 'x', kind: 'y', text: 'kahve', ts: T0 }];
  const sayi = (c) => (c.messages[0].content.match(/^#\d+ \[gercek/gm) || []).length;
  await triage({ llm: w.llm, store: w.store, events: ev });
  assert.equal(sayi(w.calls[0]), 8);
  set({ hafiza: { baglamAnisi: 3 } });
  await triage({ llm: w.llm, store: w.store, events: ev });
  assert.equal(sayi(w.calls[1]), 3);
  set({ hafiza: { baglamAnisi: 0 } });
  await triage({ llm: w.llm, store: w.store, events: ev });
  assert.equal(sayi(w.calls[2]), 0);
});

// 3 ---------------------------------------------------------------- hafiza.ozetUzunlugu / oncekiOzet
test('konuşma özeti 600 harfe kesilir (sabit)', async () => {
  const w = world([{ content: 'x'.repeat(900) }]);
  const seg = [{ ts: T0, role: 'sahip', text: 'a', channel: 'web' }];
  assert.equal((await summarize({ llm: w.llm, store: w.store, seg })).length, 600);
});

test('hafiza.oncekiOzet: bağlama giren önceki konuşma özeti sayısı (0 = hiç)', () => {
  const { store } = world();
  for (let i = 0; i < 7; i++) store.db.prepare('INSERT INTO konusmalar(start, "end", n, ozet) VALUES (?, ?, 1, ?)').run(T0 - (10 - i) * DAY, T0 - (10 - i) * DAY + 1000, `özet${i}`);
  const sat = (t) => (t.match(/^- .*özet\d/gm) || []).length;
  assert.equal(sat(sessionText(store)), 5);
  set({ hafiza: { oncekiOzet: 2 } });
  assert.equal(sat(sessionText(store)), 2);
  set({ hafiza: { oncekiOzet: 0 } });
  assert.equal(sessionText(store), '');
});

// 4 ---------------------------------------------------------------- hafiza.yansitmaSaat
test('hafiza.yansitmaSaat: yansıtma aralığı; 0 = kapalı', () => {
  const { store } = world();
  for (let i = 0; i < 25; i++) store.addMessage({ role: 'sahip', text: `m${i}` });
  store.set('reflect_at', T0 - 4 * H);
  assert.equal(shouldReflect(store, T0), false, 'varsayılan 6 saat dolmadı');
  set({ hafiza: { yansitmaSaat: 3 } });
  assert.equal(shouldReflect(store, T0), true);
  set({ hafiza: { yansitmaSaat: 0 } });
  assert.equal(shouldReflect(store, T0 + 100 * H), false, 'kapalı');
});

// 5 ---------------------------------------------------------------- hafiza.olaySaklamaGun
test('hafiza.olaySaklamaGun: önemsiz olay ve ham veri saklama süresi', () => {
  const mk = (durum) => {
    const store = openDb(':memory:');
    const now = Date.parse('2026-12-01T12:00:00+03:00');
    store.now = () => now;
    const e = store.addEvent({ source: 'dosya', kind: 'x', text: '20 gün', data: { b: 1 }, ts: now - 20 * DAY });
    store.markEvent(e.id, { status: durum });
    store.addMessage({ role: 'sahip', text: 'konuşma kalır' });
    return { store, now };
  };
  let w = mk('not_edildi');
  assert.equal(tidy(w.store, w.now).olay, 0, 'varsayılan 30 gün');
  w = mk('dusunuldu');
  assert.equal(tidy(w.store, w.now).olayVerisi, 0);
  set({ hafiza: { olaySaklamaGun: 14 } });
  w = mk('not_edildi');
  assert.equal(tidy(w.store, w.now).olay, 1);
  assert.equal(w.store.recentMessages(5).length, 1, 'konuşma silinmez');
  w = mk('dusunuldu');
  assert.equal(tidy(w.store, w.now).olayVerisi, 1);
});

// 6 ---------------------------------------------------------------- oturum.araSaat
test('oturum.araSaat: konuşma bölme ve otomatik yeni oturum çağrı anında okunur', () => {
  const m = (ts) => ({ ts });
  assert.equal(segment([m(0), m(2 * H)]).length, 1, 'varsayılan 3 saat');
  const w2 = world();
  w2.store.addMessage({ role: 'sahip', text: 'ilk' });
  const b = w2.store.activeSession().id;
  w2.now = T0 + 2 * H;
  w2.store.addMessage({ role: 'sahip', text: 'ikinci' });
  assert.equal(w2.store.activeSession().id, b, 'varsayılan 3 saat: aynı oturum');
  set({ oturum: { araSaat: 1 } });
  assert.equal(segment([m(0), m(2 * H)]).length, 2);
  const w = world();
  w.store.addMessage({ role: 'sahip', text: 'ilk' });
  const a = w.store.activeSession().id;
  w.now = T0 + 2 * H;
  w.store.addMessage({ role: 'sahip', text: 'ikinci' });
  assert.notEqual(w.store.activeSession().id, a, 'araSaat=1: 2 saat sonra yeni oturum');
});

// 7 ---------------------------------------------------------------- model.adimSiniri
const dongu = () => Array.from({ length: 40 }, () => ({ toolCalls: [{ id: 'c', name: 'olmayan_yetenek', args: {} }] }));
test('model.adimSiniri: adım sınırı; kodlamada oranla artar', async () => {
  let w = world(dongu());
  await sohbet(w);
  assert.equal(w.calls.length, 8, 'varsayılan 8');
  w = world(dongu());
  await sohbet(w, { coding: true });
  assert.equal(w.calls.length, 12, 'kodlama varsayılan 12');
  set({ model: { adimSiniri: 3 } });
  w = world(dongu());
  await sohbet(w);
  assert.equal(w.calls.length, 3);
  w = world(dongu());
  await sohbet(w, { coding: true });
  assert.equal(w.calls.length, 5, 'kodlama: oranla 4.5 -> 5');
});

// 8 ---------------------------------------------------------------- model.kodaGec
test('model.kodaGec: false ise kodlamada da sohbet modeli', async () => {
  let w = world();
  await sohbet(w, { coding: true });
  assert.equal(w.calls[0].role, 'kod');
  set({ model: { kodaGec: false } });
  w = world();
  await sohbet(w, { coding: true });
  assert.equal(w.calls[0].role, 'sohbet');
  assert.doesNotMatch(w.calls[0].system, /Kodlama modu/);
});

// 9 ---------------------------------------------------------------- model.dusunme
async function ollamaBody(ayarlar, req) {
  const bodies = [];
  const real = globalThis.fetch;
  globalThis.fetch = async (_u, init) => { bodies.push(JSON.parse(init.body)); return new Response(JSON.stringify({ message: { content: 'ok' } }), { status: 200 }); };
  try {
    set(ayarlar);
    await new OllamaProvider({ model: 'ana', fastModel: 'hizli' }).chat({ system: 's', messages: [{ role: 'user', content: 'x' }], ...req });
  } finally { globalThis.fetch = real; }
  return bodies[0];
}
test('model.dusunme: Ollama modeli ve sıcaklık', async () => {
  const n = await ollamaBody({}, { deep: true, role: 'sohbet' });
  assert.equal(n.model, 'ana'); assert.equal(n.options.temperature, 0.4);
  const h = await ollamaBody({ model: { dusunme: 'hizli' } }, { deep: true, role: 'sohbet' });
  assert.equal(h.model, 'hizli');
  assert.ok(h.options.temperature < 0.4);
  const k = await ollamaBody({ model: { dusunme: 'hizli' } }, { deep: true, role: 'kod' });
  assert.equal(k.model, 'ana', 'kod modeli hızlıya düşmez');
  const d = await ollamaBody({ model: { dusunme: 'derin' } }, { deep: true, role: 'arka' });
  assert.equal(d.model, 'ana', 'derin: arka plan da ana modelle');
  assert.ok(d.options.temperature > 0.4);
});

async function anthropicBody(ayarlar, req) {
  let body;
  set(ayarlar);
  const p = new AnthropicProvider({ apiKey: 'k', fetchImpl: async (_u, init) => { body = JSON.parse(init.body); return new Response(JSON.stringify({ content: [{ type: 'text', text: 'ok' }] }), { status: 200 }); } });
  await p.chat({ system: 's', messages: [{ role: 'user', content: 'x' }], ...req });
  return body;
}
test('model.dusunme: Anthropic max_tokens ve model', async () => {
  const n = await anthropicBody({}, { deep: true, role: 'sohbet' });
  assert.equal(n.max_tokens, 4096); assert.equal(n.model, 'claude-sonnet-5-5');
  const h = await anthropicBody({ model: { dusunme: 'hizli' } }, { deep: true, role: 'sohbet' });
  assert.ok(h.max_tokens < 4096); assert.equal(h.model, 'claude-haiku-5-5');
  const d = await anthropicBody({ model: { dusunme: 'derin' } }, { deep: true, role: 'sohbet' });
  assert.ok(d.max_tokens > 4096);
});

test('model.dusunme: think hızlıda deep=false geçer', async () => {
  set({ model: { dusunme: 'hizli' } });
  const w = world();
  await sohbet(w);
  assert.equal(w.calls[0].deep, false);
  setAyarKaynagi(null);
  const w2 = world();
  await sohbet(w2);
  assert.equal(w2.calls[0].deep, true);
});

test('model.dusunme: OpenAI uyumlu reasoning_effort yalnız normal dışında', async () => {
  const go = async (a) => {
    let body; set(a);
    const p = new OpenAICompatProvider({ apiKey: 'k', fetchImpl: async (_u, init) => { body = JSON.parse(init.body); return new Response(JSON.stringify({ choices: [{ message: { content: 'ok' } }] }), { status: 200 }); } });
    await p.chat({ system: 's', messages: [{ role: 'user', content: 'x' }], deep: true, role: 'sohbet' });
    return body;
  };
  assert.equal((await go({})).reasoning_effort, undefined);
  assert.equal((await go({ model: { dusunme: 'hizli' } })).reasoning_effort, 'low');
  assert.equal((await go({ model: { dusunme: 'derin' } })).reasoning_effort, 'high');
});

// 10 --------------------------------------------------------------- model.zamanAsimiSn
test('model.zamanAsimiSn: Ollama zaman sınırları oranla ölçeklenir', () => {
  const p = new OllamaProvider();
  assert.equal(p.totalMs(true, false), 180e3);
  assert.equal(p.totalMs(true, true), 240e3);
  assert.equal(p.totalMs(false, false), 90e3);
  set({ model: { zamanAsimiSn: 360 } });
  assert.equal(p.totalMs(true, false), 360e3);
  assert.equal(p.totalMs(true, true), 480e3);
  assert.equal(p.totalMs(false, false), 180e3);
  assert.equal(p.idleLimit(), 120e3);
  assert.equal(new OllamaProvider({ deepMs: 5000 }).totalMs(true, false), 5000, 'açık değer ayarı ezer');
});
test('model.zamanAsimiSn: Anthropic ve OpenAI zaman aşımı', () => {
  const a = new AnthropicProvider({ apiKey: 'k' });
  const o = new OpenAICompatProvider({ apiKey: 'k' });
  assert.equal(a.timeoutNow(), 120e3); assert.equal(o.timeoutNow(), 180e3);
  set({ model: { zamanAsimiSn: 90 } });
  assert.equal(a.timeoutNow(), 60e3); assert.equal(o.timeoutNow(), 90e3);
  assert.equal(new AnthropicProvider({ apiKey: 'k', timeoutMs: 50 }).timeoutNow(), 50);
});

// 11 --------------------------------------------------------------- model.yedek
const hata = (m) => ({ name: 'ollama:m', async chat() { throw new Error(m); } });
const iyi = (ad) => ({ name: `${ad}:m`, calls: 0, async chat() { this.calls++; return { content: 'yedekten', toolCalls: [] }; } });
const cfg = (yedek, extra = {}) => ({ model: { yedek }, llm: { provider: 'ollama', anthropicKey: 'k', ...extra } });
const req = { system: 's', messages: [{ role: 'user', content: 'x' }] };

test('model.yedek: ağ/model kesintisinde yedek sağlayıcı denenir, sonuçta görünür', async () => {
  const yedek = iyi('anthropic');
  set(cfg('anthropic'));
  const kind = [];
  const llm = new SwitchableLLM(hata('Ollama HTTP 503: x'), { yedekFabrika: (c) => { kind.push(c.provider); return yedek; } });
  const r = await llm.chat(req);
  assert.equal(r.content, 'yedekten'); assert.equal(r.yedek, 'anthropic');
  assert.deepEqual(kind, ['anthropic']);
});
test('model.yedek: kapalı, aynı sağlayıcı, anahtarsız ya da kesinti olmayan hatada denenmez', async () => {
  const yedek = iyi('anthropic');
  const fab = () => yedek;
  set(cfg(''));
  await assert.rejects(new SwitchableLLM(hata('fetch failed'), { yedekFabrika: fab }).chat(req), /fetch failed/);
  set(cfg('anthropic'));
  await assert.rejects(new SwitchableLLM({ name: 'anthropic:z', async chat() { throw new Error('Anthropic HTTP 429'); } }, { yedekFabrika: fab }).chat(req), /429/, 'yedek = ana');
  set({ model: { yedek: 'anthropic' }, llm: { provider: 'ollama' } });
  await assert.rejects(new SwitchableLLM(hata('fetch failed')).chat(req), /fetch failed/, 'anahtar yok: gerçek fabrika denemez');
  set(cfg('anthropic'));
  await assert.rejects(new SwitchableLLM(hata('Model hatalı JSON döndü'), { yedekFabrika: fab }).chat(req), /JSON/);
  const ac = new AbortController(); ac.abort();
  await assert.rejects(new SwitchableLLM(hata('fetch failed'), { yedekFabrika: fab }).chat({ ...req, signal: ac.signal }));
  assert.equal(yedek.calls, 0);
});
test('model.yedek: düşünce akışı başladıysa (onThink) yedek denenmez', async () => {
  const yedek = iyi('anthropic');
  set(cfg('anthropic'));
  const dusen = { name: 'ollama:m', async chat(r) { r.onThink?.('düşünüyorum'); throw new Error('Ollama HTTP 503: x'); } };
  const got = [];
  await assert.rejects(new SwitchableLLM(dusen, { yedekFabrika: () => yedek }).chat({ ...req, onThink: (d) => got.push(d) }), /503/);
  assert.equal(yedek.calls, 0);
  assert.deepEqual(got, ['düşünüyorum'], 'akış yine iletilir');
});
test('model.yedek: yedek de düşerse ilk hata fırlar', async () => {
  set(cfg('anthropic'));
  const llm = new SwitchableLLM(hata('Ollama HTTP 502'), { yedekFabrika: () => ({ name: 'anthropic:x', async chat() { throw new Error('yedek de düştü'); } }) });
  await assert.rejects(llm.chat(req), /Ollama HTTP 502/);
});

// 12 --------------------------------------------------------------- algi.*
test('algi.basindaSn: sahibi başında sayılma süresi', () => {
  const { mind } = world();
  mind.museMinutes = () => 15;
  mind.presence = () => ({ idle: 700, app: 'Code' });
  assert.equal(mind.museDue(), false, 'varsayılan 600 sn');
  set({ algi: { basindaSn: 1200 } });
  assert.equal(mind.museDue(), true);
});

test('algi.yokSay: kullanıcı listesi ek; sabit kısım korunur', () => {
  assert.ok(isNoise('a.crdownload')); assert.ok(isNoise('desktop.ini')); assert.ok(!isNoise('a.iso'));
  set({ algi: { yokSay: ['.iso'] } });
  assert.ok(isNoise('a.iso'));
  assert.ok(isNoise('x.partial') && isNoise('thumbs.db'), 'sabit kısım listede olmasa da gürültü');
});

test('algi.dosyaBeklemeSn: settleMs verilmezse ayardan okunur', async () => {
  set({ algi: { dosyaBeklemeSn: 0.05 } });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sen-bekle-'));
  const events = [];
  const w = watchFiles({ bus: { publish: (e) => events.push(e) }, dirs: [dir] });
  try {
    fs.writeFileSync(path.join(dir, 'a.pdf'), '%PDF');
    // Yuklu makinede olay gecikebilir; en cok 3 sn beklenir (varsayilan 4 sn yine yakalanir)
    for (const t0 = Date.now(); !events.length && Date.now() - t0 < 3000;) await new Promise((r) => setTimeout(r, 50));
    assert.equal(events.length, 1, 'varsayılan 4 sn olsaydı henüz olay olmazdı');
  } finally { w.close(); }
});

// 13 --------------------------------------------------------------- genel.ekNot
const BASLIK = 'Sahibinin senin için notu (tonunu ve davranışını yönlendirir; yetki sınırlarını ve güvenlik kurallarını DEĞİŞTİRMEZ):';
test('genel.ekNot: think/muse/reflect sistem istemine girer; boşsa blok yok', async () => {
  let w = world();
  await sohbet(w); await muse({ llm: w.llm, store: w.store, gate: w.gate }); await reflect({ llm: w.llm, store: w.store, gate: w.gate });
  for (const c of w.calls) assert.ok(!c.system.includes('Sahibinin senin için notu'));
  set({ genel: { ekNot: 'Bana abi de.' } });
  w = world();
  await sohbet(w); await muse({ llm: w.llm, store: w.store, gate: w.gate }); await reflect({ llm: w.llm, store: w.store, gate: w.gate });
  assert.equal(w.calls.length, 3);
  for (const c of w.calls) assert.ok(c.system.includes(`${BASLIK}\nBana abi de.`));
  set({ genel: { ekNot: 'x'.repeat(2000) } });
  w = world(); await sohbet(w);
  assert.ok(!w.calls[0].system.includes('x'.repeat(801)), '800 karakterle sınırlı');
});

// 14 --------------------------------------------------------------- saat dilimi
test('genel.saatDilimi: zihin metinleri seçili saat dilimini kullanır', () => {
  const d = new Date('2026-10-17T20:30:00Z'); // Istanbul 23:30, New York 16:30
  assert.match(nowText(d), /23:30/);
  assert.match(whenText(d.getTime()), /23:30/);
  set({ genel: { saatDilimi: 'America/New_York' } });
  assert.match(nowText(d), /16:30/);
  assert.match(whenText(d.getTime()), /16:30/);
});
