// Arayuz dili (public/dil.js): sozluk tam eslesmeyle cevirir, ceviri yoksa Turkce kalir.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../public/dil.js';
import '../public/dil-en.js';

const { Dil } = globalThis;

test('dil: İngilizcede sözlükteki metin çevrilir, olmayan Türkçe kalır; Türkçede dokunulmaz', () => {
  Dil.ayarla('en');
  assert.equal(Dil.ceviri('Adını kim koysun?'), 'Who names it?');
  assert.equal(Dil.ceviri('Sözlükte olmayan bir cümle'), 'Sözlükte olmayan bir cümle');
  Dil.ayarla('tr');
  assert.equal(Dil.ceviri('Adını kim koysun?'), 'Adını kim koysun?');
  Dil.ayarla('xx');
  assert.equal(Dil.dil, 'tr', 'bilinmeyen dil Türkçeye düşer');
});

test('dil: sihirbazdaki her sabit metnin İngilizcesi var', async () => {
  const fs = await import('node:fs');
  const src = fs.readFileSync(new URL('../public/dogum.js', import.meta.url), 'utf8');
  const metinler = [...src.matchAll(/class="dg-(?:h|btn|btn ghost|link)"[^>]*>([^<$]{3,80})</g)].map((m) => m[1].trim());
  const eksik = metinler.filter((t) => !Dil.SOZLUK.en[t]);
  assert.deepEqual(eksik, []);
});

test('dil: Türkçeye dönünce çevrilen metinler ve yer tutucular geri gelir; sonradan değişene dokunulmaz', () => {
  const metin = (v, ebeveyn) => ({ nodeType: 3, nodeValue: v, parentElement: ebeveyn });
  const el = (attrs = {}, cocuk = []) => {
    const e = { nodeType: 1, attrs, childNodes: [], closest: () => null, getAttribute: (a) => e.attrs[a] ?? null, setAttribute: (a, v) => { e.attrs[a] = v; } };
    e.childNodes = cocuk.map((c) => (typeof c === 'string' ? metin(c, e) : c));
    return e;
  };
  const ara = el({ placeholder: 'Ayarlarda ara…' });
  const body = el({}, ['Sohbet', ara, 'Takvim']);
  globalThis.document = { body, documentElement: {} };
  globalThis.MutationObserver = class { observe() {} disconnect() {} };
  try {
    Dil.ayarla('en');
    assert.equal(body.childNodes[0].nodeValue, 'Chat');
    assert.equal(ara.attrs.placeholder, 'Search settings…', 'yazı alanının yer tutucusu da çevrilir');
    body.childNodes[2].nodeValue = 'Yeni metin';
    Dil.ayarla('tr');
    assert.equal(body.childNodes[0].nodeValue, 'Sohbet');
    assert.equal(ara.attrs.placeholder, 'Ayarlarda ara…');
    assert.equal(body.childNodes[2].nodeValue, 'Yeni metin');
  } finally { delete globalThis.document; delete globalThis.MutationObserver; Dil.ayarla('tr'); }
});

