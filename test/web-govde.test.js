import { bosPort } from './bos-port.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { Readable } from 'node:stream';
import { readBody, sendFile } from '../src/channels/web.js';
import { createApp } from '../src/app.js';

test('readBody: cok baytli karakter parca sinirinda bozulmaz', async () => {
  const buf = Buffer.from(JSON.stringify({ t: 'şğüıöçİ'.repeat(5) }));
  const i = buf.indexOf(0xc5) + 1; // 2 baytli karakterin ortasi
  const body = await readBody(Readable.from([buf.subarray(0, i), buf.subarray(i)]), 1e6);
  assert.equal(body.t, 'şğüıöçİ'.repeat(5));
});

test('readBody: bos govde {} doner; gecersiz JSON 400', async () => {
  assert.deepEqual(await readBody(Readable.from([]), 1e6), {});
  assert.deepEqual(await readBody(Readable.from([Buffer.from('null')]), 1e6), {});
  await assert.rejects(readBody(Readable.from([Buffer.from('{bozuk')]), 1e6), (e) => e.code === 400 && /Geçersiz JSON/.test(e.message));
});

test('readBody: sinir asilinca 413 ile reddedilir', async () => {
  await assert.rejects(readBody(Readable.from([Buffer.alloc(600), Buffer.alloc(600)]), 1000), (e) => e.code === 413);
});

test('sendFile: var olmayan dosya 404, surec dusmez', async () => {
  const srv = http.createServer((req, res) => sendFile(res, path.join(os.tmpdir(), 'yok-' + Date.now() + '.js'), { 'Content-Type': 'text/javascript' }));
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const code = await new Promise((resolve, reject) => http.get({ host: '127.0.0.1', port: srv.address().port }, (r) => { r.resume(); resolve(r.statusCode); }).on('error', reject));
  assert.equal(code, 404);
  srv.close();
});

test('web: bozuk JSON govdesi 400 doner', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sen-govde-'));
  const port = await bosPort();
  const app = await createApp({ dataDir: dir, port, env: { LLM_PROVIDER: 'ollama', OLLAMA_URL: 'http://127.0.0.1:1', PULSE_MINUTES: '0', WATCH_DIRS: dir, SENESCHAL_RITIM: '0' }, notify: async () => {} });
  await app.start();
  try {
    const r = await fetch(`http://127.0.0.1:${port}/api/sus`, { method: 'POST', headers: { 'x-seneschal': '1' }, body: '{bozuk' });
    assert.equal(r.status, 400);
    assert.match((await r.json()).error, /Geçersiz JSON/);
    const big = await fetch(`http://127.0.0.1:${port}/api/sus`, { method: 'POST', headers: { 'x-seneschal': '1' }, body: JSON.stringify({ x: 'a'.repeat(1.2e6) }) });
    assert.equal(big.status, 413);
  } finally { await app.stop(); fs.rmSync(dir, { recursive: true, force: true }); }
});
