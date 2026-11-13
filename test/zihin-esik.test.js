// Zihin esigi: onemsiz olay muse'u uyandirmaz, bos tur dusunce sayilmaz, dikkat atlananda temkinli degil.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { Bus } from '../src/core/bus.js';
import { seedMemory } from '../src/memory/index.js';
import { Gate } from '../src/hands/gate.js';
import { Mind } from '../src/mind/index.js';
import { nameSelf } from '../src/core/identity.js';
import { triage } from '../src/mind/attention.js';
import { muse } from '../src/mind/muse.js';
import { think } from '../src/mind/think.js';
import { disIcerik } from '../src/mind/context.js';
import { tools } from '../src/hands/tools.js';

const T0 = Date.parse('2026-10-17T23:00:00+03:00');
function world(script = []) {
  const store = openDb(':memory:');
  seedMemory(store);
  let now = T0;
  store.now = () => now;
  nameSelf(store, 'Timur', 'test');
  const bus = new Bus(store);
  const calls = [];
  const llm = { name: 'sahte', calls, async chat(req) { calls.push(req); const n = script.shift(); return n ? { content: '', toolCalls: [], ...n } : { content: 'tamam', toolCalls: [] }; } };
  const say = async (text, o = {}) => store.addMessage({ role: 'seneschal', text, channel: o.channel || 'web', urgency: o.urgency, oturum: o.oturum });
  const gate = new Gate({ store, say });
  const mind = new Mind({ store, bus, llm, gate, say, tickMs: 1e9 });
  const ui = [];
  bus.on('ui', (p) => ui.push(p));
  return { store, llm, gate, mind, ui, calls, at: (ms) => { now = T0 + ms; } };
}
const idOf = (m) => (m && typeof m === 'object' ? m.id : m);

test('muse parmak izi: yalniz dusunulen olay degistirir; not_edildi ve yeni olay degistirmez', () => {
  const w = world();
  const p = { app: 'Code' };
  const a = w.mind.museFingerprint(p);
  const e1 = w.store.addEvent({ source: 'dosya', kind: 'yeni_dosya', text: 'gecici.tmp' });
  assert.equal(w.mind.museFingerprint(p), a, 'bekleyen (yeni) olay');
  w.store.markEvent(e1.id, { status: 'not_edildi' });
  assert.equal(w.mind.museFingerprint(p), a, 'not_edildi');
  const e2 = w.store.addEvent({ source: 'whatsapp', kind: 'mesaj', text: 'Ali: yarin gorusuruz' });
  w.store.markEvent(e2.id, { status: 'dusunuldu' });
  assert.notEqual(w.mind.museFingerprint(p), a, 'dusunuldu olay muse uyandirir');
});

test('muse: yalniz not_edildi olay eklenince museDue false; dusunuldu olayda true', async () => {
  const w = world();
  w.mind.museMinutes = () => 15;
  w.mind.presence = () => ({ idle: 5, app: 'Code' });
  await w.mind.museNow(); // parmak izini kaydeder
  w.store.set('muse_at', Date.now() - 20 * 60e3);
  const e = w.store.addEvent({ source: 'dosya', kind: 'yeni_dosya', text: 'x.tmp' });
  w.store.markEvent(e.id, { status: 'not_edildi' });
  assert.equal(w.mind.museDue(), false);
  w.store.set('muse_at', Date.now() - 20 * 60e3);
  const f = w.store.addEvent({ source: 'whatsapp', kind: 'mesaj', text: 'Ali yazdi' });
  w.store.markEvent(f.id, { status: 'dusunuldu' });
  assert.equal(w.mind.museDue(), true);
});

test('process: model PAS derse arayuze thought gitmez; bir sey yaptiysa gider', async () => {
  const w = world([{ content: 'PAS' }, { content: 'Hatirlatma ekledim; sinav yaklasiyor.' }]);
  const e1 = w.store.addEvent({ source: 'kendim', kind: 'not_zamani', text: 'not 1' });
  await w.mind.process([e1]);
  assert.equal(w.ui.filter((p) => p.type === 'thought').length, 0, 'PAS: dusunce yayinlanmaz');
  assert.equal(w.store.event(e1.id).status, 'dusunuldu', 'yine de kayda gecer');
  const e2 = w.store.addEvent({ source: 'kendim', kind: 'not_zamani', text: 'not 2' });
  await w.mind.process([e2]);
  assert.equal(w.ui.filter((p) => p.type === 'thought').length, 1);
});

test('dogmamisken tehlike: 2000den fazla bekleyen olay arasinda da bulunur', async () => {
  const store = openDb(':memory:');
  seedMemory(store);
  const said = [];
  const bus = new Bus(store);
  const gate = new Gate({ store, say: async () => {} });
  const mind = new Mind({ store, bus, llm: { chat: async () => { throw new Error('model cagrilmamali'); } }, gate, say: async (t, o) => { said.push({ t, ...o }); }, tickMs: 1e9 });
  const ins = store.db.prepare("INSERT INTO events(ts, source, kind, text, data, status) VALUES (?, 'dosya', 'x', ?, NULL, 'yeni')");
  store.db.exec('BEGIN');
  for (let i = 0; i < 2100; i++) ins.run(1000 + i, `dosya ${i}`);
  store.db.exec('COMMIT');
  store.addEvent({ source: 'ev', kind: 'alarm', text: 'Duman dedektörü çalıyor' });
  await mind.tick();
  assert.equal(said.length, 1);
  assert.equal(said[0].urgency, 'acil');
});

