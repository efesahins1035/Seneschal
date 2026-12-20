// Dogumda ad istege bagli (Efe'nin karari, 2026-11-23): sahibi isterse adi kendisi koyar; ayni kurallar; kimin koydugu kayitta.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDb } from '../src/core/db.js';
import { nameByOwner, nameSelf, identity, identityText, setOwnerName, renameByOwner } from '../src/core/identity.js';
import { tools } from '../src/hands/tools.js';
import { createApp } from '../src/app.js';

test('sahibin koyduğu ad: aynı kurallar, kimin koyduğu kayıtta ve muhakemede', () => {
  const s = openDb(':memory:');
  setOwnerName(s, 'Efe');
  assert.throws(() => nameByOwner(s, 'Seneschal'), /türün adı/);
  assert.throws(() => nameByOwner(s, 'Efe'), /senin adın/);
  assert.throws(() => nameByOwner(s, 'iki kelime'), /tek kelime/);
  assert.equal(nameByOwner(s, 'atlas'), 'Atlas');
  assert.equal(identity(s).koyan, 'sahibi');
  assert.match(identityText(s), /Bu adı sana sahibin koydu\./);
  assert.throws(() => nameByOwner(s, 'Mira'), /zaten Atlas/);
  const t = openDb(':memory:');
  nameSelf(t, 'Nüra', 'Kısa ve sıcak.');
  assert.equal(identity(t).koyan, 'kendisi');
  assert.match(identityText(t), /Bu adı kendin seçtin: Kısa ve sıcak\./);
});

test('/api/dogum: ad verilirse sahibin koyduğu ad olur; geçersizse 400 ve doğmaz', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sen-ad-'));
  const port = 27000 + Math.floor(Math.random() * 1000);
  const app = await createApp({ dataDir: dir, port, env: { LLM_PROVIDER: 'ollama', OLLAMA_URL: 'http://127.0.0.1:1', PULSE_MINUTES: '0', WATCH_DIRS: dir, SENESCHAL_RITIM: '0' }, notify: async () => {} });
  await app.start();
  const post = async (b) => { const r = await fetch(`http://127.0.0.1:${port}/api/dogum`, { method: 'POST', headers: { 'x-seneschal': '1' }, body: JSON.stringify(b) }); return { status: r.status, j: await r.json() }; };
  try {
    const kotu = await post({ ad: 'Seneschal' });
    assert.equal(kotu.status, 400);
    assert.equal(identity(app.store).ad, null);
    const iyi = await post({ ad: 'Atlas' });
    assert.deepEqual([iyi.j.dogdu, iyi.j.ad, iyi.j.koyan], [true, 'Atlas', 'sahibi']);
    assert.equal(identity(app.store).koyan, 'sahibi');
    assert.ok(app.store.recentMessagesAll(5).some((m) => m.role === 'sahip' && /Adını ben koydum: Atlas/.test(m.text)));
  } finally { await app.stop(); fs.rmSync(dir, { recursive: true, force: true }); }
});

import { ekNotText } from '../src/mind/context.js';
import { setAyarKaynagi } from '../src/core/ayar.js';

test('dil: İngilizce seçilince Seneschal o dilde konuşur; Türkçede not yok', () => {
  setAyarKaynagi(() => ({ genel: { dil: 'en' } }));
  assert.match(ekNotText(), /Sahibinin dili: English/);
  setAyarKaynagi(() => ({ genel: { dil: 'tr' } }));
  assert.doesNotMatch(ekNotText(), /Sahibinin dili/);
  setAyarKaynagi(null);
});

// Gercek kullanim (2026-12-14): kullanici adi begenmedi, birlikte yeni ad secildi, model "artik X diyecegim" dedi
// ama ad bir kez konabildigi icin panel, uyanma ve hafiza eski adda kaldi. Sahibi adi sonradan degistirebilir.
test('sahibi adı sonradan değiştirir: eski adı anan hafıza gider, kimlik metni eskisini kullanmaz', () => {
  const s = openDb(':memory:');
  setOwnerName(s, 'Deniz');
  nameSelf(s, 'Lale', 'Kısa ve kolay.');
  s.remember({ kind: 'tercih', subject: 'adım', text: 'Adım Lale; kendimden bahsederken "ben Lale" derim.', kaynak: 'sahip_sohbet' });
  s.remember({ kind: 'tercih', subject: 'Lale adı', text: "Deniz, Lale'yi pek sevmiyor.", kaynak: 'sahip_sohbet' });
  const kalan = s.remember({ kind: 'tercih', subject: 'iletişim', text: 'Laleli’deki kafeyi sever.', kaynak: 'sahip_sohbet' });
  const r = renameByOwner(s, 'nora');
  assert.deepEqual([r.eski, r.yeni, r.silinen], ['Lale', 'Nora', 2]);
  assert.deepEqual(s.allMemories().map((m) => m.id), [kalan]);
  assert.equal(identity(s).ad, 'Nora');
  assert.match(identityText(s), /Senin adın Nora\..*Eski adın Lale; artık kullanmazsın\./s);
  assert.throws(() => renameByOwner(s, 'Deniz'), /senin adın/);
  assert.throws(() => renameByOwner(s, 'Nora'), /zaten Nora/);
});

