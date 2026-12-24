// Misafir sohbeti: sahibinden baskasi yazinca kahya gibi konusur; sahibinin bilgisini seviyesi kadar bilir (kodla)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { Bus } from '../src/core/bus.js';
import { nameSelf } from '../src/core/identity.js';
import { Gate } from '../src/hands/gate.js';
import * as misafir from '../src/mind/misafir.js';
import { Discord } from '../src/channels/discord.js';

// Sirali cevap veren sahte model; her cagrinin istegini saklar
function sahteModel(cevaplar) {
  const istekler = [];
  return { istekler, async chat(req) { istekler.push(req); const c = cevaplar.shift() || { content: 'tamam', toolCalls: [] }; return { toolCalls: [], ...c }; } };
}
function kur() {
  const store = openDb(':memory:');
  nameSelf(store, 'Loris', 'test');
  const bus = new Bus(store);
  const olaylar = [];
  bus.on('event', (e, o) => olaylar.push({ ...e, urgent: o?.urgent }));
  return { store, bus, olaylar };
}
const DURUM = () => ({ basinda: true, odak: false, simdi: [{ baslik: 'Fizik dersi', start: 0, end: 1 }], bugun: [{ baslik: 'Fizik dersi', start: Date.UTC(2026, 0, 1, 9), end: Date.UTC(2026, 0, 1, 11) }] });

test('misafir: yabanci sahibin hakkinda hicbir sey gormez; seviye yukselince yalniz izin verilen kadar', async () => {
  const { store, bus } = kur();
  store.set('hafiza_test', 'gizli');
  const llm = sahteModel([{ content: 'Merhaba, kim olduğunuzu söyler misiniz?' }, { content: 'Şu an meşgul.' }, { content: 'Dersi var.' }]);
  let r = await misafirTuru(llm, store, bus, 'Ece', 'Efe nerede?');
  assert.equal(r.cevap, 'Merhaba, kim olduğunuzu söyler misiniz?');
  assert.equal(r.yeni, true);
  const s1 = llm.istekler[0].system;
  assert.match(s1, /hiçbir bilgi yok/);
  assert.doesNotMatch(s1, /Fizik|meşgul/);
  assert.deepEqual(llm.istekler[0].tools.map((t) => t.name), ['sahibine_ilet'], 'misafirin tek araci');

  const k = misafir.anahtar('discord', '42');
  misafir.seviyeVer(store, k, 'tanidik');
  r = await misafirTuru(llm, store, bus, 'Ece', 'Müsait mi?');
  assert.equal(r.yeni, false);
  assert.match(llm.istekler[1].system, /Şu an meşgul/);
  assert.match(llm.istekler[1].system, /yeniden sorma/, 'tanitilan kisiye kimligi yeniden sorulmaz');
  assert.doesNotMatch(s1, /yeniden sorma/);
  assert.doesNotMatch(llm.istekler[1].system, /Fizik/, 'tanidik program gormez');

  misafir.seviyeVer(store, k, 'yakin');
  await misafirTuru(llm, store, bus, 'Ece', 'Bugün ne var?');
  assert.match(llm.istekler[2].system, /Fizik dersi/);
  // Gecmis yalniz bu misafirin yazismasi
  assert.equal(llm.istekler[2].messages.filter((m) => m.role === 'user').length, 3);
});

async function misafirTuru(llm, store, bus, ad, metin, ek = {}) {
  return misafir.misafirTuru({ llm, store, bus, kanal: 'discord', id: '42', ad, kullanici: 'ece_k', metin, durum: DURUM, ...ek });
}

test('misafir: sahibine_ilet olay olarak duser (acil hemen), gunluk iletme ve mesaj siniri', async () => {
  const { store, bus, olaylar } = kur();
  const ilet = (tur, mesaj) => ({ content: '', toolCalls: [{ id: 'c1', name: 'sahibine_ilet', args: { tur, mesaj } }] });
  const llm = sahteModel([ilet('acil', 'Kaza oldu, hemen arasın'), { content: 'İlettim.' }]);
  const r = await misafirTuru(llm, store, bus, 'Ece', 'Acil, Efe beni arasın');
  assert.equal(r.cevap, 'İlettim.');
  assert.equal(olaylar.length, 1);
  assert.equal(olaylar[0].source, 'misafir');
  assert.equal(olaylar[0].kind, 'acil');
  assert.equal(olaylar[0].urgent, true);
  assert.match(olaylar[0].text, /Ece \(@ece_k\) \(yabancı\) ACİL/);

  // Iletme siniri
  const cok = sahteModel(Array.from({ length: 20 }, (_, i) => (i % 2 ? { content: 'tamam' } : ilet('not', `not ${i}`))));
  for (let i = 0; i < 8; i++) await misafirTuru(cok, store, bus, 'Ece', `mesaj ${i}`);
  assert.equal(olaylar.length, misafir.GUNLUK_ILETI);

  // Mesaj siniri: sinirdan sonra model hic cagrilmaz
  const k = misafir.anahtar('discord', '42');
  const l = misafir.liste(store);
  store.set('misafirler', { ...l, [k]: { ...l[k], sayac: { gun: new Date(store.now()).toISOString().slice(0, 10), mesaj: misafir.GUNLUK_MESAJ, ileti: 0 } } });
  const bos = sahteModel([]);
  const r2 = await misafirTuru(bos, store, bus, 'Ece', 'yine ben');
  assert.equal(r2.cevap, null);
  assert.equal(bos.istekler.length, 0);
});

