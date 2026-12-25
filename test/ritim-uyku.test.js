import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rhythmStep, focusStep } from '../src/senses/rhythm.js';

const DK = 60e3;
const an = (s) => Date.parse(`2027-01-${s}:00+03:00`);

test('odak: bilgisayar uyuyup uyaninca eski uygulama araliksiz calisilmis sayilmaz', () => {
  let s = {};
  for (let i = 0; i <= 20; i++) s = focusStep(s, { now: an('05T14:00') + i * DK, idle: 5, app: 'Figma' });
  assert.equal(s.cur.since, an('05T14:00'));
  s = focusStep(s, { now: an('05T17:30'), idle: 5, app: 'Figma' });
  assert.equal(s.cur.since, an('05T17:30'));
  assert.ok(s.apps.Figma < 25 * 60);
});

test('odak: gece yarisi suren calismayi bolmez, gunluk sayim yeniden baslar', () => {
  let s = {};
  for (let i = 0; i <= 30; i++) s = focusStep(s, { now: an('05T23:45') + i * DK, idle: 5, app: 'Figma' });
  assert.equal(s.cur.since, an('05T23:45'));
  assert.ok(s.apps.Figma <= 16 * 60);
  assert.equal(s.dun.day, '2027-01-05');
});

test('ritim: sabahlayan biri 05:00te gune baslamis sayilmaz; ara verince ya da 09:00da sayilir', () => {
  const gez = (bas, bit, s) => { const o = []; for (let t = bas; t <= bit; t += DK) { const r = rhythmStep(s, { now: t, idle: 5 }); s = r.state; o.push(...r.events.map((e) => [e.kind, new Date(t + 3 * 3600e3).toISOString().slice(11, 16)])); } return { o, s }; };
  const a = gez(an('05T10:00'), an('06T08:59'), {});
  assert.deepEqual(a.o.map((x) => x[0]), ['gun_basi', 'aksam']);
  assert.deepEqual(gez(an('06T09:00'), an('06T09:10'), a.s).o, [['gun_basi', '09:00']]);
  // 06:00'da yatip 11:00'de kalkan
  const b = gez(an('05T10:00'), an('06T06:00'), {});
  assert.deepEqual(gez(an('06T11:00'), an('06T11:05'), b.s).o, [['gun_basi', '11:00']]);
  // Erken kalkan (uyumus): 06:00'da hemen
  const c = gez(an('05T10:00'), an('05T23:00'), {});
  assert.deepEqual(gez(an('06T06:00'), an('06T06:05'), c.s).o, [['gun_basi', '06:00']]);
});
