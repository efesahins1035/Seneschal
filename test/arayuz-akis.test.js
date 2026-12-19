// public/yardim.js: arayuzun saf mantik parcalari (HTTP durum -> Turkce metin, toast suresi, SIFIRLA karsilastirmasi,
// mikrofon hata tablosu, gonderim akisi, dugme koruyucusu, odak dongusu). DOM yok; dosya vm icinde calistirilir.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const SRC = fs.readFileSync(new URL('../public/yardim.js', import.meta.url), 'utf8');
const ctx = { window: {}, console };
vm.createContext(ctx);
vm.runInContext(SRC, ctx);
const Y = ctx.window.Yardim;

const resp = (status, json) => ({ ok: status >= 200 && status < 300, status, json: async () => { if (json === undefined) throw new Error('json yok'); return json; } });

test('httpMesaji: durum kodlari Turkce, sunucu mesaji varsa o', () => {
  assert.equal(Y.httpMesaji(400), 'Geçersiz istek');
  assert.match(Y.httpMesaji(401), /yetki/i);
  assert.match(Y.httpMesaji(403), /yetki/i);
  assert.equal(Y.httpMesaji(404), 'Bulunamadı');
  assert.match(Y.httpMesaji(409), /çakış/i);
  assert.match(Y.httpMesaji(413), /çok büyük/);
  assert.match(Y.httpMesaji(429), /Çok sık/);
  assert.match(Y.httpMesaji(500), /Sunucu hatası/);
  assert.match(Y.httpMesaji(503), /Sunucu hatası/);
  assert.equal(Y.httpMesaji(400, 'Ad boş olamaz'), 'Ad boş olamaz');
  assert.match(Y.httpMesaji(418), /418/);
});

test('apiCagri: ag hatasi Turkce ve ag=true; HTTP hatasi status tasir; sunucu {error} oncelikli', async () => {
  await assert.rejects(() => Y.apiCagri(async () => { throw new TypeError('Failed to fetch'); }, '/x'), (e) => e.ag === true && e.message === "Seneschal'a ulaşılamıyor. Açık mı?");
  await assert.rejects(() => Y.apiCagri(async () => resp(500, {}), '/x'), (e) => e.status === 500 && /Sunucu hatası/.test(e.message) && !e.ag);
  await assert.rejects(() => Y.apiCagri(async () => resp(409, { error: 'Bu ad kullanımda' }), '/x'), (e) => e.status === 409 && e.message === 'Bu ad kullanımda');
  await assert.rejects(() => Y.apiCagri(async () => resp(404), '/x'), (e) => e.message === 'Bulunamadı');
  assert.deepEqual(await Y.apiCagri(async () => resp(200, { ok: true }), '/x'), { ok: true });
});

test('apiCagri: POST govdesi JSON ve X-Seneschal basligi ile gider', async () => {
  let got;
  await Y.apiCagri(async (u, init) => { got = { u, init }; return resp(200, {}); }, '/api/say', { text: 'a' });
  assert.equal(got.init.method, 'POST');
  assert.equal(got.init.headers['X-Seneschal'], '1');
  assert.equal(got.init.body, '{"text":"a"}');
});

test('toastSuresi: en az 2.8 sn, hatada en az 5 sn, uzun metinde uzar, ust sinir var', () => {
  assert.equal(Y.toastSuresi('Tamam', false), 2800);
  assert.equal(Y.toastSuresi('Tamam', true), 5000);
  assert.ok(Y.toastSuresi('x'.repeat(120), false) > 2800);
  assert.ok(Y.toastSuresi('x'.repeat(120), true) > 5000);
  assert.ok(Y.toastSuresi('x'.repeat(5000), true) <= 12000);
  assert.equal(Y.toastSuresi(undefined, false), 2800);
});

test('sifirlaUygun: buyuk/kucuk harf ve Turkce i/ı duyarsiz, bosluk kirpilir', () => {
  for (const v of ['SIFIRLA', 'sifirla', 'Sifirla', 'sıfırla', 'SIFIRLA ', '  sıfırla']) assert.equal(Y.sifirlaUygun(v), true, v);
  for (const v of ['', 'SIFIR', 'SIFIRLAA', null, undefined, 'sifirla!']) assert.equal(Y.sifirlaUygun(v), false, String(v));
});

test('micHata: ham kodlar Turkce; sessizlik/iptal sessiz; bilinmeyen genel', () => {
  assert.equal(Y.micHata('audio-capture'), 'Mikrofon bulunamadı');
  assert.equal(Y.micHata('not-allowed'), 'Mikrofon izni yok');
  assert.equal(Y.micHata('service-not-allowed'), 'Mikrofon izni yok');
  assert.equal(Y.micHata('network'), 'Ses tanıma servisine ulaşılamadı');
  assert.equal(Y.micHata('language-not-supported'), 'Ses tanıma durdu');
  assert.equal(Y.micHata('no-speech'), null);
  assert.equal(Y.micHata('aborted'), null);
});

