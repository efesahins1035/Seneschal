// Persona 15 (2026-12-08): Ekim'de "Haziran sonunda neredeydim?" sorusu cevapsiz kaldi: Antalya semineri hafizaya
// yazilmamisti, konusma 90 gun sinirinin disindaydi, biten gundem kalemi ve takvim aranmiyordu.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { tools } from '../src/hands/tools.js';

const ara = tools.find((t) => t.name === 'hafizada_ara');
const T = (s) => Date.parse(`${s}+03:00`);

test('hafizada_ara: eski konusma, biten gundem ve gecmis takvim bulunur', () => {
  const store = openDb(':memory:');
  store.now = () => T('2027-06-22T20:00:00');
  store.addMessage({ role: 'sahip', text: "28 Haziran - 2 Temmuz arası Antalya'da fizik semineri var, oradayım." });
  const g = store.addAgenda({ title: 'Antalya fizik semineri', due: T('2027-06-28T09:00:00'), note: '28 Haziran–2 Temmuz' });
  store.db.prepare("UPDATE agenda SET status = 'bitti' WHERE id = ?").run(g);
  store.set('takvim', { items: [{ title: 'Fizik öğretmenleri semineri', location: 'Antalya', start: T('2027-06-28T09:00:00'), end: T('2027-07-02T17:00:00') }] });
  store.now = () => T('2027-10-13T20:00:00');
  const r = ara.run({ sorgu: 'Haziran sonu neredeydim Antalya seminer' }, { store });
  assert.match(r, /Konuşmalardan:\n.*Antalya'da fizik semineri/);
  assert.match(r, /Gündemden \(bitenler dahil\):\n- Antalya fizik semineri .*\[bitti\]/);
  assert.match(r, /Takvimden:\n- .*Fizik öğretmenleri semineri · Antalya/);
});

// Persona 15 #6: "Temmuzu ozetle" sorusunda arama donemden bagimsiz 15 kayit + 8 parca dondurdu; Antalya ve Recep Bey
// mesaji gelmedi, bosluk Seneschal'in kendi eski tahminleriyle ("depozito teyitsiz") dolduruldu.
test('hafizada_ara: sorguda ay varsa o donemde sahibin soyledikleri ve giden mesajlar tarih sirasiyla gelir', () => {
  const store = openDb(':memory:');
  const yaz = (t, role, text) => { store.now = () => T(t); store.addMessage({ role, text }); };
  yaz('2027-06-20T20:00:00', 'sahip', 'Haziranda tatil planı yapalım mı acaba');
  yaz('2027-07-01T10:00:00', 'sahip', "Antalya'da seminerdeyim, cumaya dönerim");
  yaz('2027-07-04T20:00:00', 'sahip', "Recep Bey'e yaz: kontratı uzatmayacağız, 15 Temmuz'da çıkıyoruz");
  yaz('2027-07-15T21:00:00', 'sahip', 'Taşındık, yorgunum');
  yaz('2027-07-20T21:00:00', 'seneschal', 'Depozito teslimi hâlâ teyitsiz görünüyor; taşınma sonrası bakarsın.');
  yaz('2027-08-02T09:30:00', 'sahip', 'Ada doğdu, 3.200 gram');
  store.now = () => T('2027-07-04T20:01:00');
  store.addAction({ tool: 'baskasina_mesaj', args: { kisi: 'Recep Bey', mesaj: 'Kontratı uzatmayacağız; 15 Temmuz’da çıkıyoruz.' }, tier: 'sorarak', status: 'yapildi' });
  store.now = () => T('2027-07-28T20:00:00');
  const r = ara.run({ sorgu: 'Temmuz 2027 ay özeti taşınma' }, { store });
  const blok = r.split('Bu dönemde sahibinin söyledikleri')[1] || '';
  assert.match(blok, /Antalya'da seminerdeyim[\s\S]*Recep Bey'e yaz[\s\S]*Taşındık/, 'tarih sırasıyla');
  assert.doesNotMatch(blok.split('\n\n')[0], /Haziranda tatil|Ada doğdu/, 'dönem dışı yok');
  assert.match(r, /Bu dönemde giden:\n.*Recep Bey/);
  assert.match(r, /Sen \(kendi sözün, kaynak değil\): Depozito/);
});
