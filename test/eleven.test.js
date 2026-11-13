import { test } from 'node:test';
import assert from 'node:assert/strict';
import { elevenSpeech, pcmToWav, elevenReady, resetElevenState } from '../src/channels/eleven.js';
import { speakable, stopSpeaking } from '../src/hands/system.js';
import { Settings } from '../src/core/settings.js';

const KEY = 'sk_gizli_anahtar_123';

test('ElevenLabs: doğru uca, anahtar başlıkta, temizlenmiş Türkçe metinle istek', async () => {
  let seen;
  const fetchImpl = async (url, opts) => { seen = { url, opts }; return new Response(new Uint8Array([1, 2, 3])); };
  const buf = await elevenSpeech({ key: KEY, voiceId: 'IuRRIAcbQK5AQk1XevPj', text: '**Merhaba** 😀 https://x.com', fetchImpl });
  assert.deepEqual([...buf], [1, 2, 3]);
  assert.match(seen.url, /\/v1\/text-to-speech\/IuRRIAcbQK5AQk1XevPj\?output_format=mp3_44100_128$/);
  assert.equal(seen.opts.headers['xi-api-key'], KEY);
  const body = JSON.parse(seen.opts.body);
  assert.equal(body.text, 'Merhaba bağlantı');
  assert.equal(body.model_id, 'eleven_flash_v2_5');
  assert.equal(body.language_code, 'tr');
  assert.ok(!seen.url.includes(KEY), 'anahtar adreste olmamalı');
});

test('ElevenLabs: dil zorlamayan modelde language_code gönderilmez, metin 600 karakterle sınırlı', async () => {
  let body;
  const fetchImpl = async (_u, o) => { body = JSON.parse(o.body); return new Response(new Uint8Array([0])); };
  await elevenSpeech({ key: KEY, voiceId: 'abcdefghij', model: 'eleven_multilingual_v2', text: 'a'.repeat(2000), fetchImpl });
  assert.equal(body.language_code, undefined);
  assert.ok(body.text.length <= 600 + ' (devamı ekranda)'.length);
});

test('ElevenLabs: hata anlaşılır döner, anahtar hata metnine sızmaz', async () => {
  const fetchImpl = async () => new Response(JSON.stringify({ detail: { message: `invalid key ${KEY}` } }), { status: 401 });
  await assert.rejects(elevenSpeech({ key: KEY, voiceId: 'abcdefghij', text: 'selam', fetchImpl }), (e) => {
    assert.match(e.message, /anahtar geçersiz/);
    assert.ok(!e.message.includes(KEY));
    return true;
  });
  await assert.rejects(elevenSpeech({ key: '', voiceId: 'abcdefghij', text: 'selam', fetchImpl }), (e) => e.code === 409);
});

test('ElevenLabs: PCM doğru WAV başlığıyla sarılır', () => {
  const wav = pcmToWav(Buffer.alloc(100), 24000);
  assert.equal(wav.length, 144);
  assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
  assert.equal(wav.toString('ascii', 8, 12), 'WAVE');
  assert.equal(wav.readUInt32LE(24), 24000);
  assert.equal(wav.readUInt32LE(40), 100);
});

test('ayarlar: ses kodu ve model doğrulanır; anahtar + ses kodu olmadan hazır sayılmaz', () => {
  const s = new Settings({ secure: false, env: {} });
  assert.equal(elevenReady(s.get().voice), false);
  assert.throws(() => s.update({ voice: { elevenVoice: '../../v1/user' } }), /Ses kodu/);
  assert.throws(() => s.update({ voice: { elevenModel: 'baska' } }), /model/);
  s.update({ voice: { elevenKey: KEY, elevenVoice: ' IuRRIAcbQK5AQk1XevPj ', elevenModel: 'eleven_v3' } });
  const v = s.get().voice;
  assert.equal(v.elevenVoice, 'IuRRIAcbQK5AQk1XevPj');
  assert.equal(elevenReady(v), true);
});

test('ayarlar: ElevenLabs key ID anahtar diye kaydedilemez', () => {
  const s = new Settings({ secure: false, env: {} });
  assert.throws(() => s.update({ voice: { elevenKey: 'IuRRIAcbQK5AQk1XevPj' } }), /sk_/);
  assert.equal(s.get().voice.elevenKey, '');
});

const okFetch = (calls) => async (_u, o) => { calls.push(JSON.parse(o.body)); return new Response(new Uint8Array([7])); };

