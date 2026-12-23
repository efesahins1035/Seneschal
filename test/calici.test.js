// Calici: hazir ses (WAV) pet'e gider; pet "basladi/bitti" der. Cevap yoksa cagiran PowerShell'e duser.
import { bosPort } from './bos-port.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../src/app.js';
import { speakAloud, caliciAyarla, caliciVar, stopSpeaking } from '../src/hands/system.js';

const wav = Buffer.concat([Buffer.alloc(44), Buffer.alloc(4800)]); // 100 ms

test('çalıcı: bağlı pet sesi çalar (PowerShell yok), "sus" pette çalanı keser, kopunca çalıcı kalmaz', { skip: process.platform !== 'win32' }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sen-calici-'));
  const port = await bosPort();
  const app = await createApp({ dataDir: dir, port, env: { LLM_PROVIDER: 'ollama', OLLAMA_URL: 'http://127.0.0.1:1', PULSE_MINUTES: '0', WATCH_DIRS: dir, SENESCHAL_RITIM: '0' }, notify: async () => {} });
  await app.start();
  const base = `http://127.0.0.1:${port}`;
  const ac = new AbortController();
  const gelen = [];
  let cevapVer = true;
  try {
    assert.equal(caliciVar(), false);
    const r = await fetch(`${base}/api/stream?calici=1`, { signal: ac.signal });
    const rd = r.body.getReader();
    const dec = new TextDecoder();
    (async () => {
      let buf = '';
      for (;;) {
        const { value, done } = await rd.read().catch(() => ({ done: true }));
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let i;
        while ((i = buf.indexOf('\n\n')) >= 0) {
          const d = buf.slice(0, i).split('\n').filter((l) => l.startsWith('data: ')).map((l) => l.slice(6)).join('');
          buf = buf.slice(i + 2);
          if (!d) continue;
          const p = JSON.parse(d);
          if (!['ses-cal', 'ses-dur'].includes(p.type)) continue;
          gelen.push(p.type);
          if (p.type === 'ses-cal' && cevapVer) {
            const post = (durum) => fetch(`${base}/api/ses/calici`, { method: 'POST', headers: { 'x-seneschal': '1' }, body: JSON.stringify({ id: p.id, durum }) });
            await post('basladi');
            setTimeout(() => post('bitti'), 50);
          }
        }
      }
    })();
    await new Promise((r) => setTimeout(r, 200));
    assert.equal(caliciVar(), true);
    const t = Date.now();
    assert.equal(await speakAloud('x', { wav }), true);
    const sure = Date.now() - t;
    console.log(`pet yolu: ${sure} ms (100 ms ses, 50 ms sahte çalma)`);
    assert.ok(sure < 450, `pet yolu hızlı olmalı (${sure} ms)`);
    assert.deepEqual(gelen, ['ses-cal']);

    // Pet cevap vermezse calici reddeder (cagiran PowerShell'e duser); burada calicinin kendisi denenir
    cevapVer = false;
    const c = caliciAyarla(null);
    caliciAyarla(c);
    await assert.rejects(c.cal(wav), /başlamadı/);

    // "sus": pete dur gider, bekleyen calma "calinmadi" olur
    const bek = c.cal(wav);
    stopSpeaking();
    assert.equal(await bek, false);
    await new Promise((r) => setTimeout(r, 150));
    assert.ok(gelen.includes('ses-dur'));
  } finally {
    ac.abort();
    await app.stop();
    fs.rmSync(dir, { recursive: true, force: true });
  }
  assert.equal(caliciVar(), false, 'sunucu kapanınca çalıcı kalmaz');
});

import { olc, ozet, sifirla } from '../src/core/olcum.js';

test('ölçüm: aşama başına medyan, p90 ve son; geçersiz süre yok sayılır', () => {
  sifirla();
  for (const ms of [100, 300, 200, 900, 400]) olc('ses.yazi', ms);
  olc('ses.yazi', NaN);
  olc('ses.ilk', -5);
  assert.deepEqual(ozet(), { 'ses.yazi': { n: 5, medyan: 300, p90: 400, son: 400 } });
  sifirla();
});
