// Kapanis: acik SSE baglantisi varken app.stop() takilmaz (server.close baglantilari beklerdi).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { createApp } from '../src/app.js';

test('kapanis: acik SSE baglantisiyla stop() 3 sn icinde doner', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sen-kapanis-'));
  const port = 18000 + Math.floor(Math.random() * 1000);
  const app = await createApp({ dataDir: dir, port, env: { LLM_PROVIDER: 'ollama', OLLAMA_URL: 'http://127.0.0.1:1', PULSE_MINUTES: '0', WATCH_DIRS: dir, SENESCHAL_RITIM: '0' }, notify: async () => {} });
  await app.start();
  const res = await new Promise((resolve, reject) => {
    const r = http.get({ host: '127.0.0.1', port, path: '/api/stream' }, resolve);
    r.on('error', reject);
  });
  res.on('error', () => {});
  res.resume();
  const t0 = Date.now();
  await Promise.race([app.stop(), new Promise((_, rej) => setTimeout(() => rej(new Error('stop() takildi')), 3000))]);
  assert.ok(Date.now() - t0 < 3000);
  res.destroy();
  fs.rmSync(dir, { recursive: true, force: true });
});

test('kapanis: takilan adimlar olsa bile butce icinde biter ve DB kapanir', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sen-kapanis-'));
  const port = 18000 + Math.floor(Math.random() * 1000);
  const app = await createApp({ dataDir: dir, port, kapanisButcesi: 1500, env: { LLM_PROVIDER: 'ollama', OLLAMA_URL: 'http://127.0.0.1:1', PULSE_MINUTES: '0', WATCH_DIRS: dir, SENESCHAL_RITIM: '0' }, notify: async () => {} });
  await app.start();
  // Gercek durdurma yine calisir (arka plan isi DB kapaninca sarkmasin) ama sonuc hic donmez
  const takil = (o) => { const orijinal = o.stop.bind(o); o.stop = () => { Promise.resolve().then(orijinal).catch(() => {}); return new Promise(() => {}); }; };
  takil(app.mind); takil(app.email); takil(app.calendar);
  const store = app.store;
  const t0 = Date.now();
  await Promise.race([app.stop(), new Promise((_, rej) => setTimeout(() => rej(new Error('stop() butceyi asti')), 4000))]);
  assert.ok(Date.now() - t0 < 2500, `stop ${Date.now() - t0} ms surdu`);
  assert.throws(() => store.db.prepare('SELECT 1').get(), 'DB kapanmis olmali');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('kapanis: ikinci kopya (port dolu) calisan kopyanin yarida kalan eylemlerine dokunmaz', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sen-kapanis-'));
  const port = 18000 + Math.floor(Math.random() * 1000);
  const env = { LLM_PROVIDER: 'ollama', OLLAMA_URL: 'http://127.0.0.1:1', PULSE_MINUTES: '0', WATCH_DIRS: dir, SENESCHAL_RITIM: '0' };
  const a = await createApp({ dataDir: dir, port, env, notify: async () => {} });
  await a.start();
  const kalan = a.store.db.prepare("SELECT COUNT(*) n FROM actions WHERE status = 'yapiliyor'").get().n;
  a.store.db.prepare("INSERT INTO actions (ts, tool, args, status, tier) VALUES (?, 'x', '{}', 'yapiliyor', 'serbest')").run(Date.now());
  const dir2 = dir;
  const b = await createApp({ dataDir: dir2, port, env, notify: async () => {} });
  await assert.rejects(b.start(), (e) => e.code === 'EADDRINUSE');
  const simdi = a.store.db.prepare("SELECT COUNT(*) n FROM actions WHERE status = 'yapiliyor'").get().n;
  assert.equal(simdi, kalan + 1, 'calisan kopyanin yapiliyor eylemi hataya cevrilmemeli');
  await a.stop();
  try { b.store.db.close(); } catch { /* kapali */ }
  fs.rmSync(dir, { recursive: true, force: true });
});
