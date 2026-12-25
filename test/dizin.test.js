import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';

test('son olaylar ve mesajlar dizinle okunur (butun gecmis taranmaz)', () => {
  const { db } = openDb(':memory:');
  const plan = (q, ...a) => db.prepare(`EXPLAIN QUERY PLAN ${q}`).all(...a).map((x) => x.detail).join(' ');
  assert.match(plan('SELECT * FROM events ORDER BY ts DESC, id DESC LIMIT ?', 10), /events_ts/);
  assert.doesNotMatch(plan('SELECT * FROM events ORDER BY ts DESC, id DESC LIMIT ?', 10), /TEMP B-TREE/);
  assert.match(plan("SELECT ts AS t FROM messages WHERE role = 'sahip' ORDER BY ts DESC LIMIT 1"), /messages_ts/);
});
