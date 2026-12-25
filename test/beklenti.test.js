import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { Bus } from '../src/core/bus.js';
import { Kapi } from '../src/core/kapi.js';
import * as B from '../src/mind/beklenti.js';
import { tools } from '../src/hands/tools.js';
import { situation } from '../src/mind/context.js';

const SAAT = 3600e3;
const GUN = 24 * SAAT;

function kur(t0 = Date.parse('2026-11-02T09:00:00Z')) {
  const store = openDb(':memory:');
  let t = t0;
  store.now = () => t;
  const bus = new Bus(store);
  const olaylar = [];
  bus.on('event', (ev) => { olaylar.push(ev); B.olayGeldi(store, ev); });
  // acik: bilgisayar acikken gecen sure (zihin saat basi bakar); ileri: arada hic bakilmadan gecen sure
  const acik = (ms) => { const son = t + ms; while (t < son) { t = Math.min(son, t + SAAT); B.denetle(store, bus); } };
  return { store, bus, olaylar, ileri: (ms) => { t += ms; }, acik, simdi: () => t };
}

test('beklenti: söz gelince model çağrılmadan kapanır; olayın metnine not düşer', () => {
  const { store, bus } = kur();
  const id = B.ekle(store, { ne: 'Ahmet Hoca vize notlarını yollayacak', son: store.now() + 2 * GUN, kimden: 'Ahmet Hoca', anahtar: 'vize, not, sonuç' });
  // Başkasından, ya da aynı kişiden alakasız: kapanmaz
  bus.publish({ source: 'eposta', kind: 'yeni_posta', text: 'E-posta — Zeynep: "vize notları"', data: { kimden: 'Zeynep <z@x.com>', konu: 'vize notları' } });
  bus.publish({ source: 'eposta', kind: 'yeni_posta', text: 'E-posta — Ahmet Hoca: "toplantı"', data: { kimden: 'Ahmet Hoca <a@okul.edu>', konu: 'toplantı' } });
  assert.equal(B.getir(store, id).durum, 'bekliyor');
  const ev = bus.publish({ source: 'eposta', kind: 'yeni_posta', text: 'E-posta — Ahmet Hoca: "Vize sonuçları"', data: { kimden: 'Ahmet Hoca <a@okul.edu>', konu: 'Vize sonuçları' } });
  const b = B.getir(store, id);
  assert.equal(b.durum, 'geldi');
  assert.equal(b.olay_id, ev.id);
  assert.match(store.event(ev.id).text, /Beklediğin şey geldi: #\d+ Ahmet Hoca vize/);
});

test('beklenti: kaynak verilmişse başka kaynaktan gelen sayılmaz; tarifsiz beklenti olayla kapanmaz', () => {
  const { store, bus } = kur();
  const wa = B.ekle(store, { ne: 'Annem fotoğrafları atacak', son: store.now() + GUN, kimden: 'Annem', kaynak: 'whatsapp' });
  const bos = B.ekle(store, { ne: 'Kargo gelecek', son: store.now() + GUN });
  bus.publish({ source: 'eposta', kind: 'yeni_posta', text: 'x', data: { kimden: 'Annem' } });
  assert.equal(B.getir(store, wa).durum, 'bekliyor');
  bus.publish({ source: 'whatsapp', kind: 'mesaj', text: 'x', data: { kimden: 'Annem', sohbet: 'Annem' } });
  assert.equal(B.getir(store, wa).durum, 'geldi');
  assert.equal(B.getir(store, bos).durum, 'bekliyor');
  assert.throws(() => B.ekle(store, { ne: 'x', son: store.now(), kaynak: 'faks' }), /Kaynak/);
});

test('beklenti: süresi dolan söz "gelmedi" olayı doğurur, bir kez', () => {
  const { store, bus, olaylar, acik } = kur();
  const id = B.ekle(store, { ne: 'Hoca PDF atacak', son: store.now() + GUN, kimden: 'Hoca' });
  B.denetle(store, bus);
  assert.equal(olaylar.length, 0);
  acik(GUN + 60e3);
  B.denetle(store, bus);
  B.denetle(store, bus);
  assert.equal(olaylar.length, 1);
  assert.equal(olaylar[0].source, 'beklenti');
  assert.equal(olaylar[0].kind, 'gelmedi');
  assert.match(olaylar[0].text, /Beklenen olmadı \(#\d+\): Hoca PDF atacak/);
  // Persona 15: bilinmeyen 'olmadi' diye kesinlesmesin ("bebek arabasi teslim edilmedi")
  assert.match(olaylar[0].text, /bir haber ya da işaret gelmedi\. Olmadığı kesin değil/);
  assert.equal(B.getir(store, id).durum, 'gelmedi');
  // Kendi ürettiği olay başka bir beklentiyi karşılamaz
  const id2 = B.ekle(store, { ne: 'x', son: store.now() + GUN, anahtar: 'hoca' });
  bus.publish({ source: 'beklenti', kind: 'gelmedi', text: 'Hoca', data: { kimden: 'Hoca' } });
  assert.equal(B.getir(store, id2).durum, 'bekliyor');
});

test('beklenti: aynı şey iki kez beklenirse yenisi açılmaz; iptal edilen beklenti olay doğurmaz', () => {
  const { store, bus, olaylar, ileri } = kur();
  const a = B.ekle(store, { ne: 'Kira yatacak', son: store.now() + GUN });
  const b = B.ekle(store, { ne: 'kira yatacak', son: store.now() + 3 * GUN, anahtar: 'kira' });
  assert.equal(a, b);
  assert.equal(B.getir(store, a).anahtar, 'kira');
  assert.ok(B.guncelle(store, a, { durum: 'iptal' }));
  ileri(5 * GUN);
  B.denetle(store, bus);
  assert.equal(olaylar.length, 0);
  assert.equal(B.guncelle(store, 999, { durum: 'iptal' }), false);
});

test('düzen: her ay gelen fatura öğrenilir; gelince bir sonraki aya geçer, gelmeyince bir kez haber', () => {
  const { store, bus, olaylar, ileri, acik, simdi } = kur(Date.parse('2026-07-05T08:00:00Z'));
  // Dört ay boyunca her ayın 5'i civarı aynı göndericiden fatura
  for (const g of ['2026-07-05', '2026-08-06', '2026-09-04', '2026-10-05']) {
    store.addEvent({ source: 'eposta', kind: 'yeni_posta', text: 'Fatura', data: { kimden: 'Elektrik Dağıtım <fatura@elektrik.com>', konu: 'Ekim faturanız' }, ts: Date.parse(`${g}T08:00:00Z`) });
  }
  // Aynı dönemde rastgele yazan biri düzen sayılmaz
  for (const g of ['2026-07-02', '2026-07-20', '2026-09-11']) store.addEvent({ source: 'eposta', kind: 'yeni_posta', text: 'x', data: { kimden: 'Rastgele' }, ts: Date.parse(`${g}T08:00:00Z`) });
  ileri(Date.parse('2026-10-10T08:00:00Z') - simdi());
  const yeni = B.gunlukOgren(store);
  assert.equal(yeni.length, 1);
  const d = B.getir(store, yeni[0]);
  assert.equal(d.tur, 'duzen');
  assert.match(d.ne, /Elektrik Dağıtım her ay/);
  assert.equal(B.gunlukOgren(store).length, 0, 'günde bir');
  // Kasım faturası geldi: düzen bir sonraki aya geçer, olayın metnine not düşmez
  ileri(Date.parse('2026-11-05T08:00:00Z') - simdi());
  const ev = bus.publish({ source: 'eposta', kind: 'yeni_posta', text: 'E-posta — Elektrik Dağıtım: "Kasım faturanız"', data: { kimden: 'Elektrik Dağıtım <fatura@elektrik.com>', konu: 'Kasım faturanız' } });
  assert.equal(B.getir(store, d.id).durum, 'bekliyor');
  assert.ok(B.getir(store, d.id).son > Date.parse('2026-12-05T00:00:00Z'));
  assert.doesNotMatch(store.event(ev.id).text, /Beklediğin/);
  // Aralık faturası gelmedi
  olaylar.length = 0;
  acik(Date.parse('2026-12-12T08:00:00Z') - simdi());
  assert.equal(olaylar.length, 1);
  assert.equal(olaylar[0].kind, 'duzen_bozuldu');
  assert.match(olaylar[0].text, /Elektrik Dağıtım/);
  // Üst üste tutmayınca sessizce sayılır, üçüncüde söner
  acik(31 * GUN);
  acik(31 * GUN);
  assert.equal(olaylar.length, 1);
  assert.equal(B.getir(store, d.id).durum, 'soldu');
});

test('düzen: her akşam yazan biri öğrenilir; grup mesajları ve sahibinin iptal ettiği düzen öğrenilmez', () => {
  const { store } = kur(Date.parse('2026-11-01T18:00:00Z'));
  for (let i = 14; i >= 1; i--) {
    const ts = Date.parse('2026-11-15T18:00:00Z') - i * GUN;
    store.addEvent({ source: 'whatsapp', kind: 'mesaj', text: 'x', data: { kimden: 'Oğlum', sohbet: 'Oğlum' }, ts });
    store.addEvent({ source: 'whatsapp', kind: 'mesaj', text: 'x', data: { kimden: 'Can', sohbet: 'Aile', grup: true }, ts });
    store.addEvent({ source: 'bildirim', kind: 'bildirim', text: 'x', data: { uygulama: 'Discord', baslik: '#genel' }, ts });
  }
  store.now = () => Date.parse('2026-11-14T20:00:00Z');
  const yeni = B.ogren(store);
  assert.equal(yeni.length, 1, 'gruptaki kişi ve uygulama bildirimi günlük düzen olmaz');
  const d = B.getir(store, yeni[0]);
  assert.match(d.ne, /Oğlum her gün WhatsApp'tan yazar/);
  assert.equal(d.periyot, GUN);
  B.guncelle(store, d.id, { durum: 'iptal' });
  assert.equal(B.ogren(store).length, 0, 'iptal edilen bir daha öğrenilmez');
});

test('düzen: kapıda atılan kişiden düzen öğrenilemez (hiç kaydedilmez)', () => {
  const store = openDb(':memory:');
  const bus = new Bus(store, { kapi: new Kapi({ blocked: () => [{ id: 'b@c.us', name: 'Babam' }], store }) });
  const t0 = Date.parse('2026-11-01T18:00:00Z');
  for (let i = 0; i < 14; i++) { store.now = () => t0 + i * GUN; bus.publish({ source: 'whatsapp', kind: 'mesaj', text: 'x', data: { kimden: 'Babam', sohbet: 'Babam' } }); }
  store.now = () => t0 + 14 * GUN;
  assert.equal(B.ogren(store).length, 0);
});

test('bekle aracı ve bağlam: beklenti açılır, muhakemeye kalan süreyle girer', () => {
  const { store } = kur();
  const bekle = tools.find((t) => t.name === 'bekle');
  const guncelle = tools.find((t) => t.name === 'beklenti_guncelle');
  assert.equal(bekle.tier, 'serbest');
  assert.match(bekle.run({ ne: 'Hoca notları atacak', son: '+2d', kimden: 'Hoca' }, { store }), /Beklenti #1/);
  assert.match(bekle.run({ ne: 'Kargo', son: '+1d' }, { store }), /tanıyamam/);
  assert.throws(() => bekle.run({ ne: 'x', son: 'bilmem' }, { store }), /anlaşılamadı/);
  const s = situation(store);
  assert.match(s, /Beklentilerin/);
  assert.match(s, /#1 \[söz\] Hoca notları atacak .*2 gün kaldı.*kimden: Hoca/);
  assert.match(guncelle.run({ id: 1, durum: 'geldi' }, { store }), /güncellendi/);
  assert.match(situation(store), /Son kapanan beklentiler:\n- #1 Hoca notları atacak: geldi/);
});

test('bilgisayar kapaliyken dolan gunluk duzen bozuldu sayilmaz; aylik duzen ve soz once birikmis mesaji bekler', () => {
  const { store, bus, olaylar, ileri, simdi } = kur();
  const t = simdi();
  const g = B.ekle(store, { ne: 'Ece her gün yazar', son: t + 5 * 3600e3, kaynak: 'whatsapp', kimden: 'Ece', tur: 'duzen', periyot: GUN, pay: 3 * 3600e3 });
  const a = B.ekle(store, { ne: 'Fatura her ay gelir', son: t + 6 * 3600e3, kaynak: 'eposta', kimden: 'Elektrik', tur: 'duzen', periyot: 30 * GUN, pay: 5 * GUN });
  const s = B.ekle(store, { ne: 'Can dosyayı gönderecek', son: t + 7 * 3600e3, kimden: 'Can' });
  B.denetle(store, bus);
  ileri(3 * GUN);
  B.denetle(store, bus);
  assert.equal(olaylar.length, 0);
  assert.ok(B.getir(store, g).son > simdi() && B.getir(store, g).son <= simdi() + GUN);
  // Birikmis eski mesaj: duzen gecmis bir vakte kurulmaz
  bus.publish({ source: 'whatsapp', kind: 'mesaj', text: 'Ece: selam', data: { kimden: 'Ece' }, ts: simdi() - 2.5 * GUN });
  assert.ok(B.getir(store, g).son > simdi());
  olaylar.length = 0;
  ileri(31 * 60e3); B.denetle(store, bus);
  assert.deepEqual(olaylar.map((o) => o.kind).sort(), ['duzen_bozuldu', 'gelmedi']);
  assert.equal(B.getir(store, a).kacan, 1);
  assert.equal(B.getir(store, s).durum, 'gelmedi');
});
