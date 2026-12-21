// Yerel yaziya cevirme (src/channels/whisper.js) ve motor secimi (src/channels/yazi-motoru.js)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import * as w from '../src/channels/whisper.js';
import { motor, yaziyaCevir } from '../src/channels/yazi-motoru.js';

const wav = (sn, oran = 16000) => {
  const n = Math.round(sn * oran); const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12); b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(oran, 24); b.writeUInt32LE(oran * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(n * 2, 40); return b;
};
const kurulu = () => {
  const kok = fs.mkdtempSync(path.join(os.tmpdir(), 'sen-wt-'));
  fs.mkdirSync(path.join(kok, 'program', 'Release'), { recursive: true });
  fs.writeFileSync(path.join(kok, 'program', 'Release', 'whisper-cli.exe'), 'x');
  fs.writeFileSync(path.join(kok, w.MODELLER.turbo.dosya), 'x');
  return kok;
};

test('whisper: durum program ve modeli alt klasorde bulur; cevir dogru argumanlarla calistirir', async () => {
  const kok = kurulu();
  try {
    assert.deepEqual(w.durum(kok, 'turbo'), { hazir: true, program: true, model: 'turbo' });
    assert.equal(w.durum(kok, 'small').hazir, false);
    let args;
    const t = await w.cevir({ kok, data: wav(3), terimler: ['Loris', 'Atlas'], calistirFn: async (exe, a) => { args = a; return '\n Merhaba Loris \n'; } });
    assert.equal(t, 'Merhaba Loris');
    assert.equal(args[args.indexOf('-l') + 1], 'tr');
    // Kisaltilmis ses baglami Turkcede cumleyi tekrarlatiyordu: verilmez
    assert.equal(args.includes('-ac'), false);
    assert.equal(args[args.indexOf('--prompt') + 1], 'Loris, Atlas');
    // Sessizlikte ipucunu tekrar ederse bos sayilir
    assert.equal(await w.cevir({ kok, data: wav(1), terimler: ['Loris'], calistirFn: async () => 'Loris.' }), null);
    // WAV olmayan girdi ffmpeg ile cevrilir; ffmpeg yoksa null
    assert.equal(await w.cevir({ kok, data: Buffer.from('OggS....'), calistirFn: async (exe) => { if (exe === 'ffmpeg') throw new Error('yok'); return 'x'; } }), null);
  } finally { fs.rmSync(kok, { recursive: true, force: true }); }
});

test('whisper: indirme ozeti tutmazsa dosya birakilmaz', async () => {
  const kok = fs.mkdtempSync(path.join(os.tmpdir(), 'sen-wi-'));
  try {
    fs.mkdirSync(path.join(kok, 'program', 'Release'), { recursive: true });
    fs.writeFileSync(path.join(kok, 'program', 'Release', 'whisper-cli.exe'), 'x');
    const m = w.MODELLER.small;
    const govde = () => new Response(new ReadableStream({ start(c) { c.enqueue(new Uint8Array(m.boyut)); c.close(); } }));
    await assert.rejects(w.indir({ kok, model: 'small', fetchFn: async () => govde() }), /doğrulanamadı/);
    assert.equal(fs.existsSync(path.join(kok, m.dosya)), false);
    assert.deepEqual(fs.readdirSync(kok).filter((f) => f.endsWith('.yeni')), []);
    await assert.rejects(w.indir({ kok, model: 'small', fetchFn: async () => new Response('yok', { status: 404 }) }), /HTTP 404/);
    await assert.rejects(w.indir({ kok, model: 'yok' }), /Bilinmeyen model/);
    assert.ok(crypto); // ozet modulu yuklu
  } finally { fs.rmSync(kok, { recursive: true, force: true }); }
});

test('yazi motoru: otomatikte anahtar varsa ElevenLabs, yoksa Whisper; zorunlu secim yoksa null', () => {
  const hazir = () => ({ hazir: true }); const yok = () => ({ hazir: false });
  assert.equal(motor({ ses: {}, voice: { elevenKey: 'k' } }, 'k', hazir), 'elevenlabs');
  assert.equal(motor({ ses: {}, voice: { elevenKey: 'k' } }, 'k', yok), 'elevenlabs');
  assert.equal(motor({ ses: {}, voice: {} }, 'k', hazir), 'whisper');
  assert.equal(motor({ ses: { yaziMotoru: 'whisper' }, voice: { elevenKey: 'k' } }, 'k', hazir), 'whisper');
  assert.equal(motor({ ses: {}, voice: {} }, 'k', yok), null);
  assert.equal(motor({ ses: { yaziMotoru: 'elevenlabs' }, voice: { elevenKey: 'k' } }, 'k', hazir), 'elevenlabs');
  assert.equal(motor({ ses: { yaziMotoru: 'whisper' }, voice: { elevenKey: 'k' } }, 'k', yok), null);
});

test('yazi motoru: Whisper yolunda ElevenLabs hic denenmez (zorunlu Whisper ya da anahtar yok)', async () => {
  const store = { get: () => null, db: { prepare: () => ({ all: () => [] }) } };
  const ww = { durum: () => ({ hazir: true }), cevir: async () => null };
  let eleven = 0;
  const e = async () => { eleven++; return 'eleven'; };
  const zorunlu = { get: () => ({ ses: { yaziMotoru: 'whisper' }, voice: { elevenKey: 'k' } }) };
  const anahtarsiz = { get: () => ({ ses: {}, voice: {} }) };
  assert.equal(await yaziyaCevir({ settings: zorunlu, store, data: Buffer.from('OggS'), w: ww, eleven: e }), null);
  assert.equal(await yaziyaCevir({ settings: anahtarsiz, store, data: wav(1), w: ww, eleven: e }), null);
  assert.equal(eleven, 0);
});

test('yazi motoru: otomatikte ElevenLabs hata verirse Whisper dener; bos sonucta denemez; zorunluysa hata gecer', async () => {
  const store = { get: () => null, db: { prepare: () => ({ all: () => [] }) } };
  let whisperSay = 0;
  const ww = { durum: () => ({ hazir: true }), cevir: async () => { whisperSay++; return 'whisper'; } };
  const ayar = (ses) => ({ get: () => ({ ses, voice: { elevenKey: 'k' } }) });
  const bozuk = async () => { throw new Error('HTTP 401'); };
  assert.equal(await yaziyaCevir({ settings: ayar({}), store, data: wav(1), w: ww, eleven: async () => 'scribe' }), 'scribe');
  assert.equal(whisperSay, 0);
  assert.equal(await yaziyaCevir({ settings: ayar({}), store, data: wav(1), w: ww, eleven: bozuk }), 'whisper');
  assert.equal(await yaziyaCevir({ settings: ayar({}), store, data: wav(1), w: ww, eleven: async () => null }), null);
  assert.equal(whisperSay, 1);
  await assert.rejects(yaziyaCevir({ settings: ayar({ yaziMotoru: 'elevenlabs' }), store, data: wav(1), w: ww, eleven: bozuk }), /401/);
  const yokW = { durum: () => ({ hazir: false }), cevir: async () => 'x' };
  await assert.rejects(yaziyaCevir({ settings: ayar({}), store, data: wav(1), w: yokW, eleven: bozuk }), /401/);
});
