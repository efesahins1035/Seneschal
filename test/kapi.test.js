import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { Kapi, kisiEslesir } from '../src/core/kapi.js';
import { Bus } from '../src/core/bus.js';
import { openDb } from '../src/core/db.js';
import { Email } from '../src/senses/email.js';
import { WhatsApp } from '../src/channels/whatsapp.js';

const BABA = [{ id: '905321112233@c.us', name: 'Babam' }];

test('kapı: kişi adla, "Ad <adres>", "Ad (3 mesaj)" ve numarayla eşleşir; benzer adlar eşleşmez', () => {
  const l = [{ id: '905321112233@c.us', name: 'Ali' }];
  assert.ok(kisiEslesir(l, 'Ali'));
  assert.ok(kisiEslesir(l, 'ALİ'));
  assert.ok(kisiEslesir(l, 'Ali <ali@x.com>'));
  assert.ok(kisiEslesir(l, 'Ali (3 mesaj)'));
  assert.ok(kisiEslesir(l, '+90 532 111 22 33'));
  assert.ok(kisiEslesir(l, '05321112233'));
  assert.ok(!kisiEslesir(l, 'Alişan'));
  assert.ok(!kisiEslesir(l, 'Ali Veli Market'));
  assert.ok(!kisiEslesir(l, ''));
  assert.ok(!kisiEslesir([], 'Ali'));
});

test('kapı: engelli kişinin olayı hiçbir yere yazılmaz, kimse uyanmaz; sadece sayı kalır', () => {
  const store = openDb(':memory:');
  const kapi = new Kapi({ blocked: () => BABA, store });
  const bus = new Bus(store, { kapi });
  const duyulan = [];
  const arayuz = [];
  bus.on('event', (e) => duyulan.push(e));
  bus.on('ui', (u) => arayuz.push(u));

  assert.equal(bus.publish({ source: 'whatsapp', kind: 'mesaj', text: 'WhatsApp — Babam: "gizli"', data: { kimden: 'Babam', sohbet: 'Babam', metin: 'gizli' } }), null);
  // Başka bir uygulamanın bildirimi: başlık kişinin adı
  assert.equal(bus.publish({ source: 'bildirim', kind: 'bildirim', text: 'Bildirim — Telegram: Babam: gizli', data: { uygulama: 'Telegram', baslik: 'Babam', metin: 'gizli' } }), null);
  // Grup bildirimi: başlık grup, metin "Ad: mesaj"
  assert.equal(bus.publish({ source: 'bildirim', kind: 'bildirim', text: 'x', data: { uygulama: 'WhatsApp', baslik: 'Aile', metin: 'Babam: gizli' } }), null);
  assert.equal(bus.publish({ source: 'eposta', kind: 'yeni_posta', text: 'x', data: { kimden: 'Babam <baba@x.com>', konu: 'gizli' } }), null);
  // Dışarıdan iletilen olay da aynı kapıdan geçer
  assert.equal(bus.publish({ source: 'telefon', kind: 'bildirim', text: 'x', data: { kimden: '0532 111 22 33' } }), null);

  // Geçenler: başka biri; metinde adının geçmesi engellemez
  assert.ok(bus.publish({ source: 'whatsapp', kind: 'mesaj', text: 'WhatsApp — Zeynep: "babam aradı mı"', data: { kimden: 'Zeynep', sohbet: 'Zeynep', metin: 'Babam aradı mı' } }));
  assert.ok(bus.publish({ source: 'bildirim', kind: 'bildirim', text: 'x', data: { uygulama: 'WhatsApp', baslik: 'Aile', metin: 'Zeynep: Babam geliyor' } }));
  assert.ok(bus.publish({ source: 'dosya', kind: 'yeni_dosya', text: 'Babam.pdf indi', data: { yol: 'C:/Babam.pdf' } }));

  assert.equal(duyulan.length, 3);
  assert.equal(arayuz.length, 3);
  const hepsi = JSON.stringify(store.recentEvents(50));
  assert.doesNotMatch(hepsi, /gizli/);

  const r = kapi.rapor();
  assert.equal(r.kisi, 1);
  assert.equal(r.bugun, 5);
  assert.equal(r.hafta, 5);
  assert.deepEqual(r.kaynaklar, { whatsapp: 1, bildirim: 2, eposta: 1, telefon: 1 });
  // Sayaçta içerik ya da kişi yok
  assert.doesNotMatch(JSON.stringify(store.get('kapi.sayac')), /gizli|Babam|532/);
});

