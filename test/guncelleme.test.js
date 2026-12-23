import { bosPort } from './bos-port.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { yeniMi, guncellemeKur, DEPO } from '../src/core/guncelleme.js';
import { createApp } from '../src/app.js';

const cevap = (status, j) => ({ ok: status >= 200 && status < 300, status, json: async () => j });

test('güncelleme: sürüm karşılaştırma (v öneki, çok haneli, ön sürüm yeni sayılmaz)', () => {
  assert.equal(yeniMi('v0.4.10', '0.4.9'), true);
  assert.equal(yeniMi('0.5.0', '0.4.12'), true);
  assert.equal(yeniMi('1.0.0', '0.9.9'), true);
  assert.equal(yeniMi('0.4.0', '0.4.0'), false);
  assert.equal(yeniMi('0.3.9', '0.4.0'), false);
  assert.equal(yeniMi('0.5.0-beta.1', '0.4.0'), false);
  assert.equal(yeniMi('', '0.4.0'), false);
});

test('güncelleme: son sürüm GitHub Releases\'ten okunur; yalnız genel bir istemci adı gider', async () => {
  const istekler = [];
  const g = guncellemeKur({ surum: '0.4.0', fetchImpl: async (u, o) => { istekler.push({ u, o }); return cevap(200, { tag_name: 'v0.5.0', body: 'notlar', html_url: 'https://github.com/x/y/releases/tag/v0.5.0' }); } });
  const d = await g.kontrol();
  assert.equal(istekler[0].u, `https://api.github.com/repos/${DEPO}/releases/latest`);
  assert.equal(istekler[0].o.headers['User-Agent'], 'Seneschal-guncelleme');
  assert.deepEqual([d.durum, d.son, d.simdiki, d.url, d.notlar], ['var', '0.5.0', '0.4.0', 'https://github.com/x/y/releases/tag/v0.5.0', 'notlar']);
  const g2 = guncellemeKur({ surum: '0.5.0', fetchImpl: async () => cevap(200, { tag_name: 'v0.5.0' }) });
  assert.equal((await g2.kontrol()).durum, 'guncel');
});

test('güncelleme: sürüm yoksa ya da depo kapalıysa "yok", ağ hatası "hata"; ayar kapalıysa hiç istek gitmez', async () => {
  assert.equal((await guncellemeKur({ surum: '0.4.0', fetchImpl: async () => cevap(404, {}) }).kontrol()).durum, 'yok');
  const h = await guncellemeKur({ surum: '0.4.0', fetchImpl: async () => { throw new Error('fetch failed'); } }).kontrol();
  assert.equal(h.durum, 'hata');
  assert.match(h.hata, /fetch failed/);
  let istek = 0;
  const k = await guncellemeKur({ surum: '0.4.0', acik: () => false, fetchImpl: async () => { istek++; return cevap(200, {}); } }).kontrol();
  assert.equal(k.durum, 'kapali');
  assert.equal(istek, 0);
});

test('güncelleme: kurulu uygulamada ancak pet indirdiyse kurulabilir; petin bildirimi süzülür', () => {
  const degisen = [];
  const g = guncellemeKur({ surum: '0.4.0', paket: true, onDegisti: (s) => degisen.push(s) });
  assert.equal(g.kurulabilir(), false);
  g.petBildir({ durum: 'indiriliyor', yuzde: 41.6 });
  assert.deepEqual(g.durum().pet, { durum: 'indiriliyor', surum: null, yuzde: 42, hata: null });
  assert.equal(g.kurulabilir(), false);
  g.petBildir({ durum: 'hazir', surum: '0.5.0' });
  assert.equal(g.kurulabilir(), true);
  g.petBildir({ durum: 'bilinmeyen' });
  assert.equal(g.durum().pet, undefined, 'tanınmayan durum yok sayılır');
  assert.equal(degisen.length, 3);
  assert.equal(guncellemeKur({ surum: '0.4.0', paket: false }).petBildir({ durum: 'hazir' }) && false, false);
});

test('güncelleme API: durum ayarlarda görünür; pet bildirir; hazır değilken ya da pet kapalıyken kurulmaz', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sen-gun-'));
  const port = await bosPort();
  const app = await createApp({ dataDir: dir, port, env: { LLM_PROVIDER: 'ollama', OLLAMA_URL: 'http://127.0.0.1:1', PULSE_MINUTES: '0', WATCH_DIRS: dir, SENESCHAL_RITIM: '0' }, notify: async () => {} });
  await app.start();
  const base = `http://127.0.0.1:${port}`;
  const post = async (p, b) => { const r = await fetch(base + p, { method: 'POST', headers: { 'x-seneschal': '1' }, body: JSON.stringify(b ?? {}) }); return { status: r.status, j: await r.json() }; };
  try {
    const ayar = await (await fetch(`${base}/api/settings`)).json();
    assert.equal(ayar.guncelleme.durum, 'bilinmiyor');
    assert.equal(ayar.guncelleme.acik, true);
    assert.equal(ayar.settings.guncelleme.denetle, true);
    assert.equal((await (await fetch(`${base}/api/pet`)).json()).guncelleme, true);
    const k = await post('/api/guncelleme/kur');
    assert.equal(k.status >= 400, true);
    assert.match(k.j.error, /hazır değil/);
    const p = await post('/api/guncelleme/pet', { durum: 'indiriliyor', yuzde: 10 });
    assert.equal(p.j.pet.durum, 'indiriliyor');
    // Kurulu uygulama, indirilmis guncelleme: pet bagli degilse kurulmaz; bagliysa pete "kur" gider ve sunucu kapanir
    app.guncelleme = guncellemeKur({ surum: '0.4.0', paket: true, acik: () => app.settings.get().guncelleme?.denetle !== false });
    app.guncelleme.petBildir({ durum: 'hazir', surum: '0.5.0' });
    assert.match((await post('/api/guncelleme/kur')).j.error, /Pet kapalı/);
    const kapanan = [];
    app.kapan = (n) => kapanan.push(n);
    const ac = new AbortController();
    const akis = await fetch(`${base}/api/stream?calici=1`, { signal: ac.signal });
    const okuyucu = akis.body.getReader();
    for (let i = 0; i < 20 && !(await (await fetch(`${base}/api/pet`)).ok); i++) await new Promise((r) => setTimeout(r, 20));
    await new Promise((r) => setTimeout(r, 100));
    const kur = await post('/api/guncelleme/kur');
    assert.equal(kur.j.ok, true);
    let gelen = '';
    for (let i = 0; i < 20 && !gelen.includes('guncelleme-kur'); i++) gelen += new TextDecoder().decode((await okuyucu.read()).value || new Uint8Array());
    assert.match(gelen, /"type":"guncelleme-kur"/);
    await new Promise((r) => setTimeout(r, 1700));
    assert.deepEqual(kapanan, ['güncelleme'], 'sunucu kapanır, pet kurar');
    ac.abort();
    await post('/api/settings', { 'guncelleme.denetle': false });
    assert.equal((await (await fetch(`${base}/api/pet`)).json()).guncelleme, false, 'pet de denetimi bırakır');
  } finally { await app.stop(); fs.rmSync(dir, { recursive: true, force: true }); }
});
