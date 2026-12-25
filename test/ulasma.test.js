import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { Bus } from '../src/core/bus.js';
import { Gate } from '../src/hands/gate.js';
import { createSay } from '../src/channels/index.js';
import { Ulasma, adimlar, ilgi } from '../src/channels/ulasma.js';
import { setAyarKaynagi } from '../src/core/ayar.js';
import { DEFAULTS } from '../src/core/settings.js';

const DK = 60e3;
const ayarla = (ulasma = {}, extra = {}) => {
  const s = JSON.parse(JSON.stringify(DEFAULTS));
  Object.assign(s.ulasma, ulasma);
  Object.assign(s.bildirim, { sessizBas: '00:00', sessizBit: '00:00' }, extra.bildirim || {});
  setAyarKaynagi(() => s);
  return s;
};
afterEach(() => setAyarKaynagi(null));

function kur({ ulasma = {}, telegramBagli = true } = {}) {
  ayarla(ulasma);
  const store = openDb(':memory:');
  let t = Date.parse('2026-11-22T12:00:00Z');
  store.now = () => t;
  store.set('kimlik', { ad: 'Asaf', dogum: t, sahip: { ad: 'Efe' } });
  const bus = new Bus(store);
  const ref = { store };
  const tg = []; const ses = []; const bildirim = [];
  const telegram = telegramBagli ? { send: async (text, o) => { tg.push({ text, o }); } } : null;
  let u = null;
  const say = createSay({ ref, bus, telegram, notify: async (...a) => { bildirim.push(a); }, speak: async () => {}, ulasma: () => u });
  const gate = new Gate({ store, say });
  u = new Ulasma({ ref, gate, speak: async (m) => { ses.push(m); }, telegram: () => telegram });
  return { store, gate, say, u, tg, ses, bildirim, ileri: (ms) => { t += ms; } };
}

test('ulaşma: acil mesaj zincir başlatır, Telegram mesajında Gördüm düğmesi olur', async () => {
  const { store, say, u, tg } = kur();
  await say('Annen acil arıyor', { urgency: 'acil' });
  const z = u.acik();
  assert.equal(z.length, 1);
  assert.equal(tg.length, 1);
  assert.match(tg[0].text, /^🚨 Annen acil arıyor/);
  assert.equal(tg[0].o.buttons[0][0].callback_data, `u:gordum:${z[0].id}`);
  const m = store.recentMessagesAll(1)[0];
  assert.equal(m.meta.ulasma, z[0].id);
});

test('ulaşma: normal ve sessiz mesaj zincir başlatmaz; sahibi az önce yazdıysa da başlamaz', async () => {
  const { store, say, u } = kur();
  await say('bilgi', { urgency: 'normal' });
  await say('not', { urgency: 'sessiz' });
  assert.equal(u.acik().length, 0);
  store.addMessage({ role: 'sahip', text: 'naber' });
  await say('acil ama konuşuyoruz', { urgency: 'acil' });
  assert.equal(u.acik().length, 0);
});

test('ulaşma: sırayla, sıçramadan: önce Telegram, sonra sesli; içerik sesli söylenmez', async () => {
  const { say, u, tg, ses, ileri } = kur();
  await say('Baban hastanede, gizli bilgi', { urgency: 'acil' });
  ileri(4 * DK); assert.deepEqual(await u.tick(), []);
  ileri(1 * DK);
  const r1 = await u.tick();
  assert.equal(r1.length, 1); assert.equal(r1[0].ad, 'telegram');
  assert.equal(tg.length, 2);
  assert.match(tg[1].text, /hâlâ görmedin/);
  assert.equal(ses.length, 0, 'aynı tikte ikinci adım atılmaz');
  ileri(10 * DK);
  const r2 = await u.tick();
  assert.equal(r2[0].ad, 'ses');
  assert.equal(ses.length, 1);
  assert.match(ses[0], /^Efe, sana acil bir şey yazdım/);
  assert.doesNotMatch(ses[0], /hastane|gizli/);
  // kişi kurulu değil: zincir biter
  assert.equal(u.acik().length, 0);
  assert.equal(u.hepsi().at(-1).durum, 'ulasilamadi');
});

test('ulaşma: sahibi herhangi bir kanaldan yazınca zincir kapanır, adım atılmaz', async () => {
  const { store, say, u, tg, ileri } = kur();
  await say('acil', { urgency: 'acil' });
  ileri(2 * DK);
  store.addMessage({ role: 'sahip', text: 'gördüm', channel: 'telegram' });
  ileri(10 * DK);
  assert.deepEqual(await u.tick(), []);
  assert.equal(tg.length, 1);
  assert.equal(u.hepsi()[0].durum, 'goruldu');
  assert.equal(u.hepsi()[0].kaynak, 'mesaj');
});

test('ulaşma: Gördüm (düğme) zinciri kapatır', async () => {
  const { say, u, ileri, tg } = kur();
  await say('acil', { urgency: 'acil' });
  const id = u.acik()[0].id;
  assert.equal(u.gordum(id, 'telegram'), 1);
  ileri(30 * DK);
  await u.tick();
  assert.equal(tg.length, 1);
  assert.equal(u.gordum(id), 0, 'ikinci kez kapanmaz');
});

