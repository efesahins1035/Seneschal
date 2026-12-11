// Sohbet -> proje (2026-12-11): ilk mesajlarda ve arada bir kendiliginden; sahibin koydugu degismez; yeniden adlandirma
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { projeSec, bakilirMi, cevir } from '../src/mind/proje-sec.js';

const sahte = (cevap) => { const calls = []; return { calls, chat: async (r) => { calls.push(r); return { content: typeof cevap === 'function' ? cevap(r) : cevap }; } }; };

test('bakilirMi: ilk 3 sahip mesaji, sonra her 4 mesajda bir', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8, 12].map(bakilirMi), [true, true, true, true, false, false, false, true, true]);
  assert.deepEqual(cevir('işte: {"proje": "Taşınma"} tamam'), { proje: 'Taşınma' });
  assert.equal(cevir('yok'), null);
});

test('ilk mesajda proje belliyse sohbet projeye cekilir; bilinen proje farkli yazilsa da ayni ad', async () => {
  const store = openDb(':memory:');
  const a = store.addMessage({ role: 'sahip', text: 'lojik ödevine başlayalım', channel: 'web' }).oturum;
  store.setSessionProject(a, 'Lojik Tasarım', { kaynak: 'sahip' });
  store.newSession();
  const b = store.addMessage({ role: 'sahip', text: 'devre şemasında takıldım', channel: 'web' }).oturum;
  const llm = sahte('{"proje": "lojik tasarım"}');
  const r = await projeSec({ store, llm, oturum: b });
  assert.equal(r.proje, 'Lojik Tasarım');
  assert.match(llm.calls[0].messages[0].content, /Bilinen projeler: Lojik Tasarım/);
});

test('proje degilse null: dokunulmaz; sahibin koydugu proje hic sorulmaz', async () => {
  const store = openDb(':memory:');
  const a = store.addMessage({ role: 'sahip', text: 'selam', channel: 'web' }).oturum;
  assert.deepEqual(await projeSec({ store, llm: sahte('{"proje": null}'), oturum: a }), {});
  assert.equal(store.getSession(a).proje, null);
  store.setSessionProject(a, 'Benim', { kaynak: 'sahip' });
  const llm = sahte('{"proje": "Başka"}');
  assert.equal(await projeSec({ store, llm, oturum: a }), null);
  assert.equal(llm.calls.length, 0);
});

test('sohbette yeni ad soylenince proje butun sohbetleriyle yeniden adlandirilir', async () => {
  const store = openDb(':memory:');
  const a = store.addMessage({ role: 'sahip', text: 'eski iş', channel: 'web' }).oturum;
  store.setSessionProject(a, 'Seneschal geliştirme', { kaynak: 'sahip' });
  store.newSession();
  const b = store.addMessage({ role: 'sahip', text: 'adını Levent yaptım, proje artık Levent geliştirme', channel: 'web' }).oturum;
  const r = await projeSec({ store, llm: sahte('{"proje": "Seneschal geliştirme", "eski_ad": "Seneschal geliştirme", "yeni_ad": "Levent geliştirme"}'), oturum: b });
  assert.deepEqual(r.yeniden, { eski: 'Seneschal geliştirme', yeni: 'Levent geliştirme' });
  assert.equal(store.getSession(a).proje, 'Levent geliştirme');
  assert.equal(store.getSession(a).proje_kaynak, 'sahip', 'kaynak degismez');
  assert.equal(store.getSession(b).proje, 'Levent geliştirme');
  assert.deepEqual(store.projects().map((p) => p.ad), ['Levent geliştirme']);
});

test('model hata verirse sessizce gecer', async () => {
  const store = openDb(':memory:');
  const a = store.addMessage({ role: 'sahip', text: 'x', channel: 'web' }).oturum;
  assert.equal(await projeSec({ store, llm: { chat: async () => { throw new Error('yok'); } }, oturum: a }), null);
});
