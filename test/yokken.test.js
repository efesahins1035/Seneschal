// "Sen yokken": uzun aradan donuste zihne verilen ozet (mind/yokken.js) ve ritim olayina eklenmesi.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { yokkenOzeti } from '../src/mind/yokken.js';
import { rhythmStep } from '../src/senses/rhythm.js';

test('yokken: söylediklerin, önemli olaylar ve bekleyen izinler; tepki verdiklerin tekrar edilmez', () => {
  const store = openDb(':memory:');
  const since = store.now() - 2 * 3600e3;
  const a = store.addMessage({ role: 'seneschal', text: 'Hocadan e-posta: vize salonu değişti, A105.', channel: 'mesaj', urgency: 'normal' });
  const b = store.addMessage({ role: 'seneschal', text: 'Kargo bugün geliyor.', channel: 'mesaj', urgency: 'normal' });
  store.setMessageMeta(b.id, { tepki: 'iyi' });
  store.addMessage({ role: 'seneschal', text: 'cevap', channel: 'web', urgency: 'cevap' });
  const e = store.addEvent({ source: 'whatsapp', kind: 'mesaj', text: 'Ayşe: rapor hazır' });
  store.markEvent(e.id ?? e, { status: 'dusunuldu', salience: 7, why: '' });
  const d = store.addEvent({ source: 'dosya', kind: 'dosya', text: 'önemsiz.tmp' });
  store.markEvent(d.id ?? d, { status: 'dusunuldu', salience: 2, why: '' });
  store.addAction({ tool: 'baskasina_mesaj', args: { kisi: 'Ayşe', mesaj: 'tamam' }, tier: 'sorarak', status: 'onay_bekliyor' });
  const t = yokkenOzeti(store, since);
  assert.match(t, /sana 2 şey söyledin: "Hocadan e-posta: vize salonu değişti, A105\."/);
  assert.match(t, /gördüğü belli değil/);
  assert.doesNotMatch(t, /Kargo/);
  assert.match(t, /önemli gördüğün 1 olay oldu \(1 WhatsApp\)/);
  assert.match(t, /1 izin sorun cevap bekliyor/);
  assert.ok(a.id);
});

test('yokken: kısa arada boş, hiçbir şey olmadıysa söyler', () => {
  const store = openDb(':memory:');
  assert.equal(yokkenOzeti(store, store.now() - 10 * 60e3), '');
  assert.equal(yokkenOzeti(store, store.now() - 3 * 3600e3), 'Sen yokken önemli bir şey olmadı.');
});

test('ritim: dönüş ve aradan sonra gün başı olayı aranın başlangıcını taşır', () => {
  const now = new Date('2026-11-23T14:00:00+03:00').getTime();
  const { events } = rhythmStep({ lastDay: '2026-11-23', prevIdle: 3 * 3600, at: now - 60e3 }, { now, idle: 10 });
  const donus = events.find((x) => x.kind === 'donus');
  assert.ok(donus, JSON.stringify(events));
  assert.ok(Math.abs(donus.since - (now - (3 * 3600 + 50) * 1000)) < 5000);
});
