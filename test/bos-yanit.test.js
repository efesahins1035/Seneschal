// Model hicbir sey yazmadan ve yapmadan donerse olay sessizce kapanmaz: bir kez yeniden sorulur, sonra birakilir
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { Gate } from '../src/hands/gate.js';
import { think } from '../src/mind/think.js';

const model = (...cevaplar) => { const m = { name: 'sahte', gelen: [], chat: async (o) => { m.gelen.push(o.messages.at(-1).content); return { toolCalls: [], ...(cevaplar[m.gelen.length - 1] ?? { content: '' }) }; } }; return m; };
const kos = async (llm, ek = {}) => {
  const store = openDb(':memory:');
  const giden = [];
  const gate = new Gate({ store, say: async (t) => { giden.push(t); return {}; } });
  const ev = { id: 1, ts: store.now(), source: 'whatsapp', kind: 'mesaj', text: 'Kapıdayım, zili çalıyorum', data: null };
  const r = await think({ llm, store, gate, events: [ev], trigger: 'olay', ...ek });
  return { r, giden };
};

test('bos yanit: bir kez yeniden sorulur ve karar uygulanir', async () => {
  const llm = model({ content: '' }, { content: '', toolCalls: [{ id: 'a', name: 'sahibine_soyle', args: { mesaj: 'Kapıda biri var.' } }] }, { content: 'Söyledim.' });
  const { r, giden } = await kos(llm);
  assert.match(llm.gelen[1], /Boş yanıt/);
  assert.deepEqual(giden, ['Kapıda biri var.']);
  assert.equal(r.text, 'Söyledim.');
});

test('ikinci kez de bos gelirse donmez; arac kullandiktan sonraki bos bitis yeniden sorulmaz', async () => {
  const bos = model();
  await kos(bos);
  assert.equal(bos.gelen.length, 2);
  const isledi = model({ content: '', toolCalls: [{ id: 'a', name: 'kendime_not', args: { ne_zaman: '1 saat', metin: 'bak' } }] }, { content: '' });
  await kos(isledi);
  assert.equal(isledi.gelen.length, 2);
});
