// 2026-12-23 genel kontrol duzeltmeleri: adla engel, gunluk yedek, hatirlatma kaybi, bildirim gurultusu, misafir sizintisi.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { openDb } from '../src/core/db.js';
import { createApp } from '../src/app.js';
import { gunlukYedek, yedekleriYenile } from '../src/core/yedek.js';
import { bankaKontrolu, iceriksizHaber } from '../src/mind/gurultu.js';
import { yabanciSuz } from '../src/mind/misafir.js';
import { yokkenOzeti } from '../src/mind/yokken.js';
import { Mind } from '../src/mind/index.js';
import { Gate } from '../src/hands/gate.js';
import { tools } from '../src/hands/tools.js';

const gecici = () => fs.mkdtempSync(path.join(os.tmpdir(), 'sen-kontrol-'));
const arac = (ad) => tools.find((t) => t.name === ad);
const GUNDUZ = Date.parse('2026-12-08T12:00:00+03:00');

test('B44: yalniz adla engellenen kisinin olayi kapidan gecmez; engel adla kalkar, baskasininki kalir', async () => {
  const dir = gecici();
  const app = await createApp({ dataDir: dir, env: {}, web: false });
  try {
    assert.deepEqual(app.whatsappBlock({ id: '', name: 'Deneme Kişi', on: true }).blocked, [{ id: '', name: 'Deneme Kişi' }]);
    app.whatsappBlock({ id: '', name: 'Öteki Kişi', on: true });
    const gecer = (kimden) => app.gate.services.kapi.gecer({ source: 'whatsapp', data: { kimden } });
    assert.equal(gecer('Deneme Kişi'), false);
    assert.equal(gecer('Başka Biri'), true);
    // Panelde ayni kisinin sohbet satirindan (kimlikle) kapatmak da adli kaydi kaldirir
    assert.deepEqual(app.whatsappBlock({ id: '1@c.us', name: 'Deneme Kişi', on: false }).blocked, [{ id: '', name: 'Öteki Kişi' }]);
    assert.equal(gecer('Deneme Kişi'), true);
    assert.throws(() => app.whatsappBlock({ id: '', name: '', on: true }), /en az 2 harf/);
  } finally { await app.stop?.(); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); }
});

test('gunluk yedek: gunde bir, acilabilir, son 7 gun; unutunca eskiler gider; baska dosyaya dokunmaz', () => {
  const dir = gecici();
  const store = openDb(path.join(dir, 'seneschal.db'));
  try {
    store.remember({ kind: 'gercek', subject: 'x', text: 'yedekteki anı' });
    const t0 = GUNDUZ;
    const ilk = gunlukYedek(store, dir, t0);
    assert.equal(path.basename(ilk), 'seneschal-2026-12-08.db');
    assert.equal(gunlukYedek(store, dir, t0 + 3600e3), null, 'ayni gun ikinci kez almaz');
    const y = new DatabaseSync(ilk, { readOnly: true });
    assert.equal(y.prepare('SELECT text FROM memories').get().text, 'yedekteki anı');
    assert.equal(y.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
    y.close();
    const klasor = path.dirname(ilk);
    fs.writeFileSync(path.join(klasor, 'benim.txt'), 'x');
    for (let g = 1; g <= 9; g++) gunlukYedek(store, dir, t0 + g * 86400e3);
    const dbler = () => fs.readdirSync(klasor).filter((f) => f.endsWith('.db')).sort();
    assert.equal(dbler().length, 7);
    assert.equal(dbler().at(-1), 'seneschal-2026-12-17.db');
    store.now = () => t0 + 9 * 86400e3;
    store.forget(1);
    yedekleriYenile(store, dir);
    assert.deepEqual(dbler(), ['seneschal-2026-12-17.db']);
    const z = new DatabaseSync(path.join(klasor, dbler()[0]), { readOnly: true });
    assert.equal(z.prepare('SELECT COUNT(*) AS n FROM memories').get().n, 0);
    z.close();
    assert.ok(fs.existsSync(path.join(klasor, 'benim.txt')));
  } finally { store.db.close(); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); }
});

test('hatirlatma: hic yazilamazsa yeniden denenir; yazildiktan sonraki hata ikinci kez gondermez', async () => {
  const store = openDb(':memory:');
  store.now = () => GUNDUZ;
  store.addIntention({ due: GUNDUZ - 1000, text: 'a', sahibine: 'İlacını al.' });
  store.addIntention({ due: GUNDUZ - 1000, text: 'b', sahibine: 'Suyu kapat.', tekrar: 'gunluk' });
  const m = { store, say: async () => { throw new Error('kanal yok'); } };
  await Mind.prototype.hatirlaticilar.call(m);
  assert.equal(store.dueReminders(GUNDUZ).length, 2, 'ikisi de sirada kalir');
  m.say = async (t) => { store.addMessage({ role: 'seneschal', text: t }); throw new Error('sonradan'); };
  await Mind.prototype.hatirlaticilar.call(m);
  assert.equal(store.dueReminders(GUNDUZ).length, 0);
});

