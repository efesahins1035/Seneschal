// Calisma modlari + odak oturumu (mind/odak.js): mod notu muhakemeye girer, oturumda acil olmayan bekler, bitince tek mesaj.
import { bosPort } from './bos-port.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDb } from '../src/core/db.js';
import * as odak from '../src/mind/odak.js';
import * as mola from '../src/mind/mola.js';
import { toolMap } from '../src/hands/tools.js';
import { setAyarKaynagi } from '../src/core/ayar.js';
import { createApp } from '../src/app.js';

test('modlar: "Ad: not" satırları; tekrar ve boş satır atlanır', () => {
  assert.deepEqual(odak.modlar(['Ders: hocalar önemli', '', 'İş', 'ders: tekrar']), [{ ad: 'Ders', not: 'hocalar önemli' }, { ad: 'İş', not: '' }]);
});

test('oturum: başlar, kalan süre ve mod notu bağlama girer, biter', () => {
  setAyarKaynagi(() => ({ odak: { modlar: ['Ders: sınav ve ödev önemli'] } }));
  const s = openDb(':memory:');
  const o = odak.baslat(s, { mod: 'ders', dakika: 120 });
  assert.equal(o.mod, 'Ders');
  assert.match(odak.oturumMetni(s), /"Ders" odak oturumunda \(2 sa kaldı\); bu modda önemli olan: sınav ve ödev önemli/);
  assert.equal(odak.bitmis(s), null);
  odak.bitir(s);
  assert.equal(odak.aktif(s), null);
  assert.equal(odak.bitmis(s), null, 'kapanmış oturum bir daha dönmez');
  setAyarKaynagi(null);
});

test('sahibine_soyle: oturumda acil olmayan bekler, acil hemen gider', async () => {
  const s = openDb(':memory:');
  s.now = () => Date.parse('2026-12-08T12:00:00+03:00'); // gunduz: gece kurali (sessiz nota iner) karismasin
  odak.baslat(s, { mod: 'Ders', dakika: 60 });
  const soylenen = [];
  const say = async (t) => { soylenen.push(t); return { yol: 'yaz' }; };
  const gate = { store: s, services: { yer: { odak: () => null, birak: (b) => mola.birak(s, b) } } };
  const arac = toolMap.get('sahibine_soyle');
  assert.match(await arac.run({ mesaj: 'Kulüp duyurusu.' }, { say, gate, trigger: 'olay' }), /"Ders" odak oturumunda; bölmedin/);
  await arac.run({ mesaj: 'Annen acil arıyor.', aciliyet: 'acil' }, { say, gate, trigger: 'olay' });
  assert.deepEqual(soylenen, ['Annen acil arıyor.']);
  assert.equal(mola.bekleyenler(s).length, 1);
});

test('/api/odak ve Bugün şeridi: başlat, görün, bitir', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sen-odak-'));
  const port = await bosPort();
  const app = await createApp({ dataDir: dir, port, env: { LLM_PROVIDER: 'ollama', OLLAMA_URL: 'http://127.0.0.1:1', PULSE_MINUTES: '0', WATCH_DIRS: dir, SENESCHAL_RITIM: '0' }, notify: async () => {} });
  await app.start();
  const post = async (b) => (await fetch(`http://127.0.0.1:${port}/api/odak`, { method: 'POST', headers: { 'x-seneschal': '1' }, body: JSON.stringify(b) })).json();
  try {
    const r = await post({ mod: 'Ders', dakika: 90 });
    assert.equal(r.aktif.mod, 'Ders');
    let st = await (await fetch(`http://127.0.0.1:${port}/api/state`)).json();
    assert.match(st.bugun.odak.kalan, /1 sa 30 dk/);
    assert.equal((await (await fetch(`http://127.0.0.1:${port}/api/pet`)).json()).odak.aktif.mod, 'Ders');
    await post({ bitir: true });
    st = await (await fetch(`http://127.0.0.1:${port}/api/state`)).json();
    assert.equal(st.bugun.odak, null);
  } finally { await app.stop(); fs.rmSync(dir, { recursive: true, force: true }); }
});

// Persona 16 #1: "Tez: yalnız danışmanım ve acil şeyler" modunda danışmanın e-postası da oturum sonuna kaldı
test('sahibine_soyle: modun notuna uyan mesaj bekletilmez; notsuz modda isaret ise yaramaz', async () => {
  setAyarKaynagi(() => ({ odak: { modlar: ['Tez: yalnız danışmanım ve acil şeyler', 'Okuma'] } }));
  const s = openDb(':memory:');
  s.now = () => Date.parse('2026-12-08T12:00:00+03:00');
  odak.baslat(s, { mod: 'Tez', dakika: 120 });
  assert.match(odak.oturumMetni(s), /odak_notuna_uyar: true/);
  const soylenen = [];
  const say = async (t) => { soylenen.push(t); return { yol: 'yaz' }; };
  const gate = { store: s, services: { yer: { odak: () => null, birak: (b) => mola.birak(s, b) } } };
  const arac = toolMap.get('sahibine_soyle');
  assert.match(await arac.run({ mesaj: 'Selin sinemaya çağırıyor.' }, { say, gate, trigger: 'olay' }), /notuna \("yalnız danışmanım ve acil şeyler"\) uyuyorsa odak_notuna_uyar: true/);
  await arac.run({ mesaj: 'Leyla Hoca veri setini gönderdi.', odak_notuna_uyar: true }, { say, gate, trigger: 'olay' });
  assert.deepEqual(soylenen, ['Leyla Hoca veri setini gönderdi.']);
  assert.equal(mola.bekleyenler(s).length, 1, 'Selin bekler');
  // Notsuz modda isaret bekletmeyi delmez
  odak.bitir(s);
  odak.baslat(s, { mod: 'Okuma', dakika: 60 });
  assert.match(await arac.run({ mesaj: 'Kulüp duyurusu.', odak_notuna_uyar: true }, { say, gate, trigger: 'olay' }), /bölmedin\. Oturum bitince söylenecek\. Tekrar söyleme\./);
  assert.equal(soylenen.length, 1);
  setAyarKaynagi(null);
});
