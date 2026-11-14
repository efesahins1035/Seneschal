// public/settings.js: ayar ekrani duzeni (ad benzersizligi, anahtar listesi, erisilebilirlik, mobil gezinme mantigi).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { Settings } from '../src/core/settings.js';

const SRC = fs.readFileSync(new URL('../public/settings.js', import.meta.url), 'utf8');
const CSS = fs.readFileSync(new URL('../public/settings.css', import.meta.url), 'utf8');

function loadNav() {
  const ctx = { console };
  vm.createContext(ctx);
  vm.runInContext(SRC, ctx);
  return ctx.SettingsNav;
}

test('duplicateLeafLabels: ayni adli sayfalari bulur', () => {
  const N = loadNav();
  const tree = [
    { id: 'a', label: 'A', leaves: [{ id: 'a1', label: 'Davranış' }, { id: 'a2', label: 'Ekler' }] },
    { id: 'b', label: 'B', leaves: [{ id: 'b1', label: 'davranış' }] },
  ];
  assert.deepEqual([...N.duplicateLeafLabels(tree)], ['davranis']);
  assert.deepEqual([...N.duplicateLeafLabels([tree[0]])], []);
});

test('splitKeyRows: secili saglayicinin anahtari ustte, digerleri "others"ta', () => {
  const N = loadNav();
  const fields = [
    { key: 'llm.anthropicKey', show: (c) => c.llm.provider === 'anthropic' },
    { key: 'llm.openaiKey', show: (c) => c.llm.provider === 'openai' },
    { key: 'telegram.token' },
  ];
  const r = N.splitKeyRows(fields, { llm: { provider: 'openai' } });
  assert.deepEqual([...r.primary].map((f) => f.key), ['llm.openaiKey', 'telegram.token']);
  assert.deepEqual([...r.others].map((f) => f.key), ['llm.anthropicKey']);
});

test('keyShort ve keyState: kisa tek satir metni', () => {
  const N = loadNav();
  assert.equal(N.keyShort('Claude anahtarı'), 'Claude');
  assert.equal(N.keyShort('E-posta uygulama şifresi (Gmail)'), 'E-posta uygulama şifresi (Gmail)');
  assert.equal(N.keyState(false), 'Girilmedi');
  assert.equal(N.keyState(true), 'Kayıtlı');
});

test('pressed: secili durum aria-pressed olarak yazilir', () => {
  const N = loadNav();
  assert.equal(N.pressed(true), ' aria-pressed="true"');
  assert.equal(N.pressed(false), ' aria-pressed="false"');
});

test('dotText: durum noktasi metinle birlikte', () => {
  const N = loadNav();
  assert.equal(N.dotText(true), 'Bağlı');
  assert.equal(N.dotText(false), 'Hata');
  assert.equal(N.dotText(null), '');
});

test('mobil: liste ile sayfa gorunumu arasinda gecis', () => {
  const N = loadNav();
  assert.equal(N.mobView({ mobile: true, sec: null }), 'list');
  assert.equal(N.mobView({ mobile: true, sec: 'genel' }), 'page');
  assert.equal(N.mobView({ mobile: false, sec: null }), 'page');
});

test('css: mobilde tam ekran, yatay tasma yok, secili kart isaretli', () => {
  assert.match(CSS, /max-width:\s*520px/);
  assert.match(CSS, /inset:\s*0/);
  assert.match(CSS, /width:\s*100vw/);
  assert.match(CSS, /overflow-x:\s*hidden/);
  assert.match(CSS, /\.lookitem\.sel::after/);
  assert.match(CSS, /\.sf-ctl\.sf-ctl-ta\s*\{[^}]*flex-direction:\s*column/);
});

