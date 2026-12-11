// Hafiza sonumu: tek soz odak olmaz, tekrar ve gun yayilimi yerlestirir (insan hafizasi gibi).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDb } from '../src/core/db.js';
import { seedMemory, memoryContext, vitality, promote, fmtMemory } from '../src/memory/index.js';
import { reflect } from '../src/mind/reflect.js';
import { checkRule, DEFAULTS } from '../src/core/settings.js';

const DAY = 86400e3;
const T0 = Date.UTC(2026, 5, 1, 9, 0, 0);

function mk() {
  const store = openDb(':memory:');
  let t = T0;
  store.now = () => t;
  const at = (ms) => { t = ms; };
  return { store, at };
}
const row = (store, id) => store.db.prepare('SELECT * FROM memories WHERE id = ?').get(id);

test('tek söz 10 gün sonra bağlamda yok ama hepsi:true ile aranınca bulunur', () => {
  const { store, at } = mk();
  const id = store.remember({ kind: 'olay', subject: 'haftasonu', text: 'Cumartesi dağ yürüyüşü yapmayı düşünüyorum', kaynak: 'sahip_sohbet' });
  at(T0 + 10 * DAY);
  const ctx = memoryContext(store, 'dağ yürüyüşü nasıl gitti');
  assert.doesNotMatch(ctx, /dağ yürüyüşü/);
  assert.ok(store.searchMemory('dağ yürüyüşü', { hepsi: true }).some((m) => m.id === id), 'hepsi:true bulur');
  // 2 gün sonra ise bağlamda geçici olarak görünür
  at(T0 + 2 * DAY);
  assert.match(memoryContext(store, 'başka bir şey'), /Son günlerde geçen, geçici[\s\S]*dağ yürüyüşü/);
});

test('aynı konu 3 farklı günde yerleşik olur; aynı gün 5 kez geçici kalır', () => {
  const { store, at } = mk();
  const a = store.remember({ kind: 'aliskanlik', subject: 'kosu', text: 'Sabahları koşuya çıkıyor', kaynak: 'sahip_sohbet' });
  assert.equal(row(store, a).durum, 'gecici');
  at(T0 + 1 * DAY);
  assert.equal(store.remember({ kind: 'aliskanlik', subject: 'kosu', text: 'Sabahları koşuya çıkıyor', kaynak: 'sahip_sohbet' }), a);
  assert.equal(row(store, a).durum, 'gecici');
  at(T0 + 2 * DAY);
  store.reinforce(a, { now: T0 + 2 * DAY, kaynak: 'sahip_sohbet' });
  const r = row(store, a);
  assert.equal(r.gun_sayisi, 3);
  assert.equal(r.tekrar, 3);
  assert.equal(r.durum, 'yerlesik');

  const b = store.remember({ kind: 'gercek', subject: 'x', text: 'Kırmızı bir kalem aldı' });
  for (let i = 1; i <= 4; i++) store.reinforce(b, { now: T0 + 2 * DAY + i * 1000 });
  assert.equal(row(store, b).tekrar, 5);
  assert.equal(row(store, b).gun_sayisi, 1);
  assert.equal(row(store, b).durum, 'gecici');
  // 3 gün olsa da aralık 2 günden azsa yerleşmez
  const c = store.remember({ kind: 'gercek', subject: 'y', text: 'Mavi bir defter aldı' });
  store.reinforce(c, { now: T0 + 2 * DAY + 14 * 3600e3 });
  store.reinforce(c, { now: T0 + 2 * DAY + 30 * 3600e3 });
  assert.equal(row(store, c).durum, 'gecici');
});