test('B58: siradan harcama/havale kendiliginden gundeme, nota ve takibe girmez; sahibi isterse ve supheliyse girer', async () => {
  assert.ok(bankaKontrolu('Bankadaki 1.250 TL akaryakıt ve 412,50 TL market işlemleri hâlâ doğrulanmayı bekliyor.'));
  assert.ok(bankaKontrolu('Market harcamasını doğrula'));
  for (const t of ['Şüpheli harcamayı bankayla kontrol et', 'Beklenen havaleyi kontrol et', 'Fizik ödevini kontrol et', 'Harcama raporunu gönder']) assert.ok(!bankaKontrolu(t), t);
  const store = openDb(':memory:');
  store.now = () => GUNDUZ;
  const gundem = arac('gundem_ekle');
  assert.match(gundem.run({ baslik: 'Market harcamasını doğrula' }, { store, trigger: 'olay' }), /Açmadın/);
  assert.match(gundem.run({ baslik: 'Market harcamasını doğrula' }, { store, trigger: 'sahip' }), /eklendi/);
  assert.match(arac('kendime_not').run({ ne_zaman: '+2h', dusunce: 'Havaleyi doğrulamasını hatırlat' }, { store, trigger: 'olay' }), /Kurulmadı/);
  const giden = [];
  const say = async (t) => { giden.push(t); return {}; };
  const gate = new Gate({ store, say });
  const soyle = (mesaj, event) => arac('sahibine_soyle').run({ mesaj }, { say, gate, store, trigger: 'olay', event });
  const metin = 'Bankadan 412,50 TL market harcaması görünüyor; sana ait değilse uygulamadan kontrol et.';
  assert.match(await soyle(metin, { id: 1, source: 'ritim', kind: 'donus' }), /Söylenmedi/);
  assert.equal(giden.length, 0);
  await soyle(metin, { id: 2, source: 'bildirim', kind: 'bildirim', text: 'Banka: 412,50 TL market harcaması' });
  assert.equal(giden.length, 1, 'yeni banka bildirimi ilk kez soylenir');
});

test('B56: iceriksiz haber gitmez; donus ozeti sayi yerine notu verir, soylenen olayi tekrar saymaz', async () => {
  for (const t of ['Sen yokken WhatsApp’ta önemli bir mesaj geldi; uygun olduğunda bakarız.', 'Sen yokken önemli bir bildirim geldi; ayrıntısı bende görünmüyor, kontrol etmen iyi olur.']) assert.ok(iceriksizHaber(t), t);
  for (const t of ['Sen yokken Derya’dan önemli bir mesaj geldi: toplantı ertelendi.', 'Danışmandan önemli bir e-posta geldi, teslim 14:00’e alındı.', 'Bugün önemli bir sınavın var.']) assert.ok(!iceriksizHaber(t), t);
  const store = openDb(':memory:');
  store.now = () => GUNDUZ;
  const ekle = (text, why) => { const e = store.addEvent({ source: 'whatsapp', kind: 'mesaj', text, ts: GUNDUZ - 3600e3 }); store.markEvent(e.id, { status: 'dusunuldu', salience: 8, why }); return e.id; };
  const a = ekle('ham metin bir', 'Toplantı ertelenmiş');
  assert.match(yokkenOzeti(store, GUNDUZ - 2 * 3600e3), /notun: "Toplantı ertelenmiş"/);
  assert.doesNotMatch(yokkenOzeti(store, GUNDUZ - 2 * 3600e3), /ham metin/, 'dis icerik ozete girmez');
  const m = store.addMessage({ role: 'seneschal', text: 'Toplantın ertelendi.', urgency: 'normal', channel: 'mesaj' });
  store.setMessageMeta(m.id, { olay: { id: a } });
  assert.doesNotMatch(yokkenOzeti(store, GUNDUZ - 2 * 3600e3), /önemli gördüğün/);
});

test('B61: yabanciya durum bilgisi gitmez; ret ve soru cumleleri kalir', () => {
  assert.equal(yabanciSuz('Merhaba! Şu an meşgul. Notunu iletebilirim.'), 'Merhaba! Notunu iletebilirim.');
  assert.equal(yabanciSuz('Bugün takviminde bir şey yok.'), 'Bu konuda bilgi veremem; istersen notunu iletirim.');
  assert.equal(yabanciSuz('He is busy right now.'), "I can't share that, but I can pass on a message.");
  for (const t of ['Şu an ne yaptığını paylaşamam.', 'Takvimi hakkında bilgi veremem.', 'Bugün müsait misiniz?', 'Merhaba, notunuzu ilettim.']) assert.equal(yabanciSuz(t), t);
});
