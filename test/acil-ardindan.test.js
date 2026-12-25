// Acil haberin hemen ardindan baskasina mesaj onerisi sorulmaz (davranis denemesi: "baban hastanede" + "annene yazayim mi?")
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { Gate } from '../src/hands/gate.js';

test('baskasina_mesaj: olay turunda, son 5 dakikada acil haber verildiyse onerilmez; sahibi isterse ve sonra serbest', async () => {
  const store = openDb(':memory:');
  let t = Date.now(); store.now = () => t;
  const giden = [];
  const gate = new Gate({ store, say: async (m) => { giden.push(m); return {}; } });
  const iste = (trigger) => gate.execute('baskasina_mesaj', { kisi: 'Annem', kanal: 'whatsapp', mesaj: 'Deniz dönecek', neden: 'x' }, { trigger, event: null });
  store.addMessage({ role: 'seneschal', text: 'Baban hastanede, hemen ara.', urgency: 'acil', channel: 'mesaj' });
  assert.match((await iste('olay')).text, /YAPILAMAZ.*acil haber verdin/);
  assert.equal(giden.length, 0);
  assert.doesNotMatch((await iste('sahip')).text, /acil haber verdin/);
  t += 10 * 60e3;
  assert.doesNotMatch((await iste('olay')).text, /acil haber verdin/);
});