// ---- tam arayuz ----
function harness() {
  class El {
    constructor(id) { this.id = id; this.innerHTML = ''; this.value = ''; this.scrollTop = 0; this.open = false; this.h = {}; this.dataset = {}; this.classList = { add() {}, remove() {}, toggle() {}, contains() { return false; } }; }
    addEventListener(t, f) { (this.h[t] ||= []).push(f); }
    showModal() { this.open = true; } close() { this.open = false; }
    querySelector() { return null; } querySelectorAll() { return []; }
    setAttribute() {} focus() {} click() {}
  }
  const els = {};
  const $ = (s) => (els[s] ||= new El(s));
  const body = $('#setBody');
  body.querySelectorAll = () => [];
  const view = new Settings({ secure: false, env: {} }).view();
  const CFG = { settings: view, defaults: {}, autostart: { supported: true, on: false }, perms: [] };
  const ctx = {
    console, setTimeout, clearTimeout, JSON, Intl, Date, Promise, Map, Set, URL, Blob,
    localStorage: { getItem: () => null, setItem() {} },
    $, $$: () => [], esc: (x) => String(x ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
    api: async (u) => (u === '/api/settings' ? JSON.parse(JSON.stringify(CFG)) : null),
    toast() {}, toastErr() {}, confirmDialog: async () => true, store: { get: (k, d) => d, set() {} },
    S: { kimlik: {}, status: { model: { ok: true, name: 'x', models: [] } }, telegram: { configured: false, owner: false }, dirs: [], messages: [], version: '9' },
    Yardim: { hataMetni: (e) => String(e?.message || e), sifirlaUygun: () => true },
    hm: () => '00:00', dt: () => '', applyTheme() {}, fx() {}, applyTilsim() {}, playEleven: async () => {}, setSpeak() {}, load: async () => {}, restartChannels: async () => {},
    location: { hash: '', pathname: '/', search: '' }, history: { replaceState() {} },
    document: { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, activeElement: null, createElement: () => new El() },
    addEventListener() {},
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext('var LOOK = null; var speak = false; var fxOff = () => false; var resetEleven = () => {};', ctx);
  vm.runInContext(SRC, ctx);
  return { ctx, body, nav: $('#setNav') };
}

test('sayfa adlari benzersiz; eski kimlikler hala yonlenir', async () => {
  const h = harness();
  await h.ctx.openSettings('genel');
  const N = h.ctx.SettingsNav;
  const tree = N.currentTree();
  assert.deepEqual([...N.duplicateLeafLabels(tree)], []);
  assert.equal(tree.find((t) => t.id === 'model').leaves.find((l) => l.id === 'model-davranis').label, 'Düşünme');
  assert.equal(tree.find((t) => t.id === 'sohbet').leaves.find((l) => l.id === 'sohbet-davranis').label, 'Davranış');
  assert.equal(N.resolve(tree, 'model'), 'model-saglayici');
  assert.equal(N.resolve(tree, 'model-davranis'), 'model-davranis');
  assert.equal(N.resolve(tree, 'gorunum'), 'gorunum-karakter');
});

test('anahtarlar sayfasi: "Saglayiciyi secince" satiri yok, digerleri acilirda', async () => {
  const h = harness();
  await h.ctx.openSettings('anahtarlar');
  const html = h.body.innerHTML;
  assert.ok(!html.includes('Sağlayıcıyı seçince görünür'));
  assert.ok(html.includes('Diğer sağlayıcılar'));
  assert.ok(/<details[^>]*class="keys-other"/.test(html));
  assert.ok(html.indexOf('data-keygo="telegram.token"') < html.indexOf('Diğer sağlayıcılar'), 'telegram ustte');
  assert.ok(html.indexOf('data-keygo="llm.anthropicKey"') > html.indexOf('Diğer sağlayıcılar'), 'claude diger icinde');
});

test('eposta sayfasi: uygulama sifresi etiketi acik', async () => {
  const h = harness();
  await h.ctx.openSettings('eposta');
  assert.ok(h.body.innerHTML.includes('E-posta uygulama şifresi (Gmail)'));
});

test('davranis sayfasi: textarea ve sayac ayni sutunda, sayac sonra', async () => {
  const h = harness();
  await h.ctx.openSettings('sohbet-davranis');
  assert.ok(/<div class="sf-ctl sf-ctl-ta">(<textarea[\s\S]*?<\/textarea>)(<small class="sf-count">[^<]*<\/small>)<\/div>/.test(h.body.innerHTML));
});

test('segment dugmeleri aria-pressed tasir', async () => {
  const h = harness();
  await h.ctx.openSettings('model-davranis');
  assert.ok(h.body.innerHTML.includes('aria-pressed="true"'));
  assert.ok(h.body.innerHTML.includes('aria-pressed="false"'));
});

test('menude baglanti noktasi metinle birlikte', async () => {
  const h = harness();
  await h.ctx.openSettings('genel');
  assert.ok(h.nav.innerHTML.includes('Bağlı'));
});
