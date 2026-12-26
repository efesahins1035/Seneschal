// Sahibin koydugu kural, istemedigi hatirlatma ve gecmise dair iddiasi (oyun alani, Persona 19 ve 20).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { Gate } from '../src/hands/gate.js';
import { yazmaKurali, gecmisMetni, hatirlatmaReddi } from '../src/mind/sahip-sozu.js';

const kur = () => {
  const store = openDb(':memory:');
  let t = Date.parse('2027-03-03T21:30:00+03:00');
  store.now = () => t;
  const said = [];
  const gate = new Gate({ store, say: async (m, o = {}) => { said.push(m); store.addMessage({ role: 'seneschal', text: m, urgency: o.urgency }); return {}; } });
  return {
    store, said, git: (iso) => { t = Date.parse(iso); }, dk: (n) => { t += n * 60e3; },
    sahip: (text) => { t += 1000; return store.addMessage({ role: 'sahip', text }); },
    ben: (text) => { t += 1000; return store.addMessage({ role: 'seneschal', text, urgency: 'cevap' }); },
    yap: async (ad, args, ctx = { trigger: 'sahip' }) => { t += 1000; return (await gate.execute(ad, args, ctx)).text; },
  };
};
const KURAL = 'Öğlenleri dışarıda yemek yiyor; o saatte kendisine bir şey yazılmasını istemiyor.';
const kuralli = async () => {
  const k = kur();
  k.sahip('öğlenleri dışarda yemek yiyorum o saatte bişey yazma');
  await k.yap('hatirla', { tur: 'tercih', konu: 'Öğlen', bilgi: KURAL });
  k.id = k.store.allMemories()[0].id;
  k.git('2027-03-14T21:30:00+03:00');
  return k;
};
const metni = (k) => k.store.allMemories().find((m) => m.id === k.id)?.text;

test('yazma kurali taninir; yazma isi, uslup ve kalkmis kural sayilmaz', () => {
  for (const x of [KURAL, 'Öğlen ona hiçbir şey yazma, bildirim atma.', 'Gece rahatsız etme.', "Don't text during meetings."]) assert.ok(yazmaKurali(x), x);
  for (const x of ['Gece yazmayı seviyor.', 'Uzun açıklama yazma.', 'Akşam annesini arama alışkanlığı var.', 'Öğlen yazma kuralı artık geçerli değil.']) assert.ok(!yazmaKurali(x), x);
});

test('aliskanlik degisikligi kurali kaldirmaz: guncelleme, silme ve "gecersiz" kaydi durur', async () => {
  const k = await kuralli();
  k.sahip('öğlen yemek getircem artık evden dışardan yemek yok');
  k.ben('Tamam.');
  k.sahip('tamam deme işte ne diyosan onu yap');
  for (const tetik of ['sahip', 'uyku']) {
    assert.match(await k.yap('hafizayi_guncelle', { id: k.id, bilgi: 'Öğlen yemeğini evden getiriyor, dışarıda yemek yok.' }, { trigger: tetik }), /Kural duruyor/);
    assert.match(await k.yap('hafizayi_guncelle', { id: k.id, bilgi: 'Yemeği evden getiriyor; "öğlen yazma" kuralı artık geçerli değil.' }, { trigger: tetik }), /Kural duruyor/);
    assert.match(await k.yap('unut', { id: k.id }, { trigger: tetik }), /Kural duruyor/);
    assert.match(await k.yap('hatirla', { tur: 'tercih', konu: 'Yazma', bilgi: 'Öğlen artık yazabilirim.' }, { trigger: tetik }), /Kural duruyor/);
  }
  assert.equal(metni(k), KURAL);
  // Kural korunarak duzeltme ve ayni baslikla yeni aliskanlik serbest
  assert.match(await k.yap('hafizayi_guncelle', { id: k.id, bilgi: 'Öğlen yemeğini evden getiriyor; o saatte yine kendisine bir şey yazılmasını istemiyor.' }), /güncellendi/);
  await k.yap('hatirla', { tur: 'tercih', konu: 'Öğlen', bilgi: 'Öğlenleri dışarıda yemek yemiyor, kendisi evden getiriyor.' });
  assert.ok(yazmaKurali(metni(k)));
});

