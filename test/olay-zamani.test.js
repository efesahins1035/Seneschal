// Persona 17: baglamdaki "son olaylar" yalniz saat gosteriyordu; dunku olay bugunku sanildi
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { olayZamani } from '../src/mind/context.js';

test('olayZamani: bugun yalniz saat, dun "dün", daha eski gun ve ay', () => {
  const now = new Date(2027, 0, 8, 9, 30).getTime();
  assert.equal(olayZamani(new Date(2027, 0, 8, 8, 5).getTime(), now), '08:05');
  assert.equal(olayZamani(new Date(2027, 0, 7, 9, 12).getTime(), now), 'dün 09:12');
  assert.match(olayZamani(new Date(2027, 0, 5, 11, 40).getTime(), now), /^5 Oca 11:40$/);
});
