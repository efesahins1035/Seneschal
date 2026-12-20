// Uc aylik simulasyon (Persona 11, 12, 13) bulgularinin kod duzeyindeki duzeltmeleri.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { Bus } from '../src/core/bus.js';
import { seedMemory } from '../src/memory/index.js';
import { Gate } from '../src/hands/gate.js';
import { Mind } from '../src/mind/index.js';
import { tools, BELIRSIZ_SAAT } from '../src/hands/tools.js';
import { nameSelf } from '../src/core/identity.js';

const arac = (ad) => tools.find((x) => x.name === ad);
const GUNDUZ = Date.parse('2027-05-29T10:30:00+03:00');
const kur = (simdi = GUNDUZ) => {
  const store = openDb(':memory:');
  store.now = () => simdi;
  const said = [];
  const say = async (t, o = {}) => { said.push({ t, ...o }); store.addMessage({ role: 'seneschal', text: t, urgency: o.urgency }); return {}; };
  const gate = new Gate({ store, say });
  return { store, gate, said, say };
};

test('zorunlu girdisi bos cagri sahibine izin sorusu olmaz (bos komut)', async () => {
  const { gate, said, store } = kur();
  const r = await gate.execute('komut_calistir', { ne_zaman: '2027-05-15T10:00', dusunce: 'teyit' }, { trigger: 'olay', event: { id: 1, source: 'ritim' } });
  assert.equal(r.ok, false);
  assert.match(r.text, /Eksik girdi: komut/);
  assert.equal(said.length, 0, 'izin sorusu gitmedi');
  assert.equal(store.db.prepare('SELECT COUNT(*) AS n FROM actions').get().n, 0);
});

test('arka plan tarihi gelmemis gundem maddesini iptal edemez; sahibi ya da gelen haber edebilir', async () => {
  const { store } = kur();
  const g = arac('gundem_guncelle');
  const id = store.addAgenda({ title: 'Tercih danışmanlığı görüşmesi', due: Date.parse('2027-07-01T15:00:00+03:00') });
  assert.match(await g.run({ id, durum: 'iptal' }, { store, trigger: 'olay', event: { source: 'ritim', kind: 'aksam' } }), /İptal etmedin/);
  assert.match(await g.run({ id, durum: 'iptal' }, { store, trigger: 'icsel' }), /İptal etmedin/);
  assert.equal(store.db.prepare('SELECT status FROM agenda WHERE id = ?').get(id).status, 'acik');
  assert.doesNotMatch(await g.run({ id, durum: 'iptal' }, { store, trigger: 'olay', event: { source: 'whatsapp', kind: 'mesaj' } }), /İptal etmedin/);
  assert.equal(store.db.prepare('SELECT status FROM agenda WHERE id = ?').get(id).status, 'iptal');
  const id2 = store.addAgenda({ title: 'Mezuniyet töreni', due: Date.parse('2027-06-25T14:00:00+03:00') });
  assert.doesNotMatch(await g.run({ id: id2, durum: 'iptal' }, { store, trigger: 'sahip' }), /İptal etmedin/);
  // Tarihi gecmis olan kendiliginden kapanabilir
  const id3 = store.addAgenda({ title: 'Eski randevu', due: GUNDUZ - 86400e3 });
  assert.doesNotMatch(await g.run({ id: id3, durum: 'iptal' }, { store, trigger: 'olay', event: { source: 'ritim' } }), /İptal etmedin/);
});

test('kurulu hatirlatma kendiliginden onceden duyurulmaz ve sonradan yoklanmaz', async () => {
  const { store, gate, say, said } = kur(Date.parse('2027-04-28T07:30:00+03:00'));
  await arac('kendime_not').run({ ne_zaman: '2027-04-28T09:00', dusunce: 'anne', sahibine: 'Anneni ara ve ilaçlarını alıp almadığını sor.', tekrar: 'gunluk' }, { store });
  const s = arac('sahibine_soyle');
  const ctx = { say, gate, trigger: 'olay', event: { source: 'ritim', kind: 'gun_basi' } };
  assert.match(await s.run({ mesaj: 'Bugün 09:00’da anneni arayıp ilaçlarını alıp almadığını sorman için hatırlatman var.' }, ctx), /kurulu bir hatırlatma/);
  store.now = () => Date.parse('2027-04-28T14:00:00+03:00');
  assert.match(await s.run({ mesaj: 'Anneni arayıp ilaçlarını sor diye sabahki hatırlatmayı kaçırmışsın; istersen şimdi arayabilirsin.' }, ctx), /kurulu bir hatırlatma/);
  assert.equal(said.length, 0);
  // Baska konu gider; disaridan gelen haber de bu kurala takilmaz
  assert.doesNotMatch(await s.run({ mesaj: 'Kırk mevlidi için camiyle kesin saati netleştirmen gerekiyor, ikram siparişi de bekliyor.' }, ctx), /kurulu/);
  assert.doesNotMatch(await s.run({ mesaj: 'Annen WhatsApp’tan ilaçlarını aldığını ve iyi olduğunu yazdı, aramana gerek kalmadı.' }, { ...ctx, event: { id: 9, source: 'whatsapp', kind: 'mesaj' } }), /kurulu/);
});

