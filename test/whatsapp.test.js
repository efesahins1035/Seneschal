import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { WhatsApp, toIntl } from '../src/channels/whatsapp.js';
import { openDb } from '../src/core/db.js';
import { Gate } from '../src/hands/gate.js';

// whatsapp-web.js istemcisinin taklidi: olay yayar, sohbetleri ve gonderilenleri tutar
function fakeClient(chats) {
  const c = new EventEmitter();
  c.sent = [];
  c.info = { pushname: 'Efe' };
  c.initialize = async () => { c.emit('ready'); };
  c.getChats = async () => chats.map(([name, id, isGroup = false]) => ({ name, isGroup, id: { _serialized: id } }));
  c.sendMessage = async (id, text) => { c.sent.push({ id, text }); };
  c.destroy = async () => {};
  return c;
}
const msg = (o) => ({ fromMe: false, isStatus: false, from: '905321112233@c.us', type: 'chat', body: '', hasMedia: false,
  getChat: async () => ({ name: o.chat || 'Zeynep', isGroup: Boolean(o.group) }),
  getContact: async () => ({ name: o.who || 'Zeynep' }), ...o });

async function setup(chats = [['Zeynep', 'z@c.us'], ['Ayşe Yılmaz', 'a@c.us'], ['Ayşe Demir', 'ad@c.us'], ['Proje Grubu', 'g@g.us', true]]) {
  const store = openDb(':memory:');
  const events = [];
  const bus = { publish: (e) => { events.push(e); return { id: events.length, ...e }; }, ui() {} };
  const inbox = fs.mkdtempSync(path.join(os.tmpdir(), 'sen-wa-'));
  const client = fakeClient(chats);
  const wa = new WhatsApp({ dataDir: inbox, bus, store, inbox, makeClient: () => client });
  await wa.start();
  return { wa, client, events, store, inbox };
}

test('WhatsApp: mesajlar olay olur; grup adı yazılır; kendi mesajın ve durumlar yok sayılır', async () => {
  const { wa, events } = await setup();
  assert.equal(wa.state.ok, true);
  await wa.handle(msg({ body: 'seni döverim eşek 😂' }));
  await wa.handle(msg({ body: 'yarın 10da buluşalım', group: true, chat: 'Proje Grubu', who: 'Can' }));
  await wa.handle(msg({ body: 'benim mesajım', fromMe: true }));
  await wa.handle(msg({ body: 'durum', isStatus: true }));
  await wa.handle(msg({ body: 'durum', from: 'status@broadcast' }));
  assert.equal(events.length, 2);
  assert.equal(events[0].source, 'whatsapp');
  assert.match(events[0].text, /WhatsApp — Zeynep: "seni döverim eşek 😂"/);
  assert.match(events[1].text, /Can \(grup: Proje Grubu\)/);
  assert.equal(events[1].data.grup, true);
});

test('WhatsApp: gelen belge indirilir ve olayda yeri yazar', async () => {
  const { wa, events, inbox } = await setup();
  await wa.handle(msg({ type: 'document', hasMedia: true, body: '', who: 'Hoca',
    downloadMedia: async () => ({ mimetype: 'application/pdf', filename: 'Vize: konular.pdf', data: Buffer.from('%PDF-1.4').toString('base64') }) }));
  const saved = events[0].data.dosya;
  assert.ok(saved.startsWith(path.join(inbox, 'whatsapp')));
  assert.match(path.basename(saved), /Vize_ konular\.pdf/, 'dosya adı temizlenir');
  assert.equal(fs.readFileSync(saved, 'utf8'), '%PDF-1.4');
  assert.match(events[0].text, /\[belge\].*kaydedildi:/);
});

test('WhatsApp: açılışta geçici hata olursa yeniden dener', async () => {
  let made = 0;
  const wa = new WhatsApp({ dataDir: os.tmpdir(), bus: { publish() {} }, store: null, inbox: os.tmpdir(), makeClient: () => {
    made++;
    const c = fakeClient([]);
    if (made < 3) c.initialize = async () => { throw new Error('Execution context was destroyed'); };
    return c;
  } });
  await wa.start({ waitMs: 1 });
  assert.equal(made, 3);
  assert.equal(wa.state.ok, true);
  const bad = new WhatsApp({ dataDir: os.tmpdir(), bus: { publish() {} }, store: null, inbox: os.tmpdir(), makeClient: () => { const c = fakeClient([]); c.initialize = async () => { throw new Error('kalıcı'); }; return c; } });
  await bad.start({ waitMs: 1 });
  assert.match(bad.state.error, /Başlatılamadı: kalıcı/);
});

