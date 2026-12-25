// Kendiliginden mesajdaki tutar ve numara kayitlarda gecmeli; gecmiyorsa bir kez kaynagina baktirilir
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { sayilar, dayanaksizSayilar } from '../src/mind/dayanak.js';
import { tools } from '../src/hands/tools.js';

test('sayilar: tutar ve uzun numara alinir; saat, tarih, kucuk sayi ve hesaplanan toplam alinmaz', () => {
  assert.deepEqual(sayilar('Fatura 1.250,00 TL, son gün 15.01.2027 saat 14:30'), ['1250']);
  assert.deepEqual(sayilar('Arayan: 0555 000 11 22'), ['5550001122']);
  assert.deepEqual(sayilar('3 dosya geldi, 50 TL'), []);
  assert.deepEqual(sayilar('Toplam 4.300 TL ediyor'), []);
});

test('dayanaksizSayilar: yazim farki kaynagi bozmaz; kayitta olmayan bulunur', () => {
  const store = openDb(':memory:');
  store.remember({ kind: 'gercek', subject: 'Kira', text: 'Kira 12,5 bin TL' });
  store.db.prepare("INSERT INTO events (ts, source, kind, text) VALUES (?, 'bildirim', 'bildirim', ?)").run(store.now(), 'Elektrik faturası 1250,00 TL; 0 (555) 000-11-22');
  assert.deepEqual(dayanaksizSayilar(store, 'Kira 12.500 TL, elektrik 1.250 TL, arayan 0555 000 11 22'), []);
  assert.deepEqual(dayanaksizSayilar(store, 'Elektrik 1.520 TL'), ['1520']);
  assert.deepEqual(dayanaksizSayilar(store, 'Elektrik 1.520 TL', ['sayfada 1520 TL yazıyor']), []);
});

test('sahibine_soyle: dayanaksiz tutar bir kez durur, israr edilirse gider; acil ve sahip turu denetlenmez', async () => {
  const soyle = tools.find((t) => t.name === 'sahibine_soyle');
  const store = openDb(':memory:');
  const giden = [];
  const ctx = () => ({ gate, store, say: (m) => { giden.push(m); return {}; }, trigger: 'olay', event: { id: 1, ts: store.now(), source: 'bildirim', kind: 'bildirim', text: 'Kargo ücreti 180 TL' } });
  const gate = { store };
  const mesaj = 'Kargo ücreti 810 TL görünüyor.';
  assert.match(await soyle.run({ mesaj }, ctx()), /^Söylenmedi: 810 hiçbir kayıtta geçmiyor/);
  assert.equal(giden.length, 0);
  assert.doesNotMatch(String(await soyle.run({ mesaj }, ctx())), /hiçbir kayıtta/);
  assert.doesNotMatch(String(await soyle.run({ mesaj: 'Hesabından 9.999 TL çekildi!', aciliyet: 'acil' }, ctx())), /hiçbir kayıtta/);
  assert.doesNotMatch(String(await soyle.run({ mesaj: 'Kutu 777 TL' }, { ...ctx(), trigger: 'sahip' })), /hiçbir kayıtta/);
});
