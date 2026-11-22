// 2026-11-23'te bulunan iki hata: (1) startMcp'de 'env' golgelemesi MCP'yi hic baslatmiyordu;
// (2) istemci kapandiktan sonra sendFile esZamanli hata atip sureci dusuruyordu.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PassThrough } from 'node:stream';
import { createApp } from '../src/app.js';
import { sendFile } from '../src/channels/web.js';

const SAHTE = fileURLToPath(new URL('./yardim/sahte-mcp.js', import.meta.url));

test('gerçek uygulamada MCP sunucusu bağlanır (anahtarlı)', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sen-mcpapp-'));
  const app = await createApp({ dataDir: dir, port: 28950 + Math.floor(Math.random() * 40), web: false, env: { LLM_PROVIDER: 'ollama', OLLAMA_URL: 'http://127.0.0.1:1', PULSE_MINUTES: '0', WATCH_DIRS: dir, SENESCHAL_RITIM: '0' }, notify: async () => {} });
  try {
    app.settings.update({ mcp: { sunucular: [`sahte: "${process.execPath}" "${SAHTE}"`], anahtarlar: 'sahte.DENEME=1' } });
    let d = [];
    for (let i = 0; i < 50 && !d.some((x) => x.ok); i++) { await new Promise((r) => setTimeout(r, 100)); d = app.status.mcp || []; }
    assert.ok(d.some((x) => x.ad === 'sahte' && x.ok), JSON.stringify(d));
  } finally { await app.stop(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('sendFile: bağlantı kapandıktan sonra açılan dosya süreci düşürmez', async () => {
  const res = new PassThrough();
  res.writeHead = () => {};
  res.destroy();
  sendFile(res, fileURLToPath(import.meta.url), {});
  await new Promise((r) => setTimeout(r, 100));
  assert.ok(true, 'hata atılmadı');
});