test('ulaşma: sus açıkken bekler (tehlike alarmı hariç), sus kalkınca kaldığı yerden', async () => {
  const { say, u, gate, tg, ileri } = kur();
  await say('acil', { urgency: 'acil' });
  await say('Duman alarmı', { urgency: 'acil', zorunlu: true });
  gate.setMuted(true);
  ileri(6 * DK);
  const r = await u.tick();
  assert.equal(r.length, 1, 'yalnız tehlike alarmı ilerler');
  assert.match(tg.at(-1).text, /Duman/);
  gate.setMuted(false);
  const r2 = await u.tick();
  assert.equal(r2.length, 1);
  assert.equal(r2[0].ad, 'telegram');
});

test('ulaşma: aynı metin ikinci zincir açmaz; en fazla 3 açık zincir', async () => {
  const { say, u } = kur();
  await say('aynı', { urgency: 'acil' });
  await say('aynı', { urgency: 'acil' });
  assert.equal(u.acik().length, 1);
  for (const t of ['b', 'c', 'd']) await say(t, { urgency: 'acil' });
  assert.equal(u.acik().length, 3);
  assert.equal(u.hepsi()[0].durum, 'birakildi');
});

test('ulaşma: kapalıysa ya da adım yoksa zincir yok', async () => {
  let k = kur({ ulasma: { acik: false } });
  await k.say('acil', { urgency: 'acil' });
  assert.equal(k.u.acik().length, 0);
  k = kur({ ulasma: { telegramDk: 0, sesDk: 0 } });
  await k.say('acil', { urgency: 'acil' });
  assert.equal(k.u.acik().length, 0);
});

test('ulaşma: Telegram bağlı değilse o adım atlanır, zincir sonraki adıma geçer', async () => {
  const { say, u, ses, ileri } = kur({ telegramBagli: false });
  await say('acil', { urgency: 'acil' });
  ileri(5 * DK);
  const r = await u.tick();
  assert.match(r[0].sonuc, /atlandı/);
  ileri(10 * DK);
  await u.tick();
  assert.equal(ses.length, 1);
});

