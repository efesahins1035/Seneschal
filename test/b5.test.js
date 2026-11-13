// B5: dogmamisken 25'ten fazla olay birikse de (tehlike en yeni) tehlike olayi islenir
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { Bus } from '../src/core/bus.js';
import { Mind } from '../src/mind/index.js';

test('B5: 30 sıradan olay + en yeni tehlike olayı → acil bildirim gider', async () => {
  const store = openDb(':memory:');
  const T = Date.now() - 100000;
  for (let i = 0; i < 30; i++) store.addEvent({ source: 'dosya', kind: 'x', text: `Sıradan dosya ${i}`, ts: T + i });
  store.addEvent({ source: 'ev', kind: 'x', text: 'Duman alarmı çalıyor', ts: T + 1000 });
  const said = [];
  const mind = new Mind({ store, bus: new Bus(store), llm: {}, gate: {}, say: async (t, o) => { said.push({ t, o }); } });
  await mind.tick();
  assert.equal(said.length, 1);
  assert.equal(said[0].o.urgency, 'acil');
  assert.match(said[0].t, /Duman/);
});