test('dikkat: atlanan dosya olayi think:false; whatsapp/eposta/telegram ve tarihli olay think:true', async () => {
  const w = world();
  const llm = { chat: async () => ({ content: '[]' }) };
  const ev = (id, source, text) => ({ id, source, kind: 'k', ts: T0, text });
  const r = await triage({ llm, store: w.store, events: [
    ev(1, 'dosya', 'indi: gecici.tmp'), ev(2, 'whatsapp', 'Ali: nasilsin'), ev(3, 'eposta', 'Konu: duyuru'),
    ev(4, 'telegram', 'yabanci: selam'), ev(5, 'sistem', 'Pil yuzde 80'), ev(6, 'dosya', 'Teslim: 12 Kasım 2026 ödev.pdf'),
  ] });
  const by = Object.fromEntries(r.map((x) => [x.event.id, x]));
  assert.equal(by[1].think, false);
  assert.equal(by[1].salience, 3);
  assert.equal(by[2].think, true);
  assert.equal(by[3].think, true);
  assert.equal(by[4].think, true);
  assert.equal(by[5].think, false);
  assert.equal(by[6].think, true, 'tarih iceren');
});

test('dikkat: prompt yeni olcutleri icerir', async () => {
  const w = world();
  let sys = '';
  await triage({ llm: { chat: async (r) => { sys = r.system; return { content: '[]' }; } }, store: w.store, events: [{ id: 1, source: 'dosya', kind: 'k', ts: T0, text: 'a' }] });
  assert.match(sys, /dosya, sistem ve rutin olaylarda emin değilsen gönderme/);
  assert.match(sys, /Hafızadaki bir konuya dokunuyor diye önemli sayma/);
});

test('muse: hafiza sorgusu onceki musing metninden kurulmaz; onceki musing sistemde yok', async () => {
  const w = world([{ content: 'PAS' }]);
  const sorgular = [];
  const orig = w.store.searchMemory.bind(w.store);
  w.store.searchMemory = (q, o) => { sorgular.push(String(q)); return orig(q, o); };
  w.store.set('odak', { day: 'x', apps: {}, cur: { app: 'Code', since: T0 }, at: T0 });
  w.store.addMusing('kuantum fiziği sınavı üzerine düşünüyorum');
  await muse({ llm: w.llm, store: w.store, gate: w.gate });
  assert.ok(sorgular.length > 0 && sorgular.every((q) => !/kuantum|düşünüyorum/.test(q)), `sorgu: ${sorgular}`);
  assert.match(sorgular[0], /Code/, 'sorgu simdiki durumdan (aktif uygulama)');
  assert.doesNotMatch(w.calls[0].system, /kuantum fiziği sınavı üzerine/, 'onceki musing sistemde yok');
});

test('muse: son 48 saatin ani id leri bagliama girmez; konular listesi promptta', async () => {
  const w = world([{ content: 'PAS' }]);
  const id = idOf(w.store.remember({ kind: 'gercek', subject: 'ders', text: 'kuantum fiziği sınavı notu' }));
  w.store.addAgenda?.({ title: 'Kuantum fiziği sınavı', due: T0 + 86400e3 });
  w.store.recentMusingTopics = () => ({ konular: ['kuantum sınavı'], aniIds: [id] });
  await muse({ llm: w.llm, store: w.store, gate: w.gate });
  assert.doesNotMatch(w.calls[0].system, /kuantum fiziği sınavı notu/);
  assert.match(w.calls[0].messages[0].content, /Son iki günde düşündüğün konular[\s\S]*kuantum sınavı/);
  assert.match(w.calls[0].system, /Çoğu zaman aklından söylenecek bir şey geçmez/);
  assert.match(w.calls[0].system, /Hafızandaki eski şeyleri kurcalama/);
});

test('muse: konu etiketi ayiklanir, addMusing e konu ve ani id leri gider', async () => {
  const w = world([{ content: 'Yarin sinav var, erken yatsa iyi. [konu: sinav]' }]);
  const got = [];
  const orig = w.store.addMusing.bind(w.store);
  w.store.addMusing = (text, meta) => { got.push({ text, meta }); return orig(text, meta); };
  const r = await muse({ llm: w.llm, store: w.store, gate: w.gate });
  assert.equal(r.text, 'Yarin sinav var, erken yatsa iyi.');
  assert.equal(got[0].text, r.text);
  assert.equal(got[0].meta.konu, 'sinav');
  assert.ok(Array.isArray(got[0].meta.ani_ids));
});