test('kapı: liste boşken her şey geçer; sayaç 30 günden eskiyi siler', () => {
  const store = openDb(':memory:');
  let t = Date.parse('2026-01-01T12:00:00Z');
  const kapi = new Kapi({ blocked: () => BABA, store, now: () => t });
  kapi.say('whatsapp');
  t += 40 * 864e5;
  kapi.say('eposta');
  assert.deepEqual(Object.keys(store.get('kapi.sayac')), ['2026-02-10']);
  assert.equal(kapi.rapor().ay, 1);
  assert.ok(new Kapi({ blocked: () => [] }).gecer({ source: 'whatsapp', data: { kimden: 'Babam' } }));
});

test('kapı: WhatsApp grubunda engelli kişi yazınca olay olmaz, dosyası inmez, okurken görünmez', async () => {
  const store = openDb(':memory:');
  const events = [];
  const bus = { publish: (e) => { events.push(e); return e; }, ui() {} };
  const inbox = fs.mkdtempSync(path.join(os.tmpdir(), 'sen-kapi-'));
  const c = new EventEmitter();
  c.info = { pushname: 'Efe' };
  c.initialize = async () => { c.emit('ready'); };
  c.listChats = async () => [
    { name: 'Aile', id: 'aile@g.us', isGroup: true, unread: 0, t: 2, last: { fromMe: false, body: 'son gizli', type: 'chat', who: 'Babam' } },
    { name: 'Zeynep', id: 'z@c.us', isGroup: false, unread: 0, t: 1, last: { fromMe: false, body: 'selam', type: 'chat' } },
  ];
  c.chatMessages = async () => [
    { fromMe: false, body: 'gizli', type: 'chat', t: 1, who: 'Babam' },
    { fromMe: false, body: 'akşam yemek', type: 'chat', t: 2, who: 'Annem' },
  ];
  c.destroy = async () => {};
  const kapi = new Kapi({ blocked: () => BABA, store });
  const wa = new WhatsApp({ dataDir: inbox, bus, store, inbox, makeClient: () => c, blocked: () => BABA, kapi });
  wa.mediaWaitMs = 5;
  await wa.start();
  let indi = 0;
  const m = (o) => ({ fromMe: false, isStatus: false, from: 'aile@g.us', type: 'chat', body: '', hasMedia: false,
    getChat: async () => ({ name: 'Aile', isGroup: true }), getContact: async () => ({ name: o.who }), ...o });
  await wa.handle(m({ who: 'Babam', body: 'gizli', type: 'document', hasMedia: true, downloadMedia: async () => { indi++; return { data: 'eA==' }; } }));
  await wa.handle(m({ who: 'Annem', body: 'akşam yemek' }));
  assert.equal(indi, 0);
  assert.equal(events.length, 1);
  assert.match(events[0].text, /Annem/);

  const okunan = await wa.read('Aile');
  assert.doesNotMatch(okunan, /gizli/);
  assert.match(okunan, /akşam yemek/);
  assert.match(okunan, /1 mesajı gösterilmedi/);
  const liste = await wa.recentChats();
  assert.doesNotMatch(liste, /gizli/);
  assert.match(liste, /Aile \(grup\)/);
  assert.match(liste, /selam/);
});

