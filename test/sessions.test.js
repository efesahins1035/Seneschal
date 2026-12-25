import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { Bus } from '../src/core/bus.js';
import { seedMemory } from '../src/memory/index.js';
import { Gate } from '../src/hands/gate.js';
import { Mind } from '../src/mind/index.js';
import { nameSelf } from '../src/core/identity.js';
import { segment, currentSession, closedUnsummarized, summarize, sessionText } from '../src/mind/sessions.js';

const H = 3600e3;
const T0 = Date.parse('2026-10-17T23:00:00+03:00');
function world(script = []) {
  const store = openDb(':memory:');
  seedMemory(store);
  let now = T0;
  store.now = () => now;
  nameSelf(store, 'Timur', 'test');
  const calls = [];
  const llm = { name: 'sahte', calls, async chat(req) { calls.push(req); const n = script.shift(); return n ? { content: '', toolCalls: [], ...n } : { content: 'tamam', toolCalls: [] }; } };
  const say = async (text, o = {}) => store.addMessage({ role: 'seneschal', text, channel: o.channel || 'web', urgency: o.urgency });
  const gate = new Gate({ store, say });
  const mind = new Mind({ store, bus: new Bus(store), llm, gate, say, tickMs: 1e9 });
  const at = (ms) => { now = T0 + ms; };
  return { store, llm, calls, mind, at, msg: (role, text, channel = 'web') => store.addMessage({ role, text, channel }) };
}

test('konuşmalar: 3 saatten uzun ara yeni konuşma başlatır', () => {
  const m = (ts) => ({ ts });
  assert.deepEqual(segment([m(0), m(H), m(2 * H), m(6 * H), m(6.5 * H)]).map((s) => s.length), [3, 2]);
});

test('konuşmalar: dünkü mesajlar bugünkü cevabın geçmişine girmez, özeti girer; kanal belirtilir', async () => {
  const w = world([{ content: 'Telegram botunun token\'ını aradık, bulamadık; Ayarlar → Telegram\'a kendisi yapıştıracak.' }, { content: 'Günaydın Efe.' }]);
  w.msg('sahip', 'botfather tokeni var mı notepadde baksana');
  w.at(60e3); w.msg('seneschal', 'Bulamadım.');
  w.at(2 * 60e3); w.msg('sahip', 'whatsapp notepadde', 'telegram');
  // gece: konusma bitti
  w.at(10 * H);
  const segs = closedUnsummarized(w.store);
  assert.equal(segs.length, 1);
  await summarize({ llm: w.llm, store: w.store, seg: segs[0] });
  assert.equal(closedUnsummarized(w.store).length, 0, 'bir kez özetlenir');
  assert.match(w.calls[0].messages[0].content, /Sahibin \(telegram\): whatsapp notepadde/);
  // sabah yeni konusma
  await w.mind.hear('günaydın');
  const req = w.calls.at(-1);
  const users = req.messages.filter((m) => m.role === 'user').map((m) => m.content);
  assert.deepEqual(users, ['günaydın'], 'dünkü mesajlar geçmişte yok');
  assert.match(req.system, /Önceki konuşmalarınız.*token'ını aradık/s);
  assert.match(req.system, /Şu anki konuşma .* başladı \(öncekinden 10 saat sonra\)/);
});

test('konuşmalar: süren konuşma özetlenmez; olay düşünürken son mesajları da bilir', () => {
  const w = world();
  w.msg('sahip', 'yarın 9da diferansiyel vizem var');
  w.at(H);
  assert.equal(closedUnsummarized(w.store).length, 0, 'konuşma sürüyor');
  assert.equal(currentSession(w.store).messages.length, 1);
  assert.match(sessionText(w.store, w.store.now(), { recent: 4 }), /Son mesajlar:\n.*Sahibin: yarın 9da diferansiyel vizem var/);
  w.at(5 * H);
  assert.match(sessionText(w.store), /son konuşmanızın üzerinden 5 saat geçti/);
});

test('konuşmalar: zihin boştayken biten konuşmayı arka planda özetler', async () => {
  const w = world([{ content: 'Vize tarihini konuştuk.' }]);
  w.msg('sahip', 'vizem pazartesi');
  w.at(4 * H);
  await w.mind.tick();
  const k = w.store.db.prepare('SELECT * FROM konusmalar').all();
  assert.equal(k.length, 1);
  assert.equal(k[0].ozet, 'Vize tarihini konuştuk.');
});

test('konuşmalar: uzun konuşmanın sonu da özete girer', async () => {
  const w = world([{ content: 'özet' }]);
  const seg = Array.from({ length: 300 }, (_, i) => ({ ts: i * 60e3, role: 'sahip', channel: 'web', text: i === 299 ? 'karar: cuma teslim' : `satır ${i} ${'x'.repeat(60)}` }));
  await summarize({ llm: w.llm, store: w.store, seg });
  const c = w.calls[0].messages[0].content;
  assert.match(c, /satır 0 /);
  assert.match(c, /karar: cuma teslim$/);
  assert.ok(c.length < 12100);
});
