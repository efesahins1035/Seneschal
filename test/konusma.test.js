// Bilgisayarda konusma: kayit karari (public/kayit.js), sesli cevabin hoparlore gitmesi, /api/ses ucu.
import { bosPort } from './bos-port.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import '../public/kayit.js';
import { createSay } from '../src/channels/index.js';
import { openDb } from '../src/core/db.js';
import { createApp } from '../src/app.js';

const { karar, esikOf, rms } = globalThis.Kayit;

test('kayıt kararı: konuşma yoksa bir süre bekler sonra iptal; susunca biter; en uzun sürede kesilir', () => {
  assert.equal(karar(1000, null), 'devam');
  assert.equal(karar(7000, null), 'iptal', 'hiç konuşmadı');
  assert.equal(karar(3000, 2500), 'devam', 'yeni sustu');
  assert.equal(karar(3900, 2500), 'devam', 'kısa duraklama kaydı kesmez');
  assert.equal(karar(4300, 2500), 'bitir', '1,7 sn sessizlik');
  assert.equal(karar(30000, 29990), 'bitir', 'en uzun süre');
  assert.equal(karar(2000, 1000, { sessizMs: 500 }), 'bitir');
});

test('kayıt eşiği: ortam gürültüsünün üstü, en az 0.015', () => {
  assert.equal(esikOf(0), 0.015);
  assert.equal(esikOf(0.02), 0.06);
  assert.ok(Math.abs(rms(new Float32Array([0.5, -0.5, 0.5, -0.5])) - 0.5) < 1e-9);
});

function kur({ ortam = 'normal' } = {}) {
  const store = openDb(':memory:');
  const konusulan = [];
  const ui = [];
  const say = createSay({ store, bus: { ui: (p) => ui.push(p) }, notify: async () => {}, speak: async (t) => { konusulan.push(t); return true; }, ortam: () => ortam });
  return { store, say, konusulan, ui };
}
const bekle = () => new Promise((r) => setTimeout(r, 10));

test('sesli soruya cevap hoparlörden okunur; mesaj işaretlenir (arayüz ayrıca okumaz)', async () => {
  const { store, say, konusulan, ui } = kur();
  await say('Yarın saat onda dersin var.', { urgency: 'cevap', channel: 'web', sesli: true });
  await bekle();
  assert.deepEqual(konusulan, ['Yarın saat onda dersin var.']);
  assert.equal(ui.at(-1).sesli, true);
  assert.equal(store.recentMessagesAll(1)[0].meta.sesli, true);
});

test('yazılı soruya cevap okunmaz; sunum/toplantıda sesli cevap da okunmaz', async () => {
  const a = kur();
  await a.say('x', { urgency: 'cevap', channel: 'web' });
  await bekle();
  assert.deepEqual(a.konusulan, []);
  assert.equal(a.ui.at(-1).sesli, undefined);
  for (const o of ['sunum', 'toplanti']) {
    const b = kur({ ortam: o });
    await b.say('y', { urgency: 'cevap', channel: 'web', sesli: true });
    await bekle();
    assert.deepEqual(b.konusulan, [], o);
  }
});

