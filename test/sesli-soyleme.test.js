// Kendiliginden sesli soyleme (SENESCHAL.md 3.2: kanal da muhakemenin sonucu): zihin yol: 'sesli' secer;
// yalniz sahibi basindayken ve ortam uygunken konusur, yoksa yazili gider. Tepkiler yola gore sayilir.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSay } from '../src/channels/index.js';
import { openDb } from '../src/core/db.js';
import { yerMetni } from '../src/mind/context.js';
import * as karne from '../src/mind/bildirim-karnesi.js';

function kur({ uygun = { ok: true }, ortam = 'normal' } = {}) {
  const store = openDb(':memory:');
  const konusulan = [];
  const bildirim = [];
  const tg = [];
  const say = createSay({ store, bus: { ui() {} }, notify: async (_b, t) => { bildirim.push(t); }, speak: async (t) => { konusulan.push(t); return true; },
    telegram: { send: async (t) => { tg.push(t); } }, ortam: () => ortam, sesliUygun: () => uygun });
  return { store, say, konusulan, bildirim, tg };
}
const bekle = () => new Promise((r) => setTimeout(r, 10));

test('sesli yol: sahibi başındaysa konuşur; bildirim ve Telegram yok; mesaj işaretli', async () => {
  const k = kur();
  const r = await k.say('Toplantın on dakika sonra.', { urgency: 'normal', yol: 'sesli' });
  await bekle();
  assert.equal(r.yol, 'sesli');
  assert.deepEqual(k.konusulan, ['Toplantın on dakika sonra.']);
  assert.deepEqual(k.bildirim, []);
  assert.deepEqual(k.tg, []);
  assert.equal(k.store.recentMessagesAll(1)[0].meta.yol, 'sesli');
});

test('sesli yol: başında değilse ya da toplantıdaysa yazılı gider, neden döner', async () => {
  const a = kur({ uygun: { ok: false, neden: '12 dakikadır bilgisayar başında değil' } });
  const r = await a.say('x', { urgency: 'normal', yol: 'sesli' });
  await bekle();
  assert.equal(r.yol, 'yaz');
  assert.match(r.neden, /12 dakika/);
  assert.deepEqual(a.konusulan, []);
  assert.equal(a.bildirim.length, 1);
  for (const o of ['sunum', 'toplanti', 'yayin']) {
    const b = kur({ ortam: o });
    const rb = await b.say('y', { urgency: 'normal', yol: 'sesli' });
    await bekle();
    assert.equal(rb.yol, 'yaz', o);
    assert.deepEqual(b.konusulan, [], o);
  }
});

test('sesli yol: acil hem söylenir hem her zamanki yollardan gider; sessiz not hiç konuşmaz', async () => {
  const a = kur();
  await a.say('Annen acil arıyor.', { urgency: 'acil', yol: 'sesli' });
  await bekle();
  assert.deepEqual(a.konusulan, ['Annen acil arıyor.']);
  assert.equal(a.bildirim.length, 1);
  const b = kur();
  const r = await b.say('not', { urgency: 'sessiz', yol: 'sesli' });
  assert.deepEqual(b.konusulan, []);
  assert.equal(r.yol, 'yaz');
});

test('karne: sesli söylenenlere tepkiler ayrı sayılır ve bağlama girer', async () => {
  const k = kur();
  const a = await k.say('bir', { urgency: 'normal', yol: 'sesli' });
  const b = await k.say('iki', { urgency: 'normal', yol: 'sesli' });
  const c = await k.say('üç', { urgency: 'normal' });
  karne.kaydet(k.store, a.id, 'gereksiz');
  karne.kaydet(k.store, b.id, 'gereksiz');
  karne.kaydet(k.store, c.id, 'iyi');
  const kr = karne.karne(k.store);
  assert.deepEqual(kr.yol, { sesli: { iyi: 0, gereksiz: 2 }, yaz: { iyi: 1, gereksiz: 0 } });
  const m = karne.karneMetni(k.store);
  assert.match(m, /Sesli söylediklerin: 0 işe yaradı, 2 gereksiz\. Sesli söylemeyi azalt/);
  assert.match(m, /\[sesli\] \(kendi kendine\) "iki"/);
});

