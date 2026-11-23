// Tek kontrol noktasi (gate.onayDenetle): web, Telegram ve sohbet onaylari ayni kurala uyar.
// Sure dolmus onay uygulanmaz; "sus" acikken onay bekletilir; izni golgeye cekilen eylem yapilmaz.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDb } from '../src/core/db.js';
import { Bus } from '../src/core/bus.js';
import { seedMemory } from '../src/memory/index.js';
import { Gate, ONAY_OMRU_MS } from '../src/hands/gate.js';
import { toolMap } from '../src/hands/tools.js';
import { Mind } from '../src/mind/index.js';
import { Telegram } from '../src/channels/telegram.js';
import { nameSelf } from '../src/core/identity.js';
import { createApp } from '../src/app.js';

// Zararsiz sahte yetenek: calisinca sayaci artirir
let calisti = 0;
toolMap.set('deneme_arac', { name: 'deneme_arac', tier: 'sorarak', async run() { calisti++; return 'yapıldı'; } });

function bekleyen(store, { eski = false } = {}) {
  const id = store.addAction({ tool: 'deneme_arac', args: {}, tier: 'sorarak', status: 'onay_bekliyor' });
  if (eski) store.db.prepare('UPDATE actions SET ts = ? WHERE id = ?').run(Date.now() - ONAY_OMRU_MS - 3600e3, id);
  return id;
}
function kapi() {
  const store = openDb(':memory:');
  const gate = new Gate({ store, say: async () => {} });
  gate.memPerms = { deneme_arac: 'sor' };
  return { store, gate };
}

// ---------- kapinin kendisi ----------
test('kapı: süresi dolmuş onay "evet" ile de "yap" ile de uygulanmaz', async () => {
  const { store, gate } = kapi();
  const once = calisti;
  for (const k of ['evet', 'yap']) {
    const id = bekleyen(store, { eski: true });
    const r = await gate.karar(id, k);
    assert.deepEqual([r.ok, r.durum], [false, 'zaman_asimi']);
    assert.equal(store.action(id).status, 'onay_bekliyor');
  }
  assert.equal(calisti, once, 'hiçbir şey çalışmadı');
});

test('kapı: sus açıkken onay bekletilir; "hayır" yine kapatır; sus kalkınca onay çalışır', async () => {
  const { store, gate } = kapi();
  gate.setMuted(true);
  const once = calisti;
  const id = bekleyen(store);
  const r = await gate.karar(id, 'evet');
  assert.deepEqual([r.ok, r.durum], [false, 'sus']);
  assert.equal(store.action(id).status, 'onay_bekliyor', 'bekletildi');
  assert.equal((await gate.karar(id, 'yap')).durum, 'sus', 'açık "yap" da sus\'u aşmaz');
  assert.equal(calisti, once);
  const red = bekleyen(store);
  assert.equal((await gate.karar(red, 'hayir')).durum, 'reddedildi', 'reddetmek sus\'ta da serbest');
  gate.setMuted(false);
  assert.equal((await gate.karar(id, 'evet')).durum, 'onaylandi');
  assert.equal(calisti, once + 1);
});

test('kapı: sorulduktan sonra yetkisi gölgeye çekilen eylem "evet" ile yapılmaz', async () => {
  const { store, gate } = kapi();
  const id = bekleyen(store);
  gate.memPerms = { deneme_arac: 'golge' };
  const once = calisti;
  const r = await gate.karar(id, 'evet');
  assert.deepEqual([r.ok, r.durum], [false, 'izin_yok']);
  assert.equal(store.action(id).status, 'reddedildi');
  assert.equal(calisti, once);
});

