// Persona 17: baglamdaki "son olaylar" yalniz saat gosteriyordu; dunku olay bugunku sanildi
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { olayZamani } from '../src/mind/context.js';

test('olayZamani: bugun yalniz saat, dun "dün", daha eski gun ve ay', () => {
  const now = Date.parse('2027-01-08T09:30:00+03:00');
  assert.equal(olayZamani(Date.parse('2027-01-08T08:05:00+03:00'), now), '08:05');
  assert.equal(olayZamani(Date.parse('2027-01-07T09:12:00+03:00'), now), 'dün 09:12');
  assert.match(olayZamani(Date.parse('2027-01-05T11:40:00+03:00'), now), /^5 Oca 11:40$/);
});
