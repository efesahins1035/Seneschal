import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { withHidden, installHiddenWindows } from '../src/core/hide-windows.js';
import { otherStarting } from '../src/core/lock.js';
import { waBackoff } from '../src/app.js';
import { unprotectMany } from '../src/core/secret.js';

test('pencere gizleme: belirtilmemişse windowsHide eklenir, açıkça false olan korunur', () => {
  assert.deepEqual(withHidden(['chrome.exe', ['--headless'], { env: {} }], true), ['chrome.exe', ['--headless'], { env: {}, windowsHide: true }]);
  assert.deepEqual(withHidden(['chrome.exe', ['--x']], true), ['chrome.exe', ['--x'], { windowsHide: true }]);
  assert.deepEqual(withHidden(['node', { cwd: 'x' }], true), ['node', { cwd: 'x', windowsHide: true }]);
  assert.deepEqual(withHidden(['electron', [], { windowsHide: false }], true)[2].windowsHide, false, 'pet penceresi gibi bilerek görünür olan kalır');
  const cb = () => {};
  assert.deepEqual(withHidden(['dir', cb], false), ['dir', { windowsHide: true }, cb], 'exec(komut, cb)');
});

test('pencere gizleme: yamalı modül alt programları gizli başlatır (Puppeteer gibi seçeneksiz çağrılar dahil)', () => {
  const calls = [];
  const fake = { spawn: (...a) => calls.push(a), execFile: (...a) => calls.push(a), exec: (...a) => calls.push(a) };
  installHiddenWindows(fake);
  fake.spawn('chrome-headless-shell.exe', ['--headless'], { detached: false, env: {}, stdio: 'pipe' });
  fake.exec('start "" "http://x"');
  assert.equal(calls[0][2].windowsHide, true);
  assert.equal(calls[1][1].windowsHide, true);
  installHiddenWindows(fake); // iki kez kurulsa da sarmalanmaz
  fake.spawn('a', []);
  assert.equal(calls.length, 3);
});

test('tek kopya kilidi: canlı ve yeni kilit başka bir kopyanın açıldığını söyler; eski ya da ölü kilit yok sayılır', () => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'kilit-')), 'calisiyor.kilit');
  assert.equal(otherStarting(f), false, 'kilit yok');
  fs.writeFileSync(f, JSON.stringify({ pid: 999999, ts: Date.now() }));
  assert.equal(otherStarting(f, { alive: () => true }), true);
  assert.equal(otherStarting(f, { alive: () => false }), false, 'işlem ölmüş: çökmeden kalan kilit');
  assert.equal(otherStarting(f, { alive: () => true, now: Date.now() + 3 * 60e3 }), false, '2 dakikadan eski');
  fs.writeFileSync(f, JSON.stringify({ pid: process.pid, ts: Date.now() }));
  assert.equal(otherStarting(f, { alive: () => true }), false, 'kendi kilidi');
  fs.writeFileSync(f, '{bozuk');
  assert.equal(otherStarting(f), false);
});

test('WhatsApp yeniden deneme: bekleme giderek uzar, en fazla 5 dakika', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 9].map((n) => waBackoff(n, true)), [2e3, 10e3, 30e3, 60e3, 120e3, 300e3, 300e3]);
  assert.deepEqual([0, 1, 2, 3].map((n) => waBackoff(n)), [30e3, 60e3, 120e3, 300e3]);
});

test('gizliler tek PowerShell çağrısında çözülür; şifresiz ve boş değerler çağrı yapmaz', () => {
  let calls = 0;
  const ps = (script, input) => { calls++; return JSON.stringify(JSON.parse(input).map((s) => `cozuldu:${s}`)); };
  assert.deepEqual(unprotectMany(['dpapi:AAA', '', 'duz', 'dpapi:BBB', null], ps), ['cozuldu:AAA', '', 'duz', 'cozuldu:BBB', '']);
  assert.equal(calls, 1);
  calls = 0;
  assert.deepEqual(unprotectMany(['', 'duz'], ps), ['', 'duz']);
  assert.equal(calls, 0);
});
