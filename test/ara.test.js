// Liste aramasi: db.search (beyaz listeli, parametreli, LIKE joker kacisli) ve GET /api/ara
import { bosPort } from './bos-port.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import { openDb } from '../src/core/db.js';
import { Bus } from '../src/core/bus.js';

const D = 86400e3;
function seeded() {
  const store = openDb(':memory:');
  const T = Date.parse('2026-11-10T12:00:00Z');
  store.now = () => T;
  store.addEvent({ source: 'dosya', kind: 'x', text: 'Rapor.pdf indirildi', ts: T - 1000 });
  store.addEvent({ source: 'eposta', kind: 'x', text: 'Yüzde %50 indirim', ts: T - 3 * D });
  store.addEvent({ source: 'eposta', kind: 'x', text: 'alt_çizgi testi', ts: T - 20 * D });
  const e = store.addEvent({ source: 'takvim', kind: 'x', text: 'Toplantı yarın', ts: T - 2000 });
  store.markEvent(e.id, { status: 'not_edildi' });
  store.addAction({ tool: 'hatirla', args: { text: 'sınav tarihi' }, tier: 'serbest', status: 'yapildi' });
  store.addAction({ tool: 'eposta_gonder', args: { to: 'a' }, tier: 'onay', status: 'engellendi', reason: 'sınav' });
  store.addMusing('Bugün sınav var galiba');
  store.addAgenda({ title: 'Fizik sınavı', note: 'hazırlan' });
  store.remember({ kind: 'kisi', subject: 'Ali', text: 'Arkadaşı', core: true, kaynak: 'sahip_acik' });
  store.remember({ kind: 'tercih', subject: 'Kahve', text: 'sade içer' });
  return store;
}

test('ara: q ile eşleşme, boş q hepsini getirir', () => {
  const s = seeded();
  assert.equal(s.search({ tur: 'olay', q: 'rapor' }).length, 1);
  assert.equal(s.search({ tur: 'olay' }).length, 4);
  assert.equal(s.search({ tur: 'eylem', q: 'sınav' }).length, 2); // args + reason
  assert.equal(s.search({ tur: 'ic', q: 'sınav' }).length, 1);
  assert.equal(s.search({ tur: 'gundem', q: 'fizik' }).length, 1);
  assert.equal(s.search({ tur: 'hafiza', q: 'ali' }).length, 1);
});

test('ara: % ve _ joker değil, düz karakter', () => {
  const s = seeded();
  assert.equal(s.search({ tur: 'olay', q: '%' }).length, 1);
  assert.equal(s.search({ tur: 'olay', q: '_' }).length, 1);
  assert.equal(s.search({ tur: 'olay', q: '5_ indirim' }).length, 0);
  assert.equal(s.search({ tur: 'olay', q: "x' OR 1=1 --" }).length, 0);
});

test('ara: bilinmeyen tür 400', () => {
  const s = seeded();
  assert.throws(() => s.search({ tur: 'sqlite_master' }), (e) => e.code === 400);
  assert.throws(() => s.search({ tur: 'olay; DROP TABLE events' }), (e) => e.code === 400);
});

test('ara: durum ve kaynak filtresi (virgülle çoklu), parametreli', () => {
  const s = seeded();
  assert.equal(s.search({ tur: 'olay', durum: 'not_edildi' }).length, 1);
  assert.equal(s.search({ tur: 'olay', durum: 'not_edildi,yeni' }).length, 4);
  assert.equal(s.search({ tur: 'olay', kaynak: 'eposta' }).length, 2);
  assert.equal(s.search({ tur: 'olay', kaynak: "eposta' OR '1'='1" }).length, 0);
  assert.equal(s.search({ tur: 'eylem', durum: 'engellendi' }).length, 1);
  assert.equal(s.search({ tur: 'eylem', kaynak: 'hatirla' }).length, 1);
  assert.equal(s.search({ tur: 'hafiza', durum: 'kisi' }).length, 1);
  assert.equal(s.search({ tur: 'hafiza', kaynak: 'cekirdek' }).length, 1);
  assert.equal(s.search({ tur: 'hafiza', kaynak: 'normal' }).length, 1);
});

test('ara: gün filtresi ve limit', () => {
  const s = seeded();
  assert.equal(s.search({ tur: 'olay', gun: 1 }).length, 2);
  assert.equal(s.search({ tur: 'olay', gun: 7 }).length, 3);
  assert.equal(s.search({ tur: 'olay', limit: 2 }).length, 2);
  assert.equal(s.search({ tur: 'olay', limit: 99999 }).length, 4);
  assert.equal(s.search({ tur: 'olay' })[0].text, 'Rapor.pdf indirildi'); // yeni önce
});

test('ara: GET /api/ara (bilinmeyen tür 400, sonuç doğru)', async () => {
  const { startWeb } = await import('../src/channels/web.js');
  const store = seeded();
  const port = await bosPort();
  const app = { store, bus: new Bus(store), gate: { muted: false, permList: () => [] }, version: 't', llm: { name: 'x' },
    settings: { get: () => ({}), view: () => ({}) }, status: { startedAt: Date.now() }, watchedDirs: () => [], dataDir: os.tmpdir() };
  const server = await startWeb({ port, app });
  try {
    const get = async (qs) => { const r = await fetch(`http://127.0.0.1:${port}/api/ara?${qs}`); return { code: r.status, body: await r.json() }; };
    let r = await get('tur=olay&q=rapor');
    assert.equal(r.code, 200);
    assert.equal(r.body.sonuc.length, 1);
    r = await get('tur=baska');
    assert.equal(r.code, 400);
    r = await get('tur=olay&q=%25');
    assert.equal(r.body.sonuc.length, 1);
  } finally { server.close(); server.closeAllConnections?.(); }
});

test('ara: Türkçe I/İ/ı/i katlaması', () => {
  const s = openDb(':memory:');
  s.addEvent({ source: 'a', kind: 'x', text: 'İstanbul yolu' });
  s.addEvent({ source: 'a', kind: 'x', text: 'IŞIK yandı' });
  s.addEvent({ source: 'a', kind: 'x', text: 'ışık söndü' });
  s.addEvent({ source: 'a', kind: 'x', text: 'ISPARTA seyahati' });
  assert.equal(s.search({ tur: 'olay', q: 'istanbul' }).length, 1);
  assert.equal(s.search({ tur: 'olay', q: 'İSTANBUL' }).length, 1);
  assert.equal(s.search({ tur: 'olay', q: 'ışık' }).length, 2);
  assert.equal(s.search({ tur: 'olay', q: 'IŞIK' }).length, 2);
  assert.equal(s.search({ tur: 'olay', q: 'isparta' }).length, 1);
  assert.equal(s.search({ tur: 'olay', q: '%' }).length, 0);
});

test('ara: oturum aramasında Türkçe katlama', () => {
  const s = openDb(':memory:');
  s.addMessage({ role: 'sahip', text: 'İstanbul biletleri' });
  assert.equal(s.listSessions({ q: 'istanbul' }).length, 1);
  assert.equal(s.listSessions({ q: 'BİLET' }).length, 1);
});
