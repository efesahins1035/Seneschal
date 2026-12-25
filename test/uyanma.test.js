// Sesli uyanma: ad eslestirme (public/ad-esle.js) ve /api/ses uyanma yolu.
import { bosPort } from './bos-port.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import '../public/ad-esle.js';
import { createApp } from '../src/app.js';
import { nameSelf } from '../src/core/identity.js';

const { aday, dogrula, norm } = globalThis.AdEsle;

test('ad eşleme: Türkçe harfler katlanır', () => {
  assert.equal(norm('Nüra, IŞIĞI aç!'), 'nura isigi ac');
});

test('yerel aday: yerel tanımanın yazdığı biçimler (gerçek Vosk çıktıları) aday, adsız cümleler değil', () => {
  for (const t of ['nuri bugün ne var', 'nivea bugün ne var', 'peyniri', 'nuri müziği aç', 'hey nura']) assert.equal(aday(t, 'Nüra').aday, true, t);
  for (const t of ['annem yarın geliyor hazırlan', 'dün akşam nurlu bir rüya gördüm', 'hayır bunu istemiyorum', 'yarın dersim var mı', '']) assert.equal(aday(t, 'Nüra').aday, false, t);
  assert.equal(aday('peyniri', 'Nüra').sadeceAd, true, 'yalnız ad: buluta gitmez');
  assert.equal(aday('nuri bugün ne var', 'Nüra').sadeceAd, false);
  assert.equal(aday('nuri', '').aday, false, 'ad yoksa uyanmaz');
  // Turkce olmayan ad: yerel tanima l'yi y diye, adi harf harf yazar (gercek Vosk ciktilari, Loris)
  for (const t of ['yo r i s y o r i s', 'yoris saat kaç', 'loris']) assert.equal(aday(t, 'Loris').aday, true, t);
  for (const t of ['öyledir', 'gördünüz', 'ruhum hazır']) assert.equal(aday(t, 'Loris').aday, false, t);
  // Kalibrasyonla ogrenilen bicim: bosluklar yok sayilir, kalan komut olur
  assert.deepEqual(aday('lol saat kaç', 'Loris', ['lol']), { aday: true, sadeceAd: false });
  assert.deepEqual(aday('l o l', 'Loris', ['lol']), { aday: true, sadeceAd: true });
  assert.equal(aday('lolipop', 'Loris', ['lol']).aday, false, 'kelimenin parçası değil');
});

test('sıkı doğrulama: ad (ya da bir harf değişmiş hali) ile başlamalı; komut ayrılır', () => {
  assert.deepEqual(dogrula('Nüra, yarın ne var?', 'Nüra'), { ok: true, komut: 'yarın ne var?' });
  assert.deepEqual(dogrula('Hey Nüra.', 'Nüra'), { ok: true, komut: '' });
  assert.deepEqual(dogrula('Ey Nora, ışığı kapat', 'Nüra'), { ok: true, komut: 'ışığı kapat' });
  for (const t of ['Nur hanım yarın gelecek.', 'Nurlu bir gün', 'Annem geliyor.', 'Bugün Nüra ile konuştum']) assert.equal(dogrula(t, 'Nüra').ok, false, t);
  assert.equal(dogrula('Hey Jarvi, saat kaç?', 'Jarvis').ok, true, 'uzun adda iki harf');
  assert.equal(dogrula('Çarşı saat kaç', 'Jarvis').ok, false);
});

