import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('secret: PowerShell çıktısı UTF-8 olarak ayarlanır (Türkçe gizliler bozulmaz)', () => {
  const src = fs.readFileSync(new URL('../src/core/secret.js', import.meta.url), 'utf8');
  assert.match(src, /\[Console\]::OutputEncoding\s*=\s*New-Object Text\.UTF8Encoding \$false/);
});

test('secret: protect Windows\'ta DPAPI basarisizsa duz metin dondurmez, hata firlatir', async () => {
  const { protect } = await import('../src/core/secret.js');
  const bozuk = () => { throw new Error('ps yok'); };
  if (process.platform === 'win32') assert.throws(() => protect('gizli', bozuk), /Gizli bilgi şifrelenemedi, kaydedilmedi/);
  else assert.equal(protect('gizli', bozuk), 'gizli');
  assert.equal(protect('', bozuk), '');
});
