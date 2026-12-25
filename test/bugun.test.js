// public/bugun.js + public/palet.js: saf mantik (ozet cumlesi, karar karti HTML'i, palet arama). DOM yok; vm icinde calistirilir.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

function yukle(dosya) {
  const ctx = { window: {}, console };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(new URL(`../public/${dosya}`, import.meta.url), 'utf8'), ctx);
  return ctx.window;
}
const B = yukle('bugun.js').Bugun;
const P = yukle('palet.js').Palet;

test('ozet: sayilara gore dogru Turkce cumle', () => {
  assert.equal(B.ozet(2, 1, 0), 'Sen yokken 2 şey gördüm, 1 kararın bekliyor.');
  assert.equal(B.ozet(1, 3, 2), 'Sen yokken 1 şey gördüm, 3 kararın bekliyor.');
  assert.equal(B.ozet(3, 0, 0), 'Sen yokken 3 şey gördüm.');
  assert.equal(B.ozet(0, 2, 0), '2 kararın bekliyor.');
  assert.equal(B.ozet(0, 0, 2), 'Sıradaki 2 niyetim var.');
  assert.equal(B.ozet(0, 0, 0), '');
  assert.equal(B.ozet(undefined, null, 'x'), '');
});

test('govde: state.bugun yoksa bos; kimlik adi kullanilir, yoksa Seneschal', () => {
  assert.equal(B.govde({}), '');
  assert.equal(B.govde({ bugun: { kararlar: [], gordukleri: [], niyetler: [] } }), '');
  const h = B.govde({ kimlik: { ad: 'Mira' }, bugun: { kararlar: [], gordukleri: [{ metin: 'Bir <b>şey</b>', ts: 1 }], niyetler: [] } });
  assert.match(h, />Mira</);
  assert.match(h, /Sen yokken 1 şey gördüm\./);
  assert.doesNotMatch(h, /<b>şey/);
  assert.match(B.govde({ bugun: { gordukleri: [{ metin: 'a' }] } }), />Seneschal</);
});

test('govde: gorulen en fazla 3, niyet satiri ozet icerir', () => {
  const h = B.govde({ bugun: { gordukleri: [1, 2, 3, 4, 5].map((i) => ({ metin: `g${i}` })), niyetler: [{ ozet: 'Sunumu soracak', due: Date.now() }] } });
  assert.equal((h.match(/<li><span class="bg-nokta"/g) || []).length, 3);
  assert.match(h, /Sunumu soracak/);
});

test('kararKarti: baslik, hedef, geri alinabilirlik, gerekce, ayrinti ve dugmeler', () => {
  const h = B.kararKarti({ id: 7, karar: { baslik: '23 zip dosyasını sil', hedef: 'C:\\Indirilenler', geriAlinir: false, neden: 'Yer kalmadı' }, command: 'rm *.zip' });
  assert.match(h, /23 zip dosyasını sil/);
  assert.match(h, /C:\\Indirilenler/);
  assert.match(h, /Geri alınabilir mi: <b>Hayır<\/b>/);
  assert.match(h, /class="bk-geri hayir"/);
  assert.match(h, /Yer kalmadı/);
  assert.match(h, /<details class="bk-det"><summary>Ayrıntı<\/summary><pre class="bk-cmd">rm \*\.zip<\/pre>/);
  assert.match(h, /data-karar-id="7" data-karar-ver="evet">Yap</);
  assert.match(h, /data-karar-ver="sonra">Şimdi değil</);
  assert.match(h, /data-karar-ver="hayir">Hayır</);
  assert.match(B.kararKarti({ id: 1, karar: { baslik: 'x', geriAlinir: true } }), /<b>Evet<\/b>/);
  assert.match(B.kararKarti({ id: 1, karar: { baslik: 'x', geriAlinir: null } }), /<b>Belirsiz<\/b>/);
});