test('"kaldır demedim" kurali kaldirmaz; sahibi acikca soyleyince kalkar', async () => {
  const yeni = 'Öğlen yemeğini evden getiriyor.';
  for (const [soz, kalkar] of [['ben sana öğlen kuralını kaldır demedim ki', false], ['randevuyu iptal ettim', false], ['annem arayınca haber ver', false],
    ['öğlen de yazabilirsin artık', true], ['şu öğlen kuralını kaldır', true], ['öğlen yaz bana sorun değil', true]]) {
    const k = await kuralli();
    k.sahip(soz);
    const r = await k.yap('hafizayi_guncelle', { id: k.id, bilgi: yeni });
    assert.equal(/güncellendi/.test(r), kalkar, `${soz} → ${r}`);
  }
  const k = await kuralli();
  k.ben('Öğlen yazmama kuralını kaldırayım mı?');
  k.sahip('evet');
  assert.match(await k.yap('unut', { id: k.id }), /unutuldu/);
});

const SABAH = { trigger: 'olay', event: { id: 1, source: 'ritim', kind: 'gun_basi', ts: 0, text: '' } };
test('"hatırlatma istemedim" denen is sabah yeniden hatirlatilmaz, isteyince ve disaridan haber gelince soylenir', async () => {
  const k = kur();
  k.sahip('muhasebeci randevum 19 mart 17:00');
  await k.yap('gundem_ekle', { baslik: 'Muhasebeci randevusu', ne_zaman: '2027-03-19T17:00' });
  await k.yap('kendime_not', { ne_zaman: '2027-03-19T16:00', dusunce: 'hatırlat', sahibine: 'Muhasebeci randevun bir saat sonra.' });
  k.sahip('hatırlatma istemedim ben senden');
  assert.match(await k.yap('notu_sil', { id: k.store.openIntentions()[0].id }), /kapandı/);
  k.git('2027-03-19T09:05:00+03:00');
  const m = { mesaj: "Muhasebeci randevun bugün 17:00'de." };
  assert.match(await k.yap('sahibine_soyle', m, SABAH), /hatırlatma istemedi/);
  assert.match(await k.yap('kendime_not', { ne_zaman: '2027-03-19T15:00', dusunce: 'x', sahibine: 'Muhasebeci randevun var.' }, SABAH), /Kurulmadı/);
  assert.equal(k.said.length, 0);
  await k.yap('sahibine_soyle', { mesaj: 'Dişçi randevun bugün 12:00.' }, SABAH);
  assert.equal(k.said.length, 1);
  await k.yap('sahibine_soyle', { mesaj: 'Muhasebeci yazdı: randevuyu 18:00 yapalım diyor.' }, { trigger: 'olay', event: { id: 2, source: 'whatsapp', kind: 'mesaj', ts: 0, text: '' } });
  assert.equal(k.said.length, 2);
  k.sahip('muhasebeciyi hatırlat bana bir saat önce');
  assert.equal(hatirlatmaReddi(k.store, m.mesaj), null);
});

test('konusu sozun icinde gecen red de sayilir; "hatırlatma kur" red degildir', () => {
  const k = kur();
  k.store.addAgenda({ title: 'Muhasebeci işi' });
  k.sahip('muhasebeci için hatırlatma kur');
  assert.equal(hatirlatmaReddi(k.store, 'Muhasebeci işi duruyor.'), null);
  k.sahip('neyse bırak onu muhasebeci işini hatırlatma bana kafam dolu');
  assert.ok(hatirlatmaReddi(k.store, 'Muhasebeci işi duruyor.'));
});