test('kapı: e-posta okurken engelli göndericinin postası listede yok, açılmaz', async () => {
  const settings = { get: () => ({ email: { enabled: true, user: 'a@b.com', password: 'p', imapHost: 'imap.x.com', imapPort: 993 } }) };
  const postalar = [
    { uid: 1, envelope: { from: [{ name: 'Babam', address: 'baba@x.com' }], subject: 'gizli konu', date: new Date() }, flags: new Set() },
    { uid: 2, envelope: { from: [{ name: 'Hoca', address: 'hoca@okul.edu' }], subject: 'vize', date: new Date() }, flags: new Set() },
  ];
  const imap = Object.assign(new EventEmitter(), {
    connect: async () => {}, logout: async () => {}, close() {},
    mailbox: { uidNext: 3, exists: 3 - 1 }, capabilities: new Set(),
    getMailboxLock: async () => ({ release() {} }),
    fetch: async function* () { yield* postalar; },
    fetchOne: async (uid) => ({ ...postalar.find((p) => String(p.uid) === uid), source: Buffer.from('From: Babam <baba@x.com>\r\nSubject: gizli konu\r\n\r\ngizli metin') }),
  });
  const store = openDb(':memory:');
  const e = new Email({ settings, bus: { publish() {} }, store, kapi: new Kapi({ blocked: () => BABA, store }), imapFactory: () => imap });
  const liste = await e.read({});
  assert.doesNotMatch(liste, /gizli|Babam/);
  assert.match(liste, /Hoca: vize/);
  assert.match(liste, /1 posta listede yok/);
  const tek = await e.read({ uid: 1 });
  assert.doesNotMatch(tek, /gizli/);
  assert.match(tek, /açmıyorum/);
});

test('konu kapısı: kendi kullanım izlerinde hassas konu girmez; kişilerden gelen mesajlara dokunmaz', async () => {
  const { Kapi, YETISKIN, konuEslesir } = await import('../src/core/kapi.js');
  const { openDb } = await import('../src/core/db.js');
  const { Bus } = await import('../src/core/bus.js');
  const store = openDb(':memory:');
  const kapi = new Kapi({ konular: () => [...YETISKIN, 'gizlisite'], store });
  const bus = new Bus(store, { kapi });
  assert.equal(bus.publish({ source: 'bildirim', kind: 'bildirim', text: 'Chrome — pornhub.com: Yeni video', data: { uygulama: 'Chrome', baslik: 'pornhub.com' } }), null);
  assert.equal(bus.publish({ source: 'dosya', kind: 'yeni_dosya', text: 'İndirilenler: XVideos_klip.mp4', data: { ad: 'XVideos_klip.mp4' } }), null);
  assert.equal(bus.publish({ source: 'dosya', kind: 'yeni_dosya', text: 'gizlisite yedek.zip' }), null, 'sahibinin kendi kelimesi');
  assert.ok(bus.publish({ source: 'dosya', kind: 'yeni_dosya', text: 'İndirilenler: lojik_vize.pdf' }), 'normal dosya geçer');
  assert.ok(bus.publish({ source: 'whatsapp', kind: 'mesaj', text: 'WhatsApp — Can: "nsfw link atma grupta"', data: { kimden: 'Can' } }), 'kişi mesajı filtrelenmez');
  assert.ok(bus.publish({ source: 'dosya', kind: 'yeni_dosya', text: 'Fatura_XXX_2026.pdf' }), '"xxx" varsayılan listede yok');
  assert.ok(bus.publish({ source: 'dosya', kind: 'yeni_dosya', text: 'pornografi_tezi_kaynakca.pdf' }) === null);
  assert.equal(store.recentEvents(20).length, 3);
  assert.equal(kapi.rapor().bugun, 4, 'yalnız sayı kalır');
  assert.equal(konuEslesir(['porn'], 'pornhub'), false, 'kelime sınırı: porn != pornhub');
  assert.equal(new Kapi({ konular: () => [] }).konu('pornhub'), false, 'liste boşsa kapalı');
});

test('konu kapısı: hassas uygulama adı odak kaydına girmez', async () => {
  const { startRhythm } = await import('../src/senses/rhythm.js');
  const { openDb } = await import('../src/core/db.js');
  const { Bus } = await import('../src/core/bus.js');
  const store = openDb(':memory:');
  const r = startRhythm({ bus: new Bus(store), store, everyMs: 1e9, measure: async () => ({ idle: 5, app: 'OnlyFans Desktop', ortam: 'normal' }), gizle: (a) => /onlyfans/i.test(a) });
  await new Promise((res) => setTimeout(res, 30));
  r.stop();
  assert.equal(r.presence.app, null);
  assert.doesNotMatch(JSON.stringify(store.get('odak', {})), /OnlyFans/);
});