test('kararKarti: kacis (xss) ve komut yoksa Ayrinti yok', () => {
  const h = B.kararKarti({ id: '1"><img onerror=x>', karar: { baslik: '<script>a</script>', hedef: '"><i>', neden: '<b>', geriAlinir: true }, command: '<x>&' });
  assert.doesNotMatch(h, /<script>|<img|<i>|<b>x|<x>/);
  assert.match(h, /&lt;script&gt;/);
  assert.match(h, /&lt;x&gt;&amp;/);
  assert.doesNotMatch(B.kararKarti({ id: 2, karar: { baslik: 'y' } }), /Ayrıntı/);
});

test('Palet.katla: Turkce katlama (i/ı/İ, ş, ç, ğ, ö, ü)', () => {
  assert.equal(P.katla('IĞDIR İŞÇİ Öğün Üzüm'), 'igdir isci ogun uzum');
  assert.equal(P.katla('Aklından geçenler'), 'aklindan gecenler');
});

test('Palet.ara: bulanik, katlamali, sirali', () => {
  assert.equal(P.ara('')[0].ad, 'Sohbet');
  assert.equal(P.ara('gordukleri')[0].ad, 'Gördükleri');
  assert.equal(P.ara('YAPTIKLARI')[0].ad, 'Yaptıkları');
  assert.equal(P.ara('hafiza')[0].hedef, 'hafiza');
  assert.equal(P.ara('sus')[0].ad, 'Sus 1 saat');
  assert.ok(P.ara('sus').some((o) => o.ad === 'Yarın sabaha kadar sus'));
  assert.equal(P.ara('dusun')[0].hedef, 'dusun');
  assert.equal(P.ara('aklindan')[0].hedef, 'ic');
  assert.equal(P.ara('xqz').length, 0);
  assert.equal(P.ara('ayr')[0].hedef, 'ayarlar');
});

test('Palet.OGELER: 10 gorunum + 6 eylem', () => {
  assert.equal(P.OGELER.filter((o) => o.tur === 'git').length, 10);
  assert.equal(P.OGELER.filter((o) => o.tur === 'eylem').length, 6);
});

test('govde: sohbette duran karar seritte tek satir, yoksa tam kart', () => {
  const st = { bugun: { kararlar: [{ id: 7, baslik: 'Zipleri sil' }], gordukleri: [], niyetler: [] } };
  assert.match(B.govde(st, () => true), /data-karar-goster="7"/);
  assert.doesNotMatch(B.govde(st, () => true), /data-karar-ver="evet"/);
  assert.match(B.govde(st, () => false), /data-karar-ver="evet"/);
});

test('kararKarti: ham yol insan adina cevrilir, tam yol title da kalir', () => {
  const h = B.kararKarti({ id: 3, karar: { baslik: 'Sil', hedef: String.raw`$env:USERPROFILE\Downloads` } });
  assert.match(h, />İndirilenler</);
  assert.match(h, /title="\$env:USERPROFILE\\Downloads"/);
  assert.match(B.kararKarti({ id: 4, karar: { baslik: 'x', hedef: String.raw`C:\Users\Efe\Desktop\Proje` } }), />Masaüstü › Proje</);
  assert.match(B.kararKarti({ id: 5, karar: { baslik: 'x', hedef: 'proje klasörü' } }), />proje klasörü</);
});

test('saat: saati soylenmemis is (23:59:59) uydurma saatle gosterilmez', () => {
  const g = (gun, h, m, s) => { const d = new Date(); d.setDate(d.getDate() + gun); d.setHours(h, m, s, 0); return d.getTime(); };
  assert.equal(B.saat(g(0, 23, 59, 59)), 'bugün');
  assert.equal(B.saat(g(1, 23, 59, 59)), 'yarın');
  assert.ok(!/\d:\d/.test(B.saat(g(5, 23, 59, 59))));
  assert.equal(B.saat(g(1, 15, 0, 0)), 'yarın 15:00');
});