test('ayni saate cok benzer metinli ikinci hatirlatma acilmaz; farkli is acilir', async () => {
  const { store } = kur(Date.parse('2027-04-06T20:00:00+03:00'));
  const not = arac('kendime_not');
  await not.run({ ne_zaman: '2027-04-17T09:00', dusunce: 'aşı', sahibine: 'Fındık’ın karma aşısı yarın, 18 Nisan Pazar.' }, { store });
  assert.match(await not.run({ ne_zaman: '2027-04-17T09:00', dusunce: 'aşı', sahibine: 'Yarın Fındık’ın karma aşısı için veteriner randevunu hatırla.' }, { store }), /zaten bir notun var/);
  assert.match(await not.run({ ne_zaman: '2027-04-17T09:00', dusunce: 'ilaç', sahibine: 'Tansiyon ilacını içme saatin.' }, { store }), /Hatırlatma #/);
  assert.equal(store.db.prepare('SELECT COUNT(*) AS n FROM intentions WHERE done = 0').get().n, 2);
  // Persona 18 (2026-12-20): kalip kelimeler ("randevunu unutma") farkli isleri ayni saymaz
  await not.run({ ne_zaman: '2027-04-23T16:00', dusunce: 'doktor', sahibine: 'Doktor randevunu unutma.' }, { store });
  assert.match(await not.run({ ne_zaman: '2027-04-23T16:00', dusunce: 'kuaför', sahibine: 'Kuaför randevunu unutma.' }, { store }), /Hatırlatma #/);
  assert.match(await not.run({ ne_zaman: '2027-04-23T16:00', dusunce: 'kuaför', sahibine: 'Kuaför randevunu unutma!' }, { store }), /zaten bir notun var/);
});

// Persona 18 (2026-12-20): sahibin istedigi hatirlatmada belirsiz saat ve ayni saatte baska hatirlatma dogrulanir
test('hatırlatma: "9da" sabaha kurulunca ve aynı saatte başkası varken sahibine sordurur', async () => {
  const { store } = kur();
  const not = arac('kendime_not');
  store.addMessage({ role: 'sahip', text: 'yarın 9da ılgazı dershaneden almayı hatırlat' });
  assert.match(await not.run({ ne_zaman: '2027-05-30T09:00', dusunce: 'ılgaz', sahibine: 'Ilgaz’ı dershaneden al.' }, { store, trigger: 'sahip' }), /09:00 mı, 21:00 mi/);
  store.addMessage({ role: 'sahip', text: 'yarın akşam 9da çöpü çıkarmayı hatırlat' });
  assert.doesNotMatch(await not.run({ ne_zaman: '2027-05-30T21:00', dusunce: 'çöp', sahibine: 'Çöpü çıkar.' }, { store, trigger: 'sahip' }), /sabah mı/);
  store.addMessage({ role: 'sahip', text: 'cuma 15te doktor randevumu hatırlat' });
  assert.doesNotMatch(await not.run({ ne_zaman: '2027-06-04T15:00', dusunce: 'doktor', sahibine: 'Doktor randevunu unutma.' }, { store, trigger: 'sahip' }), /sor/);
  store.addMessage({ role: 'sahip', text: 'cuma 15te kuaför randevumu hatırlat' });
  const r = await not.run({ ne_zaman: '2027-06-04T15:00', dusunce: 'kuaför', sahibine: 'Kuaför randevunu unutma.' }, { store, trigger: 'sahip' });
  assert.match(r, /Aynı saatte başka hatırlatma da var .*Doktor/);
  assert.doesNotMatch(r, /sabah mı/, '15te belirsiz değil');
  // 18de, 09:00, 19 Nisan gibi yazimlar belirsiz sayilmaz
  for (const t of ['18de spor', 'saat 09:00da', '19 nisanda vize', '11.30da toplantı']) assert.doesNotMatch(t, BELIRSIZ_SAAT, t);
  for (const t of ['9da', 'saat 10da', '11de ara', '7 gibi kaldır']) assert.match(t, BELIRSIZ_SAAT, t);
});

// Kritik olay geri dusme yolu: model olayi kayitla isleyip sustuysa karar metni "acil" gitmez
function zihin(script) {
  const store = openDb(':memory:');
  seedMemory(store);
  nameSelf(store, 'Atlas', 'test');
  const bus = new Bus(store);
  const said = [];
  const say = async (text, opts = {}) => { said.push({ text, ...opts }); store.addMessage({ role: 'seneschal', text, channel: opts.channel || 'x', urgency: opts.urgency }); };
  const gate = new Gate({ store, say });
  const llm = { async chat(req) { const n = script.shift(); if (!n) return { content: 'PAS', toolCalls: [] }; return typeof n === 'function' ? n(req) : { content: '', toolCalls: [], ...n }; } };
  return { store, bus, said, mind: new Mind({ store, bus, llm, gate, say, tickMs: 1e9 }) };
}
const onemli = (req) => { const id = Number(req.messages[0].content.match(/#(\d+) \[/)[1]); return { content: JSON.stringify([{ id, onem: 10, dusun: true, neden: 'resmi' }]) }; };

test('kritik olay kayitla islenip sessiz birakildiysa karar metni acil gitmez; hic islenmediyse gider', async () => {
  const a = zihin([onemli, { toolCalls: [{ id: 'c1', name: 'gundem_ekle', args: { baslik: 'YKS', ne_zaman: '2027-06-19T10:15' } }] }, { content: 'YKS sınav tarihlerini gündemine ekledim.' }]);
  a.bus.publish({ source: 'eposta', kind: 'eposta', text: 'E-posta — ÖSYM: "Sınava Giriş Belgeleri"' });
  await a.mind.tick();
  assert.equal(a.said.filter((s) => s.urgency === 'acil').length, 0, 'gündeme ekleme acil bildirim olmadı');

  const b = zihin([onemli, { content: 'Annen düştüğünü yazmış; hemen aramalı.' }]);
  b.bus.publish({ source: 'whatsapp', kind: 'mesaj', text: 'WhatsApp — Annem: "düştüm kalkamıyorum"' });
  await b.mind.tick();
  assert.equal(b.said.filter((s) => s.urgency === 'acil').length, 1, 'hiçbir şey yapılmadıysa karar metni acil gider');
});
