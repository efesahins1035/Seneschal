// Dogumda ad istege bagli (Efe'nin karari, 2026-11-23): sahibi isterse adi kendisi koyar; ayni kurallar; kimin koydugu kayitta.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDb } from '../src/core/db.js';
import { nameByOwner, nameSelf, identity, identityText, setOwnerName } from '../src/core/identity.js';
import { createApp } from '../src/app.js';

test('sahibin koyduğu ad: aynı kurallar, kimin koyduğu kayıtta ve muhakemede', () => {
  const s = openDb(':memory:');
  setOwnerName(s, 'Efe');
  assert.throws(() => nameByOwner(s, 'Seneschal'), /türün adı/);
  assert.throws(() => nameByOwner(s, 'Efe'), /senin adın/);
  assert.throws(() => nameByOwner(s, 'iki kelime'), /tek kelime/);
  assert.equal(nameByOwner(s, 'atlas'), 'Atlas');
  assert.equal(identity(s).koyan, 'sahibi');
  assert.match(identityText(s), /Bu adı sana sahibin koydu\./);
  assert.throws(() => nameByOwner(s, 'Mira'), /zaten Atlas/);
  const t = openDb(':memory:');
  nameSelf(t, 'Nüra', 'Kısa ve sıcak.');
  assert.equal(identity(t).koyan, 'kendisi');
  assert.match(identityText(t), /Bu adı kendin seçtin: Kısa ve sıcak\./);
});

test('/api/dogum: ad verilirse sahibin koyduğu ad olur; geçersizse 400 ve doğmaz', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sen-ad-'));
  const port = 27000 + Math.floor(Math.random() * 1000);
  const app = await createApp({ dataDir: dir, port, env: { LLM_PROVIDER: 'ollama', OLLAMA_URL: 'http://127.0.0.1:1', PULSE_MINUTES: '0', WATCH_DIRS: dir, SENESCHAL_RITIM: '0' }, notify: async () => {} });
  await app.start();
  const post = async (b) => { const r = await fetch(`http://127.0.0.1:${port}/api/dogum`, { method: 'POST', headers: { 'x-seneschal': '1' }, body: JSON.stringify(b) }); return { status: r.status, j: await r.json() }; };
  try {
    const kotu = await post({ ad: 'Seneschal' });
    assert.equal(kotu.status, 400);
    assert.equal(identity(app.store).ad, null);
    const iyi = await post({ ad: 'Atlas' });
    assert.deepEqual([iyi.j.dogdu, iyi.j.ad, iyi.j.koyan], [true, 'Atlas', 'sahibi']);
    assert.equal(identity(app.store).koyan, 'sahibi');
    assert.ok(app.store.recentMessagesAll(5).some((m) => m.role === 'sahip' && /Adını ben koydum: Atlas/.test(m.text)));
  } finally { await app.stop(); fs.rmSync(dir, { recursive: true, force: true }); }
});

import { ekNotText } from '../src/mind/context.js';
import { setAyarKaynagi } from '../src/core/ayar.js';

test('dil: İngilizce seçilince Seneschal o dilde konuşur; Türkçede not yok', () => {
  setAyarKaynagi(() => ({ genel: { dil: 'en' } }));
  assert.match(ekNotText(), /Sahibinin dili: English/);
  setAyarKaynagi(() => ({ genel: { dil: 'tr' } }));
  assert.doesNotMatch(ekNotText(), /Sahibinin dili/);
  setAyarKaynagi(null);
});