// Efe'nin kararı (Persona 17): sahibin önceden seçtiği kişiye, diğer yollar denendikten sonra sabit "ulaşamıyorum" mesajı
// onaysız gider; ulaşılamayan sahibine "yazayım mı?" diye sorulmaz. Modelin aynı kişiye yazması yine yetki kapısından geçer.
test('ulaşma: son çare kişiye sabit mesaj onaysız gider, içerik gitmez; model aynı kişiye yazarsa gölgede kalır', async () => {
  const { store, gate, say, u, ileri } = kur({ ulasma: { kisi: 'Annem', kisiDk: 20 } });
  const giden = [];
  gate.services = { ...(gate.services || {}), whatsapp: { state: { ok: true }, send: async (kisi, mesaj) => { giden.push({ kisi, mesaj }); return 'gönderildi'; } } };
  await say('Gizli acil içerik', { urgency: 'acil' });
  ileri(5 * DK); await u.tick();
  ileri(10 * DK); await u.tick();
  ileri(5 * DK);
  const r = await u.tick();
  assert.equal(r[0].ad, 'kisi');
  assert.equal(giden.length, 1);
  assert.equal(giden[0].kisi, 'Annem');
  assert.doesNotMatch(giden[0].mesaj, /Gizli/);
  assert.match(giden[0].mesaj, /Asaf, Efe'nin asistanı/);
  assert.equal(store.recentActions(5).find((x) => x.tool === 'baskasina_mesaj').status, 'yapildi');
  assert.equal(u.acik().length, 0);
  const m = await gate.execute('baskasina_mesaj', { kisi: 'Annem', mesaj: 'Efe iyi değil', neden: 'test' }, { trigger: 'olay' });
  assert.match(m.text, /GÖLGE/);
  const b = await gate.execute('baskasina_mesaj', { kisi: 'Can', mesaj: 'ulaşamıyorum', neden: 'test' }, { trigger: 'ulasma' });
  assert.match(b.text, /GÖLGE/, 'seçilmemiş kişiye zincir de onaysız yazamaz');
  assert.equal(giden.length, 1);
});

test('ulaşma: kişi acil servis olamaz (asla kademesi)', async () => {
  const { store, say, u, ileri } = kur({ ulasma: { kisi: '112', telegramDk: 0, sesDk: 0, kisiDk: 10 } });
  await say('acil', { urgency: 'acil' });
  ileri(10 * DK);
  const r = await u.tick();
  assert.match(r[0].sonuc, /ENGELLENDİ/);
  assert.equal(store.recentActions(5).find((x) => x.tool === 'baskasina_mesaj').status, 'engellendi');
});

test('ulaşma: adımlar ayardan, dakikaya göre sıralı', () => {
  ayarla({ telegramDk: 20, sesDk: 3, kisi: 'Can', kisiDk: 60 });
  assert.deepEqual(adimlar().map((a) => a.ad), ['ses', 'telegram', 'kisi']);
});

test('ilgi eki', () => {
  assert.equal(ilgi('Efe'), "Efe'nin");
  assert.equal(ilgi('Can'), "Can'ın");
  assert.equal(ilgi('Umut'), "Umut'un");
  assert.equal(ilgi('Gül'), "Gül'ün");
});

test('ulaşma: tikler üst üste binmez; adım beklenirken "Gördüm" denirse zincir yeniden açılmaz', async () => {
  ayarla();
  const store = openDb(':memory:');
  let t = Date.parse('2026-11-22T12:00:00Z');
  store.now = () => t;
  let bitir;
  const gonderiler = [];
  const telegram = { send: (text) => { gonderiler.push(text); return new Promise((r) => { bitir = r; }); } };
  const u = new Ulasma({ ref: { store }, gate: null, telegram: () => telegram });
  const id = u.baslat({ metin: 'acil' });
  t += 5 * DK;
  const ilk = u.tick();
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(await u.tick(), [], 'ikinci tik bekler');
  u.gordum(id, 'telegram'); // Telegram gonderimi surerken sahibi gordu
  bitir();
  const r = await ilk;
  assert.equal(r[0].ad, 'telegram');
  assert.equal(gonderiler.length, 1);
  assert.equal(u.hepsi()[0].durum, 'goruldu', 'kapanan zincir eski listeyle yeniden açılmadı');
  assert.equal(u.acik().length, 0);
});

test('haber yok: kapalıyken hiçbir şey; açıkken uzun sessizlikte bir kez sorar', () => {
  const { store, u, ileri } = kur();
  ileri(100 * 3600e3);
  assert.equal(u.habersiz(), null, 'varsayılan kapalı');
  ayarla({ habersizSaat: 24 });
  const t0 = store.now();
  store.set('son_etkinlik', t0);
  ileri(23 * 3600e3);
  assert.equal(u.habersiz(), null);
  ileri(2 * 3600e3);
  assert.match(u.habersiz(), /^25 saattir senden haber yok\. İyi misin\?$/);
  ileri(3600e3);
  assert.equal(u.habersiz(), null, 'aynı sessizlik için ikinci kez sormaz');
  // Sahibi döndü (klavye), sonra yine kayboldu: yeni sessizlik, yeni soru
  store.set('son_etkinlik', store.now());
  ileri(25 * 3600e3);
  assert.match(u.habersiz(), /saattir senden haber yok/);
});

test('haber yok: mesaj, düğme ve açılış da işaret sayılır', () => {
  const { store, u, ileri } = kur({ ulasma: { habersizSaat: 10 } });
  ileri(11 * 3600e3);
  assert.equal(u.habersiz({ baslangic: store.now() - 3600e3 }), null, 'Seneschal 1 saat önce açıldı: sayaç oradan');
  store.addMessage({ role: 'sahip', text: 'naber' });
  ileri(9 * 3600e3);
  assert.equal(u.habersiz(), null);
  u.isaret();
  ileri(9 * 3600e3);
  assert.equal(u.habersiz(), null);
  ileri(2 * 3600e3);
  assert.ok(u.habersiz());
});

test('Ulasma metinleri Ingilizce sahibe Ingilizce', async () => {
  const { setAyarKaynagi } = await import('../src/core/ayar.js');
  setAyarKaynagi(() => ({ genel: { dil: 'en' }, ulasma: { habersizSaat: 24 } }));
  try {
    const depo = { get: (k, d) => d, set() {}, now: () => 26 * 3600e3, db: { prepare: () => ({ get: () => ({ t: 3600e3 }) }) } };
    const u = new Ulasma({ ref: { store: depo }, gate: {} });
    assert.equal(u.habersiz(), "I haven't heard from you for 25 hours. Are you okay?");
  } finally { setAyarKaynagi(null); }
});

test('ulaşma: bilgisayar uyuduysa o süre sayılmaz; uyanınca adımlar art arda atılmaz, "iyi misin" sorulmaz', async () => {
  const { say, u, tg, ses, ileri } = kur({ ulasma: { kisi: 'Annem', habersizSaat: 10 } });
  const calis = async (dk) => { const o = []; for (let i = 0; i < dk; i++) { ileri(DK); u.canli(); o.push(...(await u.tick()).map((x) => x.ad)); } return o; };
  u.canli();
  await say('Bodrumu su basıyor', { urgency: 'acil' });
  await calis(2);
  const once = tg.length;
  ileri(13 * 3600e3);
  u.canli();
  assert.equal(u.habersiz(), null);
  assert.deepEqual((await u.tick()).map((x) => x.ad), []);
  assert.deepEqual(await calis(1), []);
  assert.equal(tg.length, once);
  // Uyanık geçen süre dolunca sırayla devam eder
  const plan = adimlar();
  const o = await calis(plan.at(-1).dk + 1);
  assert.deepEqual(o, plan.map((x) => x.ad));
  assert.equal(ses.length, 1);
});
