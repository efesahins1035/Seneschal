import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { seedMemory } from '../src/memory/index.js';
import { Gate } from '../src/hands/gate.js';
import { nameSelf } from '../src/core/identity.js';
import { ScreenBridge } from '../src/hands/screen.js';
import { think } from '../src/mind/think.js';

const JPG = 'A'.repeat(2000);

test('ekran köprüsü: pet teslim edince çözülür; istenmemiş ya da bozuk görüntü kabul edilmez; pet yoksa açık hata', async () => {
  const ui = [];
  const b = new ScreenBridge({ ui: (p) => ui.push(p) }, { timeoutMs: 50 });
  const p = b.request();
  assert.equal(ui[0].type, 'ekran-iste');
  assert.equal(b.deliver({ id: 'baska', mime: 'image/jpeg', data: JPG }), false, 'istenmemiş kimlik');
  assert.equal(b.deliver({ id: ui[0].id, mime: 'image/jpeg', data: JPG }), true);
  assert.deepEqual(await p, { mime: 'image/jpeg', data: JPG });
  const bad = b.request();
  b.deliver({ id: ui[1].id, mime: 'image/png', data: '<svg>' });
  await assert.rejects(bad, /bozuk/);
  await assert.rejects(b.request(), /petin açık olması lazım/, 'pet yoksa zaman aşımı');
});

test('ekrana_bak: sadece sahibi isteyince; görüntü bir sonraki adımda görme modeline gider', async () => {
  const store = openDb(':memory:');
  seedMemory(store);
  nameSelf(store, 'Timur', 'test');
  const gate = new Gate({ store, say: async () => {} });
  gate.services = { screen: { request: async () => ({ mime: 'image/jpeg', data: JPG }) } };
  const kendi = await gate.execute('ekrana_bak', {}, { trigger: 'olay' });
  assert.equal(kendi.ok, false, 'kendi kendine bakamaz');
  const reqs = [];
  const script = [{ content: '', toolCalls: [{ id: 'c1', name: 'ekrana_bak', args: {} }] }, { content: 'VS Code açık, zihin.js dosyası.', toolCalls: [] }];
  const llm = { name: 's', chat: async (r) => { reqs.push(r); return script.shift(); } };
  const r = await think({ llm, store, gate, events: [{ id: null, source: 'web', kind: 'sahip_mesaji', text: 'ekranıma bak' }], trigger: 'sahip', userText: 'ekranıma bak' });
  assert.equal(r.text, 'VS Code açık, zihin.js dosyası.');
  assert.equal(reqs[0].role, 'sohbet');
  assert.equal(reqs[1].role, 'gorsel', 'görüntü gelince görme modeli');
  assert.equal(reqs[1].messages.at(-1).images[0].data, JPG);
  const kayit = store.recentActions(5).find((a) => a.tool === 'ekrana_bak' && a.status === 'yapildi');
  assert.ok(kayit && !String(kayit.result).includes(JPG), 'görüntü kayda girmez');
});
