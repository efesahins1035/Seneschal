import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { elevenTranscribe } from '../src/channels/eleven.js';
import { Telegram } from '../src/channels/telegram.js';

test('yazıya çevirme: Scribe isteği (anahtar, model, dil); metin döner', async () => {
  let istek;
  const fetchImpl = async (url, o) => { istek = { url, o }; return { ok: true, json: async () => ({ text: ' Yarın 10\'da toplantı var ' }) }; };
  const t = await elevenTranscribe({ key: 'sk_x', data: Buffer.from('ogg'), fetchImpl });
  assert.equal(t, "Yarın 10'da toplantı var");
  assert.equal(istek.url, 'https://api.elevenlabs.io/v1/speech-to-text');
  assert.equal(istek.o.headers['xi-api-key'], 'sk_x');
  assert.equal(istek.o.body.get('model_id'), 'scribe_v2');
  assert.equal(istek.o.body.get('language_code'), 'tr');
  assert.equal(await elevenTranscribe({ key: '', data: Buffer.from('x'), fetchImpl }), null, 'anahtar yoksa null');
  await assert.rejects(elevenTranscribe({ key: 'k', data: Buffer.from('x'), fetchImpl: async () => ({ ok: false, status: 401 }) }), /HTTP 401/);
  assert.equal(await elevenTranscribe({ key: 'k', data: Buffer.from('x'), fetchImpl: async () => ({ ok: true, json: async () => ({ transcripts: [{ text: 'bir' }, { text: 'iki' }] }) }) }), 'bir iki');
});

const dirs = [];
after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });
function tg(transcribe) {
  const gelen = [];
  const inbox = fs.mkdtempSync(path.join(os.tmpdir(), 'tg-'));
  dirs.push(inbox);
  const t = new Telegram({ token: 'x', store: { get: (k, d) => (k === 'telegram_owner' ? 42 : d), set() {} }, bus: { ui() {} }, onMessage: (m) => gelen.push(m), inbox, transcribe });
  t.download = async () => path.join(inbox, 'ses.oga');
  return { t, gelen };
}

test('yazıya çevirme: sahibin sesli mesajı yazılmış gibi gelir; olmazsa eski not', async () => {
  const a = tg(async () => 'markete uğra');
  await a.t.handle({ chat: { type: 'private', id: 42 }, voice: { file_id: 'v' } });
  assert.deepEqual(a.gelen, ['🎤 markete uğra']);
  const b = tg(async () => { throw new Error('kota'); });
  await b.t.handle({ chat: { type: 'private', id: 42 }, voice: { file_id: 'v' } });
  assert.match(b.gelen[0], /sesli mesaj gönderdi[\s\S]*yazıya çeviremiyorsun/);
  const c = tg(null);
  await c.t.handle({ chat: { type: 'private', id: 42 }, voice: { file_id: 'v' } });
  assert.match(c.gelen[0], /yazıya çeviremiyorsun/);
  // Yabancinin sesli mesaji cevrilmez
  let cagrildi = 0;
  const d = tg(async () => { cagrildi++; return 'x'; });
  await d.t.handle({ chat: { type: 'private', id: 7 }, voice: { file_id: 'v' } });
  assert.equal(cagrildi, 0);
});
