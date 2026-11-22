import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { Bus } from '../src/core/bus.js';
import { Gate } from '../src/hands/gate.js';
import { createSay } from '../src/channels/index.js';
import { Ulasma } from '../src/channels/ulasma.js';
import * as K from '../src/mind/bildirim-karnesi.js';
import { situation } from '../src/mind/context.js';
import { setAyarKaynagi } from '../src/core/ayar.js';
import { DEFAULTS } from '../src/core/settings.js';

afterEach(() => setAyarKaynagi(null));

function kur() {
  const s = JSON.parse(JSON.stringify(DEFAULTS));
  s.bildirim.sessizBas = '00:00'; s.bildirim.sessizBit = '00:00';
  setAyarKaynagi(() => s);
  const store = openDb(':memory:');
  let t = Date.parse('2026-11-22T12:00:00Z');
  store.now = () => t;
  const bus = new Bus(store);
  const tg = [];
  let u = null;
  const say = createSay({ store, bus, telegram: { send: async (text, o) => { tg.push({ text, o }); } }, notify: async () => {}, ulasma: () => u });
  const gate = new Gate({ store, say });
  u = new Ulasma({ ref: { store }, gate, telegram: () => null });
  return { store, bus, gate, say, tg, u, ileri: (ms) => { t += ms; } };
}
const son = (store) => store.recentMessagesAll(1)[0];

test('bildirim karnesi: olay yüzünden giden bildirim kaynağını taşır; Telegram\'da tepki düğmeleri olur', async () => {
  const { store, bus, gate, tg } = kur();
  const ev = bus.publish({ source: 'whatsapp', kind: 'mesaj', text: 'Kargo: paketiniz yolda' });
  await gate.execute('sahibine_soyle', { mesaj: 'Kargon yolda', aciliyet: 'normal' }, { trigger: 'olay', event: ev });
  const m = son(store);
  assert.deepEqual(m.meta.olay, { id: ev.id, source: 'whatsapp', kind: 'mesaj' });
  assert.deepEqual(tg[0].o.buttons, [[{ text: '👍 İşe yaradı', callback_data: `b:iyi:${m.id}` }, { text: 'Gereksiz', callback_data: `b:gereksiz:${m.id}` }]]);
});

test('bildirim karnesi: sahibine cevapta kaynak yazılmaz, tepki düğmesi olmaz; izin sorusunda da olmaz', async () => {
  const { store, gate, say, tg } = kur();
  await gate.execute('sahibine_soyle', { mesaj: 'cevap', aciliyet: 'normal' }, { trigger: 'sahip', event: { id: 1, source: 'web' } });
  assert.equal(son(store).meta?.olay, undefined);
  await say('Komut çalıştırayım mı?', { urgency: 'normal', kind: 'onay', actionId: 5 });
  assert.equal(tg.at(-1).o.buttons[0][0].callback_data, 'k:evet:5');
  await say('cevabım', { urgency: 'cevap', channel: 'telegram' });
  assert.throws(() => K.kaydet(store, son(store).id, 'gereksiz'), /kendiliğinden/);
});

test('bildirim karnesi: tepkiler sayılır, kaynağa göre ayrılır, bağlama girer', async () => {
  const { store, bus, gate } = kur();
  const gonder = async (source, mesaj) => {
    const ev = bus.publish({ source, kind: 'x', text: mesaj });
    await gate.execute('sahibine_soyle', { mesaj, aciliyet: 'normal' }, { trigger: 'olay', event: ev });
    return son(store).id;
  };
  K.kaydet(store, await gonder('whatsapp', 'Grupta yeni mesaj var'), 'gereksiz');
  K.kaydet(store, await gonder('whatsapp', 'Grupta 3 yeni mesaj'), 'gereksiz');
  K.kaydet(store, await gonder('eposta', 'Vize yeri değişti: A105'), 'iyi');
  const k = K.karne(store);
  assert.equal(k.iyi, 1);
  assert.equal(k.gereksiz, 2);
  assert.deepEqual(k.kaynak.whatsapp, { iyi: 0, gereksiz: 2 });
  const t = situation(store);
  assert.match(t, /Kendiliğinden bildirimlerine sahibinin tepkileri \(son 30 gün\): 1 işe yaradı, 2 gereksiz\. Kaynağa göre: WhatsApp: 0 işe yaradı, 2 gereksiz; e-posta: 1 işe yaradı, 0 gereksiz\./);
  assert.match(t, /Gereksiz bulduğu son bildirimler[\s\S]*\(WhatsApp\) "Grupta 3 yeni mesaj"/);
  assert.match(t, /İşine yarayan son bildirimler[\s\S]*Vize yeri değişti/);
});

test('bildirim karnesi: tepki yoksa bağlamda bölüm yok; fikir değişirse son tepki geçerli', async () => {
  const { store, say } = kur();
  assert.equal(K.karneMetni(store), '');
  await say('Bir şey', { urgency: 'normal' });
  const id = son(store).id;
  K.kaydet(store, id, 'gereksiz');
  K.kaydet(store, id, 'iyi');
  assert.deepEqual([K.karne(store).iyi, K.karne(store).gereksiz], [1, 0]);
  assert.throws(() => K.kaydet(store, id, 'belki'), /Tepki/);
});

test('bildirim karnesi: acil mesaja tepki ulaşma zincirini de kapatır (app.mesajTepki ile aynı yol)', async () => {
  const { store, say, u } = kur();
  await say('Acil durum', { urgency: 'acil' });
  const m = son(store);
  assert.equal(u.acik().length, 1);
  const r = K.kaydet(store, m.id, 'gereksiz');
  assert.equal(r.ulasma, m.meta.ulasma);
  u.gordum(r.ulasma, 'tepki');
  assert.equal(u.acik().length, 0);
});

test('bildirim karnesi: 30 günden eski tepkiler sayılmaz', async () => {
  const { store, say, ileri } = kur();
  await say('eski', { urgency: 'normal' });
  K.kaydet(store, son(store).id, 'gereksiz');
  ileri(31 * 86400e3);
  assert.equal(K.karne(store).gereksiz, 0);
});

test('bildirim karnesi: gece yansıtması karneleri görür (tekrar eden kalıbı kalıcı tercihe çevirsin diye)', async () => {
  const { store, bus, gate } = kur();
  for (const m of ['Grupta yeni mesaj', 'Grupta 5 mesaj', 'Grupta yine mesaj']) {
    const ev = bus.publish({ source: 'whatsapp', kind: 'mesaj', text: m });
    await gate.execute('sahibine_soyle', { mesaj: m, aciliyet: 'normal' }, { trigger: 'olay', event: ev });
    K.kaydet(store, son(store).id, 'gereksiz');
  }
  const { reflect } = await import('../src/mind/reflect.js');
  let goren = '';
  const fake = { name: 'sahte', async chat({ system, messages }) { goren = `${system}\n${messages[0].content}`; return { content: 'özet', toolCalls: [] }; } };
  await reflect({ llm: fake, store, gate });
  assert.match(goren, /0 işe yaradı, 3 gereksiz/);
  assert.match(goren, /en az 3 "gereksiz"\/"hayır" görüyorsan bunu kalıcı bir tercih olarak hatirla ile yaz/);
});