test('WhatsApp: eşleşip hazır olmazsa takılı kalmaz, hata verir', async () => {
  const c = fakeClient([]);
  c.initialize = async () => { c.emit('authenticated'); };
  const wa = new WhatsApp({ dataDir: os.tmpdir(), bus: { publish() {} }, store: null, inbox: os.tmpdir(), makeClient: () => c });
  wa.readyMs = 20;
  await wa.start();
  assert.equal(wa.state.syncing, true);
  await new Promise((r) => setTimeout(r, 50));
  assert.equal(wa.state.ok, false);
  assert.match(wa.state.error, /hazır olmadı/);
});

test('WhatsApp: kişi çözümleme; belirsizse göndermez', async () => {
  const { wa } = await setup();
  assert.equal(await wa.resolve('zeynep'), 'z@c.us');
  assert.equal(await wa.resolve('ayşe yılmaz'), 'a@c.us');
  await assert.rejects(wa.resolve('Ayşe'), /birden fazla/);
  await assert.rejects(wa.resolve('Mehmet'), /bulamadım/);
  assert.equal(await wa.resolve('0532 111 22 33'), '905321112233@c.us');
  assert.equal(toIntl('5321112233'), '905321112233');
  assert.equal(toIntl('905321112233'), '905321112233');
});

test('WhatsApp: sahibi isteyince sohbet ve son sohbetler okunur; olay modunda okunmaz; bağlamda bağlı görünür', async () => {
  const { wa, client, store } = await setup();
  const ts = Date.parse('2026-10-17T21:30:00+03:00') / 1000;
  client.getChatById = async (id) => ({ name: 'Zeynep', isGroup: false, id: { _serialized: id },
    fetchMessages: async ({ limit }) => [{ fromMe: false, type: 'chat', body: 'yarın geliyor musun', timestamp: ts }, { fromMe: true, type: 'chat', body: 'evet', timestamp: ts + 60 }].slice(-limit) });
  client.getChats = async () => [{ name: 'Zeynep', isGroup: false, unreadCount: 2, timestamp: ts, lastMessage: { fromMe: false, body: 'yarın geliyor musun' }, id: { _serialized: 'z@c.us' } }];
  const gate = new Gate({ store, say: async () => {} });
  gate.services = { whatsapp: wa };
  const r = await gate.execute('whatsapp_oku', { kisi: 'Zeynep' }, { trigger: 'sahip' });
  assert.match(r.text, /21:30 Zeynep: yarın geliyor musun/);
  assert.match(r.text, /Sahibin: evet/);
  assert.match((await gate.execute('whatsapp_oku', {}, { trigger: 'sahip' })).text, /Zeynep · .* · 2 okunmamış/);
  assert.equal((await gate.execute('whatsapp_oku', { kisi: 'Zeynep' }, { trigger: 'olay' })).ok, false, 'kendi kendine sohbet okumaz');
  const { channelsText } = await import('../src/mind/context.js');
  assert.match(channelsText(gate.services), /WhatsApp: bağlı/);
  assert.match(channelsText({}), /WhatsApp: bağlı değil/);
});

test('WhatsApp: gönderme yetki kapısından; gölgede gitmez, "yap" ile gider', async () => {
  const { wa, client, store } = await setup();
  const said = [];
  const gate = new Gate({ store, say: async (t) => said.push(t) });
  gate.services = { whatsapp: wa };
  const r = await gate.execute('baskasina_mesaj', { kisi: 'Zeynep', kanal: 'whatsapp', mesaj: 'geliyorum', neden: 'gecikti' }, { trigger: 'olay' });
  assert.match(r.text, /GÖLGE/);
  assert.equal(client.sent.length, 0, 'gölge modda gönderilmez');
  const id = store.recentActions(1)[0].id;
  assert.match(await gate.decide(id, 'evet'), /yapmadım/i, 'gölgede "evet" göndermez');
  assert.equal(client.sent.length, 0);
  assert.match(await gate.decide(id, 'yap'), /gönderildi/);
  assert.deepEqual(client.sent, [{ id: 'z@c.us', text: 'geliyorum' }]);
  // WhatsApp bagli degilse durust
  wa.state.ok = false;
  const t = await import('../src/hands/tools.js');
  assert.match(await t.toolMap.get('baskasina_mesaj').run({ kisi: 'Zeynep', kanal: 'whatsapp', mesaj: 'x' }, { gate }), /WhatsApp bağlı değil/);
});
