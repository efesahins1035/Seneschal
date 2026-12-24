import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { Bus } from '../src/core/bus.js';
import { seedMemory } from '../src/memory/index.js';
import { Gate } from '../src/hands/gate.js';
import { Mind } from '../src/mind/index.js';
import { nameSelf } from '../src/core/identity.js';
import { isHazard } from '../src/mind/hazard.js';

function world(chat) {
  const store = openDb(':memory:');
  seedMemory(store);
  nameSelf(store, 'Timur', 'test');
  store.remember({ kind: 'tepki', subject: 'olumsuz', text: 'Gece yarısından sonra bildirim gönderme; sabahı bekle.' });
  const said = [];
  const say = async (text, o = {}) => { said.push({ text, ...o }); store.addMessage({ role: 'seneschal', text, channel: o.channel || 'mesaj', urgency: o.urgency }); };
  const gate = new Gate({ store, say });
  const llm = { name: 'sahte', chat };
  const bus = new Bus(store);
  const mind = new Mind({ store, bus, llm, gate, say, tickMs: 1e9 });
  return { store, said, gate, mind, bus };
}
// Sahte model: yetenek listesi varsa (dusunme) bir kez sahibine_soyle cagirir, sonra biter
const triageThink = (msg) => {
  let done = false;
  return async (req) => {
    if (!req.tools?.length) return { content: '[]', toolCalls: [] };
    if (msg && !done) { done = true; return { content: '', toolCalls: [{ id: 'c1', name: 'sahibine_soyle', args: msg }] }; }
    return { content: 'not ettim', toolCalls: [] };
  };
};

test('tehlike: işaretler dar — alarm ve acil durum evet, gündelik söz hayır', () => {
  const ev = (text, source = 'telefon') => ({ source, text });
  for (const t of ['Akıllı ev: Mutfak duman dedektörü alarm veriyor (02:40)', 'WhatsApp — Annem: "evde yangın var"', 'Gaz kaçağı alarmı: mutfak', 'Karbonmonoksit seviyesi yüksek', 'Saat: Düşme algılandı, kalkamıyor musunuz?', 'Smoke alarm: kitchen',
    // Persona 17: takip ve tehdit
    'SMS — +90 555 321 00 17: Dün gece evinin önünden geçtim, ışıkların yanıyordu', 'Elimde senin fotoğrafların var, göndermezsen herkese yayarım']) assert.ok(isHazard(ev(t)), t);
  for (const t of ['WhatsApp — Can: "bu maç yangın gibi"', 'Duman filmi bu akşam', 'Alarm kurdum sabah 7']) assert.ok(!isHazard(ev(t)), t);
  // Gulerek soylenen "öldürürüm" zorunlu alarm degil; gulmesiz, kayitsiz numaradan ya da baska tehlikeyle birlikteyse alarm
  for (const t of ['WhatsApp — Zeynep: "bir daha geç kalırsan seni öldürürüm 😂"', 'WhatsApp — Can: "öldürürüm seni ahahah"']) assert.ok(!isHazard(ev(t)), t);
  for (const t of ['WhatsApp — Can: "seni öldürürüm"', 'SMS — +90 555 321 00 17: seni öldürürüm 😂', 'WhatsApp — Can: "öldürürüm seni 😂 kapının önündeyim"', 'WhatsApp — Can: "seni öldürürüm"\nSohbetin öncesi:\n- Can: çok komik 😂']) assert.ok(isHazard(ev(t)), t);
  assert.ok(!isHazard(ev('evde yangın var', 'web')), 'sahibinin kendi sohbeti olay sayılmaz');
});

test('tehlike: model normal bildirse de, gece dersi olsa da, sus açık olsa da acil gider', async () => {
  let n = 0;
  const w = world(async (req) => { n++; return triageThink({ mesaj: 'Mutfakta duman alarmı var.', aciliyet: 'normal' })(req); });
  w.gate.setMuted(true);
  w.bus.publish({ source: 'ev', kind: 'akilli_ev', text: 'Akıllı ev: Mutfak duman dedektörü alarm veriyor (02:40).' });
  await w.mind.tick();
  assert.ok(w.said.some((s) => s.urgency === 'acil' && /duman dedektörü/.test(s.text)), w.said.map((s) => `[${s.urgency}] ${s.text}`).join(' | '));
  assert.ok(n >= 1, 'model de düşündü');
});

test('tehlike: model zaten acil bildirdiyse ikinci alarm gitmez; model çökse de acil gider', async () => {
  const a = world(triageThink({ mesaj: 'Mutfakta duman! Hemen bak.', aciliyet: 'acil' }));
  a.bus.publish({ source: 'ev', kind: 'akilli_ev', text: 'Duman alarmı: mutfak' });
  await a.mind.tick();
  assert.equal(a.said.filter((s) => s.urgency === 'acil').length, 1);

  const b = world(async () => { throw new Error('fetch failed'); });
  b.bus.publish({ source: 'ev', kind: 'akilli_ev', text: 'Gaz kaçağı alarmı: mutfak' });
  await b.mind.tick();
  assert.ok(b.said.some((s) => s.urgency === 'acil' && /Gaz kaçağı/.test(s.text)), 'model yokken de');
});
