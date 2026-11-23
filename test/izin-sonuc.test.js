// Izin kararinin yapisal sonucu: gate.karar -> {ok, durum, metin}; Telegram etiketi durumdan belirlenir
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { Gate } from '../src/hands/gate.js';
import { Telegram } from '../src/channels/telegram.js';

function kur() {
  const store = openDb(':memory:');
  const said = [];
  const gate = new Gate({ store, say: async (text, o) => { said.push({ text, ...o }); } });
  return { store, gate, said };
}
async function bekleyen(k, sorgu = 'x') {
  await k.gate.execute('web_ara', { sorgu, neden: 'deneme' }, { trigger: 'olay' });
  return k.store.recentActions(1)[0].id;
}

test('karar: onaylandi / reddedildi / bulunamadi / zaten_karar', async () => {
  const k = kur();
  const a = await bekleyen(k, 'bir');
  const r = await k.gate.karar(a, 'evet');
  assert.equal(r.durum, 'onaylandi');
  assert.equal(typeof r.metin, 'string');
  assert.equal(r.ok, true);
  assert.equal((await k.gate.karar(a, 'evet')).durum, 'zaten_karar');
  const b = await bekleyen(k, 'iki');
  const r2 = await k.gate.karar(b, 'hayir');
  assert.deepEqual([r2.ok, r2.durum], [true, 'reddedildi']);
  const r3 = await k.gate.karar(9999, 'evet');
  assert.deepEqual([r3.ok, r3.durum], [false, 'bulunamadi']);
});

test('karar: arac hata verirse durum hata, ok false', async () => {
  const k = kur();
  const id = k.store.addAction({ tool: 'olmayan_arac', args: {}, tier: 'sorarak', status: 'onay_bekliyor' });
  k.gate.memPerms = { olmayan_arac: 'sor' }; // izin gecerli: kapidan gecer, calisirken hata verir
  const r = await k.gate.karar(id, 'evet');
  assert.equal(r.durum, 'hata');
  assert.equal(r.ok, false);
});

test('karar: gölgede "doğru" not_edildi; 24 saatten eskiye maxYas ile zaman_asimi', async () => {
  const k = kur();
  const id = k.store.addAction({ tool: 'web_ara', args: { sorgu: 'a' }, tier: 'sorarak', status: 'golge' });
  assert.equal((await k.gate.karar(id, 'dogru')).durum, 'not_edildi');
  const id2 = await bekleyen(k, 'eski');
  k.store.db.prepare('UPDATE actions SET ts = ? WHERE id = ?').run(Date.now() - 25 * 3600e3, id2);
  const r = await k.gate.karar(id2, 'evet', { maxYasMs: 24 * 3600e3 });
  assert.equal(r.durum, 'zaman_asimi');
  assert.equal(k.store.action(id2).status, 'onay_bekliyor', 'uygulanmadi');
});

test('decide geriye uyumlu: metin (string) doner', async () => {
  const k = kur();
  const id = await bekleyen(k);
  const t = await k.gate.decide(id, 'hayir');
  assert.equal(typeof t, 'string');
  assert.match(t, /reddedildi/);
});

const json = (result) => new Response(JSON.stringify({ ok: true, result }), { status: 200 });
async function withFetch(fn) {
  const eski = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, init) => { calls.push({ method: String(url).split('/').pop(), body: init?.body ? JSON.parse(init.body) : null }); return json({ message_id: 1 }); };
  try { return await fn(calls); } finally { globalThis.fetch = eski; }
}
const cq = (data) => ({ id: 'cb', from: { id: 42 }, data, message: { message_id: 9, text: 'İzin', chat: { id: 42, type: 'private' } } });
async function tikla(onCallback, data) {
  const store = openDb(':memory:'); store.set('telegram_owner', 42);
  const t = new Telegram({ token: 'T', store, bus: { ui() {} }, onMessage() {}, onCallback });
  return withFetch(async (calls) => {
    await t.handleCallback(cq(data));
    return { cevap: calls.find((c) => c.method === 'answerCallbackQuery')?.body.text, duzen: calls.find((c) => c.method === 'editMessageText')?.body.text, kapat: calls.some((c) => c.method === 'editMessageReplyMarkup') };
  });
}

test('Telegram etiketi durum alanindan belirlenir (metin ne olursa olsun)', async () => {
  const x = 'rastgele metin';
  let r = await tikla(async () => ({ ok: true, durum: 'onaylandi', text: x }), 'k:evet:1');
  assert.match(r.duzen, /✓ Onaylandı/);
  r = await tikla(async () => ({ ok: true, durum: 'onaylandi', text: x }), 'k:yap:1');
  assert.match(r.duzen, /✓ Yapıldı/);
  r = await tikla(async () => ({ ok: true, durum: 'reddedildi', text: x }), 'k:hayir:1');
  assert.match(r.duzen, /✕ Reddedildi/);
  r = await tikla(async () => ({ ok: false, durum: 'hata', text: x }), 'k:evet:1');
  assert.match(r.duzen, /Çalıştırılamadı/);
  assert.match(r.cevap, /Olmadı/);
  for (const d of ['zaten_karar', 'bulunamadi', 'zaman_asimi']) {
    r = await tikla(async () => ({ ok: false, durum: d, text: x }), 'k:evet:1');
    assert.equal(r.duzen, undefined, d);
    assert.ok(r.kapat, d);
    assert.ok(r.cevap, d);
  }
});

test('Telegram: onCallback durum vermezse eylemin kayitli durumundan etiket cikar', async () => {
  const store = openDb(':memory:'); store.set('telegram_owner', 42);
  const id = store.addAction({ tool: 'web_ara', args: {}, tier: 'sorarak', status: 'onay_bekliyor' });
  const t = new Telegram({ token: 'T', store, bus: { ui() {} }, onMessage() {}, onCallback: async () => { store.updateAction(id, { status: 'hata', result: 'x' }); return { ok: true, text: 'Onaylandı yapıldı' }; } });
  await withFetch(async (calls) => {
    await t.handleCallback(cq(`k:evet:${id}`));
    assert.match(calls.find((c) => c.method === 'editMessageText').body.text, /Çalıştırılamadı/);
  });
});
