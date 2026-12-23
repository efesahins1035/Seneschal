// Sahibine ozel arayuz (ozel/, git disi) ve sistem paneli ucu: yalniz yerelden; ozel dosya public'ten once gelir.
import { bosPort } from './bos-port.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { createApp } from '../src/app.js';
import { sistemDurumu } from '../src/channels/web.js';

test('sistemDurumu: ilk cagrida cpu yok, ikincide 0-100; bellek yuzde', () => {
  sistemDurumu();
  const s = sistemDurumu();
  assert.ok(s.cpu === null || (s.cpu >= 0 && s.cpu <= 100));
  assert.ok(s.bellek >= 0 && s.bellek <= 100);
  assert.ok(s.cekirdek >= 1 && s.acik >= 0);
});

test('ozel klasordeki sayfa uzantisiz adla sunulur, disina cikilamaz; /api/sistem; yabanci Host reddedilir', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sen-charm-'));
  const ozel = path.join(dir, 'ozel');
  fs.mkdirSync(ozel);
  fs.writeFileSync(path.join(ozel, 'sayfa.html'), '<script src="sayfa.js"></script>');
  fs.writeFileSync(path.join(dir, 'gizli.html'), 'gizli');
  const port = await bosPort();
  const app = await createApp({ dataDir: dir, port, env: { LLM_PROVIDER: 'ollama', OLLAMA_URL: 'http://127.0.0.1:1', PULSE_MINUTES: '0', WATCH_DIRS: dir, SENESCHAL_RITIM: '0', SENESCHAL_OZEL: ozel }, notify: async () => {} });
  await app.start();
  try {
    const r = await fetch(`http://127.0.0.1:${port}/sayfa`);
    assert.equal(r.status, 200);
    assert.match(r.headers.get('content-type'), /text\/html/);
    assert.match(await r.text(), /sayfa\.js/);
    // ozelde olmayan dosya public'ten gelir
    assert.equal((await fetch(`http://127.0.0.1:${port}/yardim.js`)).status, 200);
    // ozel klasorun disi okunamaz
    const kacis = await new Promise((ok, no) => http.get({ host: '127.0.0.1', port, path: '/..%2Fgizli' }, (res) => { let b = ''; res.on('data', (d) => { b += d; }); res.on('end', () => ok(b)); }).on('error', no));
    assert.doesNotMatch(kacis, /^gizli$/);
    const s = await (await fetch(`http://127.0.0.1:${port}/api/sistem`)).json();
    assert.equal(typeof s.bellek, 'number');
    // fetch Host basligini degistiremez; ham istekle
    const kod = await new Promise((ok, no) => http.get({ host: '127.0.0.1', port, path: '/sayfa', headers: { host: 'ornek.test' } }, (res) => { res.resume(); ok(res.statusCode); }).on('error', no));
    assert.equal(kod, 403);
  } finally { await app.stop(); fs.rmSync(dir, { recursive: true, force: true }); }
});

// Senecharm modu: arka plan bekler (olay 'yeni' kalir, model cagrilmaz); tehlike beklemez; kapaninca islenir
import { openDb } from '../src/core/db.js';
import { Bus } from '../src/core/bus.js';
import { seedMemory } from '../src/memory/index.js';
import { Gate } from '../src/hands/gate.js';
import { Mind } from '../src/mind/index.js';
import { nameSelf } from '../src/core/identity.js';

function zihin() {
  const store = openDb(':memory:');
  seedMemory(store);
  nameSelf(store, 'Atlas', 'test');
  const bus = new Bus(store);
  const ui = [];
  bus.on('ui', (p) => ui.push(p));
  const say = async (text, o = {}) => { store.addMessage({ role: 'seneschal', text, urgency: o.urgency }); };
  let cagri = 0;
  const llm = { async chat() { cagri++; return { content: '[]', toolCalls: [] }; } };
  const mind = new Mind({ store, bus, llm, gate: new Gate({ store, say }), say, tickMs: 1e9 });
  return { store, bus, mind, ui, cagrilar: () => cagri };
}
const durumu = (store, id) => store.db.prepare('SELECT status FROM events WHERE id = ?').get(id).status;

test('Senecharm acikken arka plan olayi bekler, kapaninca islenir', async () => {
  const { store, bus, mind, ui, cagrilar } = zihin();
  assert.equal(mind.senecharm(true), true);
  assert.ok(ui.some((p) => p.type === 'senecharm' && p.acik === true));
  const id = bus.publish({ source: 'eposta', kind: 'eposta', text: 'E-posta — Kütüphane: iade tarihi yaklaşıyor' }).id;
  await mind.tick();
  assert.equal(cagrilar(), 0, 'model cagrilmadi');
  assert.equal(durumu(store, id), 'yeni', 'olay kayitli bekliyor');
  mind.senecharm(false);
  await mind.tick();
  assert.ok(cagrilar() > 0, 'kapaninca islendi');
  assert.notEqual(durumu(store, id), 'yeni');
});

test('Senecharm acikken tehlike olayi beklemez', async () => {
  const { store, bus, mind, cagrilar } = zihin();
  mind.senecharm(true);
  const id = bus.publish({ source: 'ev', kind: 'alarm', text: 'Ev: duman dedektörü çalıyor' }).id;
  await mind.tick();
  assert.ok(cagrilar() > 0);
  assert.notEqual(durumu(store, id), 'yeni');
});

test('Senecharm kalp atisi gelmezse kendiliginden biter', () => {
  const { mind } = zihin();
  mind.senecharm(true);
  assert.equal(mind.senecharmAcik(), true);
  assert.equal(mind.senecharmAcik(Date.now() + 4 * 60e3), false);
});

import { pencereOf } from '../src/mind/pencere.js';
test('pencereOf: okunan dosya, komut ciktisi ve beceri kodu pencere olur; digerleri olmaz; uzun icerik kirpilir', () => {
  const d = pencereOf('dosya_oku', { yol: 'C:/p/a.py' }, 'print(1)');
  assert.deepEqual([d.tur, d.dil, d.icerik], ['dosya', 'py', 'print(1)']);
  assert.match(pencereOf('komut_calistir', { komut: 'dir' }, 'x').icerik, /^> dir\nx/);
  assert.equal(pencereOf('beceri_yaz', { ad: 'b', betik: 'echo 1' }).icerik, 'echo 1');
  assert.equal(pencereOf('hatirla', { metin: 'x' }), null);
  assert.equal(pencereOf('sayfa_oku', { url: 'u' }, 'a'.repeat(50000)).icerik.length, 20000);
});
