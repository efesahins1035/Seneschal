import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rhythmStep } from '../src/senses/rhythm.js';
import { startClock } from '../src/senses/clock.js';
import { openDb } from '../src/core/db.js';

const at = (iso) => Date.parse(iso);
// Dakikada bir olcum: [saat, bosta saniye] listesini sirayla isler, uretilen olaylari dondurur
function run(samples, state = {}) {
  const out = [];
  for (const [iso, idle] of samples) {
    const r = rhythmStep(state, { now: at(iso), idle });
    state = r.state;
    out.push(...r.events.map((e) => ({ at: iso, ...e })));
  }
  return { events: out, state };
}

test('ritim: günün ilk etkinliği bir kez "güne başladı" der', () => {
  const { events, state } = run([
    ['2026-10-17T03:30:00+03:00', 10],   // gece 03:30 bilgisayar basinda: gun basi degil (05'ten once)
    ['2026-10-17T03:31:00+03:00', 70],
    ['2026-10-17T08:40:00+03:00', 5],    // sabah ilk dokunus
    ['2026-10-17T08:41:00+03:00', 3],
  ]);
  const gb = events.filter((e) => e.kind === 'gun_basi');
  assert.equal(gb.length, 1);
  assert.equal(gb[0].at, '2026-10-17T08:40:00+03:00');
  assert.match(gb[0].text, /08:40/);
  assert.match(gb[0].text, /aradan sonra/, 'uzun bosluk varsa soyler');
  // ayni gun ikinci kez yok
  assert.equal(run([['2026-10-17T12:00:00+03:00', 2]], state).events.filter((e) => e.kind === 'gun_basi').length, 0);
});

test('ritim: uzun aradan dönüş, kısa arada sessiz', () => {
  const base = run([['2026-10-17T09:00:00+03:00', 1]]).state;
  // 40 dk bosluk: donus yok
  let r = run([['2026-10-17T09:40:00+03:00', 2400], ['2026-10-17T09:41:00+03:00', 4]], base);
  assert.equal(r.events.length, 0);
  // 2 saat bosluk (bilgisayar uykudaydi, olcum yok): donus
  r = run([['2026-10-17T12:00:00+03:00', 5]], r.state);
  assert.equal(r.events.length, 1);
  assert.equal(r.events[0].kind, 'donus');
  assert.match(r.events[0].text, /2 saat/);
});

test('ritim: akşam 22:00 sonrası bir kez; boştayken hiçbir şey', () => {
  const base = run([['2026-10-17T09:00:00+03:00', 1]]).state;
  let r = run([['2026-10-17T22:05:00+03:00', 600]], base);
  assert.equal(r.events.length, 0, 'bosta (10 dk) ise aksam olayi yok');
  r = run([['2026-10-17T22:06:00+03:00', 3], ['2026-10-17T22:30:00+03:00', 2]], r.state);
  assert.deepEqual(r.events.map((e) => e.kind), ['aksam']);
  assert.equal(rhythmStep({}, { now: Date.now(), idle: null }).events.length, 0, 'olculemezse olay yok');
});

test('nabız: başında değilse ya da yaklaşan gündem yoksa modeli çağırmaz; varsa gündemi metne yazar', () => {
  const store = openDb(':memory:');
  const t = at('2026-10-17T10:00:00+03:00');
  store.now = () => t;
  const published = [];
  const bus = { publish: (e) => published.push(e) };
  let idle = 5;
  const clock = startClock({ bus, store, minutes: 1e6, idle: () => idle, now: () => t });
  try {
    assert.equal(clock.auto(), false, 'gündem boş');
    store.addAgenda({ title: 'Diferansiyel vizesi', due: t + 2 * 86400e3 });
    store.addAgenda({ title: 'Uzak proje', due: t + 30 * 86400e3 });
    idle = 3600;
    assert.equal(clock.auto(), false, 'bir saattir başında değil');
    idle = 5;
    assert.equal(clock.auto(), true);
    assert.match(published.at(-1).text, /Yaklaşan gündem: Diferansiyel vizesi \(2 gün sonra\)\./);
    assert.ok(!/Uzak proje/.test(published.at(-1).text), '3 günden uzak olan yazılmaz');
    idle = 9999;
    assert.equal(clock.beat(), true, 'elle tetiklenen nabız her zaman atılır');
  } finally { clock.stop(); }
});
