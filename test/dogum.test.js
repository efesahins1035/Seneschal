// Doğum ucu: karşılama ekranı Seneschal'ın ilk konuşmasını bu uçla başlatır (ad + neden + ilk soru).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../src/app.js';

let n = 0;
async function startApp() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sen-dogum-'));
  const port = 18100 + (process.pid % 20) + (n++ * 20); // app.test ile ayri aralik
  // SENESCHAL_PROJE 0: dogum turundan sonraki proje secimi model cagrisi sayisina karismasin
  const app = await createApp({ dataDir: dir, port, env: { LLM_PROVIDER: 'ollama', OLLAMA_URL: 'http://127.0.0.1:1', PULSE_MINUTES: '0', WATCH_DIRS: dir, SENESCHAL_RITIM: '0', SENESCHAL_PROJE: '0' }, notify: async () => {} });
  await app.start();
  const base = `http://127.0.0.1:${port}`;
  const get = (p) => fetch(base + p).then((r) => r.json());
  const post = (p, body = {}) => fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Seneschal': '1' }, body: JSON.stringify(body) }).then((r) => r.json());
  return { app, base, post, get };
}
const until = async (fn, ms = 4000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return true; await new Promise((r) => setTimeout(r, 25)); } return false; };

test('doğum: ilk çağrı Seneschal\'ı konuşturur, ad + neden + ilk soru gelir; ikinci çağrı yeniden doğurmaz', async () => {
  const { app, base, post } = await startApp();
  let calls = 0;
  const script = [
    { toolCalls: [{ id: 'c1', name: 'adimi_koy', args: { ad: 'Poyraz', neden: 'Kısa ve seslenmesi kolay.' } }] },
    { content: 'Ben Poyraz. Bu hafta seni en çok ne uğraştırıyor?', toolCalls: [] },
  ];
  app.llm.set({ name: 'sahte', async chat() { calls++; return { content: '', toolCalls: [], ...script.shift() }; }, async health() { return { ok: true }; } });
  try {
    let st = await (await fetch(`${base}/api/state`)).json();
    assert.equal(st.kimlik.ad, null, 'başlangıçta doğmamış');
    const r = await post('/api/dogum');
    assert.equal(r.ok, true);
    assert.equal(r.dogdu, false);
    const again = await post('/api/dogum');
    assert.equal(again.ok, true, 'sürerken ikinci çağrı yeni tur açmaz');
    assert.ok(await until(async () => (await (await fetch(`${base}/api/state`)).json()).kimlik.ad === 'Poyraz'), 'ad konuldu');
    assert.ok(await until(async () => (await (await fetch(`${base}/api/state`)).json()).messages.some((m) => m.role === 'seneschal')), 'ilk soru geldi');
    const done = await post('/api/dogum');
    assert.equal(done.dogdu, true);
    assert.equal(done.ad, 'Poyraz');
    assert.equal(done.neden, 'Kısa ve seslenmesi kolay.');
    assert.equal(calls, 2, 'model yalnız bir doğum turu için çağrıldı');
  } finally { await app.stop(); }
});

test('doğum: model yoksa hata bildirilir (GET yeni tur açmaz), model gelince Tekrar dene doğumu tamamlar', async () => {
  const { app, post, get } = await startApp();
  let up = false;
  app.llm.set({ name: 'sahte', async health() { return { ok: up }; }, async chat() { if (!up) throw new Error('fetch failed'); return { content: 'Merhaba, ilk sorum: bugün nasılsın?', toolCalls: [] }; } });
  try {
    await post('/api/dogum');
    assert.ok(await until(async () => (await get('/api/dogum')).hata), 'hata işaretlendi');
    const h = await get('/api/dogum');
    assert.equal(h.dogdu, false);
    assert.equal(app.store.recentMessages(20).filter((m) => m.role === 'sahip').length, 1, 'GET yoklaması yeni mesaj yazmaz');
    up = true;
    await post('/api/dogum');
    assert.ok(await until(async () => !(await get('/api/dogum')).hata && app.store.recentMessages(20).some((m) => /ilk sorum/.test(m.text))), 'Tekrar dene: aynı mesaj yeniden cevaplandı');
    assert.equal(app.store.recentMessages(20).filter((m) => m.role === 'sahip').length, 1, 'doğum mesajı çoğalmadı');
  } finally { await app.stop(); }
});

test('doğum: sıfırlamadan sonra yeniden adsız doğar ve /api/dogum yine çalışır', async () => {
  const { app, base, post } = await startApp();
  app.llm.set({ name: 'sahte', async chat() { return { content: 'merhaba', toolCalls: [] }; }, async health() { return { ok: true }; } });
  try {
    app.store.set('kimlik', { ad: 'Eski', neden: 'x', dogum: 1, sahip: { ad: null } });
    assert.equal((await post('/api/dogum')).dogdu, true, 'doğmuşsa tekrar doğurmaz');
    await post('/api/reset', { onay: 'SIFIRLA' });
    const st = await (await fetch(`${base}/api/state`)).json();
    assert.equal(st.kimlik.ad, null, 'sıfırlama adsız bırakır: karşılama kendiliğinden açılır');
    assert.equal((await post('/api/dogum')).dogdu, false);
  } finally { await app.stop(); }
});

test('doğum: İngilizce seçiliyse ad gerekçesi de İngilizce istenir, Türkçeye özgü örnek ve sesler verilmez', async () => {
  const { app, post } = await startApp();
  app.settings.update({ 'genel.dil': 'en' });
  let istek = null;
  app.llm.set({ name: 'sahte', async chat(a) { istek ??= a; return { content: 'Hi.', toolCalls: [] }; }, async health() { return { ok: true }; } });
  try {
    await post('/api/dogum');
    assert.ok(await until(async () => istek !== null), 'model çağrıldı');
    const metin = JSON.stringify(istek);
    assert.match(metin, /neden.{0,80}(İngilizce|English)|(İngilizce|English).{0,120}neden/s, 'gerekçenin dili açıkça istenir');
    assert.doesNotMatch(metin, /Türkçede Ali/, 'Türkçe yaygın ad örnekleri İngilizce sahibine verilmez');
    assert.doesNotMatch(metin, /sesi geçen bir ad düşün; bağlayıcı değil[^"]*"[^"]*[ıöü]/, 'ilham sesinde Türkçeye özgü ünlü yok');
    const arac = (istek.tools || []).find((t) => (t.name || t.function?.name) === 'adimi_koy');
    assert.ok(arac, 'adimi_koy aracı gönderildi');
    assert.match(JSON.stringify(arac), /sahibine gösterilir/, 'neden sahibine gösterilen metin olarak tanımlı');
  } finally { await app.stop(); }
});
