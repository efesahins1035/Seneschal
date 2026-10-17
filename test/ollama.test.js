import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { findOllama, startOllama, isLocalUrl } from '../src/llm/ollama-start.js';

test('Ollama: kurulu yeri bulur, yoksa null', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sen-ollama-'));
  assert.equal(findOllama({ LOCALAPPDATA: dir }), null);
  const exe = path.join(dir, 'Programs', 'Ollama', 'ollama.exe');
  fs.mkdirSync(path.dirname(exe), { recursive: true });
  fs.writeFileSync(exe, '');
  assert.equal(findOllama({ LOCALAPPDATA: dir }), exe);
});

test('Ollama: pencere açmadan, ayrık süreç olarak başlatır', () => {
  const calls = [];
  const ok = startOllama({ exe: 'C:/x/ollama.exe', spawnImpl: (cmd, args, opts) => { calls.push({ cmd, args, opts }); return { unref() {}, on() {} }; } });
  assert.equal(ok, true);
  assert.deepEqual(calls[0].args, ['serve']);
  assert.equal(calls[0].opts.detached, true);
  assert.equal(calls[0].opts.windowsHide, true);
  assert.equal(startOllama({ exe: null }), false, 'kurulu değilse denemez');
});

test('Ollama: sadece yerel adreste başlatılır', () => {
  assert.ok(isLocalUrl('http://127.0.0.1:11434'));
  assert.ok(isLocalUrl('http://localhost:11434'));
  assert.ok(!isLocalUrl('http://192.168.1.5:11434'));
  assert.ok(!isLocalUrl('https://ollama.example.com'));
  assert.ok(!isLocalUrl('bozuk'));
  assert.ok(!isLocalUrl('http://127.0.0.1:1'), 'yanlış porta Ollama başlatılmaz');
});
