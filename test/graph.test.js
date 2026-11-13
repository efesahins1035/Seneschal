import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { mindGraph } from '../src/mind/graph.js';

test('zihin haritası: katmanlar ve gerçek bağlar (olay→anı, aynı konu, konuşmada yazılan)', () => {
  const s = openDb(':memory:');
  let t = Date.parse('2026-10-18T10:00:00+03:00');
  s.now = () => t;
  const m1 = s.remember({ kind: 'kisi', subject: 'Zeynep', text: 'Takımdan, yazılımcı.', core: true, kaynak: 'sahip_acik' });
  t += 60e3;
  const m2 = s.remember({ kind: 'iliski', subject: 'zeynep', text: 'Kütüphanede çalışıyorlar.' });
  const ev = s.addEvent({ source: 'whatsapp', kind: 'mesaj', text: 'Zeynep: yarın kütüphane?' });
  s.addAction({ event_id: ev.id, tool: 'hatirla', args: {}, tier: 'serbest', status: 'yapildi', result: `Hafızaya yazıldı (#${m2}).` });
  s.addAction({ event_id: ev.id, tool: 'hatirla', args: {}, tier: 'serbest', status: 'golge', result: `Hafızaya yazıldı (#${m1}).` }); // yapilmamis: bag yok
  s.db.prepare('INSERT INTO konusmalar(start, "end", n, ozet) VALUES (?, ?, ?, ?)').run(t - 30 * 60e3, t + 10 * 60e3, 6, 'Zeynep konuştuk.');
  s.addMusing('Zeynep cevap bekliyor.');
  const g = mindGraph(s);
  const tur = Object.fromEntries(g.nodes.map((n) => [n.id, n.tur]));
  assert.equal(tur[`m${m1}`], 'temel');
  assert.equal(tur[`m${m2}`], 'ani');
  assert.equal(tur[`e${ev.id}`], 'olay');
  assert.ok(g.nodes.some((n) => n.tur === 'konusma') && g.nodes.some((n) => n.tur === 'icses'));
  const has = (a, b, kind) => g.links.some((l) => l.a === a && l.b === b && l.tur === kind);
  assert.ok(has(`e${ev.id}`, `m${m2}`, 'dogurdu'), 'olay anıyı doğurdu');
  assert.ok(!has(`e${ev.id}`, `m${m1}`, 'dogurdu'), 'yapılmamış eylem bağ sayılmaz');
  assert.ok(has(`m${m1}`, `m${m2}`, 'konu'), 'aynı konu (büyük-küçük harf farkı önemsiz)');
  assert.ok(g.links.some((l) => l.tur === 'konusma' && l.b === `m${m2}`), 'konuşma sırasında yazılan anı');
});
