// Hafiza ve iliskilerin kirlenmemesi (Efe'nin 24.11.2026 elestirileri):
// gelistirme araci bildirimi hafizaya girmez, sahibinin adi ani olarak yinelenmez, derslerin basligi konudur,
// grupta yazan biri kisi kaydi olmaz, iliskide anahtar kelimeler kisa kartta bilgilerin yerini alir.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import * as I from '../src/memory/iliski.js';
import { tools } from '../src/hands/tools.js';
import { appName, GELISTIRME } from '../src/senses/notifications.js';
import { varlikMd, varlikOku } from '../src/memory/ayna.js';

const tool = (n) => tools.find((t) => t.name === n);

test('bildirim: Claude ve Codex gelistirme araci sayilir', () => {
  assert.equal(appName('Claude'), 'Claude');
  assert.equal(appName('com.openai.codex'), 'Codex');
  assert.ok(GELISTIRME.has('Claude') && GELISTIRME.has('Codex'));
  assert.equal(appName('com.squirrel.Discord.Discord'), 'Discord');
  assert.ok(!GELISTIRME.has('Discord'));
});

test('hatirla: gelistirme araci bildiriminden yazilmaz; baska bildirimden yazilir', () => {
  const store = openDb(':memory:');
  const ev = { id: 1, source: 'bildirim', data: { uygulama: 'Claude', gelistirme: true } };
  const r = tool('hatirla').run({ tur: 'olay', konu: 'Seneschal projesi', bilgi: 'orphan prova process 33868 hâlâ çalışıyor' }, { store, trigger: 'olay', event: ev });
  assert.match(r, /Yazılmadı/);
  assert.equal(store.allMemories().filter((m) => m.subject === 'Seneschal projesi').length, 0);
  const r2 = tool('hatirla').run({ tur: 'olay', konu: 'kargo', bilgi: 'Kargo yarın geliyor' }, { store, trigger: 'olay', event: { id: 2, source: 'bildirim', data: { uygulama: 'Trendyol' } } });
  assert.match(r2, /Hafızaya yazıldı/);
});

test('hatirla: sahibinin adi kimlikte varken ani olarak yinelenmez', () => {
  const store = openDb(':memory:');
  store.set('kimlik', { ad: 'Tilda', sahip: { ad: 'Efe' } });
  const r = tool('hatirla').run({ tur: 'kisi', konu: 'Efe', bilgi: 'Sahibinin adı Efe; ona gündelik hitap edilir.' }, { store, trigger: 'olay', event: { id: 1, source: 'whatsapp', data: {} } });
  assert.match(r, /kimliğinde zaten var/);
  // Ad gecen ama adi soylemeyen bilgi yazilir
  assert.match(tool('hatirla').run({ tur: 'gercek', konu: 'Efe', bilgi: "Efe'nin Enpara kartı var" }, { store, trigger: 'sahip' }), /Hafızaya yazıldı/);
});

test('tepki_kaydet: baslik dersin konusudur, "olumsuz" degil; eski basliklar goc eder', () => {
  const store = openDb(':memory:');
  tool('tepki_kaydet').run({ tepki: 'olumsuz', konu: 'izlenim sorusu', ders: 'İzlenim sorulunca kalıp cümle kurmadan kısa ve dürüst söyle.' }, { store });
  const d = store.memoriesByKind('tepki', 5);
  assert.equal(d[0].subject, 'izlenim sorusu');
  tool('tepki_kaydet').run({ tepki: 'olumsuz', konu: '', ders: 'Gece yazma.' }, { store });
  assert.ok(store.memoriesByKind('tepki', 5).some((m) => m.subject === 'düzeltme'));
  assert.ok(tool('tepki_kaydet').parameters.required.includes('konu'));
});

test('db: eski "olumsuz/olumlu" ders basliklari okunur hale gelir', async () => {
  const { DatabaseSync } = await import('node:sqlite');
  const fs = await import('node:fs');
  const os = await import('node:os');
  const path = await import('node:path');
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'sen-')), 'db.sqlite');
  let store = openDb(f);
  store.remember({ kind: 'tepki', subject: 'olumsuz', text: 'a' });
  store.remember({ kind: 'tepki', subject: 'olumlu', text: 'b' });
  store.db.close();
  store = openDb(f);
  assert.deepEqual(store.memoriesByKind('tepki', 5).map((m) => m.subject).sort(), ['beğeni', 'düzeltme']);
  store.db.close();
  void DatabaseSync;
});

