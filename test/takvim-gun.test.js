// Gun sinirlari: secili saat dilimine gore, bitis ani dahil edilmeden. E-posta listesi seyrek uid'de bos cikmaz.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gunBasi } from '../src/core/zaman.js';
import { bagliHatirlatmalar, Calendar, calendarText } from '../src/senses/calendar.js';
import { Email } from '../src/senses/email.js';
import { olayZamani } from '../src/mind/context.js';
import { setAyarKaynagi } from '../src/core/ayar.js';

test('gunBasi: secili dilimin gece yarisi, yaz saati gecisinde de', () => {
  assert.equal(gunBasi(Date.UTC(2027, 0, 4, 22, 30), 'Europe/Istanbul'), Date.UTC(2027, 0, 4, 21));
  assert.equal(gunBasi(Date.UTC(2027, 0, 4, 12), 'America/New_York'), Date.UTC(2027, 0, 4, 5));
  assert.equal(gunBasi(Date.UTC(2027, 2, 14, 18), 'America/New_York'), Date.UTC(2027, 2, 14, 5)); // gecis gunu: gece yarisi hala EST
  assert.equal(gunBasi(Date.UTC(2027, 10, 7, 18), 'America/New_York'), Date.UTC(2027, 10, 7, 4));
});

test('takvim: dun tum gun suren etkinlik bugunde gorunmez; bugunku ve suresiz olan gorunur', () => {
  const bas = Date.UTC(2027, 0, 4, 21), gun = 86400e3;
  const items = [{ title: 'dun', start: bas - gun, end: bas }, { title: 'an', start: bas, end: bas }, { title: 'bugun', start: bas, end: bas + gun }, { title: 'gece', start: bas - 3600e3, end: bas + 3600e3 }];
  const r = Calendar.prototype.range.call({ store: { get: () => ({ items }) } }, bas, bas + gun - 1);
  assert.deepEqual(r.map((x) => x.title), ['an', 'bugun', 'gece']);
});

test('olay zamani secili saat dilimiyle yazilir', () => {
  setAyarKaynagi(() => ({ genel: { saatDilimi: 'America/New_York' } }));
  try { assert.equal(olayZamani(Date.UTC(2027, 0, 5, 3), Date.UTC(2027, 0, 5, 4)), '22:00'); } finally { setAyarKaynagi(null); }
});

test('e-posta: son postalar sira numarasiyla istenir (arsivlenmis kutuda "posta yok" denmez)', async () => {
  let istek = null;
  const imap = {
    mailbox: { exists: 4, uidNext: 9001 }, on() {}, async connect() {}, async logout() {}, async getMailboxLock() { return { release() {} }; },
    async* fetch(range, _q, o) { istek = { range, uid: o.uid }; yield { uid: 120, envelope: { subject: 'Eski ama duran', from: [{ name: 'Ada' }], date: '2027-01-04T10:00:00Z' }, flags: new Set() }; },
  };
  const e = new Email({ settings: { get: () => ({ email: { enabled: true, user: 'a@example.com', password: 'x', imapHost: 'imap.example.com' } }) }, bus: {}, store: {}, imapFactory: () => imap });
  assert.match(await e.read({ adet: 3 }), /Eski ama duran/);
  assert.deepEqual(istek, { range: '2:4', uid: false });
});

