// Seneschal'in kendi tarayicisi (hands/tarayici.js): gercek Chromium yerine sahte tarayici; ag yok.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Tarayici, guvenliUrl } from '../src/hands/tarayici.js';
import { tools } from '../src/hands/tools.js';

const arac = tools.find((t) => t.name === 'tarayici');

// Sahte DOM: evaluate cagrisi bu belgeyle calisir
function belge({ metin = '', linkler = [], alanlar = {}, sonuclar = [] } = {}) {
  const a = (l) => ({ innerText: l.t, href: l.h, title: '', closest: () => a(l), click() { this.tiklandi = true; } });
  const anchors = linkler.map(a);
  return {
    body: { innerText: metin, querySelectorAll: (s) => (s === 'a[href]' ? anchors : []) },
    querySelector: (s) => alanlar[s] || null,
    querySelectorAll: (s) => {
      if (s === 'a[href]') return anchors;
      if (s === '.result') return sonuclar.map((r) => ({ querySelector: (q) => (q === 'a.result__a' ? { href: r.h, innerText: r.t } : q === '.result__snippet' ? { innerText: r.s } : null) }));
      return anchors;
    },
  };
}

function sahte(dom) {
  const kayit = { git: [], yazilan: [], istek: null };
  const sayfa = {
    url: () => kayit.git.at(-1) || 'about:blank',
    title: async () => 'Örnek Sayfa',
    isClosed: () => false,
    on: (ad, f) => { if (ad === 'request') kayit.istek = f; },
    setRequestInterception: async () => {},
    goto: async (u) => { kayit.git.push(u); return { status: () => 200 }; },
    evaluate: async (fn, ...args) => { globalThis.document = dom(); globalThis.window = { innerHeight: 900, scrollBy() {} }; try { return fn(...args); } finally { delete globalThis.document; delete globalThis.window; } },
    content: async () => '<html><body>kaynak</body></html>',
    screenshot: async () => 'UE5H',
    type: async (s, m) => { kayit.yazilan.push([s, m]); },
    keyboard: { press: async () => {} },
    goBack: async () => {},
  };
  const browser = { newPage: async () => sayfa, on() {}, target: () => ({ createCDPSession: async () => ({ send: async () => {} }) }), close: async () => { kayit.kapandi = true; } };
  return { kayit, t: new Tarayici({ baslat: async () => browser, bostaMs: 60e3 }) };
}

// Yan pencere (2026-12-11): durum ve anlik goruntu tarayiciyi acmaz; sayfa acilip kapaninca panele haber gider
test('yan pencere: kapaliyken durum ve goruntu tarayiciyi acmaz; acilip kapaninca bildirir', async () => {
  const { t } = sahte(() => belge({ metin: 'x' }));
  const gelen = [];
  t.bildir = (d) => gelen.push(d);
  assert.deepEqual(await t.durum(), { acik: false, url: '', baslik: '', aktif: null, sekmeler: [] });
  assert.equal(await t.anlik(), null);
  assert.equal(t.browser, null, 'tarayici acilmadi');
  await t.ac('https://example.org/a');
  await new Promise((r) => setImmediate(r));
  assert.deepEqual({ ...gelen.at(-1), sekmeler: undefined }, { acik: true, url: 'https://example.org/a', baslik: 'Örnek Sayfa', aktif: 1, sekmeler: undefined });
  assert.ok(await t.anlik());
  await t.kapat();
  assert.equal(gelen.at(-1).acik, false);
});

// Sekmeler (2026-12-11): her sayfa ayri nesne; kapanan sekme listeden duser, son sekme kapaninca tarayici kapanir
function sekmeli() {
  const sayfalar = [];
  const yeni = () => {
    let u = 'about:blank'; let kapali = false; const dinle = {};
    const p = {
      url: () => u, title: async () => `Başlık ${u.split('/').pop()}`, isClosed: () => kapali,
      on: (ad, f) => { dinle[ad] = f; }, setRequestInterception: async () => {},
      goto: async (x) => { u = x; return { status: () => 200 }; },
      evaluate: async () => ({ metin: 'metin', linkler: [] }),
      screenshot: async () => Buffer.from(u), close: async () => { kapali = true; dinle.close?.(); },
    };
    sayfalar.push(p); return p;
  };
  const browser = { newPage: async () => yeni(), on() {}, target: () => ({ createCDPSession: async () => ({ send: async () => {} }) }), close: async () => {} };
  return new Tarayici({ baslat: async () => browser, bostaMs: 60e3 });
}

