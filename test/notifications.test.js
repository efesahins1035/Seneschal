import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { openDb } from '../src/core/db.js';
import { Bus } from '../src/core/bus.js';
import { Settings } from '../src/core/settings.js';
import { WindowsNotifications, parseToast, appName } from '../src/senses/notifications.js';

// Windows'un wpndatabase.db semasinin kullandigimiz kismi (sahte veri)
function fakeDb() {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bildirim-')), 'wpndatabase.db');
  const db = new DatabaseSync(file);
  db.exec(`CREATE TABLE NotificationHandler (RecordId INTEGER PRIMARY KEY, PrimaryId TEXT);
    CREATE TABLE Notification ("Order" INTEGER, Id INTEGER PRIMARY KEY, HandlerId INTEGER, Type TEXT, Payload BLOB, ArrivalTime INTEGER);`);
  const apps = { discord: 1, chrome: 2, kendim: 3, spotify: 4, whatsapp: 5 };
  const h = db.prepare('INSERT INTO NotificationHandler VALUES (?, ?)');
  h.run(1, 'com.squirrel.Discord.Discord');
  h.run(2, 'Chrome');
  h.run(3, '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\WindowsPowerShell\\v1.0\\powershell.exe');
  h.run(4, 'SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify');
  h.run(5, '5319275A.WhatsAppDesktop_cv1g1gvanyjgm!App');
  let id = 0;
  const add = (app, payload, type = 'toast') => db.prepare('INSERT INTO Notification (Id, HandlerId, Type, Payload, ArrivalTime) VALUES (?, ?, ?, ?, ?)')
    .run(++id, apps[app], type, Buffer.from(payload, 'utf8'), 134368250006071325n);
  const toast = (...texts) => `<toast><visual><binding template="ToastGeneric">${texts.join('')}</binding></visual></toast>`;
  return { file, db, add, toast };
}

test('bildirim XML: başlık, metin, kaynak; kaçış karakterleri çözülür', () => {
  const t = parseToast('<toast><visual><binding template="ToastGeneric"><text>Can &amp; Ayşe</text><text>yarın &quot;10&quot;da?</text><text placement="attribution">instagram.com</text></binding></visual></toast>');
  assert.deepEqual(t, { baslik: 'Can & Ayşe', metin: 'yarın "10"da?', kaynak: 'instagram.com' });
  assert.equal(parseToast('<toast><visual><binding/></visual></toast>'), null);
  assert.equal(parseToast('<toast><text id="1"><![CDATA[Eski şablon]]></text></toast>').baslik, 'Eski şablon');
});

test('uygulama adı: bilinenler, paket adı, exe yolu', () => {
  assert.equal(appName('com.squirrel.Discord.Discord'), 'Discord');
  assert.equal(appName('Microsoft.Windows.Explorer'), 'Windows');
  assert.equal(appName('Firma.HavaDurumu_abc123!App'), 'HavaDurumu');
  assert.equal(appName('{6D809377-6AF0-444B-8957-A3773F02200E}\\Uygulama\\oyun.exe'), 'oyun');
});

