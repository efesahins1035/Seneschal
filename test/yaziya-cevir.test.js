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
  assert.equal(istek.o.body.get('model_id'), 'scribe_v3');
  assert.equal(istek.o.body.get('language_code'), 'tr');
  assert.equal(istek.o.body.get('tag_audio_events'), 'false');
  assert.equal(await elevenTranscribe({ key: '', data: Buffer.from('x'), fetchImpl }), null, 'anahtar yoksa null');
  await assert.rejects(elevenTranscribe({ key: 'k', data: Buffer.from('x'), fetchImpl: async () => ({ ok: false, status: 401 }) }), /HTTP 401/);
  assert.equal(await elevenTranscribe({ key: 'k', data: Buffer.from('x'), fetchImpl: async () => ({ ok: true, json: async () => ({ transcripts: [{ text: 'bir' }, { text: 'iki' }] }) }) }), 'bir iki');
});

test('yazıya çevirme: bilinen adlar keyterms olarak gider; reddedilirse eski yoldan bir kez daha denenir', async () => {
  const istekler = [];
  const fetchImpl = async (url, o) => {
    istekler.push({ model: o.body.get('model_id'), terimler: o.body.getAll('keyterms') });
    return istekler.length === 1 ? { ok: false, status: 422 } : { ok: true, json: async () => ({ text: 'Merhaba Loris' }) };
  };
  const t = await elevenTranscribe({ key: 'k', data: Buffer.from('x'), keyterms: ['Loris', 'Atlas'], fetchImpl });
  assert.equal(t, 'Merhaba Loris');
  assert.deepEqual(istekler, [{ model: 'scribe_v3', terimler: ['Loris', 'Atlas'] }, { model: 'scribe_v2', terimler: [] }]);
  // Yetki hatasi yedek yola dusmez
  let n = 0;
  await assert.rejects(elevenTranscribe({ key: 'k', data: Buffer.from('x'), keyterms: ['Loris'], fetchImpl: async () => { n++; return { ok: false, status: 401 }; } }), /HTTP 401/);
  assert.equal(n, 1);
});

test('ses terimleri: asistanin ve sahibinin adi, tanidiklar, genel uygulama adlari; tekrar ve yasak karakter yok', async () => {
  const { sesTerimleri } = await import('../src/channels/ses-terimleri.js');
  const store = {
    get: (k) => (k === 'kimlik' ? { ad: 'Atlas', sahip: { ad: 'Deniz' } } : null),
    db: { prepare: () => ({ all: () => [{ ad: 'Ayşe Yılmaz' }, { ad: 'atlas' }, { ad: 'a{b}' }, { ad: 'x'.repeat(60) }] }) },
  };
  const t = sesTerimleri(store);
  assert.deepEqual(t.slice(0, 4), ['Atlas', 'Deniz', 'Ayşe Yılmaz', 'ab']);
  assert.ok(t.includes('Telegram'));
  assert.ok(!t.some((x) => x.length > 50));
  assert.ok(t.length <= 90);
  assert.deepEqual(sesTerimleri({ get: () => null, db: { prepare: () => { throw new Error('yok'); } } }).slice(0, 1), ['Seneschal']);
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

import { createSay } from '../src/channels/index.js';
import { openDb } from '../src/core/db.js';

function sesliKur({ sesliMi = true, uret = async () => Buffer.from('mp3'), sesliHata = false } = {}) {
  const store = openDb(':memory:');
  const giden = [];
  const telegram = {
    send: async (t) => { giden.push({ tur: 'metin', t }); },
    sendVoice: async (buf, o = {}) => { if (sesliHata) throw new Error('x'); giden.push({ tur: 'ses', boy: buf.length, caption: o.caption }); },
    sesliCevapMi: () => sesliMi,
  };
  const say = createSay({ store, bus: { ui() {} }, telegram, notify: async () => {}, sesliCevap: () => uret });
  return { say, giden };
}

test('sesli cevap: sahibi sesli yazdıysa cevap ses balonu + altında metin', async () => {
  const { say, giden } = sesliKur();
  await say('Tamam, markete uğrarsın.', { urgency: 'cevap', channel: 'telegram' });
  assert.deepEqual(giden, [{ tur: 'ses', boy: 3, caption: 'Tamam, markete uğrarsın.' }]);
});

test('sesli cevap: sesli yazmadıysa, ses kurulu değilse ya da ses üretilemezse düz metin', async () => {
  const a = sesliKur({ sesliMi: false });
  await a.say('x', { urgency: 'cevap', channel: 'telegram' });
  assert.deepEqual(a.giden, [{ tur: 'metin', t: 'x' }]);
  const b = sesliKur({ uret: null });
  await b.say('y', { urgency: 'cevap', channel: 'telegram' });
  assert.deepEqual(b.giden, [{ tur: 'metin', t: 'y' }]);
  const c = sesliKur({ uret: async () => { throw new Error('kredi bitti'); } });
  await c.say('z', { urgency: 'cevap', channel: 'telegram' });
  assert.deepEqual(c.giden, [{ tur: 'metin', t: 'z' }]);
  const d = sesliKur({ sesliHata: true });
  await d.say('w', { urgency: 'cevap', channel: 'telegram' });
  assert.deepEqual(d.giden, [{ tur: 'metin', t: 'w' }]);
});

test('sesli cevap: uzun metin önce ses, sonra ayrı metin', async () => {
  const { say, giden } = sesliKur();
  await say('a'.repeat(1100), { urgency: 'cevap', channel: 'telegram' });
  assert.deepEqual(giden.map((g) => g.tur), ['ses', 'metin']);
  assert.equal(giden[0].caption, undefined);
});

test('sesli cevap: sesli mesaj sonrası bayrak bir kez kullanılır', () => {
  const t = new Telegram({ token: 'x', store: { get: () => null, set() {} }, bus: { ui() {} }, onMessage() {} });
  t.sonSesli = Date.now();
  assert.equal(t.sesliCevapMi(), true);
  assert.equal(t.sesliCevapMi(), false);
  t.sonSesli = Date.now() - 6 * 60e3;
  assert.equal(t.sesliCevapMi(), false);
});