// ---------- web ----------
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'sen-onay-'));
async function webApp() {
  const dir = tmp();
  const port = 18500 + (process.pid % 40) * 2;
  const app = await createApp({ dataDir: dir, port, env: { LLM_PROVIDER: 'ollama', OLLAMA_URL: 'http://127.0.0.1:1', PULSE_MINUTES: '0', WATCH_DIRS: dir, SENESCHAL_RITIM: '0' }, notify: async () => {} });
  await app.start();
  fs.writeFileSync(path.join(dir, 'yetkiler.json'), JSON.stringify({ deneme_arac: 'sor' }));
  const base = `http://127.0.0.1:${port}`;
  const karar = async (id, k) => (await fetch(`${base}/api/action/${id}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Seneschal': '1' }, body: JSON.stringify({ karar: k }) })).json();
  return { app, karar };
}

test('web: süresi dolmuş onay reddedilir, sus açıkken onay bekletilir', async () => {
  const { app, karar } = await webApp();
  try {
    const once = calisti;
    const eski = bekleyen(app.store, { eski: true });
    const r1 = await karar(eski, 'evet');
    assert.deepEqual([r1.ok, r1.durum], [false, 'zaman_asimi']);
    app.gate.setMuted(true);
    const id = bekleyen(app.store);
    const r2 = await karar(id, 'evet');
    assert.deepEqual([r2.ok, r2.durum], [false, 'sus']);
    assert.equal(app.store.action(id).status, 'onay_bekliyor');
    assert.equal(calisti, once);
  } finally { await app.stop(); }
});

// ---------- Telegram ----------
const cq = (data) => ({ id: 'cb1', from: { id: 42 }, data, message: { message_id: 9, text: 'İzin metni', chat: { id: 42, type: 'private' } } });
async function withFetch(fn) {
  const eski = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, init) => { calls.push({ method: String(url).split('/').pop(), body: init?.body ? JSON.parse(init.body) : null }); return new Response(JSON.stringify({ ok: true, result: { message_id: 1 } }), { status: 200 }); };
  try { return await fn(calls); } finally { globalThis.fetch = eski; }
}
function telegramKur() {
  const { store, gate } = kapi();
  store.set('telegram_owner', 42);
  const t = new Telegram({ token: 'T', store, bus: { ui() {} }, onMessage() {}, onCallback: ({ karar, id }) => gate.karar(id, karar) });
  return { store, gate, t };
}

test('Telegram: süresi dolmuş onay reddedilir (düğmeler kalkar, "eskidi")', async () => {
  const { store, t } = telegramKur();
  const once = calisti;
  const id = bekleyen(store, { eski: true });
  await withFetch(async (calls) => {
    await t.handleCallback(cq(`k:evet:${id}`));
    assert.match(calls.find((c) => c.method === 'answerCallbackQuery').body.text, /eskidi/);
    assert.ok(calls.some((c) => c.method === 'editMessageReplyMarkup'));
  });
  assert.equal(calisti, once);
});

test('Telegram: sus açıkken onay bekletilir (düğmeler kalır)', async () => {
  const { store, gate, t } = telegramKur();
  gate.setMuted(true);
  const once = calisti;
  const id = bekleyen(store);
  await withFetch(async (calls) => {
    await t.handleCallback(cq(`k:evet:${id}`));
    assert.match(calls.find((c) => c.method === 'answerCallbackQuery').body.text, /Sus/);
    assert.ok(!calls.some((c) => c.method === 'editMessageReplyMarkup' || c.method === 'editMessageText'), 'düğmeler kalır');
  });
  assert.equal(store.action(id).status, 'onay_bekliyor');
  assert.equal(calisti, once);
});

// ---------- sohbet ("evet #id" ve onayla araci) ----------
function sohbetKur() {
  const { store, gate } = kapi();
  seedMemory(store);
  nameSelf(store, 'Atlas', 'test');
  const bus = new Bus(store);
  const say = async (text, opts = {}) => { store.addMessage({ role: 'seneschal', text, channel: 'x', urgency: opts.urgency }); };
  gate.say = say;
  const llm = { name: 'sahte', async chat() { return { content: 'tamam', toolCalls: [] }; } };
  const mind = new Mind({ store, bus, llm, gate, say, tickMs: 1e9 });
  return { store, gate, mind };
}

test('sohbet: süresi dolmuş onay reddedilir, sus açıkken onay bekletilir', async () => {
  const { store, gate, mind } = sohbetKur();
  const once = calisti;
  const eski = bekleyen(store, { eski: true });
  await mind.hear(`evet #${eski}`);
  assert.equal(store.action(eski).status, 'onay_bekliyor', 'eski onay uygulanmadı');
  const id = bekleyen(store);
  gate.setMuted(true);
  const out = await toolMap.get('onayla').run({ eylem_id: id, karar: 'evet' }, { gate, store, ownerText: `evet #${id}`, turnStart: Date.now() + 1 });
  assert.match(out, /sus/);
  assert.equal(store.action(id).status, 'onay_bekliyor', 'bekletildi');
  assert.equal(calisti, once);
});