test('/api/ses uyanma: adla başlamayan yazı atılır; adla başlayan komut sesli mesaj olur; yalnız ad dinlemeye geçirir', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sen-uyan-'));
  const port = await bosPort();
  const app = await createApp({ dataDir: dir, port, env: { LLM_PROVIDER: 'ollama', OLLAMA_URL: 'http://127.0.0.1:1', PULSE_MINUTES: '0', WATCH_DIRS: dir, SENESCHAL_RITIM: '0' }, notify: async () => {} });
  await app.start();
  nameSelf(app.store, 'Nüra', 'test');
  app.settings.update({ voice: { elevenKey: 'sk_test' } });
  const asil = globalThis.fetch;
  let yazi = '';
  globalThis.fetch = async (u, o) => (String(u).startsWith('https://api.elevenlabs.io/') ? { ok: true, json: async () => ({ text: yazi }) } : asil(u, o));
  const post = async (b) => (await asil(`http://127.0.0.1:${port}/api/ses`, { method: 'POST', headers: { 'x-seneschal': '1' }, body: JSON.stringify(b) })).json();
  const ses = Buffer.alloc(4000, 1).toString('base64');
  const sahip = () => app.store.recentMessagesAll(10).filter((m) => m.role === 'sahip');
  try {
    const st = await (await asil(`http://127.0.0.1:${port}/api/state`)).json();
    assert.equal(st.uyanma.ad, 'Nüra');
    assert.equal(st.uyanma.acik, false, 'varsayılan kapalı');
    const pet = await (await asil(`http://127.0.0.1:${port}/api/pet`)).json();
    assert.deepEqual(Object.keys(pet).sort(), ['dil', 'gorunmez', 'guncelleme', 'odak', 'ozel', 'paylasimGizli', 'sesYazi', 'sus', 'uyanma'], 'pet yalnız gerekeni alır');
    assert.equal(pet.paylasimGizli, true, 'varsayılan: görünmez');
    app.settings.update({ gizlilik: { paylasimGizli: false } });
    assert.equal((await (await asil(`http://127.0.0.1:${port}/api/pet`)).json()).paylasimGizli, false);
    assert.equal(pet.uyanma.ad, 'Nüra');
    assert.ok(JSON.stringify(pet).length < 1000);
    yazi = 'Nur hanım yarın gelecek.';
    assert.deepEqual(await post({ data: ses, gonder: true, uyanma: true }), { ok: true, uyandi: false, text: '' });
    assert.equal(sahip().length, 0, 'adsız cümle sohbete düşmez');
    yazi = 'Hey Nüra.';
    assert.deepEqual(await post({ data: ses, gonder: true, uyanma: true }), { ok: true, uyandi: true, text: '' });
    assert.equal(sahip().length, 0);
    yazi = 'Nüra, yarın ne var?';
    assert.deepEqual(await post({ data: ses, gonder: true, uyanma: true }), { ok: true, uyandi: true, text: 'yarın ne var?' });
    assert.equal(sahip().at(-1).text, 'yarın ne var?');
    assert.equal(sahip().at(-1).meta.sesli, true);

    // Adımı öğret: pet duyduklarini gonderir; bitince ogrenilen bicimler uyanmada ve dogrulamada kullanilir
    const kal = async (b) => (await asil(`http://127.0.0.1:${port}/api/uyanma/kalibre${b ? '' : ''}`, b ? { method: 'POST', headers: { 'x-seneschal': '1' }, body: JSON.stringify(b) } : {})).json();
    const ornek = async (b) => (await asil(`http://127.0.0.1:${port}/api/uyanma/kalibre/ornek`, { method: 'POST', headers: { 'x-seneschal': '1' }, body: JSON.stringify(b) })).json();
    assert.deepEqual(await ornek({ vosk: 'peyniri' }), { ok: false }, 'kalibrasyon yokken örnek alınmaz');
    assert.equal((await kal({ islem: 'basla' })).durum.asama, 'ad');
    assert.equal((await (await asil(`http://127.0.0.1:${port}/api/pet`)).json()).uyanma.kalibre, 'ad', 'pet kalibrasyonda dinler');
    yazi = 'Mira.';
    await ornek({ vosk: 'mi ra', data: ses });
    yazi = 'Nüra.';
    await ornek({ vosk: 'ben', data: ses });
    assert.deepEqual((await kal()).durum.adlar, [{ vosk: 'mi ra', yazi: 'Mira.' }, { vosk: 'ben', yazi: 'Nüra.' }]);
    await kal({ islem: 'cumle' });
    await ornek({ vosk: 'ben bugün eve gidiyorum' });
    const son = await kal({ islem: 'bitir' });
    assert.deepEqual(son.bicim, ['mi ra'], 'adsız cümlede de çıkan biçim (ben) atılır');
    assert.deepEqual(son.yazi, ['mira']);
    assert.equal((await kal()).durum, null, 'örnekler atılır');
    assert.deepEqual((await (await asil(`http://127.0.0.1:${port}/api/pet`)).json()).uyanma.bicim, ['mi ra']);
    yazi = 'Mira, ışığı aç.';
    assert.deepEqual(await post({ data: ses, gonder: true, uyanma: true }), { ok: true, uyandi: true, text: 'ışığı aç.' }, 'öğrenilen yazı biçimi doğrulanır');
    const model = await asil(`http://127.0.0.1:${port}/ses/vosk-tr.tar.gz`, { method: 'HEAD' }).catch(() => null);
    assert.ok(model, 'model ucu cevap verir');
  } finally {
    globalThis.fetch = asil;
    await app.stop();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

import { modelIndir } from '../src/channels/uyanma-model.js';

test('uyanma modeli: iner, çevrilir, yerine konur; hatada yarım dosya kalmaz', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sen-model-'));
  const hedef = path.join(dir, '.ses', 'vosk-tr.tar.gz');
  const govde = (n) => new Response(new Uint8Array(n), { headers: { 'content-length': String(n) } });
  try {
    const ilerleme = [];
    const r = await modelIndir({ hedef, fetchFn: async () => govde(21e6), cevir: async (zip, ara) => fs.copyFileSync(zip, ara), ilerleme: (a, t) => ilerleme.push([a, t]) });
    assert.equal(r.ok, true);
    assert.equal(fs.statSync(hedef).size, 21e6);
    assert.deepEqual(ilerleme.at(-1), [21e6, 21e6]);
    assert.deepEqual(fs.readdirSync(path.dirname(hedef)), ['vosk-tr.tar.gz'], 'ara dosya kalmadı');

    fs.rmSync(hedef);
    await assert.rejects(modelIndir({ hedef, fetchFn: async () => govde(1000) }), /boyutu beklenmedik/);
    await assert.rejects(modelIndir({ hedef, fetchFn: async () => new Response('yok', { status: 404 }) }), /HTTP 404/);
    await assert.rejects(modelIndir({ hedef, fetchFn: async () => govde(21e6), cevir: async () => { throw new Error('tar olmadı'); } }), /tar olmadı/);
    assert.deepEqual(fs.readdirSync(path.dirname(hedef)), [], 'hatada hiçbir şey kalmaz');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('yerel aday: sık cümle başlangıçlarında yanlış aday az (ölçüldü: Nüra 1/124, Asaf 4/124, Jarvis 0/124)', () => {
  const kelimeler = 'ben sen o biz siz onlar bu şu bura burada şurada nerede ne neden nasıl niye kim hangi kaç evet hayır tamam peki olur olmaz yarın bugün dün şimdi sonra önce akşam sabah gece hadi haydi bak dur gel git yap aç kapat ver al söyle anne annem baba babam abi abla kardeş arkadaş hocam hoca merhaba selam günaydın iyi kötü güzel çok az biraz daha hep hiç her bir iki üç dört beş on yüz lütfen teşekkürler sağol kusura unutma hatırlat ara yaz oku mesaj müzik ışık kapı pencere ders sınav vize ödev proje takım yarışma toplantı oyun maç film dizi yemek su çay kahve araba otobüs ama ya ve de ile için gibi şey aslında acaba allah oha off ay anladım'.split(' ');
  const oran = (ad) => kelimeler.filter((w) => aday(`${w} bir şey`, ad).aday).length / kelimeler.length;
  assert.ok(oran('Nüra') <= 0.02, `Nüra ${oran('Nüra')}`);
  assert.ok(oran('Asaf') <= 0.04, `Asaf ${oran('Asaf')}`);
  assert.ok(oran('Jarvis') <= 0.02, `Jarvis ${oran('Jarvis')}`);
  assert.ok(oran('Loris') <= 0.02, `Loris ${oran('Loris')}`);
});

test('ses kapısı: sessizlikte kapalı, konuşmada açılır, kuyruktan sonra kapanır; taban gürültüye uyar', () => {
  const { Kapi } = globalThis.AdEsle;
  const k = new Kapi({ oran: 16000, kuyrukSn: 1 });
  const n = 4096;
  const adim = (r, kez = 1) => { let s; for (let i = 0; i < kez; i++) s = k.adim(r, n); return s; };
  assert.equal(adim(0.002, 10), 'bos', 'sessiz oda');
  assert.equal(adim(0.08), 'ac');
  assert.equal(adim(0.07), 'besle');
  assert.equal(adim(0.002), 'besle', 'kuyruk');
  assert.equal(adim(0.002, 3), 'kapat');
  assert.equal(adim(0.002), 'bos');
  // Gurultulu oda (fan): taban yukselir, ayni gurultu kapiyi acmaz
  const g = new Kapi({ oran: 16000 });
  for (let i = 0; i < 400; i++) g.adim(0.03, n);
  assert.equal(g.adim(0.035, n), 'bos');
  assert.equal(g.adim(0.2, n), 'ac');
  // Surekli muzik: bir sure sonra kapi kendiliginden kapanir (tanima hep calismaz)
  const m = new Kapi({ oran: 16000 });
  for (let i = 0; i < 10; i++) m.adim(0.002, n);
  const durumlar = [];
  for (let i = 0; i < 400; i++) durumlar.push(m.adim(0.1 + (i % 3) * 0.01, n));
  assert.ok(durumlar.includes('kapat'), 'müzik sürerken kapı kapanmalı');
  assert.equal(durumlar.at(-1), 'bos');
});
