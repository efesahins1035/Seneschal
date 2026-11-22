import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { Bus } from '../src/core/bus.js';
import { createSay } from '../src/channels/index.js';
import { Gate } from '../src/hands/gate.js';
import { Ulasma } from '../src/channels/ulasma.js';
import { ortamOf, politika, gizliBildirim } from '../src/senses/gorunmezlik.js';
import { startRhythm } from '../src/senses/rhythm.js';

test('görünmezlik: ortam Windows bildirim durumundan, öndeki uygulamadan ve OBS\'ten', () => {
  assert.equal(ortamOf({}), 'normal');
  assert.equal(ortamOf({ quns: 5, proc: 'chrome' }), 'normal');
  assert.equal(ortamOf({ quns: 6 }), 'normal', 'odak yardımı (sessiz saat) gizlilik değil');
  assert.equal(ortamOf({ quns: 4 }), 'sunum');
  assert.equal(ortamOf({ quns: 3 }), 'tamekran');
  assert.equal(ortamOf({ quns: 2, proc: 'vlc' }), 'tamekran');
  assert.equal(ortamOf({ proc: 'Zoom' }), 'toplanti');
  assert.equal(ortamOf({ proc: 'ms-teams' }), 'toplanti');
  assert.equal(ortamOf({ proc: 'chrome', obs: true }), 'yayin');
  assert.equal(ortamOf({ quns: 4, obs: true }), 'sunum');
});

test('görünmezlik: politika', () => {
  assert.deepEqual(politika('normal'), { icerikGizle: false, sesYok: false, petGizle: false });
  assert.deepEqual(politika('sunum'), { icerikGizle: true, sesYok: true, petGizle: true });
  assert.deepEqual(politika('tamekran'), { icerikGizle: true, sesYok: false, petGizle: true });
  assert.deepEqual(politika('toplanti'), { icerikGizle: true, sesYok: true, petGizle: false });
  assert.deepEqual(politika('yayin'), { icerikGizle: true, sesYok: true, petGizle: false });
});

function kur(ortam) {
  const store = openDb(':memory:');
  const bus = new Bus(store);
  const toasts = []; const ses = []; const tg = [];
  const say = createSay({ store, bus, telegram: { send: async (t) => { tg.push(t); } }, notify: async (title, msg, o) => { toasts.push({ msg, ...o }); }, speak: async (t) => { ses.push(t); }, speakUrgent: () => true, ortam: () => ortam });
  return { store, say, toasts, ses, tg };
}

test('görünmezlik: sunumda bildirimde içerik yok, sesli konuşmaz; Telegram\'a tam içerik gider', async () => {
  const { say, toasts, ses, tg } = kur('sunum');
  await say('Annen acil arıyor, hastanedeler', { urgency: 'acil' });
  assert.equal(toasts.length, 1);
  assert.equal(toasts[0].msg, gizliBildirim('acil'));
  assert.equal(toasts[0].loud, false);
  assert.equal(ses.length, 0);
  assert.match(tg[0], /hastanedeler/);
  await say('Kargon geldi', { urgency: 'normal' });
  assert.equal(toasts[1].msg, 'Sana bir şey yazdım.');
});

test('görünmezlik: normalde her şey eskisi gibi; tehlike alarmı (zorunlu) her durumda tam ve sesli', async () => {
  const n = kur('normal');
  await n.say('Kargon geldi', { urgency: 'acil' });
  assert.equal(n.toasts[0].msg, 'Kargon geldi');
  assert.equal(n.toasts[0].loud, true);
  assert.equal(n.ses.length, 1);
  const t = kur('toplanti');
  await t.say('Mutfakta duman', { urgency: 'acil', zorunlu: true });
  assert.equal(t.toasts[0].msg, 'Mutfakta duman');
  assert.equal(t.ses.length, 1);
});

test('görünmezlik: tam ekranda (oyun/film) içerik gizli ama acil sesli söylenebilir', async () => {
  const { say, toasts, ses } = kur('tamekran');
  await say('Acil', { urgency: 'acil' });
  assert.equal(toasts[0].msg, gizliBildirim('acil'));
  assert.equal(ses.length, 1);
});

test('görünmezlik: ulaşma zincirinde sesli adım toplantıda atlanır', async () => {
  const store = openDb(':memory:');
  let t = Date.parse('2026-11-22T12:00:00Z');
  store.now = () => t;
  const ses = [];
  const gate = new Gate({ store, say: async () => {} });
  const u = new Ulasma({ ref: { store }, gate, speak: async (m) => { ses.push(m); }, telegram: () => null, ortam: () => 'toplanti' });
  u.baslat({ metin: 'acil' });
  t += 5 * 60e3; await u.tick(); // telegram (bagli degil: atlandi)
  t += 10 * 60e3;
  const r = await u.tick();
  assert.equal(r[0].ad, 'ses');
  assert.match(r[0].sonuc, /atlandı: toplantı/);
  assert.equal(ses.length, 0);
});

test('görünmezlik: ritim ortam değişince arayüze ve pete haber verir (yalnız değişince)', async () => {
  const store = openDb(':memory:');
  const bus = new Bus(store);
  const ui = [];
  bus.on('ui', (p) => { if (p.type === 'gorunmez') ui.push(p); });
  const olcum = [{ idle: 5, app: 'PowerPoint', ortam: 'sunum' }, { idle: 5, app: 'PowerPoint', ortam: 'sunum' }, { idle: 5, app: 'Chrome', ortam: 'normal' }];
  let i = 0;
  const r = startRhythm({ bus, store, everyMs: 1e9, measure: async () => olcum[Math.min(i++, olcum.length - 1)] });
  await new Promise((res) => setTimeout(res, 20));
  await r.tick(); await r.tick();
  r.stop();
  assert.deepEqual(ui.map((p) => [p.ortam, p.petGizle]), [['sunum', true], ['normal', false]]);
  assert.equal(r.ortam, 'normal');
});