test('misafir: engelli, "sus" ya da adsiz Seneschal cevap vermez', async () => {
  const { store, bus } = kur();
  const llm = sahteModel([]);
  await misafirTuru(sahteModel([{ content: 'Merhaba' }]), store, bus, 'Ece', 'selam');
  misafir.engelle(store, misafir.anahtar('discord', '42'));
  assert.equal((await misafirTuru(llm, store, bus, 'Ece', 'selam')).cevap, null);
  misafir.engelle(store, misafir.anahtar('discord', '42'), false);
  assert.equal((await misafirTuru(llm, store, bus, 'Ece', 'selam', { gate: { muted: true } })).cevap, null);
  const adsiz = openDb(':memory:');
  assert.equal((await misafir.misafirTuru({ llm, store: adsiz, bus, kanal: 'discord', id: '9', ad: 'X', metin: 'selam' })).cevap, null);
  assert.equal(llm.istekler.length, 0);
});

test('Discord: misafir acikken yabanciya cevap gider; kapaliyken eski davranis (cevap yok, sahibine haber)', async () => {
  const store = openDb(':memory:');
  store.set('discord_owner', '1');
  const gonderilen = [];
  const dc = new Discord({ token: 'x', store, bus: new Bus(store), onMessage: () => {}, onGuest: async (m) => ({ cevap: `Merhaba ${m.ad}`, yeni: true }), fetchImpl: async () => ({}) });
  dc.send = async (t, kime = '1') => { gonderilen.push({ t, kime }); };
  await dc.handle({ author: { id: '42', username: 'ece_k', global_name: 'Ece' }, content: 'selam', channel_id: 'c' });
  assert.deepEqual(gonderilen, [{ t: 'Merhaba Ece', kime: '42' }]);
  gonderilen.length = 0;
  dc.onGuest = async () => ({ kapali: true });
  await dc.handle({ author: { id: '43', username: 'yabanci' }, content: 'selam', channel_id: 'c' });
  assert.equal(gonderilen.length, 1);
  assert.equal(gonderilen[0].kime, '1');
  assert.match(gonderilen[0].t, /Cevap vermedim/);
});

test('misafire_yaz: sahibi istediyse yazar; yazmamis kisiye ya da kendiliginden dogrudan yazamaz', async () => {
  const { store } = kur();
  await misafirTuru(sahteModel([{ content: 'Merhaba' }]), store, new Bus(store), 'Ece', 'Cuma görüşebilir miyiz?');
  const giden = [];
  const gate = new Gate({ store, say: async () => {} });
  gate.services = { discord: { send: async (t, id) => { giden.push({ t, id }); } } };
  let r = await gate.execute('misafire_yaz', { kisi: 'Ece', mesaj: 'Cuma uygun.' }, { trigger: 'sahip' });
  assert.equal(r.ok, true);
  assert.deepEqual(giden, [{ t: 'Cuma uygun.', id: '42' }]);
  assert.equal(misafir.sohbet(store, misafir.anahtar('discord', '42')).at(-1).metin, 'Cuma uygun.');
  r = await gate.execute('misafire_yaz', { kisi: 'Bora', mesaj: 'selam' }, { trigger: 'sahip' });
  assert.match(r.text, /^YAPILAMAZ: "Bora" adında sana yazmış bir misafir yok/);
  // Kendiliginden (olay turu): yetki kapisi, golge
  r = await gate.execute('misafire_yaz', { kisi: '@ece_k', mesaj: 'Hatırlatma', neden: 'istek' }, { trigger: 'olay' });
  assert.match(r.text, /GÖLGE MOD/);
  assert.equal(giden.length, 1);
  // Seviye yalniz sahip turunda; taninan kisi icin bekleyen "tanimiyorum" mesaji duser, haberi kalir
  store.set('mola_bekleyen', [{ mesaj: 'Ece diye biri yazdı; kim olduğunu doğrulayamadım.' }, { mesaj: 'Ece cuma görüşmek istiyor.' }, { mesaj: 'Can diye biri yazdı, tanımıyorum.' }]);
  r = await gate.execute('misafir_seviye', { kisi: 'Ece', seviye: 'yakin' }, { trigger: 'olay' });
  assert.equal(r.ok, false);
  r = await gate.execute('misafir_seviye', { kisi: 'Ece', seviye: 'yakin' }, { trigger: 'sahip' });
  assert.match(r.text, /yakın/);
  assert.deepEqual(store.get('mola_bekleyen').map((b) => b.mesaj), ['Ece cuma görüşmek istiyor.', 'Can diye biri yazdı, tanımıyorum.']);
  assert.equal(misafir.liste(store)[misafir.anahtar('discord', '42')].seviye, 'yakin');
});

test('misafir: listede göründüğü biçimle ("Zeynep (@zeyno.k)") bulunur; seviye verilince ilişkisindeki "doğrulanmadı" düşer', async () => {
  const { store } = kur();
  const I = await import('../src/memory/iliski.js');
  misafir.kaydet(store, { kanal: 'discord', id: '1', ad: 'Zeynep', kullanici: 'zeyno.k' });
  misafir.kaydet(store, { kanal: 'discord', id: '2', ad: 'Zeynep', kullanici: 'baska' });
  const l = misafir.bul(store, 'Zeynep (@zeyno.k)');
  assert.deepEqual(l.map((m) => m.id), ['1']);
  const v = I.tani(store, { ad: 'Zeynep', bilgi: 'Kendini kanka olarak tanıtıyor; kimliği doğrulanmadı.', kaynak: 'olay:misafir' });
  misafir.seviyeVer(store, l[0].anahtar, 'yakin');
  assert.doesNotMatch(I.kart(store, v.id), /doğrulanmadı/);
});
