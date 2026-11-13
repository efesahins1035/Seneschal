import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openDb } from '../src/core/db.js';
import { createSay } from '../src/channels/index.js';
import { elevenSpeech, stripVoiceTags, resetElevenState } from '../src/channels/eleven.js';
import { speakable } from '../src/hands/system.js';

const mk = () => {
  const store = openDb(':memory:');
  const ui = []; const toasts = []; const tg = []; const spoken = [];
  const say = createSay({ store, bus: { ui: (p) => ui.push(p) }, notify: async (_a, t) => { toasts.push(t); }, speak: async (t) => { spoken.push(t); }, speakUrgent: () => true, telegram: { send: async (t) => { tg.push(t); } } });
  return { store, ui, toasts, tg, spoken, say };
};

test('say: ekran etiketsiz, meta.ses etiketli, SSE ses alanı taşır', async () => {
  const { store, ui, toasts, tg, say } = mk();
  await say('[chuckles] Bu sınav  [pause] kolay olacak [1].', { urgency: 'normal' });
  const m = store.recentMessagesAll(1)[0];
  assert.equal(m.text, 'Bu sınav kolay olacak [1].');
  assert.equal(m.meta.ses, '[chuckles] Bu sınav  [pause] kolay olacak [1].');
  assert.equal(ui.at(-1).text, 'Bu sınav kolay olacak [1].');
  assert.equal(ui.at(-1).ses, '[chuckles] Bu sınav  [pause] kolay olacak [1].');
  assert.equal(toasts[0], 'Bu sınav kolay olacak [1].');
  assert.equal(tg[0], 'Bu sınav kolay olacak [1].');
});

test('say: etiketsiz mesajda ses alanı yok', async () => {
  const { store, ui, say } = mk();
  await say('Merhaba [Not] bak [link]', { urgency: 'cevap', channel: 'web' });
  assert.ok(!('ses' in ui.at(-1)));
  assert.equal(store.recentMessagesAll(1)[0].meta?.ses, undefined);
  assert.equal(ui.at(-1).text, 'Merhaba [Not] bak [link]');
});

test('say: acil mesaj bilgisayardan etiketli söylenir, Telegram temiz', async () => {
  const { tg, spoken, say } = mk();
  await say('[softly] Kapıyı kontrol et.', { urgency: 'acil' });
  assert.equal(spoken[0], '[softly] Kapıyı kontrol et.');
  assert.equal(tg[0], '🚨 Kapıyı kontrol et.');
});

test('stripVoiceTags: yalnız bilinen etiketler silinir', () => {
  assert.equal(stripVoiceTags('[1] [link] [Not] [sighs] tamam [WHISPERS]'), '[1] [link] [Not] tamam');
});

test('windows speakable etiketi okumaz', () => {
  assert.equal(speakable('[whispers] Merhaba [excited] dünya'), 'Merhaba dünya');
});

const body = async (model) => {
  resetElevenState();
  let b;
  const fetchImpl = async (_u, o) => { b = JSON.parse(o.body); return new Response(new Uint8Array([1])); };
  await elevenSpeech({ key: 'k', voiceId: 'abcdefghij', model, text: '[laughs] Merhaba [1]', fetchImpl });
  return b;
};

test('elevenSpeech: Flash etiketi siler, v4 Turbo korur', async () => {
  assert.equal((await body('eleven_flash_v2_5')).text, 'Merhaba [1]');
  assert.equal((await body('eleven_v4_turbo')).text, '[laughs] Merhaba [1]');
});

test('sistem istemi tonlama paragrafını içerir', () => {
  const p = fs.readFileSync(new URL('../src/mind/persona.md', import.meta.url), 'utf8');
  assert.match(p, /\[whispers\]/);
  assert.match(p, /ekranda görünmez/);
});

test('voice-tags: arayüzdeki tüm etiketler tanınır, büyük/küçük harf duyarsız (K6)', async () => {
  const { VOICE_TAG_NAMES } = await import('../src/channels/voice-tags.js');
  const want = ['laughs', 'laughing', 'chuckles', 'whispers', 'sighs', 'excited', 'sarcastic', 'curious', 'crying', 'giggles', 'gasps', 'happy', 'sad', 'angry', 'calm', 'softly', 'pause', 'short pause', 'long pause'];
  assert.ok(Array.isArray(VOICE_TAG_NAMES));
  for (const t of want) {
    assert.ok(VOICE_TAG_NAMES.includes(t), t);
    assert.equal(stripVoiceTags(`a [${t.toUpperCase()}] b`), 'a b', t);
  }
});

test('gate: sus açıkken sessiz not ses etiketsiz kaydedilir, etiketli hali meta.ses (K6)', async () => {
  const { Gate } = await import('../src/hands/gate.js');
  const store = openDb(':memory:');
  const gate = new Gate({ store, say: async () => {} });
  gate.setMuted(true);
  await gate.execute('sahibine_soyle', { mesaj: '[whispers] Dikkat et [1]', aciliyet: 'normal' }, { trigger: 'olay' });
  const m = store.recentMessagesAll(1)[0];
  assert.equal(m.channel, 'sessiz');
  assert.equal(m.text, 'Dikkat et [1]');
  assert.equal(m.meta.ses, '[whispers] Dikkat et [1]');
});
