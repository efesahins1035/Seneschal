import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as mola from '../src/mind/mola.js';
import { openDb } from '../src/core/db.js';
import { setAyarKaynagi } from '../src/core/ayar.js';

const dk = 60e3;
const an = (s) => Date.parse(`2027-01-${s}:00+03:00`);
const depo = (t) => { const s = openDb(':memory:'); s.now = () => t; return s; };

test('odak: bilgisayar uyuduysa ara sayilir, odak yeniden baslar', () => {
  let o = null;
  for (let i = 0; i <= 30; i++) o = mola.odakAdim(o, { now: i * dk, idle: 5, app: 'Figma' }).odak;
  assert.ok(mola.odaktaMi(o, 30 * dk));
  const r = mola.odakAdim(o, { now: 210 * dk, idle: 5, app: 'Figma' });
  assert.equal(r.mola, true);
  assert.equal(mola.odaktaMi(r.odak, 210 * dk), false);
});

test('gece kapanan bilgisayarda bekleyen haber sabah kaybolmaz; o gune bagli olan soylenmez', () => {
  const s = depo(an('05T19:50'));
  for (const m of ['Ev sahibin yazdı: yarın 10:00’da tesisatçı geliyor.', 'Saat 21:00’de vardiyan var.', 'Zeynep soruyor: bu akşam müsait misin?']) mola.birak(s, { mesaj: m });
  assert.deepEqual(mola.teslimAl(s, { mola: true, now: an('06T09:30') }).map((x) => x.mesaj), ['Ev sahibin yazdı: bugün 10:00’da tesisatçı geliyor.']);
  mola.birak(s, { mesaj: 'Ev sahibin yazdı: kira.' });
  assert.equal(mola.teslimAl(s, { mola: true, now: an('08T09:30') }).length, 0, 'iki gün sonra bayat');
});

test('Ingilizce bekleyen mesaj: goreli gun ve kalan sure soylendigi ana gore', () => {
  assert.equal(mola.zamanKaydir("Your exam is tomorrow. Today's class moved.", an('05T20:00'), an('06T09:00')), "Your exam is today. Yesterday's class moved.");
  assert.equal(mola.zamanKaydir('Mia asks about tonight', an('05T20:00'), an('06T09:00')), 'Mia asks about last night');
  assert.equal(mola.kalanDuzelt('Meeting in 50 minutes', 0, 20 * dk), 'Meeting in 30 minutes');
  assert.equal(mola.kalanDuzelt('3 hours left until the deadline', 0, 60 * dk), '2 hours left until the deadline');
  assert.equal(mola.kalanDuzelt('You walked 50 minutes', 0, 20 * dk), 'You walked 50 minutes');
  setAyarKaynagi(() => ({ genel: { dil: 'en' } }));
  try { assert.match(mola.birlestir([{ mesaj: 'a' }, { mesaj: 'b' }]).mesaj, /^A few things came up/); } finally { setAyarKaynagi(null); }
});
