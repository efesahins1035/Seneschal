// Yarida kalan eylemler: kapanista 'yapiliyor' kalanlar acilista 'hata' olur
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';

test('yaridaKalanlariKapat: yapiliyor → hata + metin; digerleri degismez', () => {
  const s = openDb(':memory:');
  const a = s.addAction({ tool: 't', args: {}, tier: 'onay', status: 'yapiliyor' });
  const b = s.addAction({ tool: 't', args: {}, tier: 'onay', status: 'yapildi', result: 'tamam' });
  const c = s.addAction({ tool: 't', args: {}, tier: 'onay', status: 'onay_bekliyor' });
  assert.equal(s.yaridaKalanlariKapat(), 1);
  assert.equal(s.action(a).status, 'hata');
  assert.match(s.action(a).result, /yarıda kaldı \(uygulama kapandı\)/);
  assert.equal(s.action(b).status, 'yapildi');
  assert.equal(s.action(b).result, 'tamam');
  assert.equal(s.action(c).status, 'onay_bekliyor');
  assert.equal(s.yaridaKalanlariKapat(), 0);
});
