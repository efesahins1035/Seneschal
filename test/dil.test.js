// Arayuz dili (public/dil.js): sozluk tam eslesmeyle cevirir, ceviri yoksa Turkce kalir.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../public/dil.js';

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