test('çekirdek isteği: sohbetten aday, 3 güne yayılınca core; açık istek hemen core', () => {
  const { store, at } = mk();
  const a = store.remember({ kind: 'gercek', subject: 'okul', text: 'Bilgisayar mühendisliği okuyor', core: true, kaynak: 'sahip_sohbet' });
  assert.equal(row(store, a).core, 0);
  assert.equal(row(store, a).cekirdek_aday, 1);
  assert.ok(!store.coreMemories().some((m) => m.id === a));
  at(T0 + 1 * DAY); store.reinforce(a, { now: T0 + 1 * DAY, kaynak: 'sahip_sohbet' });
  at(T0 + 3 * DAY); store.reinforce(a, { now: T0 + 3 * DAY, kaynak: 'sahip_sohbet' });
  assert.equal(row(store, a).core, 1);
  assert.ok(store.coreMemories().some((m) => m.id === a));

  const b = store.remember({ kind: 'gercek', subject: 'ad', text: 'Takma adı Kurt', core: true, kaynak: 'sahip_acik' });
  assert.equal(row(store, b).core, 1);
  assert.equal(row(store, b).durum, 'yerlesik');
  const c = store.remember({ kind: 'gercek', subject: 'renk', text: 'En sevdiği renk lacivert', kaynak: 'sahip_acik' });
  assert.equal(row(store, c).durum, 'yerlesik');
  assert.equal(row(store, c).core, 0);
});

