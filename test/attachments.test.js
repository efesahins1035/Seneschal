import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { saveImages, resolveImage, imageData } from '../src/channels/attachments.js';
import { openDb } from '../src/core/db.js';
import { Bus } from '../src/core/bus.js';
import { seedMemory } from '../src/memory/index.js';
import { Gate } from '../src/hands/gate.js';
import { Mind } from '../src/mind/index.js';
import { nameSelf } from '../src/core/identity.js';

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

test('görsel ekleri: kaydedilir, sadece kendi klasöründen sunulur, tür ve sayı sınırlı', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sen-ek-'));
  const [rel] = saveImages(dir, [PNG], Date.parse('2026-10-18T12:00:00Z'));
  assert.match(rel, /^2026-10-18\/.+-0\.png$/);
  assert.ok(resolveImage(dir, rel));
  assert.equal(imageData(dir, rel).mime, 'image/png');
  assert.equal(resolveImage(dir, '../../ayarlar.json'), null, 'klasör dışına çıkamaz');
  fs.writeFileSync(path.join(dir, 'gelen', 'sohbet', 'not.txt'), 'x');
  assert.equal(resolveImage(dir, 'not.txt'), null, 'sadece görsel uzantıları');
  assert.throws(() => saveImages(dir, ['data:text/html;base64,PGgxPg==']), /Sadece PNG/);
  assert.throws(() => saveImages(dir, [PNG, PNG, PNG, PNG, PNG]), /En fazla 4/);
});

test('görselli mesaj görme modeline gider; görsel modele iletilir, geçmişte not düşülür', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sen-ek-'));
  const store = openDb(':memory:');
  seedMemory(store);
  nameSelf(store, 'Timur', 'test');
  const reqs = [];
  const llm = { name: 'sahte', modelFor: (r) => `${r}-modeli`, chat: async (r) => { reqs.push(r); return { content: 'Ders programı görünüyor.', toolCalls: [] }; } };
  const say = async (text, o = {}) => store.addMessage({ role: 'seneschal', text, channel: o.channel || 'web', urgency: o.urgency });
  const mind = new Mind({ store, bus: new Bus(store), llm, gate: new Gate({ store, say }), say, tickMs: 1e9 });
  mind.dataDir = dir;
  const ekler = saveImages(dir, [PNG]);
  await mind.hear('bu ne', 'web', { ekler });
  assert.equal(reqs[0].role, 'gorsel');
  const last = reqs[0].messages.at(-1);
  assert.equal(last.images.length, 1);
  assert.equal(last.images[0].mime, 'image/png');
  assert.match(last.content, /1 görsel gönderdi/);
  const own = store.recentMessages(5).find((m) => m.role === 'sahip');
  assert.deepEqual(own.meta.ekler, ekler, 'ekler mesajda kalır');
  assert.equal(own.meta.mod, 'gorsel');
  await mind.hear('peki');
  assert.equal(reqs[1].role, 'sohbet');
  assert.ok(reqs[1].messages.some((m) => m.role === 'user' && /\[1 görsel gönderdi\]/.test(m.content)), 'geçmişte görsel notu');
  assert.ok(!reqs[1].messages.some((m) => m.images), 'eski görsel tekrar gönderilmez');
});
