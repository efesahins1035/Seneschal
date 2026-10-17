import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import { Gate } from '../src/hands/gate.js';
import { renderFigure, KAPUSON, UST, AKSESUAR, RENK } from '../src/look/wardrobe.js';
import { lookState, lookView, wear, dislike, setPrefs, needsChoice, lookText } from '../src/look/index.js';
import { situation } from '../src/mind/context.js';

test('gardırop: 10+10 kapüşon, 10 üst; her parça çizilir, animasyon sınıfları korunur', () => {
  assert.equal(KAPUSON.erkek.length, 10);
  assert.equal(KAPUSON.kadin.length, 10);
  assert.equal(UST.length, 10);
  assert.ok(AKSESUAR.length >= 9);
  for (const [g, list] of Object.entries(KAPUSON)) {
    for (const h of list) for (const u of UST) for (const a of AKSESUAR) {
      const s = renderFigure({ kapuson: h.id, ust: u.id, aksesuar: a.id, kapusonRenk: 'gece', ustRenk: 'kor' }, g);
      for (const cls of ['class="body"', 'class="face"', 'class="eyes"', 'class="glow"', 'class="ember"', 'class="hood"']) assert.ok(s.includes(cls), `${g}/${h.id}/${u.id}/${a.id}: ${cls}`);
      assert.ok(!/undefined|NaN/.test(s), `${g}/${h.id}/${u.id}/${a.id}`);
    }
  }
  const two = renderFigure({ kapuson: 'cizgili' }, 'erkek', 'a') + renderFigure({ kapuson: 'cizgili' }, 'erkek', 'b');
  assert.ok(two.includes('url(#kapusonKesa)') && two.includes('url(#kapusonKesb)'), 'aynı sayfada kimlikler çakışmaz');
  assert.equal(Object.keys(RENK).length, 10);
});

test('görünüm: cinsiyeti sahibi seçer; kendisi seçer, beğenilmeyeni kendiliğinden giymez; sahibi giydirebilir', () => {
  const store = openDb(':memory:');
  store.now = () => Date.parse('2026-10-18T09:00:00+03:00');
  assert.equal(needsChoice(store), false, 'cinsiyet seçilmeden sabah seçimi yok');
  assert.equal(lookText(store), '');
  setPrefs(store, { cinsiyet: 'kadin' });
  assert.equal(needsChoice(store), true);
  assert.match(situation(store), /henüz seçmedin: güne başlarken/);
  assert.throws(() => wear(store, { kapuson: 'sivri' }), /kadın kapuson seçeneklerinde yok/);
  wear(store, { kapuson: 'fiyonk', kapusonRenk: 'pembe', ust: 'kazak', ustRenk: 'krem' }, { neden: 'Pazar, rahat bir gün.' });
  assert.equal(needsChoice(store), false);
  assert.match(lookText(store), /Fiyonklu kapüşon \(Pembe\), Kazak \(Krem\)/);
  dislike(store, ['ust:kazak', 'renk:pembe', 'zararli<script>']);
  assert.deepEqual(lookState(store).begenilmeyen, ['ust:kazak', 'renk:pembe']);
  assert.throws(() => wear(store, { ust: 'kazak' }), /beğenmemişti/);
  assert.throws(() => wear(store, { kapusonRenk: 'pembe' }), /beğenmemişti/);
  wear(store, { ust: 'kazak' }, { kim: 'sahip' }); // sahibi isterse giydirir
  assert.equal(lookView(store).giyili.ust, 'kazak');
  assert.match(lookText(store), /sahibin seçti/);
  assert.match(lookText(store), /beğenmediği.*Kazak \(ust\).*Pembe \(renk\)/);
  // Cinsiyet degisince kapuson o setten olur
  setPrefs(store, { cinsiyet: 'erkek' });
  assert.equal(lookView(store).giyili.kapuson, 'klasik');
  // Ertesi gun yeniden secmesi gerekir
  store.now = () => Date.parse('2026-10-19T08:00:00+03:00');
  assert.equal(needsChoice(store), true);
  setPrefs(store, { otomatik: false });
  assert.equal(needsChoice(store), false, 'kapalıysa kendisi seçmez');
});

test('kiyafet_sec yeteneği: beğenmedigi kaydedilir, yenisi giyilir, arayüze haber verilir', async () => {
  const store = openDb(':memory:');
  const gate = new Gate({ store, say: async () => {} });
  let changed = 0;
  gate.services = { look: { changed: () => changed++ } };
  const none = await gate.execute('kiyafet_sec', { ust: 'gomlek' }, { trigger: 'olay' });
  assert.match(none.text, /cinsiyetini\) seçmedi/);
  setPrefs(store, { cinsiyet: 'erkek' });
  wear(store, { ust: 'panco' });
  const r = await gate.execute('kiyafet_sec', { ust: 'ceket', ust_renk: 'gece', aksesuar: 'papyon', neden: 'Sahibim pançoyu sevmedi.', begenmedigi: ['ust:panco'] }, { trigger: 'sahip' });
  assert.equal(r.ok, true);
  assert.match(r.text, /Ceket \(Gece\), Papyon/);
  assert.match(r.text, /ust:panco/);
  assert.equal(changed, 1);
  assert.equal(lookView(store).bugun.neden, 'Sahibim pançoyu sevmedi.');
});

test('görünüm: "beğenmedim" parça söylenmezse kombinin bütünü kaydedilir; aynı kombin tekrar giyilmez', () => {
  const store = openDb(':memory:');
  setPrefs(store, { cinsiyet: 'erkek' });
  wear(store, { kapuson: 'sivri', kapusonRenk: 'krem', ust: 'kazak', ustRenk: 'krem' });
  const [k] = dislike(store, ['kombin']);
  assert.equal(k, 'kombin:sivri.krem.kazak.krem');
  assert.throws(() => wear(store, { aksesuar: 'atki' }), /tam bu kombini/, 'sadece aksesuar değişirse aynı kombin sayılır');
  wear(store, { ustRenk: 'gece' }); // bir parca degisince serbest
  assert.match(lookText(store), /beğenmediği.*şu kombin: Sivri uçlu kapüşon \(Krem\), Kazak \(Krem\)/);
});

test('görünüm: tılsım rengi sahibinin kalıcı seçimi; özel renkler; çizime yansır', () => {
  const store = openDb(':memory:');
  setPrefs(store, { cinsiyet: 'erkek' });
  assert.equal(lookState(store).tilsim, '#f0a35e', 'varsayılan kor');
  assert.throws(() => setPrefs(store, { tilsim: 'sarı' }), /#rrggbb/);
  setPrefs(store, { tilsim: '#4FC3F7' });
  wear(store, { kapusonRenk: '#22aa66', ust: 'kazak', ustRenk: 'gece' });
  const v = lookView(store);
  assert.equal(v.tilsim, '#4fc3f7');
  assert.ok(v.svg.includes('stop-color="#4fc3f7"'), 'tılsım ışığı');
  assert.ok(v.svg.includes('#22aa66'), 'özel kapüşon rengi');
  assert.match(lookText(store), /özel renk #22aa66/);
  assert.throws(() => wear(store, { ustRenk: '#zzz' }), /seçeneklerinde yok/);
  // Ertesi gun kiyafet degisse de tilsim kalir
  wear(store, { ust: 'gomlek' });
  assert.equal(lookView(store).tilsim, '#4fc3f7');
});
