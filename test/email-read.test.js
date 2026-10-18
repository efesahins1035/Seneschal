import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tools } from '../src/hands/tools.js';
import { channelsText } from '../src/mind/context.js';

const tool = tools.find((t) => t.name === 'eposta_oku');

test('eposta_oku: sadece sahibi için, serbest; bağlı değilse açıkça söyler', async () => {
  assert.equal(tool.sahipOnly, true);
  assert.equal(tool.tier, 'serbest');
  await assert.rejects(tool.run({}, { gate: { services: {} } }), /bağlı değil/);
  const calls = [];
  const email = { ready: true, read: async (a) => { calls.push(a); return 'liste'; } };
  assert.equal(await tool.run({ ara: 'hoca' }, { gate: { services: { email } } }), 'liste');
  assert.deepEqual(calls, [{ ara: 'hoca' }]);
});

test('bağlantı metni: e-posta bağlıyken okuyabileceğini bilir', () => {
  const t = channelsText({ email: { ready: true, cfg: { user: 'a@b.com' } } });
  assert.match(t, /E-posta: bağlı \(a@b\.com\)/);
  assert.match(t, /eposta_oku/);
  assert.match(channelsText({}), /E-posta: bağlı değil; sahibin Ayarlar/);
});
