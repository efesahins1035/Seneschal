// Baglanti yokken gidemeyen Telegram mesaji: kesin gitmeyen kuyruga girer, belirsiz olan girmez
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { Telegram } from '../src/channels/telegram.js';

function kur() {
  const store = openDb(':memory:');
  store.set('telegram_owner', 7);
  const tg = new Telegram({ token: 'T', store, bus: { ui() {} }, onMessage() {} });
  const w = { giden: [], hata: null };
  tg.call = async (yontem, b) => { if (w.hata) throw w.hata; w.giden.push(b); return {}; };
  const kuyruk = () => store.get('telegram_kuyruk', []) || [];
  return { tg, store, w, kuyruk };
}
const yok = Object.assign(new TypeError('fetch failed'), { cause: { code: 'ENOTFOUND' } });

test('telegram: ag yokken giden mesaj kuyruga girer, baglanti gelince dugmesiyle bir kez gider', async () => {
  const { tg, w, kuyruk } = kur();
  w.hata = yok;
  await assert.rejects(tg.send('İlaç zamanı', { buttons: [[{ text: 'x', callback_data: 'b:iyi:1' }]] }));
  await tg.kuyrukGonder();
  assert.equal(kuyruk().length, 1, 'hâlâ ağ yok: bekler');
  w.hata = null;
  await tg.kuyrukGonder();
  await tg.kuyrukGonder();
  assert.equal(w.giden.length, 1);
  assert.equal(w.giden[0].text, 'İlaç zamanı');
  assert.ok(w.giden[0].reply_markup);
  assert.equal(kuyruk().length, 0);
});

test('telegram: belirsiz hata ve yabanciya giden mesaj kuyruga girmez; gec kalan saatiyle, cok eski hic gitmez', async () => {
  const { tg, store, w, kuyruk } = kur();
  w.hata = new Error('The operation was aborted due to timeout');
  await assert.rejects(tg.send('a'));
  w.hata = yok;
  await assert.rejects(tg.send('b', 99));
  assert.equal(kuyruk().length, 0);
  w.hata = null;
  store.set('telegram_kuyruk', [{ text: 'dünkü', ts: Date.now() - 20 * 3600e3 }, { text: 'geç', ts: Date.now() - 2 * 3600e3 }]);
  await tg.kuyrukGonder();
  assert.equal(w.giden.length, 1);
  assert.match(w.giden[0].text, /^\(Saat \d\d:\d\d mesajı; bağlantı yoktu\) geç$/);
});

test('discord: ag yokken gidemeyen mesaj bir kez kuyruga girer, baglaninca gider', async () => {
  const { Discord } = await import('../src/channels/discord.js');
  const store = openDb(':memory:');
  store.set('discord_owner', '7');
  const giden = [];
  let ag = false;
  const d = new Discord({ token: 'x', store, bus: { ui() {} }, onMessage() {}, WS: null, fetchImpl: async (u, o) => {
    if (!ag) throw yok;
    if (/messages$/.test(u)) giden.push(JSON.parse(o.body).content);
    return new Response(JSON.stringify({ id: '1' }), { status: 200 });
  } });
  await assert.rejects(d.send('🚨 Duman'));
  await assert.rejects(d.send('🚨 Duman'));
  await assert.rejects(d.send('yabancı', '99'));
  await d.kuyrukGonder();
  assert.equal(store.get('discord_kuyruk').length, 1);
  ag = true;
  await d.kuyrukGonder();
  assert.deepEqual(giden, ['🚨 Duman']);
  assert.equal(store.get('discord_kuyruk').length, 0);
});
