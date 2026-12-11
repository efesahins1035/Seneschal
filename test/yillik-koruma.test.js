// Persona 15 #6 (2026-12-09): arka plan evlilik yildonumunun son kopyasini "cift kayit" diye sildi, gun hatirlanmadi;
// annenin dogum gunu (3 Ekim) 13-19 Ekim arasi her gun "bugun" diye hatirlatildi.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { Gate } from '../src/hands/gate.js';
import { tools } from '../src/hands/tools.js';

const arac = (ad) => tools.find((x) => x.name === ad);
const kur = (simdi) => {
  const store = openDb(':memory:');
  store.now = () => simdi;
  const said = [];
  const say = async (t, o = {}) => { said.push(t); store.addMessage({ role: 'seneschal', text: t, urgency: o.urgency }); return {}; };
  return { store, say, said, gate: new Gate({ store, say }) };
};

test('unut: arka plan bir bilginin son kopyasini silemez; kopyasi varsa ya da sahibi konuda yeni bir sey dediyse silebilir', () => {
  const { store } = kur(Date.parse('2027-07-23T13:00:00+03:00'));
  const a = store.remember({ kind: 'iliski', subject: 'Evlilik yıldönümü', text: 'Emre ve Gizem’in evlilik yıldönümü 22 Eylül.', kaynak: 'sahip_sohbet' });
  assert.match(arac('unut').run({ id: a }, { store, trigger: 'icsel' }), /Silinmedi/);
  const b = store.remember({ kind: 'gercek', subject: 'Yıldönümü', text: 'Evlilik yıldönümleri 22 Eylül; Emre ve Gizem.', kaynak: 'olay:icsel' });
  assert.match(arac('unut').run({ id: b }, { store, trigger: 'icsel' }), /unutuldu/, 'kopya silinir');
  const kira = store.remember({ kind: 'gercek', subject: 'Kira', text: 'Kira her ayın 1’inde 14.000 TL; ev sahibi Recep Bey.', kaynak: 'sahip_sohbet' });
  assert.match(arac('unut').run({ id: kira }, { store, trigger: 'icsel' }), /Silinmedi/);
  store.now = () => Date.parse('2027-07-24T13:00:00+03:00');
  store.addMessage({ role: 'sahip', text: 'Yeni evi tuttuk. Kira 18.500 TL, ev sahibi Sema Hanım' });
  assert.match(arac('unut').run({ id: kira }, { store, trigger: 'icsel' }), /unutuldu/, 'sahip konuyu değiştirdi');
  assert.match(arac('unut').run({ id: a }, { store, trigger: 'sahip' }), /unutuldu/, 'sahip isterse silinir');
});

test('yillik gun hafizadaki gunu degilse "bugun" diye soylenmez ve kurulmaz', async () => {
  const { store, gate, say, said } = kur(Date.parse('2027-10-13T07:00:00+03:00'));
  store.remember({ kind: 'gercek', subject: 'Annenin doğum günü', text: 'Annenin doğum günü 3 Ekim.', kaynak: 'sahip_sohbet' });
  const soyle = (mesaj) => arac('sahibine_soyle').run({ mesaj }, { say, gate, trigger: 'ritim', event: { source: 'ritim', kind: 'gun_basi' } });
  assert.match(await soyle('Annenin doğum günü bugün; henüz aramadıysan gün içinde ara.'), /3 Ekim/);
  const r = arac('kendime_not').run({ ne_zaman: '2027-10-14T20:30:00+03:00', dusunce: 'Annesinin doğum günü bugün.', sahibine: 'Anneni doğum günü için bugün aramayı unutma.' }, { store, trigger: 'icsel' });
  assert.match(r, /3 Ekim/);
  store.now = () => Date.parse('2027-10-03T10:00:00+03:00');
  assert.doesNotMatch(await soyle('Bugün annenin doğum günü; aramayı unutma.'), /Söylenmedi/);
  assert.equal(said.length, 1);
});

// Persona 15 #6: "Eylul sonu" muayene ne_zaman "2027-09" ile 1 Eylul 03:00 oldu; Agustos sonunda yanlis gunle dirdir basladi
test('gundem_ekle: yalniz ay bir gun sayilmaz', () => {
  const { store } = kur(Date.parse('2027-05-11T17:00:00+03:00'));
  assert.throws(() => tools.find((x) => x.name === 'gundem_ekle').run({ baslik: 'Araç muayenesi', ne_zaman: '2027-09' }, { store, trigger: 'sahip' }), /Yalnız ay/);
  assert.match(tools.find((x) => x.name === 'gundem_ekle').run({ baslik: 'Araç muayenesi', ne_zaman: '2027-09-30' }, { store, trigger: 'sahip' }), /Gündeme eklendi/);
});

// Persona 15 #8: sahip "yeni ev, kira 18.500, ayin 10'unda" deyince model ayin 1'indeki aylik kira hatirlatmasini kapatti,
// yenisini kurmadi; Agustos-Ekim kira hic hatirlatilmadi
test('notu_sil: sahibin tekrar eden hatirlatmasi, sahip durdur demeden ve yenisi kurulmadan kapanmaz', async () => {
  const { openDb } = await import('../src/core/db.js');
  const { tools } = await import('../src/hands/tools.js');
  const arac = (ad) => tools.find((x) => x.name === ad);
  const store = openDb(':memory:');
  const t0 = Date.parse('2027-05-03T19:15:00+03:00');
  store.now = () => t0;
  const ilk = await arac('kendime_not').run({ ne_zaman: '2027-06-01T09:00', dusunce: 'kira', sahibine: 'Bugün kira günü: Recep Bey’e 14.000 TL.', tekrar: 'aylik' }, { store, trigger: 'sahip' });
  const eskiId = Number(/#(\d+)/.exec(ilk)[1]);
  store.now = () => t0 + 64 * 86400e3;
  store.addMessage({ role: 'sahip', text: "Yeni evi tuttuk. Kira 18.500 TL, her ayın 10'unda, ev sahibi Sema Hanım." });
  const sil = () => arac('notu_sil').run({ id: eskiId }, { store, trigger: 'sahip' });
  assert.match(await sil(), /Kapatmadın.*önce yenisini/s);
  await arac('kendime_not').run({ ne_zaman: '2027-07-10', dusunce: 'yeni kira', sahibine: 'Bugün kira günü: Sema Hanım’a 18.500 TL.', tekrar: 'aylik' }, { store, trigger: 'sahip' });
  assert.match(await sil(), /kapandı/, 'yenisi kurulunca eski kapanır');
  // sahip durdur derse dogrudan kapanir
  const ikinci = await arac('kendime_not').run({ ne_zaman: '2027-07-20T09:00', dusunce: 'su', sahibine: 'Su iç.', tekrar: 'gunluk' }, { store, trigger: 'sahip' });
  store.addMessage({ role: 'sahip', text: 'Su hatırlatmasına gerek yok artık, kapat' });
  assert.match(await arac('notu_sil').run({ id: Number(/#(\d+)/.exec(ikinci)[1]) }, { store, trigger: 'sahip' }), /kapandı/);
});