test('fmt: tarih ve sayı; geçici/yerleşik', () => {
  const { store, at } = mk();
  const a = store.remember({ kind: 'gercek', subject: 'X', text: 'Bir şey söyledi', kaynak: 'sahip_sohbet' });
  at(T0 + 10 * DAY);
  const s = fmtMemory(row(store, a), store.now());
  assert.match(s, /^#\d+ \[gercek\/X\] Bir şey söyledi/);
  assert.match(s, /10 gün önce/);
  assert.match(s, /bir kez/);
  assert.match(s, /geçici/);
  const b = store.remember({ kind: 'gercek', subject: 'Z', text: 'Uzun süredir bilinen', kaynak: 'sahip_acik' });
  for (const d of [11, 20, 31]) store.reinforce(b, { now: T0 + 10 * DAY + d * DAY });
  const s2 = fmtMemory(row(store, b), T0 + 10 * DAY + 31 * DAY);
  assert.match(s2, /haftadır|gündür/);
  assert.match(s2, /farklı gün/);
  assert.match(s2, /yerleşik/);
});

test('updateMemory ilk_ts ve son_gorulme değiştirmez', () => {
  const { store, at } = mk();
  const a = store.remember({ kind: 'gercek', subject: 'a', text: 'eski metin burada' });
  const before = row(store, a);
  at(T0 + 5 * DAY);
  store.updateMemory(a, 'yeni metin burada');
  const after = row(store, a);
  assert.equal(after.text, 'yeni metin burada');
  assert.equal(after.son_gorulme, before.son_gorulme);
  assert.equal(after.ilk_ts, before.ilk_ts);
});

test('reinforceFromText: sahibin mesajıyla eşleşen anıyı güçlendirir', () => {
  const { store, at } = mk();
  const a = store.remember({ kind: 'kisi', subject: 'Ayşe', text: 'Ayşe sahibinin sevgilisi', kaynak: 'sahip_sohbet' });
  const z = store.remember({ kind: 'gercek', subject: 'alakasiz', text: 'Pazartesi diş randevusu var', kaynak: 'sahip_sohbet' });
  at(T0 + 1 * DAY);
  const ids = store.reinforceFromText('Ayşe ile akşam sinemaya gideceğiz', { now: T0 + 1 * DAY, kaynak: 'sahip_sohbet', limit: 3 });
  assert.deepEqual(ids, [a]);
  assert.equal(row(store, a).gun_sayisi, 2);
  assert.equal(row(store, z).gun_sayisi, 1);
  assert.deepEqual(store.reinforceFromText('', { now: T0 }), []);
});

test('vitality ve promote saf fonksiyonlar', () => {
  const m = { kind: 'olay', weight: 1, son_gorulme: T0, gun_sayisi: 1, core: 0, durum: 'gecici' };
  assert.ok(Math.abs(vitality(m, T0 + 7 * DAY, { yariOmurGun: 7 }) - 0.5) < 1e-9);
  assert.ok(vitality({ ...m, gun_sayisi: 5 }, T0 + 7 * DAY, { yariOmurGun: 7 }) > 0.5);
  assert.equal(vitality({ ...m, kind: 'tepki', durum: 'yerlesik' }, T0 + 900 * DAY, { yariOmurGun: 7 }), 1);
  assert.ok(vitality({ ...m, kind: 'tepki' }, T0 + 900 * DAY, { yariOmurGun: 7 }) < 0.01, 'aday ders soner');
  assert.equal(promote({ ...m, kind: 'tepki', tekrar: 2 }).durum, 'yerlesik');
  assert.equal(vitality({ ...m, core: 1, durum: 'yerlesik' }, T0 + 900 * DAY, { yariOmurGun: 7 }), 1);
  assert.ok(vitality({ ...m, kind: 'kisi' }, T0 + 30 * DAY, { yariOmurGun: 7 }) > vitality({ ...m, kind: 'gercek' }, T0 + 30 * DAY, { yariOmurGun: 7 }));
  assert.equal(promote({ ...m, gun_sayisi: 2, ilk_ts: T0 }).durum, 'gecici');
  assert.equal(promote({ ...m, gun_sayisi: 3, ilk_ts: T0, son_gorulme: T0 + 3 * DAY, cekirdek_aday: 1 }).core, 1);
  assert.equal(promote({ ...m, kaynak: 'sahip_acik', ilk_ts: T0 }).durum, 'yerlesik');
});

test('hafıza bağlamı: temel / ilgili / geçici ayrı başlıklar; geçici temel bilgilerde değil', () => {
  const { store, at } = mk();
  seedMemory(store);
  const g = store.remember({ kind: 'olay', subject: 'sinav', text: 'Fizik sınavı için çalışıyor', kaynak: 'sahip_sohbet' });
  at(T0 + 1 * DAY);
  const ctx = memoryContext(store, 'merhaba');
  const [temel, rest] = ctx.split(/\n\nSon günlerde geçen, geçici:/);
  assert.match(temel, /^Temel bilgiler:/);
  assert.doesNotMatch(temel, /Fizik/);
  assert.match(rest, new RegExp(`#${g} `));
});

test('göç: eski şemadaki core=1 ve tepki kayıtları yerleşik açılır; musings yeni sütunlar', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sen-hs-'));
  const f = path.join(dir, 'eski.db');
  const old = new DatabaseSync(f);
  old.exec(`CREATE TABLE memories (id INTEGER PRIMARY KEY, ts INTEGER NOT NULL, updated INTEGER NOT NULL, kind TEXT NOT NULL, subject TEXT NOT NULL DEFAULT '', text TEXT NOT NULL, weight REAL NOT NULL DEFAULT 1, core INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE musings (id INTEGER PRIMARY KEY, ts INTEGER NOT NULL, text TEXT NOT NULL);`);
  const ins = old.prepare('INSERT INTO memories(ts, updated, kind, subject, text, weight, core) VALUES (?, ?, ?, ?, ?, 1, ?)');
  ins.run(T0, T0 + DAY, 'gercek', 'a', 'çekirdek eski', 1);
  ins.run(T0, T0, 'tepki', 'olumsuz', 'ders eski', 0);
  ins.run(T0, T0, 'gercek', 'b', 'sıradan eski', 0);
  old.close();
  const store = openDb(f);
  try {
    const rows = store.db.prepare('SELECT * FROM memories ORDER BY id').all();
    assert.equal(rows[0].durum, 'yerlesik'); assert.equal(rows[0].ilk_ts, T0); assert.equal(rows[0].son_gorulme, T0 + DAY);
    assert.equal(rows[1].durum, 'yerlesik');
    assert.equal(rows[2].durum, 'gecici');
    assert.equal(rows[2].tekrar, 1); assert.equal(rows[2].gun_sayisi, 1);
    assert.ok(store.coreMemories().some((m) => m.text === 'çekirdek eski'));
    assert.ok(store.addMusing('bir düşünce', { konu: 'sınav', ani_ids: [3, 4] }));
  } finally { store.db.close(); fs.rmSync(dir, { recursive: true, force: true }); }
  // ikinci acilis (migrasyon tekrar calismaz): durumlar korunur
  const dir2 = fs.mkdtempSync(path.join(os.tmpdir(), 'sen-hs-'));
  try {
    const s1 = openDb(path.join(dir2, 'a.db'));
    const id = s1.remember({ kind: 'gercek', subject: 'q', text: 'sıradan yeni' });
    s1.db.close();
    const s2 = openDb(path.join(dir2, 'a.db'));
    assert.equal(s2.db.prepare('SELECT durum FROM memories WHERE id = ?').get(id).durum, 'gecici');
    s2.db.close();
  } finally { fs.rmSync(dir2, { recursive: true, force: true }); }
});

