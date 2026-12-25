// Lafin arasinda gecen yakinlar: model atlasa da sahibinin kendi cumlesinden kaydedilir; alinti, seslenme ve uydurma ad girmez.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import * as iliski from '../src/memory/iliski.js';
import { gecenKisiler, tekilYakinlar, roller, kendiSozu } from '../src/mind/gecen-kisi.js';

const depo = () => { const s = openDb(':memory:'); s.set('kimlik', { ad: 'Deneme', dogum: 1, sahip: { ad: 'Ada' } }); return s; };
const adlar = (s) => iliski.liste(s).filter((v) => v.tur !== 'sahip').map((v) => v.ad).sort();
const bag = (s, ad) => iliski.liste(s).find((v) => v.ad === ad)?.baglar.map((g) => `${g.tur}>${g.b_tur}`);
const model = (kisiler) => { const m = { n: 0, chat: async () => { m.n++; return { content: JSON.stringify({ kisiler }) }; } }; return m; };

test('tekil yakin modelsiz kaydedilir ve sahibine baglanir; ikinci kez acilmaz', () => {
  const s = depo();
  assert.deepEqual(tekilYakinlar(s, "Babam Kemal Bursa'da annemle yaşıyor."), ['Annem', 'Babam']);
  assert.deepEqual(bag(s, 'Annem'), ['annesi>sahip']);
  assert.deepEqual(tekilYakinlar(s, 'annemi aradım, babama da söyledim'), []);
  assert.deepEqual(adlar(s), ['Annem', 'Babam']);
});

test('model baska adla kaydettiyse yenisi acilmaz; eş ve koca ayni kisidir', () => {
  const s = depo();
  iliski.bagla(s, { a: 'Kemal', tur: 'babası', b: 'sahibim' });
  iliski.bagla(s, { a: 'Deniz', tur: 'eşi', b: 'sahibim' });
  assert.deepEqual(tekilYakinlar(s, 'Babam geldi, kocam da yolda'), []);
  assert.deepEqual(adlar(s), ['Deniz', 'Kemal']);
});

test('alinti, baskasinin sozu, seslenme, benzetme ve yapistirma kisi acmaz', () => {
  const s = depo();
  for (const m of ['Şunu yazmış: "annem hastanede"', 'Can dedi ki annem gelmiş', '> babam aradı', 'çalış babam çalış', 'hadi babam', 'vay anam babam', 'eşim dostum hep burada', 'annem gibi konuştun', 'Annemarie diye biri', "Can'ın annesi geldi", '```\nbabam\n```', `annem ${'x'.repeat(1600)}`]) assert.deepEqual(tekilYakinlar(s, m), [], m);
  assert.deepEqual(adlar(s), []);
});

test('adi gecen yakin: model atladiysa kisa cagriyla eklenir; model zaten kaydettiyse cagri yapilmaz', async () => {
  const s = depo();
  const m = model([{ ad: 'Derya', bag: 'kuzeni' }]);
  assert.deepEqual(await gecenKisiler({ store: s, llm: m, metin: 'kuzenim derya yarın geliyor' }), ['Derya']);
  assert.deepEqual(bag(s, 'Derya'), ['kuzeni>sahip']);
  await gecenKisiler({ store: s, llm: m, metin: 'kuzenim Derya geldi', araclar: ['varlik_tani'] });
  assert.equal(m.n, 1);
  await gecenKisiler({ store: s, llm: m, metin: 'bugün hava güzel' });
  assert.equal(m.n, 1);
  await gecenKisiler({ store: s, llm: m, metin: 'kuzenim Derya yine geldi' });
  assert.equal(iliski.liste(s).find((v) => v.ad === 'Derya').baglar.length, 1);
});

test('uydurma ad, cumlede olmayan bag, rol kelimesi ve bozuk cevap yazilmaz', async () => {
  const s = depo();
  const dene = (k, metin = 'arkadaşım Cem ile konuştum') => gecenKisiler({ store: s, llm: model(k), metin });
  assert.deepEqual(await dene([{ ad: 'Mert', bag: 'arkadaşı' }]), []);
  assert.deepEqual(await dene([{ ad: 'Cem', bag: 'kardeşi' }]), []);
  assert.deepEqual(await dene([{ ad: 'arkadaşım', bag: 'arkadaşı' }]), []);
  assert.deepEqual(await dene('x'), []);
  assert.deepEqual(await gecenKisiler({ store: s, llm: { chat: async () => { throw new Error('yok'); } }, metin: 'arkadaşım Cem' }), []);
  assert.deepEqual(adlar(s), []);
  assert.deepEqual(await dene([{ ad: 'Cem', bag: 'arkadaşı' }]), ['Cem']);
});

test('gunluk cagri siniri', async () => {
  const s = depo();
  const m = model([]);
  for (let i = 0; i < 25; i++) await gecenKisiler({ store: s, llm: m, metin: 'arkadaşım geldi' });
  assert.equal(m.n, 20);
});

test('roller: cogul ve ekli bicim; baskasinin yakini degil', () => {
  assert.deepEqual(roller('müşterilerimden Sena'), { müşterilerim: 'müşterisi' });
  assert.deepEqual(roller("müşterilerim Kuzey'den Bora"), { müşterilerim: 'müşterisi' });
  assert.deepEqual(roller('kardeşimle gittik'), { kardeşim: 'kardeşi' });
  assert.deepEqual(roller("Can'ın kardeşi geldi"), {});
  assert.equal(kendiSozu('a "b" c').trim(), 'a   c');
});

test('model kisiyi kaydedip bagini unuttuysa bag cumleden kurulur; en uzun rol kazanir', async () => {
  const s = depo();
  iliski.tani(s, { ad: 'Onur', tur: 'kisi' });
  const m = model([]);
  assert.deepEqual(await gecenKisiler({ store: s, llm: m, metin: "iş arkadaşım Onur raporu yine geç attı", araclar: ['varlik_tani'] }), ['Onur']);
  assert.deepEqual(bag(s, 'Onur'), ['iş arkadaşı>sahip']);
  assert.equal(m.n, 0);
  assert.deepEqual(await gecenKisiler({ store: s, llm: m, metin: "arkadaşım Onur'a yazdım", araclar: ['varlik_tani'] }), []);
});

test('Ingilizce konusan sahip: yakinlar modelsiz, adli kisiler kisa cagriyla kaydedilir', async () => {
  const s = depo();
  assert.deepEqual(tekilYakinlar(s, "my mom's visiting, my father-in-law too"), ['Mom']);
  assert.deepEqual(tekilYakinlar(s, 'call my mother'), []);
  assert.deepEqual(bag(s, 'Mom'), ['mother>sahip']);
  assert.deepEqual(tekilYakinlar(s, 'Tom said that my dad called. He wrote: my wife left'), []);
  const m = model([{ ad: 'ian', bag: 'cousin' }]);
  assert.deepEqual(await gecenKisiler({ store: s, llm: m, metin: 'my cousin ian is moving' }), ['ian']);
  assert.deepEqual(bag(s, 'Ian'), ['cousin>sahip']);
  assert.deepEqual(roller('oh my god the song is great'), {});
  assert.deepEqual(roller('my coworkers are late'), { 'my coworkers': 'coworker' });
});
