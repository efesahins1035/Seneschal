// Dogum ekrani "Kodu kim yazsin?": GET /api/kod/araclar kurulu kodlama araclarini ve secili olani verir
import { bosPort } from './bos-port.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import { openDb } from '../src/core/db.js';
import { Bus } from '../src/core/bus.js';

test('GET /api/kod/araclar: kurulu araclar ve ayardaki secim', async () => {
  const { startWeb } = await import('../src/channels/web.js');
  const store = openDb(':memory:');
  const port = await bosPort();
  const app = { store, bus: new Bus(store), gate: { muted: false, permList: () => [] }, version: 't', llm: { name: 'x' },
    settings: { get: () => ({ kod: { arac: 'codex' } }), view: () => ({}) }, status: { startedAt: Date.now() }, watchedDirs: () => [], dataDir: os.tmpdir(),
    kodKurulular: () => ['claude', 'codex'] };
  const server = await startWeb({ port, app });
  try {
    const r = await fetch(`http://127.0.0.1:${port}/api/kod/araclar`);
    assert.equal(r.status, 200);
    assert.deepEqual(await r.json(), { kurulu: ['claude', 'codex'], secili: 'codex' });
  } finally { server.close(); server.closeAllConnections?.(); }
});
