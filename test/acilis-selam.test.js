// Acilis selami (2026-12-11): acilinca bos yeni sohbet ve sesli/yazili selam; dogmamissa hicbir sey
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { acilisSelami, yedekSelam } from '../src/mind/selam.js';

const kimlikli = () => {
  const store = openDb(':memory:');
  store.set('kimlik', { ad: 'Deneme', neden: 'deneme', dogum: Date.now() - 86400e3, koyan: 'kendisi', sahip: { ad: 'Sahip' } });
  return store;
};

test('acilis selami: eski sohbet yerine yeni bos sohbette, sesli cevap olarak', async () => {
  const store = kimlikli();
  const eski = store.newSession();
  store.addMessage({ role: 'sahip', text: 'dünkü konu', channel: 'web', oturum: eski.id });
  const giden = [];
  const metin = await acilisSelami({ store, llm: { chat: async () => ({ content: '"Merhaba Sahip, hoş geldin."\nfazla satır' }) }, say: async (t, o) => giden.push([t, o]) });
  assert.equal(metin, 'Merhaba Sahip, hoş geldin.');
  const aktif = store.activeSession();
  assert.notEqual(aktif.id, eski.id, 'yeni sohbet acildi');
  assert.equal(giden.length, 1);
  assert.equal(giden[0][1].oturum, aktif.id);
  assert.equal(giden[0][1].urgency, 'cevap');
  assert.equal(giden[0][1].sesli, true);
});

test('acilis selami: model ulasilamazsa saate gore duz selam; dogmamissa hic yok', async () => {
  const store = kimlikli();
  const giden = [];
  const metin = await acilisSelami({ store, llm: { chat: async () => { throw new Error('yok'); } }, say: async (t) => giden.push(t) });
  assert.match(metin, /^(Günaydın|Merhaba|İyi akşamlar) Sahip\.$/);
  assert.equal(giden.length, 1);
  assert.equal(yedekSelam('X', Date.parse('2026-12-11T09:00:00+03:00')), 'Günaydın X.');
  assert.equal(yedekSelam('X', Date.parse('2026-12-11T22:00:00+03:00')), 'İyi akşamlar X.');

  const bos = openDb(':memory:');
  assert.equal(await acilisSelami({ store: bos, llm: { chat: async () => ({ content: 'x' }) }, say: async () => { throw new Error('olmamali'); } }), null);
});