test('bağlam: sahibinin hali (başında mı, ortam) ve sesli yol ipucu', () => {
  assert.match(yerMetni({ idle: () => 20, ortam: () => 'normal' }), /şu an bilgisayar başında\. .*yol: sesli/);
  assert.match(yerMetni({ idle: () => 900, ortam: () => 'normal' }), /15 dakikadır bilgisayara dokunmadı\.$/);
  assert.match(yerMetni({ idle: () => 10, ortam: () => 'toplanti' }), /toplantı uygulaması önde \(sesli söyleme olmaz\)\.$/);
  assert.doesNotMatch(yerMetni({ idle: () => 10, ortam: () => 'tamekran' }), /olmaz/);
  assert.equal(yerMetni({ idle: () => null }), '');
  assert.equal(yerMetni(null), '');
});

test('doğal tepki: sesli söyledikten hemen sonra "sus" o sözü gereksiz sayar; yazılıda ya da geç "sus"ta sayılmaz', async () => {
  const a = kur();
  const r = await a.say('Hava yağmurlu.', { urgency: 'normal', yol: 'sesli' });
  assert.equal(karne.susTepkisi(a.store), r.id);
  assert.equal(a.store.recentMessagesAll(1)[0].meta.tepki, 'gereksiz');
  assert.equal(a.store.recentMessagesAll(1)[0].meta.tepkiKaynak, 'sus');
  assert.equal(karne.susTepkisi(a.store), null, 'ikinci kez sayılmaz');
  const b = kur();
  await b.say('yazılı', { urgency: 'normal' });
  assert.equal(karne.susTepkisi(b.store), null);
  const c = kur();
  await c.say('eski', { urgency: 'normal', yol: 'sesli' });
  assert.equal(karne.susTepkisi(c.store, c.store.now() + 60e3), null, '20 sn sonra sayılmaz');
});

test('sesli yol, sahibi masada değil: telefonuna Telegram sesli mesajı (metin ve tepki düğmeleriyle); ses üretilemezse düz metin', async () => {
  const kurTg = (uret) => {
    const store = openDb(':memory:');
    const giden = [];
    const telegram = { send: async (t, o = {}) => { giden.push({ tur: 'metin', t, dugme: Boolean(o.buttons) }); }, sendVoice: async (buf, o = {}) => { giden.push({ tur: 'ses', caption: o.caption, dugme: Boolean(o.buttons) }); } };
    const say = createSay({ store, bus: { ui() {} }, notify: async () => {}, speak: async () => true, telegram, sesliUygun: () => ({ ok: false, neden: 'masada değil' }), sesliCevap: () => uret });
    return { store, say, giden };
  };
  const a = kurTg(async () => Buffer.from('mp3'));
  const r = await a.say('Kargon kapıda.', { urgency: 'normal', yol: 'sesli' });
  assert.deepEqual(a.giden, [{ tur: 'ses', caption: 'Kargon kapıda.', dugme: true }]);
  assert.equal(r.yol, 'yaz');
  assert.equal(a.store.recentMessagesAll(1)[0].meta.yol, 'telegram-sesli');
  const b = kurTg(async () => { throw new Error('kredi'); });
  await b.say('x', { urgency: 'normal', yol: 'sesli' });
  assert.deepEqual(b.giden, [{ tur: 'metin', t: 'x', dugme: true }]);
  const c = kurTg(null);
  await c.say('y', { urgency: 'normal', yol: 'sesli' });
  assert.deepEqual(c.giden, [{ tur: 'metin', t: 'y', dugme: true }]);
});

test('sıklık sınırı: saatte en fazla 4 kendiliğinden sesli; fazlası yazılı, acil hariç', async () => {
  const k = kur();
  for (let i = 0; i < 4; i++) assert.equal((await k.say(`s${i}`, { urgency: 'normal', yol: 'sesli' })).yol, 'sesli');
  const r = await k.say('beşinci', { urgency: 'normal', yol: 'sesli' });
  assert.equal(r.yol, 'yaz');
  assert.match(r.neden, /bu saat 4 kez sesli söyledin \(sınır 4\)/);
  assert.equal((await k.say('acil', { urgency: 'acil', yol: 'sesli' })).yol, 'sesli', 'acil sınırsız');
});
