// Persona 14 (2026-12-05): bulunamayan Chrome komutu "yapildi" diye kaydedildi. Sifir disi cikis kodu "hata" olur.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { basarisiz } from '../src/hands/gate.js';

test('basarisiz: sifir disi cikis kodu basarisizdir, 0 ve diger metinler degil', () => {
  assert.equal(basarisiz("çıkış 1\nStart-Process : 'chrome' bulunamadı."), true);
  assert.equal(basarisiz('çıkış 127\n'), true);
  assert.equal(basarisiz('çıkış 0\nTamam'), false);
  assert.equal(basarisiz('Dosya yazıldı; çıkış 1 değil'), false);
  assert.equal(basarisiz(null), false);
});
