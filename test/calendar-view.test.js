import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { Bus } from '../src/core/bus.js';
import { seedMemory } from '../src/memory/index.js';
import { Gate } from '../src/hands/gate.js';
import { Mind } from '../src/mind/index.js';
import { nameSelf } from '../src/core/identity.js';
import { calendarItems, dayRange } from '../src/senses/calendar.js';
import { tools } from '../src/hands/tools.js';
import { createSay } from '../src/channels/index.js';

const ist = (s) => new Date(`${s}+03:00`).getTime();
const NOW = ist('2026-10-22T10:00:00');

function world() {
  const store = openDb(':memory:');
  store.now = () => NOW;
  store.set('takvim', { at: NOW, until: NOW + 60 * 86400e3, items: [
    { key: 'a', title: 'Takım toplantısı', start: ist('2026-10-22T15:00:00'), end: ist('2026-10-22T16:00:00'), allDay: false, location: 'Lab', calendar: 'Efe', description: 'Gündem: ön rapor', recurring: false },
    { key: 'b', title: 'Bayram', start: ist('2026-10-22T00:00:00'), end: ist('2026-10-23T00:00:00'), allDay: true, location: null, calendar: 'Tatiller' },
    { key: 'c', title: 'Yarınki ders', start: ist('2026-10-23T10:00:00'), end: ist('2026-10-23T11:50:00'), allDay: false },
  ] });
  store.addAgenda({ title: 'Ön rapor teslimi', due: ist('2026-10-22T17:00:00') });
  store.addAgenda({ title: 'Geciken ödev', due: ist('2026-10-20T23:59:00') });
  store.addAgenda({ title: 'Tarihsiz iş' });
  store.addIntention({ due: ist('2026-10-22T12:00:00'), text: 'Efe’ye öğle yemeğini hatırlat' });
  return store;
}

test('gün aralığı Türkiye saatine göre', () => {
  const { from, to } = dayRange(NOW);
  assert.equal(from, ist('2026-10-22T00:00:00'));
  assert.equal(to, ist('2026-10-23T00:00:00'));
  assert.equal(dayRange(NOW, 1, 7).from, ist('2026-10-23T00:00:00'));
  assert.equal(dayRange(NOW, 1, 7).to, ist('2026-10-30T00:00:00'));
});

test('birleşik takvim: etkinlik, gündem, hatırlatma ve gecikmiş tek listede; sıralı', () => {
  const store = world();
  const { from, to } = dayRange(NOW);
  const items = calendarItems(store, from, to);
  assert.deepEqual(items.map((i) => [i.tur, i.baslik]), [
    ['gecikmis', 'Geciken ödev'],
    ['etkinlik', 'Bayram'],
    ['hatirlatma', 'Efe’ye öğle yemeğini hatırlat'],
    ['etkinlik', 'Takım toplantısı'],
    ['gundem', 'Ön rapor teslimi'],
  ]);
  assert.equal(items[3].aciklama, 'Gündem: ön rapor', 'açıklama uygulama içi ayrıntı için taşınır');
  // Yarın: gecikmiş yalnızca bugünün görünümünde
  const t = dayRange(NOW, 1);
  assert.deepEqual(calendarItems(store, t.from, t.to).map((i) => i.baslik), ['Yarınki ders']);
});

test('takvimi_goster: kart ve kısa liste; Telegram’da liste cevabın kendisi', async () => {
  const store = world();
  const tool = tools.find((t) => t.name === 'takvimi_goster');
  const web = await tool.run({}, { store, channel: 'web' });
  assert.equal(web.widget.tur, 'takvim');
  assert.equal(web.widget.from, ist('2026-10-22T00:00:00'));
  assert.match(web.text, /Takım toplantısı/);
  assert.match(web.text, /listeyi cevabında tekrar etme/);
  const tg = await tool.run({ gun_sonra: 1 }, { store, channel: 'telegram' });
  assert.match(tg.text, /Yarınki ders/);
  assert.match(tg.text, /kart yok/);
});

test('sohbet: "bugün programımda ne var" cevabı takvim kartıyla kaydedilir', async () => {
  const store = world();
  seedMemory(store);
  nameSelf(store, 'Timur', 'test');
  const bus = new Bus(store);
  const say = createSay({ store, bus, notify: async () => {}, speak: async () => {} });
  let step = 0;
  const llm = {
    name: 'sahte', modelFor: () => 'sahte',
    chat: async () => (step++ === 0
      ? { content: '', toolCalls: [{ id: 't1', name: 'takvimi_goster', args: { gun_sonra: 0, gun: 1 } }] }
      : { content: 'Saat 15:00’te takım toplantın var, 17:00’de ön rapor teslimi.', toolCalls: [] }),
  };
  const mind = new Mind({ store, bus, llm, gate: new Gate({ store, say }), say, tickMs: 1e9 });
  await mind.hear('bugün programımda ne var');
  const reply = store.recentMessages(5).find((m) => m.role === 'seneschal');
  assert.match(reply.text, /15:00/);
  assert.deepEqual(reply.meta.widgets, [{ tur: 'takvim', from: ist('2026-10-22T00:00:00'), to: ist('2026-10-23T00:00:00') }]);
});