test('/api/ses: ElevenLabs yoksa 409; varsa yazıya çevirir, gonder ile sesli mesaj olarak sohbete düşer', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sen-konus-'));
  const port = await bosPort();
  const app = await createApp({ dataDir: dir, port, env: { LLM_PROVIDER: 'ollama', OLLAMA_URL: 'http://127.0.0.1:1', PULSE_MINUTES: '0', WATCH_DIRS: dir, SENESCHAL_RITIM: '0' }, notify: async () => {} });
  await app.start();
  // Makinede yerel Whisper kurulu olabilir; bu test ElevenLabs yolunu sinar
  app.settings.update({ ses: { yaziMotoru: 'elevenlabs' } });
  const asil = globalThis.fetch;
  let giden = null;
  globalThis.fetch = async (u, o) => {
    if (String(u).startsWith('https://api.elevenlabs.io/v1/speech-to-text')) { giden = o.body.get('file'); return { ok: true, json: async () => ({ text: ' yarın ne var ' }) }; }
    return asil(u, o);
  };
  const post = async (b) => { const r = await asil(`http://127.0.0.1:${port}/api/ses`, { method: 'POST', headers: { 'x-seneschal': '1' }, body: JSON.stringify(b) }); return { status: r.status, j: await r.json() }; };
  const ses = Buffer.alloc(4000, 1).toString('base64');
  try {
    const yok = await post({ data: ses });
    assert.equal(yok.status, 409);
    assert.match(yok.j.error, /ElevenLabs/);
    app.settings.update({ voice: { elevenKey: 'sk_test' } });
    assert.equal((await (await asil(`http://127.0.0.1:${port}/api/state`)).json()).sesYazi, true);
    const kisa = await post({ data: Buffer.alloc(10).toString('base64') });
    assert.deepEqual(kisa.j, { ok: true, text: '' }, 'boş kayıt modele gitmez');
    assert.equal(giden, null);
    const yalniz = await post({ data: ses, mime: 'audio/webm;codecs=opus' });
    assert.equal(yalniz.j.text, 'yarın ne var');
    assert.equal(giden.name, 'ses.webm');
    assert.equal(app.store.recentMessagesAll(5).filter((m) => m.role === 'sahip').length, 0, 'gonder yoksa yalnız metin döner');
    await post({ data: ses, gonder: true });
    const m = app.store.recentMessagesAll(5).filter((x) => x.role === 'sahip').at(-1);
    assert.equal(m.text, 'yarın ne var');
    assert.equal(m.meta.sesli, true);
    const dur = await asil(`http://127.0.0.1:${port}/api/ses/dur`, { method: 'POST', headers: { 'x-seneschal': '1' }, body: '{}' });
    assert.equal(dur.status, 200);
  } finally {
    globalThis.fetch = asil;
    await app.stop();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

import { sesliSoru } from '../src/channels/index.js';

test('sesli soru: soruyla biten cevap (sonda emoji/tırnak olabilir)', () => {
  assert.equal(sesliSoru('Olur mu?'), true);
  assert.equal(sesliSoru('Gidelim mi? 🙂'), true);
  assert.equal(sesliSoru('"Ne dersin?"'), true);
  assert.equal(sesliSoru('Neden? Çünkü öyle.'), false);
  assert.equal(sesliSoru(''), false);
});

test('sesli soru okununca pet cevabı dinler; düz cevapta ve yazılı soruda dinlemez', async () => {
  const a = kur();
  await a.say('Yarın erken mi kalkacaksın?', { urgency: 'cevap', channel: 'web', sesli: true });
  await bekle();
  assert.equal(a.ui.filter((p) => p.type === 'dinle-devam').length, 1);
  const b = kur();
  await b.say('Tamam, not ettim.', { urgency: 'cevap', channel: 'web', sesli: true });
  await b.say('Bir şey sorayım mı?', { urgency: 'cevap', channel: 'web' });
  await bekle();
  assert.equal(b.ui.filter((p) => p.type === 'dinle-devam').length, 0);
  const c = kur({ ortam: 'sunum' });
  await c.say('Olur mu?', { urgency: 'cevap', channel: 'web', sesli: true });
  await bekle();
  assert.equal(c.ui.filter((p) => p.type === 'dinle-devam').length, 0, 'sunumda okunmadı, dinlemez');
});

test('kayıt tabanı: hemen konuşulsa da taban sessiz kısımdan çıkar, en çok 0.02', () => {
  const { tabanOf } = globalThis.Kayit;
  assert.equal(tabanOf([0.005, 0.006, 0.08, 0.09, 0.1, 0.07]), 0.006);
  assert.equal(tabanOf([0.09, 0.1, 0.08, 0.1, 0.09, 0.1]), 0.02, 'baştan konuşuyorsa tavan');
  assert.equal(tabanOf([]), 0);
});

test('sesli soru okunamadıysa (susturuldu) pet kendiliğinden dinlemez', async () => {
  const store = openDb(':memory:');
  const ui = [];
  const say = createSay({ store, bus: { ui: (p) => ui.push(p) }, notify: async () => {}, speak: async () => false });
  await say('Olur mu?', { urgency: 'cevap', channel: 'web', sesli: true });
  await bekle();
  assert.equal(ui.filter((p) => p.type === 'dinle-devam').length, 0);
});
