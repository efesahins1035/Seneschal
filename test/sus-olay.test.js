// Persona 16 #1: sus acikken gelen onemli mesaj (Kaan: "markete ugrar misin") PAS ile kapandi; sus bitince hic soylenmedi
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { Bus } from '../src/core/bus.js';
import { seedMemory } from '../src/memory/index.js';
import { Gate } from '../src/hands/gate.js';
import { Mind } from '../src/mind/index.js';
import { nameSelf } from '../src/core/identity.js';

test('sus: dusunulecek olay sus boyunca bekler, sus bitince yeniden dikkatten gecmeden dusunulur', async () => {
  const store = openDb(':memory:');
  seedMemory(store);
  nameSelf(store, 'Timur', 'test');
  const gate = new Gate({ store, say: async () => {} });
  const bus = new Bus(store);
  let dikkat = 0;
  let dusunce = 0;
  const chat = async (req) => {
    const metin = JSON.stringify(req.messages);
    if (!req.tools?.length) {
      dikkat++;
      const id = Number(metin.match(/#(\d+) \[whatsapp/)?.[1]);
      return { content: JSON.stringify([{ id, onem: 6, dusun: true, neden: 'doğrudan istek' }]), toolCalls: [] };
    }
    dusunce++;
    return { content: 'PAS', toolCalls: [] };
  };
  const mind = new Mind({ store, bus, llm: { name: 'sahte', chat }, gate, say: async () => {}, tickMs: 1e9 });
  gate.setMuted(true);
  const ev = bus.publish({ source: 'whatsapp', kind: 'mesaj', text: 'WhatsApp — Kaan: "Akşam markete uğrar mısın"' });
  await mind.tick();
  const id = ev?.id ?? store.db.prepare('SELECT MAX(id) AS id FROM events').get().id;
  assert.equal(dikkat, 1);
  assert.equal(dusunce, 0, 'sus acikken dusunulmez');
  assert.equal(store.db.prepare('SELECT status FROM events WHERE id = ?').get(id).status, 'sus_bekliyor');
  await mind.tick();
  assert.equal(dusunce, 0, 'sus surerken bekler');
  gate.setMuted(false);
  await mind.tick();
  assert.equal(dikkat, 1, 'yeniden dikkatten gecmez');
  assert.equal(dusunce, 1, 'sus bitince dusunulur');
  assert.equal(store.db.prepare('SELECT status FROM events WHERE id = ?').get(id).status, 'dusunuldu');
  assert.deepEqual(store.get('sus_sonrasi', []), []);
  mind.stop?.();
});
