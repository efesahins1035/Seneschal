// Senecharm'in kendi sohbeti: mesajlari panelin acik sohbetine dusmez, panelin aktif sohbeti degismez
import { bosPort } from './bos-port.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import { openDb } from '../src/core/db.js';
import { Bus } from '../src/core/bus.js';

test('db: kanal sohbeti aktif panel sohbetini degistirmez; olustur:false okurken oturum acmaz', () => {
  const s = openDb(':memory:');
  s.addMessage({ role: 'sahip', text: 'panelden merhaba' });
  const panel = s.activeSession().id;
  assert.equal(s.channelSession('senecharm', { olustur: false }), null);
  const o = s.channelSession('senecharm');
  s.addMessage({ role: 'sahip', text: 'senecharmdan', oturum: o.id });
  s.addMessage({ role: 'seneschal', text: 'cevap', oturum: o.id });
  assert.equal(s.activeSession().id, panel);
  assert.deepEqual(s.recentMessages(10).map((m) => m.text), ['panelden merhaba']);
  assert.deepEqual(s.sessionMessages(o.id).map((m) => m.text), ['senecharmdan', 'cevap']);
  assert.equal(s.channelSession('senecharm', { olustur: false }).id, o.id);
  assert.equal(s.getSession(o.id).kanal, 'senecharm');
});

test('web: kanal=senecharm mesaji kendi sohbetine gider, state?kanal=senecharm onu dondurur', async () => {
  const { startWeb } = await import('../src/channels/web.js');
  const store = openDb(':memory:');
  store.addMessage({ role: 'sahip', text: 'panel' });
  const duyulan = [];
  const mind = { hear: (text, ch, o = {}) => { duyulan.push({ text, ...o }); store.addMessage({ role: 'sahip', text, channel: ch, oturum: o.oturum }); return Promise.resolve(); } };
  const port = await bosPort();
  const app = { store, mind, bus: new Bus(store), gate: { muted: false, permList: () => [] }, version: 't', llm: { name: 'x' },
    settings: { get: () => ({}), view: () => ({}) }, status: { startedAt: Date.now() }, watchedDirs: () => [], dataDir: os.tmpdir() };
  const server = await startWeb({ port, app });
  const H = { 'Content-Type': 'application/json', 'X-Seneschal': '1' };
  try {
    let r = await fetch(`http://127.0.0.1:${port}/api/say`, { method: 'POST', headers: H, body: JSON.stringify({ text: 'hud', kanal: 'senecharm' }) });
    assert.equal(r.status, 200, await r.text());
    assert.ok(duyulan[0].oturum != null);
    r = await fetch(`http://127.0.0.1:${port}/api/say`, { method: 'POST', headers: H, body: JSON.stringify({ text: 'normal' }) });
    assert.equal(duyulan[1].oturum, null);
    const sc = await (await fetch(`http://127.0.0.1:${port}/api/state?kanal=senecharm`)).json();
    assert.deepEqual(sc.messages.map((m) => m.text), ['hud']);
    const pn = await (await fetch(`http://127.0.0.1:${port}/api/state`)).json();
    assert.deepEqual(pn.messages.map((m) => m.text), ['panel', 'normal']);
  } finally { server.close(); server.closeAllConnections?.(); }
});
