// Tek bir kaydin model hatasi arka plani kilitlemez; herkesi etkileyen hata ise hicbir seyi kaybettirmez
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { Mind } from '../src/mind/index.js';
import { Gate } from '../src/hands/gate.js';
import { kesintiMi } from '../src/mind/kesinti.js';

function kur(chat) {
  const store = openDb(':memory:');
  const t = Date.now();
  store.set('kimlik', { ad: 'Deneme', dogum: t - 9 * 86400e3 });
  const say = async () => ({});
  const gate = new Gate({ store, say });
  const mind = new Mind({ llm: { name: 'sahte', chat }, store, gate, bus: { ui() {}, publish: (e) => store.addEvent(e) }, say });
  const don = async (n) => { for (let i = 0; i < n; i++) { mind.backoff = 0; await mind.tick(); } };
  const durum = () => store.db.prepare("SELECT text, status FROM events WHERE source = 'eposta' ORDER BY id").all().map((e) => [e.text, e.status]);
  return { store, don, durum, t };
}
const SUZGEC = new Error('OpenAI HTTP 400: content_filter');

test('ozetlenemeyen konusma 3 denemede atlanir; hafiza duzenleme durmaz', async () => {
  let yansima = 0;
  const w = kur(async (r) => { if (/özetliyorsun/.test(r.system)) throw SUZGEC; if (/kendi kendine düşünüyorsun/.test(r.system)) yansima++; return { content: 'tamam', toolCalls: [] }; });
  for (let i = 0; i < 25; i++) w.store.db.prepare("INSERT INTO messages(ts, role, text, channel) VALUES (?, 'sahip', ?, 'web')").run(w.t - 10 * 3600e3 + i * 1000, `m${i}`);
  await w.don(5);
  assert.equal(yansima, 1);
  assert.equal(w.store.db.prepare('SELECT ozet FROM konusmalar').get().ozet, '25 mesajlık bir konuşma.');
});

test('suzgece takilan olay otekileri bekletmez, kendisi 3 denemede kapanir', async () => {
  const w = kur(async (r) => { if (JSON.stringify(r.messages).includes('zehirli')) throw SUZGEC; return { content: '[]', toolCalls: [] }; });
  for (const text of ['iyi', 'zehirli']) w.store.addEvent({ source: 'eposta', kind: 'yeni_posta', text, data: { kimden: 'a' } });
  await w.don(6);
  const d = Object.fromEntries(w.durum());
  assert.notEqual(d.iyi, 'yeni');
  assert.equal(d.zehirli, 'hata');
});

test('anahtar gecersiz ya da kota bitmisken olay kaybolmaz', async () => {
  for (const hata of ['Anthropic HTTP 401: invalid x-api-key', 'Anthropic HTTP 400: Your credit balance is too low', 'Ollama HTTP 404: model "x" not found', 'fetch failed']) {
    assert.ok(kesintiMi(new Error(hata)), hata);
    const w = kur(async () => { throw new Error(hata); });
    w.store.addEvent({ source: 'eposta', kind: 'yeni_posta', text: 'önemli', data: { kimden: 'a' } });
    await w.don(6);
    assert.deepEqual(w.durum(), [['önemli', 'yeni']], hata);
  }
  assert.ok(!kesintiMi(SUZGEC));
});