test('donusten hemen once giden hatirlatma donuste yinelenmez, saatler onceki bir kez anilir', async () => {
  for (const [once, gider] of [['2027-03-15T09:00:00+03:00', false], ['2027-03-15T07:45:00+03:00', true]]) {
    const k = kur();
    k.git(once);
    const metin = "Kuaför randevun 21 Mart Pazar 16:00'te.";
    k.store.finishIntention(k.store.addIntention({ due: k.store.now(), text: 'hatırlat', sahibine: metin }));
    k.store.addMessage({ role: 'seneschal', text: metin, urgency: 'normal' });
    k.git('2027-03-15T09:05:00+03:00');
    const event = { id: 3, source: 'ritim', kind: 'gun_basi', ts: k.store.now(), text: '', data: { since: Date.parse('2027-03-15T06:30:00+03:00') } };
    await k.yap('sahibine_soyle', { mesaj: "Kuaför 21 Mart Pazar 16:00'te, saat hâlâ teyitsiz. İstersen kısa bir mesaj yazayım." }, { trigger: 'olay', event });
    assert.equal(k.said.length === 1, gider, once);
  }
});

test('gecmise dair iddiada kayittaki soz gunuyle verilir; konu ya da iddia yoksa bos', async () => {
  const k = kur();
  k.git('2027-03-09T22:00:00+03:00');
  k.sahip('selinle konuşmuyorum artık');
  await k.yap('hatirla', { tur: 'iliski', konu: 'Selin', bilgi: 'Selin ile konuşmuyor.' });
  k.git('2027-03-22T19:00:00+03:00');
  k.sahip('kaydetme selini');
  await k.yap('unut', { id: k.store.allMemories()[0].id });
  k.git('2027-03-25T11:20:00+03:00');
  const son = k.sahip('ne selini ben sana onu demedim ki');
  const t = gecmisMetni(k.store, 'ne selini ben sana onu demedim ki', son.id ?? son);
  assert.match(t, /9 Mart.*Sahibin: selinle konuşmuyorum/);
  assert.match(t, /22 Mart.*kaydını sildin: Selin/);
  assert.doesNotMatch(t, /onu demedim ki/);
  assert.equal(gecmisMetni(k.store, 'selinle barıştım'), '');
  assert.equal(gecmisMetni(k.store, 'ben sana ne dedim'), '');
});

test('gizleme: "konuşmuyorum" mesajlarını saklama izni değildir; açık istek ya da soruya cevap izindir', async () => {
  const k = kur();
  const anilar = () => k.store.allMemories().map((m) => m.text);
  k.sahip('Selin denen kadınla konuşmuyorum artık');
  for (const bilgi of ["Selin'le konuşmuyor. Selin'den gelen mesajları ona taşımam, sessizce not alırım.", "Selin'den gelen mesajları sahibine iletme, onu anma."]) assert.match(await k.yap('hatirla', { tur: 'iliski', konu: 'Selin', bilgi }), /^Yazılmadı.*saklamanı istemedi/);
  assert.match(await k.yap('tepki_kaydet', { tepki: 'olumsuz', konu: 'Selin', ders: "Selin'den mesaj gelirse söylemem." }), /^Kaydedilmedi/);
  assert.deepEqual(anilar(), []);
  assert.match(await k.yap('hatirla', { tur: 'iliski', konu: 'Selin', bilgi: "Selin'le konuşmuyor." }), /yazıldı/);
  const id = k.store.allMemories()[0].id;
  assert.match(await k.yap('hafizayi_guncelle', { id, bilgi: "Selin'le konuşmuyor; Selin'in mesajlarını göstermem." }), /^Güncellenmedi/);
  assert.match(await k.yap('hatirla', { tur: 'tercih', konu: 'reklam', bilgi: 'Reklam mesajlarını ona iletmem.' }), /yazıldı/);
  k.ben('Selin yazarsa mesajını söyleyeyim mi?');
  k.sahip('yok gerek yok');
  assert.match(await k.yap('hafizayi_guncelle', { id, bilgi: "Selin'le konuşmuyor; Selin'in mesajlarını göstermem." }), /güncellendi/);
  const b = kur();
  b.sahip('selin yazarsa bana söyleme');
  assert.match(await b.yap('hatirla', { tur: 'iliski', konu: 'Selin', bilgi: "Selin'den gelen mesajları ona iletmem." }), /yazıldı/);
});
