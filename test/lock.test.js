import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { takeLock, releaseLock } from '../src/core/lock.js';

const tmp = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'sen-lock-')), 'k.kilit');

test('kilit: iki ardisik alma girisiminden yalniz biri basarili', () => {
  const f = tmp();
  // Baska canli bir islem (ust islem) kilidi tutuyor gibi
  assert.equal(takeLock(f, { pid: process.pid, exit: false }), true);
  assert.equal(takeLock(f, { pid: process.ppid || 1, exit: false, alive: () => true }), false);
  releaseLock(f);
});

test('kilit: bayat kilit silinip bir kez daha denenir', () => {
  const f = tmp();
  fs.writeFileSync(f, JSON.stringify({ pid: 999999, ts: Date.now() - 10 * 60e3 }));
  assert.equal(takeLock(f, { exit: false }), true);
  assert.equal(JSON.parse(fs.readFileSync(f, 'utf8')).pid, process.pid);
  releaseLock(f);
});

test('kilit: olu islemin kilidi bayat sayilir', () => {
  const f = tmp();
  fs.writeFileSync(f, JSON.stringify({ pid: 4242, ts: Date.now() }));
  assert.equal(takeLock(f, { exit: false, alive: () => false }), true);
  releaseLock(f);
});

test('kilit: yazdiktan sonra baska kopya kilidi ezdiyse alma basarisiz', () => {
  const f = tmp();
  // Iki kopya ayni bayat kilidi gorup ikisi de yazdi: sonra yazan kazanir, oncekinin dogrulamasi tutmaz
  const ok = takeLock(f, { pid: process.pid, exit: false, dogrulaMs: 5, araya: () => fs.writeFileSync(f, JSON.stringify({ pid: 777777, ts: Date.now() })) });
  assert.equal(ok, false);
  fs.rmSync(f, { force: true });
});