test('E1: kod bloğunun içeriği okunmaz, satır içi kod sadeleşir', () => {
  assert.equal(speakable('Şunu çalıştır:\n```js\nrm -rf /\nconsole.log(1)\n```\nbitti'), 'Şunu çalıştır: kod bloğu bitti');
  assert.equal(speakable('Açık blok ```x = 1 hiç kapanmadı'), 'Açık blok kod bloğu');
  assert.equal(speakable('`npm test` çalıştır'), 'npm test çalıştır');
  assert.ok(!speakable('bak `' + 'a'.repeat(80) + '` tamam').includes('aaaa'));
});

test('E6: uzun metin son cümle sonunda kesilir; cümle sonu yoksa kelimede kesip devamı ekranda der', async () => {
  resetElevenState();
  const calls = [];
  const sent = 'Bu bir cümle. ';
  await elevenSpeech({ key: KEY, voiceId: 'abcdefghij', text: sent.repeat(100), fetchImpl: okFetch(calls) });
  assert.ok(calls[0].text.length <= 600);
  assert.ok(calls[0].text.endsWith('cümle.'), calls[0].text.slice(-20));
  await elevenSpeech({ key: KEY, voiceId: 'abcdefghij', text: 'kelime '.repeat(200), fetchImpl: okFetch(calls) });
  assert.ok(calls[1].text.endsWith('kelime (devamı ekranda)'), calls[1].text.slice(-30));
  assert.ok(calls[1].text.length <= 600 + 20);
});

test('E8: aynı metin ikinci kez istenince fetch çağrılmaz, onUsage yalnız gerçek üretimde', async () => {
  resetElevenState();
  const calls = []; const used = [];
  const o = { key: KEY, voiceId: 'abcdefghij', text: 'Merhaba dünya', fetchImpl: okFetch(calls), onUsage: (n) => used.push(n) };
  const a = await elevenSpeech(o);
  const b = await elevenSpeech(o);
  assert.equal(calls.length, 1);
  assert.deepEqual([...b], [...a]);
  assert.deepEqual(used, ['Merhaba dünya'.length]);
  await elevenSpeech({ ...o, format: 'pcm_24000' });
  assert.equal(calls.length, 2, 'format farklıysa ayrı kayıt');
  assert.equal(used.length, 2);
});

test('E8: eşzamanlı aynı istek tek üretim yapar; önbellek 10 dk sonra düşer, en fazla 20 kayıt', async () => {
  resetElevenState();
  const calls = []; let t = 1000;
  const o = { key: KEY, voiceId: 'abcdefghij', fetchImpl: okFetch(calls), now: () => t };
  await Promise.all([elevenSpeech({ ...o, text: 'aynı' }), elevenSpeech({ ...o, text: 'aynı' })]);
  assert.equal(calls.length, 1);
  t += 10 * 60 * 1000 + 1;
  await elevenSpeech({ ...o, text: 'aynı' });
  assert.equal(calls.length, 2, 'süre dolunca yeniden üretir');
  resetElevenState(); calls.length = 0; t = 1000;
  for (let i = 0; i < 21; i++) { await elevenSpeech({ ...o, text: `metin ${i}` }); t += 5000; }
  assert.equal(calls.length, 21);
  await elevenSpeech({ ...o, text: 'metin 20' });
  assert.equal(calls.length, 21, 'son kayıt önbellekte');
  await elevenSpeech({ ...o, text: 'metin 0' });
  assert.equal(calls.length, 22, 'en eski kayıt 20 sınırı yüzünden atıldı');
});

test('E2: hız sınırı dakikada 20 üretim, aşılırsa 429; önbellekten dönenler sayılmaz', async () => {
  resetElevenState();
  const calls = []; let t = 5000;
  const o = { key: KEY, voiceId: 'abcdefghij', fetchImpl: okFetch(calls), now: () => t };
  for (let i = 0; i < 20; i++) await elevenSpeech({ ...o, text: `farklı ${i}` });
  await elevenSpeech({ ...o, text: 'farklı 3' }); // önbellek
  await assert.rejects(elevenSpeech({ ...o, text: 'yirmi bir' }), (e) => e.code === 429 && /isteği/.test(e.message));
  assert.equal(calls.length, 20);
  t += 61000;
  await elevenSpeech({ ...o, text: 'yirmi bir' });
  assert.equal(calls.length, 21);
});

test('E7: stopSpeaking dışa aktarılır ve çalan yokken sorunsuz çağrılır', () => {
  assert.equal(typeof stopSpeaking, 'function');
  stopSpeaking();
});
