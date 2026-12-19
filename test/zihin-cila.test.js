// Zihin cilasi: persona'da sabit ad yok; PAS varyantlari dusunce olmaz.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { Bus } from '../src/core/bus.js';
import { seedMemory } from '../src/memory/index.js';
import { Gate } from '../src/hands/gate.js';
import { Mind } from '../src/mind/index.js';
import { nameSelf, setOwnerName } from '../src/core/identity.js';
import { isPas, personaText } from '../src/mind/context.js';
import { muse } from '../src/mind/muse.js';

function world(replies, owner = 'Zeynep') {
  const store = openDb(':memory:');
  seedMemory(store);
  nameSelf(store, 'Timur', 'test');
  if (owner) setOwnerName(store, owner);
  const calls = [];
  const queue = [...replies];
  const llm = { name: 'sahte', calls, async chat(req) { calls.push(req); const r = queue.length > 1 ? queue.shift() : queue[0]; return { content: typeof r === 'string' ? r : (r?.content ?? 'tamam'), toolCalls: [] }; } };
  const ui = [];
  const bus = new Bus(store);
  const orig = bus.ui.bind(bus);
  bus.ui = (p) => { ui.push(p); return orig(p); };
  const say = async (text, o = {}) => store.addMessage({ role: 'seneschal', text, channel: o.channel || 'web', oturum: o.oturum });
  const gate = new Gate({ store, say });
  const mind = new Mind({ store, bus, llm, gate, say, tickMs: 1e9 });
  return { store, calls, ui, mind, gate, llm, bus };
}

test('persona: farkli sahip adiyla sistem isteminde "Efe" gecmez, sahibin adi yerlesir', async () => {
  const w = world(['merhaba'], 'Zeynep');
  await w.mind.hear('selam');
  const system = w.calls.at(-1).system;
  // Yapimci satiri ("ürün mühendisi Efe Şahin geliştirdi") sahip adi degil; onun disinda sabit ad yok
  assert.match(system, /Seneschal'ı ürün mühendisi Efe Şahin geliştirdi/);
  assert.ok(!/\bEfe\b/.test(system.replace(/ürün mühendisi Efe Şahin/g, '')), 'sabit ad yok');
  assert.ok(!system.includes('{{sahip}}'), 'yer tutucu kalmadi');
  assert.match(system, /sahibine \(Zeynep\) sor/);
});

test('persona: sahip adi bilinmiyorsa yer tutucu sessizce duser', () => {
  const store = openDb(':memory:');
  const t = personaText(store);
  assert.ok(!t.includes('{{') && !/\bEfe\b/.test(t.replace(/ürün mühendisi Efe Şahin/g, '')));
  assert.match(t, /sahibine sor/);
});

const PAS = ['PAS', 'pas', 'Pas.', 'PAS —', 'PAS -', 'PAS - yeni bir şey yok', 'pas.', '(PAS)', '[PAS]', '"PAS"', '**PAS**', '  PAS  \n', 'PAS – yeni bir şey yok.', 'PAS: değişen bir şey yok', '', '   '];
const DEGIL = ['Pas geçmek istemiyorum, yarın sınavın var', 'Pasta yapmışsın galiba', 'Sınav yarın; PAS değil bu', 'PAS yazmayacağım: sahibin geç yattı', 'PAS - ' + 'x'.repeat(200)];

test('isPas: tum PAS varyantlari yakalanir, gercek dusunceler yakalanmaz', () => {
  for (const v of PAS) assert.equal(isPas(v), true, JSON.stringify(v));
  for (const v of DEGIL) assert.equal(isPas(v), false, JSON.stringify(v));
});

test('muse: PAS varyantlari aklindan gecenlere kaydedilmez', async () => {
  for (const v of PAS.filter((x) => x.trim())) {
    const w = world([v]);
    const r = await muse({ llm: w.llm, store: w.store, gate: w.gate });
    assert.equal(r.text, '', JSON.stringify(v));
    assert.equal(w.store.recentMusings(5).length, 0, `kaydedilmedi: ${JSON.stringify(v)}`);
  }
});

test('process: PAS varyantlari arayuze thought olarak yayinlanmaz, olay notuna da yazilmaz', async () => {
  for (const v of ['PAS', 'PAS —', 'PAS - yeni bir şey yok', 'pas.', '(PAS)']) {
    const w = world([v]);
    const ev = w.bus.publish({ source: 'kendim', kind: 'not_zamani', text: 'bir not zamanı' });
    await w.mind.process([ev]);
    assert.equal(w.ui.filter((p) => p.type === 'thought').length, 0, JSON.stringify(v));
    const row = w.store.db.prepare('SELECT why FROM events WHERE id = ?').get(ev.id);
    assert.ok(!/pas/i.test(row.why || ''), `why temiz: ${JSON.stringify(v)}`);
  }
});
