// public/dogum.js karsilama akisi (DOM sahte): cevap sonrasi yeniden acilmaz; bekleme suresi model.zamanAsimiSn'e uyar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const SRC = fs.readFileSync(new URL('../public/dogum.js', import.meta.url), 'utf8');
const YARDIM = fs.readFileSync(new URL('../public/yardim.js', import.meta.url), 'utf8');

function harness({ zamanAsimiSn, polls }) {
  const cache = new Map();
  class El {
    constructor() { this.innerHTML = ''; this.value = ''; this.style = {}; this.dataset = {}; this.inert = false; this.className = ''; this.classList = { add() {}, remove() {} }; }
    setAttribute() {} removeAttribute() {} addEventListener() {} focus() {} remove() {} appendChild() {}
    querySelector(s) { return get(s); } querySelectorAll() { return []; }
    getBoundingClientRect() { return { left: 0, bottom: 0 }; }
  }
  const get = (s) => { if (!cache.has(s)) cache.set(s, new El()); return cache.get(s); };
  const stats = { mounts: 0, loads: 0, clock: 1e12 };
  const body = new El();
  const document = {
    body: { appendChild(el) { if (el.id === 'dogum') stats.mounts++; } },
    createElement() { const e = new El(); return e; },
    querySelector: () => null, querySelectorAll: () => [], addEventListener() {},
  };
  // mount() icinde root.querySelector('#dgBody') govde olmali: root'u kendimiz kurarız
  document.createElement = () => { const e = new El(); e.querySelector = (s) => (s === '#dgBody' ? body : get(s)); return e; };
  const sent = [];
  let poll = 0;
  const S = { status: { model: { ok: true } }, settings: { model: { zamanAsimiSn } }, kimlik: {}, messages: [] };
  const api = async (u, b) => {
    if (u === '/api/dogum') return b ? { ok: true } : (() => { poll++; stats.clock += 30e3; const soru = poll > polls; return { ok: true, dogdu: false, surer: !soru }; })();
    if (u === '/api/state') return { messages: poll > polls ? [{ id: 5, role: 'seneschal', text: 'Adın ne olmalı?' }] : [] };
    if (u === '/api/settings') return { settings: { model: { zamanAsimiSn } } };
    if (u === '/api/say') { sent.push(b.text); return { ok: true }; }
    return {};
  };
  const RealDate = Date;
  const FakeDate = class extends RealDate { static now() { return stats.clock; } };
  const ctx = {
    window: {}, document, S, api, console, Date: FakeDate,
    $: (s) => get(s), esc: (x) => String(x), md: (x) => x, hideTags: (x) => x, stripThink: (x) => x, toast() {}, openSettings() {},
    load: () => { stats.loads++; }, matchMedia: () => ({ matches: true }), requestAnimationFrame: () => 0,
    setTimeout: (f) => setTimeout(f, 0), store: { set() {} },
  };
  vm.createContext(ctx);
  vm.runInContext(YARDIM, ctx);
  ctx.Yardim = ctx.window.Yardim;
  vm.runInContext(SRC, ctx);
  return { ctx, get, stats, body, sent };
}
const until = async (fn, ms = 6000) => { const t = Date.now(); while (Date.now() - t < ms) { if (fn()) return true; await new Promise((r) => setTimeout(r, 20)); } return false; };

async function girisVeSoru(h) {
  h.ctx.window.showBirth(h.ctx.S);
  assert.equal(h.stats.mounts, 1);
  await h.get('#dgGo').onclick({ currentTarget: h.get('#dgGo') });
  // İsteğe bağlı kanallar: atla
  assert.ok(await until(() => h.get('#dgAtla')?.onclick), 'kanallar ekranı');
  h.get('#dgAtla').onclick();
  // Adı kim koysun: varsayılan yol (kendisi)
  assert.ok(await until(() => h.get('#dgKendisi')?.onclick), 'ad seçimi ekranı');
  h.get('#dgKendisi').onclick();
  assert.ok(await until(() => h.get('#dgSend').onclick), 'ilk soru ekrani');
}

test('karsilama: model ad koymadan cevap verip kullanici cevaplarsa karsilama yeniden acilmaz', async () => {
  const h = harness({ zamanAsimiSn: 180, polls: 1 });
  await girisVeSoru(h);
  h.get('#dgAns').value = 'Deniz';
  await h.get('#dgSend').onclick();
  assert.deepEqual(h.sent, ['Deniz']);
  h.ctx.window.showBirth(h.ctx.S); // load() sonrasi app.js'in yaptigi: kimlik hala adsiz
  assert.equal(h.stats.mounts, 1, 'ikinci karsilama acilmadi');
});

test('karsilama: "Sonra konusuruz" da yeniden acmaz', async () => {
  const h = harness({ zamanAsimiSn: 180, polls: 1 });
  await girisVeSoru(h);
  h.get('#dgLater').onclick();
  h.ctx.window.showBirth(h.ctx.S);
  assert.equal(h.stats.mounts, 1);
});

test('karsilama: sunucu surer:true dedikce ve zamanAsimiSn buyukken 120 sn sonra hata vermez', async () => {
  const h = harness({ zamanAsimiSn: 400, polls: 8 }); // 8 yoklama = 240 sn sahte zaman
  await girisVeSoru(h);
  assert.ok(!/Uyanamadı/.test(h.body.innerHTML), 'hata ekrani yok');
});
