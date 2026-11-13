import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('autostart: PowerShell betiğindeki ters bölüler JS şablonunda yutulmaz', () => {
  const src = fs.readFileSync(new URL('../src/core/autostart.js', import.meta.url), 'utf8');
  const lit = /powershell\(`([\s\S]*?)`,/.exec(src)?.[1];
  assert.ok(lit, 'powershell şablonu bulunamadı');
  const baked = new Function('return `' + lit + '`;')();
  assert.ok(baked.includes('\\System32\\wscript.exe'), baked);
});

test('autostart: kısayola IconLocation (pet/icon.ico) eklenir', () => {
  const src = fs.readFileSync(new URL('../src/core/autostart.js', import.meta.url), 'utf8');
  const lit = /powershell\(`([\s\S]*?)`,/.exec(src)?.[1];
  const baked = new Function('return `' + lit + '`;')();
  assert.ok(baked.includes('IconLocation') && baked.includes('$env:ICO'), baked);
  assert.ok(src.includes("'pet', 'icon.ico'"));
});
