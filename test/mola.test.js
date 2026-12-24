// "Ne zaman": odaklanmis sahibi bolmeden ilk arasinda soylemek (mind/mola.js).
import { bosPort } from './bos-port.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/core/db.js';
import * as mola from '../src/mind/mola.js';
import { toolMap } from '../src/hands/tools.js';
import { yerMetni } from '../src/mind/context.js';

const dk = 60e3;

test('odak: aynı uygulamada 20 dk odak; uygulama değişince ya da kalkınca mola', () => {
  let o = null;
  let r = mola.odakAdim(o, { now: 0, idle: 5, app: 'Code' }); o = r.odak;
  assert.equal(r.mola, false);
  r = mola.odakAdim(o, { now: 25 * dk, idle: 5, app: 'Code' }); o = r.odak;
  assert.equal(mola.odaktaMi(o, 25 * dk), true);
  r = mola.odakAdim(o, { now: 26 * dk, idle: 5, app: 'chrome' });
  assert.equal(r.mola, true, 'uygulama değişti');
  assert.equal(mola.odaktaMi(r.odak, 26 * dk), false);
  r = mola.odakAdim(o, { now: 26 * dk, idle: 300, app: 'Code' });
  assert.equal(r.mola, true, 'kalktı');
  r = mola.odakAdim({ app: 'Code', since: 0 }, { now: 5 * dk, idle: 5, app: 'chrome' });
  assert.equal(r.mola, false, 'kısa odaktan geçiş mola sayılmaz');
});

test('bekleyen sözler: mola gelince hepsi, gelmezse yalnız süresi dolanlar', () => {
  const store = openDb(':memory:');
  mola.birak(store, { mesaj: 'bir', enGecDk: 30 });
  mola.birak(store, { mesaj: 'iki', yol: 'sesli', enGecDk: 120 });
  const t = store.now();
  assert.deepEqual(mola.teslimAl(store, { now: t + 10 * dk }), []);
  assert.deepEqual(mola.teslimAl(store, { now: t + 31 * dk }).map((b) => b.mesaj), ['bir']);
  assert.deepEqual(mola.teslimAl(store, { mola: true }).map((b) => [b.mesaj, b.yol]), [['iki', 'sesli']]);
  assert.deepEqual(mola.bekleyenler(store), []);
});

test('sahibine_soyle ne_zaman mola: odaklanmışsa bekletir, değilse ya da acilse hemen söyler', async () => {
  const store = openDb(':memory:');
  const soylenen = [];
  const say = async (t) => { soylenen.push(t); return { yol: 'yaz' }; };
  let odak = { app: 'Code', dk: 45 };
  const gate = { services: { yer: { odak: () => odak, birak: (b) => mola.birak(store, b) } } };
  const arac = toolMap.get('sahibine_soyle');
  const r1 = await arac.run({ mesaj: 'Kulüp etkinliği gelecek hafta.', ne_zaman: 'mola' }, { say, gate, trigger: 'olay', event: { id: 1, source: 'eposta', kind: 'eposta' } });
  assert.match(r1, /45 dakikadır Code ile çalışıyor; bölmedin/);
  assert.deepEqual(soylenen, []);
  assert.equal(mola.bekleyenler(store)[0].olay.source, 'eposta');
  await arac.run({ mesaj: 'Annen acil arıyor.', aciliyet: 'acil', ne_zaman: 'mola' }, { say, gate, trigger: 'olay' });
  odak = null;
  await arac.run({ mesaj: 'Kargo geldi.', ne_zaman: 'mola' }, { say, gate, trigger: 'olay' });
  assert.deepEqual(soylenen, ['Annen acil arıyor.', 'Kargo geldi.']);
});

test('bağlam: odaklanmışsa söylenir', () => {
  assert.match(yerMetni({ idle: () => 10, ortam: () => 'normal', odak: () => ({ app: 'Code', dk: 50 }) }), /50 dakikadır Code ile odaklanmış .*ne_zaman: 'mola'/);
});

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../src/app.js';

