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
  let istem = '';
  const metin = await acilisSelami({ store, llm: { chat: async (r) => { istem = r.messages[0].content; return { content: '"Merhaba Sahip, hoş geldin."\nfazla satır' }; } }, say: async (t, o) => giden.push([t, o]) });
  assert.equal(metin, 'Merhaba Sahip, hoş geldin.');
  // Saat yazi olarak gider ("[object Object]" degil): 19:04'te "Günaydın" dedi
  assert.match(istem, /saat \d{2}:\d{2}\.$/);
  const aktif = store.activeSession();
  assert.notEqual(aktif.id, eski.id, 'yeni sohbet acildi');
  assert.equal(giden.length, 1);
  assert.equal(giden[0][1].oturum, aktif.id);
  assert.equal(giden[0][1].urgency, 'cevap');
  assert.equal(giden[0][1].sesli, true);
});

test('acilis selami: onceki acilistan yalniz selam kalan sohbet silinir; sahibi yazdiysa kalir', async () => {
  const store = kimlikli();
  const llm = { chat: async () => ({ content: 'Selam.' }) };
  const say = async (t, o) => store.addMessage({ role: 'seneschal', text: t, channel: 'web', urgency: 'cevap', oturum: o.oturum });
  await acilisSelami({ store, llm, say });
  const ilk = store.activeSession().id;
  await acilisSelami({ store, llm, say });
  assert.equal(store.getSession(ilk), null, 'yalniz selamli sohbet silindi');
  const ikinci = store.activeSession().id;
  store.addMessage({ role: 'sahip', text: 'naber', channel: 'web', oturum: ikinci });
  await acilisSelami({ store, llm, say });
  assert.ok(store.getSession(ikinci), 'sahibin yazdigi sohbet kaldi');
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

test('acilis selami modelin hazir olmasini bekler; o sirada sahibi yazdiysa selam gonderilmez', async () => {
  const store = kimlikli();
  let hazirOl; let hazir = false;
  const bekle = new Promise((r) => { hazirOl = () => { hazir = true; r(); }; });
  const giden = [];
  const llm = { chat: async () => { if (!hazir) throw new Error('fetch failed'); return { content: 'Hoş geldin.' }; } };
  const p = acilisSelami({ store, llm, say: async (t) => giden.push(t), hazir: bekle });
  hazirOl();
  assert.equal(await p, 'Hoş geldin.');
  let ac2;
  const p2 = acilisSelami({ store, llm, say: async (t) => giden.push(t), hazir: new Promise((r) => { ac2 = r; }) });
  store.addMessage({ role: 'sahip', text: 'naber', channel: 'web', oturum: store.activeSession().id });
  ac2();
  assert.equal(await p2, null);
  assert.deepEqual(giden, ['Hoş geldin.']);
});
