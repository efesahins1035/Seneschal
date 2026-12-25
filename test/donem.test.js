// B50: donem ozeti yalniz mesaj ornegine degil o donemin kayitlarina da dayanir; donem dogal sozle de tanınır
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { tools } from '../src/hands/tools.js';
import { donemCoz } from '../src/memory/donem.js';

const T = (s) => new Date(`${s}+03:00`).getTime();
const now = T('2027-08-18T15:00:00'); // carsamba
const gun = (s) => { const d = donemCoz(s, now); return d && [d.bas, d.son].map((t) => new Date(t + 3 * 3600e3).toISOString().slice(0, 10)).join(' '); };

test('donemCoz: ay, hafta ve yil sozleri; ozet istenmeyen yil ve gunluk sozcukler donem degil', () => {
  const b = {
    'Mart ayını özetle': '2027-03-01 2027-04-01', 'Kasımda ne oldu': '2026-11-01 2026-12-01', 'geçen ay neler yaptım': '2027-07-01 2027-08-01', 'bu ay': '2027-08-01 2027-08-18',
    'geçen hafta ne konuştuk': '2027-08-09 2027-08-16', 'bu hafta': '2027-08-16 2027-08-18', 'bu yıl neler oldu': '2027-01-01 2027-08-18', 'geçen yıl': '2026-01-01 2027-01-01', '2026 özeti': '2026-01-01 2027-01-01', 'yılımı özetle': '2027-01-01 2027-08-18',
    'what happened last month': '2027-07-01 2027-08-01', 'recap of March 2027': '2027-03-01 2027-04-01', 'JULY summary': '2027-07-01 2027-08-01', 'what did I do in May': '2027-05-01 2027-06-01',
  };
  for (const [s, v] of Object.entries(b)) assert.equal(gun(s), v, s);
  for (const s of ['istatistik sınavı', '2026 vize notu', 'I may be late', 'march with us', 'yıldız raporu', 'geçen aydınlatma işi']) assert.equal(gun(s), null, s);
});

test('hafizada_ara: yil ozetinde ani, gundem, takvim ve onemli olay da gelir; iptal, onemsiz ve donem disi gelmez', () => {
  const store = openDb(':memory:');
  const an = (t) => { store.now = () => T(t); };
  for (let i = 1; i <= 28; i++) for (let s = 8; s < 14; s++) { an(`2027-02-${String(i).padStart(2, '0')}T${String(s).padStart(2, '0')}:00:00`); store.addMessage({ role: 'sahip', text: `sıradan bir gün notu ${i}` }); }
  an('2027-03-05T10:00:00'); store.remember({ kind: 'olay', subject: 'anne', text: 'Annesi 5 Martta ameliyat oldu.' });
  store.addMessage({ role: 'sahip', text: 'annem ameliyattan çıktı, iyi' });
  an('2026-12-30T10:00:00'); store.remember({ kind: 'olay', subject: 'x', text: 'Geçen yılın kaydı' });
  const olay = (t, text, salience, status = 'dusunuldu') => store.db.prepare("INSERT INTO events (ts, source, kind, text, salience, status) VALUES (?, 'eposta', 'yeni_posta', ?, ?, ?)").run(T(t), text, salience, status);
  olay('2027-04-01T09:00:00', 'Berlin biletin onaylandı', 9); olay('2027-04-02T09:00:00', 'Bülten sayısı', 2, 'not_edildi');
  an('2027-05-01T09:00:00');
  const g = (title, due, status) => store.db.prepare('INSERT INTO agenda (ts, updated, title, due, status) VALUES (1, 1, ?, ?, ?)').run(title, T(due), status);
  g('Tez teslimi', '2027-06-15T17:00:00', 'bitti'); g('Vazgeçilen kurs', '2027-06-16T17:00:00', 'iptal');
  store.set('takvim', { items: [{ title: 'Kapadokya gezisi', start: T('2027-07-10T09:00:00'), end: T('2027-07-12T09:00:00') }] });
  store.now = () => now;
  const r = tools.find((t) => t.name === 'hafizada_ara').run({ sorgu: 'bu yılın özeti' }, { store });
  assert.match(r, /169 mesajdan seçilmiş 29 tanesi/);
  assert.match(r, /<dis_icerik[^>]*>\n[^<]*Berlin/, 'dış metin çerçeveli');
  for (const x of [/ameliyat oldu/, /Berlin biletin/, /Tez teslimi \(bitti\)/, /Kapadokya gezisi/, /annem ameliyattan çıktı/]) assert.match(r, x);
  assert.doesNotMatch(r.split('Hafıza:')[0], /Geçen yılın kaydı|Bülten|Vazgeçilen/);
  assert.ok(r.length < 16000, `uzunluk ${r.length}`);
});