test('gonderici: basarisizsa girdi geri yuklenir; basarida yuklenmez; cift gonderim kilitli', async () => {
  const log = [];
  let state = { text: 'merhaba', imgs: ['data:1'] };
  const mk = (sonuc) => Y.gonderici({
    oku: () => (state.text || state.imgs.length ? { text: state.text, imgs: state.imgs } : null),
    temizle: () => { state = { text: '', imgs: [] }; log.push('temizle'); },
    geriYukle: (v) => { state = { text: v.text, imgs: v.imgs }; log.push('geri'); },
    gonder: async () => sonuc,
    basarisiz: () => log.push('toast'),
  });
  assert.equal(await mk(false)(), false);
  assert.deepEqual(log, ['temizle', 'geri', 'toast']);
  assert.equal(state.text, 'merhaba');
  assert.deepEqual(state.imgs, ['data:1']);

  log.length = 0;
  assert.equal(await mk(true)(), true);
  assert.deepEqual(log, ['temizle']);
  assert.equal(state.text, '');

  assert.equal(await mk(true)(), null, 'bos girdi gonderilmez');

  // gonder hata firlatirsa da geri yuklenir
  state = { text: 'x', imgs: [] }; log.length = 0;
  const g = Y.gonderici({ oku: () => ({ text: state.text, imgs: [] }), temizle() { state.text = ''; }, geriYukle(v) { state.text = v.text; }, gonder: async () => { throw new Error('x'); } });
  assert.equal(await g(), false);
  assert.equal(state.text, 'x');

  // in-flight kilidi
  state = { text: 'a', imgs: [] };
  let release; let n = 0;
  const k = Y.gonderici({ oku: () => ({ text: 'a', imgs: [] }), temizle() {}, geriYukle() {}, gonder: () => { n++; return new Promise((r) => { release = r; }); } });
  const p1 = k(); const p2 = await k();
  assert.equal(p2, null);
  release(true);
  assert.equal(await p1, true);
  assert.equal(n, 1);
  const p3 = k(); release(true); await p3;
  assert.equal(n, 2, 'kilit biten gonderimden sonra acilir');
});

test('guard: islem boyunca disabled, hata bildirilir, finally geri acar, metin geri gelir', async () => {
  const btn = { disabled: false, textContent: 'Şimdi düşün', isConnected: true };
  const seen = [];
  await Y.guard(btn, async () => { seen.push([btn.disabled, btn.textContent]); throw new Error('patladı'); }, (e) => seen.push(e.message), { metin: 'Düşünüyor…' });
  assert.deepEqual(seen, [[true, 'Düşünüyor…'], 'patladı']);
  assert.equal(btn.disabled, false);
  assert.equal(btn.textContent, 'Şimdi düşün');
  // basarida donus degeri
  assert.equal(await Y.guard(btn, async () => 7, () => {}), 7);
  assert.equal(btn.disabled, false);
  // zaten islemdeyse tekrar calismaz
  let c = 0; btn.disabled = true;
  await Y.guard(btn, async () => { c++; }, () => {});
  assert.equal(c, 0);
});

test('odakDongusu: Tab katmanin disina cikmaz', () => {
  assert.equal(Y.odakDongusu(3, 2, false), 0);
  assert.equal(Y.odakDongusu(3, 0, true), 2);
  assert.equal(Y.odakDongusu(3, 1, false), null);
  assert.equal(Y.odakDongusu(3, 1, true), null);
  assert.equal(Y.odakDongusu(3, -1, false), 0);
  assert.equal(Y.odakDongusu(3, -1, true), 2);
  assert.equal(Y.odakDongusu(0, -1, false), -1);
});

test('yuklemeDurumu: ag hatasi "kapali", digeri "Ekran cizilemedi"', () => {
  assert.equal(Y.yuklemeDurumu(Object.assign(new Error('x'), { ag: true })), 'Seneschal kapalı');
  assert.equal(Y.yuklemeDurumu(new TypeError('Failed to fetch')), 'Seneschal kapalı');
  assert.equal(Y.yuklemeDurumu(new RangeError('x')), 'Ekran çizilemedi');
  assert.equal(Y.yuklemeDurumu(Object.assign(new Error('Sunucu hatası'), { status: 500 })), 'Ekran çizilemedi');
});

test('hataMetni: bos/ham hatalar okunur metne doner', () => {
  assert.equal(Y.hataMetni(new Error('Bir sorun')), 'Bir sorun');
  assert.equal(Y.hataMetni(new TypeError('Failed to fetch')), "Seneschal'a ulaşılamıyor. Açık mı?");
  assert.equal(Y.hataMetni('düz'), 'düz');
  assert.equal(Y.hataMetni(undefined), 'Beklenmeyen bir hata oldu');
});

test('kisalt: uzun metin kesilir', () => {
  assert.equal(Y.kisalt('abc', 10), 'abc');
  assert.equal(Y.kisalt('a'.repeat(20), 10), 'aaaaaaaaa…');
  assert.equal(Y.kisalt(null, 5), '');
});

test('guncellemeSerit: yalniz kurulu uygulamada indirme bitince; "Sonra" denen surum bir daha cikmaz', () => {
  const hazir = { paket: true, son: '0.6.1', pet: { durum: 'hazir', surum: '0.6.1' } };
  assert.match(Y.guncellemeSerit(hazir, '').metin, /Yeni sürüm hazır \(0\.6\.1\)/);
  assert.equal(Y.guncellemeSerit(hazir, '').surum, '0.6.1');
  assert.equal(Y.guncellemeSerit(hazir, '0.6.1'), null); // gecildi
  assert.ok(Y.guncellemeSerit({ ...hazir, pet: { durum: 'hazir', surum: '0.6.2' } }, '0.6.1')); // daha yeni surum yine sorulur
  assert.equal(Y.guncellemeSerit({ ...hazir, pet: { durum: 'indiriliyor', yuzde: 40 } }, ''), null);
  assert.equal(Y.guncellemeSerit({ ...hazir, paket: false }, ''), null); // git/betik kurulumu kuramaz
  assert.equal(Y.guncellemeSerit(null, ''), null);
});
