import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { Gate } from '../src/hands/gate.js';
import { karne, karneMetni, oneriVarMi, ONERI_ESIK } from '../src/hands/guven.js';
import { situation } from '../src/mind/context.js';

function kur() {
  const store = openDb(':memory:');
  let t = Date.parse('2026-11-22T12:00:00Z');
  store.now = () => t;
  const said = [];
  const gate = new Gate({ store, say: async (text, o) => { said.push({ text, ...o }); } });
  const ileri = (ms) => { t += ms; };
  gate.ileri = ileri;
  return { store, gate, said, ileri };
}
// Gunde en fazla 3 baskasina_mesaj (siklik siniri): her oneri ayri bir gunde
const golge = async (gate, i) => { gate.ileri(86400e3); return gate.execute('baskasina_mesaj', { kisi: 'Ayşe', mesaj: `mesaj ${i}`, neden: 'test' }, { trigger: 'olay' }); };
const sonId = (store) => store.recentActions(1)[0].id;

test('güven: karne doğru/hayır/cevapsız sayar; son reddedilenler özetlenir', async () => {
  const { store, gate } = kur();
  await golge(gate, 1); await gate.karar(sonId(store), 'dogru');
  await golge(gate, 2); await gate.karar(sonId(store), 'hayir');
  await golge(gate, 3); // cevapsiz
  const k = karne(store).baskasina_mesaj;
  assert.equal(k.olumlu, 1);
  assert.equal(k.olumsuz, 1);
  assert.equal(k.cevapsiz, 1);
  assert.equal(k.seri, 0);
  assert.match(k.sonRed[0].ozet, /Ayşe: "mesaj 2"/);
});

test('güven: zihin bağlamında tepkiler görünür; tepki yoksa bölüm yok', async () => {
  const { store, gate } = kur();
  assert.equal(karneMetni(store), '');
  assert.doesNotMatch(situation(store), /önerilerine verdiği tepkiler/);
  await golge(gate, 1); await gate.karar(sonId(store), 'hayir');
  assert.match(situation(store), /önerilerine verdiği tepkiler[\s\S]*Başkasına mesaj göndermek \(baskasina_mesaj\): 0 doğru, 1 hayır\. Son reddedilenler: #\d+ Ayşe/);
});

test('güven: gölgede üst üste yeterince "doğru" deyince bir kez yetki önerisi gelir; yetkiyi kendisi açmaz', async () => {
  const { store, gate, said, ileri } = kur();
  for (let i = 0; i < ONERI_ESIK; i++) { await golge(gate, i); await gate.karar(sonId(store), 'dogru'); }
  const oneri = said.filter((s) => /Ayarlar → Güvenlik/.test(s.text));
  assert.equal(oneri.length, 1);
  assert.match(oneri[0].text, /Son 5 gölge önerimde "başkasına mesaj göndermek" için hep doğru dedin/);
  assert.equal(gate.perms().baskasina_mesaj, 'golge', 'yetki değişmedi');
  // Tekrar dogru: 14 gun icinde yeni oneri yok
  await golge(gate, 9); await gate.karar(sonId(store), 'dogru');
  assert.equal(said.filter((s) => /Ayarlar → Güvenlik/.test(s.text)).length, 1);
  ileri(10 * 86400e3);
  for (let i = 0; i < ONERI_ESIK; i++) { await golge(gate, i); await gate.karar(sonId(store), 'dogru'); }
  assert.equal(said.filter((s) => /Ayarlar → Güvenlik/.test(s.text)).length, 2);
});

test('güven: bir "hayır" seriyi sıfırlar; "sor" modundaki yetenek için öneri yok', async () => {
  const { store, gate } = kur();
  for (let i = 0; i < ONERI_ESIK - 1; i++) { await golge(gate, i); await gate.karar(sonId(store), 'dogru'); }
  await golge(gate, 'x'); await gate.karar(sonId(store), 'hayir');
  await golge(gate, 'y'); await gate.karar(sonId(store), 'dogru');
  assert.equal(karne(store).baskasina_mesaj.seri, 1);
  assert.equal(oneriVarMi(store, 'baskasina_mesaj', 'golge'), null);
  assert.equal(oneriVarMi(store, 'komut_calistir', 'sor'), null);
});

test('güven: Güvenlik ekranı için permList karneyi taşır', async () => {
  const { store, gate } = kur();
  await golge(gate, 1); await gate.karar(sonId(store), 'dogru');
  const p = gate.permList().find((x) => x.tool === 'baskasina_mesaj');
  assert.deepEqual(p.karne, { olumlu: 1, olumsuz: 0, cevapsiz: 0 });
});

test('güven: 30 günden eski tepkiler sayılmaz', async () => {
  const { store, gate, ileri } = kur();
  await golge(gate, 1); await gate.karar(sonId(store), 'hayir');
  ileri(31 * 86400e3);
  assert.equal(karne(store).baskasina_mesaj.olumsuz, 0);
});
