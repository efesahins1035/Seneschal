import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { tidy, tidyIfDue } from '../src/core/maintenance.js';

test('bakım: değeri geçmişi temizler; konuşma, eylem kaydı ve hafıza kalır', () => {
  const store = openDb(':memory:');
  const now = Date.parse('2026-12-01T12:00:00+03:00');
  const old = now - 40 * 86400e3;
  store.addEvent({ source: 'dosya', kind: 'x', text: 'eski önemsiz', data: { b: 1 }, ts: old });
  const keep = store.addEvent({ source: 'web', kind: 'x', text: 'eski düşünülmüş', data: { buyuk: 'veri' }, ts: old });
  store.markEvent(1, { status: 'not_edildi' });
  store.markEvent(keep.id, { status: 'dusunuldu' });
  const fresh = store.addEvent({ source: 'dosya', kind: 'x', text: 'yeni önemsiz', data: { b: 2 }, ts: now - 86400e3 });
  store.markEvent(fresh.id, { status: 'not_edildi' });
  for (let i = 0; i < 310; i++) store.addMusing(`düşünce ${i}`);
  store.now = () => old;
  const n1 = store.addIntention({ due: old, text: 'eski not' });
  store.finishIntention(n1);
  store.addMessage({ role: 'sahip', text: 'eski konuşma' });
  store.remember({ kind: 'gercek', subject: 'x', text: 'eski anı' });
  store.now = () => now - 70 * 86400e3; // kapanmis gundem 60 gunden eski olmali
  const g = store.addAgenda({ title: 'eski sınav' });
  store.updateAgenda(g, { status: 'bitti' });
  store.now = () => old;
  const g2 = store.addAgenda({ title: '40 gün önce biten' });
  store.updateAgenda(g2, { status: 'bitti' });
  store.now = () => now;

  const r = tidy(store);
  assert.deepEqual(r, { olay: 1, olayVerisi: 1, icSes: 10, not: 1, gundem: 1 });
  const ev = store.recentEvents(10);
  assert.deepEqual(ev.map((e) => e.text).sort(), ['eski düşünülmüş', 'yeni önemsiz']);
  assert.equal(ev.find((e) => e.text === 'eski düşünülmüş').data, null, 'metin kalır, ham veri gider');
  assert.equal(store.recentMusings(1000).length, 300);
  assert.equal(store.recentMessages(10).length, 1, 'konuşma silinmez');
  assert.ok(store.allMemories().some((m) => m.text === 'eski anı'), 'hafıza silinmez');
  assert.equal(tidyIfDue(store), null, 'günde bir kez');
  store.now = () => now + 86400e3 + 1;
  assert.ok(tidyIfDue(store));
});

test('bağlam: temel anılar en önemli ve güncel 25 ile sınırlı', () => {
  const store = openDb(':memory:');
  for (let i = 0; i < 40; i++) store.remember({ kind: 'gercek', subject: `s${i}`, text: `temel ${i}`, core: true, kaynak: 'sahip_acik', weight: i === 3 ? 5 : 1 });
  const core = store.coreMemories();
  assert.equal(core.length, 25);
  assert.ok(core.some((m) => m.text === 'temel 3'), 'ağırlığı yüksek olan kalır');
});
