// Kanallar arasi kisa baglam: bir kanaldan yazinca digerindeki son sohbet (son 6 saat) baglamda gorunur.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { Bus } from '../src/core/bus.js';
import { seedMemory } from '../src/memory/index.js';
import { Gate } from '../src/hands/gate.js';
import { Mind } from '../src/mind/index.js';
import { nameSelf } from '../src/core/identity.js';
import { otherChannelsText } from '../src/mind/context.js';

const H = 3600e3;
const T0 = Date.parse('2026-10-17T12:00:00+03:00');
function world() {
  const store = openDb(':memory:');
  seedMemory(store);
  let now = T0;
  store.now = () => now;
  nameSelf(store, 'Timur', 'test');
  const calls = [];
  const llm = { name: 'sahte', calls, async chat(req) { calls.push(req); return { content: 'tamam', toolCalls: [] }; } };
  const say = async (text, o = {}) => store.addMessage({ role: 'seneschal', text, channel: o.channel || 'web', urgency: o.urgency, oturum: o.oturum });
  const gate = new Gate({ store, say });
  const mind = new Mind({ store, bus: new Bus(store), llm, gate, say, tickMs: 1e9 });
  return { store, calls, mind, at: (ms) => { now = T0 + ms; }, msg: (role, text, channel = 'web') => store.addMessage({ role, text, channel }) };
}

test('baglam: Telegram turunda panelin son mesajlari ayri etiketli blokta gorunur', async () => {
  const w = world();
  w.msg('sahip', 'yarınki sunum için slaytlara bakar mısın');
  w.msg('seneschal', 'baktım, üçüncü slayt eksik');
  w.at(10 * 60e3);
  await w.mind.hear('tamam ben telefondan yazıyorum', 'telegram');
  const system = w.calls.at(-1).system;
  assert.match(system, /Az önce panelden konuştuklarınız \(başka kanal/);
  assert.match(system, /Sahibin: yarınki sunum için slaytlara bakar mısın/);
  assert.match(system, /Sen: baktım, üçüncü slayt eksik/);
});

test('baglam: tersi de olur; panel turunda Telegram konusmasi gorunur', () => {
  const w = world();
  w.msg('sahip', 'markete uğra hatırlat', 'telegram');
  w.at(60e3);
  w.msg('sahip', 'panelden devam');
  const t = otherChannelsText(w.store, w.store.activeSession().id);
  assert.match(t, /Telegram'dan/);
  assert.match(t, /markete uğra hatırlat/);
});

test('baglam: 6 saatten eski panel mesaji gorunmez', async () => {
  const w = world();
  w.msg('sahip', 'çok eski panel konusu');
  w.at(7 * H);
  await w.mind.hear('telegramdan merhaba', 'telegram');
  assert.ok(!/çok eski panel konusu/.test(w.calls.at(-1).system));
  assert.ok(!/başka kanal/.test(w.calls.at(-1).system));
});

test('baglam: ayni oturumdaki mesajlar tekrarlanmaz, en fazla 5 mesaj, 300 karaktere kisaltilir', () => {
  const w = world();
  for (let i = 1; i <= 8; i++) w.msg('sahip', `panel mesaj ${i} ${i === 8 ? 'x'.repeat(500) : ''}`);
  const panel = w.store.activeSession().id;
  assert.equal(otherChannelsText(w.store, panel), '', 'ayni oturum: blok yok');
  w.at(60e3);
  const tg = w.msg('sahip', 'tg', 'telegram');
  const t = otherChannelsText(w.store, tg.oturum);
  assert.equal((t.match(/^- /gm) || []).length, 5);
  assert.ok(!/panel mesaj 3/.test(t) && /panel mesaj 4/.test(t));
  assert.ok(t.split('\n').every((l) => l.length < 360));
});