test('dil: ayarlardaki her başlık ve açıklamanın İngilizcesi var', async () => {
  const fs = await import('node:fs');
  const src = fs.readFileSync(new URL('../public/settings.js', import.meta.url), 'utf8');
  const sema = src.slice(src.indexOf('const SET_SCHEMA = ['), src.indexOf('window.SET_SCHEMA'));
  const metinler = [...sema.matchAll(/\b(?:label|desc|title): (?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")/g)].map((m) => (m[1] ?? m[2]).replace(/\\(.)/g, '$1'));
  assert.ok(metinler.length > 100, `şema okunamadı (${metinler.length})`);
  Dil.ayarla('en');
  try {
    const turkce = metinler.filter((t) => /[çğıöşüÇĞİÖŞÜ]|\s/.test(t) && Dil.ceviri(t) === t && !Object.hasOwn(Dil.SOZLUK.en, t));
    assert.deepEqual(turkce, []);
  } finally { Dil.ayarla('tr'); }
});

test('dil: sayı, ad ve tarih geçen metinler kalıpla çevrilir', () => {
  Dil.ayarla('en');
  try {
    assert.equal(Dil.ceviri('Sen yokken 3 şey gördüm.'), 'I saw 3 things while you were away.');
    assert.equal(Dil.ceviri("Loris'e yaz…"), 'Write to Loris…');
    assert.equal(Dil.ceviri('25 December 17:48 yedeğine dönülsün mü?'), 'Restore the 25 December 17:48 backup?');
    assert.equal(Dil.ceviri('Arama anahtarı (Brave Search): ekle'), 'Search key (Brave Search): add');
    assert.equal(Dil.ceviri('constructor'), 'constructor');
    assert.equal(Dil.yerel, 'en-GB');
  } finally { Dil.ayarla('tr'); }
  assert.equal(Dil.yerel, 'tr-TR');
});

// Ceviri ayni metinse dugume yazilmaz: yazmak MutationObserver'i yeniden tetikler, panel donuyordu
test('dil: hiçbir çeviri kendini tekrar tetiklemez (döngü yok)', () => {
  let yazma = 0;
  const e = { nodeType: 1, childNodes: [], closest: () => null, getAttribute: () => null, setAttribute() {} };
  const n = { nodeType: 3, parentElement: e, _v: 'Account SID', get nodeValue() { return this._v; }, set nodeValue(v) { yazma++; this._v = v; } };
  e.childNodes = [n];
  globalThis.document = { body: e, documentElement: {} };
  globalThis.MutationObserver = class { observe() {} disconnect() {} };
  try { Dil.ayarla('en'); assert.equal(yazma, 0); } finally { Dil.ayarla('tr'); delete globalThis.document; delete globalThis.MutationObserver; }
  Dil.ayarla('en');
  try {
    for (const k of Object.keys(Dil.SOZLUK.en)) {
      let s = k; let i = 0;
      for (; i < 5; i++) { const y = Dil.ceviri(s); if (y === s) break; s = y; }
      assert.ok(i < 5, `döngü: ${k}`);
    }
  } finally { Dil.ayarla('tr'); }
});

// Yeni eklenen Turkce arayuz metni cevirisiz kalmasin: public/ altindaki sabit metinler taranir (kod parcalari haric)
test('dil: paneldeki sabit metinlerin hepsinin İngilizcesi var', async () => {
  const fs = await import('node:fs');
  const klasor = new URL('../public/', import.meta.url);
  const HARIC = new Set(['Türkçe', 'eşi', 'kardeşi', 'çocuğu', 'yeğeni', 'Çar']); // dil adi; iliski ve gun kisaltmalari kendi yerinde cevrilir
  const eksik = new Set();
  Dil.ayarla('en');
  try {
    for (const f of fs.readdirSync(klasor).filter((x) => /\.(js|html)$/.test(x) && !/^dil/.test(x))) {
      const t = fs.readFileSync(new URL(f, klasor), 'utf8').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, '').replace(/<!--[\s\S]*?-->/g, '');
      const bulunan = [
        ...[...t.matchAll(/>([^<>{}`$=;]{3,300})</g)].map((m) => m[1]),
        ...[...t.matchAll(/(?:placeholder|title|aria-label)="([^"$]{3,200})"/g)].map((m) => m[1]),
        ...[...t.matchAll(/'((?:[^'\\\n]|\\.){3,300})'/g)].flatMap((m) => m[1].split('\\n')),
      ].map((s) => s.replace(/\\(.)/g, '$1'));
      for (const s of bulunan.map((x) => x.trim())) {
        if (!/[çğışöüÇĞİÖŞÜ]/.test(s) || /[<>{}`]|^'|=>|\|\||\)\.|", |="|^[,)]/.test(s)) continue;
        if (!HARIC.has(s) && Dil.ceviri(s) === s && !Object.hasOwn(Dil.SOZLUK.en, s)) eksik.add(`${f}: ${s}`);
      }
    }
  } finally { Dil.ayarla('tr'); }
  assert.deepEqual([...eksik], [], 'public/dil-en.js dosyasina ekle');
});
