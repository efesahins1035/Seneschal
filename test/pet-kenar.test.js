// Panel buyuyunce pet panelin ustunde kaliyor, onu ortuyordu (Efe, 2026-12-14): pet yandaki bosluga gecer, yer yoksa saklanir
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { ortuyor, kenarYeri } = createRequire(import.meta.url)('../pet/kenar.js');
const wa = { x: 0, y: 0, width: 1920, height: 1040 };
const pet = { x: 1596, y: 620, width: 300, height: 420 }; // sag alt kose

test('panel peti örtmüyorsa yerinde kalır', () => {
  assert.equal(ortuyor(pet, null), false);
  assert.equal(ortuyor(pet, { x: 100, y: 100, width: 1200, height: 800 }), false);
  assert.equal(ortuyor(pet, { x: 100, y: 100, width: 1520, height: 600 }), false); // kenara degiyor, az
});

test('panel büyüyüp peti örtünce yanındaki en yakın boşluğa geçer', () => {
  const panel = { x: 320, y: 0, width: 1450, height: 1040 };
  assert.equal(ortuyor(pet, panel), true);
  assert.deepEqual(kenarYeri(pet, panel, wa), { x: 12, y: 620 }); // sagda yer yok, solda var
  const sagda = { x: 0, y: 0, width: 1500, height: 1040 };
  assert.deepEqual(kenarYeri(pet, sagda, wa), { x: 1508, y: 620 });
});

test('panel tam ekransa gidecek yer yok: pet saklanır', () => {
  const tam = { x: -8, y: -8, width: 1936, height: 1056 };
  assert.equal(ortuyor(pet, tam), true);
  assert.equal(kenarYeri(pet, tam, wa), null);
});