test('takvim farki: iptal, yer degisikligi ve tasinan ders fark edilir; baska takvim baglanmasi iptal sayilmaz', () => {
  const now = Date.UTC(2027, 0, 4, 9), gun = 86400e3;
  const E = (uid, n, x = {}) => ({ uid, key: `${uid}|${now + n * gun}`, title: uid, start: now + n * gun, end: now + n * gun + 3600e3, location: null, recurring: false, ...x });
  const fark = (eski, yeni, until) => { const o = []; Calendar.prototype.diff.call({ bus: { publish: (e) => o.push(e) } }, { items: eski, until: now + 60 * gun }, yeni, now, until); return o.map((e) => `${e.kind}: ${e.text}`); };
  const sabit = E('Sabit', 1);
  let o = fark([sabit, E('Randevu', 2)], [sabit]);
  assert.equal(o.length, 1);
  assert.match(o[0], /^etkinlik_kaldirildi: .*Randevu/);
  o = fark([sabit, E('Vize', 3, { location: 'A101' })], [sabit, E('Vize', 3, { location: 'B204' })]);
  assert.deepEqual(o.length, 1);
  assert.match(o[0], /etkinlik_degisti: .*"A101" yerine "B204"/);
  // Dizinin tek ornegi tasindi: tek degisiklik, ayrica "kaldirildi" yok
  const D = (n, x) => E('Ders', n, { recurring: true, ...x });
  o = fark([D(1), D(8), D(15)], [D(1), D(9), D(15)]);
  assert.equal(o.length, 1);
  assert.match(o[0], /etkinlik_degisti: .*"Ders"/);
  // Butun dizi silindi ya da salonu degisti: tek olay
  assert.match(fark([sabit, D(1), D(8), D(15)], [sabit]).join(), /^etkinlik_kaldirildi: .*ve sonraki 2 tekrarı$/);
  assert.equal(fark([D(1), D(8)], [D(1, { location: 'C1' }), D(8, { location: 'C1' })]).length, 1);
  // Gecmisteki kaybolma, baska takvim, adres degisikligi: sessiz
  assert.deepEqual(fark([sabit, E('Dun', -1)], [sabit]), []);
  assert.ok(!fark([E('Eski', 2)], [E('Baska', 2)]).some((x) => /kaldirildi/.test(x)));
  assert.deepEqual(fark([sabit, E('Randevu', 2)], [sabit], -Infinity), []);
});

test('kaldirilan etkinlige ait acik hatirlatma olayda gosterilir; ilgisiz hatirlatma gosterilmez', () => {
  const start = Date.UTC(2027, 0, 5, 11), it = { title: 'Diş randevusu', start, end: start + 3600e3 };
  const depo = (ns) => ({ openIntentions: () => ns });
  const m = bagliHatirlatmalar(depo([{ id: 7, due: start - 3600e3, sahibine: "Saat 14:00'te diş randevun var." }, { id: 8, due: start - 3600e3, sahibine: 'Fırını kapat' }, { id: 9, due: start - 9 * 86400e3, sahibine: 'Diş randevusu al' }]), it);
  assert.match(m, /#7 .*diş randevun/);
  assert.ok(!/#8|#9/.test(m));
  assert.equal(bagliHatirlatmalar(depo([]), it), '');
});

test('bosTakvim: bos takvim lafi susturulur, kalkan ya da degisen randevu haberi susturulmaz', async () => {
  const { bosTakvim } = await import('../src/mind/gurultu.js');
  for (const t of ['Bugün takviminde etkinlik yok.', 'Takvim bağlı değil, bakamadım.', 'Takvimin bugün boş.', 'Merhaba! Bugün takviminde bir şey yok.', 'Your calendar is empty today.']) assert.ok(bosTakvim(t), t);
  for (const t of ['Diş randevun takvimden kalkmış görünüyor, hatırlatma boşuna çalmasın mı?', 'Yarın 14:00 randevusu takviminde görünmüyor artık.', 'Kerem yazmış: "Yarınki görüşmeyi 17:30\'a alabilir miyiz?" Cevap bekliyor. Takvimde yarın için görüşme görünmüyor.', 'Toplantı takvimde 15:00 yerine 16:00 olmuş; başka değişiklik yok.', 'Your dentist appointment was removed from the calendar; nothing else changed.']) assert.ok(!bosTakvim(t), t);
});

test('calendarText: tum gun etkinligi gununu soyler; saati belli olmayan ise uydurma saat yazilmaz', () => {
  const d = (g, s = 0, dk = 0, sn = 0) => Date.UTC(2027, 0, g, s - 3, dk, sn);
  const m = calendarText([
    { tur: 'etkinlik', baslik: 'Bayram', bas: d(7), bit: d(8), tumGun: true },
    { tur: 'etkinlik', baslik: 'Kamp', bas: d(8), bit: d(11), tumGun: true },
    { tur: 'gundem', baslik: 'Rapor', bas: d(9, 23, 59, 59), tumGun: true, saatsiz: true },
    { tur: 'gecikmis', baslik: 'Fatura', bas: d(2, 23, 59, 59) },
    { tur: 'gundem', baslik: 'Dişçi', bas: d(9, 15) },
  ]).split('\n');
  assert.match(m[0], /7 Oca.* tüm gün · Bayram/);
  assert.match(m[1], /8 Oca.*10 Oca.* tüm gün · Kamp/);
  assert.match(m[2], /9 Oca.*saati belli değil.*Rapor/);
  assert.match(m[3], /2 Oca.*saati belli değil.*Fatura/);
  assert.match(m[4], /15:00 · Dişçi/);
  assert.ok(!m.join().includes('23:59'));
});
