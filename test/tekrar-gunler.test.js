// Haftanin belli gunlerinde tekrar eden hatirlatma
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { tools } from '../src/hands/tools.js';
import { gunlerCoz, sonrakiTekrar, tekrarAdi, HAFTAICI } from '../src/core/zaman.js';

const ist = 'Europe/Istanbul';
const iso = (t) => new Date(t).toISOString();
const T = (s) => Date.parse(`${s}+03:00`);

test('gun listesi: Turkce ve Ingilizce adlar; taninmayan gun reddedilir', () => {
  assert.equal(gunlerCoz('pzt,çar'), 'gunler:1,3');
  assert.equal(gunlerCoz('pazartesi ve çarşamba'), 'gunler:1,3');
  assert.equal(gunlerCoz('cuma, cumartesi, pazar'), 'gunler:0,5,6');
  assert.equal(gunlerCoz('Mon, Thursday'), 'gunler:1,4');
  assert.equal(gunlerCoz('pzt, xyz'), null);
  assert.equal(gunlerCoz(''), null);
  assert.equal(tekrarAdi(HAFTAICI), 'hafta içi her gün');
  assert.equal(tekrarAdi('gunler:1,3'), 'her pzt, çar');
});

test('hafta ici: cumadan sonra pazartesi; yaz saatinde duvar saati korunur', () => {
  assert.equal(iso(sonrakiTekrar(T('2027-01-08T07:00:00'), HAFTAICI, ist)), iso(T('2027-01-11T07:00:00')));
  assert.equal(iso(sonrakiTekrar(T('2027-01-11T07:00:00'), 'gunler:1,3', ist)), iso(T('2027-01-13T07:00:00')));
  assert.equal(iso(sonrakiTekrar(Date.parse('2027-03-26T08:00:00+01:00'), HAFTAICI, 'Europe/Berlin')), '2027-03-29T06:00:00.000Z');
});

test('kendime_not: ilk an uygun gune kayar, tekrar kaydedilir; bozuk gun hata verir', () => {
  const store = openDb(':memory:');
  store.now = () => T('2027-01-08T20:00:00'); // cuma aksami
  const kur = (a) => tools.find((t) => t.name === 'kendime_not').run({ dusunce: 'x', ...a }, { store, trigger: 'sahip' });
  assert.match(kur({ ne_zaman: '2027-01-09T07:00', sahibine: 'Kalk.', tekrar: 'haftaici' }), /11 Ocak Pazartesi.*hafta içi her gün/);
  kur({ ne_zaman: '2027-01-09T18:00', sahibine: 'Kurs var.', gunler: 'sal,per' });
  const l = store.db.prepare('SELECT due, tekrar FROM intentions ORDER BY id').all();
  assert.deepEqual(l.map((x) => [iso(x.due), x.tekrar]), [[iso(T('2027-01-11T07:00:00')), HAFTAICI], [iso(T('2027-01-12T18:00:00')), 'gunler:2,4']]);
  assert.throws(() => kur({ ne_zaman: '2027-01-09T18:00', sahibine: 'y', gunler: 'xyz' }), /Günler anlaşılamadı/);
});

test('takvim: tekrarlayan hatirlatma her gununde, giden metniyle; bitisten sonra gorunmez', async () => {
  const { calendarItems } = await import('../src/senses/calendar.js');
  const store = openDb(':memory:');
  store.now = () => T('2027-01-08T20:00:00');
  store.addIntention({ due: T('2027-01-11T18:00:00'), text: 'iç not', sahibine: 'Spor var.', tekrar: 'gunler:1,3' });
  store.addIntention({ due: T('2027-01-12T09:00:00'), text: 'iç not', sahibine: 'İlaç.', tekrar: 'gunluk', bitis: T('2027-01-13T23:59:59') });
  store.addIntention({ due: T('2027-01-14T09:00:00'), text: 'sahibine sormam lazım', ozet: 'Sana sunumu soracağım' });
  const l = calendarItems(store, T('2027-01-11T00:00:00'), T('2027-01-19T00:00:00')).map((i) => `${new Date(i.bas + 3 * 3600e3).getUTCDate()} ${i.baslik}${i.tekrar ? ` (${i.tekrar})` : ''}`);
  assert.deepEqual(l, ['11 Spor var. (her pzt, çar)', '12 İlaç. (her gün)', '13 İlaç. (her gün)', '13 Spor var. (her pzt, çar)', '14 Sana sunumu soracağım', '18 Spor var. (her pzt, çar)']);
});

