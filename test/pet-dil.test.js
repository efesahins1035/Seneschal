import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const PetDil = createRequire(import.meta.url)('../pet/dil.js');
const oku = (f) => fs.readFileSync(new URL(`../pet/${f}`, import.meta.url), 'utf8');

test('Pet: menudeki ve balondaki her sabit metnin Ingilizcesi var', () => {
  const main = oku('main.js');
  const pet = oku('pet.js');
  const metinler = [
    ...[...main.matchAll(/\bT\('((?:[^'\\]|\\.)+)'\)/g)].map((m) => m[1]),
    ...[...main.matchAll(/type: 'peek', text: (['"])((?:(?!\1)[^\\]|\\.)+)\1/g)].map((m) => m[2]),
    ...[...pet.matchAll(/^\s{2}\w+: '((?:[^'\\]|\\.)+[.…])',/gm)].map((m) => m[1]),
    ...[...pet.matchAll(/'((?:[^'\\]|\\.)*[a-zçğıöşü](?:[^'\\]|\\.)*[.…?])'/g)].map((m) => m[1]),
  ].map((s) => s.replace(/\\(.)/g, '$1'));
  assert.ok(metinler.length > 40);
  assert.deepEqual([...new Set(metinler.filter((s) => !Object.hasOwn(PetDil.EN, s)))], []);
});

test('Pet: Turkcede metin aynen kalir, Ingilizcede cevrilir, bilinmeyen metne dokunulmaz', () => {
  assert.equal(PetDil.cevir('Buradayım.'), 'Buradayım.');
  PetDil.dil = 'en';
  try {
    assert.equal(PetDil.cevir('Buradayım.'), "I'm here.");
    assert.equal(PetDil.cevir('Annen aradı.'), 'Annen aradı.');
  } finally { PetDil.dil = 'tr'; }
});

test('Pet: dil dosyasi kurulum paketine girer', () => {
  assert.ok(JSON.parse(oku('package.json')).build.files.includes('dil.js'));
});
