import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { seedMemory, tohumDili } from '../src/memory/index.js';

test('kurulum kayitlari panel diline gecer ve geri doner; sahibinin duzelttigi kalir', () => {
  const store = openDb(':memory:');
  seedMemory(store);
  const metin = () => store.db.prepare("SELECT text FROM memories WHERE kaynak = 'sistem' ORDER BY id").all().map((x) => x.text);
  const tr = metin();
  tohumDili(store, 'en');
  assert.ok(metin().every((t) => !/[çğışöü]/i.test(t)));
  assert.equal(store.db.prepare("SELECT COUNT(*) n FROM memories_fts WHERE memories_fts MATCH 'notifications'").get().n, 1);
  tohumDili(store, 'tr');
  assert.deepEqual(metin(), tr);
  store.db.prepare("UPDATE memories SET text = 'Beni sık sık uyar.' WHERE text = ?").run(tr[0]);
  tohumDili(store, 'en');
  assert.equal(metin()[0], 'Beni sık sık uyar.');
});
