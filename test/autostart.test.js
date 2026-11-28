import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// autostart.js'teki PowerShell sablonlari: gelistirme kurulumu (wscript + Seneschal-arka.vbs) ve kurulu uygulama (exe)
const src = fs.readFileSync(new URL('../src/core/autostart.js', import.meta.url), 'utf8');
const sablonlar = [...src.matchAll(/powershell\(`([\s\S]*?)`,/g)].map((m) => m[1]);
const pisir = (lit) => new Function('return `' + lit + '`;')();

test('autostart: PowerShell betiğindeki ters bölüler JS şablonunda yutulmaz', () => {
  const lit = sablonlar.find((s) => s.includes('wscript'));
  assert.ok(lit, 'powershell şablonu bulunamadı');
  assert.ok(pisir(lit).includes('\\System32\\wscript.exe'), pisir(lit));
});

test('autostart: kısayola IconLocation (pet/icon.ico) eklenir', () => {
  const baked = pisir(sablonlar.find((s) => s.includes('wscript')));
  assert.ok(baked.includes('IconLocation') && baked.includes('$env:ICO'), baked);
  assert.ok(src.includes("'pet', 'icon.ico'"));
});

test("autostart: kurulu uygulamada (SENESCHAL_PAKET_EXE) kısayol exe'nin kendisini açar, ikon exe'den", () => {
  const lit = sablonlar.find((s) => s.includes('$env:EXE'));
  assert.ok(lit, 'kurulu uygulama şablonu yok');
  const baked = pisir(lit);
  assert.ok(baked.includes('$s.TargetPath = $env:EXE') && baked.includes("$env:EXE + ',0'"), baked);
  assert.ok(src.includes('process.env.SENESCHAL_PAKET_EXE'));
});