test('musing konuları: recentMusingTopics', () => {
  const { store, at } = mk();
  store.addMusing('a', { konu: 'sınav', ani_ids: [1, 2] });
  store.addMusing('b', { konu: 'sınav', ani_ids: [2, 3] });
  store.addMusing('c');
  at(T0 + 3 * DAY);
  store.addMusing('d', { konu: 'proje', ani_ids: [9] });
  const son = store.recentMusingTopics(48);
  assert.deepEqual(son.konular, ['proje']);
  assert.deepEqual(son.aniIds, [9]);
  const hepsi = store.recentMusingTopics(24 * 10);
  assert.deepEqual([...hepsi.konular].sort(), ['proje', 'sınav']);
  assert.deepEqual([...hepsi.aniIds].sort(), [1, 2, 3, 9]);
});

test('ayarlar: hafiza.yariOmurGun / esikCanlilik / odakGun varsayılan ve kural', () => {
  assert.equal(DEFAULTS.hafiza.yariOmurGun, 7);
  assert.equal(DEFAULTS.hafiza.esikCanlilik, 0.15);
  assert.equal(DEFAULTS.hafiza.odakGun, 3);
  assert.equal(checkRule('hafiza.esikCanlilik', 0.3), 0.3);
  assert.equal(checkRule('hafiza.esikCanlilik', '0.5'), 0.5);
  assert.throws(() => checkRule('hafiza.esikCanlilik', 1.5));
  assert.throws(() => checkRule('hafiza.odakGun', 31));
  assert.throws(() => checkRule('hafiza.yariOmurGun', 0));
  assert.equal(checkRule('hafiza.odakGun', 5), 5);
});