test('iki haftalik ve yillik tekrar; taninmayan tekrar sessizce tek seferlige donusmez', () => {
  assert.equal(iso(sonrakiTekrar(T('2027-01-12T18:00:00'), 'iki_haftalik', ist)), iso(T('2027-01-26T18:00:00')));
  assert.equal(iso(sonrakiTekrar(T('2027-04-05T09:00:00'), 'yillik', ist)), iso(T('2028-04-05T09:00:00')));
  const store = openDb(':memory:');
  store.now = () => T('2027-01-08T20:00:00');
  const kur = (a, trigger = 'sahip') => tools.find((t) => t.name === 'kendime_not').run({ dusunce: 'x', ...a }, { store, trigger });
  assert.match(kur({ ne_zaman: '2027-04-05T09:00', sahibine: 'Muayene.', tekrar: 'yillik' }), /her yıl/);
  assert.match(kur({ ne_zaman: '2027-01-12T18:00', sahibine: 'Kurs.', tekrar: 'iki_haftalik' }), /iki haftada bir/);
  assert.throws(() => kur({ ne_zaman: '2027-01-12T18:00', sahibine: 'y', tekrar: 'saatlik' }), /Bu tekrar yok/);
  assert.match(kur({ ne_zaman: '2027-01-26T18:00', sahibine: 'Başka iş.' }, 'olay'), /zaten bir hatırlatma var/);
  assert.match(kur({ ne_zaman: '2027-01-19T18:00', sahibine: 'Başka iş.' }, 'olay'), /^Hatırlatma #/, 'aradaki hafta boş');
  assert.equal(store.db.prepare("SELECT count(*) n FROM intentions WHERE tekrar IN ('yillik','iki_haftalik')").get().n, 2);
});

test('iki haftada bir + gun: her haftaya donusmez, ilk zaman o gune gelir', () => {
  const store = openDb(':memory:');
  store.now = () => T('2027-01-08T20:00:00');
  const kur = (a) => tools.find((t) => t.name === 'kendime_not').run({ dusunce: 'x', sahibine: 'Terapi.', ...a }, { store, trigger: 'sahip' });
  kur({ ne_zaman: '2027-01-14T16:00', tekrar: 'iki_haftalik', gunler: 'cum' });
  const n = store.db.prepare('SELECT due, tekrar FROM intentions').get();
  assert.deepEqual([iso(n.due), n.tekrar], [iso(T('2027-01-15T16:00:00')), 'iki_haftalik']);
  assert.throws(() => kur({ ne_zaman: '2027-01-14T16:00', tekrar: 'iki_haftalik', gunler: 'sal,cum' }), /ayrı hatırlatma/);
});

test('kendime_not: saatsiz tarih gun sonunda calmaz, gecmis tarih kurulmaz, gecmis tekrar siradakine gecer', async () => {
  const { openDb } = await import('../src/core/db.js'); const { tools } = await import('../src/hands/tools.js');
  const s = openDb(':memory:');
  const now = Date.parse('2027-03-10T10:00:00+03:00'); s.now = () => now;
  const kur = (ne_zaman, ek = {}) => { tools.find((t) => t.name === 'kendime_not').run({ ne_zaman, dusunce: 'x', sahibine: `Metin ${ne_zaman}`, ...ek }, { store: s, trigger: 'sahip' }); return s.db.prepare('SELECT due FROM intentions ORDER BY id DESC').get().due; };
  const an = (x) => Date.parse(`${x}:00+03:00`);
  assert.equal(kur('11 Mart 2027 sabah'), an('2027-03-11T09:00'));
  assert.equal(kur('12 Mart akşam'), an('2027-03-12T19:00'));
  assert.equal(kur('13 March afternoon'), an('2027-03-13T15:00'));
  assert.equal(kur('2027-03-14T23:59'), an('2027-03-14T23:59'));
  assert.throws(() => kur('2026-03-11T09:00'), /Bu zaman geçti: 2026-03-11T09:00/);
  assert.equal(kur('2027-03-10T08:00', { tekrar: 'gunluk' }), an('2027-03-11T08:00'));
  assert.equal(kur('2027-03-10T09:55'), an('2027-03-10T09:55')); // birkac dakikalik gecikme sorun degil
});
