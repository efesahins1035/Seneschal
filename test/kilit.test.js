// Ayar kilidi, sifreli disa aktarma ve kalici sifirlama.
import { bosPort } from './bos-port.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { kilitKur, KILIT_SURE_MS } from '../src/core/kilit.js';
import { sifrele, coz } from '../src/core/sifreli.js';
import { createApp } from '../src/app.js';

const tmp = (ad) => fs.mkdtempSync(path.join(os.tmpdir(), `sen-${ad}-`));

test('kilit: yokken her sey acik; kurulunca sifre ister, anahtar suresi dolar', () => {
  const dir = tmp('kilit');
  let t = 1_000_000;
  try {
    const k = kilitKur(dir, { now: () => t });
    assert.equal(k.var(), false);
    assert.equal(k.gecerli(''), true);
    assert.throws(() => k.kur('kisa'), /en az 6/);

    const { token } = k.kur('gizli-sifre');
    assert.equal(k.var(), true);
    assert.equal(k.gecerli(token), true);
    assert.equal(k.gecerli('uydurma'), false);
    assert.equal(k.gecerli(''), false);
    const dosya = fs.readFileSync(path.join(dir, 'kilit.json'), 'utf8');
    assert.ok(!dosya.includes('gizli-sifre'), 'sifre duz metin saklanmaz');

    // Yeniden acilista (yeni nesne) kilit kalir, eski anahtarlar gecmez
    const k2 = kilitKur(dir, { now: () => t });
    assert.equal(k2.var(), true);
    assert.equal(k2.gecerli(token), false);
    assert.throws(() => k2.ac('yanlis'), /yanlış/);
    const { token: t2 } = k2.ac('gizli-sifre');
    assert.equal(k2.gecerli(t2), true);
    t += KILIT_SURE_MS + 1;
    assert.equal(k2.gecerli(t2), false, '15 dk sonra kilit yeniden kapanir');

    // Degistirmek eski sifreyi ister
    assert.throws(() => k2.kur('yeni-sifre', 'yanlis'), /Eski şifre/);
    k2.kur('yeni-sifre', 'gizli-sifre');
    assert.throws(() => k2.ac('gizli-sifre'), /yanlış/);
    k2.kaldir('yeni-sifre');
    assert.equal(k2.var(), false);
    assert.ok(!fs.existsSync(path.join(dir, 'kilit.json')));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('kilit: 5 yanlistan sonra dogru sifre bile bekletilir', () => {
  const dir = tmp('kilit-kaba');
  let t = 0;
  try {
    const k = kilitKur(dir, { now: () => t });
    k.kur('dogru-sifre');
    for (let i = 0; i < 5; i++) assert.throws(() => k.ac('yanlis'), /yanlış/);
    assert.throws(() => k.ac('dogru-sifre'), (e) => e.code === 429);
    t += 31e3;
    assert.ok(k.ac('dogru-sifre').token);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('sifreli paket: dogru sifreyle acilir, yanlis sifre ve oynanmis veri reddedilir', () => {
  const veri = { hafiza: [{ text: 'Efe kahveyi sekersiz içer' }] };
  const p = sifrele(veri, 'uzun-sifre');
  assert.ok(!JSON.stringify(p).includes('kahve'));
  assert.deepEqual(coz(p, 'uzun-sifre'), veri);
  assert.throws(() => coz(p, 'baska-sifre'), /yanlış ya da dosya bozuk/);
  const bozuk = { ...p, veri: Buffer.from('x'.repeat(40)).toString('base64') };
  assert.throws(() => coz(bozuk, 'uzun-sifre'), /bozuk/);
  assert.throws(() => sifrele(veri, 'kisa'), /en az 8/);
  assert.throws(() => coz({ seneschalSifreli: 1, alg: 'aes-256-gcm', kdf: { ad: 'scrypt', N: 2 ** 30, r: 8, p: 1 } }, 'x'), /geçersiz/);
});

test('coz.js: sifreli dosyayi acar', () => {
  const dir = tmp('coz');
  try {
    const f = path.join(dir, 'yedek.json');
    fs.writeFileSync(f, JSON.stringify(sifrele({ a: 1 }, 'uzun-sifre')));
    const script = fileURLToPath(new URL('../scripts/coz.js', import.meta.url));
    const r = spawnSync(process.execPath, [script, f], { encoding: 'utf8', env: { ...process.env, SENESCHAL_SIFRE: 'uzun-sifre' }, windowsHide: true });
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, 'yedek-acik.json'), 'utf8')), { a: 1 });
    const y = spawnSync(process.execPath, [script, f], { encoding: 'utf8', env: { ...process.env, SENESCHAL_SIFRE: 'yanlis-sifre' }, windowsHide: true });
    assert.equal(y.status, 1);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

async function kur() {
  const dir = tmp('kilit-sunucu');
  const port = await bosPort();
  const app = await createApp({ dataDir: dir, port, env: { LLM_PROVIDER: 'ollama', OLLAMA_URL: 'http://127.0.0.1:1', PULSE_MINUTES: '0', WATCH_DIRS: dir, SENESCHAL_RITIM: '0' }, notify: async () => {} });
  await app.start();
  const base = `http://127.0.0.1:${port}`;
  const post = async (p, b, kilit) => {
    const r = await fetch(base + p, { method: 'POST', headers: { 'x-seneschal': '1', ...(kilit ? { 'x-seneschal-kilit': kilit } : {}) }, body: JSON.stringify(b ?? {}) });
    return { status: r.status, j: await r.json() };
  };
  const bitir = async () => { await app.stop(); fs.rmSync(dir, { recursive: true, force: true }); };
  return { app, dir, base, post, bitir };
}

test('sunucu: kilit kuruluyken ayar, yetki, disa aktarma ve sifirlama anahtar ister', async () => {
  const { base, post, bitir } = await kur();
  try {
    assert.equal((await post('/api/settings', { pulseMinutes: 60 })).status, 200, 'kilit yokken serbest');
    const { j: { token } } = await post('/api/kilit/kur', { sifre: 'gizli-sifre' });
    assert.ok(token);
    for (const [p, b] of [['/api/settings', { pulseMinutes: 30 }], ['/api/perms', { tool: 'komut_calistir', mode: 'sorarak' }], ['/api/export', { onay: 'AKTAR' }], ['/api/reset', { onay: 'SIFIRLA' }], ['/api/autostart', { on: false }], ['/api/telegram/claim', { id: 1 }]]) {
      const r = await post(p, b);
      assert.equal(r.status, 423, `${p} kilitli olmali`);
      assert.equal(r.j.kilit, true);
    }
    assert.equal((await post('/api/settings', { pulseMinutes: 30 }, token)).status, 200);
    // Ikinci kez kurmak (sifreyi degistirmek) eski sifreyi ister
    assert.equal((await post('/api/kilit/kur', { sifre: 'baska-sifre' })).status, 403);
    // Durum: anahtarla acik, anahtarsiz kapali
    assert.deepEqual(await (await fetch(`${base}/api/kilit`)).json(), { var: true, acik: false });
    assert.deepEqual(await (await fetch(`${base}/api/kilit`, { headers: { 'x-seneschal-kilit': token } })).json(), { var: true, acik: true });
    assert.equal((await (await fetch(`${base}/api/settings`)).json()).kilit.var, true);
    // Kilitlemek anahtari gecersiz kilar
    await post('/api/kilit/kilitle', {}, token);
    assert.equal((await post('/api/settings', { pulseMinutes: 30 }, token)).status, 423);
    assert.equal((await post('/api/kilit/kaldir', { sifre: 'yanlis' })).status, 403);
    assert.equal((await post('/api/kilit/kaldir', { sifre: 'gizli-sifre' })).status, 200);
    assert.equal((await post('/api/settings', { pulseMinutes: 30 })).status, 200);
  } finally { await bitir(); }
});

test('sunucu: sifreyle disa aktarma sifreli paket indirir', async () => {
  const { app, post, bitir } = await kur();
  try {
    app.store.remember({ subject: 'kahve', text: 'Şekersiz içer' });
    const duz = await post('/api/export', { onay: 'AKTAR' });
    assert.ok(JSON.stringify(duz.j).includes('Şekersiz'));
    const sif = await post('/api/export', { onay: 'AKTAR', sifre: 'uzun-sifre' });
    assert.equal(sif.status, 200);
    assert.equal(sif.j.seneschalSifreli, 1);
    assert.ok(!JSON.stringify(sif.j).includes('Şekersiz'));
    assert.ok(coz(sif.j, 'uzun-sifre').hafiza.some((m) => m.text === 'Şekersiz içer'));
    assert.equal((await post('/api/export', { onay: 'AKTAR', sifre: 'kisa' })).status, 400);
  } finally { await bitir(); }
});

test('sifirlama: ayna dosyalari yedege gider (yeni Seneschal eski iliskileri geri okumaz)', async () => {
  const { app, dir, post, bitir } = await kur();
  try {
    fs.mkdirSync(path.join(dir, 'iliskiler'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'iliskiler', 'Ayşe.md'), '# Ayşe\n');
    fs.writeFileSync(path.join(dir, 'beklentiler.md'), '# Beklentiler\n');
    const { j } = await post('/api/reset', { onay: 'SIFIRLA' });
    assert.ok(fs.existsSync(path.join(j.yedek, 'iliskiler', 'Ayşe.md')));
    assert.ok(fs.existsSync(path.join(j.yedek, 'beklentiler.md')));
    assert.ok(!fs.existsSync(path.join(dir, 'iliskiler', 'Ayşe.md')));
    app.ayna?.simdi?.();
    assert.ok(!(await import('../src/memory/iliski.js')).liste(app.store).some((v) => v.ad === 'Ayşe'));
  } finally { await bitir(); }
});

test('kalici sifirlama: SIL ister; veri, yedekler, gelenler ve gunlukler silinir, ayarlar kalir', async () => {
  const { app, dir, post, bitir } = await kur();
  try {
    app.store.remember({ subject: 'sir', text: 'unutulmali' });
    fs.mkdirSync(path.join(dir, 'yedekler', 'eski'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'yedekler', 'eski', 'seneschal.db'), 'eski');
    fs.mkdirSync(path.join(dir, 'gelen'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'gelen', 'ek.pdf'), 'pdf');
    fs.mkdirSync(path.join(dir, 'logs'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'logs', 'seneschal.log'), 'kisisel satir');
    assert.equal((await post('/api/reset', { onay: 'SIFIRLA', kalici: true })).status, 400, 'kalici silme SIL ister');
    const r = await post('/api/reset', { onay: 'SIL', kalici: true });
    assert.equal(r.status, 200);
    assert.equal(r.j.yedek, null);
    assert.ok(!fs.existsSync(path.join(dir, 'yedekler')));
    assert.ok(!fs.existsSync(path.join(dir, 'gelen')));
    assert.ok(!fs.existsSync(path.join(dir, 'logs', 'seneschal.log')));
    assert.ok(!app.store.allMemories().some((m) => m.text === 'unutulmali'));
  } finally { await bitir(); }
});