test('reflect: tarihli/sayılı liste, geçici ayrı başlıkta; tek ctx; birleştirmede istatistik toplanır', async () => {
  const { store, at } = mk();
  seedMemory(store);
  store.set('ozet', 'Eski özet cümlesi.');
  const y = store.remember({ kind: 'kisi', subject: 'Can', text: 'Can arkadaşı', kaynak: 'sahip_acik' });
  const g = store.remember({ kind: 'olay', subject: 'tek', text: 'Tek seferlik saçma şey', kaynak: 'sahip_sohbet' });
  const a = store.remember({ kind: 'kisi', subject: 'Deniz', text: 'Deniz komşusu', kaynak: 'sahip_sohbet' });
  const b = store.remember({ kind: 'kisi', subject: 'Deniz', text: 'Deniz üst kat komşusu bir ankara', kaynak: 'sahip_sohbet' });
  store.reinforce(b, { now: T0 + 1 * DAY });
  at(T0 + 5 * DAY);
  const seen = [];
  const gate = { async execute(name, args, ctx) { seen.push(ctx); if (name === 'unut') store.forget(args.id); else store.updateMemory(args.id, args.bilgi); return { ok: true, text: 'tamam' }; } };
  let content = '';
  const script = [
    (req) => { content = req.messages[0].content; return { content: '', toolCalls: [
      { id: '1', name: 'hafizayi_guncelle', args: { id: a, bilgi: 'Deniz üst kat komşusu' } },
      { id: '2', name: 'unut', args: { id: b } },
    ] }; },
    () => ({ content: 'özet' }),
  ];
  const llm = { name: 's', async chat(req) { const n = script.shift(); return { content: '', toolCalls: [], ...n(req) }; } };
  await reflect({ llm, store, gate });
  const iY = content.indexOf('Yerleşik'); const iG = content.indexOf('Geçici');
  assert.ok(iY >= 0 && iG > iY, 'başlıklar');
  assert.ok(content.indexOf(`#${g} `) > iG, 'geçici kayıt geçici başlığın altında');
  assert.ok(content.indexOf(`#${y} `) < iG, 'yerleşik kayıt yerleşik başlığın altında');
  assert.match(content, /5 gün önce/);
  assert.match(content, /taslak/);
  assert.equal(seen.length, 2);
  assert.equal(seen[0], seen[1], 'tek ctx');
  const r = row(store, a);
  assert.equal(r.gun_sayisi, 2);
  assert.equal(r.tekrar, 3);
  assert.equal(r.son_gorulme, T0 + 1 * DAY);
  assert.equal(r.ilk_ts, T0);
});

// ---- F3 son kapi bulgulari ----
test('B4: bulanik birlesmede metin yeni olanla degisir, istatistik korunur', () => {
  const { store, at } = mk();
  const cift = [['Efe çayı şekerli içer', 'Efe çayı şekersiz içer'], ['Efe erken kalkmayı sever', 'Efe erken kalkmayı sevmez'],
    ['Ali Teknofest takımında yazılımcı', 'Ali Teknofest takımından ayrıldı']];
  for (const [eski, yeni] of cift) {
    const a = store.remember({ kind: 'kisi', subject: 'x' + cift.findIndex((c) => c[0] === eski), text: eski, kaynak: 'sahip_sohbet' });
    at(T0 + DAY);
    const b = store.remember({ kind: 'kisi', subject: 'x' + cift.findIndex((c) => c[0] === eski), text: yeni, kaynak: 'sahip_sohbet' });
    assert.equal(b, a);
    const r = row(store, a);
    assert.equal(r.text, yeni, eski);
    assert.equal(r.tekrar, 2); assert.equal(r.gun_sayisi, 2); assert.equal(r.son_gorulme, T0 + DAY);
    assert.equal(r.ilk_ts, T0);
    at(T0);
  }
  const d = store.rememberDetay({ kind: 'kisi', subject: 'z', text: 'Ayşe Ankara kahve evinde kahveyi sever' });
  const e = store.rememberDetay({ kind: 'kisi', subject: 'z', text: 'Ayşe Ankara kahve evinde kahveyi sevmez' });
  assert.equal(e.id, d.id); assert.equal(e.eski, 'Ayşe Ankara kahve evinde kahveyi sever');
});

test('B5: bayat sınırı türe göre; 10 günlük kişi/gerçek bağlamda, olay değil', () => {
  const { store, at } = mk();
  const k = store.remember({ kind: 'kisi', subject: 'Veli', text: 'Veli takımda elektronik işlerine bakıyor', kaynak: 'sahip_sohbet' });
  const g = store.remember({ kind: 'gercek', subject: 'okul', text: 'Okulda bilgisayar mühendisliği okuyor', kaynak: 'sahip_sohbet' });
  const o = store.remember({ kind: 'olay', subject: 'okul', text: 'Okulda bilgisayar laboratuvarı gezisi var', kaynak: 'sahip_sohbet' });
  at(T0 + 10 * DAY);
  const ctx = memoryContext(store, 'Veli okul bilgisayar elektronik');
  assert.match(ctx, new RegExp(`#${k} `)); assert.match(ctx, new RegExp(`#${g} `));
  assert.doesNotMatch(ctx, new RegExp(`#${o} `));
});