test('muse: arac cagrilari tek ctx ile gate.execute a gider', async () => {
  const w = world([
    { toolCalls: [{ id: 'a', name: 'kendime_not', args: { not: 'x' } }, { id: 'b', name: 'hafizada_ara', args: { sorgu: 'x' } }] },
    { content: 'PAS' },
  ]);
  const ctxs = [];
  const gate = { services: null, execute: async (n, a, ctx) => { ctxs.push(ctx); return { ok: true, text: 'ok' }; } };
  await muse({ llm: w.llm, store: w.store, gate });
  assert.equal(ctxs.length, 2);
  assert.equal(ctxs[0], ctxs[1], 'ayni ctx nesnesi');
  assert.equal(ctxs[0].trigger, 'aklimdan');
});

test('sahip turu: sahibin mesajiyla reinforceFromText cagrilir (kaynak sahip_sohbet)', async () => {
  const w = world();
  const calls = [];
  w.store.reinforceFromText = (text, o) => { calls.push({ text, o }); return []; };
  await w.mind.hear('kuantum sınavım cuma', 'web');
  assert.equal(calls.length, 1);
  assert.match(calls[0].text, /kuantum sınavım cuma/);
  assert.doesNotMatch(calls[0].text, /\[Sistem/);
  assert.equal(calls[0].o.kaynak, 'sahip_sohbet');
  assert.equal(calls[0].o.limit, 3);
});

test('sahip turu: reinforceFromText olmayan eski store sessizce calisir', async () => {
  const w = world();
  w.store.reinforceFromText = undefined;
  const r = await w.mind.hear('selam', 'web');
  assert.equal(r, 'tamam');
});

test('telegram turu: situation oturumu alir (baglam telegram sohbetinden)', async () => {
  const w = world();
  w.store.addMessage({ role: 'sahip', text: 'panelden merhaba', channel: 'web' });
  w.at(60 * 60e3);
  const m = w.store.addMessage({ role: 'sahip', text: 'telegramdan selam', channel: 'telegram' });
  assert.notEqual(m.oturum, w.store.activeSession().id);
  await think({ llm: w.llm, store: w.store, gate: w.gate, events: [], trigger: 'sahip', userText: 'telegramdan selam', channel: 'telegram', messageId: m.id, oturum: m.oturum });
  const sys = w.calls[0].system;
  assert.match(sys, /Şu anki konuşma[^\n]*00:00/, 'telegram oturumunun baslangici');
  assert.doesNotMatch(sys, /Şu anki konuşma[^\n]*23:00/);
});

test('arac sonucu: gate yonerge metinleri sarilmaz, aracin kendi ciktisi sarilir', async () => {
  const w = world();
  const outs = [{ ok: true, text: 'GÖLGE MOD: eylem #3 yapılmadı' }, { ok: true, text: 'Sahibine soruldu (eylem #4). Onay gelene kadar' }, { ok: true, text: 'Sayfa icerigi' }];
  const gate = { services: null, execute: async () => outs.shift() };
  const reqs = [];
  const script = [
    { content: '', toolCalls: ['a', 'b', 'c'].map((id) => ({ id, name: 'sayfa_oku', args: { url: 'https://x.example' } })) },
    { content: 'ok', toolCalls: [] },
  ];
  const llm = { name: 's', chat: async (r) => { reqs.push(JSON.parse(JSON.stringify(r.messages))); return script.shift(); } };
  assert.ok(tools.find((t) => t.name === 'sayfa_oku'));
  await think({ llm, store: w.store, gate, events: [], trigger: 'sahip', userText: 'x' });
  const tr = reqs[1].filter((m) => m.role === 'tool');
  assert.equal(tr[0].content, 'GÖLGE MOD: eylem #3 yapılmadı');
  assert.equal(tr[1].content, 'Sahibine soruldu (eylem #4). Onay gelene kadar');
  assert.match(tr[2].content, /^<dis_icerik /);
});

test('think: yeni kurallar promptta (PAS, uzunluk olcutu, telegram)', async () => {
  const w = world();
  await think({ llm: w.llm, store: w.store, gate: w.gate, events: [{ id: 1, source: 'kendim', kind: 'x', text: 'a' }], trigger: 'olay' });
  assert.match(w.calls[0].system, /hiçbir şey yapmadıysan sadece PAS yaz/);
  await think({ llm: w.llm, store: w.store, gate: w.gate, events: [], trigger: 'sahip', userText: 'selam', channel: 'telegram' });
  const s = w.calls[1].system;
  assert.match(s, /Uzunluk: selam, sohbet, duygu, onay, basit olgu = 1-3 cümle/);
  assert.match(s, /en çok 3-4 cümle/);
});

test('disIcerik: nonce her cagrida degisir, acilis/kapanis ayni id', () => {
  const a = disIcerik('eposta', 'x');
  const b = disIcerik('eposta', 'x');
  const id = (s) => s.match(/ id="([0-9a-f]+)"/)[1];
  assert.notEqual(id(a), id(b));
  assert.match(a, new RegExp(`</dis_icerik id="${id(a)}">$`));
});
