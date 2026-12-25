// B31: gece yarisini asan konusmada dunku "yarın" bugunun yarini sanilmasin: gunler tarih satiriyla ayrilir
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { Gate } from '../src/hands/gate.js';
import { think } from '../src/mind/think.js';

const T = (s) => new Date(`${s}+03:00`).getTime();
async function gecmis(satirlar, simdi, metin) {
  const store = openDb(':memory:');
  for (const [t, role, text] of satirlar) { store.now = () => T(t); store.addMessage({ role, text }); }
  store.now = () => T(simdi);
  const id = store.addMessage({ role: 'sahip', text: metin }).id;
  let gelen;
  const llm = { name: 'sahte', chat: async ({ messages }) => { gelen = messages.map((m) => m.content); return { content: 'tamam', toolCalls: [] }; } };
  await think({ llm, store, gate: new Gate({ store, say: async () => ({}) }), events: [], trigger: 'sahip', userText: metin, ownerText: metin, messageId: id });
  return gelen;
}

test('gun degisince eski ve yeni gun isaretlenir', async () => {
  const g = await gecmis([['2027-05-21T23:20:00', 'sahip', 'kontrol ne zamandı'], ['2027-05-21T23:21:00', 'seneschal', 'Yarın 10:30.']], '2027-05-22T00:30:00', 'yarın ne var');
  assert.deepEqual(g.map((x) => x.replace(/^\[Sistem: (Aşağıdakiler 21 Mayıs Cuma|Buradan sonrası bugün, 22 Mayıs Cumartesi).*$/, '<$1>')),
    ['<Aşağıdakiler 21 Mayıs Cuma>', 'kontrol ne zamandı', 'Yarın 10:30.', '<Buradan sonrası bugün, 22 Mayıs Cumartesi>', 'yarın ne var']);
});

test('ayni gun icinde satir eklenmez', async () => {
  assert.deepEqual(await gecmis([['2027-05-21T14:00:00', 'sahip', 'selam']], '2027-05-21T14:05:00', 'naber'), ['selam', 'naber']);
});
