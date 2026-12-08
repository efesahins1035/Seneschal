// Persona 15 (2026-12-08): 19 Mayis'ta "Yarin 10:30'da kontrol var" dedi; 21 Mayis gun basinda bu sozu yeniden okuyup
// takvimde 20 Mayis olan kontrolu 22 Mayis diye gundeme ekledi ve yanlis gun hatirlatti. Ayni kayma tasinmada da oldu.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { tools } from '../src/hands/tools.js';
import { summarize } from '../src/mind/sessions.js';

const ekle = tools.find((t) => t.name === 'gundem_ekle');
const T = (s) => Date.parse(`${s}+03:00`);

function kur() {
  const store = openDb(':memory:');
  store.set('takvim', { items: [{ title: 'Gizem - kadın doğum kontrolü', start: T('2027-05-20T10:30:00'), end: T('2027-05-20T11:30:00') }] });
  store.now = () => T('2027-05-21T07:00:00');
  return store;
}

test('gundem_ekle: takvimdeki is baska gun yazilirsa arka planda acilmaz', () => {
  const store = kur();
  assert.match(ekle.run({ baslik: 'Gizem’in kadın doğum kontrolü', ne_zaman: '2027-05-22T10:30' }, { store, trigger: 'olay' }), /Açmadın: takvimde/);
  assert.equal(store.openAgenda(10).length, 0);
});

test('gundem_ekle: takvimle ayni gun ya da sahibin istegi eklenir', () => {
  const store = kur();
  store.now = () => T('2027-05-18T07:00:00');
  assert.match(ekle.run({ baslik: 'Gizem’in kadın doğum kontrolü', ne_zaman: '2027-05-20T10:30' }, { store, trigger: 'olay' }), /Gündeme eklendi/);
  const s2 = kur();
  assert.match(ekle.run({ baslik: 'Gizem’in kadın doğum kontrolü', ne_zaman: '2027-05-22T10:30' }, { store: s2, trigger: 'sahip' }), /Gündeme eklendi/);
});

test('konusma ozeti: satirlar gun adiyla gider, "yarin" tarihe cevrilebilir', async () => {
  const store = openDb(':memory:');
  let giden = '';
  const llm = { chat: async (o) => { giden = o.messages[0].content + o.system; return { content: '20 Mayıs kontrolünü konuştuk.' }; } };
  await summarize({ llm, store, seg: [{ ts: T('2027-05-19T18:30:00'), role: 'seneschal', channel: 'web', text: 'Yarın 10:30’da Gizem’in kontrolü var.' }] });
  assert.match(giden, /19 Mayıs Çarşamba 18:30 Sen: Yarın 10:30/);
  assert.match(giden, /tarihi yaz/);
});