test('Bugün şeridi: arana bıraktıkları görünür; "Şimdi söyle" hepsini söyler ve listeyi boşaltır', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sen-mola-'));
  const port = await bosPort();
  const app = await createApp({ dataDir: dir, port, env: { LLM_PROVIDER: 'ollama', OLLAMA_URL: 'http://127.0.0.1:1', PULSE_MINUTES: '0', WATCH_DIRS: dir, SENESCHAL_RITIM: '0' }, notify: async () => {} });
  await app.start();
  const base = `http://127.0.0.1:${port}`;
  try {
    mola.birak(app.store, { mesaj: 'Ödev 3 teslimi pazartesiye uzadı.' });
    let s = await (await fetch(`${base}/api/state`)).json();
    assert.equal(s.bugun.arada.length, 1);
    assert.match(s.bugun.arada[0].metin, /Ödev 3/);
    mola.birak(app.store, { mesaj: 'Kulüp atölyesi perşembe.' });
    const r = await (await fetch(`${base}/api/mola/simdi`, { method: 'POST', headers: { 'x-seneschal': '1' }, body: '{}' })).json();
    assert.equal(r.n, 2);
    s = await (await fetch(`${base}/api/state`)).json();
    assert.equal(s.bugun.arada.length, 0);
    const son = s.messages.filter((m) => m.role === 'seneschal');
    assert.equal(son.length, 1, 'biriken sözler tek mesaj');
    assert.match(son[0].text, /Sen çalışırken birkaç şey birikti:\n• Ödev 3.*\n• Kulüp/s);
  } finally { await app.stop(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('birleştirme: tek söz olduğu gibi; çoğu tek mesaj, hepsi sesliyse sesli', () => {
  assert.equal(mola.birlestir([]), null);
  assert.deepEqual(mola.birlestir([{ mesaj: 'a', yol: 'sesli', olay: null }]), { mesaj: 'a', yol: 'sesli', olay: null });
  const b = mola.birlestir([{ mesaj: 'a', yol: 'sesli', olay: { source: 'eposta' } }, { mesaj: 'b', yol: 'yaz', olay: { source: 'eposta' } }]);
  assert.equal(b.mesaj, 'Sen çalışırken birkaç şey birikti:\n• a\n• b');
  assert.equal(b.yol, 'yaz');
  assert.equal(b.olay.source, 'eposta');
  assert.equal(mola.birlestir([{ mesaj: 'a', yol: 'sesli' }, { mesaj: 'b', yol: 'sesli' }]).yol, 'sesli');
});

test('bekleyen söz "sus"ta ve sessiz saatte söylenmez', () => {
  assert.equal(mola.tutulsunMu({ muted: true }), true);
  assert.equal(mola.tutulsunMu({ muted: false, inQuietHours: () => true }), true);
  assert.equal(mola.tutulsunMu({ muted: false, inQuietHours: () => false }), false);
});

// Persona 17: "17:00'ye 50 dakika kaldı" molaya bırakıldı, 19:00'da aynen gitti
test('mola: mesajda bugün için saat geçiyorsa o saatten önce söylenir; yarının saati ve odak oturumu etkilenmez', () => {
  const store = openDb(':memory:');
  const t = Date.parse('2027-01-18T16:10:00+03:00');
  store.now = () => t;
  const son = (b) => { store.set('mola_bekleyen', []); mola.birak(store, b); return new Date(mola.bekleyenler(store)[0].son).toISOString(); };
  const iki = new Date(t + 120 * dk).toISOString();
  assert.equal(son({ mesaj: "Teslim 17:00'de, 50 dakika kaldı" }), new Date(t + 35 * dk).toISOString());
  assert.equal(son({ mesaj: "16:15'te görüşme var" }), new Date(t).toISOString(), 'çok yakınsa beklemez');
  assert.equal(son({ mesaj: "Yarın 17:00'de sunum var" }), iki);
  assert.equal(son({ mesaj: "20 Ocak 17:00 sunumu için hazırlık" }), iki);
  assert.equal(son({ mesaj: '14:00 toplantısı nasıl geçti?' }), iki, 'geçmiş saat');
  assert.equal(son({ mesaj: "Teslim 17:00'de", enGecDk: 180 }), new Date(t + 180 * dk).toISOString());
});

test('mola: kalan süre söylendiği ana göre yazılır; süresi geçtiyse yazıldığı saat eklenir', () => {
  const t = Date.parse('2027-01-18T16:10:00+03:00');
  assert.equal(mola.kalanDuzelt("Teslime 50 dakika kaldı", t, t + 20 * dk), 'Teslime 30 dakika kaldı');
  assert.equal(mola.kalanDuzelt('Sınava 3 saat var', t, t + 60 * dk), 'Sınava 2 saat var');
  assert.equal(mola.kalanDuzelt('Teslime 50 dakika kaldı', t, t + 2 * dk), 'Teslime 50 dakika kaldı');
  assert.equal(mola.kalanDuzelt('Teslime 50 dakika kaldı', t, t + 170 * dk), '(16:10 için yazılmıştı) Teslime 50 dakika kaldı');
  assert.equal(mola.kalanDuzelt('50 dakika yürüdün', t, t + 20 * dk), '50 dakika yürüdün');
});

test('mola: aynı harcamayı anlatan mesaj gidince bekleyeni düşer; başka tutar ya da tutarsız haber kalır', () => {
  const store = openDb(':memory:');
  mola.birak(store, { mesaj: "Garanti'den \"Nokta Kitap 526,50 TL\" harcama bildirimi geldi. Senin mi?" });
  mola.birak(store, { mesaj: "Garanti'den \"Köşe Fırın 80,00 TL\" harcama bildirimi geldi. Senin mi?" });
  mola.birak(store, { mesaj: 'Ela akşam aramanı istiyor' });
  assert.equal(mola.soylendi(store, 'Sunum yarın. Bir de "Garanti – Nokta Kitap 526,50 TL" harcama bildirimi geldi, bir bak.'), 1);
  assert.deepEqual(mola.bekleyenler(store).map((b) => b.mesaj.includes('Fırın') || b.mesaj.includes('Ela')), [true, true]);
});

test('mola: aynı harcama bambaşka cümleyle anlatılsa da iki kez gitmez; başka harcama gider', async () => {
  const store = openDb(':memory:');
  const bekleyen = 'Garanti uygulamasından bildirim düştü: "Kartınızdan Nokta Kitap 526,50 TL harcama yapıldı." Sen aldıysan sorun yok. Almadıysan uygulamadan kart hareketine bak, gerekirse kartı kapat — bu sefer uygulama bildirimi, oltalama SMS\'i gibi durmuyor ama yine de teyit et.';
  const dogrudan = 'Kartından Nokta Kitap 526,50 TL harcama görünüyor (Garanti uygulamasının gerçek bildirimi, SMS değil). Kitap senin miydi? Değilse uygulamadan bir bak.';
  mola.birak(store, { mesaj: bekleyen });
  assert.equal(mola.soylendi(store, dogrudan), 1);
  // Ters sıra: bekleyen önce gitti, model sonra başka cümleyle sordu
  store.addMessage({ role: 'seneschal', text: bekleyen, channel: 'x', urgency: 'normal' });
  const giden = [];
  const ctx = { say: async (t) => { giden.push(t); return { yol: 'yaz' }; }, gate: { store, services: {} }, trigger: 'olay', event: { id: 1, source: 'bildirim', kind: 'bildirim', ts: store.now() } };
  assert.match(await toolMap.get('sahibine_soyle').run({ mesaj: dogrudan }, ctx), /tutarı son saatlerde/);
  await toolMap.get('sahibine_soyle').run({ mesaj: dogrudan.replace('526,50', '90,00') }, ctx);
  assert.equal(giden.length, 1);
});
