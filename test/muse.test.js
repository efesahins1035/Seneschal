import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { Bus } from '../src/core/bus.js';
import { seedMemory } from '../src/memory/index.js';
import { Gate } from '../src/hands/gate.js';
import { Mind } from '../src/mind/index.js';
import { nameSelf } from '../src/core/identity.js';
import { focusStep, focusText } from '../src/senses/rhythm.js';
import { canMeet } from '../src/mind/muse.js';

function setup(script = [], { now = Date.parse('2026-10-18T14:00:00+03:00') } = {}) {
  const store = openDb(':memory:');
  seedMemory(store);
  store.now = () => now;
  nameSelf(store, 'Timur', 'test');
  const bus = new Bus(store);
  const said = [];
  const say = async (text, opts = {}) => { said.push({ text, ...opts }); };
  const gate = new Gate({ store, say });
  const calls = [];
  const llm = { name: 'sahte', calls, async chat(req) { calls.push(req); const n = script.shift(); return n ? { content: '', toolCalls: [], ...n } : { content: 'tamam', toolCalls: [] }; } };
  const mind = new Mind({ store, bus, llm, gate, say, tickMs: 1e9 });
  const ui = [];
  bus.on('ui', (p) => ui.push(p));
  return { store, gate, said, llm, mind, ui };
}
const call = (name, args) => ({ toolCalls: [{ id: `c_${name}`, name, args }] });

test('odak: uygulama süreleri toplanır, gün değişince sıfırlanır; başlık değil sadece ad', () => {
  const t = Date.parse('2026-10-17T20:00:00+03:00');
  let s = {};
  for (let i = 0; i < 90; i++) s = focusStep(s, { now: t + i * 60e3, idle: 5, app: i < 70 ? 'Counter-Strike 2' : 'Google Chrome' });
  s = focusStep(s, { now: t + 90 * 60e3, idle: 900, app: 'Google Chrome' });
  assert.equal(s.cur, null, 'başında değilse şu an önde bir şey yok');
  assert.match(focusText(s, t + 91 * 60e3), /bilgisayar başında değil.*Counter-Strike 2 1 sa 10 dk, Google Chrome 20 dk/);
  s = focusStep(s, { now: Date.parse('2026-10-18T09:00:00+03:00'), idle: 3, app: 'Code' });
  assert.deepEqual(Object.keys(s.apps), ['Code']);
  assert.ok(s.dun.apps['Counter-Strike 2'] > 4000, 'dünkü özet saklanır');
});

test('aklından geçen: sadece sahibi başındayken ve aralık dolunca', async () => {
  const { mind, store } = setup();
  mind.museMinutes = () => 15;
  mind.presence = () => null;
  assert.equal(mind.museDue(), false, 'ölçüm yoksa düşünmez');
  mind.presence = () => ({ idle: 1200, app: null });
  assert.equal(mind.museDue(), false, 'uzun süredir boştaysa düşünmez');
  mind.presence = () => ({ idle: 20, app: 'Code' });
  assert.equal(mind.museDue(), true);
  store.set('muse_at', Date.now() - 5 * 60e3);
  assert.equal(mind.museDue(), false, '15 dakika dolmadan tekrar düşünmez');
  mind.museMinutes = () => 0;
  store.set('muse_at', 0);
  assert.equal(mind.museDue(), false, '0 = kapalı');
});

test('aklından geçen: kaydedilir, arayüze gider; bağlamda odak ve önceki düşünceler var', async () => {
  const { mind, store, llm, ui, said } = setup([{ content: 'Efe iki saattir Code\'da; vize haftası yaklaşıyor.' }]);
  store.set('odak', focusStep({}, { now: store.now(), idle: 3, app: 'Code' }));
  store.addMusing('Akşam sakin geçiyor.');
  const r = await mind.museNow();
  assert.match(r.text, /Code/);
  assert.equal(store.recentMusings(1)[0].text, r.text);
  assert.ok(ui.some((p) => p.type === 'muse' && p.text === r.text));
  assert.equal(said.length, 0, 'bildirim göndermez');
  assert.match(llm.calls[0].system, /Şu an önde: Code/);
  assert.match(llm.calls[0].messages[0].content, /Akşam sakin geçiyor/);
});

test('tanışma sorusu: ilk hafta, gündüz, günde bir; sadece iç sesten', async () => {
  const q = { mesaj: 'Bu dönem hangi derslerin var?' };
  const { mind, store, said, gate } = setup([call('tanisma_sorusu', q), { content: 'Sordum.' }, call('tanisma_sorusu', q), { content: 'x' }]);
  assert.equal(canMeet(store), true);
  await mind.museNow();
  assert.equal(said.length, 1);
  assert.equal(said[0].text, q.mesaj);
  assert.equal(canMeet(store), false, 'bugün sordu');
  await mind.museNow();
  assert.equal(said.length, 1, 'aynı gün ikinci soru gitmez');
  const fromChat = await gate.execute('tanisma_sorusu', q, { trigger: 'olay' });
  assert.equal(fromChat.ok, false);
  const late = setup([], { now: Date.parse('2026-10-18T03:00:00+03:00') });
  const r = await late.gate.execute('tanisma_sorusu', q, { trigger: 'aklimdan' });
  assert.match(r.text, /essiz saat/);
});

test('iç sesten kendiliğinden bildirim: iki saatte en fazla bir', async () => {
  const s = (m) => call('sahibine_soyle', { mesaj: m, aciliyet: 'normal' });
  const { mind, said } = setup([s('Yarın 9da vize var, uyusan iyi olur.'), { content: 'Söyledim.' }, s('Bir daha'), { content: 'x' }]);
  await mind.museNow();
  await mind.museNow();
  assert.equal(said.length, 1);
});

test('aklından geçen: durum değişmediyse model çağrılmaz; yeni bir şey yoksa PAS yazar, kaydedilmez', async () => {
  const { mind, store, llm } = setup([{ content: 'PAS' }, { content: 'Yeni bir şey oldu.' }]);
  mind.museMinutes = () => 15;
  mind.presence = () => ({ idle: 5, app: 'TFT' });
  assert.equal(mind.museDue(), true, 'ilk kez');
  await mind.museNow();
  assert.equal(llm.calls.length, 1);
  assert.equal(store.recentMusings(5).length, 0, 'PAS kaydedilmez');
  store.set('muse_at', Date.now() - 20 * 60e3); // aralik doldu ama durum ayni
  assert.equal(mind.museDue(), false, 'aynı uygulama, yeni olay yok: çağırma');
  store.set('muse_at', Date.now() - 20 * 60e3);
  const ev = store.addEvent({ source: 'whatsapp', kind: 'mesaj', text: 'yeni mesaj' });
  assert.equal(mind.museDue(), false, 'henüz düşünülmemiş (yeni) olay ic sesi uyandırmaz');
  store.set('muse_at', Date.now() - 20 * 60e3);
  store.markEvent(ev.id, { status: 'dusunuldu' });
  assert.equal(mind.museDue(), true, 'düşünülen olay geldi: düşün');
  await mind.museNow();
  assert.equal(store.recentMusings(5)[0].text, 'Yeni bir şey oldu.');
});
