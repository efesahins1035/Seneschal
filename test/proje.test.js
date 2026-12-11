// Sohbet projeleri: Seneschal sohbetleri kendisi projelere oturtur; sahibinin tasidigi degismez.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb, projeBul } from '../src/core/db.js';
import { tools } from '../src/hands/tools.js';
import { sessionText } from '../src/mind/sessions.js';
import { secAraclar } from '../src/mind/arac-secimi.js';

const tool = (n) => tools.find((t) => t.name === n);

test('proje: arac aktif sohbeti projeye koyar; ayni ad farkli yazilsa da tek proje', () => {
  const store = openDb(':memory:');
  const m = store.addMessage({ role: 'sahip', text: 'Borsa uygulamasında limit hesabına bakalım' });
  assert.match(tool('sohbet_projesi').run({ proje: 'Borsa' }, { store, oturum: m.oturum }), /"Borsa" projesinde/);
  const yeni = store.newSession();
  store.addMessage({ role: 'sahip', text: 'selam', oturum: yeni.id });
  tool('sohbet_projesi').run({ proje: 'borsa' }, { store, oturum: yeni.id });
  assert.deepEqual(store.projects().map((p) => [p.ad, p.n]), [['Borsa', 2]]);
  assert.match(tool('sohbet_projesi').run({ proje: '' }, { store, oturum: yeni.id }), /projeden çıktı/);
  assert.equal(store.getSession(yeni.id).proje, null);
});

test('proje: sahibinin tasidigi sohbet Seneschal tarafindan degistirilmez', () => {
  const store = openDb(':memory:');
  const m = store.addMessage({ role: 'sahip', text: 'x' });
  assert.ok(store.setSessionProject(m.oturum, 'Teknofest', { kaynak: 'sahip' }));
  assert.match(tool('sohbet_projesi').run({ proje: 'Dersler' }, { store, oturum: m.oturum }), /değiştirmedin/);
  assert.equal(store.getSession(m.oturum).proje, 'Teknofest');
});

test('proje: mesajda bilinen projenin adi gecince yeni sohbet kendiliginden oturur', () => {
  const store = openDb(':memory:');
  const a = store.addMessage({ role: 'sahip', text: 'x' });
  store.setSessionProject(a.oturum, 'Lojik Tasarım', { kaynak: 'sahip' });
  const yeni = store.newSession();
  store.addMessage({ role: 'sahip', text: 'lojik tasarım vizesi ne zaman?', oturum: yeni.id });
  assert.equal(store.getSession(yeni.id).proje, 'Lojik Tasarım');
  assert.equal(projeBul('borsacı oldum', ['Borsa']), null, 'kelimenin parcasi eslesmez');
  assert.equal(projeBul('Ali ile konuştum', ['Al']), null, '3 harften kisa ad sayilmaz');
});

test('proje: baglam sohbetin projesini ya da bilinen projeleri soyler', () => {
  const store = openDb(':memory:');
  const a = store.addMessage({ role: 'sahip', text: 'x' });
  store.setSessionProject(a.oturum, 'Borsa');
  const yeni = store.newSession();
  store.addMessage({ role: 'sahip', text: 'merhaba', oturum: yeni.id });
  assert.match(sessionText(store, store.now(), { recent: 5, oturum: yeni.id }), /henüz bir projeye oturmadı\. Bilinen projeler: Borsa\./);
  assert.match(sessionText(store, store.now(), { recent: 5, oturum: a.oturum }), /Bu sohbetin projesi: Borsa\./);
});

test('proje araci yalniz sahibiyle konusurken gider', () => {
  const ad = (r) => r.secili.map((t) => t.name);
  assert.ok(ad(secAraclar(tools, { trigger: 'sahip', metin: 'merhaba' })).includes('sohbet_projesi'));
  assert.ok(!ad(secAraclar(tools, { trigger: 'olay', olaylar: [{ source: 'whatsapp' }] })).includes('sohbet_projesi'));
});

// Persona 15: olay yuzunden dusunurken sohbet_projesi sahibin acik sohbetini "Taşınma"ya koydu
test('sohbet_projesi yalniz sahibin turunda: olay turunda calismaz, acik sohbetin projesi degismez', async () => {
  const { Gate } = await import('../src/hands/gate.js');
  const store = openDb(':memory:');
  const o = store.addMessage({ role: 'sahip', text: 'ödev için yardım', channel: 'web' }).oturum;
  const gate = new Gate({ store, say: async () => {} });
  assert.equal(tools.find((t) => t.name === 'sohbet_projesi').sahipOnly, true);
  const r = await gate.execute('sohbet_projesi', { proje: 'Taşınma' }, { trigger: 'olay' });
  assert.equal(r.ok, false);
  assert.equal(store.getSession(o).proje, null);
  const s = await gate.execute('sohbet_projesi', { proje: 'Ödev' }, { trigger: 'sahip' });
  assert.equal(s.ok, true);
  assert.equal(store.getSession(o).proje, 'Ödev');
});