test('adimi_degistir: yalnız sahibin mesajında geçen adla; model kendi seçemez', async () => {
  const s = openDb(':memory:');
  nameSelf(s, 'Lale', 'Kısa.');
  const arac = tools.find((t) => t.name === 'adimi_degistir');
  assert.equal(arac.sahipOnly, true);
  assert.match(arac.run({ ad: 'Mira' }, { store: s, ownerText: 'adın değişsin' }), /adın Lale olarak kaldı/);
  // Sahip onerilerden birini secer ("ikincisi olsun"): ad son konusmada gecer
  s.addMessage({ role: 'seneschal', text: 'Mira, Ece ya da Nora olabilir; hangisi?' });
  assert.match(arac.run({ ad: 'Ece' }, { store: s, ownerText: 'ikincisi olsun' }), /Adın artık Ece/);
  // Eski adina donus
  assert.match(arac.run({ ad: 'Lale' }, { store: s, ownerText: 'ilk adın daha güzeldi, ona dön' }), /Adın artık Lale/);
  for (let i = 0; i < 9; i++) s.addMessage({ role: 'sahip', text: 'başka bir şey' });
  assert.match(arac.run({ ad: 'Mira' }, { store: s, ownerText: 'adını değiştir' }), /adın Lale olarak kaldı/); // oneri eskidi
  assert.equal(identity(s).ad, 'Lale');
  assert.match(arac.run({ ad: 'Nora' }, { store: s, ownerText: 'nora olsun babamın şirketinin adı da öyle' }), /Adın artık Nora \(eskisi Lale\)/);
  assert.equal(identity(s).ad, 'Nora');
});

test('/api/kimlik/ad: ad değişir; eski adla öğrenilmiş uyanma biçimleri kullanılmaz', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sen-ad2-'));
  const port = 27000 + Math.floor(Math.random() * 1000);
  const app = await createApp({ dataDir: dir, port, env: { LLM_PROVIDER: 'ollama', OLLAMA_URL: 'http://127.0.0.1:1', PULSE_MINUTES: '0', WATCH_DIRS: dir, SENESCHAL_RITIM: '0' }, notify: async () => {} });
  await app.start();
  const istek = async (yol, b) => { const r = await fetch(`http://127.0.0.1:${port}${yol}`, { method: b ? 'POST' : 'GET', headers: { 'x-seneschal': '1' }, ...(b ? { body: JSON.stringify(b) } : {}) }); return { status: r.status, j: await r.json() }; };
  try {
    assert.equal((await istek('/api/kimlik/ad', { ad: 'Nora' })).status, 409);
    nameSelf(app.store, 'Lale', 'Kısa.');
    app.settings.update({ ses: { uyanmaBicim: ['lalee'], uyanmaYazi: ['lale'], uyanmaAd: 'Lale' } });
    assert.equal((await istek('/api/uyanma/kalibre')).j.ogrenilen, 2);
    const r = await istek('/api/kimlik/ad', { ad: 'Nora' });
    assert.deepEqual([r.status, r.j.yeni], [200, 'Nora']);
    assert.equal((await istek('/api/uyanma/kalibre')).j.ogrenilen, 0);
    assert.equal((await istek('/api/kimlik/ad', { ad: 'iki kelime' })).status, 400);
  } finally { await app.stop(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('sohbeti_kaydet: sohbet Belgeler\\Seneschal altına Markdown olarak yazılır; betik gerekmez', async () => {
  const ev = fs.mkdtempSync(path.join(os.tmpdir(), 'sen-ev-'));
  const eskiEv = process.env.USERPROFILE; const eskiHome = process.env.HOME;
  process.env.USERPROFILE = ev; process.env.HOME = ev;
  try {
    const s = openDb(':memory:');
    s.addMessage({ role: 'sahip', text: 'adın değişsin' });
    s.addMessage({ role: 'seneschal', text: 'Tamam, hangi adı istersin?' });
    const arac = tools.find((t) => t.name === 'sohbeti_kaydet');
    assert.equal(arac.sahipOnly, true);
    const r = await arac.run({}, { store: s });
    const yol = r.replace(/^Kaydedildi: /, '');
    assert.ok(yol.startsWith(path.join(ev, 'Documents', 'Seneschal')), r);
    assert.match(fs.readFileSync(yol, 'utf8'), /adın değişsin[\s\S]*hangi adı istersin/);
    // Persona 18: "nereye kaydettin" sonrasi ikinci istek kopya acmaz, ayni dosyayi gunceller
    s.addMessage({ role: 'sahip', text: 'nereye kaydettin bulamadım' });
    const r2 = await arac.run({}, { store: s });
    assert.match(r2, /aynı dosyayı güncelledim/);
    assert.ok(r2.endsWith(yol));
    assert.equal(fs.readdirSync(path.dirname(yol)).length, 1);
    assert.match(fs.readFileSync(yol, 'utf8'), /bulamadım/);
  } finally { process.env.USERPROFILE = eskiEv; process.env.HOME = eskiHome; fs.rmSync(ev, { recursive: true, force: true }); }
});
