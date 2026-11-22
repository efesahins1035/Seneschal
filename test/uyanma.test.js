// Sesli uyanma: ad eslestirme (public/ad-esle.js) ve /api/ses uyanma yolu.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import '../public/ad-esle.js';
import { createApp } from '../src/app.js';
import { nameSelf } from '../src/core/identity.js';

const { aday, dogrula, norm } = globalThis.AdEsle;

test('ad eşleme: Türkçe harfler katlanır', () => {
  assert.equal(norm('Nüra, IŞIĞI aç!'), 'nura isigi ac');
});

test('yerel aday: yerel tanımanın yazdığı biçimler (gerçek Vosk çıktıları) aday, adsız cümleler değil', () => {
  for (const t of ['nuri bugün ne var', 'peyniri', 'nuri müziği aç', 'hey nura']) assert.equal(aday(t, 'Nüra').aday, true, t);
  for (const t of ['annem yarın geliyor hazırlan', 'dün akşam nurlu bir rüya gördüm', 'hayır bunu istemiyorum', 'yarın dersim var mı', '']) assert.equal(aday(t, 'Nüra').aday, false, t);
  assert.equal(aday('peyniri', 'Nüra').sadeceAd, true, 'yalnız ad: buluta gitmez');
  assert.equal(aday('nuri bugün ne var', 'Nüra').sadeceAd, false);
  assert.equal(aday('nuri', '').aday, false, 'ad yoksa uyanmaz');
});

test('sıkı doğrulama: ad (ya da bir harf değişmiş hali) ile başlamalı; komut ayrılır', () => {
  assert.deepEqual(dogrula('Nüra, yarın ne var?', 'Nüra'), { ok: true, komut: 'yarın ne var?' });
  assert.deepEqual(dogrula('Hey Nüra.', 'Nüra'), { ok: true, komut: '' });
  assert.deepEqual(dogrula('Ey Nora, ışığı kapat', 'Nüra'), { ok: true, komut: 'ışığı kapat' });
  for (const t of ['Nur hanım yarın gelecek.', 'Nurlu bir gün', 'Annem geliyor.', 'Bugün Nüra ile konuştum']) assert.equal(dogrula(t, 'Nüra').ok, false, t);
  assert.equal(dogrula('Hey Jarvi, saat kaç?', 'Jarvis').ok, true, 'uzun adda iki harf');
  assert.equal(dogrula('Çarşı saat kaç', 'Jarvis').ok, false);
});

test('/api/ses uyanma: adla başlamayan yazı atılır; adla başlayan komut sesli mesaj olur; yalnız ad dinlemeye geçirir', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sen-uyan-'));
  const port = 24000 + Math.floor(Math.random() * 1000);
  const app = await createApp({ dataDir: dir, port, env: { LLM_PROVIDER: 'ollama', OLLAMA_URL: 'http://127.0.0.1:1', PULSE_MINUTES: '0', WATCH_DIRS: dir, SENESCHAL_RITIM: '0' }, notify: async () => {} });
  await app.start();
  nameSelf(app.store, 'Nüra', 'test');
  app.settings.update({ voice: { elevenKey: 'sk_test' } });
  const asil = globalThis.fetch;
  let yazi = '';
  globalThis.fetch = async (u, o) => (String(u).startsWith('https://api.elevenlabs.io/') ? { ok: true, json: async () => ({ text: yazi }) } : asil(u, o));
  const post = async (b) => (await asil(`http://127.0.0.1:${port}/api/ses`, { method: 'POST', headers: { 'x-seneschal': '1' }, body: JSON.stringify(b) })).json();
  const ses = Buffer.alloc(4000, 1).toString('base64');
  const sahip = () => app.store.recentMessagesAll(10).filter((m) => m.role === 'sahip');
  try {
    const st = await (await asil(`http://127.0.0.1:${port}/api/state`)).json();
    assert.equal(st.uyanma.ad, 'Nüra');
    assert.equal(st.uyanma.acik, false, 'varsayılan kapalı');
    yazi = 'Nur hanım yarın gelecek.';
    assert.deepEqual(await post({ data: ses, gonder: true, uyanma: true }), { ok: true, uyandi: false, text: '' });
    assert.equal(sahip().length, 0, 'adsız cümle sohbete düşmez');
    yazi = 'Hey Nüra.';
    assert.deepEqual(await post({ data: ses, gonder: true, uyanma: true }), { ok: true, uyandi: true, text: '' });
    assert.equal(sahip().length, 0);
    yazi = 'Nüra, yarın ne var?';
    assert.deepEqual(await post({ data: ses, gonder: true, uyanma: true }), { ok: true, uyandi: true, text: 'yarın ne var?' });
    assert.equal(sahip().at(-1).text, 'yarın ne var?');
    assert.equal(sahip().at(-1).meta.sesli, true);
    const model = await asil(`http://127.0.0.1:${port}/ses/vosk-tr.tar.gz`, { method: 'HEAD' }).catch(() => null);
    assert.ok(model, 'model ucu cevap verir');
  } finally {
    globalThis.fetch = asil;
    await app.stop();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

import { modelIndir } from '../src/channels/uyanma-model.js';

test('uyanma modeli: iner, çevrilir, yerine konur; hatada yarım dosya kalmaz', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sen-model-'));
  const hedef = path.join(dir, '.ses', 'vosk-tr.tar.gz');
  const govde = (n) => new Response(new Uint8Array(n), { headers: { 'content-length': String(n) } });
  try {
    const ilerleme = [];
    const r = await modelIndir({ hedef, fetchFn: async () => govde(21e6), cevir: async (zip, ara) => fs.copyFileSync(zip, ara), ilerleme: (a, t) => ilerleme.push([a, t]) });
    assert.equal(r.ok, true);
    assert.equal(fs.statSync(hedef).size, 21e6);
    assert.deepEqual(ilerleme.at(-1), [21e6, 21e6]);
    assert.deepEqual(fs.readdirSync(path.dirname(hedef)), ['vosk-tr.tar.gz'], 'ara dosya kalmadı');

    fs.rmSync(hedef);
    await assert.rejects(modelIndir({ hedef, fetchFn: async () => govde(1000) }), /boyutu beklenmedik/);
    await assert.rejects(modelIndir({ hedef, fetchFn: async () => new Response('yok', { status: 404 }) }), /HTTP 404/);
    await assert.rejects(modelIndir({ hedef, fetchFn: async () => govde(21e6), cevir: async () => { throw new Error('tar olmadı'); } }), /tar olmadı/);
    assert.deepEqual(fs.readdirSync(path.dirname(hedef)), [], 'hatada hiçbir şey kalmaz');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
