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

test('secret: PowerShell yalniz zaman asiminda bir kez yeniden denenir', async () => {
  const { zamanAsimindaTekrar } = await import('../src/core/secret.js');
  const say = (kod, kacHata) => { let n = 0; const r = () => { n++; if (n <= kacHata) throw Object.assign(new Error('x'), { code: kod }); return 'tamam'; }; return { r, n: () => n }; };
  const a = say('ETIMEDOUT', 1);
  assert.equal(zamanAsimindaTekrar(a.r), 'tamam');
  const b = say('ETIMEDOUT', 5);
  assert.throws(() => zamanAsimindaTekrar(b.r));
  assert.equal(b.n(), 2);
  const c = say('ENOENT', 5);
  assert.throws(() => zamanAsimindaTekrar(c.r));
  assert.equal(c.n(), 1);
});
