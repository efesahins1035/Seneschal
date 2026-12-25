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
  c.listChats = async () => chats.map(([name, id, isGroup = false]) => ({ name, isGroup, id, unread: 0, t: 0 }));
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
  wa.mediaWaitMs = 5;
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

test('WhatsApp: kütüphanenin getChat/getContact fonksiyonları patlasa da mesaj kaybolmaz', async () => {
  const { wa, events } = await setup([['Zeynep', '1234@lid']]);
  await wa.handle(msg({ from: '1234@lid', body: 'naber', _data: { notifyName: 'Zeynep' },
    getChat: async () => { throw { name: 'r' }; }, getContact: async () => { throw new Error('DataError'); } }));
  assert.equal(events.length, 1);
  assert.match(events[0].text, /WhatsApp — Zeynep: "naber"/);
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

test('WhatsApp: sayfa yoklaması — hazır olmayı ve yeni mesajları kütüphaneden bağımsız bulur', async () => {
  const { pollPage } = await import('../src/channels/whatsapp.js');
  const chats = new Map([['z@lid', { formattedTitle: 'Zeynep', isGroup: false }], ['g@g.us', { formattedTitle: 'Proje', isGroup: true }]]);
  const M = (o) => ({ t: 200, type: 'chat', body: 'x', id: { fromMe: false, remote: { _serialized: 'z@lid' }, _serialized: `m${Math.random()}` }, ...o });
  const msgs = [
    M({ body: 'naber', id: { remote: { _serialized: 'z@lid' }, _serialized: 'm1' } }),
    M({ type: 'image', body: '/9j/4AAQSkZJRgABAQ', caption: 'ödev', mediaData: {}, senderObj: { pushname: 'Can' }, id: { remote: { _serialized: 'g@g.us' }, _serialized: 'm2' } }),
    M({ body: 'eski', t: 50 }),
    M({ body: 'benim', id: { fromMe: true, remote: { _serialized: 'z@lid' }, _serialized: 'm3' } }),
    M({ type: 'ciphertext', body: '' }),
    M({ body: 'durum', id: { remote: { _serialized: 'status@broadcast' }, _serialized: 'm4' } }),
    M({ body: 'Asensio ameliyat', id: { remote: { _serialized: '120363@newsletter' }, _serialized: 'm5' } }),
    // WhatsApp Web bazi surumlerde _serialized yerine $1 kullaniyor
    M({ body: 'yeni bicim', id: { fromMe: false, remote: { $1: 'z@lid' }, $1: 'm6' } }),
  ];
  globalThis.window = { require: (n) => (n === 'WAWebCollections' ? { Chat: { getModelsArray: () => [...chats.values()], get: (id) => chats.get(id) }, Msg: { getModelsArray: () => msgs } } : { Conn: { pushname: 'Efe' } }) };
  try {
    const r = pollPage(100, ['ciphertext']);
    assert.equal(r.ready, true);
    assert.equal(r.me, 'Efe');
    assert.deepEqual(r.msgs.map((m) => m.id), ['m1', 'm2', 'm6']);
    assert.equal(r.msgs[2].remote, 'z@lid');
    assert.equal(r.msgs[2].chatName, 'Zeynep');
    assert.equal(r.msgs[1].body, 'ödev', 'fotoğrafta base64 değil açıklama');
    assert.equal(r.msgs[1].sender, 'Can');
    assert.equal(r.msgs[1].isGroup, true);
  } finally { delete globalThis.window; }

  // watch: sayfa hazırsa ok olur; aynı mesaj kütüphaneden de gelirse bir kez işlenir
  const store = openDb(':memory:');
  const events = [];
  const c = fakeClient([]);
  c.initialize = async () => {}; // kütüphane "ready" vermiyor
  const raw = { id: 'm1', remote: 'z@lid', t: 200, type: 'chat', body: 'naber', isGroup: false, chatName: 'Zeynep', sender: 'Zey', isMedia: false };
  c.pupPage = { evaluate: async () => ({ ready: true, me: 'Efe', msgs: [raw] }) };
  const wa = new WhatsApp({ dataDir: os.tmpdir(), bus: { publish: (e) => events.push(e) }, store, inbox: os.tmpdir(), makeClient: () => c });
  await wa.start();
  clearInterval(wa.poller);
  wa.watch(c, 5);
  await new Promise((r) => setTimeout(r, 40));
  await wa.stop();
  assert.equal(wa.state.ok, true);
  assert.equal(wa.state.me, 'Efe');
  await wa.handle(msg({ id: { _serialized: 'm1' }, body: 'naber' }));
  assert.equal(events.length, 1, 'aynı mesaj iki kez olay olmaz');
  assert.match(events[0].text, /WhatsApp — Zeynep: "naber"/);
  // _serialized'i bos gelen mesaj da her yoklamada yeniden olay olmaz; kanal mesaji hic olmaz
  const noId = { ...raw, id: 'z@lid|abc|300|chat', body: 'kimliksiz' };
  await wa.handle(wa.fromRaw(noId, c));
  await wa.handle(wa.fromRaw(noId, c));
  await wa.handle(msg({ id: {}, from: 'x@newsletter', body: 'haber' }));
  assert.equal(events.length, 2);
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
  client.chatMessages = async (id, n) => [{ fromMe: false, type: 'chat', body: 'yarın geliyor musun', t: ts }, { fromMe: true, type: 'chat', body: 'evet', t: ts + 60 }].slice(-n);
  client.listChats = async () => [{ name: 'Zeynep', isGroup: false, unread: 2, t: ts, id: 'z@c.us', last: { fromMe: false, body: 'yarın geliyor musun', type: 'chat' } }, { name: 'Arşiv', id: 'x@c.us', archived: true, t: ts }];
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
  assert.match(await gate.decide(id, 'evet'), /Yapmamı istersen "yap #/, 'gölgede "evet" göndermez');
  assert.equal(client.sent.length, 0);
  assert.match(await gate.decide(id, 'yap'), /gönderildi/);
  assert.deepEqual(client.sent, [{ id: 'z@c.us', text: 'geliyorum' }]);
  // WhatsApp bagli degilse durust
  wa.state.ok = false;
  const t = await import('../src/hands/tools.js');
  assert.match(await t.toolMap.get('baskasina_mesaj').run({ kisi: 'Zeynep', kanal: 'whatsapp', mesaj: 'x' }, { gate }), /WhatsApp bağlı değil/);
});

test('WhatsApp: tek yol — kütüphanenin mesaj olayı dinlenmez; sistem bildirimleri olay olmaz', async () => {
  const { wa, client, events } = await setup();
  assert.equal(client.listenerCount('message'), 0, 'mesajlar sadece sayfa yoklamasından');
  for (const type of ['notification_template', 'e2e_notification', 'gp2', 'ciphertext']) await wa.handle(msg({ type, body: '' }));
  assert.equal(events.length, 0);
});

test('WhatsApp: medya henüz inmemişse birkaç kez dener ve indirir', async () => {
  const { wa, events } = await setup();
  let n = 0;
  await wa.handle(msg({ type: 'image', hasMedia: true, body: '',
    downloadMedia: async () => (++n < 3 ? undefined : { mimetype: 'image/jpeg', data: Buffer.from('jpg').toString('base64') }) }));
  assert.equal(n, 3);
  assert.match(events[0].text, /kaydedildi: .+\.jpeg/);
});

test('WhatsApp: sahibinin kapattığı sohbet okunmaz — olay yok, dosya inmez, okunamaz, listede yok', async () => {
  const { wa, events, client } = await setup();
  let blocked = [{ id: 'g@g.us', name: 'Proje Grubu' }];
  wa.blocked = () => blocked;
  let indi = 0;
  await wa.handle(msg({ from: 'g@g.us', body: 'gizli', group: true, chat: 'Proje Grubu', who: 'Can' }));
  await wa.handle(msg({ from: '999@lid', body: 'yeni kimlik', group: true, chat: 'Proje Grubu', who: 'Can', type: 'document', hasMedia: true, downloadMedia: async () => { indi++; return { data: 'eA==' }; } }));
  await wa.handle(msg({ from: 'z@c.us', body: 'merhaba' }));
  assert.equal(events.length, 1, 'kimlik değişse de ad eşleşir');
  assert.match(events[0].text, /Zeynep/);
  assert.equal(indi, 0);
  await assert.rejects(wa.read('Proje Grubu'), /okumamı istemiyor/);
  const list = await wa.recentChats();
  assert.doesNotMatch(list, /Proje Grubu/);
  assert.match(list, /istemediği 1 sohbet/);
  blocked = [];
  client.chatMessages = async () => [];
  assert.match(await wa.read('Proje Grubu'), /yüklü mesaj yok/);
});

test('WhatsApp: kapalı sohbet numarayla istenince de okunmaz; okuma yalnız listedeki sohbetle', async () => {
  const { wa, client } = await setup([['Ali', '111@lid'], ['Zeynep', 'z@c.us']]);
  wa.blocked = () => [{ id: '111@lid', name: 'Ali' }];
  client.chatMessages = async () => [{ fromMe: false, body: 'gizli', type: 'chat', t: 0 }];
  await assert.rejects(wa.read('0532 123 45 67'), /bulamadım/);
});

test('WhatsApp: rakamlı grup adı numara sayılmaz; gerçek numaralar sayılır', async () => {
  const { wa } = await setup([['Sınıf 11-A 2024/2025', 'g2@g.us', true], ['Zeynep', 'z@c.us']]);
  assert.equal(await wa.resolve('Sınıf 11-A 2024/2025'), 'g2@g.us');
  assert.equal(await wa.resolve('0532 111 22 33'), '905321112233@c.us');
  assert.equal(await wa.resolve('+90 (532) 111-22-33'), '905321112233@c.us');
});

test('WhatsApp: hata mesajları kapalı sohbetin adını sızdırmaz', async () => {
  const { wa } = await setup([['Ali Veli', 'av@c.us'], ['Ali Can', 'ac@c.us']]);
  wa.blocked = () => [{ id: 'av@c.us', name: 'Ali Veli' }];
  await assert.rejects(wa.resolve('Ali'), (e) => /birden fazla/.test(e.message) && !/Veli/.test(e.message) && /Ali Can/.test(e.message));
  await assert.rejects(wa.read('Veli'), (e) => /okumamı istemiyor/.test(e.message) && !/Ali Veli/.test(e.message));
});

test('WhatsApp: görülen mesaj kimlikleri sınırlı (5000), en eskisi atılır; yakın tekrar yine engellenir', async () => {
  const { wa, events } = await setup();
  for (let i = 0; i < 5200; i++) await wa.handle(msg({ id: { _serialized: `m${i}` }, body: 'x' }));
  assert.ok(wa.seen.size <= 5000, `seen boyutu ${wa.seen.size}`);
  const n = events.length;
  await wa.handle(msg({ id: { _serialized: 'm5199' }, body: 'x' }));
  assert.equal(events.length, n, 'yakın tekrar engellendi');
});

test('WhatsApp: boyutu sınırı aşan medya hiç indirilmez', async () => {
  const { wa, events } = await setup();
  let indirildi = 0;
  await wa.handle(msg({ type: 'document', hasMedia: true, size: 500 * 1024 * 1024, who: 'Hoca',
    downloadMedia: async () => { indirildi++; return { mimetype: 'application/pdf', data: 'AAAA' }; } }));
  assert.equal(indirildi, 0, 'indirme çağrılmadı');
  assert.match(events[0].data.dosya, /sınırını aşıyor/);
});

test('WhatsApp: sohbetin son mesajları (sahibinin kendi yazdıkları "Sen") olaya bağlam olarak eklenir', async () => {
  const { wa, client, events } = await setup();
  client.chatMessages = async () => [
    { fromMe: false, type: 'chat', body: 'akşam maç var mı', t: 100 },
    { fromMe: true, type: 'chat', body: 'var, 9da gel', t: 110 },
    { fromMe: true, type: 'image', body: '', t: 120 },
    { fromMe: false, type: 'chat', body: 'hahaha o foto ne ya', t: 130 },
  ];
  await wa.handle(msg({ from: 'z@c.us', id: { _serialized: 'k1', remote: 'z@c.us' }, t: 130, body: 'hahaha o foto ne ya' }));
  assert.equal(events.length, 1);
  assert.match(events[0].text, /Sohbetin öncesi:\n- Zeynep: akşam maç var mı\n- Sen: var, 9da gel\n- Sen: \[fotoğraf\]$/);
  assert.equal(events[0].data.oncesi.length, 3, 'gelen mesajın kendisi tekrar edilmez');
});

// Persona 17: 17 gün önceki "ameliyat bitti" mesajı yeni haber sanıldı
test('WhatsApp: bağlamdaki 6 saatten eski mesajın günü yazılır', async () => {
  const { wa, client, events } = await setup();
  const simdi = Date.parse('2027-06-25T13:00:00+03:00') / 1000;
  client.chatMessages = async () => [
    { fromMe: false, type: 'chat', body: 'Ameliyat bitti, babanın durumu iyi', t: Date.parse('2027-06-08T11:30:00+03:00') / 1000 },
    { fromMe: false, type: 'chat', body: 'Ada yemek yedin mi', t: simdi },
  ];
  await wa.handle(msg({ from: 'z@c.us', id: { _serialized: 'k2', remote: 'z@c.us' }, t: simdi, body: 'Ada yemek yedin mi' }));
  assert.match(events[0].text, /- \(8 Haz, eski\) Zeynep: Ameliyat bitti/);
});

test('WhatsApp: bekleme süresinde sahibi sohbeti okuduysa olay "görüldü" gider; okumadıysa normal', async () => {
  const { wa, client, events } = await setup();
  wa.okunduMs = 20;
  let unread = 0;
  client.listChats = async () => [{ name: 'Zeynep', id: 'z@c.us', isGroup: false, unread, t: 0 }];
  await wa.handle(msg({ from: 'z@c.us', id: { _serialized: 'o1', remote: 'z@c.us' }, body: 'geldim kapıdayım' }));
  assert.equal(events.length, 0, 'hemen olay olmaz, beklenir');
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(events.length, 1);
  assert.equal(events[0].data.goruldu, true);
  assert.match(events[0].text, /zaten okudu/);
  unread = 1;
  await wa.handle(msg({ from: 'z@c.us', id: { _serialized: 'o2', remote: 'z@c.us' }, body: 'neredesin' }));
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(events.length, 2);
  assert.equal(events[1].data.goruldu, undefined);
  await wa.stop();
});

test('WhatsApp: görülmüş mesaj için sahibine_soyle sessiz kalır (acil bile ulaşma zinciri başlatmaz)', async () => {
  const { tools } = await import('../src/hands/tools.js');
  const t = tools.find((x) => x.name === 'sahibine_soyle');
  const said = [];
  const say = async (m, o) => { said.push(o.urgency); return {}; };
  await t.run({ mesaj: 'Zeynep kapıda.', aciliyet: 'acil' }, { say, trigger: 'olay', event: { id: 1, source: 'whatsapp', kind: 'mesaj', data: { goruldu: true } } });
  assert.deepEqual(said, ['sessiz']);
});

test('whatsapp: bilgisayar kapaliyken gelen okunmamis mesajlar acilista kisi basina bir olay, gruplar tek ozet', async () => {
  const events = [];
  const since = Math.floor(Date.now() / 1000) - 10;
  const s = (id, o) => ({ id, name: id, isGroup: false, unread: 1, t: since - 3600, archived: false, last: { fromMe: false, body: 'selam', type: 'chat', who: id }, ...o });
  const c = { listChats: async () => [
    s('Ayla', { unread: 3, last: { fromMe: false, body: 'yarın gelemiyorum', type: 'chat', who: 'Ayla' } }),
    s('Okunan', { unread: 0 }), s('Eski', { t: since - 9 * 3600 }), s('Arsiv', { archived: true }), s('x@newsletter'), s('Gizli'),
    s('Sınıf', { isGroup: true }), s('Takım', { isGroup: true }), s('Engelli yazan', { isGroup: true, last: { fromMe: false, body: 'z', type: 'chat', who: 'Gizli' } }),
  ] };
  const wa = new WhatsApp({ dataDir: os.tmpdir(), bus: { publish: (e) => events.push(e) }, store: null, inbox: os.tmpdir(), makeClient: () => c, blocked: () => [{ id: null, name: 'Gizli' }] });
  wa.client = c;
  assert.equal(await wa.kacanlar(since - 8 * 3600, since), 2);
  assert.match(events[0].text, /Ayla: "yarın gelemiyorum" \(.*kapalıyken geldi; okunmamış 3 mesaj/);
  assert.equal(events[0].data.kimden, 'Ayla');
  assert.match(events[1].text, /Sınıf[\s\S]*Takım/);
  assert.doesNotMatch(JSON.stringify(events), /Gizli|Engelli|Eski|Okunan|Arsiv/);
});

test('whatsapp: son bakilan an saklanir; bekleyen mesaj varsa ondan oncesi yazilir', () => {
  const kv = new Map();
  const wa = new WhatsApp({ dataDir: os.tmpdir(), bus: { publish() {} }, store: { get: (k, d) => kv.get(k) ?? d, set: (k, v) => kv.set(k, v) }, inbox: os.tmpdir(), makeClient: () => ({}) });
  const now = Math.floor(Date.now() / 1000);
  wa.sonKaydet();
  assert.ok(kv.get('whatsapp_son') >= now);
  wa.bekleyen.add({ mesajT: now - 20 });
  wa.sonKaydet();
  assert.equal(kv.get('whatsapp_son'), now - 21);
});