test('sekmeler: yeni sekmede acar, listeler, gecer, kapatir; goruntu secilen sekmeden', async () => {
  const t = sekmeli();
  await t.ac('https://ornek.test/a');
  await t.ac('https://ornek.test/b', { yeni: true });
  let d = await t.durum();
  assert.deepEqual(d.sekmeler.map((s) => s.url), ['https://ornek.test/a', 'https://ornek.test/b']);
  assert.equal(d.aktif, 2);
  assert.equal(String(await t.anlik(1)), 'https://ornek.test/a');
  assert.match(await t.sekmeListesi(), /#2 \(etkin\)/);
  await t.sekmeSec(1);
  assert.equal((await t.durum()).aktif, 1);
  await t.ac('https://ornek.test/c'); // yeni_sekme yok: etkin sekmede
  d = await t.durum();
  assert.deepEqual(d.sekmeler.map((s) => s.url), ['https://ornek.test/c', 'https://ornek.test/b']);
  assert.equal(await t.sekmeKapat(1), true);
  d = await t.durum();
  assert.deepEqual(d.sekmeler.map((s) => s.id), [2]);
  assert.equal(d.aktif, 2, 'etkin sekme kapaninca kalana gecer');
  await t.sekmeKapat(2);
  assert.equal((await t.durum()).acik, false);
  assert.equal(t.browser, null, 'son sekme kapaninca tarayici kapandi');
});

// Sahibin dokunusu (2026-12-11): yan pencereden tiklama, yazma, tus, kaydirma ve adres cubugu
test('sahip dokunur: tikla/yaz/tus/kaydir sayfaya gider; adres cubugu https ekler, yazi aramaya gider, yerel ag acilmaz', async () => {
  const t = sekmeli();
  const kayit = [];
  await t.ac('https://ornek.test/a');
  const p = t.sekmeler.get(1);
  p.mouse = { click: async (x, y) => kayit.push(['tik', x, y]), wheel: async ({ deltaY }) => kayit.push(['tekerlek', deltaY]) };
  p.keyboard = { type: async (m) => kayit.push(['yaz', m]), press: async (k) => kayit.push(['tus', k]) };
  await t.sahipTikla(1, 100, 200);
  await t.sahipYaz(1, 'merhaba');
  await t.sahipTus(1, 'Enter');
  await t.sahipKaydir(1, 99999);
  assert.deepEqual(kayit, [['tik', 100, 200], ['yaz', 'merhaba'], ['tus', 'Enter'], ['tekerlek', 4000]]);
  await t.sahipGit(1, 'ornek.test/b');
  assert.equal(p.url(), 'https://ornek.test/b');
  await t.sahipGit(1, 'kedi mamasi', { yeni: true });
  const d = await t.durum();
  assert.equal(d.sekmeler.length, 2);
  assert.match(d.sekmeler[1].url, /^https:\/\/duckduckgo\.com\/\?q=kedi%20mamasi$/);
  await assert.rejects(() => t.sahipGit(1, 'http://192.168.1.1/'), /Yerel ağ/);
  await assert.rejects(() => t.sahipTikla(99, 1, 1), /Sekme kapalı/);
});

test('guvenliUrl: yerel ag ve bu bilgisayar acilmaz', () => {
  for (const u of ['http://127.0.0.1:7900/api', 'http://localhost/', 'http://192.168.1.1', 'http://10.0.0.5', 'http://172.20.1.1', 'http://[::1]/', 'http://2130706433/', 'file:///C:/x', 'chrome://settings', 'http://panel.localhost/']) {
    assert.equal(guvenliUrl(u), false, u);
  }
  for (const u of ['https://example.org/a', 'http://8.8.8.8/', 'data:text/plain,x', 'about:blank']) assert.equal(guvenliUrl(u), true, u);
});

test('ac: metin ve baglantilar gelir; yerel adres tarayici acilmadan reddedilir', async () => {
  const { t, kayit } = sahte(() => belge({ metin: 'Merhaba dünya', linkler: [{ t: 'Devamı', h: 'https://example.org/b' }] }));
  await assert.rejects(t.ac('http://127.0.0.1:7900/'), /Yerel ağ/);
  assert.equal(kayit.git.length, 0);
  const r = await t.ac('https://example.org/a');
  assert.match(r, /Sayfa: Örnek Sayfa — https:\/\/example\.org\/a/);
  assert.match(r, /Merhaba dünya/);
  assert.match(r, /Devamı → https:\/\/example\.org\/b/);
});

test('sayfanin icinden yerel aga istek kesilir', async () => {
  const { t, kayit } = sahte(() => belge());
  await t.ac('https://example.org/a');
  const sonuc = [];
  const istek = (u) => ({ url: () => u, continue: async () => sonuc.push(['devam', u]), abort: async () => sonuc.push(['kes', u]) });
  kayit.istek(istek('http://127.0.0.1:7900/api/onay'));
  kayit.istek(istek('https://cdn.example.org/x.js'));
  assert.deepEqual(sonuc.map((s) => s[0]), ['kes', 'devam']);
});

test('izle yalniz baglanti acar; yaz sifre alanina yazmaz', async () => {
  const { t, kayit } = sahte(() => belge({ linkler: [{ t: 'Fiyatlar', h: 'https://example.org/fiyat' }], alanlar: { '#sifre': { type: 'password' }, '#ara': { type: 'search' } } }));
  await t.ac('https://example.org/');
  await t.izle({ metin: 'fiyat' });
  assert.equal(kayit.git.at(-1), 'https://example.org/fiyat');
  await assert.rejects(t.yaz({ secici: '#sifre', metin: 'x' }), /Şifre ya da kart/);
  await t.yaz({ secici: '#ara', metin: 'hava durumu' });
  assert.deepEqual(kayit.yazilan, [['#ara', 'hava durumu']]);
});

test('goruntu gorsel doner', async () => {
  const { t } = sahte(() => belge());
  const g = await t.goruntu();
  assert.deepEqual(g.images, [{ mime: 'image/png', data: 'UE5H' }]);
});

test('arac: okumak sahibin turunda serbest, kendiliginden sorulur; tiklamak ve yazmak hep sorulur', () => {
  assert.equal(arac.tier({ eylem: 'ac' }, { trigger: 'sahip' }), 'serbest');
  assert.equal(arac.tier({ eylem: 'ac' }, { trigger: 'olay' }), 'sorarak');
  assert.equal(arac.tier({ eylem: 'tikla' }, { trigger: 'sahip' }), 'sorarak');
  assert.equal(arac.tier({ eylem: 'yaz' }, { trigger: 'sahip' }), 'sorarak');
  assert.equal(arac.dis, 'web');
});

test('bos kalinca kapanir', async () => {
  const { t, kayit } = sahte(() => belge());
  t.bostaMs = 20;
  await t.ac('https://example.org/');
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(kayit.kapandi, true);
  assert.equal(t.browser, null);
});