test('varlik_tani: grupta yazan yeni biri kisi olmaz; birebir ya da sahibinden gelen olur', () => {
  const store = openDb(':memory:');
  const grup = { id: 1, source: 'whatsapp', data: { kimden: 'Ceren', grup: true } };
  assert.match(tool('varlik_tani').run({ ad: 'Ceren', tur: 'kisi', bilgi: 'Grupta duyuru paylaştı' }, { store, trigger: 'olay', event: grup }), /Kaydedilmedi/);
  assert.equal(I.bul(store, 'Ceren').length, 0);
  // Kurum grupta gecse de kaydedilebilir (kisi esigi kisiler icin)
  assert.match(tool('varlik_tani').run({ ad: 'Habitat Derneği', tur: 'kurum' }, { store, trigger: 'olay', event: grup }), /Tanındı/);
  // Birebir yazisan kisi
  assert.match(tool('varlik_tani').run({ ad: 'Emre', tur: 'kisi' }, { store, trigger: 'olay', event: { id: 2, source: 'whatsapp', data: { kimden: 'Emre', grup: false } } }), /Tanındı/);
  // Zaten taninan biri grupta yazinca bilgisi eklenir
  assert.match(tool('varlik_tani').run({ ad: 'Emre', bilgi: 'Ağlar dersini alıyor' }, { store, trigger: 'olay', event: grup }), /Tanındı/);
  // Sahibin soz ettigi kisi her zaman
  assert.match(tool('varlik_tani').run({ ad: 'Ceren', tur: 'kisi' }, { store, trigger: 'sahip' }), /Tanındı/);
});

test('varlik_tani: uzun bilgi yarim kesilmez, yeniden yazilmasi istenir', () => {
  const store = openDb(':memory:');
  assert.throws(() => tool('varlik_tani').run({ ad: 'Yağmur', bilgi: 'x'.repeat(200) }, { store, trigger: 'sahip' }), /160 harften uzun/);
});

test('iliski: anahtar kelimeler eklenir, tekrar etmez, kisa kartta bilgilerin yerini alir; MD aynasinda gidip gelir', () => {
  const store = openDb(':memory:');
  let v = I.tani(store, { ad: 'Yağmur', etiketler: 'sınıf arkadaşı, ağlar dersi', bilgi: 'Ağlar dersinin genelde salı olduğunu söyledi.' });
  v = I.tani(store, { ad: 'Yağmur', etiketler: 'Ağlar dersi, 3. sınıf' });
  assert.deepEqual(v.etiketler, ['sınıf arkadaşı', 'ağlar dersi', '3. sınıf']);
  const kisa = I.kart(store, v.id, { kisa: true });
  assert.match(kisa, /sınıf arkadaşı, ağlar dersi, 3\. sınıf/);
  assert.doesNotMatch(kisa, /salı olduğunu/);
  assert.match(kisa, /1 bilgi daha; gerekirse kim_bu/);
  assert.match(I.kart(store, v.id), /salı olduğunu/, 'tam kart ayrintiyi verir');
  const liste = I.liste(store);
  const md = varlikMd(liste.find((x) => x.id === v.id), new Map(liste.map((x) => [x.id, x.ad])));
  assert.match(md, /Anahtar kelimeler: sınıf arkadaşı, ağlar dersi, 3\. sınıf/);
  assert.deepEqual(varlikOku(md.replace('3. sınıf', 'DPÜ')).etiketler, ['sınıf arkadaşı', 'ağlar dersi', 'DPÜ']);
});

test('iliski: yalniz disaridan bir kez gorulen kisi tanidik sayilmaz', () => {
  const store = openDb(':memory:');
  I.tani(store, { ad: 'Sevde', tur: 'kisi', bilgi: 'Grupta duyuru paylaştı', kaynak: 'olay:whatsapp' });
  I.tani(store, { ad: 'Emre', tur: 'kisi', kanal: 'whatsapp', deger: 'Emre Ayhan', kaynak: 'olay:whatsapp' });
  assert.equal(I.sayi(store), 1);
  assert.ok(I.zayifMi(I.liste(store).find((v) => v.ad === 'Sevde')));
});
