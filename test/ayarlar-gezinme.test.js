// public/settings.js: iki seviyeli gezinme (eski id eşlemesi, ağaç, kırıntı, katlanma), alan bütünlüğü ve "Gelişmiş" bölümlerinin açık kalması.
// DOM sahte (dogum-arayuz.test.js gibi vm ile); sunucudaki gerçek ayar görünümü (Settings.view) kullanılır.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { Settings } from '../src/core/settings.js';

// vm baglaminin nesneleri farkli Object.prototype tasir: JSON kopyasiyla karsilastir
const deq = (a, b) => assert.deepEqual(JSON.parse(JSON.stringify(a ?? null)), b);
const SRC = fs.readFileSync(new URL('../public/settings.js', import.meta.url), 'utf8');

// Arayüz (global $ yok) olmadan yalnızca saf mantık yüklenir
function loadNavOnly() {
  const ctx = { console };
  vm.createContext(ctx);
  vm.runInContext(SRC, ctx);
  return ctx.SettingsNav;
}

// Tam arayüz: sahte DOM + gerçek ayar görünümü
function harness({ storageThrows = false, stored = {} } = {}) {
  const store = new Map(Object.entries(stored));
  const localStorage = {
    getItem: (k) => { if (storageThrows) throw new Error('kapalı'); return store.has(k) ? store.get(k) : null; },
    setItem: (k, v) => { if (storageThrows) throw new Error('kapalı'); store.set(k, String(v)); },
  };
  class El {
    constructor(id) { this.id = id; this.innerHTML = ''; this.value = ''; this.scrollTop = 0; this.open = false; this.h = {}; this.dataset = {}; this.classList = { add() {}, remove() {}, toggle() {} }; }
    addEventListener(t, f) { (this.h[t] ||= []).push(f); }
    fire(t, e = {}) { for (const f of this.h[t] || []) f({ preventDefault() {}, stopPropagation() {}, ...e }); }
    showModal() { this.open = true; } close() { this.open = false; }
    querySelector() { return null; } querySelectorAll() { return []; }
    setAttribute() {} focus() {} click() {}
  }
  const els = {};
  const $ = (s) => (els[s] ||= new El(s));
  const body = $('#setBody');
  // Gövdedeki <details data-advsec> öğeleri her çizimde innerHTML'den yeniden kurulur; açık durum HTML'deki `open`tan gelir
  body.advEls = [];
  Object.defineProperty(body, 'innerHTML', {
    get() { return this._h || ''; },
    set(v) {
      this._h = v;
      this.advEls = [...v.matchAll(/<details class="adv-fields" data-advsec="([\w-]+)"( open)?>/g)].map((m) => ({ dataset: { advsec: m[1] }, open: Boolean(m[2]), matches: () => true }));
    },
  });
  body.querySelectorAll = (sel) => (sel === 'details[data-advsec]' ? body.advEls : []);
  const cfgSettings = new Settings({ secure: false, env: {} });
  const view = cfgSettings.view();
  const CFG = { settings: view, defaults: {}, autostart: { supported: true, on: false }, perms: [{ tool: 'dosya_yaz', label: 'Dosya yazma', mode: 'golge' }] };
  const api = async (u) => (u === '/api/settings' ? JSON.parse(JSON.stringify(CFG)) : null);
  const winH = {};
  const ctx = {
    console, setTimeout, clearTimeout, localStorage, JSON, Intl, Date, Promise, Map, Set,
    $, $$: () => [], esc: (x) => String(x ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
    api, toast() {}, toastErr() {}, confirmDialog: async () => true,
    store: { get: (k, d) => d, set() {} },
    S: { kimlik: {}, status: { model: { ok: true, name: 'x', models: [] } }, telegram: { configured: false, owner: false }, dirs: [], messages: [], version: '9' },
    Yardim: { hataMetni: (e) => String(e?.message || e), sifirlaUygun: () => true },
    hm: () => '00:00', dt: () => '', applyTheme() {}, fx() {}, applyTilsim() {}, playEleven: async () => {}, setSpeak() {}, load: async () => {}, restartChannels: async () => {},
    location: { hash: '', pathname: '/', search: '' }, history: { replaceState(_a, _b, url) { ctx.location.hash = String(url).startsWith('#') ? url : ''; } },
    document: { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, activeElement: null, createElement: () => new El() },
    addEventListener(t, f) { (winH[t] ||= []).push(f); },
    URL, Blob,
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext('var LOOK = null; var speak = false; var fxOff = () => false; var resetEleven = () => {};', ctx);
  vm.runInContext(SRC, ctx);
  return { ctx, $, body, nav: $('#setNav'), dlg: $('#settings'), search: $('#setSearch'), store, winH, CFG };
}

const OLD_KEYS_67 = [
  'genel.ekNot', 'genel.saatDilimi',
  'bildirim.sessizBas', 'bildirim.sessizBit', 'bildirim.telegram', 'bildirim.windows', 'bildirim.saatteEnFazla', 'bildirim.acilSessizde',
  'llm.provider', 'llm.ollamaUrl', 'llm.ollamaModel', 'llm.ollamaCodeModel', 'llm.ollamaVisionModel', 'llm.ollamaFastModel', 'llm.anthropicKey', 'llm.deepModel', 'llm.fastModel',
  'llm.openaiKey', 'llm.openaiModel', 'llm.openaiCodeModel', 'llm.openaiFastModel', 'llm.geminiKey', 'llm.geminiModel', 'llm.geminiCodeModel', 'llm.geminiFastModel',
  'model.dusunme', 'model.yedek', 'model.zamanAsimiSn', 'model.adimSiniri', 'model.kodaGec',
  'hafiza.gecmisMesaj', 'hafiza.oncekiOzet', 'hafiza.baglamAnisi', 'hafiza.yansitmaSaat', 'hafiza.olaySaklamaGun',
  'voice.speakUrgent', 'voice.elevenKey', 'voice.elevenVoice', 'voice.elevenModel', 'ses.sinirKarakter', 'ses.dakikadaUretim',
  'watchDirs', 'notifications.enabled', 'notifications.skipApps', 'museMinutes', 'pulseMinutes', 'algi.basindaSn', 'algi.dosyaBeklemeSn', 'algi.yokSay',
  'kanal.dosyaSinirMb', 'telegram.token',
  'email.enabled', 'email.user', 'email.password', 'email.imapHost', 'email.imapPort', 'email.smtpHost', 'email.smtpPort', 'email.checkMinutes', 'kanal.epostaKb',
  'calendar.icalUrl', 'calendar.checkMinutes', 'takvim.hatirlatDakika',
  'yetki.mesajGunluk', 'yetki.epostaGunluk', 'oturum.otoArsivGun', 'oturum.araSaat',
];
const OLD_IDS_15 = ['genel', 'bildirim', 'model', 'hafiza', 'ses', 'algi', 'telegram', 'whatsapp', 'eposta', 'takvim', 'yetki', 'oturum', 'gorunum', 'veri', 'hakkinda'];

test('gezinme: ağaç iki seviyeli ve sırası doğru; tek sayfalı başlıklar düz', () => {
  const N = loadNavOnly();
  const h = harness();
  const tree = N.buildTree(h.ctx.SET_SCHEMA, h.ctx.SET_TOPS);
  const flatTree = tree.map((t) => ({ ust: t.label, alt: t.flat ? [] : t.leaves.map((l) => l.label) }));
  deq(flatTree.map((t) => t.ust), ['Genel', 'Model', 'Sohbet', 'Görünüm', 'Çalışma alanı', 'Algı', 'Güvenlik', 'Hafıza ve bağlam', 'Ses', 'Bildirimler', 'Kanallar', 'Anahtarlar', 'Kısayollar', 'Oturumlar', 'Veri ve gizlilik', 'Hakkında']);
  deq(flatTree.find((t) => t.ust === 'Model').alt, ['Sağlayıcı ve anahtar', 'Modeller', 'Düşünme']);
  deq(flatTree.find((t) => t.ust === 'Sohbet').alt, ['Davranış', 'Ekler']);
  deq(flatTree.find((t) => t.ust === 'Görünüm').alt, ['Tema', 'Karakter', 'Efektler']);
  deq(flatTree.find((t) => t.ust === 'Ses').alt, ['Okuma', 'ElevenLabs', 'Sınırlar']);
  deq(flatTree.find((t) => t.ust === 'Kanallar').alt, ['Telegram', 'Discord', 'Misafirler', 'WhatsApp', 'E-posta', 'Takvim', 'Telefon', 'MCP']);
  assert.ok(tree.every((t) => t.icon), 'her ana başlığın simgesi var');
});

test('gezinme: eski #ayarlar/<id> bağlantıları yeni sayfaya yönlenir; ana başlık ilk alt sayfayı açar', () => {
  const h = harness();
  const N = h.ctx.SettingsNav;
  const tree = N.buildTree(h.ctx.SET_SCHEMA, h.ctx.SET_TOPS || {});
  const leaves = N.leafIds(tree);
  for (const old of OLD_IDS_15) assert.ok(leaves.includes(N.resolve(tree, old)), `eski id ${old} çözülmedi`);
  assert.equal(N.resolve(tree, 'model'), 'model-saglayici');
  assert.equal(N.resolve(tree, 'yetki'), 'guvenlik');
  assert.equal(N.resolve(tree, 'ses'), 'ses-okuma');
  assert.equal(N.resolve(tree, 'gorunum'), 'gorunum-karakter');
  assert.equal(N.resolve(tree, 'kanallar'), 'telegram');
  assert.equal(N.resolve(tree, 'telegram'), 'telegram');
  assert.equal(N.resolve(tree, 'yok-boyle-bir-sey'), null);
  assert.equal(N.resolve(tree, ''), null);
});

test('gezinme: kırıntı "Üst › Alt", düz başlıkta yalnız ad; arama sonucu kırıntıyla bulunur', () => {
  const h = harness();
  const N = h.ctx.SettingsNav;
  const tree = N.buildTree(h.ctx.SET_SCHEMA, h.ctx.SET_TOPS);
  assert.equal(N.crumbText(tree, 'model-modeller'), 'Model › Modeller');
  assert.equal(N.crumbText(tree, 'telegram'), 'Kanallar › Telegram');
  assert.equal(N.crumbText(tree, 'guvenlik'), 'Güvenlik');
  deq(N.crumb(tree, 'yok'), []);
  const idx = [
    { sec: 'model-davranis', crumb: 'Model › Davranış', id: 'model.yedek', label: 'Yedek model', desc: 'Ana model ulaşılamazsa' },
    { sec: 'telegram', crumb: 'Kanallar › Telegram', id: 'telegram.token', label: 'Telegram bot anahtarı', desc: '', kw: 'token' },
  ];
  deq(N.filterIndex(idx, 'YEDEK').map((r) => r.crumb), ['Model › Davranış']);
  deq(N.filterIndex(idx, 'kanallar token').map((r) => r.sec), ['telegram'], 'kırıntıdaki sözcük de eşleşir');
  deq(N.filterIndex(idx, 'davranis').map((r) => r.sec), ['model-davranis'], 'Türkçe harf duyarsız');
});

test('gezinme: katlanma durumu: kayıt yoksa yalnız aktif başlık açık; bozuk kayıt yok sayılır', () => {
  const N = loadNavOnly();
  assert.equal(N.isOpen({}, 'model', 'model'), true);
  assert.equal(N.isOpen({}, 'ses', 'model'), false);
  assert.equal(N.isOpen({ ses: true }, 'ses', 'model'), true);
  assert.equal(N.isOpen({ model: false }, 'model', 'model'), false, 'kullanıcı kapattıysa aktifken de kapalı');
  deq(N.parseNav('{"ses":true}'), { ses: true });
  deq(N.parseNav('bozuk{'), {});
  deq(N.parseNav(null), {});
  deq(N.parseNav('[1,2]'), {});
});

test('gezinme: gelişmiş durumu DOM\'daki gerçek açık durumdan okunur', () => {
  const N = loadNavOnly();
  const root = { querySelectorAll: () => [{ dataset: { advsec: 'model-davranis' }, open: true }, { dataset: { advsec: 'algi' }, open: false }] };
  deq(N.readAdvOpen(root), { 'model-davranis': true, algi: false });
  deq(N.readAdvOpen(null), {});
});

test('şema: alan tanımları korunur (67 eski + yeniler), hiçbiri iki sayfada değil, her sayfanın tek satır açıklaması var', () => {
  const h = harness();
  const keys = h.ctx.SET_SCHEMA.flatMap((s) => s.fields.flatMap((f) => (f.key ? [f.key, ...(f.key2 ? [f.key2] : [])] : [])));
  assert.equal(new Set(keys).size, keys.length, 'aynı alan iki sayfada');
  // Sonradan eklenenler: kademeli ulasma (Bildirimler), MCP ve Telefon (Kanallar)
  const YENI = ['ulasma.acik', 'ulasma.telegramDk', 'ulasma.sesDk', 'ulasma.kisi', 'ulasma.kisiDk', 'mcp.sunucular', 'arama.sid', 'arama.token', 'arama.from', 'arama.to', 'ulasma.aramaDk', 'arama.icerik', 'arama.gunluk', 'ulasma.habersizSaat', 'ses.yaziyaCevir', 'ses.sesliCevap', 'ses.sohbetDevam', 'mcp.anahtarlar', 'ses.uyanma', 'ses.saatteSesli', 'gizlilik.paylasimGizli', 'genel.dil', 'odak.modlar', 'llm.ollamaKey', 'notlar.klasor', 'mahremiyet.yetiskin', 'mahremiyet.konular', 'llm.chatgptModel', 'llm.chatgptCodeModel', 'llm.chatgptFastModel', 'llm.copilotModel', 'llm.copilotCodeModel', 'llm.copilotFastModel', 'guncelleme.denetle', 'hafiza.taramaGun', 'hafiza.taramaSaat', 'web.braveKey', 'mcp.izle', 'mcp.izleDakika', 'discord.token', 'bildirim.discord', 'misafir.acik', 'ses.yaziMotoru'];
  deq([...keys].sort(), [...OLD_KEYS_67, ...YENI].filter((k, i, a) => a.indexOf(k) === i).sort());
  assert.equal(keys.length, 67 + YENI.length);
  for (const s of h.ctx.SET_SCHEMA) assert.equal(typeof s.lead, 'function', `${s.id}: açıklama yok`);
  // taşınanlar
  const at = (k) => h.ctx.SET_SCHEMA.find((s) => s.fields.some((f) => f.key === k))?.id;
  assert.equal(at('genel.ekNot'), 'sohbet-davranis');
  assert.equal(at('oturum.araSaat'), 'sohbet-davranis');
  assert.equal(at('bildirim.saatteEnFazla'), 'sohbet-davranis');
  assert.equal(at('kanal.dosyaSinirMb'), 'sohbet-ekler');
  assert.equal(at('watchDirs'), 'calisma');
  assert.equal(at('algi.yokSay'), 'calisma');
  assert.equal(at('algi.dosyaBeklemeSn'), 'calisma');
  assert.equal(at('algi.basindaSn'), 'algi');
  assert.equal(at('hafiza.olaySaklamaGun'), 'hafiza');
  assert.equal(at('yetki.mesajGunluk'), 'guvenlik');
  assert.equal(at('voice.elevenKey'), 'ses-eleven');
  assert.equal(at('ses.dakikadaUretim'), 'ses-sinir');
  assert.equal(at('model.yedek'), 'model-davranis');
  assert.equal(at('llm.openaiModel'), 'model-modeller');
  assert.equal(at('llm.openaiKey'), 'model-saglayici');
  assert.equal(at('telegram.token'), 'telegram');
  // olmayan ana başlıklar eklenmedi
  const labels = h.ctx.SET_SCHEMA.map((s) => s.label.toLowerCase()).join('|');
  for (const yok of ['billing', 'browser', 'plugin', 'ödeme', 'eklenti']) assert.ok(!labels.includes(yok));
});

test('arayüz: her sayfa açılır; başlık, kırıntı ve gelişmiş bölüm doğru çizilir', async () => {
  const h = harness();
  const { ctx, body } = h;
  const tree = ctx.SettingsNav.buildTree(ctx.SET_SCHEMA, ctx.SET_TOPS);
  for (const s of ctx.SET_SCHEMA) {
    await ctx.openSettings(s.id);
    const html = body.innerHTML;
    assert.ok(html.includes(`<h2>${s.label.replace(/&/g, '&amp;')}</h2>`), `${s.id}: başlık yok`);
    const nested = ctx.SettingsNav.topOf(tree, s.id).flat === false;
    assert.equal(html.includes('class="set-crumb"'), nested, `${s.id}: kırıntı ${nested ? 'olmalı' : 'olmamalı'}`);
    const adv = s.fields.filter((f) => f.seviye === 'gelismis' && (!f.show || f.show(h.CFG.settings)));
    const normal = s.fields.filter((f) => f.seviye !== 'gelismis');
    if (adv.length && normal.length) assert.ok(html.includes(`data-advsec="${s.id}"`), `${s.id}: gelişmiş bölüm yok`);
    if (adv.length && !normal.length) assert.ok(!html.includes('data-advsec'), `${s.id}: yalnız gelişmiş alanı olan sayfada gizleme olmamalı`);
    if (!adv.length) assert.ok(!html.includes('data-advsec'), `${s.id}: gereksiz gelişmiş bölüm`);
    assert.ok((html.match(/data-advsec=/g) || []).length <= 1, `${s.id}: tek gelişmiş mekanizma`);
  }
});

test('gelişmiş: açılan bölüm yeniden çizimde (toggle olayı gelmeden bile) açık kalır, kapatılan kapalı kalır', async () => {
  const h = harness();
  const { ctx, body } = h;
  await ctx.openSettings('model-davranis');
  assert.ok(/data-advsec="model-davranis">/.test(body.innerHTML), 'başta kapalı');
  body.advEls[0].open = true; // kullanıcı summary'ye tıkladı; 'toggle' olayı henüz işlenmedi
  ctx.renderSettings(); // toggle/seçim tıklaması yeniden çizer
  assert.ok(/data-advsec="model-davranis" open>/.test(body.innerHTML), 'yeniden çizimde açık kalmalı');
  ctx.renderSettings();
  assert.ok(/data-advsec="model-davranis" open>/.test(body.innerHTML), 'ikinci çizimde de açık');
  body.advEls[0].open = false;
  ctx.renderSettings();
  assert.ok(/data-advsec="model-davranis">/.test(body.innerHTML), 'kapatılınca kapalı');
});

test('gelişmiş: her bölümde açılıp kapanır ve yeniden çizimde korunur; saklama kapalı olsa da çalışır', async () => {
  for (const storageThrows of [false, true]) {
    const h = harness({ storageThrows });
    const { ctx, body } = h;
    for (const s of ctx.SET_SCHEMA) {
      await ctx.openSettings(s.id);
      if (!body.advEls.length) continue;
      body.advEls[0].open = true;
      ctx.renderSettings();
      assert.ok(body.advEls[0].open, `${s.id}: açık kalmadı (storageThrows=${storageThrows})`);
      body.advEls[0].open = false;
      ctx.renderSettings();
      assert.ok(!body.advEls[0].open, `${s.id}: kapanmadı`);
    }
  }
});

test('gelişmiş: Hakkında\'daki ikinci ayrı "Gelişmiş" kalktı, tek mekanizma', async () => {
  const h = harness();
  await h.ctx.openSettings('hakkinda');
  const html = h.body.innerHTML;
  assert.ok(!html.includes('id="setting-field-adv"') && !html.includes('class="adv"'));
  assert.ok(html.includes('data-advsec="hakkinda"'));
  h.body.advEls[0].open = true;
  h.ctx.renderSettings();
  assert.ok(h.body.innerHTML.includes('id="setting-field-terminal"') && h.body.innerHTML.includes('POST /api/event'));
});

test('menü: ana başlıklar simgeli ve katlanır; alt sayfalar yalnız açık başlıkta; durum kaydedilir', async () => {
  const h = harness();
  const { ctx, nav, store } = h;
  await ctx.openSettings('model-modeller');
  let html = nav.innerHTML;
  assert.ok(html.includes('data-top="model"') && html.includes('set-chev') && html.includes('<svg class="set-ico"'));
  assert.ok(/class="set-top open" data-top="model"/.test(html), 'aktif başlık açık');
  assert.ok(/class="set-top" data-top="ses"/.test(html), 'diğerleri kapalı');
  assert.equal(JSON.parse(store.get('seneschal-ayar-menu')).model, true);
  // ok'a tıklayınca katlanır/açılır ve localStorage'a yazılır
  const clickFold = (id) => nav.fire('click', { target: { closest: (s) => (s === '[data-fold]' ? { dataset: { fold: id } } : null) } });
  clickFold('ses');
  assert.ok(/class="set-top open" data-top="ses"/.test(nav.innerHTML));
  assert.equal(JSON.parse(store.get('seneschal-ayar-menu')).ses, true);
  clickFold('ses');
  assert.ok(/class="set-top" data-top="ses"/.test(nav.innerHTML));
  assert.equal(JSON.parse(store.get('seneschal-ayar-menu')).ses, false);
  // ana başlığa tıklayınca ilk alt sayfa açılır
  nav.fire('click', { target: { closest: (s) => (s === '[data-top]' ? { dataset: { top: 'ses', first: 'ses-okuma' }, matches: () => true } : null) } });
  assert.ok(h.body.innerHTML.includes('<h2>Okuma</h2>'));
  assert.ok(/class="set-top open" data-top="ses"/.test(nav.innerHTML), 'ilk alt sayfa açılınca başlık da açılır');
});

test('menü: kayıtlı katlanma durumu sonraki açılışta uygulanır', async () => {
  const h = harness({ stored: { 'seneschal-ayar-menu': '{"kanallar":true,"model":false}' } });
  await h.ctx.openSettings('model-modeller');
  assert.ok(/class="set-top" data-top="model"/.test(h.nav.innerHTML), 'kullanıcı kapattığı başlık aktifken de kapalı kalır');
  assert.ok(/class="set-top open" data-top="kanallar"/.test(h.nav.innerHTML));
});

test('arama: sonuçlarda "Üst › Alt" kırıntısı; eski ayar yeni yerinde bulunur', async () => {
  const h = harness();
  await h.ctx.openSettings('genel');
  h.search.value = 'yedek model';
  h.search.fire('input');
  assert.ok(h.nav.innerHTML.includes('Model › Düşünme'), h.nav.innerHTML.slice(0, 300));
  h.search.value = 'elevenlabs anahtarı';
  h.search.fire('input');
  assert.ok(h.nav.innerHTML.includes('Ses › ElevenLabs'));
  h.search.value = 'telegram bot';
  h.search.fire('input');
  assert.ok(h.nav.innerHTML.includes('Kanallar › Telegram'));
  h.search.value = 'tek tuş zxqv';
  h.search.fire('input');
  assert.ok(h.nav.innerHTML.includes('Eşleşen ayar yok'));
});

test('anahtarlar: tüm gizli alanlar maskeli tek listede, her biri kendi sayfasına bağlanır', async () => {
  const h = harness();
  await h.ctx.openSettings('anahtarlar');
  const html = h.body.innerHTML;
  for (const k of ['llm.anthropicKey', 'llm.openaiKey', 'llm.geminiKey', 'voice.elevenKey', 'telegram.token', 'email.password', 'calendar.icalUrl']) {
    assert.ok(html.includes(`data-keygo="${k}"`), `${k} listede yok`);
  }
  assert.ok(html.includes('Kanallar › Telegram') && html.includes('Ses › ElevenLabs'));
  assert.ok(!/sk-[a-z0-9]{8,}/i.test(html), 'tam anahtar görünmemeli');
  // "Düzenle" kendi sayfasını açar
  h.body.fire('click', { target: { closest: (s) => (s === '[data-keygo]' ? { dataset: { keygo: 'telegram.token' } } : null) } });
  assert.ok(h.body.innerHTML.includes('<h2>Telegram</h2>'));
});

test('kısayollar: yalnız panelde gerçekten bağlı tuşlar listelenir', async () => {
  const h = harness();
  await h.ctx.openSettings('kisayollar');
  const html = h.body.innerHTML;
  assert.ok(html.includes('Ctrl') && html.includes('Ctrl</kbd><i>+</i><kbd>Alt</kbd><i>+</i><kbd>S'));
  // kaynakta gerçekten var
  const app = fs.readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  const ses = fs.readFileSync(new URL('../public/sessions.js', import.meta.url), 'utf8');
  const pet = fs.readFileSync(new URL('../pet/main.js', import.meta.url), 'utf8');
  assert.ok(/e\.key === ','/.test(app) && /\(e\.key === 'O'/.test(ses) && /Control\+Alt\+S/.test(pet));
});

test('derin bağlantı: eski #ayarlar/yetki yeni Güvenlik sayfasını açar', async () => {
  const h = harness();
  h.ctx.location.hash = '#ayarlar/yetki';
  for (const f of h.winH.hashchange || []) f();
  await new Promise((r) => setTimeout(r, 20));
  assert.ok(h.body.innerHTML.includes('<h2>Güvenlik</h2>'));
  assert.equal(h.ctx.location.hash, '#ayarlar/guvenlik');
});
