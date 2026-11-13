// Kanal oturumlari: Telegram (ve diger sahip kanallari) kendi sohbetini alir; panelin aktif sohbetine karismaz.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { Bus } from '../src/core/bus.js';
import { seedMemory } from '../src/memory/index.js';
import { Gate } from '../src/hands/gate.js';
import { Mind } from '../src/mind/index.js';
import { nameSelf } from '../src/core/identity.js';
import { sessionText } from '../src/mind/sessions.js';

const H = 3600e3;
const T0 = Date.parse('2026-10-17T23:00:00+03:00');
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

test('kanal: Telegram mesajı kendi oturumunu açar, panelin aktif oturumu değişmez', () => {
  const w = world();
  w.msg('sahip', 'panelden merhaba');
  const panel = w.store.activeSession().id;
  w.at(60e3);
  const m = w.msg('sahip', 'telegramdan selam', 'telegram');
  assert.notEqual(m.oturum, panel);
  assert.equal(w.store.activeSession().id, panel, 'aktif panel oturumu aynı');
  assert.equal(w.store.getSession(m.oturum).kanal, 'telegram');
  assert.equal(w.store.getSession(panel).kanal, null);
  assert.equal(w.store.sessionMessages(panel, 50).length, 1, 'panel oturumuna telegram mesajı girmedi');
  assert.equal(w.store.getSession(m.oturum).baslik, 'telegramdan selam', 'otomatik başlık çalışır');
});

test('kanal: ikinci Telegram mesajı aynı Telegram oturumuna gider; panel mesajı panelde kalır', () => {
  const w = world();
  w.msg('sahip', 'panel');
  const panel = w.store.activeSession().id;
  w.at(60e3); const a = w.msg('sahip', 'tg bir', 'telegram');
  w.at(120e3); const b = w.msg('sahip', 'tg iki', 'telegram');
  w.at(180e3); const c = w.msg('sahip', 'panel iki');
  assert.equal(a.oturum, b.oturum);
  assert.equal(c.oturum, panel);
  assert.equal(w.store.listSessions().length, 2);
});

test('kanal: araSaat sonra yeni Telegram oturumu açılır', () => {
  const w = world();
  const a = w.msg('sahip', 'tg bir', 'telegram');
  w.at(2 * H); const b = w.msg('sahip', 'tg iki', 'telegram');
  assert.equal(a.oturum, b.oturum, 'araSaat dolmadı');
  w.at(2 * H + 4 * H); const c = w.msg('sahip', 'tg üç', 'telegram');
  assert.notEqual(c.oturum, a.oturum);
  assert.equal(w.store.getSession(c.oturum).kanal, 'telegram');
});

test('kanal: cevap Telegram oturumuna gider, bağlam Telegram oturumundan kurulur (panelin aktifinden değil)', async () => {
  const w = world();
  w.msg('sahip', 'panel gizli konu');
  w.msg('seneschal', 'panel cevabı');
  const panel = w.store.activeSession().id;
  w.at(60e3);
  await w.mind.hear('tg ilk', 'telegram');
  w.at(120e3);
  await w.mind.hear('tg ikinci', 'telegram');
  const tg = w.store.db.prepare("SELECT id FROM oturumlar WHERE kanal = 'telegram'").get().id;
  const tgMsgs = w.store.sessionMessages(tg, 50);
  assert.deepEqual(tgMsgs.map((m) => m.text), ['tg ilk', 'tamam', 'tg ikinci', 'tamam'], 'cevaplar da Telegram oturumunda');
  assert.equal(w.store.sessionMessages(panel, 50).length, 2, 'panel oturumu bozulmadı');
  assert.equal(w.store.activeSession().id, panel);
  const gonderilen = JSON.stringify(w.calls.at(-1).messages);
  assert.ok(gonderilen.includes('tg ilk'), 'Telegram geçmişi bağlamda');
  assert.ok(!gonderilen.includes('panel gizli konu'), 'panel geçmişi bağlamda değil');
});

test('kanal: sessionText oturum verilince o oturumdan kurulur', () => {
  const w = world();
  w.msg('sahip', 'panel gizli konu');
  w.at(60e3);
  const m = w.msg('sahip', 'tg konusu', 'telegram');
  w.at(120e3);
  const t = sessionText(w.store, w.store.now(), { recent: 5, oturum: m.oturum });
  assert.match(t, /tg konusu/);
  assert.ok(!/panel gizli konu/.test(t));
});

test('kanal: listede kanal alanı döner', () => {
  const w = world();
  w.msg('sahip', 'panel');
  w.at(60e3); w.msg('sahip', 'tg', 'telegram');
  const l = w.store.listSessions();
  assert.deepEqual(l.map((o) => o.kanal).sort(), ['telegram', null].sort());
});

test('kanal: Seneschal kendiliğinden yazdığı mesaj panel oturumunda kalır; panelde seçili Telegram sohbetine panelden yazılınca oraya gider', () => {
  const w = world();
  w.msg('sahip', 'panel');
  const panel = w.store.activeSession().id;
  w.at(60e3);
  const t = w.msg('sahip', 'tg', 'telegram');
  w.at(120e3);
  const p = w.msg('seneschal', 'kendiliğinden', 'telegram');
  assert.equal(p.oturum, panel);
  w.store.selectSession(t.oturum);
  w.at(180e3);
  const x = w.msg('sahip', 'panelden, tg sohbetine');
  assert.equal(x.oturum, t.oturum);
  assert.equal(w.store.getSession(t.oturum).kanal, 'telegram');
});