test('P9: göçte non-core kayıtlar göç anına yumuşar, tekrar açınca değişmez', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sen-hs9-'));
  const f = path.join(dir, 'e.db');
  const old = new DatabaseSync(f);
  old.exec(`CREATE TABLE memories (id INTEGER PRIMARY KEY, ts INTEGER NOT NULL, updated INTEGER NOT NULL, kind TEXT NOT NULL, subject TEXT NOT NULL DEFAULT '', text TEXT NOT NULL, weight REAL NOT NULL DEFAULT 1, core INTEGER NOT NULL DEFAULT 0);`);
  const eskiTs = Date.now() - 200 * DAY;
  old.prepare('INSERT INTO memories(ts, updated, kind, subject, text, weight, core) VALUES (?, ?, ?, ?, ?, 1, 0)').run(eskiTs, eskiTs, 'gercek', 'a', 'eski gerçek');
  old.close();
  try {
    const s = openDb(f);
    const r = s.db.prepare('SELECT * FROM memories').get();
    assert.equal(r.ilk_ts, eskiTs);
    assert.ok(Date.now() - r.son_gorulme < 60e3, 'son_gorulme gocte simdi');
    assert.ok(vitality(r, Date.now()) > 0.9);
    s.db.prepare('UPDATE memories SET son_gorulme = ?').run(1234);
    s.db.close();
    const s2 = openDb(f);
    assert.equal(s2.db.prepare('SELECT son_gorulme FROM memories').get().son_gorulme, 1234);
    s2.db.close();
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('P1: yaygın kelimeler ve sahibin adı anıyı pekiştirmez', () => {
  const { store } = mk();
  store.set('kimlik', { ad: null, neden: null, dogum: null, sahip: { ad: 'Efe' } });
  store.remember({ kind: 'olay', subject: 'Efe', text: 'Bugün fizik sınavı var', kaynak: 'sahip_sohbet' });
  assert.deepEqual(store.reinforceFromText('bugün yarın ne var'), []);
  assert.deepEqual(store.reinforceFromText('Efe bugün sabah akşam biraz sadece belki'), []);
  assert.equal(store.db.prepare('SELECT tekrar FROM memories').get().tekrar, 1);
  assert.equal(store.reinforceFromText('fizik sınavı nasıl geçti').length, 1);
});

test('P7: vitality weight geçersiz/negatif ise NaN ya da negatif dönmez', () => {
  for (const w of ['abc', -2, NaN, undefined, null]) {
    const v = vitality({ kind: 'gercek', weight: w, son_gorulme: T0 }, T0 + DAY);
    assert.ok(Number.isFinite(v) && v >= 0, String(w));
  }
});

// Persona 15 #8: tohum kayit ("once sahibine sorulur") "Hakkimda bildiklerin" cevabinda sahibin istegi diye sunuldu
test('tohum kayit sahibin sozu gibi gorunmez: kurulumdan gelen varsayilan diye isaretlenir', () => {
  const store = openDb(':memory:');
  seedMemory(store);
  const metin = memoryContext(store);
  assert.match(metin, /önce sahibine sorulur\. \(kurulumdan gelen varsayılan; sahibin söylemedi\)/);
  const id = store.remember({ kind: 'tercih', subject: 'emoji', text: 'Mesajlarda emoji istemiyor.', kaynak: 'sahip_acik' });
  assert.doesNotMatch(fmtMemory(store.allMemories().find((m) => m.id === id), store.now()), /kurulumdan/);
});