test('bildirim duyusu: eskileri akıtmaz, yenileri bir kez duyar; kendini, atlananları ve rozetleri duymaz', () => {
  const { file, db, add, toast } = fakeDb();
  add('discord', toast('<text>eski</text><text>dünkü mesaj</text>'));
  const store = openDb(':memory:');
  const bus = new Bus(store);
  const heard = [];
  bus.on('event', (e) => heard.push(e));
  const statuses = [];
  const n = new WindowsNotifications({ bus, store, file, skip: () => ['Spotify'], onStatus: (s) => statuses.push(s) });
  assert.equal(n.poll(), 0, 'ilk bakış: eskiler bildirilmez');
  assert.equal(heard.length, 0);

  add('discord', toast('<text>Teknofest #genel</text><text>Can: rapor 17:00\'de teslim</text>'));
  add('chrome', toast('<text>Zeynep</text><text>akşam geliyor musun</text><text placement="attribution">instagram.com</text>'));
  add('kendim', toast('<text>Timur</text><text>kendi bildirimim</text>'));
  add('spotify', toast('<text>Şimdi çalıyor</text><text>şarkı</text>'));
  add('discord', '<tile/>', 'tile');
  add('discord', toast('<text>Teknofest #genel</text><text>Can: rapor 17:00\'de teslim</text>')); // ayni bildirim guncellendi
  assert.equal(n.poll(), 2);
  assert.equal(heard[0].source, 'bildirim');
  assert.match(heard[0].text, /^Bildirim — Discord: Teknofest #genel: Can: rapor/);
  assert.match(heard[1].text, /Chrome \(instagram\.com\): Zeynep: akşam geliyor musun/);
  assert.equal(n.poll(), 0, 'ikinci bakışta tekrar duyulmaz');
  assert.equal(store.get('bildirim_son_id'), 7);
  assert.equal(statuses.at(-1).ok, true);

  // Windows veritabanini sifirlarsa: imleç geri alınır, sel olmaz
  db.exec('DELETE FROM Notification');
  add('discord', toast('<text>yeni</text>'));
  n.stop();
  store.set('bildirim_son_id', 99);
  assert.equal(n.poll(), 0);
  assert.equal(store.get('bildirim_son_id'), 8);
  n.stop();
  db.close();
});

test('bildirim duyusu: veritabanı yoksa durum hata, çökmez', () => {
  const store = openDb(':memory:');
  const statuses = [];
  const n = new WindowsNotifications({ bus: new Bus(store), store, file: path.join(os.tmpdir(), 'yok-boyle-bir-sey.db'), onStatus: (s) => statuses.push(s) });
  n.start();
  assert.equal(statuses[0].ok, false);
  n.stop();
});

test('ayarlar: bildirimler varsayılan kapalı; atlanacak uygulamalar virgülle', () => {
  const s = new Settings({ secure: false, env: {} });
  assert.equal(s.get().notifications.enabled, false);
  s.update({ notifications: { enabled: 1, skipApps: 'Spotify, Steam,,' } });
  assert.deepEqual(s.get().notifications, { enabled: true, skipApps: ['Spotify', 'Steam'] });
});

test('bildirim duyusu: tek tek bildirim elenebilir (engelli WhatsApp sohbeti)', () => {
  const { file, db, add, toast } = fakeDb();
  const store = openDb(':memory:');
  const bus = new Bus(store);
  const heard = [];
  bus.on('event', (e) => heard.push(e));
  const n = new WindowsNotifications({ bus, store, file, skipNote: (x) => x.uygulama === 'WhatsApp' && x.baslik === 'Proje Grubu' });
  n.poll();
  add('whatsapp', toast('<text>Proje Grubu</text><text>Can: gizli</text>'));
  add('whatsapp', toast('<text>Zeynep</text><text>naber</text>'));
  assert.equal(n.poll(), 1);
  assert.match(heard[0].text, /WhatsApp: Zeynep/);
  n.stop();
  db.close();
});

test('ayarlar: engelli WhatsApp sohbetleri kimlik+ad olarak saklanır', () => {
  const s = new Settings({ secure: false, env: {} });
  assert.deepEqual(s.get().whatsapp.blocked, []);
  s.update({ 'whatsapp.blocked': [{ id: 'g@g.us', name: 'Proje' }, { name: 'Kimliksiz Kişi' }] });
  const beklenen = [{ id: 'g@g.us', name: 'Proje' }, { id: '', name: 'Kimliksiz Kişi' }];
  assert.deepEqual(s.get().whatsapp.blocked, beklenen, 'B44: adla engellenen sessizce atılmaz');
  assert.throws(() => s.update({ 'whatsapp.blocked': [{ name: ' ' }] }), /en az 2 harf/);
  assert.deepEqual(s.get().whatsapp.blocked, beklenen);
});
